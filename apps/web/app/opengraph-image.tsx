import { ImageResponse } from "next/og";
export const runtime = "nodejs";
export const dynamic = "force-static";
export const alt = "Newsbeat — News meets the market";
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
        padding: 66,
        background: "#f7f8f3",
        color: "#172a2c",
      }}
    >
      <div style={{ fontSize: 33, fontWeight: 700, letterSpacing: -1 }}>newsbeat.</div>
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          fontSize: 80,
          lineHeight: 1.08,
          letterSpacing: -4,
          marginTop: 65,
        }}
      >
        <div>Know what changed.</div>
        <div style={{ color: "#71827b" }}>See what follows.</div>
      </div>
      <div
        style={{
          display: "flex",
          marginTop: "auto",
          borderTop: "1px solid #dce1dc",
          paddingTop: 24,
          fontSize: 22,
        }}
      >
        Company news. Market context. Evidence first.
      </div>
    </div>,
    size,
  );
}
