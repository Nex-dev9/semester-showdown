import { after } from "next/server";
import { z } from "zod";
import { hevySignature, safeEqual } from "@/lib/crypto";
import { syncOne } from "@/lib/hevy/sync";

const event = z.object({ type: z.string(), workoutId: z.string(), userId: z.string() });
export async function POST(req: Request) {
  const secret = process.env.HEVY_CLIENT_SECRET;
  if (!secret) return new Response("Not set up", { status: 503 });
  const raw = await req.text();
  if (!safeEqual(req.headers.get("hevy-signature") ?? "", hevySignature(raw, secret))) return new Response("Bad signature", { status: 401 });
  let body: unknown;
  try { body = JSON.parse(raw); } catch { return new Response("Bad JSON", { status: 400 }); }
  const e = event.safeParse(body);
  // Hevy wants an answer within 5 seconds, so fetch the workout afterwards. If that fails, the next sync picks it up.
  if (e.success && e.data.type === "workout.created") after(async () => {
    try { await syncOne(e.data.userId, e.data.workoutId); } catch (err) { console.error("Hevy alert failed", err instanceof Error ? err.message : err); }
  });
  return new Response("ok");
}
