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
  const main = page.getByRole("main");
  await expect(main.getByRole("heading", { level: 1 })).toHaveText(/News\s+in\.\s*Signals\s+out\./);
  await expect(main.getByRole("link", { name: "Open news desk" })).toHaveAttribute("href", "/app");
  await expect(main.getByRole("link", { name: "Get the feed" })).toHaveAttribute("href", "#feed");
  await expect(page.locator("body")).not.toContainText(
    /Polymarket|Kalshi|Hyperliquid|airdrop|paper trading/i,
  );
  await fits(page);
});
test("the feed console reads one saved snapshot only when requested", async ({ page }) => {
  const requests: string[] = [];
  const snapshot = feed();
  await page.route("**/api/**", (route) => {
    const request = route.request();
    const url = new URL(request.url());
    requests.push(`${request.method()} ${url.pathname}${url.search}`);
    return route.fulfill({ json: snapshot });
  });
  await page.goto("/");
  await page.getByRole("main").getByRole("link", { name: "Get the feed" }).click();
  const panel = page.locator("#feed");
  await expect(panel.getByRole("button", { name: "cURL", exact: true })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await expect(panel).toContainText(new URL("/api/feed", page.url()).href);
  for (const name of ["JavaScript", "Python"]) {
    const language = panel.getByRole("button", { name, exact: true });
    await language.click();
    await expect(language).toHaveAttribute("aria-pressed", "true");
    await fits(page);
  }
  expect(requests).toEqual([]);
  await panel.getByRole("button", { name: "Run request" }).click();
  await expect(panel).toContainText(snapshot.signals[0]!.ticker);
  await expect(panel).toContainText(snapshot.signals[0]!.headline);
  expect(requests).toEqual(["GET /api/feed"]);
  await fits(page);
});
test("the feed console distinguishes an unpublished snapshot from a failed read", async ({
  page,
}) => {
  const empty = buildFeed(emptyMemory(), NOW);
  let reads = 0;
  await page.route("**/api/feed**", (route) => {
    reads++;
    if (reads === 1) return route.fulfill({ json: empty });
    return route.fulfill({ contentType: "text/html", body: "<html>Access checkpoint</html>" });
  });
  await page.goto("/");
  const panel = page.locator("#feed");
  const run = panel.getByRole("button", { name: "Run request" });
  await run.click();
  await expect(panel).toContainText("No snapshot published");
  await run.click();
  await expect(panel).toContainText("Could not read the feed");
  await expect(panel).not.toContainText("No snapshot published");
  await expect(panel).not.toContainText("Access checkpoint");
  expect(reads).toBe(2);
  await fits(page);
});
test("a failed request clears the previous finding in the feed console", async ({ page }) => {
  const snapshot = feed();
  let reads = 0;
  await page.route("**/api/feed**", (route) => {
    reads++;
    return route.fulfill(
      reads === 1 ? { json: snapshot } : { status: 503, json: { error: "feed_unavailable" } },
    );
  });
  await page.goto("/");
  const panel = page.locator("#feed");
  const run = panel.getByRole("button", { name: "Run request" });
  await run.click();
  await expect(panel).toContainText(snapshot.signals[0]!.headline);
  await run.click();
  await expect(panel).toContainText("Could not read the feed");
  await expect(panel).not.toContainText(snapshot.signals[0]!.headline);
  expect(reads).toBe(2);
});
test("a news-only snapshot leads with reporting while scoring is paused", async ({ page }) => {
  const snapshot = feed();
  snapshot.signals = [];
  snapshot.reports[0]!.scores = {};
  snapshot.coverage.scored_matches = 0;
  snapshot.coverage.scoring = "disabled";
  await page.route("**/api/feed**", (route) => route.fulfill({ json: snapshot }));
  await page.goto("/app");
  await expect(page.getByRole("heading", { name: "Collected reporting" })).toBeVisible();
  await expect(page.getByText("Unscored", { exact: true })).toBeVisible();
  await expect(page.getByRole("link", { name: /Apple raises guidance/ })).toHaveAttribute(
    "href",
    "https://example.test/article",
  );
  await expect(page.getByRole("group", { name: "Filter signals" })).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "Market attention" })).toHaveCount(0);
  await expect(page.getByRole("search")).toBeVisible();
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

test("the globe respects reduced motion and can be played and paused", async ({ page }) => {
  await page.goto("/");
  const play = page.getByRole("button", { name: "Play globe animation" });
  const pause = page.getByRole("button", { name: "Pause globe animation" });
  const frame = () =>
    page.locator("canvas").evaluate((canvas) => (canvas as HTMLCanvasElement).toDataURL());
  await expect(play).toBeVisible();
  await expect.poll(async () => (await frame()).length).toBeGreaterThan(20000);
  const reduced = await frame();
  await play.click();
  await expect(pause).toBeVisible();
  await expect.poll(async () => (await frame()) !== reduced).toBe(true);
  await pause.click();
  await expect(play).toBeVisible();
  const stopped = await frame();
  await page.evaluate(
    () =>
      new Promise<void>((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
      ),
  );
  expect((await frame()) === stopped).toBe(true);
});

test("code copies without a shell prompt or a feed request", async ({ page, context }) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  let reads = 0;
  await page.route("**/api/**", (route) => {
    reads++;
    return route.abort();
  });
  await page.goto("/");
  const panel = page.locator("#feed");
  for (const language of ["cURL", "JavaScript", "Python"]) {
    await panel.getByRole("button", { name: language, exact: true }).click();
    await panel.getByRole("button", { name: "Copy code" }).click();
    await expect(panel).toContainText("Copied");
    const snippet = await page.evaluate(() => navigator.clipboard.readText());
    expect(snippet).toEqual(await panel.locator("code").textContent());
    expect(snippet).toContain(new URL("/api/feed", page.url()).href);
    expect(snippet).not.toContain("$ ");
  }
  expect(reads).toBe(0);
});

test("section navigation works at every width, including Escape on mobile", async ({ page }) => {
  const mobile = page.viewportSize()!.width <= 720;
  await page.goto("/");
  const menu = page.getByRole("button", { name: "Navigation menu" });
  if (mobile) {
    await menu.click();
    await expect(page.getByRole("navigation")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(menu).toBeFocused();
    await expect(page.getByRole("navigation")).toBeHidden();
    await menu.click();
  } else {
    await expect(menu).toBeHidden();
  }
  await page.getByRole("navigation").getByRole("link", { name: "How it works" }).click();
  await expect(page).toHaveURL(/#approach$/);
  await expect(page.getByRole("navigation")).toBeVisible({ visible: !mobile });
  await fits(page);
});

test("the offline trace and JSON agree without hitting the feed", async ({ page }) => {
  let reads = 0;
  await page.route("**/api/**", (route) => {
    reads++;
    return route.abort();
  });
  await page.goto("/#example");
  const demo = page.locator("#example");
  await expect(demo).toContainText("Synthetic example");
  await expect(demo).toContainText("0.10%");
  await demo.getByRole("button", { name: "JSON", exact: true }).click();
  const result = JSON.parse(await demo.locator("code").innerText());
  expect(result.data_source).toBe("synthetic_offline_example");
  expect(result.feed.signals[0].ticker).toBe("NVDA");
  await fits(page);
  await demo.getByRole("button", { name: "Signal trace" }).click();
  await expect(demo).toContainText(result.feed.signals[0].headline);
  expect(reads).toBe(0);
});

test("a host checkpoint never retries or shows made-up findings", async ({ page }) => {
  let reads = 0;
  await page.route("**/api/feed", (route) => {
    reads++;
    return route.fulfill({ status: 429, contentType: "text/html", body: "<h1>Checkpoint</h1>" });
  });
  await page.goto("/#feed");
  const api = page.locator("#feed");
  await api.getByRole("button", { name: "Run request" }).click();
  await expect(api).toContainText("host limited this request");
  await expect(api).not.toContainText(/NVDA|Checkpoint/);
  expect(reads).toBe(1);
  await fits(page);
});
