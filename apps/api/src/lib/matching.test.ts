import assert from "node:assert/strict";
import { test } from "node:test";
import { matchStocks } from "./matching.js";

const tickers = (title: string) => matchStocks(title).map((stock) => stock.ticker);

test("paired market indexes do not stand in for Dow Inc", () => {
  assert.deepEqual(tickers("Dow and S&P 500 see their first ‘death crosses’ since April 2025"), []);
  assert.deepEqual(tickers("S&P 500, Dow fall as Tesla issues recall"), ["TSLA"]);
  assert.deepEqual(tickers("Dow Inc cuts guidance as Dow and S&P 500 slide"), ["DOW"]);
  assert.deepEqual(tickers("$DOW outpaces Dow and S&P 500"), ["DOW"]);
});

test("a wrestling headline does not identify Rollins Inc", () => {
  assert.deepEqual(
    tickers(
      "Seth Rollins vs. Jacob Fatu, Intercontinental Title Match Added To January 11 WWE RAW",
    ),
    [],
  );
  assert.deepEqual(tickers("Rollins announces a quarterly dividend"), ["ROL"]);
  assert.deepEqual(tickers("Seth Rollins appears in a video for NYSE:ROL"), ["ROL"]);
});

test("a block transaction is not an alias for Block Inc", () => {
  assert.deepEqual(
    tickers(
      "Ascend Wellness Holdings Repurchases 5.6% of Shares in Block Transaction Under New Buyback Program",
    ),
    [],
  );
  assert.deepEqual(tickers("Block shares rise after a block transaction"), ["XYZ"]);
  assert.deepEqual(tickers("H&R Block transaction boosts earnings"), ["HRB"]);
  assert.deepEqual(tickers("Shares repurchased in a block transaction (XYZ)"), ["XYZ"]);
});

test("Nasdaq exchange, IPO and index references do not identify Nasdaq Inc", () => {
  for (const title of [
    "DocGo sets reverse split to address Nasdaq bid-price compliance",
    "Compower regains Nasdaq minimum bid price compliance",
    "LeonaBio reports inducement grant under Nasdaq listing rule 5635",
    "A.D.A.M. Innovations files for Nasdaq IPO",
    "S&P 500, Nasdaq end lower as AI worries stir caution",
    "US Stock Market Today: Dow and Nasdaq fall after the auction",
    "Nasdaq, Dow climb on earnings",
    "The fund is crushing the Nasdaq",
    "Form 25-NSE filed by Nasdaq Stock Market LLC",
  ])
    assert.deepEqual(tickers(title), [], title);
  assert.deepEqual(tickers("Chip demand update (NASDAQ: NVDA)"), ["NVDA"]);
  assert.deepEqual(tickers("Amazon shares calmer than Nasdaq-100"), ["AMZN"]);
  assert.deepEqual(tickers("Nasdaq, Inc. raises dividend"), ["NDAQ"]);
  assert.deepEqual(tickers("Nasdaq reports record revenue"), ["NDAQ"]);
  assert.deepEqual(tickers("Nasdaq-100 outpaces $NDAQ"), ["NDAQ"]);
});

test("analyst targets and Amazon geography do not create stock matches", () => {
  assert.deepEqual(
    tickers("USA Rare Earth stock rallies despite steep Wall Street target cuts"),
    [],
  );
  assert.deepEqual(tickers("Tesla shares rise despite price target cut"), ["TSLA"]);
  assert.deepEqual(tickers("Brazil Amazon lakes are drying amid El Niño-fueled drought"), []);
  assert.deepEqual(tickers("Target cuts guidance after quarterly earnings"), ["TGT"]);
  assert.deepEqual(tickers("Amazon Prime Air drone delivery expands"), ["AMZN"]);
});
