import type { OpeningCandidate } from "./prediction-openings";

export type ScanRow = Pick<OpeningCandidate, "id" | "title" | "subject" | "categoryLabel"> & {
  kind: string; venueUrl?: string | null; href?: string;
};

type Link = { venue: "kalshi" | "polymarket"; event: string; contract: string };

// A venue URL can identify a whole event or one strike/outcome within it.
// Never search the words in an unknown link or follow a pasted URL.
function venueLink(value: string): Link | null {
  try {
    const url = new URL(/^https?:\/\//i.test(value) ? value : "https://" + value);
    if (url.username || url.password || url.port) return null;
    const host = url.hostname.replace(/^www\./, "");
    const path = decodeURIComponent(url.pathname).toLowerCase().replace(/\/$/, "");
    if (host === "polymarket.com") {
      const event = /^\/event\/([a-z0-9._-]+)(?:\/([a-z0-9._-]+))?$/.exec(path);
      if (event) return { venue: "polymarket", event: event[1], contract: event[2] ?? "" };
      const market = /^\/market\/([a-z0-9._-]+)$/.exec(path);
      if (market) return { venue: "polymarket", event: "", contract: market[1] };
    }
    if (host === "kalshi.com") {
      const market = /^\/markets\/[a-z0-9-]+\/[a-z0-9-]+\/([a-z0-9.-]+)$/.exec(path);
      if (!market) return null;
      const tickers = url.searchParams.getAll("op_market_ticker");
      const contract = tickers[0]?.toLowerCase() ?? "";
      if (tickers.length && (tickers.length !== 1 || !contract.startsWith(market[1] + "-"))) return null;
      return { venue: "kalshi", event: market[1], contract };
    }
  } catch { /* malformed link */ }
  return null;
}

function matchesLink(query: Link, row: Link) {
  if (query.venue !== row.venue) return false;
  if (!query.contract) return query.event === row.event || (!row.event && query.event === row.contract);
  return query.contract === row.contract && (!query.event || !row.event || query.event === row.event);
}

const pastedUrl = (query: string) => query.match(/(?:^|\s)(?:https?:\/\/|(?:www\.)?(?:kalshi|polymarket)\.com\/)\S+/i)?.[0].trim();
function contractLink(row: ScanRow) {
  const source = row.venueUrl ?? row.href;
  return source && !source.startsWith("/") ? venueLink(source) : null;
}

const filler = new Set(("a an and are as at be by did do does for from how if in is it of on or the their this to " +
  "what when where which who will with would during end price trade trading market polymarket kalshi buy sell yes no " +
  "shares volume vol odds chance meeting interest").split(" "));
const aliases = new Map([
  ["btc", "bitcoin"], ["eth", "ethereum"], ["ether", "ethereum"], ["sol", "solana"],
  ["over", "above"], ["under", "below"], ["higher", "above"], ["lower", "below"],
  ["increase", "hike"], ["increases", "hike"], ["hikes", "hike"], ["decrease", "cut"],
  ["decreases", "cut"], ["cuts", "cut"], ["holds", "hold"], ["rates", "rate"],
  ["wins", "win"], ["winner", "win"],
]);
const months = "jan feb mar apr may jun jul aug sep oct nov dec".split(" ");
const month = /^(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)\d{0,2}$/;
const year = /^20\d{2}$/;
const outcome = /^(?:above|below|between|cut|hike|hold|up|down|win|lose|not|before|after)$/;
const number = /^\d/;

function terms(raw: string, keepCommon = false) {
  const text = raw.normalize("NFKD").replace(/\p{M}/gu, "").toLowerCase()
    .replace(/['’]s\b/g, "").replace(/\b([a-z])\.\s*([a-z])\./g, "$1$2")
    .replace(/\bfederal reserve\b/g, "fed").replace(/\bno change\b/g, "hold")
    .replace(/\b(?:bitcoin cash|wrapped bitcoin|ethereum classic)\b/g, s => s.replace(" ", ""))
    .replace(/\bbasis points?\b/g, "bps").replace(/(\d)\s+(bps|am|pm)\b/g, "$1$2")
    .replace(/(\d)(?:st|nd|rd|th)\b/g, "$1")
    .replace(/\b(january|february|march|april|june|july|august|sept(?:ember)?|october|november|december)\b/g, s => s.slice(0, 3))
    // Keep calendar days separate from bid/ask numbers elsewhere on a screenshot.
    .replace(/\b(20\d{2})-(\d{2})-(\d{2})\b/g, "$2/$3/$1")
    .replace(/\b(0?[1-9]|1[012])\/(0?[1-9]|[12]\d|3[01])\/(20\d{2})\b/g,
      (_, m, d, y) => months[Number(m) - 1] + Number(d) + " " + y)
    .replace(/\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)\.?\s+0?(\d{1,2})\b/g, "$1$2")
    .replace(/(\d)(?:,\s*|\s+)(?=\d{3}(?:\b|[,.]))/g, "$1")
    .replace(/\b(\d+(?:\.\d+)?)\s*(k|million|billion|thousand)\b/g,
      (_, n, unit) => String(Math.round(Number(n) * (unit === "billion" ? 1e9 : unit === "million" ? 1e6 : 1e3))))
    .replace(/\b(\d+):00\s*(am|pm)\b/g, "$1$2");
  return (text.match(/[a-z]+\d*|\d+(?:[.:]\d+)?(?:%|bps|am|pm)?/g) ?? [])
    .map(word => aliases.get(word) ?? word).filter(word => keepCommon || !filler.has(word));
}

// Prices, deadlines and named choices distinguish contracts with the same
// question stem. Scores here only sort suggestions for explicit confirmation.
function questionRank(row: ScanRow, words: Set<string>, phrase: string, hasMonth: boolean, hasYear: boolean) {
  const title = terms(row.title.slice(0, 800));
  const choice = terms(row.subject.slice(0, 300)).filter(word => !title.includes(word));
  const tokens = [...new Set([...title, ...choice])];
  const shared = tokens.filter(word => words.has(word));
  if (shared.length < 2 || !shared.some(word => !number.test(word) && !month.test(word) && !outcome.test(word))) return 0;
  if (choice.some(word => !words.has(word)) || words.has("not") !== tokens.includes("not")) return 0;
  for (const word of tokens) {
    if (words.has(word)) continue;
    if ((year.test(word) && !hasYear) || (month.test(word) && !hasMonth)) continue;
    if ((word === "before" || word === "after") && !words.has("before") && !words.has("after")) continue;
    // Missing a distinctive name is more important than a shared generic phrase.
    if (!["rate", "reach", "hit", "close", "than", "usd"].includes(word)) return 0;
  }
  const exact = title.length > 1 && phrase.includes(" " + title.join(" ") + " ");
  let pairs = 0;
  for (let i = 1; i < title.length; i++) {
    if (phrase.includes(" " + title[i - 1] + " " + title[i] + " ")) pairs++;
  }
  return (exact ? 20 : 0) + shared.length * 3 + pairs * 2 - (tokens.length - shared.length);
}

/** Search only current contracts supplied by the snapshot reader. No request,
 * model call, inference from attached news, or automatic choice of an outcome. */
export function scanMatches<T extends ScanRow>(rows: readonly T[], text: string, limit = 5): T[] {
  const query = text.slice(0, 8000).trim();
  if (!query || !(limit >= 1)) return [];
  const url = pastedUrl(query);
  const link = url ? venueLink(url) : null;
  if (url && !link) return [];
  const tokens = terms(query);
  const words = new Set(tokens), phrase = " " + tokens.join(" ") + " ";
  const hasMonth = tokens.some(w => month.test(w)), hasYear = tokens.some(w => year.test(w));
  const kalshi = /\bkalshi\b/i.test(query), poly = /\bpolymarket\b/i.test(query);
  const venue = link?.venue ?? (kalshi === poly ? null : kalshi ? "kalshi" : "polymarket");
  const ranked: { row: T; rank: number; key: string }[] = [];
  for (const row of rows) {
    if (row.kind !== "polymarket" && row.kind !== "kalshi") continue;
    if (venue && row.kind !== venue) continue;
    const target = contractLink(row);
    const rank = link ? Number(!!target && matchesLink(link, target)) : questionRank(row, words, phrase, hasMonth, hasYear);
    if (!rank) continue;
    const key = target?.contract ? target.venue + ":" + target.contract : row.id;
    ranked.push({ row, rank, key });
  }
  const ids = new Set<string>(), contracts = new Set<string>();
  const matches: T[] = [];
  ranked.sort((a, b) => b.rank - a.rank);
  const minimum = (ranked[0]?.rank ?? 0) / 2;
  for (const { row, rank, key } of ranked) {
    if (rank < minimum) break;
    if (ids.has(row.id) || contracts.has(key)) continue;
    ids.add(row.id);
    contracts.add(key);
    matches.push(row);
    if (matches.length >= Math.min(5, Math.floor(limit))) break;
  }
  return matches;
}

// Local browse categories are display hints, independent of evidence and model judgments.
const topics: [string, RegExp][] = [
  ["Crypto", /\b(?:crypto(?:currency)?|bitcoin|btc|ethereum|eth|ether|solana|sol|xrp|doge(?:coin)?|bnb|blockchain|stablecoins?|usdt|usdc|defi|hyperliquid)\b/i],
  ["Politics", /\b(?:politics|elections?|electoral|presiden(?:t|tial)|senate|senators?|congress|governor|mayor|parliament|prime minister|white house|democrats?|democratic|republicans?|gop|nominee|ballot|trump|biden|harris)\b/i],
  ["Sports", /\b(?:sports|win the game|win the match|nba|wnba|nfl|mlb|nhl|ncaa|fifa|uefa|ufc|f1|playoffs?|championship|league|super bowl|world cup|world series|olympics|soccer|football|basketball|baseball|hockey|tennis|golf|cricket|boxing|lakers|celtics|warriors|yankees|touchdowns?|vs|versus)\b/i],
  ["Business", /\b(?:business|economy|economic|stocks?|shares?|etfs?|ipo|go public|earnings|market cap|nasdaq|s&p|dow jones|rates?|fed|fomc|federal reserve|inflation|unemployment|recession|cpi|gdp|oil|gold|ai|openai|nvidia|tesla|apple|microsoft|amazon|google|spacex)\b/i],
];

export function marketTopic(row: ScanRow): string {
  const text = row.title + " " + row.subject;
  return topics.find(([, pattern]) => pattern.test(text))?.[0] ?? "Other";
}

const symbols = new Map([
  ["nvda", "nvidia"], ["aapl", "apple"], ["tsla", "tesla"], ["msft", "microsoft"],
  ["goog", "google"], ["googl", "google"], ["amzn", "amazon"], ["doge", "dogecoin"],
]);
function browseTerms(text: string) {
  const names = text.replace(/\bla\b/gi, "Los Angeles").replace(/\bny\b/gi, "New York");
  return terms(names, true).map(word => symbols.get(word) ?? word);
}

/** Typed browsing accepts a single word, retains the snapshot order and never
 * truncates an event to the five suggestions used for screenshot confirmation. */
export function browseMarkets<T extends ScanRow>(rows: readonly T[], query: string, topic: string): T[] {
  const text = query.trim().slice(0, 8000);
  const url = pastedUrl(text);
  const link = url ? venueLink(url) : null;
  if (url && !link) return [];
  const search = browseTerms(text);
  if (text && !search.length) return [];
  return rows.filter(row => {
    if (row.kind !== "polymarket" && row.kind !== "kalshi") return false;
    if (topic !== "All" && marketTopic(row) !== topic) return false;
    if (!text) return true;
    if (link) {
      const target = contractLink(row);
      return row.kind === link.venue && !!target && matchesLink(link, target);
    }
    if (row.kind === "kalshi" && row.id.toLowerCase() === "kalshi:" + text.toLowerCase()) return true;
    const words = new Set(browseTerms(row.title + " " + row.subject + " " + row.kind));
    for (const word of words) if (month.test(word)) words.add(word.slice(0, 3));
    return search.every(word => words.has(word));
  });
}
