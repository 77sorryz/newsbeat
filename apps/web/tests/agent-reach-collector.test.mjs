import test from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { checkSearchAdapter, searchIssue } from "../../../scripts/agent-reach-opencli.mjs";
import { guardedCollection, collectAgentReach } from "../../../scripts/agent-reach.mjs";

const now = Date.parse("2026-12-21T11:00:00.000Z");
const iso = t => new Date(t).toISOString();
const snowflake = t => String((BigInt(t) - 1288834974657n) << 22n);
const token = "offline-only".repeat(4);
const env = { HOME: "/test-home", PATH: "/test-path", RAREBIRD_AGENT_REACH_TOKEN: token, TYPESAFE_API_KEY: "not-for-the-child" };
const fixture = { clock: () => now, env, request: async () => assert.fail("Unexpected upload") };
const reply = ([channel, action], items, fields = {}) => ({ stdout: JSON.stringify({
  schema_version: 1, ok: true, channel, action, backend: "opencli", items, meta: {}, error: null, ...fields,
}) });
const x = (at, fields) => ({ url: "https://x.com/i/status/" + snowflake(at), author: "SolanaStatus",
  text: "Solana validators\nhalt operations https://t.co/test", raw: { bio: "excluded" }, ...fields });

test("collector requires --x and previews one bounded X search without sending", async () => {
  const commands = [];
  const exec = async (bin, argv, options) => {
    assert.equal(bin, "agent-reach");
    assert.equal(options.shell, false);
    assert.deepEqual(options.env, { HOME: env.HOME, PATH: env.PATH });
    assert.equal(options.timeout, 95_000);
    assert.ok(options.maxBuffer <= 512 * 1024);
    assert.deepEqual(argv.slice(3), ["--backend", "opencli", "--limit", "8", "--timeout", "75"]);
    commands.push(argv.slice(0, 3));
    return reply(argv, [x(now - 501)]);
  };
  for (const flags of [[], ["--send"], ["--x", "--query"], ["--reddit"], ["--x", "--reddit", "--send"], ["--x", "--x"]]) {
    await assert.rejects(collectAgentReach(flags, { ...fixture, exec }), /Usage/);
  }
  await assert.rejects(collectAgentReach(["--x", "--send"], { ...fixture, env: {}, exec }), /TOKEN/);
  assert.equal(commands.length, 0);
  const batch = await collectAgentReach(["--x"], { ...fixture, exec });
  assert.equal(commands.length, 1);
  assert.deepEqual(commands[0].slice(0, 2), ["twitter", "search"]);
  assert.match(commands[0][2], /from:solanastatus/);
  assert.doesNotMatch(commands[0][2], /since_time:/);
  assert.match(commands[0][2], /-filter:nativeretweets -filter:replies/);
  assert.equal(batch.version, 1);
  assert.equal(batch.collected_at, iso(now));
  assert.deepEqual(batch.posts[0], { platform: "x", title: "Solana validators halt operations",
    url: "https://x.com/solanastatus/status/" + snowflake(now - 501), published_at: iso(now - 501) });
  assert.equal(batch.posts.length, 1);
  assert.deepEqual(Object.keys(batch).sort(), ["collected_at", "posts", "version"]);
});

test("canonical public permalinks only, original publication times, no private posts, promotions or replays", async () => {
  const id = snowflake(now - 43_000);
  const exec = async (_, args) => reply(args, [
    x(now - 43_000, { url: "https://twitter.com/SolanaStatus/status/" + id + "?ref=x" }),
    x(now - 43_000), x(now - 3600_000, { published_at: iso(now) }), x(now + 1),
    x(now - 2, { raw: { protected: true } }), x(now - 3, { author: "fake" }),
    x(now - 4, { url: "https://x.com/nvidia/status/" + id }),
    x(now - 5, { url: "https://x.com.malicious.test/i/status/" + id }),
    x(now - 6, { text: "RT @example: hype" }), x(now - 8, { text: "a".repeat(501) }),
    x(now - 9, { private: true }), x(now - 10, { promoted: true }), x(now - 11, { raw: { retweeted_status: {} } }),
    x(now - 12, { url: "https://www.reddit.com/r/stocks/comments/abc123/" }),
  ]);
  const batch = await collectAgentReach(["--x"], { ...fixture, exec });
  assert.deepEqual(batch.posts.map(row => row.url), ["https://x.com/solanastatus/status/" + id]);
});

test("send requires a bounded authenticated request, and the upload cannot follow redirects", async () => {
  let writes = 0;
  const exec = async (_, argv) => reply(argv, Array.from({ length: 16 }, (_, i) =>
    x(now - i * 1000, { text: "市".repeat(500) })));
  const request = async (url, opts) => {
    writes++;
    assert.equal(url, "https://www.rarebird.network/api/internal/agent-reach");
    assert.equal(opts.headers.Authorization, "Bearer " + token);
    assert.equal(opts.method, "POST");
    assert.equal(opts.redirect, "error");
    assert.ok(opts.signal instanceof AbortSignal);
    assert.ok(Buffer.byteLength(opts.body) <= 24 * 1024);
    const batch = JSON.parse(opts.body);
    assert.ok(batch.posts.length > 0 && batch.posts.length < 16);
    assert.equal(batch.posts[0].published_at, iso(now));
    return new Response(null, { status: 202 });
  };
  await collectAgentReach(["--x", "--send"], { ...fixture, exec, request });
  assert.equal(writes, 1);
  await assert.rejects(collectAgentReach(["--x", "--send"], { ...fixture, exec,
    request: async () => new Response(null, { status: 429 }) }), /HTTP 429/);
});

test("fail closed on malformed output, denied login and rate limits without leaking diagnostics or retrying", async () => {
  for (const bad of [() => ({ stdout: "private" }), argv => reply(argv, [{ text: "private" }]),
    argv => reply(argv, [], { schema_version: 2 }), argv => reply(argv, [], { channel: "unrelated" }),
    argv => reply(argv, [], { ok: false, error: { code: "NEED_LOGIN", message: "private" } }),
    argv => { throw { ...reply(argv, [], { ok: false, error: { code: "RATE_LIMITED" } }), stderr: "private" }; }]) {
    let calls = 0;
    await assert.rejects(collectAgentReach(["--x", "--send"], { ...fixture,
      exec: async (_, argv) => { calls++; return bad(argv); },
    }), error => !/private|Unexpected upload/.test(error.message));
    assert.equal(calls, 1);
  }
  const empty = await collectAgentReach(["--x"], { ...fixture, exec: async (_, argv) => reply(argv, [x(now - 3600_000)]) });
  assert.deepEqual(empty.posts, []);
});

test("over-limit CLI responses are rejected before uploading", async () => {
  const exec = async (_, args) => reply(args, Array.from({ length: 17 }, (_, i) => x(now - i)));
  await assert.rejects(collectAgentReach(["--x", "--send"], { ...fixture, exec }), /unexpected Agent Reach response/);
});

test("X failure diagnostics distinguish missing rows from service errors without exposing raw output", async () => {
  for (const [message, label] of [
    ["OpenCLI finished but returned no items", "no rows returned"],
    ["private: HTTP 403", "access denied"],
    ["private: SearchTimeline missing instructions", "missing search results"],
    ["private: SearchTimeline response error","search error"],
    ["private: SearchTimeline rejected the query", "X timeline unavailable"],
    ["private: opencli is temporarily paused", "waiting for connector cooldown"],
    ["private: network failed", "connection failed"],
    ["private: cannot find module", "check installation"],
  ]) {
    const exec = async (_, args) => reply(args, [], {ok:false, error:{code:"UPSTREAM_BROKEN", message}});
    await assert.rejects(collectAgentReach(["--x", "--send"], { ...fixture, exec }), error =>
      error.message === "twitter stopped: UPSTREAM_BROKEN (" + label + ")");
  }
});

test("the operational runner shares an upstream cooldown between the scheduled upload and dry checks", async t => {
  const HOME = mkdtempSync(join(tmpdir(), "rb-guard-"));
  t.after(() => rmSync(HOME, {recursive:true, force:true}));
  let calls = 0;
  const exec = async (_, args) => {
    calls++;
    throw { ...reply(args, [], {ok:false, error:{code:"RATE_LIMITED",retry_after_seconds:7500}}) };
  };
  const options = {...fixture,env:{...env,HOME},exec};
  await assert.rejects(guardedCollection(["--x", "--send"], options), /RATE_LIMITED/);
  const check = await guardedCollection(["--x"], {...options, clock:()=>now+3600001});
  assert.deepEqual(check, {ran:false, reason:"x-rate-limited", retryAt:iso(now+7500000)});
  assert.equal(calls,1);
});

test("inbox Retry-After stops future sends before spending an X search", async t => {
  const HOME = mkdtempSync(join(tmpdir(), "rb-inbox-"));
  t.after(() => rmSync(HOME, {recursive:true, force:true}));
  let calls=0;
  const options={...fixture,env:{...env,HOME}, exec:async (_,args)=>{ calls++;return reply(args,[x(now-1)]) },
    request:async()=>new Response(null,{status:429,headers:{"retry-after":"1200"}})};
  await assert.rejects(guardedCollection(["--x", "--send"], options), /HTTP 429/);
  assert.deepEqual(await guardedCollection(["--x", "--send"], {...options, clock:()=>now+600001}),
    {ran:false, reason:"inbox-rate-limited", retryAt:iso(now+1200000)});
  assert.equal(calls,1);
});

test("only Agent Reach's exact empty X search response is neutral, with no upload or immediate retry", async t => {
  const HOME = mkdtempSync(join(tmpdir(), "rb-quiet-"));
  t.after(() => rmSync(HOME, {recursive:true, force:true}));
  let calls = 0;
  let fields = {};
  const exec = async (_, args) => {
    calls++;
    throw reply(args, [], {ok:false, backend:null,
      error:{code:"UPSTREAM_BROKEN",message:"OpenCLI finished but returned no items"},...fields});
  };
  const options = {...fixture,env:{...env,HOME},exec};
  const result = await guardedCollection(["--x", "--send"], options);
  assert.deepEqual(result, {ran:false,reason:"no-rows",retryAt:iso(now+600000)});
  assert.equal((await guardedCollection(["--x"], options)).reason, "cooldown");
  assert.equal(calls,1);
  let sample = now;
  for (fields of [{channel:"unrelated"},{action:"user"}, {schema_version:2},{items:[{}]},
    {error:{code:"UPSTREAM_BROKEN",message:"connection failed"}}]) {
    sample+=610000;
    await assert.rejects(guardedCollection(["--x","--send"], {...options, clock:()=>sample}), /UPSTREAM_BROKEN/);
  }
});

test("a timeout at each stage produces a bounded diagnostic and no second search or upload", async t => {
  for (const [stage, label] of [["outer", "process timeout"], ["agent", "TIMEOUT"], ["inbox", "upload timed out"]]) {
    const HOME = mkdtempSync(join(tmpdir(), "nb-collector-"));
    t.after(() => rmSync(HOME, {recursive:true, force:true}));
    let calls = 0, uploads = 0;
    const options = { ...fixture, env:{...env, HOME}, exec:async (_,args) => {
      calls++;
      if (stage === "outer") throw {killed:true,signal:"SIGKILL",stdout:"private",stderr:"raw diagnostics"};
      if (stage === "agent") throw reply(args,[],{ok:false,error:{code:"TIMEOUT",message:"private",retry_after_seconds:900}});
      return reply(args,[x(now-1000)]);
    }, request:async () => {
      uploads++;
      throw new DOMException("private","TimeoutError");
    }};
    await assert.rejects(guardedCollection(["--x", "--send"],options),err =>
      err.message.includes(label) && !/private|raw diagnostics/.test(err.message));
    const retry = await guardedCollection(["--x","--send"],options);
    assert.equal(retry.reason,"cooldown");
    assert.equal(retry.retryAt,iso(now+(stage==="agent"?900:600)*1000));
    assert.equal(calls,1);
    assert.equal(uploads,stage==="inbox"?1:0);
  }
});

test("wrapped upstream limits stop the timer before a second search", async t => {
  const HOME = mkdtempSync(join(tmpdir(),"nb-x-limit-"));
  t.after(() => rmSync(HOME,{recursive:true,force:true}));
  let calls=0;
  const options={...fixture,env:{...env,HOME},exec:async (_,args) => {
    calls++;
    throw reply(args,[],{ok:false,error:{code:"UPSTREAM_BROKEN",message:"HTTP 429 private"}});
  }};
  await assert.rejects(guardedCollection(["--x","--send"],options),/^Error: twitter stopped: RATE_LIMITED$/);
  assert.equal((await guardedCollection(["--x"],options)).reason,"x-rate-limited");
  assert.equal(calls,1);
});

test("adapter preflight refuses an unknown version or edited build without overwriting it", t => {
  const home = mkdtempSync(join(tmpdir(),"nb-adapter-"));
  t.after(() => rmSync(home,{recursive:true, force:true}));
  const pkg = join(home, ".agent-reach/tools/npm-global/lib/node_modules/@jackwener/opencli");
  const file = join(pkg, "clis/twitter/search.js");
  mkdirSync(join(pkg, "clis/twitter"), {recursive:true});
  const original = "const MAX_PAGINATION_PAGES = 100;";
  writeFileSync(file,original);
  for (const version of ["2.0.4", "2.0.3"]) {
    writeFileSync(join(pkg,"package.json"), JSON.stringify({name:"@jackwener/opencli", version}));
    for (const apply of [false,true]) assert.throws(() => checkSearchAdapter(home,apply), /Review/);
    assert.equal(readFileSync(file,"utf8"),original);
  }
});

test("Latest can prove a quiet source without forwarding old or future posts", async () => {
  let uploads = 0;
  const exec = async (_, args) => reply(args,[x(now-8*3600_000),x(now-3600_000),x(now+100)]);
  const request = async (_, opts) => {
    uploads++;
    assert.deepEqual(JSON.parse(opts.body).posts, []);
    return new Response(null, {status:202});
  };
  await collectAgentReach(["--x","--send"],{...fixture,exec,request});
  assert.equal(uploads,1);
});

test("X search only treats an actual parsed timeline as quiet and never exposes provider errors", () => {
  const valid = {data:{search_by_raw_query:{search_timeline:{timeline:{instructions:[]}}}}};
  assert.equal(searchIssue(valid),"");
  assert.equal(searchIssue({data:{}}),"SearchTimeline missing instructions");
  for (const [code,expected] of [[88,"HTTP 429 X search"], [89,"X login required"], [403,"HTTP 403 X search"], [0,"SearchTimeline response error"]]) {
    assert.equal(searchIssue({...valid,errors:[{code,message:"private data"}]}),expected);
  }
  assert.equal(searchIssue({errors:[{message:"Rate limit exceeded, private"}]}),"HTTP 429 X search");
});
