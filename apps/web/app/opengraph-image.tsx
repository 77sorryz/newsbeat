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
        background: "#030506",
        color: "#f3f5f6",
        padding: 48,
      }}
    >
      <div style={{ display: "flex", alignItems: "center", fontSize: 42, fontWeight: 700 }}>
        <svg width="48" height="46" viewBox="0 0 26 24" fill="#ffab26">
          <path d="M0 22V10h4v12zM7 22V2h4v20zM14 22V7h4v15zM21 22V0h4v22z" />
        </svg>
        <div style={{ marginLeft: 18 }}>NEWSBEAT</div>
        <div style={{ fontSize: 29, marginLeft: "auto", color: "#63ceff" }}>U.S. EQUITIES</div>
      </div>
      <div
        style={{
          display: "flex",
          fontSize: 30,
          marginTop: 42,
          background: "#1b222a",
          padding: "12px 20px",
        }}
      >
        <span style={{ color: "#ffab26", marginRight: 22 }}>01 /</span> MARKET NEWS
      </div>
      <div
        style={{
          display: "flex",
          fontSize: 97,
          marginTop: 28,
          lineHeight: 1.04,
          letterSpacing: -4,
          color: "#ffab26",
          fontWeight: 700,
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
