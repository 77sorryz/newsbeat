# Newsbeat browser checks

Playwright uses deterministic local market, news and scoring fixtures. Keep production credentials and private posts out of tests. Success here verifies app behavior. Provider availability needs a separate live check.

## Run locally

From the repository root, install the workspaces and Chromium if needed, build the app and start it on loopback.

```sh
npm ci
npm exec -w rarebird-web -- playwright install chromium
npm run build
RAREBIRD_HYPERLIQUID_UI=true RAREBIRD_PIPELINE_ENABLED=false RAREBIRD_SCORING_ENABLED=false \
  npm run start -w rarebird-web -- --hostname 127.0.0.1 --port 3012
```

The Hyperliquid UI switch makes the venue filter visible for the browser fixtures. Keep collection and scoring disabled. In another terminal, run the tests against that local server.

```sh
PLAYWRIGHT_BASE_URL=http://127.0.0.1:3012 npm run test:ui -w rarebird-web
```

For a narrower check, append `-- --project=mobile-dark market-analyzer.spec.ts`. Use `-- --list` to see the cases without launching a browser.

## Coverage and diagnostics

- Desktop, mobile and narrow-phone projects cover 1440, 390 and 320 pixel widths in light and dark themes.
- Checks cover navigation, the analyzer, news picks, paper trading, signals, the agent interface and saved market snapshots. The maintenance suite runs separately when `landingOnly` is enabled.
- [Configuration](../playwright.config.ts) accepts loopback addresses only. Set `PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH` to reuse an installed Chromium binary.
- Failure screenshots and traces go to `rarebird-playwright-results` in the system temporary directory. Set `PLAYWRIGHT_OUTPUT_DIR` to change the destination. GitHub CI uses two workers and records traces only on retry. Local runs use one worker and retain traces on failure.
