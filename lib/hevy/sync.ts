import "server-only";
import { seal, unseal } from "../crypto";
import { addDays, isDate, localDate } from "../dates";
import { q, tx } from "../db";
import { RULES } from "../scoring/rules";
import * as hevy from "./client";

const MAX_PAGES = 60;

/** Hevy's refresh tokens work once, so the row lock stops two requests spending the same one. */
export async function accessToken(playerId: string): Promise<string | null> {
  return tx(async (t) => {
    const [c] = await t("select access_token, refresh_token, expires_at, needs_reconnect from hevy_connections where player_id = $1 for update", [playerId]);
    if (!c || c.needs_reconnect) return null;
    if (new Date(c.expires_at).getTime() > Date.now() + 60_000) return unseal(c.access_token);
    try {
      const n = await hevy.refreshTokens(unseal(c.refresh_token));
      await t("update hevy_connections set access_token = $2, refresh_token = $3, expires_at = $4::timestamptz where player_id = $1",
        [playerId, seal(n.access_token), seal(n.refresh_token), new Date(Date.now() + n.expires_in * 1000).toISOString()]);
      return n.access_token;
    } catch (e) {
      if (e instanceof hevy.HevyError && (e.status === 400 || e.status === 401)) {
        await t("update hevy_connections set needs_reconnect = true where player_id = $1", [playerId]);
        return null;
      }
      throw e;
    }
  });
}

export async function saveConnection(playerId: string, c: Awaited<ReturnType<typeof hevy.exchangeCode>>) {
  const [taken] = await q("select 1 from hevy_connections where hevy_user_id = $1 and player_id <> $2", [c.user_id, playerId]);
  if (taken) return false;
  // Switching to a different Hevy account must not leave the old account's workouts behind.
  await q("delete from workouts where player_id = $1 and source = 'hevy' and exists (select 1 from hevy_connections where player_id = $1 and hevy_user_id <> $2)", [playerId, c.user_id]);
  // Automatic sync takes over from anything brought in by file.
  await q("delete from workouts where player_id = $1 and external_id like 'csv:%'", [playerId]);
  await q(`insert into hevy_connections (player_id, hevy_user_id, username, access_token, refresh_token, expires_at)
    values ($1, $2, $3, $4, $5, $6::timestamptz)
    on conflict (player_id) do update set hevy_user_id = excluded.hevy_user_id, username = excluded.username,
      access_token = excluded.access_token, refresh_token = excluded.refresh_token, expires_at = excluded.expires_at,
      synced_at = null, needs_reconnect = false`,
    [playerId, c.user_id, c.username ?? null, seal(c.access_token), seal(c.refresh_token), new Date(Date.now() + c.expires_in * 1000).toISOString()]);
  return true;
}

export async function saveWorkout(playerId: string, w: hevy.HevyWorkout) {
  const minutes = w.end_time ? Math.round((Date.parse(w.end_time) - Date.parse(w.start_time)) / 60000) : null;
  const exercises = w.exercises.map((e) => ({
    name: e.title, templateId: e.exercise_template_id ?? null,
    sets: e.sets.map((s) => ({ kg: s.weight_kg ?? null, reps: s.reps ?? null, type: s.type ?? "normal" })),
  }));
  await q(`insert into workouts (player_id, source, external_id, title, date, minutes, exercises)
    values ($1, 'hevy', $2, $3, $4::date, $5, ($6::text)::jsonb)
    on conflict (player_id, external_id) do update set title = excluded.title, date = excluded.date,
      minutes = excluded.minutes, exercises = excluded.exercises`,
    [playerId, w.id, w.title || "Workout", localDate(w.start_time), minutes !== null && minutes >= 0 ? minutes : null, JSON.stringify(exercises)]);
}

export async function syncPlayer(playerId: string): Promise<"ok" | "reconnect"> {
  const [info] = await q(`select c.synced_at, g.season_start::text as start from hevy_connections c
    join players p on p.id = c.player_id join groups g on g.id = p.group_id where c.player_id = $1`, [playerId]);
  if (!info) return "reconnect";
  const token = await accessToken(playerId);
  if (!token) return "reconnect";
  const startedAt = new Date().toISOString();
  const from = addDays(info.start, -RULES.strengthLookbackDays);

  if (!info.synced_at) {
    for (let p = 1; p <= MAX_PAGES; p++) {
      const r = await hevy.getWorkouts(token, p);
      for (const w of r.workouts) if (localDate(w.start_time) >= from) await saveWorkout(playerId, w);
      if (p >= r.page_count || !r.workouts.length || r.workouts.every((w) => localDate(w.start_time) < from)) break;
    }
  } else {
    // Overlap by an hour so clock differences can't skip a workout. Newest event per workout wins.
    const since = new Date(new Date(info.synced_at).getTime() - 3_600_000).toISOString();
    const seen = new Set<string>();
    for (let p = 1; p <= MAX_PAGES; p++) {
      const r = await hevy.getEvents(token, since, p);
      for (const e of r.events) {
        const id = e.type === "updated" ? e.workout.id : e.id;
        if (seen.has(id)) continue;
        seen.add(id);
        if (e.type === "deleted") await q("delete from workouts where player_id = $1 and external_id = $2", [playerId, id]);
        else if (localDate(e.workout.start_time) >= from) await saveWorkout(playerId, e.workout);
      }
      if (p >= r.page_count || !r.events.length) break;
    }
  }
  await syncMeasurements(playerId, token, from);
  await q("update hevy_connections set synced_at = $2::timestamptz where player_id = $1", [playerId, startedAt]);
  return "ok";
}

async function syncMeasurements(playerId: string, token: string, from: string) {
  try {
    // The spec doesn't promise an order, so read every page (one entry per weigh-in day).
    for (let p = 1; p <= MAX_PAGES; p++) {
      const r = await hevy.getMeasurements(token, p);
      for (const m of r.body_measurements) {
        const date = m.date.slice(0, 10);
        if (!isDate(date) || date < from || !m.weight_kg || m.weight_kg < 25 || m.weight_kg > 400) continue;
        await q(`insert into weigh_ins (player_id, date, kg, source) values ($1, $2::date, $3, 'hevy')
          on conflict (player_id, date) do update set kg = excluded.kg where weigh_ins.source = 'hevy'`, [playerId, date, m.weight_kg]);
      }
      if (p >= r.page_count || !r.body_measurements.length) break;
    }
  } catch (e) {
    // Weight is optional: a player may not have granted it, or Hevy may have none.
    if (!(e instanceof hevy.HevyError) || ![403, 404].includes(e.status)) throw e;
  }
}

export async function syncOne(hevyUserId: string, workoutId: string) {
  const [c] = await q("select player_id from hevy_connections where hevy_user_id = $1", [hevyUserId]);
  if (!c) return;
  const token = await accessToken(c.player_id);
  if (token) await saveWorkout(c.player_id, await hevy.getWorkout(token, workoutId));
}

export async function disconnect(playerId: string) {
  await q("delete from workouts where player_id = $1 and source = 'hevy'", [playerId]);
  await q("delete from weigh_ins where player_id = $1 and source = 'hevy'", [playerId]);
  await q("delete from hevy_connections where player_id = $1", [playerId]);
}
