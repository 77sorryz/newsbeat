import { createHash, randomUUID } from "node:crypto";
import { mkdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import type { ObjectStore } from "./blob-memory.js";

/** Local development only. Atomic replacement and a per-object lock implement conditional writes. */
export class FileObjectStore implements ObjectStore {
  constructor(
    private directory = process.env.NEWSBEAT_DATA_DIR ??
      resolve(
        process.cwd(),
        /[\\/]apps[\\/](?:web|api)$/.test(process.cwd()) ? "../.." : ".",
        ".newsbeat-data",
      ),
  ) {}
  private path(key: string) {
    if (!/^newsbeat\/core\/v1\/[a-zA-Z0-9/_.-]+\.json$/.test(key) || key.includes(".."))
      throw new Error("invalid_store_path");
    return join(this.directory, key);
  }
  async read(key: string) {
    try {
      const text = await readFile(this.path(key), "utf8");
      return { text, etag: createHash("sha256").update(text).digest("hex") };
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === "ENOENT") return null;
      throw error;
    }
  }
  async write(key: string, text: string, expected: string | null, _days: number) {
    const path = this.path(key),
      lock = path + ".lock",
      temporary = path + "." + randomUUID();
    await mkdir(dirname(path), { recursive: true });
    try {
      await mkdir(lock);
    } catch {
      throw new Error("conflict");
    }
    try {
      const old = await this.read(key);
      if ((old?.etag ?? null) !== expected) throw new Error("conflict");
      await writeFile(temporary, text, { flag: "wx", mode: 0o600 });
      await rename(temporary, path);
      return createHash("sha256").update(text).digest("hex");
    } finally {
      await rm(temporary, { force: true });
      await rm(lock, { recursive: true, force: true });
    }
  }
  async remove(key: string) {
    await rm(this.path(key), { force: true });
  }
}
