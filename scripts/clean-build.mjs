import { readFile, lstat, rm } from "node:fs/promises";
import { resolve } from "node:path";
const name = process.argv[2];
const pkg = JSON.parse(await readFile(resolve("package.json"), "utf8"));
const expected = new Map([
  ["@rarebird/contracts", "dist"],
  ["@rarebird/api", "dist"],
  ["rarebird-web", ".next"],
]);
if (expected.get(pkg.name) !== name) throw new Error("Unexpected build cleanup target");
const path = resolve(name);
try {
  const info = await lstat(path);
  if (info.isSymbolicLink() || !info.isDirectory()) throw new Error("Unsafe build output");
} catch (error) {
  if (error.code !== "ENOENT") throw error;
}
await rm(path, { force: true, recursive: true });
