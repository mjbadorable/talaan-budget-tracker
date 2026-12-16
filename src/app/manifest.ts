import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Talaan — Loan & Budget Command Center",
    short_name: "Talaan",
    description:
      "Private, zero-subscription personal loan automation, credit card limit monitor, and weekly/monthly budget tracker.",
    start_url: "/",
    display: "standalone",
    background_color: "#faf9f6",
    theme_color: "#141413",
    icons: [
      {
        src: "/icon.svg",
        sizes: "any",
        type: "image/svg+xml",
      },
    ],
  };
}
