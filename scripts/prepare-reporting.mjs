// Operator-only. Input is a copy of the public feed. Never loads project secrets.
import { execFileSync } from "node:child_process";
import { readFile, writeFile } from "node:fs/promises";
import { collectNews } from "@rarebird/api/core";
import { FeedSchema } from "@rarebird/contracts";
import { encodeBatch } from "./import-reporting.mjs";

const [input, output] = process.argv.slice(2);
if (!input || !output)
  throw new Error("Usage: node scripts/prepare-reporting.mjs <previous-feed.json> <batch.b64>");
const feed = FeedSchema.parse(JSON.parse(await readFile(input, "utf8")));
const commit = execFileSync("git", ["rev-parse", "HEAD"], { encoding: "utf8" }).trim();
const checkedAt = Date.now();
const round = feed.coverage.news_round ?? 0;
const collection = await collectNews(round, checkedAt);
console.log({
  round,
  checks: collection.source_checks,
  successful: collection.sources_ok,
  matches: collection.reports.length,
});
const encoded = encodeBatch({ commit, checkedAt, collection, previous: feed.reports });
await writeFile(output, encoded, { flag: "wx", mode: 0o600 });
console.log(
  "Prepared",
  JSON.parse(Buffer.from(encoded, "base64").toString("utf8")).articles.length,
  "new headlines for",
  commit,
);
