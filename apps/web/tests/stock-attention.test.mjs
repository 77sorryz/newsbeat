import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { StockAttentionResponseSchema } from "@rarebird/contracts";

const now = Date.parse("2026-12-02T20:00:00.000Z");
function fixture(status = "ready", at = now) {
  const date = offset => new Date(at + offset).toISOString();
  return {
    status, asset: "equity", gates: { identity: .85, relevance: .7 }, generated_at: date(0), valid_until: date(60000), method: "asset-attention-v1",
    window: { start: date(-4 * 3600000), end: date(0), hours: 4, clock: "published_at" },
    ranking: [{ rank: 1, beat_id: "test-only-exact-stock", ticker: "TEST", label: "TEST ONLY Stock", score: 63.4, eligible_reports: 3, evidence_clusters: 2, suppressed_reports: 1, contributing_clusters: 2, source_count: 2, latest_source_at: date(-3600000), evidence: [
      { report_id: "test-report-1", title: "TEST ONLY strongest original headline", url: "https://example.com/test-only-report", source: "TEST ONLY Wire", published_at: date(-3600000), identity: .98, relevance: .95, novelty: .9, materiality: .8, product: .67032, recency_weight: Math.SQRT1_2, contribution: .474, cluster_reports: 2, model: "TEST-model", request_hash: "TEST-hash", scored_at: date(-3000000) },
      { report_id: "test-report-2", title: "TEST ONLY second cluster", url: "https://example.com/test-only-second", source: "TEST ONLY News", published_at: date(-7200000), identity: .9, relevance: .8, novelty: .7, materiality: .6, product: .3024, recency_weight: .5, contribution: .1512, cluster_reports: 1, model: "TEST-model", request_hash: "TEST-other-hash", scored_at: date(-3000000) },
    ] }],
    coverage: { catalog_assets: 1528, feed_rows_in_window: 3, feed_rows_ahead_of_cursor: 0, mapping_candidates: 3, complete_mappings: 3, pending_mappings: 0, failed_mappings: 0, incomplete_mappings: 0, excluded_mappings: 0, pending_comparisons: 0, failed_comparisons: 0, grouping_truncated: false, eligible_mappings: 3, ranked_stocks: 1, returned_stocks: 1, mapping_limit: 500, truncated: false, worker_last_success_at: date(-60000), worker_status: "ok", worker_fresh: true, latest_source_at: date(-3600000) },
    limitations: ["TEST ONLY fixture limitation"],
  };
}

test("attention fixtures validate through the shared contract, including every status and coverage gap", () => {
  for (const status of ["ready", "partial", "empty", "unavailable"]) {
    const data = fixture(status);
    if (status === "empty" || status === "unavailable") data.ranking = [];
    assert.equal(StockAttentionResponseSchema.safeParse(data).success, true, status);
  }
  const data = fixture("partial"); data.coverage.feed_rows_ahead_of_cursor = 7;
  assert.equal(StockAttentionResponseSchema.safeParse(data).success, true);
  for (const corrupt of [d => { d.ranking[0].score = 101; }, d => { d.ranking[0].evidence[0].recency_weight = null; }, d => { d.coverage.pending_mappings = -1; }, d => { delete d.coverage.feed_rows_ahead_of_cursor; }, d => { delete d.coverage.pending_comparisons; }, d => { d.coverage.failed_comparisons = -1; }, d => { d.coverage.grouping_truncated = "yes"; }, d => { d.valid_until = "invalid"; }]) {
    const invalid = fixture(); corrupt(invalid);
    assert.equal(StockAttentionResponseSchema.safeParse(invalid).success, false);
  }
});

test("asset prices and reporting appear before the wider market feed, sharing the same refresh revision", () => {
  const source = readFileSync(new URL("../components/site/market-terminal.tsx", import.meta.url), "utf8");
  assert.match(source, /const attention = useAttentionFeed\(isStock \? "equity" : "crypto", revision, "expiry"\)/);
  assert.match(source, /<MarketSpotlightPanel \{\.\.\.screen\} asset=\{isStock \? "equity" : "crypto"\} \/>/);
  assert.ok(source.indexOf('<div className="tw-main-price">') < source.indexOf("<MarketSpotlightPanel "));
  assert.ok(source.indexOf("<TraderEvidencePanel ") < source.indexOf("<MarketSpotlightPanel "));
  assert.match(source, /href="#market-attention"/);
});
