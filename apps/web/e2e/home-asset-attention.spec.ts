import { test, expect, AT, NVDA, BTC } from "./fixtures";
import { attentionFixture } from "./attention-fixtures";
import { expectNoHorizontalOverflow, expectWithinViewportX } from "./assertions";

const feeds = [
  { asset: "equity", name: "Stock attention", refresh: "Refresh stock attention", route: "/app/stocks", identity: NVDA },
  { asset: "crypto", name: "Crypto attention", refresh: "Refresh crypto attention", route: "/app/crypto", identity: BTC },
] as const;
// The landing page shares one mixed snapshot between both asset panels.
function mixedAttention() {
  const data = attentionFixture("equity");
  const crypto = attentionFixture("crypto").ranking[0]!;
  data.ranking.push({ ...crypto, id: "TEST_ONLY_crypto" });
  data.coverage.evaluated_assets = data.ranking.length;
  return data;
}

test("landing keeps stock and crypto saved assessments distinct, with actual scores, bounded moves and exact sources", async ({ page, api }) => {
  const reads: string[] = [];
  await page.route("**/api/**/attention?*", route => {
    reads.push(new URL(route.request().url()).search);
    return route.fulfill({ json: mixedAttention() });
  });
  await page.goto("/");
  await page.getByRole("button", { name: "Stocks & crypto", exact: true }).click();
  await expect(page.locator("#asset-attention")).toBeVisible();
  for (const feed of feeds) {
    const panel = page.getByRole("region", { name: feed.name, exact: true });
    await expect(panel).toHaveAttribute("data-state", "ready");
    await expect(panel).toHaveAttribute("data-asset", feed.asset);
    await expect(panel.getByRole("heading", { name: feed.name, level: 3, exact: true })).toBeVisible();
    const card = panel.locator(".home-attention-card");
    await expect(card).toHaveCount(1);
    await expect(card).toContainText(feed.identity.ticker);
    await expect(card).toContainText(feed.identity.label);
    await expect(card).toContainText("72.5");
    await expect(card).toContainText("+1.50%");
    await expect(card).toContainText(/5\s*(?:min|minute)/i);
    await expect(card).not.toContainText(/\$1\.50|24\s*(?:h|hour)|72\.5%/i);
    await expect(panel.getByRole("status")).toContainText("Scoring incomplete");
    await expect(card.locator(`a[href="${feed.route}?beat=${encodeURIComponent(feed.identity.beat_id)}#asset-window"]`).first()).toBeVisible();
    const report = card.locator('a[href="https://example.test/report"]');
    await expect(report).toHaveCount(1);
    await expect(report).toHaveAttribute("target", "_blank");
    await expect(report).toHaveAttribute("rel", /noreferrer/);
    await expect(card).toContainText("TEST ONLY publisher");
    await expect(card).toContainText("TEST ONLY demand update");
    await expect(card.locator('footer time[datetime="2026-11-30T14:58:00.000Z"]')).toContainText("Nov 30 · 14:58 UTC");
    await expectWithinViewportX(card);
  }
  expect(reads).toEqual(["?limit=50"]);
  expect(api.reads.filter(read => read.path === "/api/markets")).toHaveLength(1);
  expect(api.evaluations).toBe(0);
  await expectNoHorizontalOverflow(page);
});

test("either asset refresh reads one shared snapshot pair without additional per-panel calls", async ({ page, api }) => {
  let reads = 0;
  await page.route("**/api/**/attention?*", route => {
    reads++;
    return route.fulfill({ json: mixedAttention() });
  });
  await page.goto("/#asset-attention");
  const marketReads = () => api.reads.filter(read => read.path === "/api/markets").length;
  for (const [index, feed] of feeds.entries()) {
    const panel = page.getByRole("region", { name: feed.name, exact: true });
    await expect(panel).toHaveAttribute("data-state", "ready");
    expect([reads, marketReads()]).toEqual([index + 1, index + 1]);
    await panel.getByRole("button", { name: feed.refresh, exact: true }).click();
    await expect.poll(() => [reads, marketReads()]).toEqual([index + 2, index + 2]);
    for (const current of feeds) {
      const updated = page.getByRole("region", { name: current.name, exact: true });
      await expect(updated).toHaveAttribute("data-state", "ready");
      await expect(updated.locator(".home-attention-card")).toContainText(current.identity.ticker);
    }
  }
  expect(api.evaluations).toBe(0);
  expect(api.blockedWrites).toEqual([]);
});

test("both panels show loading until the shared snapshot arrives", async ({ page, api }) => {
  let release!: () => void;
  const held = new Promise<void>(resolve => { release = resolve; });
  await page.route("**/api/**/attention?*", async route => {
    await held;
    await route.fulfill({ json: mixedAttention() });
  });
  try {
    await page.goto("/#stock-attention");
    for (const feed of feeds) {
      const panel = page.getByRole("region", { name: feed.name, exact: true });
      await expect(panel).toHaveAttribute("data-state", "loading");
      await expect(panel.getByRole("status")).toContainText("Reading feed…");
      await expect(panel.locator(".home-attention-card")).toHaveCount(0);
      await expect(panel.getByRole("button", { name: feed.refresh, exact: true })).toBeDisabled();
    }
    release();
    for (const feed of feeds) {
      const panel = page.getByRole("region", { name: feed.name, exact: true });
      await expect(panel).toHaveAttribute("data-state", "ready");
      await expect(panel.locator(".home-attention-card")).toHaveCount(1);
    }
    expect(api.evaluations).toBe(0);
  } finally { release(); }
});

for (const mode of ["http-error", "malformed", "empty", "future-snapshot"] as const) {
  test(`shared ${mode} snapshot never fabricates findings and recovers on one refresh`, async ({ page, api }) => {
    let reads = 0;
    await page.route("**/api/**/attention?*", async route => {
      const data = mixedAttention();
      if (++reads > 1) { await route.fulfill({ json: data }); return; }
      if (mode === "http-error") { await route.fulfill({ status: 503, json: { error: "TEST_ONLY_unavailable" } }); return; }
      if (mode === "malformed") { await route.fulfill({ json: { ranking: null } }); return; }
      if (mode === "empty") { data.ranking = []; data.status = "empty"; }
      if (mode === "future-snapshot") data.generated_at = "2026-11-30T15:00:20.000Z";
      await route.fulfill({ json: data });
    });
    await page.goto("/#crypto-attention");
    for (const feed of feeds) {
      const panel = page.getByRole("region", { name: feed.name, exact: true });
      await expect(panel).toHaveAttribute("data-state", mode === "empty" ? "ready" : "error");
      await expect(panel.locator(".home-attention-card")).toHaveCount(0);
      await expect(panel).toContainText(mode === "empty" ? "Nothing current in this preview." : "Waiting for fresh data.");
    }
    expect(reads).toBe(1);
    await page.getByRole("button", { name: "Refresh stock attention", exact: true }).click();
    for (const feed of feeds) {
      const panel = page.getByRole("region", { name: feed.name, exact: true });
      await expect(panel.locator(".home-attention-card")).toHaveCount(1);
      await expect(panel).toHaveAttribute("data-state", "ready");
    }
    expect(reads).toBe(2);
    expect(api.evaluations).toBe(0);
    await expectNoHorizontalOverflow(page);
  });
}

test("a missing stock finding leaves the crypto result visible in the same snapshot", async ({ page, api }) => {
  await page.route("**/api/**/attention?*", route => route.fulfill({ json: attentionFixture("crypto") }));
  await page.goto("/#asset-attention");
  const stock = page.getByRole("region", { name: "Stock attention", exact: true });
  const crypto = page.getByRole("region", { name: "Crypto attention", exact: true });
  await expect(stock).toContainText("Nothing current in this preview.");
  await expect(stock.locator(".home-attention-card")).toHaveCount(0);
  await expect(crypto.locator(".home-attention-card")).toContainText(BTC.ticker);
  expect(api.evaluations).toBe(0);
  expect(api.blockedWrites).toEqual([]);
});

test("independent news remains news-only, without an invented attention score, price or measured move", async ({ page, api }) => {
  await page.route("**/api/**/attention?*", async route => {
    const data = mixedAttention();
    data.news_discoveries = data.ranking.map(row => ({ beat_id: row.beat_id, ticker: row.ticker, label: row.label, asset: row.asset,
      known_at: row.evaluated_at, expires_at: row.expires_at, priority: 40,
      score_kind: "heuristic_evidence_priority_not_probability",
      report: { ...row.news[0]!, report_id: `TEST_ONLY_independent_${row.asset}`, title: "TEST ONLY independent news discovery",
        model: "TEST_ONLY_model", request_hash: "TEST_ONLY_hash", scored_at: row.evaluated_at,
        product: .67, recency_weight: .99, contribution: .66 } }));
    data.ranking = [];
    await route.fulfill({ json: data });
  });
  await page.goto("/#asset-attention");
  for (const feed of feeds) {
    const panel = page.getByRole("region", { name: feed.name, exact: true });
    await expect(panel).toHaveAttribute("data-state", "ready");
    const card = panel.locator(".home-attention-card");
    await expect(card).toHaveCount(1);
    await expect(card).toContainText("News only");
    await expect(card).toContainText("TEST ONLY independent news discovery");
    await expect(card).toContainText("TEST ONLY publisher");
    await expect(card.locator('a[href="https://example.test/report"]')).toHaveCount(1);
    await expect(card).not.toContainText(/72\.5|40\s*\/\s*100|1\.50%|\$|24\s*h/i);
  }
  expect(api.evaluations).toBe(0);
});

test("expiry hides saved findings without polling and a stale manual refresh cannot restore them", async ({ page, api }) => {
  let reads = 0;
  await page.route("**/api/**/attention?*", route => {
    reads++;
    return route.fulfill({ json: mixedAttention() });
  });
  await page.clock.install({ time: new Date(Date.parse(AT) - 60_000) });
  await page.clock.pauseAt(new Date(AT));
  await page.goto("/#asset-attention");
  for (const feed of feeds) await expect(page.getByRole("region", { name: feed.name, exact: true }).locator(".home-attention-card")).toHaveCount(1);
  await page.clock.fastForward(60_101);
  for (const feed of feeds) {
    await expect(page.getByRole("region", { name: feed.name, exact: true }).locator(".home-attention-card")).toHaveCount(0);
  }
  expect(reads).toBe(1);
  await page.getByRole("button", { name: "Refresh crypto attention", exact: true }).click();
  await expect.poll(() => reads).toBe(2);
  for (const feed of feeds) {
    const panel = page.getByRole("region", { name: feed.name, exact: true });
    await expect(panel).toHaveAttribute("data-state", "error");
    await expect(panel.locator(".home-attention-card")).toHaveCount(0);
  }
  expect(api.evaluations).toBe(0);
  expect(api.blockedWrites).toEqual([]);
});
