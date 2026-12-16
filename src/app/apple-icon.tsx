import { ImageResponse } from "next/og";

export const size = {
  width: 180,
  height: 180,
};
export const contentType = "image/png";

export default function AppleIcon() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          background: "#141413",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          position: "relative",
        }}
      >
        <div
          style={{
            color: "#FAF9F6",
            fontSize: 112,
            fontWeight: 700,
            fontFamily: "sans-serif",
            letterSpacing: "-0.04em",
          }}
        >
          T
        </div>
        <div
          style={{
            position: "absolute",
            right: 34,
            bottom: 34,
            width: 22,
            height: 22,
            borderRadius: 9999,
            background: "#10B981",
          }}
        />
      </div>
    ),
    { ...size }
  );
}
