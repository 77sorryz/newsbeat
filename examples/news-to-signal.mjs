/**
 * Offline walkthrough using explicit synthetic news, judgments and observations.
 * No provider is contacted and no state is written. Run after npm run build:core.
 */
import { parseArgs } from "node:util";
import { fileURLToPath } from "node:url";
import { resolve } from "node:path";
import { STOCKS } from "@rarebird/contracts";
import { emptyMemory, makeReport, buildFeed, iso } from "@rarebird/api/core";

export function createDemo() {
  const now = Date.parse("2026-01-15T14:30:00.000Z");
  const company = STOCKS.find((stock) => stock.ticker === "NVDA");
  const snapshot = emptyMemory();
  snapshot.epoch = "offline-demo";
  snapshot.generated_at = iso(now);

  // This fictional headline demonstrates company matching and source provenance.
  const report = makeReport(
    "NVIDIA raises revenue guidance after new orders",
    "https://example.invalid/nvidia-guidance",
    "Synthetic example publisher",
    iso(now - 10 * 60_000),
    now - 9 * 60_000,
  );
  if (!company || !report) throw new Error("The demo company could not be resolved");

  // These fixture judgments stand in for a validated TypeSafe response.
  report.scores[company.beat_id] = {
    identity: 0.98,
    relevance: 0.93,
    novelty: 0.85,
    materiality: 0.82,
    favorable: 0.8,
    adverse: 0.1,
    model: "synthetic-fixture",
    request_hash: "synthetic-example-no-model-request",
    scored_at: iso(now),
    sequence: 1,
  };
  snapshot.reports = [report];

  // One observation before publication, one after discovery. Both are fictional.
  snapshot.samples[company.beat_id] = [
    [now - 15 * 60_000, 100],
    [now, 100.1],
  ];
  snapshot.quotes[company.beat_id] = {
    beat_id: company.beat_id,
    symbol: company.ticker,
    price: 100.1,
    observed_at: iso(now),
    collected_at: iso(now),
    provider: "alpaca",
    source_url: "https://alpaca.markets/data",
    kind: "trade",
    feed: "iex",
    prior_close: 100,
    change_percent: 0.1,
  };
  snapshot.coverage = {
    news_requests: 1,
    news_sources: 1,
    stock_quotes: 1,
    scoring: "ready",
    notes: ["Synthetic offline fixture. No collection or model request was made."],
    reports_truncated: false,
  };
  const feed = buildFeed(snapshot, now);
  return { data_source: "synthetic_offline_example", feed };
}

export function printDemo(json = false) {
  const result = createDemo();
  if (json) {
    console.log(JSON.stringify(result, null, 2));
    return;
  }
  const signal = result.feed.signals[0];
  console.log("Newsbeat · offline walkthrough");
  console.log(
    "All news, judgments and prices below are synthetic fixtures. No network calls or writes.",
  );
  console.log();
  if (!signal) {
    console.log(
      "No finding passed the evidence checks. Inspect the JSON output for the collected report and judgments.",
    );
    return;
  }
  console.log(`${signal.ticker} · ${signal.company}`);
  console.log(signal.headline);
  console.log(`Finding: ${signal.kind}`);
  console.log(`Measured reaction: ${signal.market.reaction_percent.toFixed(2)}%`);
  console.log(`Source: ${signal.evidence[0].source}`);
  console.log(`Window: ${signal.market.reaction_start} → ${signal.market.reaction_end}`);
  console.log();
  console.log("Try --json for the validated feed, evidence and original fixture judgments.");
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { values } = parseArgs({ options: { json: { type: "boolean", default: false } } });
  printDemo(values.json);
}
