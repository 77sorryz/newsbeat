# Contributing to NewsBeat

A single headline can make the feed better. If you see the wrong ticker, two reports about the same event, or a stale quote marked current, [open an issue](https://github.com/thepeternemec/newsbeat/issues/new/choose). Include the public source, the time you saw it with a time zone, and what you expected. A short example is enough.

For suspected vulnerabilities, follow the [private reporting instructions](SECURITY.md). Keep credentials, private snapshots and full articles out of issues and pull requests.

## Pick a first change

| What you noticed                              | Where to start                                              |
| --------------------------------------------- | ----------------------------------------------------------- |
| A company name matched the wrong stock        | [Company matching tests](apps/api/src/lib/matching.test.ts) |
| A second publisher made an old story look new | [Story grouping tests](apps/api/src/lib/stories.test.ts)    |
| A headline got the wrong topic                | [Terminal topic tests](apps/web/e2e/news-topic.spec.ts)     |
| A setup step was unclear                      | [Development guide](docs/DEVELOPMENT.md)                    |

For a matching fix, try a pair of examples. “Dow and S&P 500 slide” refers to the index. “Dow Inc cuts guidance” should match `DOW`. A test for both protects the useful match while removing the false one.

## Run locally

Use Node.js 22.9 or later and npm. From the root of your fork, run the offline example with synthetic news and prices.

```sh
npm ci
npm run demo
```

Run `npm run dev`, then open the [local terminal](http://localhost:3000). The [development guide](docs/DEVELOPMENT.md) covers browser tests and optional data sources. [Git hooks](.githooks/README.md) are optional.

## Send a pull request

1. Make one focused change on a branch of your fork. For a bug fix, add a small example that reproduces the failure.
2. Run `npm run check` for formatting, builds and tests. For terminal changes, run the [local browser checks](docs/DEVELOPMENT.md#browser-checks) too.
3. [Open a pull request](https://github.com/thepeternemec/newsbeat/compare) with the before and after behavior, what you tested and any limits you found.

Use synthetic test data. Keep live collection, stock requests and paid inference off during tests. If you change the signal engine, check the [timing and evidence rules](docs/ARCHITECTURE.md) and update the [usage guide](docs/USAGE.md) for any public interface changes.
