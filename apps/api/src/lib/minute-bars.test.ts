import { test, type TestContext } from "node:test";
import assert from "node:assert/strict";
import { STOCKS } from "@rarebird/contracts";
import { fetchMinuteBars, stocksConfigured } from "./minute-bars.js";

const stop = Date.parse("2026-12-30T16:10:00Z");
const now = stop + 29_000;
const bar = (minutes: number) => ({
  t: new Date(stop - minutes * 60_000).toISOString(),
  o: 100,
  c: 101,
  h: 102,
  l: 99,
});

function setup(t: TestContext) {
  const saved = process.env;
  process.env = {
    ...saved,
    ALPACA_API_KEY: "",
    ALPACA_SECRET_KEY: " ",
    APCA_API_KEY_ID: "offline",
    APCA_API_SECRET_KEY: "test-secret",
  };
  t.after(() => {
    process.env = saved;
  });
}

test("one stock request uses exact catalog symbols, bounded time and completed minute closes", async (t) => {
  setup(t);
  const calls: URL[] = [];
  const symbols = [
    "AAPL",
    "AAPL",
    "BRK.B",
    "MSFT,GOOG",
    "F",
    "TSLA",
    "MSFT",
    "AMZN",
    "NVDA",
    "PFE",
    "WMT",
    "V",
    "DIS",
    "META",
    "IBM",
  ];
  const rows = await fetchMinuteBars(symbols, now, "iex", async (input, init) => {
    calls.push(new URL(String(input)));
    assert.equal(new Headers(init?.headers).get("APCA-API-KEY-ID"), "offline");
    assert.equal(new Headers(init?.headers).get("APCA-API-SECRET-KEY"), "test-secret");
    assert.equal(init?.redirect, "error");
    assert.ok(init?.signal);
    return Response.json({
      bars: {
        AAPL: [bar(1), bar(64), bar(65), bar(0), bar(-1)],
        "BRK.B": [bar(2)],
        IBM: [bar(1)],
        GOOG: [bar(1)],
      },
      next_page_token: null,
    });
  });
  assert.equal(calls.length, 1);
  const url = calls[0]!;
  assert.equal(url.origin + url.pathname, "https://data.alpaca.markets/v2/stocks/bars");
  assert.deepEqual(Object.fromEntries(url.searchParams), {
    symbols: "AAPL,BRK.B,F,TSLA,MSFT,AMZN,NVDA,PFE,WMT,V,DIS,META,IBM",
    feed: "iex",
    timeframe: "1Min",
    adjustment: "raw",
    asof: "-",
    start: bar(64).t,
    end: bar(1).t,
    sort: "asc",
    limit: "833",
  });
  assert.deepEqual([...rows.keys()], ["AAPL", "BRK.B", "IBM"]);
  assert.deepEqual(rows.get("AAPL"), [
    { end: stop - 63 * 60_000, close: 101, high: 102, low: 99 },
    { end: stop, close: 101, high: 102, low: 99 },
  ]);
});

test("inconsistent prices, malformed timestamps and duplicate minutes invalidate only that issuer", async (t) => {
  setup(t);
  const rows = await fetchMinuteBars(
    ["AAPL", "TSLA", "AMZN", "MSFT", "NVDA", "F"],
    now,
    "sip",
    async () =>
      Response.json({
        bars: {
          AAPL: [bar(1), { ...bar(1), c: 102 }],
          TSLA: [bar(1), { ...bar(2), h: 100 }],
          AMZN: [{ ...bar(1), l: 101 }],
          MSFT: [bar(1.5)],
          NVDA: [{ ...bar(1), c: "101" }],
          F: [bar(1)],
        },
      }),
  );
  assert.deepEqual([...rows.keys()], ["F"]);
});

test("no request for unmatched symbols or missing credentials and no retry on invalid pages", async (t) => {
  setup(t);
  let calls = 0;
  const fail: typeof fetch = async () => {
    calls++;
    throw new Error("test-secret");
  };
  assert.equal(stocksConfigured(), true);
  await fetchMinuteBars(["aapl", "BRK-B", ""], now, "iex", fail);
  assert.equal(calls, 0);
  for (const fetcher of [
    fail,
    async () => {
      calls++;
      return Response.json({ bars: { AAPL: [bar(1)] }, next_page_token: "next" });
    },
    async () => {
      calls++;
      return new Response("test-secret", { status: 429 });
    },
  ])
    await assert.rejects(fetchMinuteBars(["AAPL"], now, "iex", fetcher), {
      message: "stock_bars_unavailable",
    });
  assert.equal(calls, 3);
  delete process.env.APCA_API_SECRET_KEY;
  assert.equal(stocksConfigured(), false);
  assert.equal((await fetchMinuteBars(["AAPL"], now, "iex", fail)).size, 0);
  assert.equal(calls, 3);
});

test("64 fully traded tickers fit one bounded page and short editions request only needed minutes", async (t) => {
  setup(t);
  const symbols = STOCKS.slice(0, 70).map((s) => s.ticker);
  const queries: URLSearchParams[] = [];
  for (const window of [64, 11, 4]) {
    const results = await fetchMinuteBars(
      symbols,
      now,
      "iex",
      async (input) => {
        const params = new URL(String(input)).searchParams;
        queries.push(params);
        const bundle = Object.fromEntries(
          params
            .get("symbols")!
            .split(",")
            .map((symbol) => [
              symbol,
              Array.from({ length: window }, (_, i) => ({
                ...bar(i + 1),
                n: 35,
                v: 200000,
                vw: 100.6623,
              })),
            ]),
        );
        return Response.json({ bars: bundle, next_page_token: null });
      },
      window,
    );
    assert.equal(results.size, 64);
    assert.equal(results.get(symbols[63]!)?.length, window);
    const query = queries.at(-1)!;
    assert.equal(query.get("start"), bar(window).t);
    assert.equal(query.get("limit"), String(window * 64 + 1));
  }
  assert.equal(queries.length, 3);
});
