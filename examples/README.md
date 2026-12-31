# Runnable examples

Run `npm ci` from the repository root first. The demo and local servers build the engine on startup.

## Walk through a news signal offline

```sh
npm run demo
npm run --silent demo -- --json
```

[news-to-signal.mjs](news-to-signal.mjs) constructs a fictional NVIDIA headline, resolves its company, supplies explicit fixture judgments and compares two fictional stock observations. The real signal selector returns a developing finding with the original fixture evidence attached.

The dataset is marked `synthetic_offline_example`. The example never reaches the app's feed, contacts a provider or writes a snapshot. The simulated model is identified as `synthetic-fixture`. This example demonstrates the data flow and acceptance rules.

To understand the result, change the fixture's identity rating below 0.90 or remove the pre-report sample. Re-run the command to see rejected evidence or an unconfirmed market reaction.

## Read a saved feed

Start the local API in a separate terminal.

```sh
npm run start:api
```

Read one company from that server.

```sh
node examples/read-feed.mjs --base-url http://localhost:3013 --symbol NVDA
node examples/read-feed.mjs --base-url http://localhost:3013 --symbol AAPL --json
```

[read-feed.mjs](read-feed.mjs) makes one read, validates the response schema and preserves source evidence. When a snapshot contains reports but no accepted signals, it shows up to five headlines with their source links. It reports empty and unavailable snapshots, failed HTTP requests and unexpected HTML responses explicitly. Reading a feed never triggers collection or inference.

To use the web app's API instead, start `npm run dev` and use the default `http://localhost:3000` base URL. For a populated feed, follow [real collection setup](../docs/DEVELOPMENT.md).

## Embed or extend the engine

See [the usage guide](../docs/USAGE.md) for the public core exports and provider contract. The example tests run with `npm test` and do not call live providers.
