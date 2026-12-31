import { spawnSync } from "node:child_process";
import { readdirSync } from "node:fs";
import { basename, join } from "node:path";

// Discover API suites after compilation, including new contributor tests in providers/.
const root = "apps/api/dist/lib";
const suffix = ".test.js";
const suites = [
  ...readdirSync(root, { recursive: true })
    .filter((file) => file.endsWith(suffix))
    .map((file) => join(root, file)),
  ...readdirSync("examples")
    .filter((file) => file.endsWith(".test.mjs"))
    .map((file) => join("examples", file)),
];
const name = (file) => basename(file).replace(/\.test\.m?js$/, "");
const [target, ...extra] = process.argv.slice(2);
const matches = suites.filter((file) => name(file) === target);

if (matches.length !== 1 || extra.length) {
  console.error("Usage: npm run test:one -- <suite>");
  console.error("Available suites:", suites.map(name).sort().join(", "));
  if (target && target !== "--help") process.exitCode = 1;
} else {
  const args = ["--test", matches[0]];
  const result = spawnSync(process.execPath, args, { stdio: "inherit" });
  if (result.error) throw result.error;
  process.exitCode = result.status ?? 1;
}
