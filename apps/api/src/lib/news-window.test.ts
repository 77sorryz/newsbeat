import assert from "node:assert/strict";
import test from "node:test";
import { SEED_BEATS } from "@rarebird/contracts";
import { emptyMemory, iso } from "./memory.js";
import { newsWindow } from "./news-window.js";

const now = Date.parse("2026-12-20T14:00:00Z");
const bitcoin = SEED_BEATS.find(b => b.asset === "crypto" && b.ticker === "BTC")!.beat_id;

test("a measured swing within the first minute counts even if it reverses, quiet still needs a full minute", () => {
  const memory = emptyMemory(), published = iso(now - 20_000);
  const check = () => newsWindow(memory, now)(bitcoin, published);
  memory.samples[bitcoin] = [[now - 30_000, 100], [now - 10_000, 100.5], [now, 100]];
  assert.equal(check(), "moved");
  memory.samples[bitcoin] = [[now - 30_000, 100], [now, 100.4]];
  assert.equal(check(), "unknown");
  memory.samples[bitcoin] = [[now - 30_000, 101], [now - 25_000, 100], [now, 100]];
  assert.equal(check(), "unknown", "a completed pre-publication swing is outside the check");
});

test("a rapid post-report odds swing vetoes a quiet price path even without a pre-report book", () => {
  const memory = emptyMemory(), published = iso(now - 120_000);
  memory.samples[bitcoin] = [[now - 180_000, 100], [now, 100.1]];
  const samples = [{ at: now - 20_000, value: 49 }, { at: now, value: 51 }];
  memory.polymarket = { checked_at: now, catalog_at: now, tracks: [{
    ticker: "BTC", beat_id: bitcoin, condition: "0x" + "1".repeat(64), token: "123", strike: 46000,
    expires: now + 3_600_000, current: true, samples,
  }] };
  assert.equal(newsWindow(memory, now)(bitcoin, published), "moved");
  samples[1]!.value = 50;
  assert.equal(newsWindow(memory, now)(bitcoin, published), "price_only");
});
