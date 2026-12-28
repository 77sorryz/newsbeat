# Current implementation

Newsbeat supports market research on Polymarket and Kalshi, stock and crypto news, and read-only Hyperliquid data. The [prediction desk](UI-REFRESH.md) includes screenshot and link analysis, news picks and local paper trading.

The identity catalog contains **2,116 topics** across 1,528 US-listed equities, 502 crypto assets and 86 index, commodity, bond and ETF topics. Price and news coverage vary by asset. An empty view may reflect stale data, limited provider coverage or a lack of qualifying evidence.

The main feed refreshes every ten minutes. A separate worker checks 15-minute crypto contracts every minute. The [five MCP and REST operations](CORE_API.md) serve saved results and enforce a twelve-hour evidence window. On-demand analysis has its own [activation and budget](PREDICTION_OPENINGS.md#authentication-and-activation).

The public app, API and MCP are available during free early access. Sign-in and billing remain disabled. Check [service status](https://www.rarebird.network/status) and the timestamps in each response for current availability. Local tests use offline data.

See [runtime settings](VERCEL_SNAPSHOTS.md), [public access controls](PAUSED.md) and [development](DEVELOPMENT.md).
