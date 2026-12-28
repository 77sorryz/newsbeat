import { serve } from "@hono/node-server";
import app from "./index.js";
const port = Number(process.env.PORT ?? 3013);
serve({ fetch: app.fetch, hostname: "127.0.0.1", port });
console.log(`Newsbeat API listening on http://127.0.0.1:${port}/api/health`);
