import assert from "node:assert/strict";
import test from "node:test";
import { SEED_BEATS } from "@rarebird/contracts";
import { jobId } from "./event-flow.js";
import { iso, type Report } from "./memory.js";
import { headlineKey, screenReports } from "./news-screen.js";

const now = Date.parse("2026-12-20T14:00:00Z");
const bitcoin = SEED_BEATS.find(b => b.asset === "crypto" && b.ticker === "BTC")!.beat_id;
function story(id: string, title: string, age = 0): Report {
  return { id, title, source: "Wire", url: "https://example.test/" + id, candidates: [bitcoin],
    published_at: iso(now - age), first_seen_at: iso(now), scores: {} };
}
const screen = (rows: Report[], attempted = new Set<string>()) => screenReports(rows, [], attempted, now, true);

test("quote widgets, return calculators, advertisements and speculative prompts leave room for actual changes", () => {
  const noise = [
    "Bitcoin (BTC) live price, charts and market cap",
    "Bitcoin to USD converter and live rates",
    "If you invested $1,000 in Bitcoin a year ago, here's how much you'd have today",
    "Should you buy Bitcoin before the next rally?",
    "Paid content: Bitcoin rival launches presale",
    "Partner content | Bitcoin rival announces a token burn",
    "Bitcoin breaks above $95,000",
    "Bitcoin trades at $91,000 today",
  ];
  const updates = [
    "Bitcoin breaks above $95,000 after exchange halts withdrawals",
    "Bitcoin miner revises guidance as Bitcoin trades at $91,000 today",
    "Regulator orders Bitcoin exchange to halt paid content",
    "Bitcoin fund files to convert shares to USD",
    "Bitcoin exchange launches a live price oracle for lenders",
    "Bitcoin to USD converter halts withdrawals after security breach",
    "Court rules against Bitcoin investment adviser",
  ];
  const rows = [...noise, ...updates].map((title, i) => story(String(i), title));
  const result = screen(rows);
  assert.deepEqual(result.reports.map(r => r.title).sort(), updates.sort());
  assert.equal(result.irrelevant, noise.length);
  assert.equal(result.candidates, rows.length);
});

test("wire labels and equivalent currency and percentage formatting keep the original article and clock", () => {
  const first = story("first", "Bitcoin miner announces a $12.5 million buyback, 5 percent of shares", 180_000);
  const copy = { ...story("copy", "UPDATE 1-Bitcoin miner announces $12.5M buyback, 5% of shares | News Desk"), source: "News Desk" };
  const result = screen([copy, first]);
  assert.equal(result.duplicates, 1);
  assert.deepEqual(result.reports, [first]);
  const key = (title: string) => headlineKey({ title, source: "Wire" });
  assert.equal(key("FLASH: Bitcoin ETF net flows +$100,000"), key("Bitcoin ETF net flows +$100000"));
  assert.equal(key("Bitcoin ETF net flows +$1,000M"), key("Bitcoin ETF net flows +$1000 million"));
  assert.notEqual(key("Bitcoin ETF net flows - $10M"), key("Bitcoin ETF net flows + $10M"));
  const headline = "Bitcoin ETF net flows +$12.5M Tuesday at 4:30 PM";
  for (const change of ["-$12.5M", "+$12.6M", "+$12.5B", "+€12.5M"]) {
    assert.notEqual(key(headline), key(headline.replace("+$12.5M", change)));
  }
  for (const change of ["Tuesday at 4:31 PM", "Wednesday at 4:30 PM", "Tuesday at 4:30 AM"]) {
    assert.notEqual(key(headline), key(headline.replace("Tuesday at 4:30 PM", change)));
  }
  assert.notEqual(key(first.title), key(copy.title.replace("announces", "cancels").replace(" | News Desk", "")));
  assert.notEqual(key(first.title), key(first.title + "?"));
});

test("a paid judgment stays on its original report and asset across differently formatted wire copies", () => {
  const ether = SEED_BEATS.find(b => b.asset === "crypto" && b.ticker === "ETH")!.beat_id;
  const first = story("reviewed", "Bitcoin and Ethereum issuer announces a $3 billion treasury", 4_000_000);
  first.scores[bitcoin] = { identity: .98, relevance: .85, novelty: .85, materiality: .74, favorable: .25, adverse: .15,
    model: "fixture", request_hash: "test-hash", scored_at: iso(now - 3_900_000), sequence: 1 };
  const copy = story("copy", "UPDATE 2 - Bitcoin and Ethereum issuer announces $3bn treasury");
  copy.candidates.push(ether);
  const result = screen([copy, first]);
  assert.deepEqual(result.reports, [{ ...copy, candidates: [ether] }, first]);
  assert.equal(result.duplicates, 1);
});

test("an unresolved reservation prevents a retry but cannot extend the original publication window", () => {
  const first = story("first", "Bitcoin issuer files a new fund proposal", 3_600_000);
  const copy = story("copy", "Breaking: Bitcoin issuer files new fund proposal", 60_000);
  const attempted = new Set([jobId("mapping", copy.id, bitcoin)]);
  assert.deepEqual(screen([copy, { ...first, published_at: iso(now - 120_000) }], attempted).reports, [copy]);
  const result = screen([copy, first], attempted);
  assert.equal(result.older, 1);
  assert.equal(result.duplicates, 1);
  assert.deepEqual(result.reports, []);
});
