import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import ts from "typescript";

const source = readFileSync(new URL("../lib/scan-match.ts", import.meta.url), "utf8");
const { outputText } = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
});
const module = { exports: {} };
new Function("module", "exports", outputText)(module, module.exports);
const { scanMatches, marketTopic, browseMarkets } = module.exports;

const poly = (slug, title) => ({
  id: "polymarket:" + slug, kind: "polymarket", categoryLabel: "Polymarket", subject: "Yes",
  title, venueUrl: "https://polymarket.com/event/btc-december/" + slug, evidence: [],
});
const btc = poly("btc-100k", "Will the price of Bitcoin be above $100,000 on December 27, 2026?");
const similar = [
  poly("btc-110k", btc.title.replace("100,000", "110,000")),
  poly("btc-below", btc.title.replace("above", "below")),
  poly("eth", btc.title.replace("Bitcoin", "Ethereum")),
  poly("btc-28", btc.title.replace("27,", "28,")),
  poly("btc-2027", btc.title.replace("2026", "2027")),
  poly("btc-nov", btc.title.replace("December", "November")),
  { ...btc, id: "asset:btc", kind: "crypto", subject: "BTC" },
  { ...btc, id: "asset:stock", kind: "stock", subject: "COIN" },
  btc,
];
const eventUrl = "https://kalshi.com/markets/kxpresnomd/democratic-primary-winner/kxpresnomd-28";
const kalshi = (suffix, subject) => ({
  id: "kalshi:KXPRESNOMD-28-" + suffix, kind: "kalshi", categoryLabel: "Kalshi",
  title: "Who will win the Democratic presidential nomination in 2028?", subject,
  venueUrl: eventUrl + "?op_market_ticker=KXPRESNOMD-28-" + suffix,
});
const gavin = kalshi("GN", "Gavin Newsom"), mark = kalshi("MK", "Mark Kelly");

test("noisy OCR keeps the original unlinked contract and rejects nearby strikes, sides, dates and assets", () => {
  const before = structuredClone(similar);
  const result = scanMatches(similar, "POLYMARKET\nPortfolio $1,100\nBTC above $100k\non Dec. 27th 2026?\nBuy Yes 55¢  No 45¢\n$2.5m Vol.");
  assert.deepEqual(result, [btc]);
  assert.equal(result[0], btc);
  assert.deepEqual(similar, before);
  assert.deepEqual(scanMatches(similar, btc.title), [btc]);
  assert.deepEqual(scanMatches(similar, "Bitcoin above $120,000 on December 27, 2026?"), []);
});

test("specific event outcomes and named contenders must match, even with identical question stems", () => {
  const nomination = "Who will win the Democratic presidential nomination in 2028?";
  assert.deepEqual(scanMatches([mark, gavin], "Kalshi\n" + nomination + "\nGavin Newsom\nBUY YES 20¢"), [gavin]);
  assert.deepEqual(scanMatches([mark, gavin], nomination + " Jon Ossoff"), []);
  const teams = ["Boston Celtics", "Los Angeles Lakers"].map(team =>
    poly(team, "Will the " + team + " win the 2027 NBA Championship?"));
  assert.deepEqual(scanMatches(teams, "Will the Miami Heat win the 2027 NBA Championship?"), []);
  assert.deepEqual(scanMatches(teams, "Boston Celtics win the 2027 NBA championship"), [teams[0]]);
});

test("Kalshi rows with the Yes subtitle appended to the question keep the exact named outcome", () => {
  const rows = [mark, gavin].map(row => ({ ...row, title: row.title + " · " + row.subject, subject: "Yes" }));
  assert.deepEqual(scanMatches(rows, "KALSHI\n" + mark.title + "\nMark Kelly 15% chance\nYes 15¢ No 85¢"), [rows[0]]);
  assert.deepEqual(scanMatches(rows, mark.title + "\nKelly Clarkson"), []);
});

test("quote digits cannot override dates, missing years can match, and wrapped tokens are separate assets", () => {
  assert.deepEqual(scanMatches(similar, "BTC above $100K on Dec 27, 2026\nBuy Yes 28¢"), [btc]);
  assert.deepEqual(scanMatches([btc], "BTC above $100,000 on Dec 27"), [btc]);
  assert.deepEqual(scanMatches([btc], "BTC above $100,000 on 12/27/2026"), [btc]);
  assert.deepEqual(scanMatches([btc], "BTC above $100,000 on 12/28/2026"), []);
  for (const other of ["Bitcoin Cash", "Wrapped Bitcoin", "Bitcoin not", "Ethereum"]) {
    assert.deepEqual(scanMatches([btc], btc.title.replace("Bitcoin", other)), []);
  }
});

test("two similar quarter-hour questions stay separate when OCR inserts spaces around the clock", () => {
  const early = poly("early", "Bitcoin Up or Down - December 25, 12:45PM-1:00PM ET");
  const late = poly("late", "Bitcoin Up or Down - December 25, 1:00PM-1:15PM ET");
  assert.deepEqual(scanMatches([early, late], "Bitcoin Up or Down\nDec 25, 12:45 PM – 1 PM ET\nUp 56¢ Down 44¢"), [early]);
});

test("separates Fed actions and quantities without relying on general words or source headlines", () => {
  const cut = poly("fed-cut", "Will the Fed decrease interest rates by 25 bps after the January 2027 meeting?");
  const hike = poly("fed-hike", cut.title.replace("decrease", "increase"));
  const more = poly("fed-50", cut.title.replace("25", "50"));
  const before = poly("fed-before", cut.title.replace("after", "before"));
  assert.deepEqual(scanMatches([before, cut], cut.title), [cut]);
  assert.deepEqual(scanMatches([hike, more, cut], "Federal Reserve cuts rates 25bps January 2027"), [cut]);
  assert.deepEqual(scanMatches([hike, more, cut], "Fed holds rates in Jan 2027"), []);
  const unrelated = { ...hike, evidence: [{ title: btc.title }] };
  for (const text of ["", "  ", "BUY YES 57¢ NO 43¢ Trade Volume 1D", "above 100,000", "Dec 27 2026", "Will the price be?", btc.title]) {
    assert.deepEqual(scanMatches([unrelated], text), []);
  }
});

test("prefer concrete phrases and preserve venue identity when more than one book has the question", () => {
  const other = { ...btc, kind: "kalshi", categoryLabel: "Kalshi", id: "kalshi:1", venueUrl: null };
  assert.deepEqual(scanMatches([other, btc], "Polymarket\n" + btc.title), [btc]);
  assert.deepEqual(scanMatches([btc, other], "Kalshi\n" + btc.title), [other]);
  const short = poly("short", "Bitcoin above $100,000?");
  assert.equal(scanMatches([short, btc], btc.title)[0], btc);
});

test("venue URLs are authoritative, including market slugs, event groups and exact Kalshi tickers", () => {
  const rows = [mark, gavin, btc, similar[0]];
  assert.deepEqual(scanMatches(rows, "https://www.polymarket.com/event/btc-december/btc-100k/?tid=111"), [btc]);
  assert.deepEqual(scanMatches(rows, "polymarket.com/market/btc-100k"), [btc]);
  assert.deepEqual(new Set(scanMatches(rows, "https://polymarket.com/event/btc-december")), new Set([btc, similar[0]]));
  assert.deepEqual(scanMatches(rows, gavin.venueUrl + "&ref=test"), [gavin]);
  assert.deepEqual(new Set(scanMatches(rows, eventUrl)), new Set([gavin, mark]));
  for (const url of [gavin.venueUrl + "X", "https://polymarket.com/event/other/btc-100k",
    "https://polymarket.com/market/bitcoin-above-100k-on-dec-27-2026",
    "https://kalshi.com.example.com/markets/" + gavin.id, "https://other.example/bitcoin-above-100k",
    "https://polymarket.com/event/btc-december/%zz"]) assert.deepEqual(scanMatches(rows, url), []);
});

test("deduplicate exact contracts, retain distinct outcomes, cap at five and respect a smaller limit", () => {
  const rows = Array.from({ length: 10 }, (_, n) => kalshi("C" + n, "Candidate " + n));
  const input = [rows[0], { ...rows[0], id: "copy" }, ...rows];
  assert.equal(scanMatches(input, eventUrl, 99).length, 5);
  assert.equal(new Set(scanMatches(input, eventUrl).map(r => r.venueUrl)).size, 5);
  assert.equal(scanMatches(input, eventUrl, 2).length, 2);
  assert.deepEqual(scanMatches(input, eventUrl, 0), []);
  assert.deepEqual(scanMatches(input, eventUrl), scanMatches(input, eventUrl));
});

const lakers = poly("la", "Will the Los Angeles Lakers win the NBA championship?");
const fed = poly("rates", "Will the Federal Reserve cut rates by 25 bps in January?");
const ai = poly("ai", "Will a US AI company go public in 2027?");
const model = poly("model", "Will OpenAI release a new model this month?");
const snow = poly("snow", "Will it snow in London this weekend?");
const catalog = [btc, gavin, lakers, fed, mark, ai, model, snow, similar[2]];

test("browse topics use the contract itself and do not treat venue names or evidence as topic data", () => {
  assert.deepEqual(catalog.map(marketTopic), [
    "Crypto", "Politics", "Sports", "Business", "Politics", "Business", "Business", "Other", "Crypto",
  ]);
  assert.equal(marketTopic({ ...snow, evidence: [{ title: "Bitcoin" }] }), "Other");
  assert.deepEqual(browseMarkets(catalog, "", "All"), catalog);
  assert.deepEqual(browseMarkets(catalog, "  ", "Politics"), [gavin, mark]);
  assert.deepEqual(browseMarkets(catalog, "kalshi", "Crypto"), []);
  assert.deepEqual(browseMarkets(catalog, "lakers", "Sports"), [lakers]);
  assert.deepEqual(browseMarkets(catalog, "London", "Other"), [snow]);
});

test("browse accepts short exact terms, outcomes, team names, venues and aliases without weakening scan", () => {
  const before = structuredClone(catalog);
  for (const [query, expected] of [
    ["BTC", [btc]], ["Bitcoin", [btc]], ["BTC $100k", [btc]], ["ETH", [similar[2]]],
    ["Fed", [fed]], ["NBA", [lakers]], ["Los Angeles Lakers", [lakers]], ["LA Lakers", [lakers]], ["AI", [ai]],
    ["KXPRESNOMD-28-GN", [gavin]],
    ["US", [ai]], ["Kelly", [mark]], ["Kalshi", [gavin, mark]], ["Kalshi Newsom", [gavin]],
    ["Polymarket Dec", [btc, similar[2]]], ["Fed 50bps", []], ["???", []],
  ]) {
    const result = browseMarkets(catalog, query, "All");
    assert.deepEqual(result, expected, query);
    result.forEach((row, i) => assert.equal(row, expected[i]));
  }
  assert.deepEqual(browseMarkets([poly("btc", "Will BTC increase?")], "Bitcoin", "Crypto").map(row => row.id), ["polymarket:btc"]);
  const stock = poly("earnings", "Will NVIDIA beat earnings expectations?");
  assert.deepEqual(browseMarkets([stock], "$NVDA", "Business"), [stock]);
  assert.deepEqual(scanMatches(catalog, "BTC"), []);
  assert.deepEqual(catalog, before);
});

test("browse keeps every matching row in input order and applies URL identity and topic together", () => {
  const many = Array.from({ length: 12 }, (_, i) => kalshi("C" + i, "Candidate " + i));
  assert.deepEqual(browseMarkets(many, "Kalshi", "All"), many);
  assert.deepEqual(browseMarkets(many, eventUrl, "Politics"), many);
  assert.deepEqual(browseMarkets(many, many[8].venueUrl + "&ref=1", "All"), [many[8]]);
  assert.deepEqual(browseMarkets(catalog, "polymarket.com/market/btc-100k", "Crypto"), [btc]);
  assert.deepEqual(browseMarkets(catalog, btc.venueUrl, "Sports"), []);
  assert.deepEqual(browseMarkets(catalog, "https://polymarket.com.invalid/market/btc-100k", "All"), []);
  assert.deepEqual(browseMarkets(catalog, "https://kalshi.com/markets/unrelated", "All"), []);
  assert.deepEqual(browseMarkets(similar, "", "All"), similar.filter(row => row.kind === "polymarket"));
});
