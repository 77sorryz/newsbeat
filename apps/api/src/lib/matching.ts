import { createHash } from "node:crypto";
import { STOCKS, type Report, type Stock } from "@rarebird/contracts";
import { RETENTION_MS, iso } from "./memory.js";

const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const ordinary = new Set([
  "apple",
  "ball",
  "bill",
  "block",
  "box",
  "city",
  "gap",
  "match",
  "people",
  "post",
  "target",
]);
const aliases = STOCKS.flatMap((stock) =>
  [...new Set([stock.label, ...stock.keywords])]
    .filter((name) => name.length > 2 && !/^[A-Z0-9]{1,6}$/.test(name))
    .map((name) => ({ stock, name, pattern: new RegExp(`\\b${escape(name)}\\b`, "i") })),
).sort((a, b) => b.name.length - a.name.length);
const symbols = new Map(STOCKS.map((s) => [s.ticker.toUpperCase(), s]));
export function matchStocks(title: string): Stock[] {
  const matches = new Map<string, Stock>();
  for (const match of title.matchAll(/(?:\$|\b(?:NYSE|NASDAQ):\s*|\()([A-Z][A-Z0-9.\-]{0,9})\b/g)) {
    const stock = symbols.get(match[1]!);
    if (stock) matches.set(stock.beat_id, stock);
  }
  // Remove only the incidental phrase from the alias search. Keep explicit
  // tickers, other companies and the original reporting intact.
  let remaining = title
    .replace(
      /\b(?:a toast (?:to|for)|(?:champagne|midnight) toast|toast\s*[:–—-]\s*(?:the )?best of bread|toast (?:tribute band|concert))\b/gi,
      " ",
    )
    .replace(
      /\b(?:(?:events?|concerts?|festivals?|parades?) in|(?:city|town) of|downtown) Corning\b(?!\s+(?:Inc|Incorporated)\b)/gi,
      " ",
    );
  if (/\bMoneyist\b/i.test(title) && /\b(?:letter|reader|column)\b/i.test(title))
    remaining = remaining.replace(
      /\b(?:from|by) (?:a )?Walmart (?:worker|employee|cashier)\b/gi,
      " ",
    );
  for (const { stock, name, pattern } of aliases) {
    if (!pattern.test(remaining)) continue;
    // The index and its investing strategies are not evidence about Dow Inc.
    if (
      stock.ticker === "DOW" &&
      /\b(?:Dogs of the Dow|Dow Jones|Dow Industrials|Dow 30|the Dow)\b/i.test(title) &&
      !/\bDow (?:Inc|Chemical)\b/i.test(title)
    )
      continue;
    if (
      stock.ticker === "AAPL" &&
      /\b(?:apple[- ](?:snails?|soda|juice|pie|orchards?|cider|trees?)|golden apple)\b/i.test(
        title,
      ) &&
      !/\b(?:AAPL|Apple Inc|iPhones?|iPads?|macOS|App Store|Tim Cook)\b/i.test(title)
    )
      continue;
    if (
      ordinary.has(name.toLowerCase()) &&
      !/\b(?:stock|shares|earnings|CEO|CFO|Inc|Corp|dividend|buyback|revenue|guidance|acquire|acquisition)\b/i.test(
        title,
      )
    )
      continue;
    matches.set(stock.beat_id, stock);
    remaining = remaining.replace(pattern, " ");
    if (matches.size >= 4) break;
  }
  // Ticker-led releases are common in first reports, while arbitrary uppercase words are not identities.
  for (const match of title.matchAll(
    /\b([A-Z][A-Z0-9.\-]{1,5})\s+(?:announces|reports|raises guidance|cuts guidance|wins|agrees|acquires|files)\b/g,
  )) {
    const stock = symbols.get(match[1]!);
    if (stock) matches.set(stock.beat_id, stock);
  }
  return [...matches.values()].slice(0, 4);
}
export function headlineKey(title: string, publisher = "") {
  let value = title.normalize("NFKC").toLowerCase().trim();
  if (publisher && value.endsWith(publisher.toLowerCase()))
    value = value.slice(0, -publisher.length).replace(/\s*[-–—|]\s*$/, "");
  return value
    .replace(/^(?:breaking(?: news)?|just in|flash|update\s*\d+)\s*[:|–—-]\s*/, "")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}
export const reportKey = (r: Pick<Report, "title" | "source">) => headlineKey(r.title, r.source);
export const mappingId = (r: Report, id: string) =>
  createHash("sha256")
    .update(JSON.stringify([reportKey(r), id]))
    .digest("hex");
export function makeReport(
  title: string,
  url: string,
  source: string,
  published: string,
  now: number,
): Report | null {
  const time = Date.parse(published);
  if (
    !Number.isFinite(time) ||
    time > now ||
    time <= now - RETENTION_MS ||
    title.length < 12 ||
    title.length > 500 ||
    !source ||
    source.length > 120 ||
    url.length > 1000
  )
    return null;
  let link: URL;
  try {
    link = new URL(url);
    if (!/^https?:$/.test(link.protocol) || link.username || link.password) return null;
  } catch {
    return null;
  }
  for (const key of [...link.searchParams.keys()])
    if (/^utm_|^fbclid$|^gclid$/.test(key)) link.searchParams.delete(key);
  link.hash = "";
  const candidates = matchStocks(title).map((s) => s.beat_id);
  if (
    !candidates.length ||
    /^(?:paid (?:post|content)|advertorial|sponsored)\s*[:|–—-]/i.test(title)
  )
    return null;
  return {
    id:
      "r_" +
      createHash("sha256")
        .update(JSON.stringify([headlineKey(title, source), candidates.slice().sort()]))
        .digest("hex")
        .slice(0, 24),
    title: title.trim(),
    url: link.toString(),
    source,
    published_at: iso(time),
    first_seen_at: iso(now),
    candidates,
    scores: {},
  };
}
export const developing = (r: Report) =>
  /\b(?:raises? guidance|cuts? guidance|earnings|guidance|buyback|dividend|merger|acquir\w*|FDA|approval|recall|contract|outage|lawsuit|investigat\w*|files?|filing|launch\w*|announc\w*|wins?)\b/i.test(
    r.title,
  );
export const eligibleForScoring = (r: Report, now: number) =>
  now - Date.parse(r.published_at) < 2 * 3600_000 &&
  !/^(?:stock market today|how much|should (?:you|i)|top \d+ stocks|\d+ stocks to)\b/i.test(
    r.title,
  ) &&
  (developing(r) ||
    !/\b(?:stock price today|technical analysis|price target|stocks? (?:rose|fell|gained|slid|soared)|shares? (?:rose|fell|gained|slid|soared))\b/i.test(
      r.title,
    ));
export function deduplicate(previous: Report[], incoming: Report[]) {
  const rows = new Map<string, Report>();
  for (const report of [...previous, ...incoming].sort(
    (a, b) => Date.parse(a.first_seen_at) - Date.parse(b.first_seen_at),
  )) {
    const key = reportKey(report),
      old = rows.get(key);
    if (!old) rows.set(key, report);
    else
      rows.set(key, {
        ...old,
        candidates: [...new Set([...old.candidates, ...report.candidates])].slice(0, 4),
        scores: { ...report.scores, ...old.scores },
        published_at: iso(Math.min(Date.parse(old.published_at), Date.parse(report.published_at))),
      });
  }
  return [...rows.values()]
    .sort((a, b) => Date.parse(b.published_at) - Date.parse(a.published_at))
    .slice(0, 500);
}
