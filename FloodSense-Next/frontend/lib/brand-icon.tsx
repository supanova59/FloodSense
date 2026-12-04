import { ImageResponse } from "next/og";

/** The FloodSense droplet on navy, as a square PNG of the given size. */
export function brandIcon(px: number) {
  const mark = Math.round(px * 0.62);
  return new ImageResponse(
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        background: "#101d30",
      }}
    >
      <svg width={mark} height={mark} viewBox="0 0 64 64">
        <path
          d="M32 11c8 10.5 14 18.6 14 26a14 14 0 0 1-28 0c0-7.4 6-15.5 14-26z"
          fill="#38bdf8"
        />
        <path
          d="M25 39a7 7 0 0 0 7 7"
          fill="none"
          stroke="#e0f2fe"
          strokeWidth="3.5"
          strokeLinecap="round"
        />
      </svg>
    </div>,
    { width: px, height: px },
  );
}
