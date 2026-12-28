import { safeEqual } from "@/lib/crypto";
import { q } from "@/lib/db";
import { syncPlayer } from "@/lib/hevy/sync";

export const maxDuration = 60;
/** Daily catch-up for anything an alert missed. It also keeps the free Supabase project from pausing. */
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || !safeEqual(req.headers.get("authorization") ?? "", `Bearer ${secret}`)) return new Response("No", { status: 401 });
  const players = await q("select player_id from hevy_connections where not needs_reconnect");
  const results = await Promise.allSettled(players.map((p) => syncPlayer(p.player_id)));
  const failed = results.filter((r) => r.status === "rejected").length;
  return Response.json({ synced: results.length - failed, failed }, { status: failed ? 500 : 200 });
}
