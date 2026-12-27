import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import ts from "typescript";
import { z } from "zod";
import * as contracts from "@rarebird/contracts/attention-assessment";

const source = readFileSync(new URL("../app/api/predictions/open/route.ts", import.meta.url), "utf8");
const { outputText } = ts.transpileModule(source, { compilerOptions: {
  module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022,
} });
const feed = {
  status: "partial", generated_at: "2026-11-30T12:00:00Z", valid_until: "2026-11-30T12:01:00Z",
  policy: "combined-asset-attention", version: "1", ranking: [], limitations: [],
  coverage: { candidate_assets: 1, evaluated_assets: 1, market_assets: 1, news_assets: 1, excluded_assets: 0,
    truncated: false, worker_status: "partial", worker_last_success_at: null },
};
const contract = { id: "polymarket:123", scanReports: ["report"] };

function setup({ attention = () => Response.json(feed), markets = () => Response.json({ markets: [] }),
  enabled = true, cap = false } = {}) {
  const reads = [], calls = [];
  const reader = handler => async request => { reads.push(request); return handler(); };
  const modules = {
    "next/server": { NextResponse: Response }, zod: { z },
    "@rarebird/contracts/attention-assessment": contracts,
    "../../public/snapshots/[...endpoint]/route": { GET: reader(attention) },
    "../../markets/route": { GET: reader(markets) },
    "@/lib/scan-markets": {
      scanMarkets: () => [{ id: contract.id, evidence: ["report"] }],
      confirmedOpening: (row, ids) => ids[0] === "report" ? row : null,
    },
    "@/lib/prediction-openings": {
      buildOpeningFeed: (news, quotes, now, publishersOnly) => ({ news, quotes, publishersOnly }),
      openingCandidateById: (feed, id) => feed.publishersOnly ? { id, evidence: ["report"] } : null,
    },
    "@rarebird/api": {
      requireOpeningGatewayCredits: async () => { calls.push("credits"); },
      openPrediction: async candidate => {
        calls.push("open");
        if (cap) throw { status: 429, code: "opening_daily_cap_reached" };
        return { id: candidate.id };
      },
    },
  };
  const api = {};
  new Function("exports", "require", "process", "fetch", outputText)(
    api, name => modules[name], { env: { RAREBIRD_PREDICTION_OPEN_ENABLED: String(enabled) } },
    () => assert.fail("Unexpected server-to-self request"));
  const post = body => api.POST(new Request("https://example.test/api/predictions/open", {
    method: "POST", body: JSON.stringify(body), headers: {
      "x-vercel-oidc-token": "test", Authorization: "Bearer private-test", Cookie: "example=test",
    },
  }));
  return { reads, calls, post };
}

test("openings call the local anonymous readers once and never forward credentials", async () => {
  for (const [body, query] of [[contract, "view=analyzer"], [{ id: contract.id }, "include=hyperliquid"]]) {
    const { reads, calls, post } = setup();
    assert.equal((await post(body)).status, 200);
    assert.deepEqual(reads.map(r => r.url), ["https://snapshot.invalid/api/public/snapshots/attention?limit=50",
      "https://snapshot.invalid/api/markets?" + query]);
    for (const r of reads) assert.deepEqual([...r.headers], [["accept", "application/json"]]);
    assert.deepEqual(calls, ["credits", "open"]);
  }
});

test("failed, limited or malformed source reads return temporary unavailability before AI costs", async () => {
  for (const options of [
    { attention: () => new Response(null, { status: 429 }) },
    { attention: () => Response.json({ ...feed, status: "unavailable" }) },
    { attention: () => Response.json({}) }, { markets: () => { throw new Error("offline"); } },
    { markets: () => new Response(null, { status: 502 }) }, { markets: () => Response.json({}) },
  ]) {
    const { calls, post } = setup(options);
    const response = await post(contract);
    assert.equal(response.status, 503);
    assert.deepEqual(await response.json(), { error: "opening_sources_unavailable" });
    assert.deepEqual(calls, []);
  }
});

test("ordinary asset briefs do not depend on venue requests or a working market service", async () => {
  const { reads, post } = setup({ markets: () => { throw new Error("offline"); } });
  assert.equal((await post({ id: "asset:b_test" })).status, 200);
  assert.equal(reads.length, 1);
  assert.equal(new URL(reads[0].url).pathname, "/api/public/snapshots/attention");
});

test("the feature gate, matching checks and daily allowance still apply", async () => {
  const off = setup({ enabled: false });
  assert.equal((await off.post(contract)).status, 503);
  assert.deepEqual(off.reads, []);
  const changed = setup();
  assert.equal((await changed.post({ ...contract, scanReports: ["superseded"] })).status, 409);
  assert.deepEqual(changed.calls, []);
  const response = await setup({ cap: true }).post(contract);
  assert.equal(response.status, 429);
  assert.deepEqual(await response.json(), { error: "opening_daily_cap_reached" });
});
