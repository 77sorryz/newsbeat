# Newsbeat interface

**Read beyond the odds.** Start with a question on Polymarket or Kalshi. Check the reporting against the rules, then decide whether to practice a position.

## Main paths

| Page | What a visitor can do |
| --- | --- |
| `/` | Open the analyzer, browse market highlights or jump to the signal feed. |
| `/dashboard` | Scan a screenshot on the device, paste a link, search by question or browse by venue. |
| `/app/analyze` | Confirm a contract and check the sources and settlement rules before requesting analysis. |
| `/dashboard#picks` | Review news picks and distinguish social leads from reporting. |
| `/dashboard#paper` | Try virtual positions. The browser stores practice activity locally. |
| `/app` | Check market attention, stocks, crypto and changes in prediction markets. |

## Visual system

Use the white pulse-shaped N on cobalt from [the mark](../apps/web/public/brand/newsbeat.svg). Pair it with one Newsbeat wordmark. Keep the [social preview](../apps/web/public/brand/newsbeat-social.png) static so link unfurls always show the complete mark.

The [shared palette](../apps/web/app/%28site%29/design-system.css) defines light and dark surfaces. Cobalt highlights the primary action. Green and red carry outcome or directional information with explicit labels. Keep time and source context next to each quote. The layered mark and background waves are decorative. Display measurements only when the feed provides them.

## Compatibility

The public origin is `www.rarebird.network`. Existing API paths, MCP tool names, storage keys, integration settings and support addresses retain their original identifiers. Keep browser keys stable so watchlists, theme choices and paper positions survive updates.

Run `npm run check` and use the [local browser suite](../apps/web/e2e/README.md) to check theme persistence, narrow screens, keyboard navigation and the analyzer flow with fixture data.
