// Optional one-time transfer from a local RSS check to a deployment-only store.
// No provider calls, model credentials, quotes or judgments cross this boundary.
import { makeReport, MemoryRepository, refreshMemory, REFRESH_MS } from "@rarebird/api/core";
import { ReportSchema } from "@rarebird/contracts";

export function readBatch(env, now) {
  const encoded = env.NEWSBEAT_RSS_IMPORT;
  if (!encoded || env.VERCEL_ENV !== "production") return null;
  if (encoded.length > 32000) throw new Error("Oversized news import");
  const batch = JSON.parse(Buffer.from(encoded, "base64").toString("utf8"));
  if (!batch.commit || batch.commit !== env.VERCEL_GIT_COMMIT_SHA) return null;
  const { checkedAt, checks, successful, articles } = batch;
  if (!Number.isSafeInteger(checkedAt) || checkedAt > now || now - checkedAt >= REFRESH_MS)
    return null;
  if (
    !Array.isArray(articles) ||
    articles.length > 50 ||
    !Number.isInteger(checks) ||
    !Number.isInteger(successful) ||
    checks > 5 ||
    successful < 1 ||
    successful > checks
  )
    throw new Error("Invalid news import");
  const reports = articles.flatMap((article) => {
    const { title, url, source, published_at } = ReportSchema.pick({
      title: true,
      url: true,
      source: true,
      published_at: true,
    }).parse(article);
    const report = makeReport(title, url, source, published_at, checkedAt);
    return report ? [report] : [];
  });
  if (!reports.length) return null;
  return {
    reports,
    quotes: [],
    source_checks: checks,
    sources_ok: successful,
    notes: ["One-time RSS snapshot. No stock observations or AI scoring were requested."],
  };
}

export async function publishOnce(env, repo) {
  const batch = readBatch(env, Date.now());
  if (!batch) return;
  const store = repo ?? new MemoryRepository();
  const previous = await store.read();
  if (
    previous.generated_at &&
    Date.parse(previous.generated_at) >= Date.parse(batch.reports[0].first_seen_at)
  )
    return;
  return refreshMemory(
    store,
    { scoring: false, questionCap: 0, callCap: 0 },
    { collect: async () => batch },
  );
}
