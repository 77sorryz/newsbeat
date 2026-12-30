import { STOCKS, type Quote, type Report, useful, DEVELOPING_NEWS_MS } from "@rarebird/contracts";
import { eligibleForScoring } from "./matching.js";
import { iso, type Memory } from "./memory.js";
import { MAX_PRICE_SYMBOLS, MAX_LOOKBACK_MINUTES, type MinuteBar } from "./minute-bars.js";
import { developingNews } from "./stories.js";
import type { Mapping } from "./scoring.js";

const MINUTE = 60_000;
export const EARLY_WINDOW = 60 * MINUTE;
export const QUIET_LIMIT = 0.35;
type Screen = NonNullable<NonNullable<Memory["coverage"]["price_check"]>["screen"]>;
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

// Prioritize active watches and fresh catalysts. For the remaining quote-only
// slots, rotate past names priced on the previous pass in a busy edition.
export function priceTargets(memory: Memory, now: number) {
  const candidates = memory.reports.flatMap((report) => {
    const age = now - Date.parse(report.published_at);
    if (age < 0 || age >= DEVELOPING_NEWS_MS) return [];
    const lead = developingNews(report, now);
    const eligible = eligibleForScoring(report, now);
    if (!lead && (!eligible || /\?|^(?:opinion|why |how |should )/i.test(report.title))) return [];
    const timelyLead = lead && eligible && age < EARLY_WINDOW;
    // A just-discovered story is visible immediately. In a crowded batch,
    // give scarce price slots to stories that can already have a full bar.
    const ready =
      Math.max(Date.parse(report.first_seen_at), Date.parse(report.published_at)) <=
      Math.floor(now / MINUTE) * MINUTE - MINUTE;
    return report.candidates.flatMap((stockId) => {
      const symbol = stocks.get(stockId);
      const review = report.scores[stockId];
      if (!symbol || (review && !useful(review))) return [];
      const early = timelyLead && (!review || review.novelty >= 0.65);
      let priority = memory.quotes[stockId] ? 5 : 4;
      if (lead) priority = 3;
      if (early) priority = !ready ? 2 : review ? 0 : 1;
      return [{ report, stockId, symbol, early, priority }];
    });
  });
  candidates.sort(
    (a, b) => a.priority - b.priority || b.report.published_at.localeCompare(a.report.published_at),
  );
  const selected = new Set<string>();
  let eligible = 0,
    minutes = 4;
  const jobs = candidates.filter((job) => {
    if (job.early) eligible++;
    // All qualifying issuers compete for the full batch. Cap incidental
    // transfer on long windows when filling the last slots with quotes only.
    const budget =
      job.priority <= 3
        ? MAX_PRICE_SYMBOLS
        : Math.min(MAX_PRICE_SYMBOLS, Math.max(24, Math.floor(1440 / minutes)));
    if (selected.size >= budget && !selected.has(job.symbol)) return false;
    selected.add(job.symbol);
    // Only developing stories need historical bars. A quote alone needs four minutes.
    if (job.early)
      minutes = Math.max(
        minutes,
        Math.ceil((now - Date.parse(job.report.published_at)) / MINUTE) + 4,
      );
    return true;
  });
  return {
    symbols: [...selected],
    jobs,
    eligible,
    minutes: Math.min(minutes, MAX_LOOKBACK_MINUTES),
  };
}

function measure(
  report: Report,
  quote: Quote,
  bars: MinuteBar[],
): Check | "waiting" | "missing_baseline" | "gaps" {
  const published = Date.parse(report.published_at);
  const firstSeen = Date.parse(report.first_seen_at);
  const last = bars.at(-1)!;
  // A full bar after discovery and an actual pre-publication close are required.
  if (last.end - MINUTE < Math.max(firstSeen, published)) return "waiting";
  const baseline = bars.filter((b) => b.end <= published).at(-1);
  if (!baseline || published - baseline.end > 3 * MINUTE) return "missing_baseline";
  let previous = baseline.end,
    peak = 0;
  for (const b of bars) {
    if (b.end <= baseline.end) continue;
    if (b.end - previous > 3 * MINUTE) return "gaps";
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
  const screen: Screen = {
    eligible: targets.eligible,
    selected: 0,
    missing_quote: 0,
    missing_baseline: 0,
    waiting: 0,
    gaps: 0,
    moved: 0,
    unreviewed: 0,
    rejected: 0,
    low_novelty: 0,
    qualified: 0,
  };
  for (const { report, stockId, symbol, early } of targets.jobs) {
    const compare = early && checks.length < 500;
    if (compare) screen.selected++;
    const bars = bySymbol.get(symbol);
    const latest = bars?.at(-1);
    if (!bars || !latest || latest.end > now || now - latest.end > 3 * MINUTE) {
      if (compare) screen.missing_quote++;
      continue;
    }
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
    if (!compare) continue;
    const check = measure(report, quote, bars);
    if (typeof check === "string") {
      screen[check]++;
      continue;
    }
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
    else screen.moved++;
  }
  memory.quotes = quotes;
  memory.price_checks = checks;
  return { quiet, screen };
}
