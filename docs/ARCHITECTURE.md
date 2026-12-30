# The news and market core

Three workspaces make one app. `packages/contracts` defines validated evidence and a preserved stock catalog. `apps/api` collects reporting, filters it, scores a bounded set of matches and publishes a snapshot. `apps/web` serves the news feed, research desk and API examples. The feed reads the latest published edition once per visit or explicit refresh. Search, filters and chart interactions use that response locally. Bookmarks store report IDs in the browser and only display stories still in the current 12-hour window.

## Collection

Each run makes five bounded requests with no retries. One Google News search checks the past hour for announcements across the entire catalog using exchange identifiers, SEC filings and rotating event terms. A second request reads EDGAR. Two more searches each group four frequently covered companies with twenty other issuers. Every third run reads a market publisher, alternating CNBC and MarketWatch. On the other two runs that fifth request searches 24 more companies. This checks 48 or 72 names per run, averaging 64. A successful response may contain no relevant headlines. A failed request counts against the five checks.

The SEC Atom feed covers the latest 100 Form 8-K entries, including amendments. Match the filer identifier in each entry to its archive path, accession and the bundled issuer directory. Keep separate accessions even when their item summaries match. Filing times are release times, and item labels describe disclosure categories. To rebuild the directory offline after building the contracts, run `node scripts/sec-issuers.mjs /path/to/company_tickers_exchange.json` with the [SEC ticker file](https://www.sec.gov/files/company_tickers_exchange.json).

`coverage.news_round` advances when a batch with at least one successful source is published. Skipped time slots and page views never advance it. The publisher and SEC feeds can surface companies outside the selected names. At ten-minute intervals, 27 successful rounds cover all 1,522 distinct company labels for the 1,528 symbols in four hours and thirty minutes. The company searches look back five hours. After two hours only specific developments involving the less frequently searched companies qualify. These retain their original publication times. Search result limits, delayed indexing and failed sources can still leave gaps.

The public response includes up to 100 stories. Concrete company developments and SEC filings lead for 90 minutes from publication. The remaining stories follow, newest first within each group. Questions, market recaps and law firm alerts do not get priority. The general feed preserves the first 21 ranked stories, then makes room for issuers that have yet to appear before filling any gaps. Ticker-specific reads keep the first 100 ranked matches. The terminal lets readers switch to publication order. Priority expires in the browser without polling.

Matching uses company names, distinctive aliases and explicit ticker contexts. Fruit references and ambiguous ordinary words are filtered. During collection, normalized repeats retain their earliest discovery time and saved judgments. A local comparison of issuer identities, numeric details, action and wording groups close rewrites from different publishers. Each story keeps at most four additional publisher links and timestamps. Comparisons are limited to 12 representatives per matching group within six hours. Separate SEC accessions and scored rewrites remain distinct. The rules favor keeping uncertain cases separate. A later reprint does not restart the priority window.

The news worker uses only public news. The full operator path can add one bounded Alpaca stock snapshot request for up to eighty mentioned companies. Each quote preserves its provider, feed, instrument, original observation time and collection time. An old daily close never acquires the current collection time as its observation time.

## TypeSafe AI

The preserved transport validates all requested answers, ranges, returned keys and duplicate JSON members. It runs only with a committed reservation. An operator batch contains at most four report/company pairs and six questions per pair. Novel, concrete reports from the last two hours enter the scoring queue first.

The scheduled signal worker waits three minutes after each scheduled news refresh. It can submit at most two quiet report/company pairs per run. It unlocks one batch per US session hour up to six HTTP calls and 72 questions per UTC day. Configured limits can lower these caps. The separate full operator command defaults to 144 questions and 12 calls when caps are absent. Failed and unresolved attempts remain counted. Reserved report/company jobs cannot be retried automatically under a different batch hash. Cached results avoid another provider request.

The six judgments are company identity, relevance, novelty, materiality, favorable development and adverse development. Accepted evidence requires identity of at least 0.90, relevance of 0.65 and materiality of 0.40. The company matcher excludes personal names in board appointments. For non-filing headlines, a review below 0.50 identity hides the rejected association on public reads while the stored judgment stays intact. A reviewed story loses developing priority if none of its issuers has qualifying novel evidence or an outstanding review. Unscored reporting remains visible with an explicit label. No model is called from a public read endpoint.

## Signal selection

Accepted reports are grouped by company. Active early watches lead, then materiality, novelty and recency set the order. The strongest report supplies the headline and the original source remains attached.

- An early watch requires a qualifying development under an hour old and novelty of at least 0.65. The worker requests up to 70 completed one-minute bars for at most 12 tickers in one Alpaca request per eligible edition. Active watches and developing stories have priority. Spare slots can show observations beside other recent company headlines without sending them to AI. It uses the last completed close at or before publication, checks observed highs and lows through a full minute after discovery, and requires peak movement below 0.35%. The baseline lag, inter-bar gaps and latest observation age at collection must each be at most three minutes. The worker stores a compact comparison bound to the report, company, publication time, feed and observation. The separate operator path can compare point samples up to thirty minutes before publication on legacy snapshots.
- A measured-move signal has comparable pre/post observations and an absolute change of at least 0.5%.
- A news watch has accepted material evidence with no qualifying early measurement or confirmed move.

No missing price or missing baseline counts as evidence that the market has not moved. These rules identify research conditions. They do not predict a future return or establish that a headline caused a move.

## Persistence and coordination

Production uses an existing private Vercel Blob store. The preserved conditional lease and immutable snapshot publisher now use the isolated `newsbeat/core/v1/` namespace. Former product snapshots cannot enter this core.

The control document holds one news reservation per ten-minute UTC slot and one optional follow-up bound to that published edition and bounded paid-attempt receipts. A separate public pointer selects an immutable snapshot, keeping accounting out of public feed reads. The follow-up uses an intermediate sequence number between adjacent slots and preserves news timestamps and rotation. Workers recheck lease ownership before publication. Lost write acknowledgments are resolved by reading committed state.

Evidence expires after twelve hours on every read. Quotes also retain original timestamps and become last observations after twelve minutes. Snapshots contain at most 500 reports, twelve recent samples per company and 2 MB of JSON. Old immutable snapshots are deleted after successful replacement. Blob TTL provides one-day physical cleanup for orphaned snapshots. A twelve-hour serving window does not mean every storage object is physically removed at twelve hours.

Local development uses atomic JSON files in `.newsbeat-data/`. It requires no database. Local object locks are intended for development. After a process crash, a leftover `.lock` directory may need to be removed once the collector has stopped.

## Operating switches

`NEWSBEAT_COLLECTION_ENABLED` and `NEWSBEAT_SCORING_ENABLED` default to false. Vercel schedules an authenticated news refresh every ten minutes. The news worker checks the collection flag before opening storage and bypasses both paid providers. When every source fails, it leaves the previous edition and its original timestamp in place. Old product flags do not enable this collector. Preview deployments cannot run collection.

Public routes are `/api/feed`, `/api/search` and `/api/health`. The authenticated `/api/cron/refresh` route serves Vercel Cron and authorized operators. The separate authenticated `/api/cron/signals` route also requires `NEWSBEAT_EARLY_SIGNALS_ENABLED=true`. Weekday checks run from 09:30 through 15:59 New York time and skip editions without candidates. There is no holiday calendar. Missing trades never establish a quiet market. All reads preserve expiry and coverage. The app reads once per visit or explicit refresh and expires evidence locally without polling.
