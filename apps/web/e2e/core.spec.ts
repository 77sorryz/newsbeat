import { test, expect } from "@playwright/test";
import { STOCKS } from "@rarebird/contracts";
import { buildFeed } from "@rarebird/api";
import { emptyMemory, iso, RETENTION_MS } from "../../api/src/lib/memory";
import { makeReport } from "../../api/src/lib/matching";
const NOW = Date.parse("2026-12-28T12:00:00.000Z"),
  stock = STOCKS.find((s) => s.ticker === "AAPL")!;
function feed() {
  const memory = emptyMemory(),
    report = makeReport(
      "Apple raises guidance after iPhone demand update",
      "https://example.test/article",
      "TEST ONLY Publisher",
      iso(NOW - 600000),
      NOW - 540000,
    )!;
  report.scores[stock.beat_id] = {
    identity: 0.97,
    relevance: 0.88,
    novelty: 0.85,
    materiality: 0.8,
    favorable: 0.8,
    adverse: 0.1,
    model: "TEST ONLY model",
    request_hash: "TEST ONLY request",
    scored_at: iso(NOW),
    sequence: 1,
  };
  memory.generated_at = iso(NOW);
  memory.reports = [report];
  memory.quotes[stock.beat_id] = {
    beat_id: stock.beat_id,
    symbol: "AAPL",
    price: 200.2,
    collected_at: iso(NOW),
    observed_at: iso(NOW),
    provider: "alpaca",
    source_url: "https://alpaca.markets/data",
    kind: "trade",
    feed: "iex",
    prior_close: 199,
    change_percent: 0.6,
  };
  memory.samples[stock.beat_id] = [
    [NOW - 900000, 200],
    [NOW, 200.2],
  ];
  memory.coverage = {
    news_requests: 5,
    news_sources: 5,
    stock_quotes: 1,
    scoring: "ready",
    notes: [],
    reports_truncated: false,
  };
  return buildFeed(memory, NOW);
}
test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(NOW);
  await page.route("**/*", (route) =>
    ["localhost", "127.0.0.1"].includes(new URL(route.request().url()).hostname)
      ? route.continue()
      : route.abort(),
  );
});
async function fits(page: import("@playwright/test").Page) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(
    true,
  );
}
test("landing describes company news and points to the core desk", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    "Know what changed.See what follows.",
  );
  await expect(page.getByRole("link", { name: "Explore the news desk" })).toHaveAttribute(
    "href",
    "/app",
  );
  await expect(page.locator("body")).not.toContainText(
    /Polymarket|Kalshi|Hyperliquid|airdrop|paper trading/i,
  );
  await fits(page);
});
test("a finding shows original evidence and measured response without model calls", async ({
  page,
}) => {
  let reads = 0,
    writes = 0;
  page.on("request", (r) => {
    if (r.method() !== "GET") writes++;
  });
  await page.route("**/api/feed**", (route) => {
    reads++;
    return route.fulfill({ json: feed() });
  });
  await page.goto("/app");
  const card = page.getByRole("button", { name: /AAPL.*Apple.*Developing.*raises guidance/ });
  await expect(card).toBeVisible();
  await card.click();
  const panel = page.getByRole("complementary");
  await expect(panel.getByRole("heading", { name: /AAPL/ })).toBeVisible();
  await expect(panel.getByRole("link", { name: /TEST ONLY Publisher/ })).toHaveAttribute(
    "href",
    "https://example.test/article",
  );
  await expect(panel).toContainText("Measured reaction +0.10%");
  await expect(panel.getByText("Company identity", { exact: true })).not.toBeVisible();
  await panel.getByText("TypeSafe AI judgments", { exact: true }).click();
  await expect(panel).toContainText("0.97");
  expect(reads).toBe(1);
  expect(writes).toBe(0);
  await fits(page);
});
test("ticker deep links use one scoped read and failed reads remove findings", async ({ page }) => {
  const paths: string[] = [];
  await page.route("**/api/feed**", (route) => {
    paths.push(new URL(route.request().url()).search);
    return route.fulfill(
      paths.length === 1 ? { json: feed() } : { status: 503, json: { error: "feed_unavailable" } },
    );
  });
  await page.goto("/app?stock=AAPL");
  await expect(page.getByRole("button", { name: /AAPL.*raises guidance/ })).toBeVisible();
  expect(paths).toEqual(["?symbol=AAPL"]);
  await page.getByRole("button", { name: "Refresh saved snapshot" }).click();
  await expect(
    page.getByRole("heading", { name: "The snapshot could not be read." }),
  ).toBeVisible();
  await expect(page.getByRole("button", { name: /AAPL.*raises guidance/ })).toHaveCount(0);
  await fits(page);
});
test("evidence expires locally without polling or paid requests", async ({ page }) => {
  await page.clock.install({ time: NOW });
  let reads = 0;
  await page.route("**/api/feed**", (route) => {
    reads++;
    return route.fulfill({ json: feed() });
  });
  await page.goto("/app");
  await expect(page.getByRole("button", { name: /AAPL.*raises guidance/ })).toBeVisible();
  await page.clock.fastForward(RETENTION_MS + 1);
  await expect(page.getByRole("button", { name: /AAPL.*raises guidance/ })).toHaveCount(0);
  await expect(
    page.getByText("No reporting within the current evidence window.", { exact: true }),
  ).toBeVisible();
  expect(reads).toBe(1);
});
test("the public sitemap and links expose only the core product", async ({ page, request }) => {
  await page.goto("/about");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("The story andthe measurement.");
  await fits(page);
  const map = await request.get("/sitemap.xml");
  expect(map.status()).toBe(200);
  expect((await map.text()).match(/<loc>/g)).toHaveLength(3);
  for (const path of [
    "/app/markets",
    "/app/analyze",
    "/crypto",
    "/pricing",
    "/api/markets",
    "/api/mcp",
    "/api/predictions/open",
  ])
    expect((await request.get(path)).status()).toBe(404);
});
