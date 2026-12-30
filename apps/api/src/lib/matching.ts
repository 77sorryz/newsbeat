import { createHash } from "node:crypto";
import { STOCKS, type Report, type Stock } from "@rarebird/contracts";
import { EDGAR_SOURCE, filingStocks } from "./providers/edgar.js";
import { groupStories, withSources } from "./stories.js";
import { RETENTION_MS, iso } from "./memory.js";

const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
// Use the same qualified names for RSS queries and identity matching. These
// short catalog labels can refer to an acronym, a person or a common noun.
const qualified = new Map<string, string[]>([
  ["APi", ["APi Group"]],
  ["Employers", ["Employers Holdings"]],
  ["Northern", ["Northern Trust"]],
  ["Cooper", ["CooperCompanies", "Cooper Companies"]],
  ["Crown", ["Crown Holdings"]],
  ["Dana", ["Dana Incorporated", "Dana Inc"]],
  ["City", ["City Holding Company", "City Holding Co"]],
  ["Hub", ["Hub Group"]],
  ["Booking", ["Booking Holdings", "Booking.com"]],
  ["Fox", ["Fox Corp", "Fox Corporation"]],
  ["Ball", ["Ball Corporation", "Ball Corp"]],
  ["Bill", ["BILL Holdings"]],
  ["Block", ["Block Inc"]],
  ["Box", ["Box Inc"]],
  [
    "Carnival",
    [
      "Carnival Corp",
      "Carnival Corporation",
      "Carnival Cruise Line",
      "Carnival Cruise Lines",
      "Carnival plc",
    ],
  ],
  ["Gap", ["Gap Inc"]],
  ["Match", ["Match Group"]],
  ["Post", ["Post Holdings"]],
  ["Snap", ["Snap Inc", "Snapchat"]],
  ["Target", ["Target Corp", "Target Corporation"]],
]);
const searchTerms = new Map([
  ["Alphabet", "Google"],
  ["Ford", "Ford Motor"],
  ["AMD", "Advanced Micro Devices"],
  ["Dow", "Dow Inc"],
  ["Visa", "Visa Inc"],
  ["Reliance", "Reliance Steel"],
  ["Nasdaq", "Nasdaq Inc"],
]);
export const companySearchTerm = (label: string) =>
  qualified.get(label)?.[0] ?? searchTerms.get(label) ?? label;

// A word like "guidance" elsewhere in a headline cannot identify the company.
// Only accept a short form when issuer language directly follows the name.
const shortForms = new Set([
  "Apple",
  "Ball",
  "Bill",
  "Block",
  "Box",
  "Booking",
  "Carnival",
  "Fox",
  "Gap",
  "Match",
  "People",
  "Snap",
  "Target",
]);
const issuerContext = String.raw`(?=(?:['’]s|,)?\s+(?:Inc(?:orporated)?|Corp(?:oration)?|shares|stock|earnings|CEO|CFO|dividend|buyback|revenue|guidance|acquires|reports|announces|(?:raises|cuts|withdraws) (?:its )?(?:guidance|outlook|dividend))\b)`;
const appleProducts = /\b(?:iPhones?|iPads?|macOS|App Store|Tim Cook)\b/i;
const aliases = STOCKS.flatMap((stock) => {
  const fullNames = qualified.get(stock.label) ?? stock.keywords;
  const names = new Set(fullNames);
  if (!qualified.has(stock.label) || shortForms.has(stock.label)) names.add(stock.label);
  return [...names]
    .filter((name) => name.length > 2 && !/^[A-Z0-9]{1,6}$/.test(name))
    .map((name) => {
      const suffix =
        name === stock.label && name !== "Apple" && shortForms.has(name) ? issuerContext : "";
      const literal = escape(name).replace(/ (Inc|Corp|Incorporated|Corporation)$/, ",? $1");
      return {
        stock,
        name,
        lower: name.toLowerCase(),
        pattern: new RegExp("\\b" + literal + "\\b" + suffix, "i"),
      };
    });
}).sort((a, b) => b.name.length - a.name.length);
const appleIssuer = new RegExp("\\bApple\\b" + issuerContext, "i");
const symbols = new Map(STOCKS.map((s) => [s.ticker.toUpperCase(), s]));
// HP is a brand used in coverage of HP Inc. (HPQ), but the NYSE ticker
// belongs to Helmerich & Payne. A bare "HP announces" identifies neither.
const explicitOnly = new Set(["HP", "COO", "HR", "IT"]);
const ambiguousSymbols = new Set(["LPG", "ON", "ALL", "ICE"]);
const reviewIds = new Set(
  STOCKS.filter(
    (s) =>
      qualified.has(s.label) ||
      shortForms.has(s.label) ||
      explicitOnly.has(s.ticker) ||
      ambiguousSymbols.has(s.ticker) ||
      ["V", "RS", "NDAQ", "DOW", "KO", "ETN", "NE", "INTC", "GOOGL", "GOOG", "CRI"].includes(
        s.ticker,
      ),
  ).map((s) => s.beat_id),
);
// An all-caps name alone is ambiguous. In a direct comparison, accept the
// exact catalog name only when the opposite company is independently matched.
const comparison = /\s+(?:vs\.?|versus|or)\s+/i;
function comparisonPeer(title: string, known: Stock[]) {
  const [left, right] = title.split(comparison, 2);
  if (!left || !right) return;
  const before = left.match(/\b([A-Z][A-Z0-9]{2,5})$/)?.[1];
  const after = right.match(/^([A-Z][A-Z0-9]{2,5})(?=\s*[:?,!—–]|$)/)?.[1];
  for (const [symbol, opposite] of [
    [before, right],
    [after, left],
  ] as const) {
    if (!symbol) continue;
    const peer = symbols.get(symbol);
    if (!peer || peer.label !== symbol) continue;
    if (
      known.some(
        (s) =>
          s.beat_id !== peer.beat_id &&
          [s.label, ...s.keywords].some(
            (name) =>
              name.length > 2 && new RegExp("\\b" + escape(name) + "\\b", "i").test(opposite),
          ),
      )
    )
      return peer;
  }
}
// People in leadership headlines can share the names of listed companies.
// Keep issuers elsewhere in the headline and all explicit ticker references.
const boardAppointee =
  /\b(?:appoints?|elects?|names?|nominates?|hires?)\s+(?!(?:\w+ )?(?:technologies|inc|corp|corporation|group)\b)[\p{L}’'.-]+(?:\s+[\p{L}’'.-]+){1,3}(?=\s+(?:to (?:the |its )?(?:board|audit committee)|as (?:new |its )?(?:CEO|CFO|president|director|chair\w*|chief|head|VP))\b)/iu;
export function matchStocks(title: string): Stock[] {
  const matches = new Map<string, Stock>();
  for (const match of title.matchAll(
    /(?:\$|\b(?:NYSE|NASDAQ|Nasdaq):\s*|\((?![A-Za-z]+:))([A-Z][A-Z0-9.\-]{0,9})\b/g,
  )) {
    const stock = symbols.get(match[1]!);
    if (stock) matches.set(stock.beat_id, stock);
  }
  // Remove only the incidental phrase from the alias search. Keep explicit
  // tickers, other companies and the original reporting intact.
  let remaining = title
    .replace(boardAppointee, " ")
    .replace(/\b(?:Eaton Vance|Noble Yeats)\b/gi, " ")
    .replace(/\bCoca[- ]Cola (?:HBC|Europacific Partners|FEMSA|Bottling)\b/gi, " ")
    .replace(/\bAmazon (?:lakes?|river|rainforest|basin)\b/gi, " ")
    .replace(/\b(?:price targets?|target cuts?(?=\s*(?:$|[.,:;!?]|by\b|from\b|to\b)))\b/gi, " ")
    .replace(/\bSeth Rollins\b/gi, " ")
    .replace(
      /\bCarter['’]s(?=\s+(?:son|daughter|wife|husband|brother|sister|mother|father|widow)\b)/gi,
      " ",
    )
    .replace(/(?<!H&R )\bblock[- ](?:transactions?|trades?|buybacks?|repurchases?)\b/gi, " ")
    .replace(
      /\b(?:Dow\s*(?:[,&/]|and)\s*(?:S&P\s*500|Nasdaq)|(?:S&P\s*500|Nasdaq)\s*(?:[,&/]|and)\s*Dow)(?!\s+(?:Inc|Chemical)\b)\b/gi,
      " ",
    )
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
  const normalized = remaining.toLowerCase().replace(/, /g, " ");
  // An explicit share class takes precedence over a generic issuer name.
  const identified = new Set([...matches.values()].map((s) => s.label));
  for (const { stock, lower, pattern } of aliases) {
    if (!normalized.includes(lower) || !pattern.test(remaining)) continue;
    // "Intel" also means intelligence in political and sports reporting.
    // Keep an explicit company reference even alongside intelligence news.
    if (
      stock.ticker === "INTC" &&
      /\b(?:(?:shared?|shares|sharing|gather(?:ed|ing)?|leak(?:ed|ing)?|secret|classified|military|foreign|defen[cs]e|U\.?S\.?|CIA|FBI) intel\b|intel (?:on|briefings?|agencies|agency|officers?|officials?|chief|fails? to|gathering)|on loan from|transfer window)\b/i.test(
        title,
      ) &&
      !/\b(?:INTC|Intel(?:['’]s|,)? (?:Corp(?:oration)?|chips?|processors?|shares|stock|earnings|CEO|CFO|revenue|guidance|dividend))\b/i.test(
        title,
      )
    )
      continue;
    // Immigration updates and overseas namesakes routinely share these names.
    // Require issuer context for a bare name. Explicit symbols were matched above.
    if (
      stock.ticker === "V" &&
      !/\bVisa(?:['’]s|,)?\s+(?:Inc(?:orporated)?|Direct|cards?|payments?|interchange|CEO|CFO|shares|stock|earnings|revenue|profit|guidance|dividend|buyback|reports|posts|acquires|partners|launches|raises|cuts|announces)\b/i.test(
        title,
      ) &&
      !/\b(?:Mastercard|cardholders?|credit cards?|debit cards?|payment network|interchange fees?)\b/i.test(
        title,
      )
    )
      continue;
    if (stock.ticker === "RS" && !/\bReliance,?\s+(?:Inc(?:orporated)?|Steel)\b/i.test(title))
      continue;
    // Nasdaq normally denotes an exchange or index. Require issuer-specific evidence.
    if (
      stock.ticker === "NDAQ" &&
      !/\bNDAQ\b/.test(title) &&
      !/\bNasdaq(?:['’]s|,)?\s+(?:Inc(?:orporated)?|CEO|CFO|shares|stock(?! market|s? to buy|s? for)|earnings|revenue|profit|reports|posts|declares|announces|acquires|(?:agrees )?to acquire|dividend|buyback|launches|raises (?:quarterly )?dividend)\b/i.test(
        title,
      )
    )
      continue;
    // The index and its investing strategies are not evidence about Dow Inc.
    if (
      stock.ticker === "DOW" &&
      /\b(?:Dogs of the Dow|Dow Jones|Dow Industrials|Dow 30|the Dow)\b/i.test(title) &&
      !/\bDow (?:Inc|Chemical)\b/i.test(title)
    )
      continue;
    if (
      stock.ticker === "AAPL" &&
      !appleProducts.test(title) &&
      (!appleIssuer.test(title) ||
        /\b(?:apple[- ](?:snails?|soda|juice|pie|orchards?|cider|trees?)|golden apple)\b/i.test(
          title,
        ))
    )
      continue;
    remaining = remaining.replace(pattern, " ");
    if (identified.has(stock.label)) continue;
    identified.add(stock.label);
    matches.set(stock.beat_id, stock);
    if (matches.size >= 4) break;
  }
  // Ticker-led releases are common in first reports, while arbitrary uppercase words are not identities.
  for (const match of title.matchAll(
    /\b([A-Z][A-Z0-9.\-]{1,5})\s+(?:announces|reports|raises guidance|cuts guidance|wins|agrees|acquires|files|recalls|halts|appoints|launches|SEC filing)\b/gi,
  )) {
    // An acronym inside another issuer's name or a job title isn't a ticker.
    if (explicitOnly.has(match[1]!)) continue;
    if (ambiguousSymbols.has(match[1]!) && match.index !== 0) continue;
    // Event verbs may be title-cased, but a ticker must be uppercase.
    const stock = symbols.get(match[1]!);
    if (stock) matches.set(stock.beat_id, stock);
  }
  const result = [...matches.values()];
  if (result.length && result.length < 4 && comparison.test(title)) {
    const peer = comparisonPeer(title, result);
    if (peer && !matches.has(peer.beat_id)) result.push(peer);
  }
  return result.slice(0, 4);
}
export function headlineKey(title: string, publisher = "") {
  let value = title.normalize("NFKC").toLowerCase().trim();
  if (publisher && value.endsWith(publisher.toLowerCase()))
    value = value.slice(0, -publisher.length).replace(/\s*[-–—|]\s*$/, "");
  return value
    .replace(/\s+by (?:reuters|associated press|afp|bloomberg)$/, "")
    .replace(/^(?:breaking(?: news)?|just in|flash|update\s*\d+)\s*[:|–—-]\s*/, "")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}
// Two filings can have identical item summaries but different accession numbers.
export const reportKey = (r: Pick<Report, "title" | "source" | "url">) =>
  r.source === EDGAR_SOURCE ? "edgar:" + r.url : headlineKey(r.title, r.source);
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
  const candidates = (
    source === EDGAR_SOURCE ? filingStocks(link.toString()) : matchStocks(title)
  ).map((s) => s.beat_id);
  if (
    !candidates.length ||
    /^(?:paid (?:post|content)|advertorial|sponsored)\s*[:|–—-]/i.test(title)
  )
    return null;
  return {
    id:
      "r_" +
      createHash("sha256")
        .update(
          JSON.stringify([
            reportKey({ title, source, url: link.toString() }),
            candidates.slice().sort(),
          ]),
        )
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
// Cheap triage only. A matching verb isn't a judgment about market impact.
const events = [
  /\b(?:primary (?:trial )?endpoints?|priority review|share repurchase|senior notes|bond offering|loan agreement|financing|permits?|security flaw|vulnerability|data leak|inquiry|judge)\b/i,
  /\b(?:earnings|guidance|quarterly results|buyback|dividends?|offering|bankruptcy|refinanc\w*|merger|acquir\w*|acquisition|takeover)\b/i,
  /\b(?:FDA|approv\w*|recalls?|clinical trial|lawsuit|sues?|investigat\w*|probe|settlement|files?|filing|ruling)\b/i,
  /\b(?:launch\w*|announc\w*|wins?|appoint\w*|resign\w*|layoffs?|cuts? jobs|agreement|partnership|contracts?|outage|cyberattacks?|breach|halts?|suspends?)\b/i,
];
const hasEvent = (title: string) => events.some((pattern) => pattern.test(title));
export const developing = (r: Report) => r.source === EDGAR_SOURCE || hasEvent(r.title);

const noise = [
  /\b(?:Black Friday|Cyber Monday|record[- ]low|all[- ]time low) (?:price|deal)s?\b.*\b(?:Amazon|Walmart|Best Buy) deals?\b/i,
  /\b(?:stock[- ]price (?:prediction|forecast)s?|outage (?:roundup|ranking)s?)\b/i,
  /\b(?:for|now) (?:just|only) [$£€]\d{1,4}(?:\.\d{2})?\b(?![.,]\d|\s*(?:million|billion|trillion|per share|a share)\b)/i,
  /\b(?:class action (?:alert|reminder)|investor alert|lead plaintiff|shareholder alert|reminds investors|deadline to (?:join|lead))\b/i,
  /\b(?:promo code|best deals|deals (?:our|to shop)|best of the .{1,20} sales|(?:now available|launches?|debuts?|expands)(?: from [^,]{1,35})? (?:on|to) Amazon(?: Japan)?(?: and|$))\b/i,
  /\b(?:options spot-on|contracts were traded|stock price today|technical analysis|should (?:you|i) buy|is it too late to buy|(?:bull|bear) says)\b/i,
];
const business = [
  /\b(?:sales|production|deliveries|profit\w*|revenue|delivered|prices? notes|rights to (?:its )?stock|tariffs?|strike|expansion|factory|investment|invests?|funding|orders?|exports?|delays?|supply)\b/i,
  /\b(?:court|CEO|CFO|regulator\w*|antitrust|restrictions?|bans?|banned|security flaw|hack\w*|patent|licens\w*|competition)\b/i,
  /\b(?:to build|to open|confirms?|bid|unveils?|plans?|expands?|negotiat\w*|in talks|shuts? down|resumes?|warns?|raises?|slashes?|cuts|seeks?|rejects?|backs?|misses?|beats? estimates|rul(?:es|ed)|partners?|signs?|rolls? out)\b/i,
];

// Apply to broad Google searches only. Direct filings have their own issuer check.
export function isCompanyNews(title: string) {
  return (
    title.length <= 500 &&
    !noise.some((pattern) => pattern.test(title)) &&
    (hasEvent(title) || business.some((pattern) => pattern.test(title)))
  );
}
// Remove outdated, unscored name collisions from the rolling edition on
// publication. Never rewrite a saved judgment or infer a filer from its name.
export function screenPriorReports(reports: Report[]) {
  return reports.flatMap((report) => {
    if (report.source === EDGAR_SOURCE || Object.keys(report.scores).length) return [report];
    if (noise.some((pattern) => pattern.test(report.title))) return [];
    const paired = comparison.test(report.title);
    if (
      !paired &&
      !boardAppointee.test(report.title) &&
      !report.candidates.some((id) => reviewIds.has(id))
    )
      return [report];
    const valid = new Set(matchStocks(report.title).map((s) => s.beat_id));
    const candidates = paired ? [...valid] : report.candidates.filter((id) => valid.has(id));
    return candidates.length ? [{ ...report, candidates }] : [];
  });
}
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
    (a, b) =>
      Date.parse(a.first_seen_at) - Date.parse(b.first_seen_at) ||
      Date.parse(a.published_at) - Date.parse(b.published_at),
  )) {
    const key = JSON.stringify([reportKey(report), [...report.candidates].sort()]),
      old = rows.get(key);
    if (!old) rows.set(key, report);
    else
      rows.set(key, {
        ...withSources(old, report),
        scores: { ...report.scores, ...old.scores },
        published_at: iso(Math.min(Date.parse(old.published_at), Date.parse(report.published_at))),
      });
  }
  return groupStories([...rows.values()])
    .sort((a, b) => Date.parse(b.published_at) - Date.parse(a.published_at))
    .slice(0, 500);
}
