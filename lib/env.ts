import "server-only";
/** Demo mode runs on this computer with made-up players. It can never switch on in a Vercel deployment. */
export const DEMO = process.env.LOCAL_DEMO === "1" && !process.env.VERCEL;

export function env(name: string): string {
  const v = process.env[name];
  if (!v) throw new Error(`Missing environment variable ${name}. See README.md.`);
  return v;
}
export const appUrl = () => (DEMO ? process.env.APP_URL ?? "http://localhost:3000" : env("APP_URL")).replace(/\/$/, "");
export const hevyReady = () => !!(process.env.HEVY_CLIENT_ID && process.env.HEVY_CLIENT_SECRET && process.env.TOKEN_KEY);
