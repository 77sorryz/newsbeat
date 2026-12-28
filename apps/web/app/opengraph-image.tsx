import { ImageResponse } from "next/og";
import { SITE_TITLE } from "@/lib/site";

export const runtime = "nodejs";
export const dynamic = "force-static";
export const alt = SITE_TITLE;
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function Image() {
  const accent = "#ff702e";
  return new ImageResponse(
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        width: "100%",
        height: "100%",
        padding: 72,
        background: "#090a0b",
        color: "#f5f4f2",
      }}
    >
      <div style={{ fontSize: 42, fontWeight: 700, letterSpacing: -2 }}>newsbeat</div>
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          marginTop: 60,
        }}
      >
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            fontSize: 110,
            fontWeight: 700,
            lineHeight: 1.04,
            letterSpacing: -6,
          }}
        >
          <div>News in.</div>
          <div style={{ color: accent }}>Signals out.</div>
        </div>
        <div style={{ display: "flex", alignItems: "center", height: 270 }}>
          {[30, 76, 45, 130, 220, 116, 270, 182, 72, 126, 60, 30].map((height, index) => (
            <div
              key={index}
              style={{ width: 16, marginLeft: 12, height, background: accent, borderRadius: 3 }}
            />
          ))}
        </div>
      </div>
      <div
        style={{
          display: "flex",
          marginTop: "auto",
          borderTop: "1px solid #444",
          paddingTop: 24,
          color: "#c2c2c2",
          fontSize: 26,
        }}
      >
        Open-source market intelligence for U.S. stocks
      </div>
    </div>,
    size,
  );
}
