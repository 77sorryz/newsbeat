import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import test from "node:test";
import ts from "typescript";
import * as contracts from "@rarebird/contracts";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";

const require = createRequire(import.meta.url);
function load(path, overrides = {}) {
  const url = new URL(path, new URL("../", import.meta.url));
  const source = readFileSync(url, "utf8");
  const { outputText } = ts.transpileModule(source, { compilerOptions: {
    module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX,
  } });
  const module = { exports: {} };
  new Function("module", "exports", "require", outputText)(module, module.exports, name => {
    if (name in overrides) return overrides[name];
    if (name === "@rarebird/contracts") return contracts;
    if (name.endsWith(".css")) return {};
    if (name.startsWith("@/lib/")) return load("lib/" + name.slice(6) + ".ts", overrides);
    if (name.startsWith("./")) return load("lib/" + name.slice(2) + ".ts", overrides);
    return require(name);
  });
  return module.exports;
}
const links = load("lib/workspace-links.ts");
const selection = load("lib/workspace-selection.ts");
const legacy = load("lib/legacy-market-link.ts");
const navigation = load("lib/navigation.ts");

test("market navigation keeps stock and crypto selections in the unified app", () => {
  assert.equal(links.workspaceMarketHref("equity"), "/app/stocks");
  assert.equal(links.workspaceMarketHref("crypto"), "/app/crypto");
  assert.equal(links.workspaceAssetHref("b_bb964843350e"), "/app/stocks?beat=b_bb964843350e");
  assert.equal(links.workspaceCoinHref("bitcoin"), "/app/crypto?coin=bitcoin");
  const search = new URL(links.workspaceSearchHref("SUI & partners", "crypto"), "https://example.com");
  assert.equal(search.pathname, "/app/crypto");
  assert.equal(search.searchParams.get("q"), "SUI & partners");
  assert.equal(search.searchParams.get("market"), "crypto");
});

test("old research bookmarks retain their identity and filters; tracking parameters do not change app mode", () => {
  assert.equal(links.legacyResearchHref({}), null);
  assert.equal(links.legacyResearchHref({ utm_source: "newsletter" }), null);
  const href = links.legacyResearchHref({ beat: "b_bb964843350e", market: "equity", q: "NVIDIA", tag: ["a", "b"] });
  const url = new URL(href, "https://example.com");
  assert.equal(url.pathname, "/app/stocks");
  assert.equal(url.searchParams.get("beat"), "b_bb964843350e");
  assert.equal(url.searchParams.get("q"), "NVIDIA");
  assert.deepEqual(url.searchParams.getAll("tag"), ["a", "b"]);
});

test("legacy market and ticker destinations resolve to the new research route", () => {
  assert.equal(legacy.legacyMarketDestination(null, "equity"), "/app/stocks");
  assert.equal(legacy.legacyMarketDestination(null, "crypto"), "/app/crypto");
  assert.equal(legacy.legacyMarketDestination("b_bb964843350e", "crypto"), "/app/stocks?beat=b_bb964843350e");
  assert.equal(selection.tickerWorkspaceHref({ ticker: "NVDA" }, "#brief"), "/app/stocks?beat=b_bb964843350e#brief");
  // SUI is shared by a stock and a coin. Retain the query rather than choosing an identity.
  assert.equal(selection.tickerWorkspaceHref({ ticker: "SUI" }), "/app/stocks?q=SUI");
});

test("main app and old topic links open the exact stock or crypto window", async () => {
  const page = load("app/(site)/app/page.tsx", {
    "next/navigation": { redirect: href => { throw new Error("redirect:" + href); } },
    "@/lib/seo": { pageMetadata: (href, title, description) => ({ href, title, description }) },
    "@/components/site/workspace-shell": { default: ({ children }) => createElement("div", { "data-shell": true }, children) },
    "@/components/site/prediction-frontpage": { default: () => createElement("div", { "data-frontpage": true }) },
  });
  const openings = await page.default({ searchParams: Promise.resolve({}) });
  const markup = renderToStaticMarkup(openings);
  assert.match(markup, /data-shell="true"/);
  assert.match(markup, /data-frontpage="true"/);
  await assert.rejects(page.default({ searchParams: Promise.resolve({ topic: "b_bb964843350e" }) }), /redirect:\/app\/stocks\?beat=b_bb964843350e/);
  await assert.rejects(page.default({ searchParams: Promise.resolve({ topic: "b_06c91290de1c" }) }), /redirect:\/app\/crypto\?beat=b_06c91290de1c/);
  await assert.rejects(page.default({ searchParams: Promise.resolve({ market: "crypto", q: "BTC" }) }), /redirect:\/app\/crypto\?market=crypto&q=BTC/);
});


test("desktop, mobile and footer destinations are distinct current pages", () => {
  assert.equal(navigation.SCREENER_HREF, "/app/stocks");
  assert.equal(navigation.RESEARCH_HREF, "/app/stocks");
  assert.deepEqual(navigation.WORKSPACE_LINKS.map(link => link.label), ["Crypto", "Stocks", "Prediction markets"]);
  assert.deepEqual(navigation.WORKSPACE_LINKS.map(link => link.href), ["/app/crypto", "/app/stocks", "/app/markets"]);
  const hrefs = navigation.NAVIGATION_LINKS.map(link => link.href);
  assert.equal(new Set(hrefs).size, hrefs.length);
  assert.ok(hrefs.includes("/docs/quickstart"));
  assert.ok(hrefs.includes("/status"));
  assert.ok(!hrefs.some(href => ["/ask", "/dashboard", "/tokens", "/app/forecasts", "/account"].includes(href)));
});


test("crypto identities route to crypto even when linked from a stock view", () => {
  assert.equal(links.workspaceAssetHref("b_06c91290de1c"), "/app/crypto?beat=b_06c91290de1c");
  assert.equal(selection.tickerWorkspaceHref({ ticker: "BTC" }), "/app/crypto?beat=b_06c91290de1c");
  assert.equal(links.legacyResearchHref({ beat: "b_06c91290de1c" }), "/app/crypto?beat=b_06c91290de1c");
  assert.equal(selection.workspaceSelection({ market: "equity", beat: "b_06c91290de1c" }).market, "crypto");
});

test("coverage rows without a catalog id open the correct stock directly", () => {
  const href = links.workspaceStockHref("MMM", "");
  assert.match(href, /^\/app\/stocks\?beat=b_/);
  const resolved = selection.workspaceSelection({ beat: new URL(href, "https://example.com").searchParams.get("beat") });
  assert.equal(resolved.asset.ticker, "MMM");
  assert.equal(resolved.asset.asset, "equity");
  assert.equal(selection.workspaceSelection({ beat: new URL(links.workspaceStockHref("SUI"), "https://example.com").searchParams.get("beat") }).asset.asset, "equity");
});
