import { SEED_BEATS, type Beat } from "@rarebird/contracts";
import { mappingPriority } from "./attention-news-discovery.js";
import { jobId } from "./event-flow.js";
import type { Memory, Report } from "./memory.js";

const catalog = new Map(SEED_BEATS.map(beat => [beat.beat_id, beat]));
const ordinaryNames = new Set(["ball", "bill", "block", "box", "city", "gap", "match", "people", "post", "target"]);
const fruit = /\b(?:apple[- ](?:snails?|cider|juice|pie|soda|orchards?|harvest|trees?)|golden apple (?:awards?|teach\w*|educat\w*)|(?:candy|green|caramel) apples?)\b/i;
const company = /\b(?:AAPL|Apple Inc|iPhones?|iPads?|macOS|App Store|Tim Cook)\b/i;

// The catalog also contains common words, e.g. POST in "post-quantum".
// Apply guards to the individual match, never to the other assets in a story.
function incidental(beat: Beat, title: string) {
  if (beat.ticker === "AAPL") return fruit.test(title) && !company.test(title);
  if (beat.asset === "crypto" || !ordinaryNames.has(beat.label.toLowerCase())) return false;
  const symbol = beat.ticker.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const named = new RegExp(`\\$${symbol}\\b|\\(${symbol}\\)|\\b(?:NYSE|NASDAQ):\\s*${symbol}\\b`, "i");
  if (named.test(title)) return false;
  const context = new RegExp(`\\b${beat.label}(?:['’]s)?\\s+(?:Inc|Corp(?:oration)?|Holdings|Group|Holding|Bancorp|Financial|Technologies|stock|shares|earnings|CEO|CFO|dividend|investors?|reports|announces|raises|cuts|acquires|launches|files|beats|misses|revises|forecasts|agrees|joins|discloses|expands|buys|sells|partners|unveils|confirms|faces|settles|appoints|warns|suspends|delays|halts|wins|loses|receives|to (?:buy|sell|acquire|merge|launch))\\b`, "i");
  return !context.test(title);
}

function headlineText(report: Pick<Report, "title" | "source">) {
  let text = report.title.normalize("NFKC").toLowerCase().trim();
  const publisher = report.source.normalize("NFKC").toLowerCase().trim();
  if (publisher && text.endsWith(publisher)) {
    const prefix = text.slice(0, -publisher.length);
    if (/\s[-–—|]\s*$/.test(prefix)) text = prefix.replace(/\s[-–—|]\s*$/, "");
  }
  return text.replace(/^(?:breaking(?: news)?|just in|flash|update\s*\d+)\s*[:|–—-]\s*/, "").replace(/\s+/g, " ");
}

// Require the entire price headline to describe a quote. A filing or incident
// on either side of the price can change the story.
const quote = /^(?:(?:stock|shares|price) )?(?:(?:trades?|trading|holds?|breaks?|slips?|falls?|rises?|climbs?|drops?) (?:at|above|below|past|near|under|over|to)|hits?|reclaims?|crosses?|nears?|tops?) [$€£][\d,.]+[kmb]?(?: today)?[.!]?$/;
const widget = /^(?:live price[,:]? (?:charts?(?:,? (?:and |& )?market cap)?|market cap)|to (?:usd|eur|gbp) converter(?: and live rates?)?)$/;
const promotion = /^(?:paid (?:post|content|advertisement)|partner content|advertorial)\s*[:|–—-]/;
const advice = /^(?:if you (?:had )?invested [$€£][\d,.]+ in .{1,100}how much\b|should (?:you|i|investors) (?:buy|sell|invest in) .+\?$)/;
function lowValue(beat: Beat, report: Report) {
  const text = headlineText(report).replace(/^\$/, "");
  if (promotion.test(text) || advice.test(text)) return true;
  return [beat.ticker, beat.label].some(name => {
    if (!text.startsWith(name.toLowerCase() + " ")) return false;
    const body = text.slice(name.length + 1).replace(/^\([a-z0-9.-]{1,15}\) /, "");
    return widget.test(body) || quote.test(body);
  });
}

// Compare ordered words, not just overlap. Normalize financial typography
// only in the comparison key. Keep signs, dates, status and uncertainty.
export function headlineKey(report: Pick<Report, "title" | "source">): string {
  const text = headlineText(report)
    .replace(/[$€£]\s*\d{1,3}(?:,\d{3})+(?!\d|,\d)/g, amount => amount.replaceAll(",", ""))
    .replace(/([$€£]\s*\d+(?:\.\d+)?)\s*(?:million|mln|m)\b/g, "$1m")
    .replace(/([$€£]\s*\d+(?:\.\d+)?)\s*(?:billion|bn|b)\b/g, "$1b")
    .replace(/(\d)\s*per\s*cent\b/g, "$1%");
  const tokens = text
    .replace(/[’‘]/g, "'").replace(/−/g, "-").replace(/\$(?=[a-z])/g, "")
    .match(/[\p{L}\p{N}]+(?:['.][\p{L}\p{N}]+)*|[+\-](?=\s*(?:\p{Sc}\s*)?\d)|[\p{Sc}%?]/gu) ?? [];
  if (!tokens.length) return text;
  const words = tokens.filter((word, i) => word !== "the" && word !== "an" && (word !== "a" || tokens[i - 1] === "class"));
  return (words.length >= 4 ? words : tokens).join(" ");
}

/** Run once on the bounded union of incoming and retained reports, before
 * spending any questions. Never transfer a score or refresh a publication time. */
export function screenReports(input: Report[], comparisons: Memory["comparisons"], attempted: Set<string>, now: number, freshOnly = false) {
  const keys = new Map(input.map(r => [r.id, headlineKey(r)]));
  const outsideWindow = (r: Report) => freshOnly && now - Date.parse(r.published_at) >= 3600_000;
  const owner = new Map<string, Report>();
  const byId = new Map(input.map(r => [r.id, r]));
  for (const r of input) {
    for (const id of Object.keys(r.scores)) owner.set(id + ":" + keys.get(r.id), r);
  }
  // An existing Jev comparison is stronger evidence than a word match.
  for (const pair of comparisons) {
    if (pair.duplicate < .90) continue;
    const first = byId.get(pair.left), copy = byId.get(pair.right);
    if (!first || !copy) continue;
    for (const id of Object.keys(first.scores)) owner.set(id + ":" + keys.get(copy.id), first);
  }
  let candidates = 0, irrelevant = 0, duplicates = 0;
  // Prefer the earliest actual publication, even if a different outlet reposts it later.
  const ordered = [...input].sort((a, b) => Date.parse(a.published_at) - Date.parse(b.published_at)
    || Date.parse(a.first_seen_at) - Date.parse(b.first_seen_at) || a.id.localeCompare(b.id));
  for (const r of ordered) for (const id of r.candidates) {
    if (r.scores[id]) continue;
    candidates++;
    const beat = catalog.get(id);
    if (!beat || incidental(beat, r.title) || lowValue(beat, r) || !mappingPriority(id, r.title, r.published_at, now)) {
      irrelevant++;
      continue;
    }
    const key = id + ":" + keys.get(r.id), existing = owner.get(key);
    if (existing) {
      duplicates++;
      // A syndicated alias must not get around a previous paid reservation.
      if (existing.scores[id] || outsideWindow(existing) || !attempted.has(jobId("mapping", r.id, id))) continue;
    }
    owner.set(key, r);
  }
  // Apply the window after finding the earliest owner. A fresh syndicated
  // headline cannot reset its age. Prior judgments retain their full lifetime.
  let older = 0;
  const reports = ordered.flatMap(r => {
    const ids = r.candidates.filter(id => {
      if (r.scores[id]) return true;
      if (owner.get(id + ":" + keys.get(r.id)) !== r) return false;
      if (outsideWindow(r)) { older++; return false; }
      return true;
    });
    return ids.length ? [{ ...r, candidates: ids }] : [];
  }).reverse();
  return { reports, candidates, irrelevant, duplicates, older };
}
