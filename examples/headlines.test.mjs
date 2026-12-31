import test from "node:test";
import assert from "node:assert/strict";
import { matchStocks } from "@rarebird/api/matcher";
import cases from "./headlines.json" with { type: "json" };

test("the playground has distinct headline examples", () => {
  assert.ok(cases.length > 0);
  const names = cases.map(({ headline }) => headline.trim().toLowerCase());
  assert.equal(new Set(names).size, cases.length, "A headline appears twice");
});

for (const { headline, expected } of cases) {
  test("Company matches for " + headline, () => {
    assert.equal(headline, headline.trim(), "Remove leading and trailing spaces");
    assert.ok(headline.length >= 12 && headline.length <= 500, "Use 12 to 500 characters");
    assert.ok(Array.isArray(expected), 'Expected tickers must be a list, e.g. ["AAPL"] or []');
    const tickers = matchStocks(headline).map((stock) => stock.ticker);
    assert.deepEqual(tickers.sort(), [...expected].sort());
  });
}
