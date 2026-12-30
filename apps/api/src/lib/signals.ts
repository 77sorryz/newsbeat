import {
  STOCKS,
  FRESH_MS,
  FeedSchema,
  useful,
  type Report,
  type Signal,
  type Feed,
} from "@rarebird/contracts";
import { developingNews } from "./stories.js";
import { iso, pruneMemory, RETENTION_MS, type Memory } from "./memory.js";
const stocks = new Map(STOCKS.map((s) => [s.beat_id, s]));
function catalyst(report: Report) {
  const kinds: Array<[RegExp, string]> = [
    [/\b(?:earnings|guidance|revenue|profit)\b/i, "Earnings & guidance"],
    [/\b(?:merger|acquir\w*|buyout)\b/i, "Corporate transaction"],
    [/\b(?:FDA|approv\w*|recall|lawsuit|investigat\w*)\b/i, "Regulatory & legal"],
    [/\b(?:dividend|buyback|offering|financing)\b/i, "Capital allocation"],
    [/\b(?:contract|launch\w*|partner\w*|outage)\b/i, "Business development"],
  ];
  return kinds.find(([pattern]) => pattern.test(report.title))?.[1] ?? "Company development";
}

const REPORT_LIMIT = 100;
const FIRST_PAGE = 21;

// Promote concrete recent events before applying the public cap. Keep UTC
// order inside each section, then make room for a wider range of issuers.
function selectReports(input: Report[], scoped: boolean, now: number) {
  const leads: Report[] = [],
    rest: Report[] = [];
  for (const report of input) {
    if (developingNews(report, now)) leads.push({ ...report, developing_news: true });
    else rest.push(report);
  }
  const rows = [...leads, ...rest];
  if (rows.length <= REPORT_LIMIT) return rows;
  if (scoped) return rows.slice(0, REPORT_LIMIT);
  const selected = new Set<Report>();
  const covered = new Set<string>();
  for (const row of rows) {
    if (selected.size >= FIRST_PAGE && row.candidates.every((id) => covered.has(id))) continue;
    selected.add(row);
    for (const id of row.candidates) covered.add(id);
    if (selected.size === REPORT_LIMIT) break;
  }
  for (const row of rows) {
    if (selected.size === REPORT_LIMIT) break;
    selected.add(row);
  }
  return rows.filter((row) => selected.has(row));
}

export function buildFeed(
  input: Memory,
  now: number,
  flags = { collection: false, scoring: false },
  symbol?: string,
): Feed {
  const memory = pruneMemory(input, now);
  const matchingId = symbol
    ? STOCKS.find((s) => s.ticker === symbol.toUpperCase())?.beat_id
    : undefined;
  const rows = symbol
    ? memory.reports.filter((r) => !!matchingId && r.candidates.includes(matchingId))
    : memory.reports;
  const groups = new Map<
    string,
    Array<{ report: Report; judgment: Signal["judgment"]; rank: number }>
  >();
  for (const report of rows)
    for (const id of report.candidates) {
      const judgment = report.scores[id];
      if (!useful(judgment) || (symbol && id !== matchingId)) continue;
      const rank =
        judgment.materiality *
        (0.4 + 0.6 * judgment.novelty) *
        Math.max(0.05, 1 - (now - Date.parse(report.published_at)) / RETENTION_MS);
      groups.set(id, [...(groups.get(id) ?? []), { report, judgment, rank }]);
    }
  const signals: Signal[] = [];
  for (const [id, evidence] of groups) {
    const company = stocks.get(id);
    if (!company) continue;
    evidence.sort((a, b) => b.rank - a.rank);
    const { report, judgment, rank } = evidence[0]!;
    const quote = memory.quotes[id] ?? null,
      at = quote ? Date.parse(quote.observed_at) : NaN;
    const currentQuote = !!quote && at <= now && now - at <= FRESH_MS;
    const published = Date.parse(report.published_at),
      firstSeen = Date.parse(report.first_seen_at);
    const baseline = (memory.samples[id] ?? [])
      .filter(([t]) => t <= published && published - t <= 30 * 60_000)
      .at(-1);
    const reaction =
      currentQuote && baseline && at >= firstSeen ? (quote.price / baseline[1] - 1) * 100 : null;
    const early =
      reaction !== null &&
      Math.abs(reaction) < 0.35 &&
      judgment.novelty >= 0.65 &&
      now - published < 3600_000;
    const kind = early
      ? "developing"
      : reaction !== null && Math.abs(reaction) >= 0.5
        ? "market_move"
        : "news_watch";
    const context = early
      ? "New, material reporting with less than 0.35% measured movement since the available pre-report observation. This is a developing-news watch, not a return forecast."
      : reaction !== null
        ? `The available quote is ${reaction >= 0 ? "up" : "down"} ${Math.abs(reaction).toFixed(2)}% from the pre-report observation. The timing does not establish that the story caused the move.`
        : currentQuote
          ? "Material company reporting. There is no comparable pre-report measurement, so the price reaction is unconfirmed."
          : "Material company reporting. A current market measurement is unavailable, so the price reaction is unconfirmed.";
    signals.push({
      id: `${memory.epoch}:${report.id}:${id}`,
      beat_id: id,
      ticker: company.ticker,
      company: company.label,
      kind,
      headline: report.title,
      context,
      catalyst: catalyst(report),
      direction:
        judgment.favorable >= 0.65 && judgment.favorable > judgment.adverse + 0.15
          ? "favorable"
          : judgment.adverse >= 0.65 && judgment.adverse > judgment.favorable + 0.15
            ? "adverse"
            : "mixed",
      priority: Math.round(rank * 1000) / 10,
      published_at: report.published_at,
      expires_at: iso(published + RETENTION_MS),
      evidence: evidence.slice(0, 5).map((e) => e.report),
      judgment,
      market: {
        quote,
        status: currentQuote ? "current" : quote ? "last_observation" : "unavailable",
        reaction_percent: reaction,
        baseline_at: baseline ? iso(baseline[0]) : null,
        reaction_start: reaction !== null && baseline ? iso(baseline[0]) : null,
        reaction_end: reaction !== null ? quote!.observed_at : null,
      },
    });
  }
  const generated = memory.generated_at ? Date.parse(memory.generated_at) : NaN;
  return FeedSchema.parse({
    version: 1,
    generated_at: memory.generated_at,
    expires_at: memory.generated_at ? iso(generated + RETENTION_MS) : null,
    status: !memory.generated_at
      ? "unavailable"
      : now >= generated && now - generated < FRESH_MS
        ? "current"
        : "stale",
    coverage: {
      collection_enabled: flags.collection,
      scoring_enabled: flags.scoring,
      news_round: memory.coverage.news_round ?? 0,
      source_checks: memory.coverage.news_requests,
      sources_ok: memory.coverage.news_sources,
      reports: rows.length,
      scored_matches: rows.reduce((n, r) => n + Object.keys(r.scores).length, 0),
      pending_matches: rows.reduce(
        (n, r) => n + r.candidates.filter((id) => !r.scores[id]).length,
        0,
      ),
      quotes: Object.keys(memory.quotes).length,
      scoring: memory.coverage.scoring,
      notes: memory.coverage.notes,
    },
    signals: signals.sort((a, b) => b.priority - a.priority).slice(0, 80),
    reports: selectReports(rows, Boolean(symbol), now),
  });
}
