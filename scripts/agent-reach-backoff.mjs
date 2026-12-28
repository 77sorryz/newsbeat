// Private to one operator host. All manual checks and timer runs share this
// directory. Only deadlines are persisted; the callback owns the actual data.
import { existsSync, lstatSync, mkdirSync, readFileSync, readdirSync, renameSync, rmdirSync, unlinkSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const minute = 60_000;
const spacing = 10 * minute;
const lease = 2 * minute; // 95s child + 10s upload, with 15s for cleanup
const maxTime = 8.64e15;
const valid = n => Number.isSafeInteger(n) && n >= 0 && n <= maxTime;
const invalid = () => new Error("Invalid collector cooldown state");
const skip = (reason, at) => ({ ran: false, reason, retryAt: new Date(at).toISOString() });

function readState(file) {
  const stat = lstatSync(file, { throwIfNoEntry: false });
  if (!stat) return { search: 0, x: 0, inbox: 0 };
  if (!stat.isFile() || stat.size > 512) throw invalid();
  let state;
  try { state = JSON.parse(readFileSync(file, "utf8")); } catch { throw invalid(); }
  if (!state || Object.keys(state).length !== 3 || ![state.search, state.x, state.inbox].every(valid)) throw invalid();
  return state;
}

// An expiring owner filename lets a stale holder release only its own lease.
// mkdir is the cross-process exclusion point, including on an empty first run.
function acquire(dir, now) {
  const owner = join(dir, String(now + lease));
  try { mkdirSync(dir, { mode: 0o700 }); }
  catch (err) {
    if (err.code !== "EEXIST") throw err;
    try {
      const stat = lstatSync(dir);
      if (!stat.isDirectory()) throw invalid();
      const names = readdirSync(dir);
      if (names.length > 1 || (names.length && !/^\d+$/.test(names[0]))) throw invalid();
      // An interrupted process can leave an empty directory before writing its owner.
      const until = names.length ? Number(names[0]) : Math.ceil(stat.mtimeMs) + lease;
      if (!valid(until)) throw invalid();
      if (until > now) return skip("busy", until);
      if (names.length) unlinkSync(join(dir, names[0]));
      rmdirSync(dir);
      mkdirSync(dir, { mode: 0o700 });
    } catch (race) {
      if (["ENOENT", "EEXIST", "ENOTEMPTY"].includes(race.code)) return skip("busy", now + lease);
      throw race;
    }
  }
  writeFileSync(owner, "", { flag: "wx", mode: 0o600 });
  return { owner };
}

function deadline(value, now, fallback) {
  const text = typeof value === "number" || typeof value === "string" ? String(value).trim() : "";
  const until = /^\d+(?:\.\d+)?$/.test(text) ? now + Math.ceil(Number(text) * 1000)
    : text.endsWith("GMT") ? Date.parse(text) : NaN;
  return valid(until) && until > now ? until : now + fallback;
}

export async function withCollectorGuard({ directory, send, clock = Date.now }, run) {
  if (typeof send !== "boolean" || typeof run !== "function") throw new TypeError("Expected send flag and collector callback");
  const file = join(directory, "collector-cooldown.json");
  const dir = join(directory, "collector.lease");
  const now = clock();
  if (!valid(now) || now > maxTime - spacing) throw invalid();
  const lock = acquire(dir, now);
  if (!lock.owner) return lock;
  try {
    const state = readState(file);
    const save = () => {
      if (!existsSync(lock.owner)) throw new Error("Collector lease expired");
      const tmp = file + "." + now + ".tmp";
      writeFileSync(tmp, JSON.stringify(state), { flag: "wx", mode: 0o600 });
      renameSync(tmp, file);
    };
    const limits = [["cooldown", state.search], ["x-rate-limited", state.x]];
    if (send) limits.push(["inbox-rate-limited", state.inbox]);
    const [reason, until] = limits.sort((a,b) => b[1] - a[1])[0];
    if (until > now) return skip(reason, until);
    // Reserve before any external work, so even a timeout cannot cause a burst.
    state.search = now + spacing;
    save();
    const value = await run({
      nextSearchAt: state.search,
      deferSearch(seconds) {
        const at = clock();
        const until = deadline(seconds, at, 0);
        if (until > state.search) {
          state.search = until;
          save();
        }
      },
      xRateLimited(seconds) {
        const at = clock();
        state.x = Math.max(state.x, at + 60 * minute, deadline(seconds, at, 60 * minute));
        save();
      },
      uploadRateLimited(retryAfter) {
        const at = clock();
        state.inbox = Math.max(state.inbox, deadline(retryAfter, at, spacing));
        save();
      },
    });
    return { ran: true, value };
  } finally {
    if (existsSync(lock.owner)) {
      unlinkSync(lock.owner);
      rmdirSync(dir);
    }
  }
}
