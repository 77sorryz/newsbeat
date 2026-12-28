import { resolve } from "node:path";

/** Use the root configuration for local commands while preserving explicit shell settings. */
export function loadLocalEnv(repositoryRoot) {
  if (process.env.VERCEL_ENV) return;
  try {
    process.loadEnvFile(resolve(repositoryRoot, ".env.local"));
  } catch (error) {
    if (error.code !== "ENOENT") throw error;
  }
}
