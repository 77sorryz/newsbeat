import { STOCKS, type Stock } from "@rarebird/contracts";
import { assertFeedXml, parseFeed } from "./rss.js";
import directory from "./sec-issuers.json" with { type: "json" };

export const EDGAR_SOURCE = "SEC EDGAR";
export const EDGAR_URL =
  "https://www.sec.gov/cgi-bin/browse-edgar?action=getcurrent&type=8-K&owner=exclude&count=100&output=atom";

const issuers: Record<string, string[]> = directory;
const stocks = new Map(STOCKS.map((stock) => [stock.ticker, stock]));

// The accession prefix can identify a filing agent. Only the issuer directory
// in the archive path identifies the registrant, which may have several classes.
function archive(url: string) {
  const match =
    /^https:\/\/www\.sec\.gov\/Archives\/edgar\/data\/([1-9]\d{0,9})\/(\d{18})\/(\d{10}-\d{2}-\d{6})-index\.htm$/.exec(
      url,
    );
  if (!match || match[2] !== match[3]!.replaceAll("-", "")) return null;
  return { cik: match[1]!, accession: match[3]! };
}

export function filingStocks(url: string): Stock[] {
  const filing = archive(url);
  if (!filing) return [];
  return issuers[filing.cik]?.flatMap((ticker) => stocks.get(ticker) ?? []) ?? [];
}

// Use the SEC item codes as category labels. The feed doesn't tell us which
// officer moved or whether the reported event is good or bad for the issuer.
const categories: Record<string, string> = {
  "1.01": "Material definitive agreement",
  "1.02": "Termination of a material definitive agreement",
  "2.01": "Acquisition or disposition of assets",
  "2.02": "Operating results and financial condition",
  "2.03": "Financial obligations",
  "3.01": "Listing status",
  "3.02": "Unregistered equity sales",
  "3.03": "Changes to security holder rights",
  "4.01": "Change of certifying accountant",
  "5.01": "Change in control",
  "5.02": "Directors, officers or compensation",
  "5.03": "Charter, bylaws or fiscal year",
  "5.05": "Code of ethics",
  "5.07": "Shareholder vote",
  "7.01": "Regulation FD disclosure",
  "8.01": "Other events",
  "9.01": "Financial statements and exhibits",
};

function headline(issuer: string, form: string, summary: string) {
  const items = new Set([...summary.matchAll(/\bItem (\d\.\d{2}):/g)].map((m) => m[1]!));
  if (items.size > 1) items.delete("9.01");
  const parts = [issuer, "Form " + form];
  for (const code of items) {
    const label = categories[code] ? code + " " + categories[code] : "Item " + code;
    if (parts.join(" · ").length + label.length > 150 || parts.length === 4) break;
    parts.push(label);
  }
  return parts.join(" · ");
}

export function parseFilings(xml: string) {
  assertFeedXml(xml);
  const seen = new Set<string>();
  return parseFeed(xml, EDGAR_SOURCE).flatMap((entry) => {
    const form = /^(8-K(?:\/A)?) - (.{1,140}) \((\d{10})\) \(Filer\)$/.exec(entry.title);
    const filing = archive(entry.url);
    if (!form || !filing || !entry.published_at || !issuers[filing.cik]) return [];
    const { cik, accession } = filing;
    if (
      form[3] !== cik.padStart(10, "0") ||
      entry.provider_uri !== "urn:tag:sec.gov,2008:accession-number=" + accession ||
      (entry.excerpt.includes("AccNo:") &&
        /\bAccNo:\s*(\S+)/.exec(entry.excerpt)?.[1] !== accession) ||
      seen.has(entry.url)
    )
      return [];
    seen.add(entry.url);
    return [
      {
        title: headline(form[2]!, form[1]!, entry.excerpt),
        url: entry.url,
        published_at: entry.published_at,
        publisher: EDGAR_SOURCE,
      },
    ];
  });
}
