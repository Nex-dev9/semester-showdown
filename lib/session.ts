import "server-only";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { q, type Row } from "./db";
import { DEMO, env } from "./env";

export async function supabase() {
  const jar = await cookies();
  return createServerClient(env("SUPABASE_URL"), env("SUPABASE_PUBLISHABLE_KEY"), {
    cookies: {
      getAll: () => jar.getAll(),
      setAll: (all) => {
        // Pages can't set cookies; proxy.ts refreshes them there instead.
        try { all.forEach(({ name, value, options }) => jar.set(name, value, options)); } catch {}
      },
    },
  });
}
export const currentUserId = cache(async (): Promise<string | null> => {
  if (DEMO) return (await cookies()).get("demo_player")?.value ?? null;
  const { data } = await (await supabase()).auth.getClaims();
  return data?.claims.sub ?? null;
});

export type Me = {
  id: string; groupId: string; name: string; isOwner: boolean; goalType: "weight" | "strength" | null; weeklyWorkouts: number;
  showWeight: boolean; joined: string; targetPct: number | null; heightCm: number | null; unit: "lb" | "kg";
  group: { name: string; inviteCode: string; start: string; end: string; dailySteps: number };
};
export const ME_COLUMNS = `p.id, p.group_id, p.display_name, p.is_owner, p.goal_type, p.weekly_workouts, p.show_weight,
  (p.created_at at time zone 'Etc/GMT+6')::date::text as joined, v.target_pct, v.height_cm, v.unit, g.name as group_name,
  g.invite_code, g.season_start::text as s_start, g.season_end::text as s_end, g.daily_steps
  from players p join groups g on g.id = p.group_id left join player_private v on v.player_id = p.id`;
export const toMe = (r: Row): Me => ({
  id: r.id, groupId: r.group_id, name: r.display_name, isOwner: r.is_owner, goalType: r.goal_type,
  weeklyWorkouts: r.weekly_workouts, showWeight: r.show_weight, joined: r.joined, targetPct: r.target_pct,
  heightCm: r.height_cm, unit: r.unit ?? "lb",
  group: { name: r.group_name, inviteCode: r.invite_code, start: r.s_start, end: r.s_end, dailySteps: r.daily_steps },
});
export const currentPlayer = cache(async (): Promise<Me | null> => {
  const id = await currentUserId();
  if (!id) return null;
  const [r] = await q(`select ${ME_COLUMNS} where p.id::text = $1`, [id]);
  return r ? toMe(r) : null;
});
/** For pages: sends people without an account to log in, and people without a goal to set one. */
export async function requirePlayer(opts: { goal?: boolean } = { goal: true }): Promise<Me> {
  const me = await currentPlayer();
  if (!me) redirect("/login");
  if (opts.goal && !me.goalType) redirect("/setup");
  return me;
}
