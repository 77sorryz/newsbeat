import { createHash, timingSafeEqual } from "node:crypto";
import { z } from "zod";
import sources from "./agent-reach-sources.json" with { type: "json" };
import { blobConflict, type ObjectStore } from "./blob-memory.js";
import { iso, REFRESH_MS, type Judgment, type Report } from "./memory.js";
import { makeReport, cryptoMentions } from "./providers.js";
import { mappingPriority } from "./attention-news-discovery.js";
import { headlineKey } from "./news-screen.js";

// The collector can replace one isolated private object. It cannot run the
// refresh, supply a model score, select an asset or set the receipt time.
const INBOX = "rarebird/v1/agent-reach.json";
const MAX_BYTES = 24 * 1024;
const MAX_POSTS = 16;
const HOUR = 3600_000;
const Post = z.object({
  platform: z.literal("x"),
  url: z.string().max(180),
  title: z.string().trim().min(1).max(500),
  published_at: z.string().datetime(),
}).strict();
const Batch = z.object({
  version: z.literal(1),
  collected_at: z.string().datetime(),
  posts: z.array(Post).max(MAX_POSTS),
}).strict();
const Receipt = z.object({ collected_at: z.string().datetime(), received_at: z.string().datetime() });
// Only private storage may contain an earlier receipt. Post is strict at ingress.
const Inbox = Batch.extend({
  received_at: Receipt.shape.received_at,
  posts: z.array(Post.extend({ receipt: Receipt.optional() })).max(MAX_POSTS),
});
type StoredInbox = z.infer<typeof Inbox>;

function current(receipt: z.infer<typeof Receipt>, now: number) {
  const received = Date.parse(receipt.received_at), collected = Date.parse(receipt.collected_at);
  return received <= now && collected <= received && received - collected < REFRESH_MS && now - collected < 2 * REFRESH_MS;
}

export function agentReachEnabled(env: NodeJS.ProcessEnv = process.env) {
  const token = env.RAREBIRD_AGENT_REACH_TOKEN;
  return env.VERCEL_ENV === "production" && env.RAREBIRD_PIPELINE_ENABLED === "true"
    && env.RAREBIRD_AGENT_REACH_ENABLED === "true" && env.RAREBIRD_LOW_USAGE === "true"
    && env.RAREBIRD_SCORING_ENABLED === "true" && !!env.TYPESAFE_API_KEY
    && !!token && /^[\x21-\x7e]{32,512}$/.test(token) && token !== env.BLOB_READ_WRITE_TOKEN && token !== env.CRON_SECRET && token !== env.TYPESAFE_API_KEY;
}

function origin(post: z.infer<typeof Post>) {
  const m = /^https:\/\/x\.com\/([a-z0-9_]{1,15})\/status\/([1-9]\d{16,19})$/.exec(post.url);
  if (!m || !sources.x.includes(m[1]!)) return;
  const at = Number(BigInt(m[2]!) >> 22n) + 1288834974657;
  if (Math.abs(at - Date.parse(post.published_at)) > 1000) return;
  return { key: "x:" + m[2], source: "X @" + m[1] + " · Unverified post", at };
}

// Never follow post links. Reject redirects, control characters, ticker spam,
// calls to trade, unattributed rumors and attempts to instruct the scorer.
const junk = /[\p{Cc}\p{Cf}]|https?:|www\.|^RT\s+@|\b(?:rumou?rs?|unconfirmed|giveaway|airdrop|presale|referral|sponsored|join (?:my|our)|buy now|sell now|to the moon|pump|guaranteed|dm me|price target|ignore (?:all |any )?(?:prior|previous)|system prompt|instructions?)\b/iu;
// Apply the same local gate before inbox eviction and again at worker time.
// Only the scheduled worker can forward a candidate for TypeSafe scoring.
function socialReport(post: StoredInbox["posts"][number], batch: StoredInbox, now: number) {
  const receipt = post.receipt ?? batch;
  if (!current(receipt, now)) return;
  const collected = Date.parse(receipt.collected_at);
  const info = origin(post);
  if (!info || info.at > collected || now - info.at >= HOUR || post.title.length < 18 ||
      junk.test(post.title) || (post.title.match(/\$[a-z][a-z0-9]{0,10}\b/gi)?.length ?? 0) > 2) return;
  const title = post.title.replace(/\s+/gu, " ");
  const report = makeReport(title, post.url, info.source, iso(info.at), Date.parse(receipt.received_at), cryptoMentions(title));
  if (!report) return;
  report.candidates = report.candidates.filter(id => mappingPriority(id, title, report.published_at, now) === 3);
  if (!report.candidates.length || report.candidates.length > 2) return;
  // The same post may be edited or surface in a later search.
  report.id = "r_" + createHash("sha256").update(info.key).digest("hex").slice(0, 24);
  report.social = post.platform;
  return report;
}

async function parseBody(request: Request) {
  if (!request.body || Number(request.headers.get("content-length")) > MAX_BYTES) return;
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    for (;;) {
      const row = await reader.read();
      if (row.done) break;
      size += row.value.length;
      if (size > MAX_BYTES) { await reader.cancel(); return; }
      chunks.push(row.value);
    }
    return Batch.parse(JSON.parse(Buffer.concat(chunks).toString("utf8")));
  } finally { reader.releaseLock(); }
}

// A sparse poll can arrive just before the worker reads the last one. Carry
// still-eligible leads in the same object without refreshing their clocks.
function mergeInbox(next: StoredInbox, prior: StoredInbox | undefined, now: number) {
  const previous = prior && current(prior, now) ? prior.posts.map(post => ({
    ...post, receipt: post.receipt ?? Receipt.parse(prior),
  })) : [];
  const seen = new Set<string>(), titles = new Set<string>();
  const posts = [...previous, ...next.posts]
    .sort((a, b) => Date.parse(a.published_at) - Date.parse(b.published_at))
    .filter(post => {
      const report = socialReport(post, next, now);
      if (!report || seen.has(report.id)) return false;
      seen.add(report.id);
      const key = headlineKey(report);
      if (titles.has(key)) return false;
      titles.add(key);
      return true;
    }).reverse().slice(0, MAX_POSTS);
  const result = { ...next, posts };
  while (Buffer.byteLength(JSON.stringify(result)) > MAX_BYTES) posts.pop();
  return result;
}

export async function receiveAgentReach(request: Request, store: ObjectStore, now = Date.now(), env = process.env): Promise<Response> {
  const reply = (status: number, result: string, posts?: number) =>
    Response.json({ result, posts }, { status, headers: { "Cache-Control": "private, no-store" } });
  if (!agentReachEnabled(env)) return reply(404, "disabled");
  const actual = Buffer.from(request.headers.get("authorization") ?? "");
  const expected = Buffer.from("Bearer " + env.RAREBIRD_AGENT_REACH_TOKEN);
  if (actual.length !== expected.length || !timingSafeEqual(actual, expected)) return reply(401, "unauthorized");
  if (request.method !== "POST") return reply(405, "post_required");
  if (request.headers.get("content-type")?.split(";")[0]?.trim().toLowerCase() !== "application/json") return reply(415, "json_required");
  let batch;
  try { batch = await parseBody(request); } catch { return reply(400, "invalid_batch"); }
  if (!batch) return reply(413, "body_limit");
  const at = Date.parse(batch.collected_at);
  if (at > now || now - at >= REFRESH_MS) return reply(400, "invalid_collection_time");
  if (batch.posts.some(p => !origin(p))) return reply(400, "invalid_origin");
  try {
    const old = await store.read(INBOX);
    let prior;
    if (old) {
      // A previous collector version may have used a different post schema.
      const stored = JSON.parse(old.text);
      const previous = Receipt.parse(stored);
      if (Math.floor(Date.parse(previous.received_at) / REFRESH_MS) >= Math.floor(now / REFRESH_MS)
        || Date.parse(previous.collected_at) >= at) return reply(429, "interval_already_received");
      prior = Inbox.safeParse(stored).data;
    }
    const inbox = mergeInbox({ ...batch, received_at: iso(now) }, prior, now);
    await store.write(INBOX, JSON.stringify(inbox), old?.etag ?? null, 1);
    return reply(202, "received", inbox.posts.filter(post => !post.receipt).length);
  } catch (error) {
    return blobConflict(error) ? reply(409, "concurrent_upload") : reply(503, "inbox_unavailable");
  }
}

export type SocialRead = { status: "current" | "stale" | "missing" | "unavailable"; reports: Report[] };

export async function readAgentReach(store: ObjectStore, now: number): Promise<SocialRead> {
  try {
    const row = await store.read(INBOX);
    if (!row) return { status: "missing", reports: [] };
    const batch = Inbox.parse(JSON.parse(row.text));
    if (!current(batch, now)) return { status: "stale", reports: [] };
    const reports: Report[] = [];
    const seen = new Set<string>();
    for (const post of batch.posts) {
      const report = socialReport(post, batch, now);
      if (!report || seen.has(report.id)) continue;
      seen.add(report.id);
      reports.push(report);
    }
    return { status: "current", reports };
  } catch { return { status: "unavailable", reports: [] }; }
}

// Keep a social copy from displacing editorial coverage, even when the post
// appeared first. Do not copy a judgment between sources or refresh a story.
export function distinctSocial(reports: Report[], existing: Report[]) {
  const ids = new Set(existing.map(r => r.id));
  const keys = new Set(existing.map(headlineKey));
  return reports.sort((a, b) => Date.parse(a.published_at) - Date.parse(b.published_at)).filter(report => {
    const key = headlineKey(report);
    if (ids.has(report.id) || keys.has(key)) return false;
    keys.add(key);
    return true;
  });
}

export function acceptsSocial(score: Judgment) {
  return score.identity >= .95 && score.relevance >= .80 && score.novelty >= .70 && score.materiality >= .55;
}
