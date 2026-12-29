// Optional one-time transfer from a local RSS check to a deployment-only store.
// No provider calls, model credentials, quotes or judgments cross this boundary.
import {
  deduplicate,
  developing,
  makeReport,
  MemoryRepository,
  refreshMemory,
  reportKey,
  REFRESH_MS,
  RETENTION_MS,
} from "@rarebird/api/core";
import { ReportSchema } from "@rarebird/contracts";

const MAX_REPORTS = 50;
const MAX_ENCODED = 32000;
const Article = ReportSchema.pick({ title: true, url: true, source: true, published_at: true });

function validCounts(checks, successful) {
  return (
    Number.isInteger(checks) &&
    Number.isInteger(successful) &&
    checks <= 5 &&
    successful >= 1 &&
    successful <= checks
  );
}

export function encodeBatch({ commit, checkedAt, collection, previous = [] }) {
  const { source_checks: checks, sources_ok: successful } = collection;
  if (!commit || !Number.isSafeInteger(checkedAt) || !validCounts(checks, successful))
    throw new Error("Invalid news import");

  // deduplicate returns newest first. Keep that ordering within each priority.
  const known = new Set(previous.map(reportKey));
  const developingNews = [],
    recent = [],
    older = [];
  for (const report of deduplicate([], collection.reports)) {
    const age = checkedAt - Date.parse(report.published_at);
    if (known.has(reportKey(report)) || age < 0 || age >= RETENTION_MS) continue;
    if (age >= 2 * 3600_000) older.push(report);
    else if (developing(report)) developingNews.push(report);
    else recent.push(report);
  }

  const batch = { commit, checkedAt, checks, successful, articles: [] };
  let bytes = Buffer.byteLength(JSON.stringify(batch));
  const covered = new Set(),
    repeats = [];
  function add(report) {
    const article = Article.parse(report);
    const size = Buffer.byteLength(JSON.stringify(article)) + (batch.articles.length ? 1 : 0);
    // Base64 expands every group of three UTF-8 bytes to four characters.
    if (bytes + size > (MAX_ENCODED / 4) * 3) return;
    bytes += size;
    batch.articles.push(article);
    for (const id of report.candidates) covered.add(id);
  }

  for (const report of [...developingNews, ...recent, ...older]) {
    if (batch.articles.length === MAX_REPORTS) break;
    if (report.candidates.some((id) => !covered.has(id))) add(report);
    else repeats.push(report);
  }
  for (const report of repeats) {
    if (batch.articles.length === MAX_REPORTS) break;
    add(report);
  }
  if (!batch.articles.length) throw new Error("No new reports to import");
  return Buffer.from(JSON.stringify(batch)).toString("base64");
}

export function readBatch(env, now) {
  const encoded = env.NEWSBEAT_RSS_IMPORT;
  if (!encoded || env.VERCEL_ENV !== "production") return null;
  if (encoded.length > MAX_ENCODED) throw new Error("Oversized news import");
  const batch = JSON.parse(Buffer.from(encoded, "base64").toString("utf8"));
  if (!batch.commit || batch.commit !== env.VERCEL_GIT_COMMIT_SHA) return null;
  const { checkedAt, checks, successful, articles } = batch;
  if (!Number.isSafeInteger(checkedAt) || checkedAt > now || now - checkedAt >= REFRESH_MS)
    return null;
  if (!Array.isArray(articles) || articles.length > MAX_REPORTS || !validCounts(checks, successful))
    throw new Error("Invalid news import");
  const reports = articles.flatMap((article) => {
    const { title, url, source, published_at } = Article.parse(article);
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
