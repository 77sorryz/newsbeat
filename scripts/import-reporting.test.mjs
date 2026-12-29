import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { makeReport, FileObjectStore, MemoryRepository, REFRESH_MS } from "@rarebird/api/core";
import { encodeBatch, readBatch, publishOnce } from "./import-reporting.mjs";

const now = Date.now() - 5000;
const env = {
  VERCEL_ENV: "production",
  VERCEL_GIT_COMMIT_SHA: "test",
  NEWSBEAT_RSS_IMPORT: Buffer.from(
    JSON.stringify({
      commit: "test",
      checkedAt: now,
      checks: 5,
      successful: 4,
      articles: [
        {
          title: "Apple Inc announces a change in guidance",
          source: "Test",
          url: "https://example.test/a",
          published_at: new Date(now - 60000).toISOString(),
          candidates: ["wrong"],
          scores: { wrong: {} },
        },
        {
          title: "Apple Inc changes guidance",
          source: "Test",
          url: "javascript:void(0)",
          published_at: new Date(now - 60000).toISOString(),
        },
      ],
    }),
  ).toString("base64"),
};

test("a one-time news transfer is opt-in, production-only, commit-bound and expires", () => {
  for (const other of [
    { NEWSBEAT_RSS_IMPORT: "" },
    { VERCEL_ENV: "preview" },
    { VERCEL_GIT_COMMIT_SHA: "different" },
  ])
    assert.equal(readBatch({ ...env, ...other }, now), null);
  assert.equal(readBatch(env, now - 1), null);
  assert.equal(readBatch(env, now + REFRESH_MS), null);
});

test("import rematches safe articles once, keeps discovery time and never imports scores", async () => {
  const dir = await mkdtemp(join(tmpdir(), "newsbeat-import-"));
  try {
    const repo = new MemoryRepository(new FileObjectStore(dir));
    const result = await publishOnce(env, repo);
    assert.deepEqual(result, {
      status: "published",
      reports: 1,
      quotes: 0,
      scored_matches: 0,
      scoring: "disabled",
    });
    const memory = await repo.read();
    assert.equal(memory.coverage.news_sources, 4);
    assert.equal(memory.reports[0].first_seen_at, new Date(now).toISOString());
    assert.notDeepEqual(memory.reports[0].candidates, ["wrong"]);
    assert.equal(await publishOnce(env, repo), undefined);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

function story(title, minutes) {
  const report = makeReport(
    title,
    "https://example.test/" + minutes,
    "Wire",
    new Date(now - minutes * 60000).toISOString(),
    now,
  );
  assert.ok(report);
  return report;
}

function encode(reports, previous) {
  return encodeBatch({
    commit: env.VERCEL_GIT_COMMIT_SHA,
    checkedAt: now,
    collection: {
      reports,
      source_checks: 5,
      sources_ok: 3,
      quotes: [{ price: 5 }],
      notes: ["local only"],
    },
    previous,
  });
}

test("transfer prioritizes fresh developments, covers new companies before repeats and strips private fields", () => {
  const known = story("Apple Inc appoints chief of operations", 33);
  const event = story("Microsoft announces earnings", 16);
  const next = story("Apple Inc raises guidance", 24);
  const repeat = story("Microsoft announces merger", 22);
  const recent = story("Tesla plans new factory", 2);
  const older = story("Nvidia announces buyback", 120);
  const encoded = encode(
    [
      older,
      next,
      recent,
      repeat,
      story("BREAKING: Apple Inc appoints chief of operations!", 1),
      { ...event, scores: { private: {} } },
      story("Flash: Microsoft announces earnings", 5),
    ],
    [known],
  );
  const batch = JSON.parse(Buffer.from(encoded, "base64").toString("utf8"));
  assert.deepEqual(batch, {
    commit: "test",
    checkedAt: now,
    checks: 5,
    successful: 3,
    articles: [event, next, recent, older, repeat].map(({ title, source, url, published_at }) => ({
      title,
      source,
      url,
      published_at,
    })),
  });
  const result = readBatch({ ...env, NEWSBEAT_RSS_IMPORT: encoded }, now);
  assert.equal(result.reports.length, 5);
  assert.deepEqual(result.reports[0].scores, {});
  assert.deepEqual(result.quotes, []);
  assert.equal(result.reports[0].published_at, event.published_at);
  assert.equal(result.reports[0].first_seen_at, new Date(now).toISOString());
});

test("transfer caps articles and fits the encoded byte budget with multibyte headlines", () => {
  const stories = Array.from({ length: 60 }, (_, i) => story("Apple Inc wins contract " + i, i));
  const other = story("Tesla announces factory expansion", 90);
  const encoded = encode([...stories, other]);
  const imported = readBatch({ ...env, NEWSBEAT_RSS_IMPORT: encoded }, now);
  assert.equal(imported.reports.length, 50);
  assert.equal(imported.reports[1].title, other.title);
  const large = encode(stories.map((s) => ({ ...s, title: s.title + "市".repeat(450) })));
  assert.ok(large.length <= 32000);
  const count = readBatch({ ...env, NEWSBEAT_RSS_IMPORT: large }, now).reports.length;
  assert.ok(count > 0 && count < 50);
});

test("empty, expired or previously collected stories cannot create a fresh transfer", () => {
  const seen = story("Apple Inc announces a change in guidance", 70);
  const expired = { ...seen, published_at: new Date(now - 12 * 3600000).toISOString() };
  assert.throws(() => encode([]), /No new reports/);
  assert.throws(() => encode([seen], [seen]), /No new reports/);
  assert.throws(() => encode([expired]), /No new reports/);
});
