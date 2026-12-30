<h1 align="center">newsbeat.</h1>
<p align="center"><strong>Ask what happened. Know what matters.</strong></p>
<p align="center">An open-source engine connecting developing company news to stock market signals.</p>
<p align="center"><a href="examples/README.md">Run an example</a> · <a href="docs/USAGE.md">Use the engine</a> · <a href="docs/ARCHITECTURE.md">Architecture</a> · <a href="https://news-beat.vercel.app/">Market news</a> · <a href="https://news-beat.vercel.app/developers">Feed API</a></p>
<p align="center"><a href="https://github.com/thepeternemec/newsbeat/actions/workflows/ci.yml"><img src="https://github.com/thepeternemec/newsbeat/actions/workflows/ci.yml/badge.svg" alt="Core checks" /></a> · <a href="LICENSE">MIT licensed</a></p>

A company changes its guidance. A product is recalled. A major contract is announced. The useful question is what that development means for the company and how the market is responding.

Newsbeat collects reporting, identifies the companies involved, uses **TypeSafe AI** to assess the evidence, and connects it to stock observations. The result is a structured finding with the original sources, timestamps and market context attached.

The goal is to help researchers notice material developments early and build market hypotheses they can test. You can use the engine in a research tool, read its feed from another application, or explore findings in the included news desk.

## From a report to a finding

```mermaid
flowchart LR
  News[Google News, SEC filings and publisher feeds] --> Match[Company matching and deduplication]
  Match --> Evidence[TypeSafe AI evidence checks]
  Evidence --> Signal[Source-linked stock findings]
  Market[Stock price observations] --> Signal
  Signal --> Use[News desk or your application]
```

Each finding answers three questions.

1. **What changed?** The original report, publisher and publication time.
2. **Why does it matter?** Checks for company identity, relevance, novelty, materiality and the direction of the development.
3. **Has the market responded?** Available observations from before and after the report, with their actual timestamps.

Findings are grouped into **developing news**, **measured market moves** and **news watches**. A developing finding requires a recent, novel report and a small measured reaction across a valid observation window. When measurements are missing, the engine preserves that gap.

The current engine supports a catalog of **1,528 US-listed companies**. Collection is bounded and coverage varies. Evidence ratings describe the reporting. Forecast accuracy and profitable trading performance have not been established.

## Run it in a few commands

Use Node.js 22+ and npm.

```sh
git clone https://github.com/thepeternemec/newsbeat.git
cd newsbeat
npm ci
npm run build:core
npm run demo
```

The offline walkthrough shows a fictional NVIDIA report moving through company matching, evidence checks and a measured price response. **All demo news, scores and prices are clearly marked synthetic.** It uses no credentials, network requests or stored data.

Read the complete validated output with one more command.

```sh
npm run --silent demo -- --json
```

Then open the optional frontend.

```sh
npm run dev
```

Visit `http://localhost:3000`. The website opens with the saved feed available on your machine, or an explicit empty state until you collect data. The offline demo stays separate from the app's feed.

Use **Get the feed** on the home page to copy a cURL, JavaScript (Node.js) or Python request for the current host. **Run request** reads the saved snapshot once. If a hosted deployment limits automated requests, use the local app’s examples.

## Collect real reporting

Create a root `.env.local` from [.env.example](.env.example). Enable `NEWSBEAT_COLLECTION_ENABLED=true` and run one collection.

```sh
npm run collect
```

Google News RSS needs no API key. Existing Alpaca credentials add stock observations. TypeSafe scoring needs its own API key and `NEWSBEAT_SCORING_ENABLED=true`. Collection and scoring are separate switches. Collected reporting remains available when AI scoring is off.

**The live terminal checks news every minute.** The collector rotates one public request per UTC minute. It looks for breaking company developments every two to three minutes and SEC filings every three to four minutes. Other slots search groups of issuers or check CNBC and MarketWatch. The full name rotation takes four and a half hours. The schedule uses at most 60 public requests an hour, regardless of how many people open the terminal. The manual operator command still uses a five-request batch.

With `NEWSBEAT_EARLY_SIGNALS_ENABLED=true`, Newsbeat checks prices every minute during weekday US trading hours for stocks with qualifying developments from the past hour. One Alpaca request covers up to 64 distinct tickers. A story drops out once it has moved 0.35% or more. No candidates means no request. The first comparison uses a pre-publication close. Follow-ups typically need only four recent bars.

TypeSafe AI reviews up to four distinct issuers in a batch when the hourly allowance permits. Each story must be under an hour old and observed prices must have stayed within 0.35% of the pre-report close. Open **Last screen** in Research to see which checks ruled stories out. The scheduled limit is six calls and 72 questions per UTC day, including failures and unresolved attempts. Missing prices never count as a quiet market. The terminal and research desk follow new editions while visible. A compact response confirms an unchanged feed. A news lead can appear immediately. An early watch needs at least one full minute of price data after discovery. Select **Live** to pause or resume. The green **new** count filters to stories first seen in that edition. Pages read saved data and never start collection or model requests. Local snapshots use JSON files. Production can use an existing private Vercel Blob store. The evidence window is twelve hours.

[Configuration and deployment](docs/DEVELOPMENT.md) · [Collection, scoring and timing rules](docs/ARCHITECTURE.md)

## Use it in your own workflow

| Your workflow                            | Start here                                                                                        |
| ---------------------------------------- | ------------------------------------------------------------------------------------------------- |
| Inspect how a report becomes a finding   | [Offline walkthrough](examples/news-to-signal.mjs)                                                |
| Consume a saved company feed             | [Read-only feed client](examples/read-feed.mjs)                                                   |
| Use the engine without the website       | [Reusable core module](apps/api/src/core.ts) and [usage guide](docs/USAGE.md)                     |
| Add a source or improve company matching | [Provider collection](apps/api/src/lib/providers.ts) and [matching](apps/api/src/lib/matching.ts) |
| Change the evidence questions            | [TypeSafe scoring criteria](apps/api/src/lib/scoring.ts)                                          |

The core module is available as `@rarebird/api/core` inside the cloned workspace. It exposes collection, matching, snapshot storage and signal selection independently of the frontend.

For a local API server after building the core, run `npm run start:api`. It serves three read endpoints on port 3013.

```sh
curl 'http://localhost:3013/api/search?q=NVIDIA'
curl 'http://localhost:3013/api/feed?symbol=NVDA'
curl 'http://localhost:3013/api/health'
```

The same endpoints are mounted in the web app. Every feed includes its coverage and freshness state, including an explicit unavailable state before a collection has been published.

## Work on the code

| Location                       | Responsibility                                      |
| ------------------------------ | --------------------------------------------------- |
| `apps/api/src/core.ts`         | Public entry point for the reusable engine          |
| `apps/api/src/lib/providers/`  | Google News, SEC filings and publisher feeds        |
| `apps/api/src/lib/matching.ts` | Company identity candidates and duplicate filtering |
| `apps/api/src/lib/scoring.ts`  | The questions sent to TypeSafe AI                   |
| `apps/api/src/lib/signals.ts`  | Finding selection and measured market context       |
| `packages/contracts/src/`      | Validated feed schemas and company catalog          |
| `apps/web/`                    | News feed, company research and API examples        |
| `examples/`                    | Runnable examples and behavior checks               |

```sh
npm run check
npm run format
```

The checks cover source parsing, matching, duplicates, observation timing, expiry, usage reservations and runnable examples. Separate browser fixtures cover desktop and phones. [Contributing](CONTRIBUTING.md) explains the workflow.

## The original idea, kept focused

The [October version](https://github.com/thepeternemec/newsbeat/blob/b46287397914953c867a4b7f9b32e34053c8fb1f/README.md) described short, source-linked updates that research tools could use. [November's feed work](https://github.com/thepeternemec/newsbeat/blob/794e35e5bc9c85fa3c5c91c140d1107f0a3f9f44/README.md) emphasized dependable collection, exact identities, provenance and freshness. Those principles shape the current core.

The former product remains available in the [legacy archive](docs/LEGACY.md). Technical workspace names keep `rarebird` for compatibility. The active project remains Newsbeat.

[Documentation](docs/README.md) · [Report an issue](https://github.com/thepeternemec/newsbeat/issues) · [Security](SECURITY.md) · [License](LICENSE)
