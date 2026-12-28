import "server-only";
import { q } from "./db";
import type { Me } from "./session";

export async function goalFormData(me: Me) {
  const [lifts, known, [last]] = await Promise.all([
    q<{ name: string }>("select name from lifts where player_id = $1 order by position", [me.id]),
    q<{ name: string }>("select e->>'name' as name from workouts, jsonb_array_elements(exercises) e where player_id = $1 group by 1 order by count(*) desc limit 60", [me.id]),
    q<{ kg: number }>("select kg from weigh_ins where player_id = $1 order by date desc limit 1", [me.id]),
  ]);
  return {
    goalType: me.goalType, targetPct: me.targetPct, heightCm: me.heightCm, unit: me.unit, weeklyWorkouts: me.weeklyWorkouts,
    lifts: lifts.map((l) => l.name), known: known.map((k) => k.name), kg: last?.kg ?? null,
  };
}
