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
        background: "white",
        color: "#080808",
      }}
    >
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          background: "#080808",
          color: "white",
          padding: "18px 56px 27px",
        }}
      >
        <span style={{ fontWeight: 700, fontSize: 72, letterSpacing: -5 }}>Newsbeat</span>
        <span style={{ fontSize: 28 }}>U.S. Edition</span>
      </div>
      <div style={{ display: "flex", flexDirection: "column", padding: "46px 56px", height: 478 }}>
        <div style={{ fontSize: 32, color: "#003cdd", fontWeight: 700 }}>MARKETS</div>
        <div
          style={{
            marginTop: 16,
            fontSize: 112,
            fontWeight: 700,
            lineHeight: 1.04,
            letterSpacing: -6,
          }}
        >
          Company news and market reactions
        </div>
        <div
          style={{
            marginTop: "auto",
            borderTop: "5px solid #080808",
            paddingTop: 16,
            fontSize: 30,
          }}
        >
          Headlines, sources and stock data by ticker
        </div>
      </div>
    </div>,
    size,
  );
}
