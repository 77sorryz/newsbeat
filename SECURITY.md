# Security

Report exploitable vulnerabilities privately to **contact@rarebird.network**. Include affected versions or commits, a reproduction and impact. Do not include production credentials or publish exploit details in an issue before maintainers can investigate. There is no paid bug bounty.

## Scope

Reports can cover the Newsbeat website and app, public REST and MCP interfaces, market collectors, AI analysis, storage and deployment configuration.

## Credential boundaries

- Store provider keys, cron secrets, private Blob credentials and collector tokens in server-side configuration. Keep them out of source control, frontend bundles and screenshots.
- Use an isolated profile for optional X collection. Browser sessions stay on the operator host. Send only approved public posts through the authenticated inbox.
- Keep scheduled collection and model budgets separate from public snapshot reads. Sign-in, account keys and payments are disabled.
- Treat headlines, posts, market questions and URLs as untrusted input. Keep attribution and validate links and timestamps before presenting evidence.

See [deployment and storage](docs/VERCEL_SNAPSHOTS.md), [X collection](docs/AGENT_REACH.md) and [agent contracts](AGENTS.md).
