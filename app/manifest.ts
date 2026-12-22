import type { MetadataRoute } from "next";

// Lets phones add Chopwella to the home screen.
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Chopwella",
    short_name: "Chopwella",
    description: "Order food from Chopwella.",
    start_url: "/menu",
    display: "standalone",
    background_color: "#141110",
    theme_color: "#1f1a17",
    icons: [192, 512].map((size) => ({ src: `/pwa-icon/${size}`, sizes: `${size}x${size}`, type: "image/png" })),
  };
}
