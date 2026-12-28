# Public access and pausing

The [deployment settings](../deployment-mode.json) currently set `landingOnly` to `false`. This opens public access to the app, API and MCP. Sign-in remains disabled.

## Pause public access

Set `landingOnly` to `true` and deploy. The middleware serves the maintenance view for covered app routes and returns HTTP 503 for API calls. The authenticated main refresh handler at `/api/cron/refresh` remains reachable for operator trials. The one-minute crypto odds handler is blocked in this mode.

## Pause collection

Set `RAREBIRD_PIPELINE_ENABLED=false` and redeploy to stop scheduled provider work. To stop only the one-minute odds job, set `RAREBIRD_CRYPTO_ODDS_ENABLED=false`. The [cron schedule](../apps/web/vercel.json) still invokes disabled handlers until the corresponding schedule is removed or disabled.

The [X collector](AGENT_REACH.md) runs on its own host. Stop its timer separately. Review [on-demand briefs](PREDICTION_OPENINGS.md#authentication-and-activation) and [live odds](VERCEL_SNAPSHOTS.md#watch-live) when changing usage limits.
