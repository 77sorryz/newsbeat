/** Read one saved company feed. This example never starts collection or inference. */
import { parseArgs } from "node:util";
import { fileURLToPath } from "node:url";
import { resolve } from "node:path";
import { FeedSchema } from "@rarebird/contracts";

export async function readFeed({
  baseUrl = "http://localhost:3000",
  symbol = "NVDA",
  fetcher = fetch,
} = {}) {
  const origin = new URL(baseUrl);
  if (!["http:", "https:"].includes(origin.protocol) || origin.username || origin.password)
    throw new Error("Use an HTTP(S) server URL without credentials");
  const ticker = symbol.trim().toUpperCase();
  if (!/^[A-Z][A-Z0-9.\-]{0,9}$/.test(ticker))
    throw new Error("Use a company ticker such as NVDA or AAPL");
  const url = new URL("/api/feed", origin);
  url.searchParams.set("symbol", ticker);
  const response = await fetcher(url, {
    headers: { Accept: "application/json" },
    signal: AbortSignal.timeout(10_000),
    redirect: "error",
  });
  if (!response.ok)
    throw new Error(
      `The saved feed returned HTTP ${response.status}. Check the server URL and company ticker.`,
    );
  if (!response.headers.get("content-type")?.includes("application/json"))
    throw new Error("Expected a JSON feed. Check the server URL and its access rules.");
  const result = FeedSchema.safeParse(await response.json());
  if (!result.success)
    throw new Error("The server returned a feed that does not match the core schema");
  return result.data;
}

export function describeFeed(feed) {
  if (feed.status === "unavailable")
    return "No collection is published. Enable the collector to create a saved feed.";
  const lines = [
    `Snapshot: ${feed.status} · ${feed.generated_at}`,
    `${feed.signals.length} findings · ${feed.reports.length} collected reports`,
  ];
  for (const signal of feed.signals) {
    lines.push(`${signal.ticker} · ${signal.kind} · ${signal.headline}`);
    lines.push(`  ${signal.evidence[0]?.source} · ${signal.evidence[0]?.url}`);
  }
  if (!feed.signals.length) {
    if (!feed.reports.length) lines.push("No reports for this symbol in the current snapshot.");
    else {
      lines.push("Collected headlines without an accepted signal (up to five):");
      for (const report of feed.reports.slice(0, 5)) {
        lines.push(`  ${report.title} · ${report.source} · ${report.url}`);
      }
    }
  }
  return lines.join("\n");
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { values } = parseArgs({
    options: {
      "base-url": { type: "string", default: "http://localhost:3000" },
      symbol: { type: "string", default: "NVDA" },
      json: { type: "boolean", default: false },
    },
  });
  try {
    const feed = await readFeed({ baseUrl: values["base-url"], symbol: values.symbol });
    console.log(values.json ? JSON.stringify(feed, null, 2) : describeFeed(feed));
  } catch (error) {
    console.error("Feed read failed. " + error.message);
    if (error.cause?.code === "ECONNREFUSED")
      console.error(
        "Start the local terminal with npm run dev or pass --base-url for a running server.",
      );
    process.exitCode = 1;
  }
}
