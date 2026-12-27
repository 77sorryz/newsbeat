import type { OpenedPrediction } from "@rarebird/api";

type Cooldown = { code: "opening_rate_limited" | "typesafe_rate_limited" | "opening_daily_cap_reached"; until: number };
const storageKey = "rarebird:retry:/api/predictions/open";
let cooldown: Cooldown | undefined;

// Only new requests reach this helper. The views can still reuse a valid brief.
function activeLimit(now: number) {
  try {
    const saved = JSON.parse(sessionStorage.getItem(storageKey) ?? "null");
    if (Number.isSafeInteger(saved?.until) && saved.until > (cooldown?.until ?? 0)
      && (saved.code === "opening_rate_limited" || saved.code === "typesafe_rate_limited" || saved.code === "opening_daily_cap_reached")) {
      cooldown = saved;
    }
  } catch { /* Storage may be disabled. Keep the in-memory limit. */ }
  return cooldown && cooldown.until > now ? cooldown : undefined;
}

function recordLimit(code: Cooldown["code"], response: Response) {
  const now = Date.now();
  const wait = response.headers.get("Retry-After")?.trim() ?? "";
  const retryAt = /^\d+$/.test(wait) ? now + Number(wait) * 1000 : Date.parse(wait);
  const until = code === "opening_daily_cap_reached" ? (Math.floor(now / 86_400_000) + 1) * 86_400_000
    : Number.isSafeInteger(retryAt) && retryAt > now && retryAt <= 8.64e15 ? retryAt : now + 60_000;
  // Another request may have reported a longer limit while this one was pending.
  const current = activeLimit(now);
  if (current && current.until >= until) return;
  cooldown = { code, until };
  try { sessionStorage.setItem(storageKey, JSON.stringify(cooldown)); } catch { /* In-memory only. */ }
}

export async function requestOpening(id: string, scanReports?: string[]): Promise<OpenedPrediction> {
  const limit = activeLimit(Date.now());
  if (limit) throw new Error(limit.code);
  const response = await fetch("/api/predictions/open", { method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ id, scanReports }) });
  const body = await response.json().catch(() => null) as ({ error?: string | {code?: string} } & Partial<OpenedPrediction>) | null;
  if (!response.ok) {
    const code = typeof body?.error === "string" ? body.error : body?.error?.code;
    if (response.headers.get("x-vercel-mitigated") === "challenge" || code === "challenge") {
      throw new Error("opening_browser_check");
    }
    if (code === "opening_daily_cap_reached" || code === "typesafe_rate_limited" || code === "opening_rate_limited") {
      recordLimit(code, response);
    } else if (response.status === 429) {
      recordLimit("opening_rate_limited", response);
      throw new Error("opening_rate_limited");
    }
    throw new Error(code || "opening_unavailable");
  }
  if (!body) throw new Error("opening_unavailable");
  const brief = body.synthesis === "astra" ? body.astra : body.synthesis === "jev_only" ? body.jev_only_brief : null;
  if (!brief || !body.jev || body.candidate?.id !== id) throw new Error("opening_unavailable");
  return body as OpenedPrediction;
}
