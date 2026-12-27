import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import ts from "typescript";

const source = readFileSync(new URL("../lib/paper-book.ts", import.meta.url), "utf8");
const { outputText } = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } });
const book = {};
new Function("exports", outputText)(book);
const { paperQuote, paperEstimate, openPaperPosition, markPaperPosition, closePaperPosition, readPaperBook, paperTotals } = book;
const now = Date.parse("2026-12-26T14:00:00Z");
const market = { id: "market-1", title: "Will it happen?", categoryLabel: "Polymarket", yesAsk: 60, yesBid: 58,
  observedAt: new Date(now - 30_000).toISOString(), deadline: now + 60_000 };
const open = (side = "Yes", stake = "25", row = market) => openPaperPosition(row, side, stake, now, "trade-1");

test("the calculator buys fractional shares at the ask and subtracts the stake from winnings", () => {
  const yes = paperEstimate(market, "Yes", "25", now);
  assert.equal(yes.entryCents, 60);
  assert.equal(yes.stakeCents, 2500);
  assert.equal(yes.winCents, 1667);
  assert.equal(yes.lossCents, -2500);
  const no = paperEstimate(market, "No", "21,00", now);
  assert.equal(no.entryCents, 42);
  assert.equal(no.winCents, 2900);
  assert.equal(no.lossCents, -2100);
  assert.equal(paperEstimate({ ...market, yesAsk: 60.25 }, "Yes", ".50", now).winCents, 33);
  for (const invalid of ["", "-25", "0", "0.001", "0x1", "25e2", "3,2.1", "Infinity"]) {
    assert.equal(open("Yes", invalid), null, invalid);
  }
});

test("missing, stale, future, locked, crossed and invalid quotes cannot open or price positions", () => {
  const position = open();
  for (const patch of [{ yesAsk: null }, { yesBid: null }, { yesAsk: 100 }, { yesBid: 0 }, { yesBid: 60 },
    { yesBid: 61 }, { yesAsk: NaN }, { yesAsk: "61" }, { deadline: Infinity }, { deadline: now },
    { observedAt: "invalid" }, { observedAt: new Date(now + 1).toISOString() }]) {
    const row = { ...market, ...patch };
    for (const side of ["Yes", "No"]) {
      assert.equal(paperQuote(row, side, now), null);
      assert.equal(open(side, "10", row), null);
    }
    assert.equal(markPaperPosition(position, row, now), null);
    assert.equal(closePaperPosition(position, row, now), null);
  }
});

test("exits respect the spread, matching market, timestamp and side, and freeze the simulated result", () => {
  const yes = open(), no = open("No", "21");
  assert.equal(yes.venue, "Polymarket");
  assert.deepEqual(markPaperPosition(yes, market, now), { bidCents: 58, valueCents: 2417, netCents: -83 });
  assert.deepEqual(markPaperPosition(no, market, now), { bidCents: 40, valueCents: 2000, netCents: -100 });
  for (const absent of [undefined, { ...market, id: "other" }, { ...market, categoryLabel: "Kalshi" },
    { ...market, observedAt: new Date(now - 60_000).toISOString() }]) {
    assert.equal(closePaperPosition(no, absent, now), null);
  }
  const next = { ...market, yesAsk: 49.25, yesBid: 48, observedAt: new Date(now + 1000).toISOString() };
  const closed = closePaperPosition(no, next, now + 1000);
  assert.deepEqual(markPaperPosition(closed, undefined, now + 90_000), { bidCents: 50.75, valueCents: 2538, netCents: 438 });
  assert.equal(closePaperPosition(closed, next, now + 3000), null);
  assert.equal(closePaperPosition(no, market, market.deadline), null);
  assert.deepEqual(paperTotals([yes, closed], [market], now + 1000), { openCents: 2417, netCents: 355, missing: 0 });
  assert.deepEqual(paperTotals([yes, closed], [], now + 90_000), { openCents: null, netCents: null, missing: 1 });
});

test("local history round-trips closed and open entries, and ignores corrupt or duplicate records", () => {
  const yes = open(), no = { ...closePaperPosition(open("No"), market, now), id: "trade-2" };
  const raw = JSON.stringify([yes, no, yes, null, false, {}, { ...yes, id: "3", side: "Maybe" },
    { ...yes, id: "4", stakeCents: -1 }, { ...yes, id: "5", entryCents: 0 },
    { ...no, id: "6", exit: { at: now - 1, bidCents: 50 } }]);
  assert.deepEqual(readPaperBook(raw), [yes, no]);
  for (const invalid of [null, "{bad", "null", "{}"]) assert.deepEqual(readPaperBook(invalid), []);
});

test("the section renders without browser storage and only shows the calculator for a current selected book", () => {
  const component = readFileSync(new URL("../components/site/paper-book.tsx", import.meta.url), "utf8");
  const output = ts.transpileModule(component, { compilerOptions: {
    module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, target: ts.ScriptTarget.ES2022,
  } });
  const local = createRequire(import.meta.url), ui = {};
  new Function("exports", "require", output.outputText)(ui, name => name === "@/lib/paper-book" ? book
    : name.endsWith(".css") ? {} : local(name));
  const live = { ...market, observedAt: new Date(Date.now() - 5000).toISOString(), deadline: Date.now() + 60_000 };
  const render = (rows, selected) => renderToStaticMarkup(createElement(ui.default, { markets: rows, selected }));
  assert.match(render([], null), /No practice positions/);
  assert.doesNotMatch(render([], live), /<input/);
  assert.doesNotMatch(render([{ ...live, yesAsk: null }], live), /<input/);
  const html = render([live], live);
  assert.match(html, /Virtual stake in dollars/);
  assert.match(html, /60¢/);
  assert.match(html, /42¢/);
  assert.match(html, /\+\$16\.67/);
  assert.match(html, /-\$25\.00/);
});
