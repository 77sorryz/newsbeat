# Optional Git hooks

To enable both hooks for this clone, run `npm run hooks:install` from the repository root. This sets the local Git `core.hooksPath` to `.githooks`. If you already use custom hooks, review the scripts before switching.

- [pre-commit](pre-commit) builds the shared contracts and API.
- [pre-push](pre-push) blocks pushes that would rewrite the history of `main`.

To go back to Git's default hooks, run `git config --local --unset core.hooksPath`. If you used a custom local path, restore that value instead.

See [Contributing](../CONTRIBUTING.md) for the full checks.
