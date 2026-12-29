import { ImageResponse } from "next/og";
import { SITE_TITLE } from "@/lib/site";
export const runtime = "nodejs";
export const dynamic = "force-static";
export const alt = SITE_TITLE;
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function Image() {
  return new ImageResponse(
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        width: "100%",
        height: "100%",
        background: "#000",
        color: "#f3f5f6",
        padding: 48,
      }}
    >
      <div style={{ display: "flex", alignItems: "center", fontSize: 42, fontWeight: 400 }}>
        <div>Newsbeat</div>
        <div style={{ fontSize: 29, marginLeft: "auto", color: "#49d7ff" }}>U.S. EQUITIES</div>
      </div>
      <div
        style={{
          display: "flex",
          fontSize: 30,
          marginTop: 42,
          background: "#900900",
          padding: "12px 20px",
        }}
      >
        <span style={{ color: "#ff9d00", marginRight: 22 }}>01 /</span> MARKET NEWS
      </div>
      <div
        style={{
          display: "flex",
          fontSize: 88,
          marginTop: 28,
          lineHeight: 1.04,
          color: "#ff9d00",
          fontWeight: 400,
        }}
      >
        Company news and market reactions
      </div>
      <div
        style={{
          display: "flex",
          marginTop: "auto",
          borderTop: "1px solid #363d44",
          color: "#c8d3df",
          paddingTop: 20,
          fontSize: 30,
        }}
      >
        Headlines, sources and stock data by ticker
      </div>
    </div>,
    size,
  );
}
