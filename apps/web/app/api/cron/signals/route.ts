import { runRefresh } from "@rarebird/api";
import { cronDenial } from "../auth";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 120;
export async function GET(request: Request) {
  const denied = cronDenial(request);
  if (denied) return denied;
  const headers = { "Cache-Control": "no-store" };
  try {
    const result = await runRefresh("signals");
    return Response.json(result, {
      status: result.status === "storage_not_configured" ? 503 : 200,
      headers,
    });
  } catch {
    return Response.json({ error: "refresh_unavailable" }, { status: 503, headers });
  }
}
