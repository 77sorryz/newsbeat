import assert from "node:assert/strict";
import { test } from "node:test";
import { mkdtemp, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { execFileSync } from "node:child_process";

test("local web configuration shares the root env file and respects explicit and hosted settings", async () => {
  const directory = await mkdtemp(join(tmpdir(), "newsbeat-env-test-"));
  const variable = "NEWSBEAT_LOCAL_CONFIG_TEST";
  try {
    await writeFile(join(directory, ".env.local"), `${variable}=from-file\n`);
    const invoke = (extra) => {
      const env = { ...process.env, ...extra };
      if (!(variable in extra)) delete env[variable];
      const source = `import {loadLocalEnv} from ${JSON.stringify(new URL("./load-local-env.mjs", import.meta.url).href)};
        loadLocalEnv(${JSON.stringify(directory)});console.log(process.env.${variable} ?? 'absent');`;
      return execFileSync(process.execPath, ["--input-type=module", "-e", source], {
        env,
        encoding: "utf8",
      }).trim();
    };
    assert.equal(invoke({ VERCEL_ENV: "" }), "from-file");
    assert.equal(invoke({ VERCEL_ENV: "", [variable]: "explicit" }), "explicit");
    assert.equal(invoke({ VERCEL_ENV: "production" }), "absent");
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});
