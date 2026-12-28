import "server-only";
import { addDays, prettyDate } from "../dates";
import { q, tx } from "../db";
import { RULES } from "../scoring/rules";
import { today } from "../today";
import { readHevyFile } from "./csv";

export type ImportResult = { ok: string } | { error: string };
const some = (n: number, thing: string) => `${n} ${thing}${n === 1 ? "" : "s"}`;

/** Hevy always exports the full history, so each file replaces what earlier files brought in. */
export async function importHevyFile(playerId: string, text: string): Promise<ImportResult> {
  const file = readHevyFile(text);
  if (file.kind === "error") return { error: file.error };
  const [p] = await q(`select g.season_start::text as start, exists (select 1 from hevy_connections where player_id = $1) as connected
    from players p join groups g on g.id = p.group_id where p.id = $1`, [playerId]);
  if (!p) return { error: "Join the game first." };
  if (p.connected) return { error: "Hevy is already connected and syncs on its own." };
  const from = addDays(p.start, -RULES.strengthLookbackDays), now = today();
  const inGame = (x: { date: string }) => x.date >= from && x.date <= now;

  if (file.kind === "weights") {
    const days = new Map(file.weights.filter(inGame).map((w) => [w.date, w]));
    if (!days.size) return { error: `That file has no weigh-ins since ${prettyDate(from)}.` };
    await q(`insert into weigh_ins (player_id, date, kg, source)
      select $1, x.date, x.kg, 'hevy' from jsonb_to_recordset(($2::text)::jsonb) as x(date date, kg double precision)
      on conflict (player_id, date) do update set kg = excluded.kg where weigh_ins.source = 'hevy'`, [playerId, JSON.stringify([...days.values()])]);
    return { ok: `Imported ${some(days.size, "weigh-in")} from Hevy.` };
  }

  const workouts = file.workouts.filter(inGame);
  if (!workouts.length) return { error: `That file has no workouts since ${prettyDate(from)}, when the game starts counting.` };
  const added = await tx(async (t) => {
    const data = JSON.stringify(workouts);
    await t(`delete from workouts where player_id = $1 and external_id like 'csv:%'
      and external_id not in (select x->>'external_id' from jsonb_array_elements(($2::text)::jsonb) x)`, [playerId, data]);
    const rows = await t<{ added: boolean }>(`insert into workouts (player_id, source, external_id, title, date, minutes, exercises)
      select $1, 'hevy', x.external_id, x.title, x.date, x.minutes, x.exercises
      from jsonb_to_recordset(($2::text)::jsonb) as x(external_id text, title text, date date, minutes int, exercises jsonb)
      on conflict (player_id, external_id) do update set title = excluded.title, minutes = excluded.minutes, exercises = excluded.exercises
      returning (xmax = 0) as added`, [playerId, data]);
    return rows.filter((r) => r.added).length;
  });
  const last = workouts.map((w) => w.date).sort().at(-1)!;
  return { ok: `${added ? `Added ${some(added, "new workout")}` : "No new workouts"}. Your latest is from ${prettyDate(last, { weekday: "short", month: "short", day: "numeric" })}.` };
}
