import { blobConfigured, MemoryRepository } from "./blob-memory.js";
import { iso, pruneMemory, type Memory } from "./memory.js";
import { collectNews, collectProviders, type Collection } from "./providers.js";
import {
  deduplicate,
  developing,
  eligibleForScoring,
  mappingId,
  screenPriorReports,
} from "./matching.js";
import { dimensions, scoringInput, type Mapping } from "./scoring.js";
import {
  evaluateTypeSafe,
  typesafeConfigured,
  type TypeSafeInput,
  type TypeSafeResult,
} from "./typesafe.js";
import type { TypeSafeUsageLedger } from "./typesafe-usage.js";

export const collectionEnabled = () => process.env.NEWSBEAT_COLLECTION_ENABLED === "true";
export const scoringEnabled = () => process.env.NEWSBEAT_SCORING_ENABLED === "true";
export type RefreshConfig = { scoring: boolean; questionCap: number; callCap: number };
export async function refreshMemory(
  repo: MemoryRepository,
  config: RefreshConfig,
  dependencies: {
    collect?: (previous: Memory, now: number) => Promise<Collection>;
    evaluate?: (input: TypeSafeInput, ledger: TypeSafeUsageLedger) => Promise<TypeSafeResult>;
  } = {},
) {
  const lease = await repo.acquire();
  if (!lease) return { status: "already_checked" as const };
  const before = await repo.workingRead(),
    now = repo.clock();
  const previous = pruneMemory(before, now),
    collection = await (dependencies.collect ?? collectProviders)(previous, now);
  const reports = deduplicate(screenPriorReports(previous.reports), collection.reports);
  const quotes = { ...previous.quotes },
    samples = { ...previous.samples };
  for (const quote of collection.quotes) {
    const old = quotes[quote.beat_id];
    if (old && old.observed_at > quote.observed_at) continue;
    quotes[quote.beat_id] = quote;
    const at = Date.parse(quote.observed_at),
      rows = samples[quote.beat_id] ?? [];
    samples[quote.beat_id] = [
      ...rows.filter(([t]) => t !== at),
      [at, quote.price] as [number, number],
    ]
      .sort((a, b) => a[0] - b[0])
      .slice(-12);
  }
  let memory: Memory = {
    ...previous,
    reports,
    quotes,
    samples,
    generated_at: iso(now),
    coverage: {
      news_round: (previous.coverage.news_round ?? 0) + Number(collection.sources_ok > 0),
      news_requests: collection.source_checks,
      news_sources: collection.sources_ok,
      stock_quotes: collection.quotes.length,
      scoring: config.scoring ? "ready" : "disabled",
      notes: [...collection.notes],
      reports_truncated: previous.reports.length + collection.reports.length > 500,
    },
  };
  if (config.scoring) {
    const control = await repo.control(),
      attempted = new Set(control.value.attempts.flatMap((a) => a.jobs));
    const jobs: Mapping[] = reports
      .filter((r) => eligibleForScoring(r, now))
      .sort(
        (a, b) =>
          Number(developing(b)) - Number(developing(a)) ||
          b.published_at.localeCompare(a.published_at),
      )
      .flatMap((report) =>
        report.candidates
          .filter((id) => !report.scores[id] && !attempted.has(mappingId(report, id)))
          .map((stockId) => ({ report, stockId })),
      )
      .slice(0, 4);
    if (jobs.length) {
      const input = scoringInput(jobs, reports);
      const ledger: TypeSafeUsageLedger = {
        start: (a) =>
          lease.reserve(
            a.request!.request_hash,
            a.attempt_id,
            Object.keys(input.questions).length,
            config.questionCap,
            config.callCap,
            jobs.map((j) => mappingId(j.report, j.stockId)),
          ),
        complete: (id, result) => lease.complete(id, result.status),
      };
      try {
        const result = await (
          dependencies.evaluate ??
          ((input, ledger) => evaluateTypeSafe(input, fetch, { ledger, scope: "events" }))
        )(input, ledger);
        // Validate injected evaluations as well as the production transport.
        for (let i = 0; i < jobs.length; i++)
          for (const dimension of dimensions) {
            const value = result.answers[`m${i}_${dimension}`]?.noul;
            if (typeof value !== "number" || !Number.isFinite(value) || value < 0 || value > 1)
              throw new Error("invalid_judgment");
          }
        jobs.forEach((job, i) => {
          const values = Object.fromEntries(
            dimensions.map((d) => [d, result.answers[`m${i}_${d}`]!.noul]),
          ) as Record<(typeof dimensions)[number], number>;
          job.report.scores[job.stockId] = {
            ...values,
            model: result.model,
            request_hash: result.request_hash,
            scored_at: iso(repo.clock()),
            sequence: ++memory.sequence,
          };
        });
      } catch {
        memory.coverage.scoring = "partial";
        memory.coverage.notes.push(
          "Some evidence remains unscored because the model, usage cap or prior reservation prevented evaluation.",
        );
      }
    }
    if (memory.reports.some((r) => r.candidates.some((id) => !r.scores[id])))
      memory.coverage.scoring = "partial";
  }
  memory = pruneMemory(memory, repo.clock());
  await lease.publish(memory);
  return {
    status: "published" as const,
    reports: memory.reports.length,
    quotes: collection.quotes.length,
    scored_matches: memory.reports.reduce((n, r) => n + Object.keys(r.scores).length, 0),
    scoring: memory.coverage.scoring,
  };
}
const cap = (name: string, fallback: number, ceiling: number) => {
  if (process.env[name] === undefined) return fallback;
  const value = Number(process.env[name]);
  return Number.isInteger(value) && value >= 0 ? Math.min(value, ceiling) : 0;
};
// The scheduled worker has no quote or inference path, even if credentials exist.
export function refreshNewsOnly(repo: MemoryRepository, fetcher: typeof fetch = fetch) {
  return refreshMemory(
    repo,
    { scoring: false, questionCap: 0, callCap: 0 },
    {
      collect: async (previous, now) => {
        const batch = await collectNews(previous.coverage.news_round ?? 0, now, fetcher);
        // Keep the last published timestamp on a complete upstream outage.
        if (!batch.sources_ok) throw new Error("news_sources_unavailable");
        return batch;
      },
    },
  );
}

export async function runRefresh(mode: "news" | "full" = "full") {
  if (!collectionEnabled()) return { status: "disabled" as const };
  if (process.env.VERCEL_ENV && process.env.VERCEL_ENV !== "production")
    return { status: "preview_disabled" as const };
  if (process.env.VERCEL_ENV && !blobConfigured())
    return { status: "storage_not_configured" as const };
  const repo = new MemoryRepository();
  if (mode === "news") return refreshNewsOnly(repo);
  return refreshMemory(repo, {
    scoring: scoringEnabled() && typesafeConfigured(),
    questionCap: cap("NEWSBEAT_DAILY_QUESTION_CAP", 144, 1000),
    callCap: cap("NEWSBEAT_DAILY_CALL_CAP", 12, 48),
  });
}
