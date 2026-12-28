"use server";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import { admin } from "@/lib/admin";
import { inviteCode, randomToken, safeEqual, sha256 } from "@/lib/crypto";
import { addDays, isDate, prettyDate } from "@/lib/dates";
import { q, tx } from "@/lib/db";
import { DEMO } from "@/lib/env";
import { toKg } from "@/lib/health";
import { importHevyFile } from "@/lib/hevy/import";
import { disconnect, syncPlayer } from "@/lib/hevy/sync";
import { cleanPhoto, putPhoto, removePhotos } from "@/lib/photos";
import { checkGoal, RULES, weekOf } from "@/lib/scoring";
import { currentPlayer, supabase, type Me } from "@/lib/session";
import { today } from "@/lib/today";

export type Result = { ok?: string; error?: string; secret?: string } | null;
const text = (f: FormData, k: string) => String(f.get(k) ?? "").trim();
const number = (f: FormData, k: string) => { const v = parseFloat(text(f, k).replace(",", ".")); return Number.isFinite(v) ? v : null; };

async function player(): Promise<Me> {
  const me = await currentPlayer();
  if (!me) redirect("/login");
  return me;
}
const refresh = () => revalidatePath("/", "layout");
/** Entries can be fixed for a week, so nobody rewrites the whole semester at the end. */
function editable(date: string): string | null {
  if (!isDate(date)) return "Pick a date.";
  if (date > today()) return "That date hasn't happened yet.";
  if (date < addDays(today(), -7)) return "You can only add or change the last 7 days.";
  return null;
}

// ---- Accounts ----
export async function logIn(_: Result, f: FormData): Promise<Result> {
  if (DEMO) return { error: "Demo mode: pick a player below." };
  const { error } = await (await supabase()).auth.signInWithPassword({ email: text(f, "email"), password: String(f.get("password") ?? "") });
  if (error) return { error: error.code === "invalid_credentials" ? "That email and password don't match." : "Couldn't log in. Try again in a minute." };
  redirect("/");
}
export async function demoLogIn(f: FormData) {
  if (!DEMO) return;
  (await cookies()).set("demo_player", text(f, "id"), { httpOnly: true, sameSite: "lax" });
  redirect("/");
}
export async function logOut() {
  if (DEMO) (await cookies()).delete("demo_player");
  else await (await supabase()).auth.signOut({ scope: "local" });
  redirect("/login");
}
export async function join(_: Result, f: FormData): Promise<Result> {
  if (DEMO) return { error: "Demo mode: pick a player on the log-in page." };
  const name = text(f, "name"), email = text(f, "email").toLowerCase(), password = String(f.get("password") ?? ""), code = text(f, "code");
  if (!name || name.length > 30) return { error: "Enter a name of up to 30 characters." };
  if (!z.email().safeParse(email).success) return { error: "Enter a valid email." };
  if (password.length < 10) return { error: "Use a password with at least 10 characters." };

  const [found] = await q("select id from groups where invite_code = $1", [code.toUpperCase()]);
  const setup = process.env.SETUP_CODE ?? "";
  const [any] = await q("select 1 from groups limit 1");
  const starting = !found && !any && setup.length >= 12 && safeEqual(code, setup);
  if (!found && !starting) return { error: "That group code isn't right. Ask whoever invited you." };

  const { data, error } = await admin().auth.admin.createUser({ email, password, email_confirm: true });
  if (error || !data.user) return { error: error?.code === "email_exists" ? "That email already has an account. Log in instead." : "Couldn't create the account. Try a different password or try again." };
  try {
    await tx(async (t) => {
      const groupId = found?.id ?? (await t("insert into groups (name, invite_code) values ($1, $2) returning id", ["Semester Showdown", inviteCode()]))[0].id;
      await t("insert into players (id, group_id, display_name, is_owner) values ($1, $2, $3, $4)", [data.user.id, groupId, name, starting]);
      await t("insert into player_private (player_id) values ($1)", [data.user.id]);
    });
  } catch (e) {
    await admin().auth.admin.deleteUser(data.user.id);
    throw e;
  }
  await (await supabase()).auth.signInWithPassword({ email, password });
  redirect("/setup");
}
export async function deleteAccount(_: Result, f: FormData): Promise<Result> {
  const me = await player();
  if (text(f, "confirm").toLowerCase() !== "delete") return { error: 'Type "delete" to confirm.' };
  const photos = await q("select path from photos where player_id = $1", [me.id]);
  await removePhotos(photos.map((p) => p.path));
  await tx(async (t) => {
    if (me.isOwner) await t("update players set is_owner = true where id = (select id from players where group_id = $1 and id <> $2 order by created_at limit 1)", [me.groupId, me.id]);
    await t("delete from players where id = $1", [me.id]);
    await t("delete from groups g where id = $1 and not exists (select 1 from players where group_id = g.id)", [me.groupId]);
  });
  if (!DEMO) { const { error } = await admin().auth.admin.deleteUser(me.id); if (error) throw error; }
  await logOut();
  return null;
}

// ---- Goal and settings ----
export async function saveGoal(_: Result, f: FormData): Promise<Result> {
  const me = await player();
  const firstWeekEnd = addDays(me.group.start, 6), graceEnd = addDays(me.joined, 6);
  const locksAfter = firstWeekEnd > graceEnd ? firstWeekEnd : graceEnd;
  if (me.goalType && today() > locksAfter) return { error: `Goals locked after ${prettyDate(locksAfter)}.` };

  const goalType = text(f, "goalType") === "weight" ? "weight" as const : "strength" as const;
  const unit = text(f, "unit") === "kg" ? "kg" : "lb";
  const targetPct = number(f, "targetPct") ?? 0;
  const weeklyWorkouts = Math.round(number(f, "weeklyWorkouts") ?? 0);
  if (weeklyWorkouts < 1 || weeklyWorkouts > 7) return { error: "Plan between 1 and 7 workouts a week." };
  const entered = number(f, "weight");
  const kg = entered === null ? null : toKg(entered, unit);
  if (kg !== null && (kg < 25 || kg > 400)) return { error: "Check your weight and unit." };
  const heightCm = number(f, "heightCm");
  if (heightCm !== null && (heightCm < 100 || heightCm > 250)) return { error: "Enter your height in centimetres, such as 178." };
  const lifts = [...new Map(f.getAll("lift").map((l) => String(l).trim().slice(0, 80)).filter(Boolean).map((l) => [l.toLowerCase(), l])).values()];
  const problem = checkGoal({ goalType, targetPct, kg, heightCm, liftCount: lifts.length });
  if (problem) return { error: problem };

  await tx(async (t) => {
    await t("update players set goal_type = $2, weekly_workouts = $3 where id = $1", [me.id, goalType, weeklyWorkouts]);
    await t(`insert into player_private (player_id, target_pct, height_cm, unit) values ($1, $2, $3, $4)
      on conflict (player_id) do update set target_pct = excluded.target_pct, height_cm = coalesce(excluded.height_cm, player_private.height_cm), unit = excluded.unit`, [me.id, targetPct, heightCm, unit]);
    if (kg !== null) await t("insert into weigh_ins (player_id, date, kg) values ($1, $2::date, $3) on conflict (player_id, date) do update set kg = excluded.kg, source = 'manual'", [me.id, today(), kg]);
    await t("delete from lifts where player_id = $1", [me.id]);
    if (goalType === "strength") for (const [i, name] of lifts.entries()) {
      const [known] = await t(`select e->>'name' as name, e->>'templateId' as template from workouts, jsonb_array_elements(exercises) e
        where player_id = $1 and lower(e->>'name') = lower($2) limit 1`, [me.id, name]);
      await t("insert into lifts (player_id, name, template_id, position) values ($1, $2, $3, $4)", [me.id, known?.name ?? name, known?.template ?? null, i]);
    }
  });
  refresh();
  if (!me.goalType) redirect("/");
  return { ok: "Goal saved." };
}
export async function saveProfile(_: Result, f: FormData): Promise<Result> {
  const me = await player();
  const name = text(f, "name");
  if (!name || name.length > 30) return { error: "Enter a name of up to 30 characters." };
  await q("update players set display_name = $2, show_weight = $3 where id = $1", [me.id, name, f.get("showWeight") === "on"]);
  await q("update player_private set unit = $2 where player_id = $1", [me.id, text(f, "unit") === "kg" ? "kg" : "lb"]);
  refresh();
  return { ok: "Saved." };
}
export async function newInvite(): Promise<Result> {
  const me = await player();
  if (!me.isOwner) return { error: "Only the group's creator can do that." };
  await q("update groups set invite_code = $2 where id = $1", [me.groupId, inviteCode()]);
  refresh();
  return { ok: "New code ready. The old one no longer works." };
}
export async function usePass(_: Result, f: FormData): Promise<Result> {
  const me = await player();
  const season = { start: me.group.start, end: me.group.end, dailySteps: me.group.dailySteps };
  const now = weekOf(season, today()), week = Number(text(f, "week"));
  if (!now || (week !== now.index && week !== now.index - 1) || week < 1) return { error: "A pass covers this week or last week." };
  const error = await tx(async (t) => {
    await t("select 1 from players where id = $1 for update", [me.id]);
    const used = await t("select week from passes where player_id = $1", [me.id]);
    if (used.some((u) => u.week === week)) return "That week already has a pass.";
    if (used.length >= RULES.passes) return "You've used both passes.";
    await t("insert into passes (player_id, week) values ($1, $2)", [me.id, week]);
  });
  if (error) return { error };
  refresh();
  return { ok: `Week ${week} is covered. Your booster won't drop.` };
}

// ---- Logging ----
export async function logWeight(_: Result, f: FormData): Promise<Result> {
  const me = await player(), date = text(f, "date") || today(), entered = number(f, "weight");
  const bad = editable(date);
  if (bad) return { error: bad };
  const kg = entered === null ? 0 : toKg(entered, me.unit);
  if (kg < 25 || kg > 400) return { error: `Enter your weight in ${me.unit}.` };
  await q("insert into weigh_ins (player_id, date, kg) values ($1, $2::date, $3) on conflict (player_id, date) do update set kg = excluded.kg, source = 'manual'", [me.id, date, kg]);
  refresh();
  return { ok: "Weight saved." };
}
export async function logSteps(_: Result, f: FormData): Promise<Result> {
  const me = await player(), date = text(f, "date") || today(), count = Math.round(Number(text(f, "steps").replace(/[,\s]/g, "") || NaN));
  const bad = editable(date);
  if (bad) return { error: bad };
  if (!(count >= 0 && count <= 150000)) return { error: "Enter a step count, such as 8400." };
  await q("insert into steps (player_id, date, count) values ($1, $2::date, $3) on conflict (player_id, date) do update set count = excluded.count, source = 'manual'", [me.id, date, count]);
  refresh();
  return { ok: "Steps saved." };
}
const manual = z.array(z.object({
  name: z.string().trim().min(1).max(80),
  sets: z.array(z.object({ weight: z.number().min(0).max(1500).nullable(), reps: z.number().int().min(1).max(200) })).min(1).max(30),
})).max(30);
export async function logWorkout(_: Result, f: FormData): Promise<Result> {
  const me = await player(), date = text(f, "date");
  const bad = editable(date);
  if (bad) return { error: bad };
  let parsed;
  try { parsed = manual.safeParse(JSON.parse(text(f, "exercises") || "[]")); } catch { return { error: "Couldn't read the exercises. Try again." }; }
  if (!parsed.success) return { error: "Each exercise needs a name, and each set needs reps." };
  if (!parsed.data.length) return { error: "Add at least one exercise." };
  const exercises = parsed.data.map((e) => ({ name: e.name, templateId: null, sets: e.sets.map((s) => ({ kg: s.weight === null ? null : toKg(s.weight, me.unit), reps: s.reps, type: "normal" })) }));
  await q("insert into workouts (player_id, source, title, date, exercises) values ($1, 'manual', $2, $3::date, ($4::text)::jsonb)", [me.id, text(f, "title").slice(0, 80) || "Workout", date, JSON.stringify(exercises)]);
  refresh();
  redirect("/progress");
}
export async function deleteWorkout(f: FormData) {
  const me = await player();
  await q("delete from workouts where id::text = $1 and player_id = $2 and source = 'manual' and date >= $3::date", [text(f, "id"), me.id, addDays(today(), -7)]);
  refresh();
}

// ---- Photos ----
export async function addPhoto(_: Result, f: FormData): Promise<Result> {
  const me = await player(), file = f.get("photo"), pose = text(f, "pose");
  if (!(file instanceof File) || !file.size) return { error: "Take or choose a photo first." };
  if (file.size > 4_000_000) return { error: "That photo is too big." };
  if (!["front", "side", "back"].includes(pose)) return { error: "Pick a pose." };
  let clean: Buffer;
  try { clean = await cleanPhoto(Buffer.from(await file.arrayBuffer())); } catch { return { error: "That file isn't a photo we can read." }; }
  const path = `${me.id}/${randomUUID()}.jpg`;
  await putPhoto(path, clean);
  await q("insert into photos (player_id, date, pose, path, shared) values ($1, $2::date, $3, $4, $5)", [me.id, today(), pose, path, f.get("shared") === "on"]);
  refresh();
  return { ok: f.get("shared") === "on" ? "Saved and shared with your group." : "Saved. Only you can see it." };
}
export async function sharePhoto(f: FormData) {
  const me = await player();
  await q("update photos set shared = not shared where id::text = $1 and player_id = $2", [text(f, "id"), me.id]);
  refresh();
}
export async function deletePhoto(f: FormData) {
  const me = await player();
  const [p] = await q("select id, path from photos where id::text = $1 and player_id = $2", [text(f, "id"), me.id]);
  if (!p) return;
  await removePhotos([p.path]);
  await q("delete from photos where id = $1", [p.id]);
  refresh();
}

// ---- Connections ----
export async function importHevy(_: Result, f: FormData): Promise<Result> {
  const me = await player(), file = f.get("file");
  if (!(file instanceof File) || !file.size) return { error: "Choose the file you exported from Hevy." };
  if (file.size > 4_000_000) return { error: "That file is too big to be a Hevy export." };
  const result = await importHevyFile(me.id, await file.text());
  if ("ok" in result) refresh();
  return result;
}
export async function syncHevy(): Promise<Result> {
  const me = await player();
  try {
    if ((await syncPlayer(me.id)) === "reconnect") { refresh(); return { error: "Hevy needs you to connect again." }; }
  } catch (e) {
    console.error("Hevy sync failed", e instanceof Error ? e.message : e);
    return { error: "Hevy didn't respond. Try again in a few minutes." };
  }
  refresh();
  return { ok: "Workouts are up to date." };
}
export async function disconnectHevy(): Promise<Result> {
  const me = await player();
  await disconnect(me.id);
  refresh();
  return { ok: "Disconnected, and synced Hevy data was deleted." };
}
export async function checkSteps(): Promise<Result> {
  const me = await player();
  const [r] = await q(`select extract(epoch from now() - h.last_used_at)::int as ago, s.count from health_keys h
    left join steps s on s.player_id = h.player_id and s.date = $2::date where h.player_id = $1`, [me.id, today()]);
  refresh();
  if (!r || r.ago === null) return { error: "Nothing has arrived yet. Run the Shortcut once, then check again." };
  const ago = r.ago < 90 ? "just now" : r.ago < 5400 ? `${Math.round(r.ago / 60)} minutes ago` : r.ago < 129600 ? `${Math.round(r.ago / 3600)} hours ago` : `${Math.round(r.ago / 86400)} days ago`;
  return { ok: `It works. Last received ${ago}.${r.count !== null ? ` Today: ${Number(r.count).toLocaleString("en-CA")} steps.` : ""}` };
}
export async function newHealthKey(): Promise<Result> {
  const me = await player(), key = randomToken();
  await q("insert into health_keys (player_id, key_hash) values ($1, $2) on conflict (player_id) do update set key_hash = excluded.key_hash, last_used_at = null", [me.id, sha256(key)]);
  refresh();
  return { ok: "Copy this now. It won't be shown again.", secret: key };
}
