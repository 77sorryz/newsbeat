import type { OpenedPrediction } from "@rarebird/api";

export async function requestOpening(id: string, scanReports?: string[]): Promise<OpenedPrediction> {
  const response = await fetch("/api/predictions/open", { method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ id, scanReports }) });
  const body = await response.json().catch(() => null) as ({ error?: string | {code?: string} } & Partial<OpenedPrediction>) | null;
  if (!response.ok) {
    const code = typeof body?.error === "string" ? body.error : body?.error?.code;
    if (response.headers.get("x-vercel-mitigated") === "challenge" || code === "challenge") {
      throw new Error("opening_browser_check");
    }
    if (response.status === 429 && code !== "opening_daily_cap_reached") throw new Error("opening_rate_limited");
    throw new Error(code || "opening_unavailable");
  }
  if (!body) throw new Error("opening_unavailable");
  const brief = body.synthesis === "astra" ? body.astra : body.synthesis === "jev_only" ? body.jev_only_brief : null;
  if (!brief || !body.jev || body.candidate?.id !== id) throw new Error("opening_unavailable");
  return body as OpenedPrediction;
}
