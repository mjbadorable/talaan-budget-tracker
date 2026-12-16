import { ImageResponse } from "next/og";

export const size = {
  width: 512,
  height: 512,
};
export const contentType = "image/png";

export default function Icon() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          background: "#141413",
          borderRadius: 96,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          position: "relative",
        }}
      >
        <div
          style={{
            color: "#FAF9F6",
            fontSize: 320,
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
            right: 92,
            bottom: 92,
            width: 56,
            height: 56,
            borderRadius: 9999,
            background: "#10B981",
          }}
        />
      </div>
    ),
    { ...size }
  );
}
