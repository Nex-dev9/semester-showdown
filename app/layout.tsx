import type { Metadata, Viewport } from "next";
import "@fontsource-variable/archivo/wdth.css";
import "./globals.css";

export const metadata: Metadata = {
  title: "Semester Showdown", description: "A semester-long workout game for you and your friends.",
  appleWebApp: { capable: true, title: "Showdown", statusBarStyle: "default" }, robots: { index: false },
};
export const viewport: Viewport = {
  width: "device-width", initialScale: 1, viewportFit: "cover",
  themeColor: [{ media: "(prefers-color-scheme: light)", color: "#e9eff1" }, { media: "(prefers-color-scheme: dark)", color: "#0b1418" }],
};
export default function Root({ children }: { children: React.ReactNode }) {
  return <html lang="en-CA"><body>{children}</body></html>;
}
