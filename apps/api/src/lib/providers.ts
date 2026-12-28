import { STOCKS, type Quote, type Report } from "@rarebird/contracts";
import { boundedFetch } from "./bounded-fetch.js";
import { iso, REFRESH_MS, type Memory } from "./memory.js";
import { makeReport, deduplicate } from "./matching.js";
import { searchGoogleNews } from "./providers/googlenews.js";
import { assertFeedXml, parseFeed } from "./providers/rss.js";

export type Collection = {
  reports: Report[];
  quotes: Quote[];
  source_checks: number;
  sources_ok: number;
  notes: string[];
};
const MARKET_FEEDS = [
  { publisher: "CNBC Markets", url: "https://www.cnbc.com/id/10000664/device/rss/rss.html" },
  { publisher: "MarketWatch", url: "https://feeds.content.dowjones.io/public/rss/mw_topstories" },
];
const number = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);
const object = (v: unknown): Record<string, any> =>
  v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, any>) : {};
const timely = (value: unknown, now: number): value is string =>
  typeof value === "string" && Number.isFinite(Date.parse(value)) && Date.parse(value) <= now;
export function parseStockSnapshot(
  data: unknown,
  stocks: typeof STOCKS,
  now: number,
  feed: "iex" | "sip",
): Quote[] {
  const rows = object(data);
  return stocks.flatMap((stock) => {
    const row = object(rows[stock.ticker]);
    const prices = (
      [
        ["latestTrade", "p", "trade"],
        ["minuteBar", "c", "minute_close"],
        ["dailyBar", "c", "daily_close"],
      ] as const
    )
      .flatMap(([field, key, kind]) => {
        const part = object(row[field]);
        return number(part[key]) && part[key] > 0 && timely(part.t, now)
          ? [{ price: part[key] as number, observed_at: part.t as string, kind }]
          : [];
      })
      .sort((a, b) => Date.parse(b.observed_at) - Date.parse(a.observed_at));
    const price = prices[0];
    if (!price) return [];
    const prior = object(row.prevDailyBar);
    const close =
      number(prior.c) &&
      prior.c > 0 &&
      timely(prior.t, now) &&
      Date.parse(prior.t) < Date.parse(price.observed_at)
        ? prior.c
        : null;
    return [
      {
        beat_id: stock.beat_id,
        symbol: stock.ticker,
        ...price,
        collected_at: iso(now),
        provider: "alpaca" as const,
        source_url: "https://alpaca.markets/data",
        feed,
        prior_close: close,
        change_percent: close ? (price.price / close - 1) * 100 : null,
      },
    ];
  });
}
export async function collectProviders(
  previous: Memory,
  now: number,
  fetcher: typeof fetch = fetch,
): Promise<Collection> {
  const request = boundedFetch(fetcher, AbortSignal.timeout(45_000));
  const slot = Math.floor(now / REFRESH_MS),
    names = Array.from({ length: 24 }, (_, i) => STOCKS[(slot * 24 + i) % STOCKS.length]!.label);
  const searches = [
    [
      "stock earnings",
      "raises guidance",
      "cuts guidance",
      "buyback",
      "merger agreement",
      "FDA approval",
      "recall",
      "wins contract",
    ],
    names.slice(0, 12),
    names.slice(12, 24),
  ];
  const tasks: Array<() => Promise<Report[]>> = searches.map((keywords) => async () => {
    const articles = await searchGoogleNews(
      keywords,
      { when: "2h", maxAttempts: 1, requestTimeoutMs: 6000 },
      request,
    );
    return articles.flatMap((a) => {
      const row = makeReport(a.title, a.url, a.source.title, a.dateTime, now);
      return row ? [row] : [];
    });
  });
  tasks.push(
    ...MARKET_FEEDS.map((feed) => async () => {
      const response = await request(feed.url, {
        headers: {
          Accept: "application/rss+xml, application/xml",
          "User-Agent": "Newsbeat/1.0 (+https://www.rarebird.network)",
        },
      });
      if (!response.ok) throw new Error("news_source_unavailable");
      const xml = await response.text();
      assertFeedXml(xml);
      return parseFeed(xml, feed.publisher).flatMap((article) => {
        const report = makeReport(
          article.title,
          article.url,
          article.publisher,
          article.published_at ?? "",
          now,
        );
        return report ? [report] : [];
      });
    }),
  );
  // Two waves cap concurrency without running one request per company.
  const results: PromiseSettledResult<Report[]>[] = [];
  for (let i = 0; i < tasks.length; i += 3)
    results.push(...(await Promise.allSettled(tasks.slice(i, i + 3).map((task) => task()))));
  const reports = deduplicate(
    [],
    results.flatMap((r) => (r.status === "fulfilled" ? r.value : [])),
  );
  const notes: string[] = [];
  const sources_ok = results.filter((r) => r.status === "fulfilled").length;
  if (sources_ok < tasks.length)
    notes.push(`${tasks.length - sources_ok} news sources were unavailable in this collection.`);
  const key = process.env.ALPACA_API_KEY?.trim() || process.env.APCA_API_KEY_ID?.trim();
  const secret = process.env.ALPACA_SECRET_KEY?.trim() || process.env.APCA_API_SECRET_KEY?.trim();
  let quotes: Quote[] = [];
  if (!key || !secret)
    notes.push(
      "Stock quotes are not configured. News remains available without market measurements.",
    );
  else {
    const identities = new Set(
      [...reports, ...previous.reports].flatMap((r) => r.candidates).slice(0, 240),
    );
    const stocks = STOCKS.filter((stock) => identities.has(stock.beat_id)).slice(0, 80);
    if (stocks.length) {
      const feed = process.env.NEWSBEAT_STOCK_FEED === "sip" ? "sip" : "iex";
      try {
        const response = await request(
          "https://data.alpaca.markets/v2/stocks/snapshots?" +
            new URLSearchParams({ symbols: stocks.map((s) => s.ticker).join(","), feed }),
          {
            headers: {
              "APCA-API-KEY-ID": key,
              "APCA-API-SECRET-KEY": secret,
              Accept: "application/json",
            },
            signal: AbortSignal.timeout(6000),
          },
        );
        if (!response.ok) throw new Error("stock_provider_unavailable");
        quotes = parseStockSnapshot(await response.json(), stocks, now, feed);
        if (quotes.length < stocks.length)
          notes.push(
            `Quotes were returned for ${quotes.length} of ${stocks.length} requested companies.`,
          );
      } catch {
        notes.push("The stock quote provider was unavailable in this collection.");
      }
    }
  }
  return { reports, quotes, source_checks: tasks.length, sources_ok, notes };
}
