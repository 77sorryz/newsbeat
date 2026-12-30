# Preserved project

The complete product before the core reset is saved at commit `e6a2860e080e90d94d0c5d9eb9fd36cd73ebdfd5`.

- [Legacy branch](https://github.com/thepeternemec/newsbeat/tree/legacy/crypto-prediction-2026-12-28)
- [Immutable release tag](https://github.com/thepeternemec/newsbeat/tree/legacy-prediction-desk-2026-12-28)

It includes the former exchange and prediction-market integrations, social collection, analyzer, paper trading, UI, documentation and tests. Published history was retained.

The main branch now keeps the Google News collector, original stock identities, stock snapshot parsing, validated TypeSafe transport, conditional snapshot publishing, a stock research desk and a news feed with company and publisher filters. Production checks one public news source per minute.

To inspect the archive locally without changing the current checkout, fetch the tag and create a separate worktree.

```sh
git fetch origin tag legacy-prediction-desk-2026-12-28
git worktree add ../newsbeat-legacy legacy-prediction-desk-2026-12-28
```

Do not copy production credentials into a legacy checkout or start its scheduled collectors as part of inspection.
