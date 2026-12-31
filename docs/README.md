# NewsBeat developer guide

- [Run the offline example](../examples/README.md) and inspect a signal in JSON.
- [Start the terminal, collect public reports or deploy](DEVELOPMENT.md).
- [Read an edition or use the engine directly](USAGE.md).
- [Understand the selection rules and usage limits](ARCHITECTURE.md).
- [Contribute a fix](../CONTRIBUTING.md) or [explore the project history](LEGACY.md).

## Code map

Follow a story from source to screen.

| Step    | Start here                                                                                                    | What happens                                                                                             |
| ------- | ------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------- |
| Collect | [providers.ts](../apps/api/src/lib/providers.ts)                                                              | Read headlines and preserve publisher links and timestamps.                                              |
| Match   | [company-matcher.ts](../apps/api/src/lib/company-matcher.ts) · [matching.ts](../apps/api/src/lib/matching.ts) | Connect the report to the [stock catalog](../packages/contracts/src/stocks.ts) and check for duplicates. |
| Measure | [early-prices.ts](../apps/api/src/lib/early-prices.ts)                                                        | Select eligible companies and compare completed minute bars.                                             |
| Score   | [scoring.ts](../apps/api/src/lib/scoring.ts)                                                                  | Define the questions for TypeSafe AI.                                                                    |
| Select  | [signals.ts](../apps/api/src/lib/signals.ts)                                                                  | Combine accepted evidence and observations into a finding.                                               |
| Serve   | [index.ts](../apps/api/src/index.ts)                                                                          | Expose the saved feed, search and health endpoints.                                                      |
| Display | [market-feed.tsx](../apps/web/components/market-feed.tsx)                                                     | Render the wire, company monitor and story details.                                                      |

The [shared schemas](../packages/contracts/src/index.ts) describe the data exchanged between the engine, API and terminal.
