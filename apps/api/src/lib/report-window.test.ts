import assert from "node:assert/strict";
import { test } from "node:test";
import { STOCKS, type Report } from "@rarebird/contracts";
import { emptyMemory, iso, RETENTION_MS } from "./memory.js";
import { buildFeed } from "./signals.js";

const now = Date.parse("2026-12-30T10:00:00Z");
const report = (i: number, ...issuers: number[]): Report => ({
  id: "report-" + i,
  title: "Issuer announces an agreement " + i,
  url: "https://example.test/news/" + i,
  source: "Test Wire",
  published_at: iso(now - (i + 1) * 60_000),
  first_seen_at: iso(now - i * 60_000),
  candidates: issuers.map((index) => STOCKS[index]!.beat_id),
  scores: {},
});
const edition = (reports: Report[]) => ({
  ...emptyMemory(),
  generated_at: iso(now),
  reports,
});

test("the public window preserves full reports and publication order while making room for other issuers", () => {
  const repeats = Array.from({ length: 105 }, (_, i) => report(i, 0));
  const joint = report(105, 0, 1, 2);
  const individual = report(107, 3);
  const expired = { ...report(108, 4), published_at: iso(now - RETENTION_MS) };
  const memory = edition([...repeats, joint, report(106, 2), individual, expired]);
  const feed = buildFeed(memory, now);
  assert.equal(feed.coverage.reports, 108);
  assert.equal(feed.coverage.pending_matches, 110);
  assert.deepEqual(feed.reports, [...repeats.slice(0, 98), joint, individual]);
  const scoped = buildFeed(memory, now, undefined, STOCKS[0]!.ticker);
  assert.equal(scoped.coverage.reports, 106);
  assert.deepEqual(scoped.reports, repeats.slice(0, 100));
});

test("a crowded edition keeps the newest 21 even when more issuers compete for space", () => {
  const rows = Array.from({ length: 130 }, (_, i) => report(i, i < 23 ? 0 : i));
  assert.deepEqual(buildFeed(edition(rows), now).reports, [
    ...rows.slice(0, 21),
    ...rows.slice(23, 102),
  ]);
  const short = rows.slice(0, 100);
  assert.deepEqual(buildFeed(edition(short), now).reports, short);
});
