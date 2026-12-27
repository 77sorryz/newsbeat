# X leads with Agent Reach

Rarebird can screen public X posts for stock and crypto developments alongside publisher reporting. The optional collector runs outside Vercel and is disabled by default. The app, MCP and REST only read the saved results.

## Using the prediction desk

Open **Picks → X leads** in `/dashboard`. The desk reads the latest saved attention and market snapshots. It groups each post with Polymarket and Kalshi questions that mention the asset. A price oracle named only in settlement rules does not create an X match. A post may have multiple related contracts or none.

The desk shows posts from the last hour until the earlier of the report or attention snapshot expiry. Its status line comes from the last worker run. A stale or missing inbox means X coverage is incomplete. An empty tab says nothing about whether an event occurred. A feed HTTP 429 disables refresh in the current tab until the server’s retry time, or for one minute if no delay is supplied. There is no automatic retry.

Before requesting a market brief, compare the venue, question and settlement date. X posts appear with their original attribution and an unverified label. Only publisher reports can enter the on-demand Jev and Astra brief. If X is the only source, the desk waits for independent reporting without using a brief credit. Paper trading remains available on eligible two-sided quotes.

## What appears in Market attention

The **Social** filter appears when a visible finding leads with an accepted X post. **Unverified post** links to the original. Jev scores the claim's relevance and novelty. It cannot confirm that a post is true or that traders have missed it.

**Early signal** needs comparable, quiet price and contract odds samples around publication. A sampled price swing of at least 0.5% or an odds swing of at least 2 percentage points removes a fresh match from consideration, including a swing that reversed. A new post can qualify later if observations arrive. Missing or stale measurements cannot establish a pair. This works only for assets with usable market data. Samples can miss moves between observations.

## Prepare a collector

1. Use a dedicated machine or isolated OS account with Node 24, the Rarebird checkout and [Agent Reach v1.6.2](https://github.com/Panniantong/Agent-Reach/tree/v1.6.2). Follow the project's [installation guide](https://github.com/Panniantong/Agent-Reach/blob/v1.6.2/docs/README_en.md). Keep this process outside web requests and Vercel functions.
2. Use an isolated public-only profile with no protected-account follows. Agent Reach can reuse a Chrome session on first use. Some upstream results omit visibility flags. Never use a personal profile or send browser credentials to Rarebird. Only use sources you have permission to access and redistribute.
3. Run `agent-reach add twitter` and `agent-reach doctor --text`. If needed, log in personally with `agent-reach login twitter` on that host.
4. From the repository root, run a dry check. It reads X and prints counts without uploading anything.

```sh
node scripts/agent-reach.mjs --x
```

The [shared source list](../apps/api/src/lib/agent-reach-sources.json) allows one bounded X search of selected regulator, issuer and protocol accounts. [X search](https://github.com/Panniantong/Agent-Reach/blob/v1.6.2/agent_reach/channels/twitter.py) is experimental. These ranked samples can miss new posts. No engagement counts go into the signal.

Use the CLI entry point or `guardedCollection` in the operator wrapper. Run both with the same isolated home directory. A short local lease prevents overlapping browser runs. The collector stores only the next allowed timestamps in `~/.rarebird/agent-reach/collector-cooldown.json`. Manual checks and scheduled uploads share a ten-minute minimum interval. An inbox HTTP 429 extends the upload cooldown using Retry-After. An X rate limit pauses searches for at least an hour or the longer delay supplied by the connector. When a cooldown is active the command prints the next permitted time without starting a search. After a search, Agent Reach 1.6 can explicitly report no rows. The collector records this as `no-rows`, keeps the ten-minute spacing and sends nothing. This result cannot verify a working X feed.

If X rate-limits the search, pause the collector timer and wait for access to recover. A failed search sends nothing to Rarebird. The operator command reports fixed diagnostic labels without printing upstream messages. Respect any connector cooldown and verify with a single dry check before resuming the timer. Check the source status separately from the number of accepted signals.

## Enable production

- Deploy matching collector and app code. Use a new random `RAREBIRD_AGENT_REACH_TOKEN` of at least 32 characters, for example 32 random bytes encoded as hex. Store it privately in the collector's environment and Vercel Production. Keep all other Vercel credentials off the collector. No browser cookies or TypeSafe key are needed for upload.
- Set `RAREBIRD_AGENT_REACH_ENABLED=true` in Vercel Production only. The existing private Blob store, pipeline, low-usage mode and TypeSafe scoring must be enabled. Preview, disabled scoring, missing secrets and non-low-usage mode close the inlet. Redeploy after setting environment variables.
- If the Vercel firewall requires a collector header, use the authorized operator wrapper to add it privately. The standalone command below supplies only the bearer token. Firewall access and application authentication are separate checks.
- For a deployment configured for bearer authentication alone, run the following once on the collector. It sends a single HTTPS POST to `https://www.rarebird.network/api/internal/agent-reach`. It never triggers a refresh.

```sh
node scripts/agent-reach.mjs --x --send
```

- Check the next scheduled refresh log for `agent_reach`. It shows inbox status, candidate posts, selected asset matches and accepted matches. A healthy batch may contain zero matches. Verify the source and publication time on any surfaced card. The inbox accepts at most one upload per UTC ten-minute interval. If the inbox returns HTTP 429, wait until the next interval before another upload.
- For ongoing sampling, use one timer on the collector host, for example at minutes 7, 17, 27, 37, 47 and 57 UTC, with the working directory set to this checkout and secrets injected privately. Do not run overlapping jobs. If the X search fails, the collector exits without uploading. Investigate login, setup and rate-limit failures before resuming.
- To stop, disable the operator timer and set `RAREBIRD_AGENT_REACH_ENABLED=false` in Production, then redeploy. Remove or rotate the dedicated secret. Existing accepted posts age out through the normal 12-hour window.

## Bounds and trust

The collector strips inline links and sends only post text or headline, permalink, platform and timestamps. The receiving route checks authentication, body size (24 KiB), schema, source allowlist and freshness. A batch contains at most 16 posts. Individual posts must be under one hour old. One private Blob object holds up to 16 distinct posts across recent polls, with a one-day storage TTL. Each post keeps its original receipt and expires from intake after 20 minutes. The worker also enforces a one-hour publication cutoff. A quiet poll cannot erase a fresh lead. The response count covers newly retained posts. Neither the uploader nor the worker follows embedded links.

Treat the uploader as a trusted operator. X IDs encode publication time, but the server does not independently verify account ownership or text. Revoke a suspected leaked token immediately. Recaps, promotional text, weak asset matches and repeated headlines are screened locally. The existing ten-minute worker selects at most two social matches within its eight mapping slots. The same two-call limit, question budget, daily caps and reservation ledger apply. Unselected items consume no model questions. The optional collector, uploads and Blob operations still use resources.

Jev must score identity at least 0.95, relevance 0.80, novelty 0.70 and materiality 0.55 on the same asset. Failed or rejected matches stay out of public snapshots. Mixed mapping requests are omitted from public raw traces. Accepted evidence retains the source URL, original time, model, scores and request hash.
