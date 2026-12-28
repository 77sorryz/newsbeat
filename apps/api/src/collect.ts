import { runRefresh } from "./lib/refresh.js";
import { storageFailure } from "./lib/blob-memory.js";
try {
  console.log(JSON.stringify(await runRefresh()));
} catch (error) {
  console.error("Collection failed", storageFailure(error));
  process.exitCode = 1;
}
