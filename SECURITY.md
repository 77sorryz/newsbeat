# Security

Do not put credentials, private snapshots or API tokens in public issues. Report a suspected vulnerability to hello@rarebird.network with the affected route, reproducible steps and impact.

All public endpoints are read-only. The refresh handler requires a server-side bearer secret, an enabled collector and the production environment when hosted. Paid TypeSafe requests require committed usage reservations and bounded input and output. External headlines are untrusted evidence and cannot authorize actions.

The local collector writes private JSON files to the ignored `.newsbeat-data/` directory. Production uses a private Vercel Blob store. Keep development fixtures synthetic and never copy production credentials into a legacy checkout.
