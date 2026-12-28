# Architecture

Newsbeat runs as a single Vercel deployment. Two [scheduled handlers](../apps/web/vercel.json) update private Blob snapshots.

| Schedule | Work |
| --- | --- |
| Every ten minutes | The main feed updates market quotes and reporting. When enabled, it checks the private X inbox and scores a bounded set of candidates with TypeSafe AI. |
| Every minute | A separate worker compares short-duration crypto contracts on Kalshi and Polymarket without AI calls. |

The prediction desk and the [five MCP and REST operations](CORE_API.md) reuse saved data. Reads check timestamps and enforce a twelve-hour evidence window. Individual prices, posts and contracts can expire sooner.

The [optional X collector](AGENT_REACH.md) runs outside Vercel. Its posts must pass freshness and relevance checks. The [live odds relay](VERCEL_SNAPSHOTS.md#watch-live) and [user-requested briefs](PREDICTION_OPENINGS.md) have separate controls.

Public access and the ten-minute feed can be [paused independently](PAUSED.md). See [Vercel snapshots](VERCEL_SNAPSHOTS.md) for storage, leases and spending limits, or [development](DEVELOPMENT.md) to run locally.
