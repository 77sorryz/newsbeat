import assert from "node:assert/strict";
import { test } from "node:test";
import { EDGAR_SOURCE, filingStocks, parseFilings } from "./edgar.js";

const accession = "0001628280-26-081411";
const url =
  "https://www.sec.gov/Archives/edgar/data/1069183/000162828026081411/" + accession + "-index.htm";
const entry = `<entry>
  <title>8-K - AXON ENTERPRISE, INC. (0001069183) (Filer)</title>
  <link rel="alternate" type="text/html" href="${url}"/>
  <summary type="html">&lt;b&gt;AccNo:&lt;/b&gt; ${accession}
  &lt;br&gt;Item 2.01: Completion of Acquisition or Disposition of Assets
  &lt;br&gt;Item 9.01: Financial Statements and Exhibits</summary>
  <updated>2026-12-29T16:17:46-05:00</updated>
  <id>urn:tag:sec.gov,2008:accession-number=${accession}</id>
</entry>`;
const parse = (content: string) => parseFilings("<feed>" + content + "</feed>");

test("8-K reports preserve SEC timestamps and use only the verified issuer, not its filing agent", () => {
  assert.deepEqual(parse(entry + entry), [
    {
      title: "AXON ENTERPRISE, INC. · Form 8-K · 2.01 Acquisition or disposition of assets",
      published_at: "2026-12-29T21:17:46.000Z",
      publisher: EDGAR_SOURCE,
      url,
    },
  ]);
  assert.deepEqual(
    filingStocks(url).map((s) => s.ticker),
    ["AXON"],
  );
  const amendment = entry.replace("8-K -", "8-K/A -").replace("Item 2.01:", "Item 5.02:");
  assert.match(
    parse(amendment)[0]!.title,
    /Form 8-K\/A · 5.02 Directors, officers or compensation$/,
  );
  assert.equal(
    parse(entry.replace(/&lt;br[\s\S]*?<\/summary>/, "</summary>"))[0]!.title,
    "AXON ENTERPRISE, INC. · Form 8-K",
  );
});

test("issuer directory preserves multiple common share classes and catalog punctuation", () => {
  const tickers = (cik: string) =>
    filingStocks(url.replace("/1069183/", "/" + cik + "/")).map((s) => s.ticker);
  assert.deepEqual(tickers("1652044").sort(), ["GOOG", "GOOGL"]);
  assert.deepEqual(tickers("1067983"), ["BRK.B"]);
});

test("only exact SEC archives with coherent accessions and known CIKs can identify stocks", () => {
  for (const invalid of [
    url.replace("https:", "http:"),
    url.replace("www.sec.gov", "www.sec.gov.example.org"),
    url.replace("www.sec.gov", "example.org@www.sec.gov"),
    url.replace("1069183", "9999999"),
    url.replace("/1069183/", "/../1069183/"),
    url.replace("000162828026081411", "000162828026081412"),
    url.replace("-index.htm", "-doc.htm"),
    url + "?download=1",
    url + "#data",
  ]) {
    assert.deepEqual(filingStocks(invalid), []);
    assert.deepEqual(parse(entry.replace(url, invalid)), []);
  }
});

test("reject related entities, invalid dates and disagreements among Atom identity fields", () => {
  assert.throws(() => parseFilings("<html>challenge</html>"), /invalid_feed/);
  assert.deepEqual(parse(""), []);
  for (const invalid of [
    entry.replace("8-K -", "10-K -"),
    entry.replace("8-K -", "8-K12B -"),
    entry.replace("(Filer)", "(Subject)"),
    entry.replace("(0001069183)", "(0000320193)"),
    entry.replace("/1069183/", "/320193/"),
    entry.replace("accession-number=000", "accession-number=111"),
    entry.replace("AccNo:&lt;/b&gt; 000", "AccNo:&lt;/b&gt; 111"),
    entry.replace("2026-12-29", "invalid"),
    entry.replace(/<id>.*<\/id>/, ""),
  ])
    assert.deepEqual(parse(invalid), []);
});
