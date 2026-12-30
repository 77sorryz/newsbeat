import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

test("exactly one news job per UTC minute, including the six price slots", () => {
  const { crons } = JSON.parse(
    readFileSync(new URL("../apps/web/vercel.json", import.meta.url), "utf8"),
  );
  const slots = Array.from({ length: 60 }, () => []);
  for (const { path, schedule } of crons) {
    const [minutes, ...rest] = schedule.split(" ");
    assert.deepEqual(rest, ["*", "*", "*", "*"]);
    for (const part of minutes.split(",")) {
      const [start, end = start] = part.split("-").map(Number);
      assert.ok(start >= 0 && start <= end && end < 60);
      for (let minute = start; minute <= end; minute++) slots[minute].push(path);
    }
  }
  slots.forEach((jobs, minute) =>
    assert.deepEqual(jobs, [minute % 10 === 3 ? "/api/cron/signals" : "/api/cron/refresh"]),
  );
});
