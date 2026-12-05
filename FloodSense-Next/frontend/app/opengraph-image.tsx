import { ImageResponse } from "next/og";

export const alt = "FloodSense — urban flood intelligence for Bengaluru";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function OpenGraphImage() {
  return new ImageResponse(
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        flexDirection: "column",
        justifyContent: "space-between",
        padding: 80,
        background: "#101d30",
        color: "#ffffff",
        fontFamily: "sans-serif",
      }}
    >
      <div style={{ display: "flex", alignItems: "center", gap: 24 }}>
        <svg width="88" height="88" viewBox="0 0 64 64">
          <path
            d="M32 11c8 10.5 14 18.6 14 26a14 14 0 0 1-28 0c0-7.4 6-15.5 14-26z"
            fill="#38bdf8"
          />
        </svg>
        <div style={{ fontSize: 64, fontWeight: 800 }}>floodsense</div>
      </div>
      <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
        <div style={{ fontSize: 56, fontWeight: 800, lineHeight: 1.1 }}>
          Flood risk for Bengaluru, down to your street and route.
        </div>
        <div style={{ fontSize: 30, color: "#a9bbd2" }}>
          Risk explorer · community reports · route comparison · prototype
        </div>
      </div>
    </div>,
    size,
  );
}
