import "server-only";
import { redirect } from "next/navigation";
import { cache } from "react";
import { addDays } from "./dates";
import { q } from "./db";
import { estimatedMax, RULES, scorePlayer, sumSteps, weightTrend, weekOf, type PlayerData, type PlayerScore, type Season, type Workout } from "./scoring";
import { currentUserId, ME_COLUMNS, toMe, type Me } from "./session";
import { today } from "./today";

/** What the rest of the group may see about a player: points only, plus weight if they share it. */
export type Entry = {
  id: string; name: string; isYou: boolean; goalType: "weight" | "strength" | null; total: number; booster: number; streak: number;
  weeks: { index: number; status: string; goal: number; workouts: number; steps: number; challenge: number; booster: number; total: number; good: boolean; pass: boolean }[];
  sharedWeightKg: number | null;
};
export type FeedItem = { key: string; date: string; who: string; kind: "record" | "trophy" | "week" | "photo"; text: string; photoId?: string };
export type Game = {
  date: string; season: Season; phase: "before" | "on" | "over"; board: Entry[]; groupSteps: number; feed: FeedItem[];
  mine: { data: PlayerData; score: PlayerScore; workouts: LoggedWorkout[] };
  me: Me; hevyStale: boolean;
  /** Hours since the steps Shortcut last ran, or null if it never has. */
  stepsAge: number | null;
};
export type LoggedWorkout = Workout & { id: string; title: string; minutes: number | null; source: string };

const group = <T extends { player_id: string }>(rows: T[]) => {
  const m = new Map<string, T[]>();
  for (const r of rows) m.set(r.player_id, [...(m.get(r.player_id) ?? []), r]);
  return (id: string) => m.get(id) ?? [];
};

/** Everything a screen needs in a single trip to the database, which is what keeps tabs quick. */
const EVERYTHING = `
  with me as (select * from players where id::text = $1),
    crew as (select p.*, v.target_pct from players p left join player_private v on v.player_id = p.id where p.group_id = (select group_id from me))
  select
    (select row_to_json(m) from (select ${ME_COLUMNS} where p.id::text = $1) m) as me,
    (select json_agg(c order by c.created_at) from crew c) as players,
    (select json_agg(json_build_object('player_id', player_id, 'name', name, 'template_id', template_id) order by position) from lifts where player_id in (select id from crew)) as lifts,
    (select json_agg(json_build_object('player_id', player_id, 'date', date, 'kg', kg) order by date) from weigh_ins where player_id in (select id from crew)) as weighs,
    (select json_agg(json_build_object('player_id', w.player_id, 'date', w.date, 'exercises', w.exercises, 'id', w.id,
        'title', case when w.player_id::text = $1 then w.title end, 'minutes', w.minutes, 'source', w.source) order by w.date, w.id)
      from workouts w join crew c on c.id = w.player_id join groups g on g.id = c.group_id where w.date >= g.season_start - $2::int) as workouts,
    (select json_agg(json_build_object('player_id', player_id, 'date', date, 'count', count)) from steps where player_id in (select id from crew)) as steps,
    (select json_agg(json_build_object('player_id', player_id, 'week', week)) from passes where player_id in (select id from crew)) as passes,
    (select json_agg(json_build_object('player_id', player_id, 'id', id, 'date', date)) from photos where shared and player_id in (select id from crew)) as photos,
    exists (select 1 from hevy_connections where player_id::text = $1 and not needs_reconnect
      and (synced_at is null or synced_at < now() - interval '15 minutes')) as hevy_stale,
    (select extract(epoch from now() - last_used_at)::float / 3600 from health_keys where player_id::text = $1) as steps_age`;
type Raw = {
  me: Parameters<typeof toMe>[0] | null; hevy_stale: boolean; steps_age: number | null;
  players: { id: string; display_name: string; goal_type: "weight" | "strength" | null; weekly_workouts: number; show_weight: boolean; target_pct: number | null }[] | null;
  lifts: { player_id: string; name: string; template_id: string | null }[] | null;
  weighs: { player_id: string; date: string; kg: number }[] | null;
  workouts: ({ player_id: string } & LoggedWorkout)[] | null;
  steps: { player_id: string; date: string; count: number }[] | null;
  passes: { player_id: string; week: number }[] | null;
  photos: { player_id: string; id: string; date: string }[] | null;
};

/** For pages: sends people without an account to log in, and people without a goal to set one. */
export async function requireGame(): Promise<Game> {
  const id = await currentUserId();
  const game = id ? await loadGame(id) : null;
  if (!game) redirect("/login");
  if (!game.me.goalType) redirect("/setup");
  return game;
}
export const loadGame = cache(async (userId: string): Promise<Game | null> => {
  const [raw] = await q<Raw>(EVERYTHING, [userId, RULES.strengthLookbackDays]);
  if (!raw?.me) return null;
  const me = toMe(raw.me);
  const date = today();
  const season: Season = { start: me.group.start, end: me.group.end, dailySteps: me.group.dailySteps };
  const { players, lifts, weighs, workouts, steps, passes, photos } = Object.fromEntries(
    Object.entries(raw).map(([k, v]) => [k, v ?? []])) as { [K in Exclude<keyof Raw, "me" | "hevy_stale" | "steps_age">]: NonNullable<Raw[K]> };
  const [L, W, X, S, P, F] = [group(lifts), group(weighs), group(workouts), group(steps), group(passes), group(photos)];

  const all = players.map((p) => {
    const data: PlayerData = {
      goalType: p.goal_type, targetPct: p.target_pct, weeklyWorkouts: p.weekly_workouts,
      weighIns: W(p.id), workouts: X(p.id), steps: Object.fromEntries(S(p.id).map((s) => [s.date, s.count])),
      lifts: L(p.id).map((l) => ({ name: l.name, templateId: l.template_id })), passes: P(p.id).map((x) => x.week),
    };
    return { p, data, score: scorePlayer(data, season, date) };
  });

  const board: Entry[] = all.map(({ p, data, score }) => ({
    id: p.id, name: p.display_name, isYou: p.id === me.id, goalType: p.goal_type, total: score.total, booster: score.booster, streak: score.streak,
    weeks: score.weeks.map((w) => ({
      index: w.week.index, status: w.status, goal: w.goalPoints, workouts: w.workoutPoints, steps: w.stepPoints,
      challenge: w.challengePoints, booster: w.booster, total: w.total, good: w.good, pass: w.pass,
    })),
    sharedWeightKg: p.show_weight ? weightTrend(data.weighIns, date) : null,
  })).sort((a, b) => b.total - a.total || a.name.localeCompare(b.name));

  const feed: FeedItem[] = all.flatMap(({ p, data, score }) => [
    ...records(p, data, season), ...trophies(p, data, score, season, date),
    ...F(p.id).map((f): FeedItem => ({ key: f.id, date: f.date, who: p.display_name, kind: "photo", text: "shared a progress photo", photoId: f.id })),
  ]);
  const doneWeeks = all[0]?.score.weeks.filter((w) => w.status === "done") ?? [];
  if (all.length > 1) for (const { week } of doneWeeks) {
    const [top] = [...board].sort((a, b) => (b.weeks[week.index - 1]?.total ?? 0) - (a.weeks[week.index - 1]?.total ?? 0));
    const pts = top.weeks[week.index - 1]?.total ?? 0;
    if (pts > 0) feed.push({ key: `week-${week.index}`, date: week.end, who: top.name, kind: "week", text: `won week ${week.index} with ${Math.round(pts)} points` });
  }
  feed.sort((a, b) => b.date.localeCompare(a.date) || a.key.localeCompare(b.key));

  const mine = all.find((x) => x.p.id === me.id)!;
  return {
    date, season, phase: date < season.start ? "before" : date > season.end ? "over" : "on", board, feed: feed.slice(0, 60),
    groupSteps: all.reduce((n, x) => n + sumSteps(x.data.steps, season.start, date < season.end ? date : season.end), 0),
    mine: { data: mine.data, score: mine.score, workouts: X(me.id) }, me, hevyStale: raw.hevy_stale, stepsAge: raw.steps_age,
  };
});

/** Records name the exercise but never the weight lifted. */
function records(p: { id: string; display_name: string }, data: PlayerData, s: Season): FeedItem[] {
  const best = new Map<string, { max: number; days: number }>();
  const items: FeedItem[] = [];
  const byDay = new Map<string, Workout["exercises"]>();
  for (const w of data.workouts) byDay.set(w.date, [...(byDay.get(w.date) ?? []), ...w.exercises]);
  for (const [date, exercises] of byDay) {
    const today = new Map<string, number>();
    for (const ex of exercises) { const e = estimatedMax(ex); if (e) today.set(ex.name, Math.max(e, today.get(ex.name) ?? 0)); }
    const beaten: string[] = [];
    for (const [name, max] of today) {
      const prev = best.get(name);
      // Three sessions of history first, so trying a new exercise isn't an instant record.
      if (prev && prev.days >= 3 && max > prev.max + 0.01 && date >= s.start) beaten.push(name);
      best.set(name, { max: Math.max(max, prev?.max ?? 0), days: (prev?.days ?? 0) + 1 });
    }
    if (beaten.length) items.push({ key: `pr-${p.id}-${date}`, date, who: p.display_name, kind: "record", text: `set a personal record on ${new Intl.ListFormat("en").format(beaten.slice(0, 3))}` });
  }
  return items;
}
function trophies(p: { id: string; display_name: string }, data: PlayerData, score: PlayerScore, s: Season, date: string): FeedItem[] {
  const out: FeedItem[] = [];
  const add = (id: string, at: string, text: string) => out.push({ key: `t-${id}-${p.id}`, date: at, who: p.display_name, kind: "trophy", text });
  let banked = 0, run = 0;
  const seen = new Set<string>();
  const once = (id: string, at: string, text: string) => { if (!seen.has(id)) { seen.add(id); add(id, at, text); } };
  for (const w of score.weeks) {
    const at = w.week.end < date ? w.week.end : date;
    banked += w.goalPoints;
    run = w.good ? run + 1 : w.pass || w.status === "current" ? run : 0;
    for (const share of [25, 50, 75, 100]) if (banked >= share * 10 - 0.01) once(`goal${share}`, at, share === 100 ? "reached their semester goal" : `is ${share}% of the way to their goal`);
    if (run >= 4) once("run4", at, "put together four good weeks in a row");
    if (w.booster >= RULES.boosterMax) once("boost", at, "maxed out the 1.5x booster");
    if (w.steps >= 100000) once("100k", at, "walked 100,000 steps in one week");
  }
  return out;
}

/** The end-of-week summary: shown on Sunday for this week, and Monday to Tuesday for the last one. */
export function recap(game: Game) {
  const { weeks } = game.mine.score;
  const current = weekOf(game.season, game.date);
  const target = current && game.date === current.end ? current.index
    : current && game.date <= addDays(current.start, 1) ? current.index - 1
    : game.phase === "over" ? weeks.length : 0;
  const w = weeks[target - 1];
  if (!w) return null;
  const gaps = [
    { missing: RULES.workoutPoints - w.workoutPoints, tip: `Get all ${w.workoutsPlanned} workouts in. You did ${w.workoutsDone}.` },
    { missing: RULES.stepPoints - w.stepPoints, tip: `Spread your steps out earlier. You finished at ${Math.round((w.steps / w.stepGoal) * 100)}% of the goal.` },
    { missing: w.week.index > 1 ? 1000 / 16 - w.goalPoints : 0, tip: game.mine.data.goalType === "weight" ? "Weigh in most mornings and keep meals steady, since your goal pace slipped." : "Push one of your chosen lifts, since your goal pace slipped." },
  ].sort((a, b) => b.missing - a.missing);
  const rank = [...game.board].sort((a, b) => (b.weeks[target - 1]?.total ?? 0) - (a.weeks[target - 1]?.total ?? 0)).findIndex((e) => e.isYou) + 1;
  return { week: w, rank, of: game.board.length, focus: gaps[0].missing > 1 ? gaps[0].tip : "You hit everything. Do the same again." };
}
