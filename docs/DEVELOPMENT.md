# Development and operation

Use Node.js 22+ and npm workspaces from the repository root.

```sh
npm ci
npm run build:core
npm run demo
npm run dev
```

The web app normally uses port 3000. The offline demo works without the web app and uses explicit synthetic fixtures. No secrets are required to build, test or run that example. `.env.example` lists supported variables. Keep actual credentials in the root `.env.local` or the deployment's secret settings.

Run `npm run check` for formatting, production builds and behavior checks. `npm run format` applies the repository's formatter. `npm run build:core` builds only the contracts and engine when working without the frontend. `npm run start:api` serves the standalone API on port 3013 after building the core.

The [usage guide](USAGE.md) documents the reusable engine entry point. The [examples](../examples/README.md) include an offline walkthrough and a read-only feed client.

## One local collection

Copy `.env.example` to `.env.local`. Set `NEWSBEAT_COLLECTION_ENABLED=true`. Leave `NEWSBEAT_SCORING_ENABLED=false` to collect public RSS without paid inference.

```sh
npm run collect
```

The command loads the root `.env.local` and writes local snapshots to `.newsbeat-data/`. The web app loads the same root configuration locally and preserves explicit shell settings. Hosted deployments use their deployment environment. Restart the development server if its environment changes. Existing local snapshots remain readable while collection is paused. Set an absolute `NEWSBEAT_DATA_DIR` to use another local directory. Do not commit snapshots.

Stock quotes require `ALPACA_API_KEY` and `ALPACA_SECRET_KEY`. The existing `APCA_API_KEY_ID` and `APCA_API_SECRET_KEY` names also work. Quote availability and feed entitlement depend on that account. No trade orders are sent.

Enable TypeSafe only when intended. Set `TYPESAFE_API_KEY`, `NEWSBEAT_SCORING_ENABLED=true` and the selected `TYPESAFE_MODEL`. The default model is the preserved `jev-1.14.0`. The core validates the provider's original output. Model availability depends on the operator's account. Daily limits default to 144 questions and 12 calls, including failures and unresolved reservations.

## Vercel

The project root is `apps/web`, with the build and install commands running at the monorepo root. The root build command is `npm run build`. The install command is `npm ci`. The repository keeps the existing technical workspace names.

Connect an existing private Vercel Blob store to the deployment. The SDK uses `BLOB_STORE_ID` and the deployment’s OIDC identity. Legacy `BLOB_READ_WRITE_TOKEN` credentials still work. A store ID alone leaves local collection on disk. There is no Neon or Supabase runtime dependency. A deployment without storage shows an unavailable feed rather than starting an alternative service.

### One-time news check

Save the current `/api/feed` JSON outside the repository. After committing the release and running `npm run build:core`, run `node scripts/prepare-reporting.mjs /path/to/feed.json /path/to/new-batch.b64`. This makes five news requests and skips all quotes and model calls. It uses the saved round to rotate issuers, skips headlines already visible and prioritizes fresh developments across companies before repeats. The command creates a new local file only. It stops if no new reports qualify.

For a deployment whose private store accepts only hosted identities, `scripts/import-once.mjs` can publish a recent local RSS check after the production build. Leave `NEWSBEAT_RSS_IMPORT` unset for normal deployments. For a single release, supply base64-encoded JSON with the full Git SHA in `commit`, collection time in milliseconds in `checkedAt`, request counts in `checks` and `successful`, and up to 50 `articles` containing only `title`, `url`, `source` and `published_at`. Remove the temporary input after deployment. Never commit news batches or credentials.

The importer ignores other commits, previews, batches aged ten minutes or more and snapshots already published. It rechecks article URLs and company matches locally and uses the existing publication lease. It makes no news, stock or model requests. The usual 12-hour evidence window applies.

### Scheduled collection

`apps/web/vercel.json` schedules one job per UTC minute in production. `GET /api/cron/signals` handles the news check and optional price screen in one publication. The news-only operator route `GET /api/cron/refresh` shares that reservation. Configure `CRON_SECRET`, `NEWSBEAT_COLLECTION_ENABLED=true` and private Blob storage. Keep the token out of URLs and browser code. Vercel supplies `Authorization: Bearer <CRON_SECRET>`. Preview deployments cannot collect. To pause, disable the collection flag and redeploy. Remove the cron entry as well to stop invocations.

Each scheduled news run reads a single public source. That allows 1,440 scheduled invocations and at most 1,440 public source requests daily. Storage operations and public feed reads also count toward hosting usage. Duplicate invocations share one minute reservation. If a source fails, the previous edition ages normally. The next minute starts with its own source. Offline, hidden and paused tabs skip scheduled reads and catch up once when resumed.

Optional early watches use `GET /api/cron/signals` with the same cron authorization. Set `NEWSBEAT_EARLY_SIGNALS_ENABLED=true` with collection and Alpaca credentials to check one batch of up to 64 stocks with eligible developing news each minute during weekday US trading hours. The cap is 390 Alpaca requests per weekday, with none during empty minutes. The number of readers does not change it. Enable the separate scoring switch and TypeSafe key for at most six calls and 72 questions per UTC day. The example environment sets these limits for operator runs too. Zero caps disable paid work. Turn off the early signals switch and redeploy to stop scheduled provider calls while keeping news. The public feed exposes the latest attempt under `coverage.price_check` and prices under `quotes`. The unfiltered response includes the screening breakdown under `coverage.price_check.screen`.

Pushing the rebuilt main branch may deploy through the existing Vercel Git integration. The news schedule operates independently of optional local scoring. Hosting plans, old resources and integrations are managed separately. This cleanup does not cancel paid service subscriptions.

## Browser checks

Install Chromium once with `npm exec -w rarebird-web -- playwright install chromium`. Start a local production build on port 3012 and run `PLAYWRIGHT_BASE_URL=http://127.0.0.1:3012 npm run test:ui` in another terminal. Fixtures block external requests and test desktop, 390-pixel phones and 320-pixel phones.

`PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH` can reuse an existing browser. `PLAYWRIGHT_OUTPUT_DIR` changes the temporary diagnostics destination.
