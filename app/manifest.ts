import type { MetadataRoute } from "next";
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Semester Showdown", short_name: "Showdown", start_url: "/", display: "standalone", background_color: "#e9eff1", theme_color: "#e9eff1",
    icons: [{ src: "/icon-512.png", sizes: "512x512", type: "image/png" }],
  };
}
