import { test } from "node:test";
import assert from "node:assert/strict";
import { STOCKS, useful, JudgmentSchema } from "./index.js";
test("the preserved catalog has unique company identities and no non-stock instruments", () => {
  assert.equal(STOCKS.length, 1528);
  assert.equal(new Set(STOCKS.map((s) => s.beat_id)).size, STOCKS.length);
  assert.ok(STOCKS.some((s) => s.ticker === "NVDA" && s.label === "NVIDIA"));
  assert.ok(STOCKS.some((s) => s.ticker === "AAPL"));
  assert.ok(!STOCKS.some((s) => ["BTC", "ETH", "SOL"].includes(s.ticker)));
});
test("a useful evidence judgment requires all three acceptance gates", () => {
  const judgment = JudgmentSchema.parse({
    identity: 0.95,
    relevance: 0.8,
    materiality: 0.7,
    novelty: 0.8,
    favorable: 0.7,
    adverse: 0.2,
    model: "test-model",
    request_hash: "test",
    scored_at: "2026-12-28T12:00:00.000Z",
    sequence: 1,
  });
  assert.equal(useful(judgment), true);
  for (const key of ["identity", "relevance", "materiality"] as const)
    assert.equal(useful({ ...judgment, [key]: 0.1 }), false);
});
