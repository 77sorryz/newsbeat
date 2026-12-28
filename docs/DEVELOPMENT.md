# Development

Use Node.js 22 or newer and npm from the repository root.

```sh
npm ci
npm run check
npm run dev
```

`npm run check` builds the workspaces and runs the offline tests. System tests use an in-memory object store and simulated provider responses. You can build and test without database setup, production credentials or paid requests.

## Source layout

- [Contracts](../packages/contracts) define the identity catalog, schemas and evidence policies.
- [API](../apps/api) handles bounded collection, TypeSafe AI validation, private Blob coordination and read-only requests.
- [Web](../apps/web) contains the website, prediction desk, analyzer, paper trading, signal views and HTTP handlers.

For optional local settings, copy [the example configuration](../.env.example) to `apps/web/.env.local`. Keep the pipeline and scoring switches off for development. See [runtime controls](VERCEL_SNAPSHOTS.md) for deployment settings.

## Browser checks

Start the local app with `RAREBIRD_HYPERLIQUID_UI=true` for the venue fixtures and leave collection and scoring disabled. Set `PLAYWRIGHT_BASE_URL` to its loopback URL and follow the [browser suite guide](../apps/web/e2e/README.md). Playwright refuses remote targets. It runs the normal app suite when `landingOnly` is false and the maintenance suite when true. The [deployment settings](../deployment-mode.json) currently enable the public app.
