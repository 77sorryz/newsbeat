# Contributing to Newsbeat

Use Node.js 22+ and npm workspaces. Run `npm ci` and `npm run check` from the repository root. Start the website with `npm run dev`. No credentials or database are needed to build, test or open the app.

Active code lives in `packages/contracts`, `apps/api` and `apps/web`. Read [architecture](docs/ARCHITECTURE.md) and [development](docs/DEVELOPMENT.md) before changing the collector. Keep source attribution, identity, original judgments, freshness and expiry. Changes to paid-call coordination, deduplication and signal timing need behavior checks.

Public reads never trigger collection or inference. Collection and scoring require separate explicit switches. Keep schedules and production flags unchanged when testing. Use only a local server for browser fixtures and keep credentials out of commits, diagnostics and screenshots.

Published history and the [legacy archive](docs/LEGACY.md) are preserved. Pull requests should explain the resulting behavior, verification and material limitations. MIT licensed.
