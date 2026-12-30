/**
 * Reusable news-to-signal engine. Importing this module performs no collection,
 * storage reads, model requests or server startup.
 */
export {
  collectMinuteNews,
  collectNews,
  collectProviders,
  parseStockSnapshot,
} from "./lib/providers.js";
export type { Collection } from "./lib/providers.js";
export { matchStocks, makeReport, deduplicate, developing, reportKey } from "./lib/matching.js";
export { buildFeed } from "./lib/signals.js";
export { refreshMemory } from "./lib/refresh.js";
export type { RefreshConfig } from "./lib/refresh.js";
export { MemoryRepository } from "./lib/blob-memory.js";
export type { ObjectStore } from "./lib/blob-memory.js";
export { FileObjectStore } from "./lib/file-store.js";
export { emptyMemory, MemorySchema, iso, RETENTION_MS, REFRESH_MS } from "./lib/memory.js";
export type { Memory } from "./lib/memory.js";
