<h1 align="center">newsbeat.</h1>
<p align="center">Company news. Market context. Evidence first.</p>
<p align="center"><a href="https://www.rarebird.network">Website</a> · <a href="https://www.rarebird.network/app">News desk</a> · <a href="docs/ARCHITECTURE.md">Architecture</a> · <a href="docs/LEGACY.md">Legacy project</a></p>

Newsbeat connects recent company reporting to stock market observations. It preserves the original Google News RSS collector, company catalog and TypeSafe AI transport, with a small stock research app and a basic landing page.

The research question is simple. **What is happening to this company, and has the market responded?**

## The core

- Collect recent headlines from Google News and direct publisher feeds.
- Match reporting to a catalog of **1,528 US-listed companies** and remove repeat headlines before AI evaluation.
- Use TypeSafe AI to check company identity, relevance, novelty, materiality and the direction of a development.
- Attach observed stock data and distinguish developing news, measured market moves and reporting with an unconfirmed price reaction.
- Keep publisher links, publication and discovery times, original model judgments and a rolling twelve-hour evidence window.

The app has a company search, signal filters, source reporting and an evidence panel. It reads shared snapshots. Opening a page never starts collection or inference.

## Run locally

Use Node.js 22+ and npm.

```sh
npm ci
npm run build
npm run dev
```

Open `http://localhost:3000`. The app starts with an empty, paused feed. Local collection writes to `.newsbeat-data/` in the repository. No database or paid credentials are needed to build, test or open the app.

To collect real reporting once, create `.env.local` from [.env.example](.env.example), set `NEWSBEAT_COLLECTION_ENABLED=true`, and run the collector from the repository root.

```sh
npm run collect
```

Google News works without an API key. Alpaca credentials enable stock observations. TypeSafe AI is optional and requires its own key, an explicit scoring flag and a durable usage reservation. The default limits are one model batch of at most four company/report matches per refresh, 144 questions and 12 calls per UTC day. Pending and failed attempts consume the limits.

## Low usage by default

Collection and AI scoring default to disabled. The Vercel configuration contains **no cron schedules**. An operator can enable the collector and invoke the authenticated `/api/cron/refresh` handler. A conditional lease allows at most one collection attempt per fifteen-minute slot. Repeated reads and refresh button clicks never trigger it.

A collection uses three Google News searches, two publisher feeds and at most one stock snapshot request for up to eighty mentioned companies. Name searches rotate through the catalog. This is bounded discovery, not a complete market scan.

Production uses Vercel Functions and an existing private Blob store. The core has no relational database, exchange, wallet, billing or social collector dependency. Blob is a metered service. Existing hosting plans and connected integrations are managed separately from this repository.

## Three read endpoints

| Endpoint | Purpose |
| --- | --- |
| `GET /api/feed` | Saved evidence, selected signals and coverage. Optional `symbol=AAPL` scopes the result. |
| `GET /api/search?q=Apple` | Resolve a company name or ticker. |
| `GET /api/health` | Check the core version and collection switches. |

See [architecture and signal rules](docs/ARCHITECTURE.md), [development and deployment](docs/DEVELOPMENT.md) and [contributing](CONTRIBUTING.md).

## Verification

```sh
npm run check
# Start a local production server, then run the offline browser fixtures.
npm run start -w rarebird-web -- --hostname 127.0.0.1 --port 3012
PLAYWRIGHT_BASE_URL=http://127.0.0.1:3012 npm run test:ui
```

Behavior checks cover source parsing, irrelevant matches, duplicates, observation timing, expiry, usage reservations and desktop/phone navigation. Browser fixtures contain test evidence and block external requests.

## Legacy

The complete former crypto and prediction-market product is preserved in [the legacy branch](https://github.com/thepeternemec/rarebird/tree/legacy/crypto-prediction-2026-12-28) and [the legacy tag](https://github.com/thepeternemec/rarebird/tree/legacy-prediction-desk-2026-12-28). The active product contains the company-news and stock-market core. Existing technical workspace identifiers retain `rarebird` to avoid another internal rename.

Evidence ratings are semantic judgments. They do not establish causal relationships, calibrated return probabilities or guaranteed trading outcomes.

MIT licensed. See [LICENSE](LICENSE).
