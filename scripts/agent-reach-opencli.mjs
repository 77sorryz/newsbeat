// Opt-in on a dedicated Agent Reach host only. OpenCLI's --limit caps rows,
// not requests. A sparse search in 2.0.3 can otherwise walk up to 100 pages.
// Pin the exact adapter. Do not edit an unknown build or a system install.
import { createHash } from "node:crypto";
import { existsSync, lstatSync, readFileSync, realpathSync, renameSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";

const stock = "22ea48c7563b2a69529bd38aa5def72100b4590cbce5757d3df1e775d0bf3a02";
const limited = "4040bfd3e995a4f9e4250464d39ebb6604d79a01ededebdb3d7c65cfd82b6adf";
const digest = text => createHash("sha256").update(text).digest("hex");

export function checkSearchAdapter(home, apply = false) {
  const root = realpathSync(home);
  const pkg = join(root, ".agent-reach/tools/npm-global/lib/node_modules/@jackwener/opencli");
  const file = join(pkg, "clis/twitter/search.js");
  if (realpathSync(pkg) !== pkg || realpathSync(file) !== file || !lstatSync(file).isFile()) {
    throw new Error("Expected an isolated OpenCLI installation");
  }
  const meta = JSON.parse(readFileSync(join(pkg, "package.json"), "utf8"));
  if (meta.name !== "@jackwener/opencli" || meta.version !== "2.0.3") throw new Error("Review the OpenCLI version");
  const original = readFileSync(file, "utf8");
  if (digest(original) === limited) return;
  if (apply !== true || digest(original) !== stock) throw new Error("Review the X search page limit");
  const next = original
    .replace("const MAX_PAGINATION_PAGES = 100;", "const MAX_PAGINATION_PAGES = 1;")
    .replace("const product = resolveSearchProduct(kwargs);",
      "const product = resolveSearchProduct({ ...kwargs, product: kwargs.product || 'live' });");
  if (digest(next) !== limited) throw new Error("Unexpected adapter change");
  const backup = file + ".newsbeat-original";
  if (!existsSync(backup)) writeFileSync(backup, original, {flag:"wx", mode:0o600});
  if (!lstatSync(backup).isFile() || digest(readFileSync(backup)) !== stock) throw new Error("Check adapter backup");
  const temp = file + ".newsbeat-next";
  writeFileSync(temp, next, {flag:"wx", mode:0o600});
  renameSync(temp, file);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  if (process.argv.length !== 4 || !["--check","--apply"].includes(process.argv[2])) {
    throw new Error("Usage: node scripts/agent-reach-opencli.mjs --check|--apply DEDICATED_HOME");
  }
  checkSearchAdapter(resolve(process.argv[3]), process.argv[2] === "--apply");
  console.log("Verified X search adapter · Latest · one page");
}
