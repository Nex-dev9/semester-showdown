import type { MetadataRoute } from "next";
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Semester Showdown", short_name: "Showdown", start_url: "/", display: "standalone", background_color: "#6fbfe6", theme_color: "#6fbfe6",
    icons: [{ src: "/icon-512.png", sizes: "512x512", type: "image/png" }],
  };
}
