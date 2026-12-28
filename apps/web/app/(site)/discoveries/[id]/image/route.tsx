import { ImageResponse } from "next/og";
import { getSharedDiscovery } from "@/lib/shared-discovery-server";

export const runtime = "nodejs";

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const shared = await getSharedDiscovery((await params).id);
  if (!shared) return new Response("Discovery unavailable", { status: 404 });

  const row = shared.assessment;
  const report = Array.from(row.what_changed.trim().replace(/\s+/g, " "));
  const headline = report.length > 230 ? report.slice(0, 229).join("") + "…" : report.join("");
  const stamp = row.evaluated_at.slice(0, 16).replace("T", " ");
  const blue = "#0045dc";
  const muted = "#465774";

  return new ImageResponse(
    <div style={{ display: "flex", flexDirection: "column", width: "100%", height: "100%", background: "#fff",
      color: "#09111f", padding: "52px 66px", fontFamily: "sans-serif", borderTop: "12px solid #0052ff" }}>
      <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
        <svg width="48" height="48" viewBox="0 0 40 40">
          <rect width="40" height="40" rx="10" fill="#0052ff" />
          <path fill="#fff" d="M6.1 32.5 10 10.1 16.55 7.5 24.7 21 26.65 10.1 33.9 7.5 30 29.9 23.45 32.5 15.3 19 13.35 29.9Z" />
        </svg>
        <span style={{ fontSize: 38, fontWeight: 700, letterSpacing: "-2px" }}>Newsbeat</span>
        <span style={{ marginLeft: "auto", fontSize: 24, color: blue, background: "#edf2ff", borderRadius: 30, padding: "9px 22px" }}>
          {row.asset === "crypto" ? "Crypto signal" : "Stock signal"}
        </span>
      </div>
      <div style={{ display: "flex", gap: 22, alignItems: "center", marginTop: 55 }}>
        <span style={{ fontSize: row.ticker.length > 12 ? 42 : 62, color: blue, fontWeight: 700, letterSpacing: "-2px" }}>{row.ticker.slice(0, 20)}</span>
        <span style={{ fontSize: 26, color: muted, maxWidth: 545 }}>{row.label.slice(0, 50)}</span>
      </div>
      <div style={{ display: "flex", marginTop: 17, fontSize: report.length > 150 ? 35 : 44, lineHeight: 1.21,
        letterSpacing: "-1px", overflow: "hidden", maxHeight: 214, lineClamp: report.length > 150 ? 5 : 4 }}>{headline}</div>
      <div style={{ display: "flex", justifyContent: "space-between", marginTop: "auto", borderTop: "2px solid #dfe6f2",
        paddingTop: 24, fontSize: 23, color: muted }}>
        <span>Saved assessment · {stamp} UTC</span>
        <span>See the evidence at rarebird.network</span>
      </div>
    </div>,
    { width: 1200, height: 630, headers: { "Cache-Control": "public, max-age=60, s-maxage=60" } },
  );
}
