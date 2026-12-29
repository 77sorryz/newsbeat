import assert from "node:assert/strict";
import { test } from "node:test";
import { STOCKS } from "@rarebird/contracts";
import { collectNews, newsPlan } from "./providers.js";
import { EDGAR_SOURCE, EDGAR_URL } from "./providers/edgar.js";
import { deduplicate, developing, makeReport, mappingId } from "./matching.js";

const now = Date.parse("2026-12-29T22:00:00Z");
test("manual searches span the full catalog without skipping batches on quiet days", () => {
  const names = new Set<string>();
  const searchable = new Set(STOCKS.flatMap((s) => [s.label, ...s.keywords, "Dow Inc"]));
  for (let round = 0; round < 38; round++) {
    const plan = newsPlan(round);
    const group = plan.searches.slice(1).flat();
    assert.equal(new Set(group).size, 48);
    for (const term of group) {
      assert.ok(searchable.has(term), term);
      names.add(term);
    }
  }
  assert.equal(names.size, new Set(STOCKS.map((s) => s.label)).size);
  assert.notEqual(newsPlan(1).publisher.url, newsPlan(0).publisher.url);
  assert.equal(newsPlan(2).publisher.url, newsPlan(0).publisher.url);
});

test("one failed source keeps other reports and never triggers retries or an extra request", async () => {
  const requests: string[] = [];
  const item = (title: string, age = 30000) =>
    `<item><title>${title}</title><link>https://example.test/a</link><source>Wire</source><pubDate>${new Date(now - age).toUTCString()}</pubDate></item>`;
  const result = await collectNews(1, now, async (input, init) => {
    const url = String(input);
    requests.push(url);
    if (url === EDGAR_URL) {
      assert.match(new Headers(init?.headers).get("User-Agent") ?? "", /Newsbeat.*@/);
      return new Response("limited", { status: 429 });
    }
    const items = url.includes("news.google.com")
      ? [
          item("Tesla announces a battery recall"),
          item("Google confirms cyberattack on a model"),
          item("Best deals on Amazon for the holiday"),
          item("Walmart launches a pilot program", 3 * 3600_000),
          item("Tesla wins a new fleet contract", -1000),
          item("Tesla stock price today after technical analysis"),
        ].join("")
      : "";
    return new Response("<rss><channel>" + items + "</channel></rss>");
  });
  assert.equal(requests.length, 5);
  assert.equal(result.source_checks, 5);
  assert.equal(result.sources_ok, 4);
  assert.equal(result.notes.length, 1);
  assert.ok(requests.includes(newsPlan(1).publisher.url));
  assert.deepEqual(result.quotes, []);
  assert.deepEqual(result.reports.map((r) => r.title).sort(), [
    "Google confirms cyberattack on a model",
    "Tesla announces a battery recall",
  ]);
  assert.ok(result.reports.every(developing));
});

test("SEC reports key by accession, match verified issuers only and survive import", () => {
  const title = "AXON ENTERPRISE, INC. · Form 8-K · 8.01 Other events";
  const filing = (n: string) =>
    makeReport(
      title,
      "https://www.sec.gov/Archives/edgar/data/1069183/00016282802608141" +
        n +
        "/0001628280-26-08141" +
        n +
        "-index.htm",
      EDGAR_SOURCE,
      new Date(now - 30000).toISOString(),
      now,
    )!;
  const a = filing("1"),
    b = filing("2");
  assert.deepEqual(a.candidates, [STOCKS.find((s) => s.ticker === "AXON")!.beat_id]);
  assert.ok(developing(a));
  assert.notEqual(a.id, b.id);
  assert.notEqual(mappingId(a, a.candidates[0]!), mappingId(b, b.candidates[0]!));
  assert.equal(deduplicate([a], [a, b]).length, 2);
  assert.equal(
    makeReport(
      "Tesla announces earnings",
      "https://example.test/a",
      EDGAR_SOURCE,
      a.published_at,
      now,
    ),
    null,
  );
});

test("wire bylines collapse and original issuer context survives business filtering", () => {
  const title = "Google confirms cyberattack on internal systems";
  const report = (headline: string) =>
    makeReport(headline, "https://example.test/x", "Wire", new Date(now - 1000).toISOString(), now);
  const a = report(title)!;
  const b = report(title + " By Reuters")!;
  assert.equal(deduplicate([a], [b]).length, 1);
  assert.equal(report("An issuer cancels shares in a second block buyback"), null);
  for (const [headline, symbol] of [
    ["BSX Recalls Medical Devices", "BSX"],
    ["BILL Holdings sets a merger vote", "BILL"],
  ])
    assert.deepEqual(report(headline!)?.candidates, [
      STOCKS.find((s) => s.ticker === symbol)!.beat_id,
    ]);
});
