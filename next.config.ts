import type { NextConfig } from "next";
const config: NextConfig = {
  serverExternalPackages: ["@electric-sql/pglite", "sharp", "postgres"],
  experimental: {
    serverActions: { bodySizeLimit: "4.2mb" },
    // Tabs you have already seen open instantly. Saving anything clears this, and so does coming back to the app.
    staleTimes: { dynamic: 60, static: 60 },
  },
  redirects: async () => [{ source: "/standings", destination: "/leaderboard", permanent: true }],
  headers: async () => [{
    source: "/:path*",
    headers: [
      { key: "X-Frame-Options", value: "DENY" }, { key: "X-Content-Type-Options", value: "nosniff" },
      { key: "Referrer-Policy", value: "same-origin" }, { key: "X-Robots-Tag", value: "noindex" },
    ],
  }],
};
export default config;
