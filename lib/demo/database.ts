import type { Database } from "../db";
import { addDays, localDate, isDate } from "../dates";
import { localDatabase } from "./pglite";

/** Made-up players and data for previewing the app on your own computer. */
export async function demoDatabase(): Promise<Database> {
  const db = await localDatabase();
  const start = "2027-01-04";
  const now = isDate(process.env.DEMO_TODAY) ? process.env.DEMO_TODAY! : localDate();
  const [g] = await db.q("insert into groups (name, invite_code) values ('Demo group', 'DEMOCODE22') returning id");
  let seed = 7;
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const cast = [
    { name: "Alex", goal: "weight", target: 5, kg: 92, drift: 0.045, walk: 10300, planned: 4, skip: [6] },
    { name: "Sam", goal: "strength", target: 12, kg: 78, drift: 0.13, walk: 9400, planned: 4, skip: [] },
    { name: "Jordan", goal: "strength", target: 25, kg: 70, drift: 0.2, walk: 11200, planned: 3, skip: [4, 5] },
  ];
  const lifts = [["Bench Press (Barbell)", 80], ["Squat (Barbell)", 105], ["Deadlift (Barbell)", 130]] as const;
  for (const c of cast) {
    const [u] = await db.q("insert into auth.users (email) values ($1) returning id", [`${c.name}@example.com`]);
    await db.q("insert into players (id, group_id, display_name, is_owner, goal_type, weekly_workouts, show_weight, created_at) values ($1,$2,$3,$4,$5,$6,$7,'2027-01-02')",
      [u.id, g.id, c.name, c.name === "Alex", c.goal, c.planned, c.name === "Jordan"]);
    await db.q("insert into player_private (player_id, target_pct, height_cm) values ($1,$2,180)", [u.id, c.target]);
    if (c.goal === "strength") for (const [i, [name]] of lifts.entries()) await db.q("insert into lifts (player_id, name, position) values ($1,$2,$3)", [u.id, name, i]);
    for (let i = -14; addDays(start, i) <= now && i < 117; i++) {
      const d = addDays(start, i), week = Math.floor(i / 7) + 1, f = Math.max(0, i) / 116, off = c.skip.includes(week);
      if (i >= 0) await db.q("insert into steps (player_id, date, count, source) values ($1,$2::date,$3,'shortcut')", [u.id, d, Math.round((off ? 5000 : c.walk) * (0.7 + rand() * 0.6))]);
      if (i >= 0 && rand() < (c.goal === "weight" ? 0.8 : 0.3)) await db.q("insert into weigh_ins (player_id, date, kg) values ($1,$2::date,$3)", [u.id, d, c.kg * (1 - (c.goal === "weight" ? c.drift * f * 1.3 : 0)) + (rand() - 0.5)]);
      const day = ((i % 7) + 7) % 7;
      if (!off && [0, 1, 3, 5].slice(0, c.planned).includes(day)) {
        const ex = lifts.map(([name, kg]) => ({ name, templateId: null, sets: [{ kg: 20, reps: 10, type: "warmup" }, ...[8, 6, 5].map((reps) => ({ kg: Math.round(kg * (c.kg / 78) * (1 + c.drift * f) * (0.93 + rand() * 0.05) * 2) / 2 * 0.85, reps, type: "normal" }))] }));
        await db.q("insert into workouts (player_id, source, title, date, minutes, exercises) values ($1,'manual',$2,$3::date,$4,($5::text)::jsonb)", [u.id, ["Push day", "Leg day", "Pull day", "Full body"][[0, 1, 3, 5].indexOf(day)], d, 50 + Math.round(rand() * 30), JSON.stringify(ex)]);
      }
    }
  }
  // Someone who just joined, for trying the goal setup screen.
  const [u] = await db.q("insert into auth.users (email) values ('riley@example.com') returning id");
  await db.q("insert into players (id, group_id, display_name, created_at) values ($1,$2,'Riley',$3::date + interval '12 hours')", [u.id, g.id, now]);
  await db.q("insert into player_private (player_id) values ($1)", [u.id]);
  return db;
}
