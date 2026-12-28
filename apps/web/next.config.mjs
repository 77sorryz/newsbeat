import path from "node:path";
import { fileURLToPath } from "node:url";
export default { reactStrictMode: true, serverExternalPackages: ["@rarebird/api"], htmlLimitedBots: /.*/, outputFileTracingRoot: path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../.."), async redirects() { return [{source: "/dashboard", destination: "/app", permanent: true}, {source: "/app/stocks", destination: "/app", permanent: true}]; } };
