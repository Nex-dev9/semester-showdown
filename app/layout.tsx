import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import "./globals.css";

const archivo = localFont({ src: "./archivo.woff2", weight: "100 900", variable: "--font", display: "swap" });
export const metadata: Metadata = {
  title: "Semester Showdown", description: "A semester-long workout game for you and your friends.",
  appleWebApp: { capable: true, title: "Showdown", statusBarStyle: "default" }, robots: { index: false },
};
export const viewport: Viewport = {
  width: "device-width", initialScale: 1, viewportFit: "cover",
  themeColor: [{ media: "(prefers-color-scheme: light)", color: "#ffffff" }, { media: "(prefers-color-scheme: dark)", color: "#0d1316" }],
};
export default function Root({ children }: { children: React.ReactNode }) {
  return <html lang="en-CA" className={archivo.variable}><body>{children}</body></html>;
}
