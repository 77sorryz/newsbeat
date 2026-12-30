import { STOCKS, type Quote, type Report, useful } from "@rarebird/contracts";
import { eligibleForScoring } from "./matching.js";
import { iso, type Memory } from "./memory.js";
import type { MinuteBar } from "./minute-bars.js";
import { developingNews } from "./stories.js";
import type { Mapping } from "./scoring.js";

const MINUTE = 60_000;
export const EARLY_WINDOW = 60 * MINUTE;
export const QUIET_LIMIT = 0.35;
const stocks = new Map(STOCKS.map((s) => [s.beat_id, s.ticker]));
type Check = NonNullable<Memory["price_checks"]>[number];

export function sessionMinute(now: number) {
  const day = new Date(now).getUTCDay();
  if (day === 0 || day === 6) return -1;
  const time = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/New_York",
    hourCycle: "h23",
    hour: "2-digit",
    minute: "2-digit",
  }).format(now);
  const minute = Number(time.slice(0, 2)) * 60 + Number(time.slice(-2));
  return minute < 570 || minute >= 960 ? -1 : minute - 570;
}

export function earlyCandidate(report: Report, now: number) {
  return (
    now - Date.parse(report.published_at) < EARLY_WINDOW &&
    developingNews(report, now) &&
    eligibleForScoring(report, now)
  );
}

// Keep following active watches while reserving space for fresh news.
export function priceTargets(memory: Memory, now: number) {
  const jobs = memory.reports
    .map((report) => ({ report, lead: developingNews(report, now) }))
    .filter(
      ({ report, lead }) =>
        lead ||
        (now - Date.parse(report.published_at) < EARLY_WINDOW &&
          eligibleForScoring(report, now) &&
          !/\?|^(?:opinion|why |how |should )/i.test(report.title)),
    )
    .sort(
      (a, b) =>
        Number(b.lead) - Number(a.lead) ||
        b.report.published_at.localeCompare(a.report.published_at),
    )
    .flatMap(({ report }) =>
      report.candidates.flatMap((stockId) => {
        const symbol = stocks.get(stockId);
        const score = report.scores[stockId];
        if (!symbol || (score && (!useful(score) || score.novelty < 0.65))) return [];
        return [{ report, stockId, symbol }];
      }),
    );
  const watch = jobs.filter((j) => j.report.scores[j.stockId] && earlyCandidate(j.report, now));
  const selected = new Set([...new Set(watch.map((j) => j.symbol))].slice(0, 6));
  for (const { symbol } of jobs) {
    if (selected.size === 12) break;
    selected.add(symbol);
  }
  return { symbols: [...selected], jobs: jobs.filter((j) => selected.has(j.symbol)) };
}

function measure(report: Report, quote: Quote, bars: MinuteBar[], now: number): Check | undefined {
  const published = Date.parse(report.published_at);
  const firstSeen = Date.parse(report.first_seen_at);
  const last = bars.at(-1)!;
  // A full bar after discovery and an actual pre-publication close are required.
  if (last.end - MINUTE < Math.max(firstSeen, published) || now - last.end > 3 * MINUTE) return;
  const baseline = bars.filter((b) => b.end <= published).at(-1);
  if (!baseline || published - baseline.end > 3 * MINUTE) return;
  let previous = baseline.end,
    peak = 0;
  for (const b of bars) {
    if (b.end <= baseline.end) continue;
    if (b.end - previous > 3 * MINUTE) return;
    previous = b.end;
    peak = Math.max(peak, Math.abs(b.high - baseline.close), Math.abs(b.low - baseline.close));
  }
  return {
    report_id: report.id,
    beat_id: quote.beat_id,
    published_at: report.published_at,
    observed_at: quote.observed_at,
    feed: quote.feed,
    baseline_at: iso(baseline.end),
    baseline_price: baseline.close,
    peak_abs_percent: Number(((peak / baseline.close) * 100).toFixed(8)),
  };
}

export function applyPrices(
  memory: Memory,
  targets: ReturnType<typeof priceTargets>,
  bySymbol: Map<string, MinuteBar[]>,
  now: number,
  feed: Quote["feed"],
) {
  const checks: Check[] = [],
    quiet: Mapping[] = [];
  const quotes: Memory["quotes"] = {};
  for (const { report, stockId, symbol } of targets.jobs) {
    const bars = bySymbol.get(symbol);
    const latest = bars?.at(-1);
    if (!bars || !latest || latest.end > now || now - latest.end > 3 * MINUTE) continue;
    const quote: Quote = {
      beat_id: stockId,
      symbol,
      price: latest.close,
      observed_at: iso(latest.end),
      collected_at: iso(now),
      provider: "alpaca",
      source_url: "https://alpaca.markets/data",
      kind: "minute_close",
      feed,
      prior_close: null,
      change_percent: null,
    };
    quotes[stockId] = quote;
    // Other recent company headlines can use spare slots for prices only.
    if (checks.length >= 500 || !earlyCandidate(report, now)) continue;
    const check = measure(report, quote, bars, now);
    if (!check) continue;
    const prior = memory.price_checks?.find(
      (c) =>
        c.beat_id === stockId &&
        c.report_id === report.id &&
        c.published_at === report.published_at &&
        c.feed === feed,
    );
    if (prior) check.peak_abs_percent = Math.max(check.peak_abs_percent, prior.peak_abs_percent);
    checks.push(check);
    if (check.peak_abs_percent < QUIET_LIMIT) quiet.push({ report, stockId });
  }
  memory.quotes = quotes;
  memory.price_checks = checks;
  return quiet;
}
