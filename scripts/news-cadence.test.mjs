import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

test("one UTC minute job owns both news and the optional price screen", () => {
  const { crons } = JSON.parse(
    readFileSync(new URL("../apps/web/vercel.json", import.meta.url), "utf8"),
  );
  assert.deepEqual(crons, [{ path: "/api/cron/signals", schedule: "* * * * *" }]);
});
