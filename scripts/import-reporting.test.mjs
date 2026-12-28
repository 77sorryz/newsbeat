import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { FileObjectStore, MemoryRepository, REFRESH_MS } from "@rarebird/api/core";
import { readBatch, publishOnce } from "./import-reporting.mjs";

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
