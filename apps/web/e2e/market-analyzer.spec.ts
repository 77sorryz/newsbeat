import { AT, test, expect, polymarketSnapshot } from "./fixtures";
import { attentionFixture } from "./attention-fixtures";

test.use({ scenario: { attentionAsset: "crypto" } });
const title = "Will Bitcoin reach $100,000 by Friday?";
const question = { ...polymarketSnapshot().markets[0]!, id: "btc-friday", question: title, slug: "btc-on-friday", best_bid:.56,
  best_ask:.58, description:"Yes if Bitcoin reaches $100,000 on or before Friday.", outcomes:[{name:"Yes",price:.57},{name:"No",price:.43}] };
const kalshi = { status:"partial", generated_at: AT, valid_until:"2026-11-30T15:05:00Z", markets: [{
  ticker:"KXTEST-T12", title:"Will Cleveland win the game?", yes_sub_title:"Cleveland",
  href:"https://kalshi.com/markets/kxtest/sports/kxtest?op_market_ticker=KXTEST-T12",
  observed_at:AT, close_time:"2027-01-30T15:00:00Z", valid_until:"2026-11-30T15:05:00Z",
  yes_bid:35, yes_ask:38, rules_primary:"Cleveland must win the game.", rules_secondary:"" }] };
test.beforeEach(async({page})=>{
  await page.route("**/api/markets?view=analyzer", route => route.fulfill({ json:{
    generated_at:AT, markets:[question], kalshi, polymarket:{status:"ready",generated_at:AT} } }));
});

test("read a screenshot locally, confirm the contract, reuse a brief and practice at the book", async ({page,api},info)=>{
  const posts: unknown[] = [];
  const assets: string[] = [];
  page.on("request", r=>{ if (r.url().includes("/ocr/")) assets.push(r.url()); });
  const reports = attentionFixture("crypto").ranking[0]!.news;
  await page.route("**/api/predictions/open", async route=>{
    posts.push(route.request().postDataJSON());
    await route.fulfill({json:{
      generated_at:AT, candidate:{id:"polymarket:btc-friday",title,subject:"Yes",expiresAt:"2026-11-30T15:01:00Z"},
      jev:{ candidateFit:.8,strength:{index:2},direction:{value:"supports"} }, resolution:{rules:question.description,truncated:false},
      synthesis:"jev_only", jev_only_brief:{thesis:"The filing supports the case.",watch:["Check the next filing."],wrong_if:"The agency corrects the filing."},
      evidence:reports,
    }});
  });
  await page.goto("/app/analyze");
  const file = page.locator('input[type="file"]');
  await expect(page.getByRole("button",{name:"Upload a screenshot"})).toBeVisible();
  expect(assets).toHaveLength(0);
  const buffer = Buffer.from(await page.evaluate(({title,dark})=>{
    const canvas = document.createElement("canvas");
    canvas.width = 1080; canvas.height = 520;
    const c = canvas.getContext("2d")!;
    c.fillStyle = dark ? "#0e1017" : "#fff";
    c.fillRect(0,0,1080,520);
    c.fillStyle = dark ? "#fff" : "#1a1e2b";
    c.font = "36px Arial";
    c.fillText("Polymarket", 64, 80);
    c.font = "bold 44px Arial";
    c.fillText(title, 64, 238);
    c.font = "32px Arial";
    c.fillText("Yes 57c            No 43c", 64,400);
    return canvas.toDataURL().split(",")[1]!;
  },{title,dark:info.project.name.endsWith("dark")}),"base64");
  await file.setInputFiles({name:"local.png",mimeType:"image/png",buffer});
  const dialog = page.getByRole("dialog");
  await expect(dialog).toBeVisible({timeout:15000});
  expect(assets.some(url=>url.includes("traineddata"))).toBeTruthy();
  await dialog.getByRole("button",{name:/Will Bitcoin reach/}).click();
  const open = page.getByRole("button",{name:"Analyze this market"});
  await expect(open).toBeVisible();
  expect(posts).toHaveLength(0);
  await open.click();
  await expect(page.getByText("Supports Yes")).toBeVisible();
  expect(posts).toEqual([{id:"polymarket:btc-friday",scanReports:reports.map(r=>r.report_id)}]);
  await page.getByRole("button",{name:"Back to scanner"}).click();
  await page.getByLabel("Or paste a link or market question").fill("https://polymarket.com/event/fixture-event/btc-on-friday");
  await page.getByRole("button",{name:"Find market"}).click();
  await dialog.getByRole("button",{name:/Will Bitcoin reach/}).click();
  await open.click();
  await expect(page.getByText("Supports Yes")).toBeVisible();
  expect(posts).toHaveLength(1);
  await page.getByLabel("Virtual stake in dollars").fill("58");
  await page.getByRole("button",{name:"Open position"}).click();
  await expect(page.getByText("Positions (1)")).toBeVisible();
  await page.reload();
  await page.getByRole("link",{name:"Paper",exact:true}).click();
  await expect(page.getByText("Positions (1)")).toBeVisible();
  expect(api.blockedWrites).toEqual([]);
});

test("dashboard, filtered Kalshi picker and no-evidence abstention are usable on mobile",async({page,api})=>{
  await page.goto("/dashboard");
  await expect(page.locator(".scan-pick").first()).toBeVisible();
  if (page.viewportSize()!.width > 800) await page.locator(".scan-launch a").first().click();
  await page.getByRole("button",{name:"Browse markets",exact:true}).first().click();
  const dialog=page.getByRole("dialog");
  await dialog.getByRole("button",{name:"Sports",exact:true}).click();
  await expect(dialog).not.toContainText(title);
  await dialog.getByRole("button",{name:/Cleveland/}).click();
  await expect(page.getByText("No clear lean")).toBeVisible();
  await expect(page.getByRole("button",{name:"Analyze this market"})).toHaveCount(0);
  await expect(page.getByLabel("Selected market")).toContainText("38¢");
  expect(await page.evaluate(()=>document.documentElement.scrollWidth <= innerWidth)).toBeTruthy();
  await page.getByRole("button",{name:"Back to scanner"}).click();
  await page.getByLabel("Or paste a link or market question").fill("https://example.test/unrelated");
  await page.getByRole("button",{name:"Find market"}).click();
  await expect(dialog).toContainText("No match in the current feed");
  await page.keyboard.press("Escape");
  await expect(dialog).not.toBeVisible();
  expect(api.evaluations).toBe(0);
  expect(api.blockedWrites).toEqual([]);
});

test("landing leads to the analyzer and the desk preserves access to the signals feed", async({page,api},info)=>{
  async function checkLayout(key:string) {
    await page.evaluate(()=>document.fonts.ready);
    expect(await page.evaluate(()=>document.documentElement.scrollWidth <= innerWidth)).toBeTruthy();
    if (process.env.RB_CAPTURE) await page.screenshot({path:process.env.RB_CAPTURE + "/" + key + "-" + info.project.name + ".png"});
  }
  await page.goto("/");
  await expect(page.locator("#openings")).toBeVisible();
  await checkLayout("landing");
  await page.getByRole("link",{name:"Analyze a market",exact:true}).click();
  await expect(page.getByRole("button",{name:"Upload a screenshot"})).toBeVisible();
  await checkLayout("analyzer");
  await page.goto("/dashboard");
  await expect(page.locator(".scan-pick").first()).toBeVisible();
  await checkLayout("dashboard");
  await page.locator(".scan-pick").first().click();
  await expect(page.getByRole("button",{name:"Analyze this market"})).toBeVisible();
  await checkLayout("evidence");
  await page.getByRole("link",{name:"Explore signals"}).click();
  await expect(page.locator("#openings-title")).toBeVisible();
  await checkLayout("signals");
  const links = page.getByRole("navigation",{name:"Rarebird workspace"}).getByRole("link");
  for (const link of await links.all()) {
    await expect(link).toBeInViewport();
    expect(await link.evaluate(el => {
      const r=el.getBoundingClientRect();
      return el.contains(document.elementFromPoint(r.left+r.width/2,r.top+r.height/2));
    })).toBe(true);
  }
  expect(api.blockedWrites).toEqual([]);
});

test("Agent Reach surfaces a watch-only X lead with its market and no AI spend", async({page,api},info) => {
  const snapshot = attentionFixture("crypto");
  const url = "https://x.com/test_only/status/1234567890123456789";
  const asset = snapshot.ranking[0]!;
  Object.assign(asset.news[0]!, { report_id: "x-lead", url, title: "Bitcoin deposits resume after a node upgrade",
    source:"X @test_only · Unverified post", model:"TEST_ONLY", request_hash:"test", scored_at:AT });
  snapshot.coverage.notes = ["Agent Reach · X inbox stale. No new X posts checked this run."];
  let reads = 0, opens = 0;
  await page.route("**/api/{v2,public/snapshots}/attention?**", route => {
    reads++;
    return route.fulfill({ json:snapshot });
  });
  await page.route("**/api/predictions/open", route => { opens++; return route.abort(); });
  await page.goto("/dashboard#picks");
  await page.getByRole("button",{name:"X leads · 1"}).click();
  await expect(page.getByText(/X inbox stale/)).toBeVisible();
  const post = page.locator("article.scan-post");
  await expect(post.getByRole("link")).toHaveAttribute("href", url);
  await expect(post).toContainText("Unverified");
  await expect(post).toContainText(title);
  await expect(post).not.toContainText("Cleveland");
  expect(await page.evaluate(()=>document.documentElement.scrollWidth <= innerWidth)).toBeTruthy();
  if (process.env.RB_CAPTURE) await page.screenshot({path:process.env.RB_CAPTURE + "/social-" + info.project.name + ".png"});
  await page.getByRole("button",{name:"Reporting",exact:true}).click();
  await expect(post).toHaveCount(0);
  await page.getByRole("button",{name:"All",exact:true}).click();
  await post.getByRole("button").click();
  await expect(page.getByText(/Waiting for independent reporting/)).toBeVisible();
  await expect(page.getByRole("button",{name:"Analyze this market"})).toHaveCount(0);
  await expect(page.getByRole("link",{name:/Bitcoin deposits resume/})).toHaveAttribute("href", url);
  await expect(page.getByLabel("Virtual stake in dollars")).toBeVisible();
  expect(opens).toBe(0);
  expect(reads).toBe(1);
  expect(api.blockedWrites).toEqual([]);
});

test("rate limits block manual retries across navigation while the other snapshot remains usable", async({page,api}) => {
  let reads = 0;
  await page.route("**/api/{v2,public/snapshots}/attention?**", route => {
    reads++;
    return route.fulfill({ status:429, headers:{ "Retry-After":"120" } });
  });
  await page.goto("/dashboard");
  await expect(page.getByText(/Feed requests are limited/)).toBeVisible();
  await expect(page.getByRole("button",{name:"Refresh market data"})).toBeDisabled();
  await page.goto("/app/analyze");
  await expect(page.getByText(/Feed requests are limited/)).toBeVisible();
  await page.getByRole("button",{name:"Browse markets"}).click();
  const picker = page.getByRole("dialog");
  await expect(picker.getByRole("button",{name:"Refresh markets"})).toBeDisabled();
  await picker.getByRole("button",{name:/Will Bitcoin reach/}).click();
  await expect(page.getByText("No clear lean")).toBeVisible();
  await expect(page.getByLabel("Virtual stake in dollars")).toBeVisible();
  expect(reads).toBe(1);
  expect(api.evaluations).toBe(0);
  expect(api.blockedWrites).toEqual([]);
});

for (const limit of [
  { status: 503, error: "typesafe_rate_limited", label: "temporarily limited" },
  { status: 429, error: "opening_daily_cap_reached", label: "resets at 00:00 UTC" },
]) {
  test(`browser verification allows another attempt, then ${limit.error} prevents more posts`, async ({page}) => {
    let count = 0;
    await page.route("**/api/predictions/open", async route => {
      count++;
      if (count === 1) return route.fulfill({ status:429, json:{error:{code:"challenge"}} });
      await route.fulfill({ status:limit.status, json:{error:limit.error} });
    });
    const analyze = page.getByRole("button",{name:"Analyze this market"});
    const alert = page.getByLabel("Selected market").getByRole("alert");
    await page.goto("/dashboard");
    await page.locator(".scan-pick").first().click();
    await analyze.click();
    await expect(alert).toContainText("browser verification");
    await analyze.click();
    await expect(alert).toContainText(limit.label);
    await analyze.click();
    await expect(alert).toContainText(limit.label);
    await page.goto("/app/analyze#picks");
    await page.locator(".scan-pick").first().click();
    await analyze.click();
    await expect(alert).toContainText(limit.label);
    expect(count).toBe(2);
  });
}
