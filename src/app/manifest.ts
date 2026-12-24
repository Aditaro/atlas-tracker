import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  const name = process.env.APP_NAME || "Atlas";

  return {
    name,
    short_name: name,
    description: "Habits, money, fitness, notes and goals on one timeline.",
    start_url: "/",
    display: "standalone",
    background_color: "#14171c",
    theme_color: "#14171c",
    orientation: "portrait",
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png" },
      {
        src: "/icon-512-maskable.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
    ],
  };
}
