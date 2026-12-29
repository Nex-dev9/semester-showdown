import { addDays, daysBetween } from "../dates";
import { BOOSTER_TOP, RULES } from "./rules";
import { challengeFor, type ChallengeResult } from "./challenges";
import type { Exercise, Lift, PlayerData, Season, Week, Workout } from "./types";
export * from "./types";
export { RULES, BOOSTER_TOP } from "./rules";
export { challengeFor, CHALLENGES } from "./challenges";

export function seasonWeeks(s: Season): Week[] {
  const weeks: Week[] = [];
  for (let start = s.start, index = 1; start <= s.end; start = addDays(start, 7), index++) {
    const full = addDays(start, 6);
    const end = full < s.end ? full : s.end;
    weeks.push({ index, start, end, days: daysBetween(start, end) + 1 });
  }
  return weeks;
}
export const weekOf = (s: Season, date: string) =>
  seasonWeeks(s).find((w) => date >= w.start && date <= w.end) ?? null;
export const stepGoal = (s: Season, w: Week) => s.dailySteps * w.days;
export const workoutGoal = (weekly: number, w: Week) => Math.max(1, Math.ceil((weekly * w.days) / 7));
export const boosterFor = (streak: number) => Math.min(RULES.boosterMax, RULES.boosterStep ** Math.max(0, streak));

export function sumSteps(steps: Record<string, number>, start: string, end: string) {
  let total = 0;
  for (let d = start; d <= end; d = addDays(d, 1)) total += steps[d] ?? 0;
  return total;
}

/** How many steps today keeps this week's total on track. */
export function stepPace(s: Season, w: Week, steps: Record<string, number>, today: string) {
  const goal = stepGoal(s, w);
  const before = today > w.start ? sumSteps(steps, w.start, addDays(today, -1)) : 0;
  const doneToday = steps[today] ?? 0;
  const daysLeft = daysBetween(today, w.end) + 1;
  const todayTarget = Math.ceil(Math.max(0, goal - before) / daysLeft);
  return {
    goal, total: before + doneToday, doneToday, daysLeft, todayTarget,
    todayLeft: Math.max(0, todayTarget - doneToday),
  };
}

/** Epley estimated one-rep max. Warm-ups and sets over 10 reps are too unreliable to count. */
export function estimatedMax(ex: Exercise): number | null {
  let best: number | null = null;
  for (const set of ex.sets) {
    if (set.type === "warmup" || !set.kg || set.kg <= 0 || !set.reps || set.reps < 1 || set.reps > 10) continue;
    const e = set.reps === 1 ? set.kg : set.kg * (1 + set.reps / 30);
    if (best === null || e > best) best = e;
  }
  return best;
}
export const matchesLift = (ex: Exercise, lift: Lift) =>
  !!(lift.templateId && ex.templateId && lift.templateId === ex.templateId) ||
  ex.name.trim().toLowerCase() === lift.name.trim().toLowerCase();

export function liftHistory(workouts: Workout[], lift: Lift) {
  const byDate = new Map<string, number>();
  for (const w of workouts) for (const ex of w.exercises) {
    if (!matchesLift(ex, lift)) continue;
    const e = estimatedMax(ex);
    if (e !== null) byDate.set(w.date, Math.max(e, byDate.get(w.date) ?? 0));
  }
  return [...byDate].map(([date, max]) => ({ date, max })).sort((a, b) => a.date.localeCompare(b.date));
}

const mean = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);

export function weightBaseline(weighIns: PlayerData["weighIns"], s: Season): number | null {
  const within = (a: string, b: string) => weighIns.filter((w) => w.date >= a && w.date <= b).map((w) => w.kg);
  const firstWeek = mean(within(s.start, addDays(s.start, 6)));
  if (firstWeek !== null) return firstWeek;
  const pre = mean(within(addDays(s.start, -7), addDays(s.start, -1)));
  if (pre !== null) return pre;
  const first = weighIns.map((w) => w.date).filter((d) => d >= s.start).sort()[0];
  return first ? mean(within(first, addDays(first, 6))) : null;
}
/** Average of the last 7 days, so one salty dinner doesn't move the score. */
export function weightTrend(weighIns: PlayerData["weighIns"], date: string): number | null {
  const from = addDays(date, -6);
  return mean(weighIns.filter((w) => w.date >= from && w.date <= date).map((w) => w.kg));
}

export function liftBaseline(history: { date: string; max: number }[], s: Season): number | null {
  const from = addDays(s.start, -RULES.strengthLookbackDays);
  const until = addDays(s.start, 6);
  const early = history.filter((h) => h.date >= from && h.date <= until);
  if (early.length) return Math.max(...early.map((h) => h.max));
  return history.find((h) => h.date > until)?.max ?? null;
}
export function strengthGain(p: PlayerData, s: Season, date: string): number | null {
  if (!p.lifts.length) return null;
  let any = false;
  const gains = p.lifts.map((lift) => {
    const history = liftHistory(p.workouts, lift).filter((h) => h.date <= date);
    const base = liftBaseline(history, s);
    if (!base) return 0;
    any = true;
    const best = Math.max(...history.filter((h) => h.date >= s.start).map((h) => h.max), 0);
    return Math.max(0, (best / base - 1) * 100);
  });
  return any ? mean(gains) : null;
}

/** Raw % change toward the goal on a date (null = not enough data yet). */
export function goalChange(p: PlayerData, s: Season, date: string): number | null {
  if (p.goalType === "strength") return strengthGain(p, s, date);
  if (p.goalType !== "weight") return null;
  const base = weightBaseline(p.weighIns.filter((w) => w.date <= date), s);
  const trend = weightTrend(p.weighIns, date);
  return base === null || trend === null ? null : ((base - trend) / base) * 100;
}

export type WeekScore = {
  week: Week; status: "done" | "current" | "upcoming";
  goalPoints: number; workoutPoints: number; stepPoints: number; challengePoints: number;
  workoutsDone: number; workoutsPlanned: number; steps: number; stepGoal: number;
  challenge: ChallengeResult; good: boolean; pass: boolean;
  streak: number; booster: number; base: number; total: number;
};
export type PlayerScore = {
  weeks: WeekScore[]; total: number; goalPointsBanked: number;
  booster: number; streak: number; change: number | null;
};

export function scorePlayer(p: PlayerData, s: Season, today: string): PlayerScore {
  let banked = 0, streak = 0, total = 0;
  const weeks: WeekScore[] = [];
  for (const week of seasonWeeks(s)) {
    if (week.start > today) break;
    const asOf = today < week.end ? today : week.end;
    const status = today > week.end ? "done" : "current";

    // Goal: only ground beyond the previous best counts, released gradually.
    let earned = 0;
    let change = goalChange(p, s, asOf);
    if (change !== null && p.targetPct) {
      if (p.goalType === "weight") change = Math.min(change, RULES.maxWeeklyLossPct * week.index);
      const reached = Math.min(1, Math.max(0, change / p.targetPct)) * RULES.goalPointsTotal;
      earned = Math.min(RULES.goalPointsWeeklyMax, Math.max(0, reached - banked));
      banked += earned;
    }

    const workoutsDone = new Set(p.workouts.filter((w) => w.date >= week.start && w.date <= asOf).map((w) => w.date)).size;
    const workoutsPlanned = workoutGoal(p.weeklyWorkouts, week);
    const steps = sumSteps(p.steps, week.start, asOf);
    const goal = stepGoal(s, week);
    const workoutPoints = RULES.workoutPoints * Math.min(1, workoutsDone / workoutsPlanned);
    const stepPoints = RULES.stepPoints * Math.min(1, steps / goal);
    const challenge = challengeFor(week, p, s, asOf);
    const challengePoints = challenge.done ? RULES.challengePoints : 0;

    const good = workoutsDone >= workoutsPlanned && steps >= goal * RULES.goodWeekStepShare;
    const pass = p.passes.includes(week.index);
    if (good) streak = Math.min(BOOSTER_TOP, streak + 1);
    else if (!pass && status === "done") streak = Math.max(0, streak - RULES.boosterMissPenalty);

    const booster = boosterFor(streak);
    const base = earned + workoutPoints + stepPoints + challengePoints;
    total += base * booster;
    weeks.push({
      week, status, goalPoints: earned, workoutPoints, stepPoints, challengePoints, workoutsDone, workoutsPlanned,
      steps, stepGoal: goal, challenge, good, pass, streak, booster, base, total: base * booster,
    });
  }
  return { weeks, total, goalPointsBanked: banked, booster: boosterFor(streak), streak, change: goalChange(p, s, today) };
}

export function checkGoal(g: { goalType: "weight" | "strength"; targetPct: number; kg?: number | null; heightCm?: number | null; liftCount?: number }): string | null {
  const r = RULES[g.goalType];
  if (!(g.targetPct >= r.min && g.targetPct <= r.max)) return `Pick a target between ${r.min}% and ${r.max}%.`;
  if (g.goalType === "strength") {
    const n = g.liftCount ?? 0;
    return n < RULES.lifts.min || n > RULES.lifts.max ? `Pick ${RULES.lifts.min} to ${RULES.lifts.max} lifts.` : null;
  }
  if (!g.kg || !g.heightCm) return "Weight goals need your current weight and height.";
  const bmi = (g.kg * (1 - g.targetPct / 100)) / (g.heightCm / 100) ** 2;
  return bmi < RULES.minHealthyBmi
    ? "That target would put you below a healthy weight for your height. Choose a smaller target or switch to a strength goal."
    : null;
}
