// Offline only. After npm run build:packages, run node scripts/sec-issuers.mjs <path>
// with a saved copy of https://www.sec.gov/files/company_tickers_exchange.json.
// Keep only exact ticker matches. The resulting CIK directory is shipped with the API.
import { readFile, writeFile } from "node:fs/promises";
import { format } from "prettier";
import { STOCKS } from "@rarebird/contracts";

if (!process.argv[2]) throw new Error("Provide the local path to company_tickers_exchange.json");
const { fields, data } = JSON.parse(await readFile(process.argv[2], "utf8"));
if (fields?.join() !== "cik,name,ticker,exchange" || !Array.isArray(data))
  throw new Error("Unexpected SEC directory format");

const tickers = new Map(STOCKS.map((s) => [s.ticker.replaceAll(".", "-"), s.ticker]));
const owners = new Map();
for (const [cik, , symbol, exchange] of data) {
  const ticker = tickers.get(symbol);
  if (!ticker || !exchange) continue;
  if (!Number.isSafeInteger(cik) || cik < 1 || cik > 9999999999)
    throw new Error("Invalid CIK for " + ticker);
  if (owners.has(ticker) && owners.get(ticker) !== cik)
    throw new Error("Ambiguous CIK for " + ticker);
  owners.set(ticker, cik);
}

if (!owners.size) throw new Error("Empty SEC directory");
const directory = {};
for (const [ticker, cik] of owners) (directory[cik] ??= []).push(ticker);
const target = new URL("../apps/api/src/lib/providers/sec-issuers.json", import.meta.url);
await writeFile(target, await format(JSON.stringify(directory), { parser: "json" }));
console.log(owners.size, "catalog symbols across", Object.keys(directory).length, "SEC issuers");
