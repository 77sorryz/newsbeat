import test from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { withCollectorGuard } from "../../../scripts/agent-reach-backoff.mjs";

const start = Date.parse("2026-12-27T16:09:59Z");
const minute = 60_000;
const iso = ms => new Date(ms).toISOString();
const noRun = () => assert.fail("unexpected search");
function fixture(t) {
  const directory = mkdtempSync(join(tmpdir(), "rb-x-guard-"));
  t.after(() => rmSync(directory, { recursive:true, force:true }));
  let now = start;
  return { directory, state:join(directory,"collector-cooldown.json"),
    advance: ms => { now += ms; },
    run: (send, cb = noRun) => withCollectorGuard({directory, send, clock:() => now}, cb) };
}

test("dry checks and sends share a rolling interval even after a timeout", async t => {
  const f = fixture(t);
  await assert.rejects(f.run(false, async () => { throw Error("timeout"); }), /timeout/);
  f.advance(10 * minute - 1);
  assert.deepEqual(await f.run(true), {ran:false, reason:"cooldown", retryAt:iso(start+10*minute)});
  f.advance(1);
  assert.deepEqual(await f.run(true, async () => "sent"), {ran:true,value:"sent"});
  assert.equal((await f.run(false)).reason, "cooldown");
});

test("in-flight runs exclude concurrent manual and timer work; interrupted leases expire", async t => {
  const f = fixture(t);
  await f.run(false, async () => {
    assert.equal((await f.run(true)).reason,"busy");
    assert.equal((await f.run(false)).reason,"busy");
  });
  f.advance(10*minute);
  const dir = join(f.directory, "collector.lease");
  mkdirSync(dir);
  writeFileSync(join(dir,String(start+11*minute)), "");
  assert.equal((await f.run(false)).reason,"busy");
  f.advance(minute);
  assert.equal((await f.run(true, () => 1)).value, 1);
});

for (const seconds of [undefined, 45, "5400"]) {
  test("X cooldown blocks checks and uploads for at least an hour (hint " + seconds + ")", async t => {
    const f = fixture(t);
    await assert.rejects(f.run(true, async ({ xRateLimited }) => {
      f.advance(12_000);
      xRateLimited(seconds);
      throw Error("quota");
    }),/quota/);
    const delay = Math.max(3600, Number(seconds) || 0) * 1000;
    f.advance(delay-1);
    for (const send of [true,false]) assert.deepEqual(await f.run(send),
      {ran:false, reason:"x-rate-limited", retryAt:iso(start+12_000+delay)});
    f.advance(1);
    assert.equal((await f.run(false, () => 2)).value, 2);
  });
}

for (const header of ["3600", new Date(start+60*minute).toUTCString()]) {
  test("inbox Retry-After limits only sends and survives a dry check (" + header + ")", async t => {
    const f = fixture(t);
    await f.run(true, async ({ uploadRateLimited }) => uploadRateLimited(header));
    f.advance(10*minute);
    assert.equal((await f.run(false, () => 3)).value,3);
    f.advance(10*minute);
    assert.deepEqual(await f.run(true),{ran:false, reason:"inbox-rate-limited",retryAt:iso(start+60*minute)});
    f.advance(40*minute);
    assert.equal((await f.run(true, () => 4)).value,4);
  });
}

test("the private state stores only deadlines and rejects corrupt data", async t => {
  const f = fixture(t);
  await f.run(true, ({uploadRateLimited}) => {
    uploadRateLimited("secret raw header");
    return { posts:["private"], token:"do not store" };
  });
  assert.equal(statSync(f.state).mode & 0o777, 0o600);
  assert.deepEqual(readdirSync(f.directory), ["collector-cooldown.json"]);
  assert.deepEqual(JSON.parse(readFileSync(f.state,"utf8")), {search:start+10*minute,x:0,inbox:start+10*minute});
  for (const malformed of ["", "{", "null", "[]", "{}", '{"search":"1","x":0,"inbox":0}', '{"search":0,"x":-1,"inbox":0}']) {
    writeFileSync(f.state,malformed);
    await assert.rejects(f.run(false), /Invalid collector cooldown state/);
    assert.equal(readFileSync(f.state,"utf8"),malformed);
  }
});
