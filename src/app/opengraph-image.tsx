import { ImageResponse } from "next/og";

// Link preview for Facebook groups, Messenger and chats (1200×630).
export const alt = "Vouch: find a room in Calamba by commute time";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function OpengraphImage() {
  const zone = (color: string, label: string) => (
    <div style={{ display: "flex", alignItems: "center", gap: 12, fontSize: 30, fontWeight: 700, color: "#111827" }}>
      <div style={{ width: 26, height: 26, borderRadius: 13, background: color }} />
      {label}
    </div>
  );
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          background: "#F9FAFB",
          padding: 72,
          fontFamily: "sans-serif",
        }}
      >
        <div style={{ display: "flex", fontSize: 56, fontWeight: 800, color: "#111827" }}>
          Vouch<span style={{ color: "#22C55E" }}>.</span>
        </div>
        <div style={{ display: "flex", flexDirection: "column" }}>
          <div style={{ display: "flex", flexWrap: "wrap", fontSize: 76, fontWeight: 800, color: "#111827", lineHeight: 1.1 }}>
            Find a room in Calamba by&nbsp;<span style={{ color: "#22C55E" }}>commute time</span>
          </div>
          <div style={{ display: "flex", marginTop: 24, fontSize: 34, color: "#6B7280" }}>
            All-in prices · live bed count · no reservation fees
          </div>
        </div>
        <div style={{ display: "flex", gap: 48 }}>
          {zone("#22C55E", "0–20 min")}
          {zone("#F97316", "21–60 min")}
          {zone("#EF4444", "60+ min")}
        </div>
      </div>
    ),
    size,
  );
}
