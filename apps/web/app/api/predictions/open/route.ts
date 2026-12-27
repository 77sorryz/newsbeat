import { NextResponse } from "next/server";
import { z } from "zod";
import { AttentionAssessmentFeedResponseSchema } from "@rarebird/contracts/attention-assessment";
import { openPrediction, requireOpeningGatewayCredits } from "@rarebird/api";
import { confirmedOpening, scanMarkets } from "@/lib/scan-markets";
import { buildOpeningFeed, openingCandidateById } from "@/lib/prediction-openings";
import { GET as readAttention } from "../../public/snapshots/[...endpoint]/route";
import { GET as readMarkets } from "../../markets/route";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

const requestSchema = z.object({ id: z.string().trim().min(1).max(220),
  scanReports: z.array(z.string().min(1).max(240)).min(1).max(3).optional(),
}).strict();

// Reuse the anonymous GET handlers in-process. No second trip through the
// public edge, user-supplied host, cookies or forwarded credentials.
async function localSnapshot(handler: (request: Request) => Promise<Response>, path: string): Promise<unknown> {
  const signal = AbortSignal.timeout(8000);
  const request = new Request(new URL(path, "https://snapshot.invalid"), { signal, headers: { Accept: "application/json" } });
  try {
    const read = handler(request).then(response => response.ok ? response.json() : null);
    // A provider may set a longer timeout than this opening's read budget.
    return await Promise.race([read, new Promise<null>(resolve => signal.addEventListener("abort", () => resolve(null), { once: true }))]);
  } catch { return null; }
}

async function snapshotSources(assetOnly: boolean, analyzer: boolean) {
  const [attention, markets] = await Promise.all([
    localSnapshot(readAttention, "/api/public/snapshots/attention?limit=50"),
    assetOnly ? null : localSnapshot(readMarkets, analyzer ? "/api/markets?view=analyzer" : "/api/markets?include=hyperliquid"),
  ]);
  const parsed = AttentionAssessmentFeedResponseSchema.safeParse(attention);
  if (!parsed.success || parsed.data.status === "unavailable") return null;
  if (!assetOnly && (!markets || typeof markets !== "object" || !("markets" in markets) || !Array.isArray(markets.markets))) return null;
  return { attention: parsed.data, markets };
}

function errorResponse(error: unknown) {
  const candidate = error && typeof error === "object" ? error as { code?: unknown; status?: unknown } : {};
  const code = typeof candidate.code === "string" && /^opening_|^typesafe_/.test(candidate.code) ? candidate.code : "opening_unavailable";
  const status = typeof candidate.status === "number" && candidate.status >= 400 && candidate.status < 600 ? candidate.status : 503;
  return NextResponse.json({ error: code }, { status, headers: { "Cache-Control": "no-store" } });
}

/**
 * An explicit user action, not a page read. One request = one daily quota unit
 * covers one typed Jev judgment and, when funded, the Astra brief.
 */
export async function POST(request: Request) {
  if (process.env.RAREBIRD_PREDICTION_OPEN_ENABLED !== "true") {
    return NextResponse.json({ error: "opening_disabled" }, { status: 503 });
  }
  let body: unknown;
  try {
    const raw = await request.text();
    if (Buffer.byteLength(raw) > 4096) return NextResponse.json({ error: "invalid_request" }, { status: 400 });
    body = JSON.parse(raw);
  } catch { return NextResponse.json({ error: "invalid_request" }, { status: 400 }); }
  const parsed = requestSchema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: "invalid_request" }, { status: 400 });
  const gatewayToken = request.headers.get("x-vercel-oidc-token")?.trim()
    || process.env.AI_GATEWAY_API_KEY?.trim() || process.env.VERCEL_OIDC_TOKEN?.trim();
  try {
    const { id, scanReports } = parsed.data;
    const sources = await snapshotSources(!scanReports && id.startsWith("asset:"), !!scanReports);
    if (!sources) return errorResponse({ code: "opening_sources_unavailable", status: 503 });
    const now = Date.now();
    const candidate = scanReports
      ? confirmedOpening(scanMarkets(sources.attention, sources.markets, now).find(row => row.id === id), scanReports, now)
      : openingCandidateById(buildOpeningFeed(sources.attention, sources.markets, now, true), id);
    if (!candidate?.evidence.length) return NextResponse.json({ error: "opening_not_found" }, { status: 409 });
    let gatewayCreditUnavailable = !gatewayToken;
    if (gatewayToken) {
      try { await requireOpeningGatewayCredits(gatewayToken); }
      catch (error) {
        const code = error && typeof error === "object" && "code" in error ? error.code : null;
        if (code === "opening_gateway_credit_required") gatewayCreditUnavailable = true;
        else throw error;
      }
    }
    const result = await openPrediction(candidate, { gatewayToken, gatewayCreditUnavailable });
    return NextResponse.json(result, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return errorResponse(error);
  }
}
