import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import ts from "typescript";

const source = readFileSync(new URL("../lib/request-opening.ts", import.meta.url), "utf8");
const { outputText } = ts.transpileModule(source, { compilerOptions: {
  module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022,
} });
const start = Date.parse("2026-12-25T18:00:00Z");
const brief = { candidate: { id: "btc" }, jev: {}, synthesis: "jev_only", jev_only_brief: {} };

function setup(first, blockedStorage = false) {
  let calls = 0, now = start;
  const store = new Map();
  const storage = blockedStorage ? undefined : {
    getItem: key => store.get(key) ?? null,
    setItem: (key, value) => store.set(key, value),
    removeItem: key => store.delete(key),
  };
  function load() {
    const exports = {};
    new Function("exports", "fetch", "sessionStorage", "Date", outputText)(
      exports, async () => ++calls === 1 ? first : Response.json(brief), storage,
      class extends Date { static now() { return now; } },
    );
    return exports.requestOpening;
  }
  return { load, calls: () => calls, at: ms => { now = start + ms; } };
}

for (const [label, response, code, delay] of [
  ["seconds", new Response(null, {status:429, headers:{"Retry-After":"120"}}), "opening_rate_limited", 120_000],
  ["HTTP date", Response.json({error:"typesafe_rate_limited"}, {status:503,
    headers:{"Retry-After":new Date(start + 35_000).toUTCString()}}), "typesafe_rate_limited", 35_000],
  ["provider fallback", Response.json({error:"typesafe_rate_limited"}, {status:503}), "typesafe_rate_limited", 60_000],
  ["invalid header", new Response(null, {status:429, headers:{"Retry-After":"invalid"}}), "opening_rate_limited", 60_000],
  ["daily reset", Response.json({error:"opening_daily_cap_reached"}, {status:429, headers:{"Retry-After":"10"}}),
    "opening_daily_cap_reached", 6 * 3_600_000],
]) {
  test(`opening cooldown survives navigation and ends on the next manual action (${label})`, async () => {
    const tab = setup(response);
    const open = tab.load();
    await assert.rejects(open("btc"), {message:code});
    await assert.rejects(open("btc"), {message:code});
    const nextPage = tab.load();
    tab.at(delay - 1);
    await assert.rejects(nextPage("eth", ["report"]), {message:code});
    tab.at(delay);
    assert.equal(tab.calls(), 1);
    assert.deepEqual(await nextPage("btc"), brief);
    assert.equal(tab.calls(), 2);
  });
}

test("unavailable session storage still blocks repeated taps on the current page", async () => {
  const tab = setup(new Response(null, {status:429}), true);
  const open = tab.load();
  await assert.rejects(open("btc"), /opening_rate_limited/);
  await assert.rejects(open("btc"), /opening_rate_limited/);
  assert.equal(tab.calls(), 1);
  tab.at(60_000);
  assert.deepEqual(await open("btc"), brief);
});

test("browser challenges never set a cooldown", async () => {
  for (const response of [
    new Response("<html/>", {status:429, headers:{"x-vercel-mitigated":"challenge"}}),
    Response.json({error:{code:"challenge"}}, {status:429}),
  ]) {
    const tab = setup(response);
    const open = tab.load();
    await assert.rejects(open("btc"), /opening_browser_check/);
    assert.deepEqual(await open("btc"), brief);
    assert.equal(tab.calls(), 2);
  }
});
