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
    // This job owns minute 3 of each cycle. Run the two phases in order so
    // independent cron invocations can't compete for the publication lease.
    const news = await runRefresh("news").catch((error: unknown) => {
      if (error instanceof Error && error.message === "news_sources_unavailable")
        return { status: "source_unavailable" as const };
      throw error;
    });
    if (news.status !== "published" && news.status !== "source_unavailable")
      return Response.json(news, {
        status: news.status === "storage_not_configured" ? 503 : 200,
        headers,
      });
    // The price pass enforces its own session, switch, slot and budget guards.
    const result = await runRefresh("signals");
    return Response.json(
      { ...result, news: news.status },
      {
        status:
          news.status === "source_unavailable" || result.status === "storage_not_configured"
            ? 503
            : 200,
        headers,
      },
    );
  } catch {
    return Response.json({ error: "refresh_unavailable" }, { status: 503, headers });
  }
}
