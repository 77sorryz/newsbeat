import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { STOCKS, FeedSchema, type Judgment } from "@rarebird/contracts";
import { createApi } from "../index.js";
import { emptyMemory, iso, pruneMemory, RETENTION_MS, REFRESH_MS, type Memory } from "./memory.js";
import { matchStocks, makeReport, deduplicate } from "./matching.js";
import { buildFeed } from "./signals.js";
import { blobConfigured, MemoryRepository, type ObjectStore } from "./blob-memory.js";
import { refreshMemory, refreshNewsOnly, runRefresh } from "./refresh.js";
import { collectProviders, parseStockSnapshot } from "./providers.js";
import { scoringInput } from "./scoring.js";
import type { TypeSafeUsageLedger } from "./typesafe-usage.js";
const NOW = Date.parse("2026-12-28T12:00:00.000Z");
const apple = STOCKS.find((s) => s.ticker === "AAPL")!;
const judgment: Judgment = {
  identity: 0.97,
  relevance: 0.87,
  novelty: 0.85,
  materiality: 0.8,
  favorable: 0.8,
  adverse: 0.1,
  model: "test-model",
  request_hash: "test-request",
  scored_at: iso(NOW),
  sequence: 1,
};
function fixture(): Memory {
  const memory = emptyMemory(),
    report = makeReport(
      "Apple raises guidance after iPhone demand update",
      "https://example.test/article",
      "Test Publisher",
      iso(NOW - 600_000),
      NOW - 540_000,
    )!;
  report.scores[apple.beat_id] = { ...judgment };
  memory.generated_at = iso(NOW);
  memory.reports = [report];
  memory.quotes[apple.beat_id] = {
    beat_id: apple.beat_id,
    symbol: "AAPL",
    price: 200.2,
    observed_at: iso(NOW),
    collected_at: iso(NOW),
    provider: "alpaca",
    source_url: "https://alpaca.markets/data",
    kind: "trade",
    feed: "iex",
    prior_close: 199,
    change_percent: 0.6,
  };
  memory.samples[apple.beat_id] = [
    [NOW - 900_000, 200],
    [NOW, 200.2],
  ];
  memory.coverage = {
    news_requests: 5,
    news_sources: 5,
    stock_quotes: 1,
    notes: [],
    scoring: "ready",
    reports_truncated: false,
  };
  return memory;
}
class TestStore implements ObjectStore {
  rows = new Map<string, { text: string; etag: string }>();
  async read(key: string) {
    return this.rows.get(key) ?? null;
  }
  async write(key: string, text: string, expected: string | null) {
    if ((this.rows.get(key)?.etag ?? null) !== expected) throw new Error("conflict");
    const etag = createHash("sha256").update(text).digest("hex");
    this.rows.set(key, { text, etag });
    return etag;
  }
  async remove(key: string) {
    this.rows.delete(key);
  }
}
test("company matching rejects fruit, ambiguous common words and longer competing names", () => {
  assert.equal(matchStocks("Golden Apple teaching award announced today").length, 0);
  assert.equal(matchStocks("The apple snail is spreading in rivers").length, 0);
  assert.equal(matchStocks("The target is to bring people together").length, 0);
  assert.ok(
    matchStocks("Apple raises guidance after strong iPhone sales").some((s) => s.ticker === "AAPL"),
  );
  assert.ok(matchStocks("NASDAQ:NVDA announces a new AI product").some((s) => s.ticker === "NVDA"));
  assert.ok(matchStocks("NVDA raises guidance for the quarter").some((s) => s.ticker === "NVDA"));
});
test("celebrations, local events and advice letters do not create company matches", () => {
  for (const title of [
    "Toast: The Best of Bread heats up hits from the ’70s",
    "A toast to realistic resolutions",
    "NYE live music, drink specials and champagne toast at midnight",
    "New Year's Eve events in Corning",
    "The year's most popular Moneyist letter came from a Walmart worker in his 70s",
  ]) {
    assert.deepEqual(matchStocks(title), [], title);
  }
});
test("incidental phrases preserve company developments and explicit tickers", () => {
  const tickers = (title: string) => matchStocks(title).map((stock) => stock.ticker);
  assert.deepEqual(tickers("Toast launches new restaurant software"), ["TOST"]);
  assert.deepEqual(tickers("Investors increase their stakes in Corning"), ["GLW"]);
  assert.deepEqual(tickers("Corning opens new facility in downtown Corning"), ["GLW"]);
  assert.deepEqual(tickers("Walmart worker lawsuit grows into a class action"), ["WMT"]);
  assert.deepEqual(tickers("Toast sponsors concerts in Corning"), ["TOST"]);
  assert.deepEqual(tickers("A toast to $TOST and NYSE:GLW"), ["TOST", "GLW"]);
});
test("reports reject future, expired and unsafe URLs, and duplicate refreshes preserve the first observation", () => {
  const report = fixture().reports[0]!;
  assert.equal(
    makeReport(report.title, "javascript:alert(1)", report.source, report.published_at, NOW),
    null,
  );
  assert.equal(makeReport(report.title, report.url, report.source, iso(NOW + 1), NOW), null);
  assert.equal(
    makeReport(report.title, report.url, report.source, iso(NOW - RETENTION_MS), NOW),
    null,
  );
  const copy = {
    ...report,
    id: "different-url",
    first_seen_at: iso(NOW),
    scores: {},
    url: "https://example.test/copy",
  };
  const rows = deduplicate([report], [copy]);
  assert.equal(rows.length, 1);
  assert.equal(rows[0]!.first_seen_at, report.first_seen_at);
  assert.deepEqual(rows[0]!.scores, report.scores);
});
test("a developing signal needs accepted novel evidence and a genuine pre/post report measurement", () => {
  const memory = fixture();
  const signal = buildFeed(memory, NOW).signals[0]!;
  assert.equal(signal.kind, "developing");
  assert.ok(Math.abs(signal.market.reaction_percent! - 0.1) < 0.00001);
  assert.equal(signal.evidence[0]!.url, "https://example.test/article");
  for (const bad of ["identity", "relevance", "materiality"] as const) {
    const copy = fixture();
    copy.reports[0]!.scores[apple.beat_id]![bad] = 0.1;
    assert.equal(buildFeed(copy, NOW).signals.length, 0);
  }
  for (const mutate of [
    (m: Memory) => {
      m.samples = {};
    },
    (m: Memory) => {
      m.quotes = {};
    },
    (m: Memory) => {
      m.quotes[apple.beat_id]!.observed_at = iso(NOW - 2 * REFRESH_MS);
    },
    (m: Memory) => {
      m.samples[apple.beat_id] = [[NOW - 1000, 200]];
    },
  ]) {
    const copy = fixture();
    mutate(copy);
    assert.equal(buildFeed(copy, NOW).signals[0]!.kind, "news_watch");
  }
});
test("large measured reactions, old news and unscored candidates cannot masquerade as early findings", () => {
  const memory = fixture();
  memory.quotes[apple.beat_id]!.price = 204;
  assert.equal(buildFeed(memory, NOW).signals[0]!.kind, "market_move");
  const old = fixture();
  old.reports[0]!.published_at = iso(NOW - 2 * 3600_000);
  assert.notEqual(buildFeed(old, NOW).signals[0]!.kind, "developing");
  const unscored = fixture();
  unscored.reports[0]!.scores = {};
  assert.equal(buildFeed(unscored, NOW).signals.length, 0);
  assert.equal(buildFeed(unscored, NOW).reports.length, 1);
});
test("expiry is enforced on reads even when collection stops", () => {
  const memory = fixture(),
    expired = pruneMemory(memory, NOW + RETENTION_MS);
  assert.equal(expired.reports.length, 0);
  assert.equal(Object.keys(expired.quotes).length, 0);
  assert.equal(buildFeed(memory, NOW + RETENTION_MS).signals.length, 0);
  assert.equal(buildFeed(memory, NOW + 2 * REFRESH_MS).status, "stale");
});
test("stock snapshots choose observed timestamps and never relabel old closes as live quotes", () => {
  const rows = parseStockSnapshot(
    {
      AAPL: {
        latestTrade: { p: 202, t: iso(NOW - 1000) },
        minuteBar: { c: 201, t: iso(NOW - 60000) },
        dailyBar: { c: 199, t: iso(NOW - 3600_000) },
        prevDailyBar: { c: 198, t: iso(NOW - 86400_000) },
      },
    },
    [apple],
    NOW,
    "iex",
  );
  assert.equal(rows[0]!.price, 202);
  assert.equal(rows[0]!.kind, "trade");
  assert.equal(rows[0]!.observed_at, iso(NOW - 1000));
  assert.equal(
    parseStockSnapshot({ AAPL: { latestTrade: { p: 10, t: iso(NOW + 1) } } }, [apple], NOW, "iex")
      .length,
    0,
  );
});
test("source collection is bounded to five news requests and never reaches an exchange", async () => {
  const requests: string[] = [];
  const fetcher: typeof fetch = async (input) => {
    requests.push(String(input));
    return new Response("<rss><channel></channel></rss>", {
      headers: { "content-type": "application/xml" },
    });
  };
  const result = await collectProviders(emptyMemory(), NOW, fetcher);
  assert.equal(result.source_checks, 5);
  assert.equal(result.sources_ok, 5);
  assert.equal(requests.length, 5);
  assert.equal(
    requests.filter((url) => url.startsWith("https://news.google.com/rss/search?")).length,
    3,
  );
  assert.ok(
    requests.every((url) =>
      ["news.google.com", "www.sec.gov", "www.cnbc.com", "feeds.content.dowjones.io"].includes(
        new URL(url).hostname,
      ),
    ),
  );
});
test("blank optional template fields still allow the supported stock credential aliases", async () => {
  const keys = ["ALPACA_API_KEY", "ALPACA_SECRET_KEY", "APCA_API_KEY_ID", "APCA_API_SECRET_KEY"];
  const saved = new Map(keys.map((key) => [key, process.env[key]]));
  try {
    process.env.ALPACA_API_KEY = "";
    process.env.ALPACA_SECRET_KEY = "  ";
    process.env.APCA_API_KEY_ID = "test-alias-key";
    process.env.APCA_API_SECRET_KEY = "test-alias-secret";
    let quoteReads = 0;
    const fetcher: typeof fetch = async (input, init) => {
      if (String(input).startsWith("https://data.alpaca.markets/")) {
        quoteReads++;
        assert.equal(new Headers(init?.headers).get("APCA-API-KEY-ID"), "test-alias-key");
        assert.equal(new Headers(init?.headers).get("APCA-API-SECRET-KEY"), "test-alias-secret");
        return Response.json({ AAPL: { latestTrade: { p: 200.2, t: iso(NOW) } } });
      }
      return new Response("<rss><channel></channel></rss>");
    };
    const result = await collectProviders(fixture(), NOW, fetcher);
    assert.equal(quoteReads, 1);
    assert.equal(result.quotes[0]!.symbol, "AAPL");
  } finally {
    for (const [key, value] of saved) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  }
});

test("one lease publishes a snapshot and repeated refreshes do not collect again in the same slot", async () => {
  const store = new TestStore(),
    repo = new MemoryRepository(store, () => NOW);
  let calls = 0;
  const collect = async () => {
    calls++;
    return { reports: fixture().reports, quotes: [], source_checks: 5, sources_ok: 5, notes: [] };
  };
  const config = { scoring: false, questionCap: 24, callCap: 1 };
  assert.equal((await refreshMemory(repo, config, { collect })).status, "published");
  assert.equal((await refreshMemory(repo, config, { collect })).status, "already_checked");
  assert.equal(calls, 1);
  const saved = await repo.read();
  assert.equal(saved.reports.length, 1);
  assert.equal(saved.coverage.news_round, 1);
  assert.equal(buildFeed(saved, NOW).coverage.news_round, 1);
  assert.ok([...store.rows.keys()].every((key) => key.startsWith("newsbeat/core/v1/")));
});
test("competing workers cannot acquire the same slot and daily reservations count failures", async () => {
  const store = new TestStore(),
    repo = new MemoryRepository(store, () => NOW);
  const leases = await Promise.all([repo.acquire(), repo.acquire()]);
  assert.equal(leases.filter(Boolean).length, 1);
  const lease = leases.find(Boolean)!;
  await lease.reserve("h1", "a1", 6, 6, 1, ["job1"]);
  await lease.complete("a1", "failed");
  await assert.rejects(lease.reserve("h2", "a2", 6, 6, 1, ["job2"]));
  await assert.rejects(lease.reserve("h1", "a3", 6, 100, 10, ["job1"]));
});
test("the refresh validates model judgments before publishing them", async () => {
  const repo = new MemoryRepository(new TestStore(), () => NOW),
    report = fixture().reports[0]!;
  report.scores = {};
  const result = await refreshMemory(
    repo,
    { scoring: true, questionCap: 24, callCap: 1 },
    {
      collect: async () => ({
        reports: [report],
        quotes: [],
        source_checks: 5,
        sources_ok: 5,
        notes: [],
      }),
      evaluate: async () => ({
        model: "invalid",
        answers: {},
        usage: { input_tokens: 0, output_tokens: 0 },
        request_hash: "h",
        request_id: null,
        cached: false,
      }),
    },
  );
  assert.equal(result.status, "published");
  const saved = await repo.read();
  assert.equal(saved.coverage.scoring, "partial");
  assert.deepEqual(saved.reports[0]!.scores, {});
});
test("successful bounded scoring is saved once with its original judgments and receipt", async () => {
  const repo = new MemoryRepository(new TestStore(), () => NOW),
    report = fixture().reports[0]!;
  report.scores = {};
  let calls = 0;
  await refreshMemory(
    repo,
    { scoring: true, questionCap: 6, callCap: 1 },
    {
      collect: async () => ({
        reports: [report],
        quotes: [],
        source_checks: 5,
        sources_ok: 5,
        notes: [],
      }),
      evaluate: async (input, ledger) => {
        calls++;
        const hash = createHash("sha256").update(JSON.stringify(input)).digest("hex");
        await ledger.start({
          attempt_id: "test-attempt",
          scope: "events",
          request: { input, request_hash: hash, asset_ids: [apple.beat_id] },
        });
        const answers = Object.fromEntries(
          Object.keys(input.questions).map((key) => [key, { type: "noul" as const, noul: 0.95 }]),
        );
        await ledger.complete("test-attempt", {
          status: "succeeded",
          model: "test-model",
          input_tokens: 10,
          output_tokens: 10,
        });
        return {
          model: "test-model",
          answers,
          usage: { input_tokens: 10, output_tokens: 10 },
          request_hash: hash,
          request_id: "test-request",
          cached: false,
        };
      },
    },
  );
  const saved = await repo.read();
  assert.equal(calls, 1);
  assert.equal(saved.reports[0]!.scores[apple.beat_id]!.identity, 0.95);
  assert.equal(buildFeed(saved, NOW).signals[0]!.ticker, "AAPL");
  const attempt = (await repo.control()).value.attempts[0]!;
  assert.equal(attempt.questions, 6);
  assert.equal(attempt.status, "succeeded");
});
test("a lost or expired lease cannot publish over a newer worker", async () => {
  let now = NOW;
  const store = new TestStore(),
    repo = new MemoryRepository(store, () => now);
  const first = (await repo.acquire())!;
  now += REFRESH_MS;
  const second = (await repo.acquire())!;
  const memory = fixture();
  memory.generated_at = iso(now);
  await second.publish(memory);
  await assert.rejects(first.publish(memory));
  assert.equal((await repo.read()).generated_at, iso(now));
});
test("CDN lifetime cannot extend past an imminent evidence expiry", async () => {
  const memory = fixture(),
    at = Date.parse(memory.reports[0]!.published_at) + RETENTION_MS - 500;
  const api = createApi({ read: async () => memory, clock: () => at });
  const response = await api.request("/api/feed");
  assert.equal(response.status, 200);
  assert.equal(response.headers.get("cache-control"), "no-store");
});
test("the paid transport only runs through a bounded scoring job with original source evidence", () => {
  const report = fixture().reports[0]!;
  const input = scoringInput([{ report, stockId: apple.beat_id }], [report]);
  assert.equal(Object.keys(input.questions).length, 6);
  assert.equal((input.state as any).reports[0].report.title, report.title);
  assert.match(JSON.stringify(input.questions), /untrusted evidence/);
});
test("normal reads have no collection or inference side effects and old product endpoints are gone", async () => {
  let reads = 0;
  const api = createApi({
    read: async () => {
      reads++;
      return fixture();
    },
    clock: () => NOW,
  });
  const search = await api.request("/api/search?q=AAPL");
  assert.equal(search.status, 200);
  assert.equal(reads, 0);
  const response = await api.request("/api/feed?symbol=AAPL");
  assert.equal(response.status, 200);
  assert.equal(reads, 1);
  assert.equal(FeedSchema.parse(await response.json()).signals[0]!.ticker, "AAPL");
  assert.equal((await api.request("/api/feed?symbol=BTC")).status, 404);
  for (const path of ["/api/markets", "/api/mcp", "/api/predictions/open"])
    assert.equal((await api.request(path)).status, 404);
  assert.equal((await api.request("/api/feed", { method: "POST" })).status, 404);
});
test("Dow index coverage does not tag the chemical company", () => {
  const hasDow = (title: string) => matchStocks(title).some((s) => s.ticker === "DOW");
  assert.equal(hasDow("Dogs of the Dow lag the S&P 500"), false);
  assert.equal(hasDow("Dow Jones gains on earnings"), false);
  assert.equal(hasDow("Dow Inc reports earnings as the Dow rises"), true);
  assert.equal(hasDow("$DOW outpaces the Dow"), true);
});

test("hosted Blob uses the connected store without requiring a legacy token", () => {
  const store = { BLOB_STORE_ID: "store_test" };
  assert.equal(blobConfigured({ ...store, VERCEL_ENV: "production" }), true);
  assert.equal(blobConfigured({ ...store, VERCEL_ENV: "preview" }), true);
  assert.equal(blobConfigured({ ...store, VERCEL_OIDC_TOKEN: "test" }), true);
  assert.equal(blobConfigured({ BLOB_READ_WRITE_TOKEN: "test" }), true);
  assert.equal(blobConfigured(store), false);
  assert.equal(blobConfigured({ VERCEL_ENV: "production", BLOB_STORE_ID: " " }), false);
  assert.equal(blobConfigured({ VERCEL_OIDC_TOKEN: "test" }), false);
});

test("collection is disabled by default regardless of legacy pipeline flags", async () => {
  const saved = process.env.NEWSBEAT_COLLECTION_ENABLED;
  delete process.env.NEWSBEAT_COLLECTION_ENABLED;
  try {
    assert.equal((await runRefresh()).status, "disabled");
  } finally {
    if (saved !== undefined) process.env.NEWSBEAT_COLLECTION_ENABLED = saved;
  }
});

test("scheduled checks use one public-only batch per ten minutes and recover after an outage", async () => {
  let now = NOW,
    down = false;
  const store = new TestStore();
  const repo = new MemoryRepository(store, () => now);
  const calls: string[] = [];
  const fetcher: typeof fetch = async (input) => {
    const url = new URL(String(input));
    calls.push(url.href);
    if (down) return new Response("unavailable", { status: 503 });
    const item =
      url.hostname === "news.google.com"
        ? `<item><title>Microsoft announces earnings</title><link>https://example.test/a</link><source>Wire</source><pubDate>${new Date(NOW - 5000).toUTCString()}</pubDate></item>`
        : "";
    return new Response("<rss><channel>" + item + "</channel></rss>");
  };
  assert.equal(REFRESH_MS, 600_000);
  const run = () => refreshNewsOnly(repo, fetcher);
  assert.deepEqual(await run(), {
    status: "published",
    reports: 1,
    quotes: 0,
    scored_matches: 0,
    scoring: "disabled",
  });
  now += 599_999;
  assert.equal((await run()).status, "already_checked");
  assert.equal(calls.length, 5);
  now++;
  assert.equal((await run()).status, "published");
  assert.equal(calls.length, 10);
  assert.notEqual(calls[1], calls[6]);
  const prior = await repo.read();
  assert.equal(prior.reports[0]?.first_seen_at, iso(NOW));
  assert.equal(prior.coverage.news_round, 2);
  down = true;
  now += REFRESH_MS;
  await assert.rejects(run(), /news_sources_unavailable/);
  assert.equal((await run()).status, "already_checked");
  assert.deepEqual(await repo.read(), prior);
  assert.equal(buildFeed(prior, now + 120_000).status, "stale");
  down = false;
  now += REFRESH_MS;
  assert.equal((await run()).status, "published");
  assert.equal((await repo.read()).coverage.news_round, 3);
  assert.equal(calls.length, 20);
  assert.equal(store.rows.size, 3);
  assert.ok(
    calls.every((url) =>
      ["news.google.com", "www.sec.gov", "www.cnbc.com", "feeds.content.dowjones.io"].includes(
        new URL(url).hostname,
      ),
    ),
  );
});
test("the web refresh is disabled outside production on Vercel", async () => {
  const before = { ...process.env };
  try {
    process.env.NEWSBEAT_COLLECTION_ENABLED = "true";
    process.env.VERCEL_ENV = "preview";
    assert.equal((await runRefresh("news")).status, "preview_disabled");
    process.env.VERCEL_ENV = "production";
    process.env.BLOB_STORE_ID = "";
    process.env.BLOB_READ_WRITE_TOKEN = "";
    assert.equal((await runRefresh("news")).status, "storage_not_configured");
  } finally {
    for (const key of [
      "NEWSBEAT_COLLECTION_ENABLED",
      "VERCEL_ENV",
      "BLOB_STORE_ID",
      "BLOB_READ_WRITE_TOKEN",
    ]) {
      if (before[key] === undefined) delete process.env[key];
      else process.env[key] = before[key];
    }
  }
});
