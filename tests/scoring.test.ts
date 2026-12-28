import { describe, expect, it } from "vitest";
import { addDays, localDate } from "../lib/dates";
import { BOOSTER_TOP, checkGoal, estimatedMax, scorePlayer, seasonWeeks, stepPace, type PlayerData } from "../lib/scoring";
import { quest } from "../lib/scoring/quest";

const S = { start: "2027-01-04", end: "2027-04-30", dailySteps: 10000 };
const blank = (o: Partial<PlayerData> = {}): PlayerData => ({
  goalType: null, targetPct: null, weeklyWorkouts: 3, weighIns: [], lifts: [], workouts: [], steps: {}, passes: [], ...o,
});
const allDays = Array.from({ length: 117 }, (_, i) => addDays(S.start, i));
const steps = (skipWeeks: number[] = [], n = 10000) =>
  Object.fromEntries(allDays.map((d, i) => [d, skipWeeks.includes(Math.floor(i / 7) + 1) ? 0 : n]));
const trainDays = (skip: number[] = []) => allDays.filter((_, i) => [0, 1, 4].includes(i % 7) && !skip.includes(Math.floor(i / 7) + 1));
const wo = (date: string, kg = 0, name = "Bench") => ({ date, exercises: kg ? [{ name, sets: [{ kg, reps: 1 }] }] : [] });
const LIFTS = ["Bench", "Squat", "Row"].map((name) => ({ name }));
const consistent = (o: Partial<PlayerData> = {}, skip: number[] = []) => blank({ steps: steps(skip), workouts: trainDays(skip).map((d) => wo(d)), ...o });

describe("season", () => {
  it("is 16 full weeks plus a 5-day week", () => {
    const w = seasonWeeks(S);
    expect(w).toHaveLength(17);
    expect(w[15].days).toBe(7);
    expect(w[16]).toMatchObject({ start: "2027-04-26", end: "2027-04-30", days: 5 });
  });
  it("uses Calgary's year-round UTC-6 and is unaffected by the old clock change", () => {
    expect(seasonWeeks(S)[9]).toMatchObject({ start: "2027-03-08", end: "2027-03-14", days: 7 });
    expect(localDate("2027-01-05T05:59:00Z")).toBe("2027-01-04");
    expect(localDate("2027-01-05T06:00:00Z")).toBe("2027-01-05");
    expect(localDate("2027-03-20T05:59:00Z")).toBe("2027-03-19");
  });
});
describe("steps", () => {
  const w = seasonWeeks(S);
  it("spreads what's left over the days left, including today", () => {
    const p = stepPace(S, w[0], { "2027-01-04": 4000, "2027-01-05": 6000, "2027-01-06": 2000 }, "2027-01-06");
    expect(p).toMatchObject({ goal: 70000, daysLeft: 5, todayTarget: 12000, todayLeft: 10000, total: 12000 });
  });
  it("uses 50,000 in the final week and never goes negative", () => {
    expect(stepPace(S, w[16], {}, "2027-04-30")).toMatchObject({ goal: 50000, daysLeft: 1, todayTarget: 50000 });
    expect(stepPace(S, w[0], { "2027-01-04": 80000 }, "2027-01-05").todayLeft).toBe(0);
  });
});
describe("booster", () => {
  it("caps at 1.5x after 9 good weeks", () => {
    const r = scorePlayer(consistent(), S, S.end);
    expect(BOOSTER_TOP).toBe(9);
    expect(r.weeks[7].booster).toBeCloseTo(1.05 ** 8);
    expect(r.weeks[8].booster).toBe(1.5);
    expect(r.weeks[16].booster).toBe(1.5);
  });
  it("drops two steps for a missed week, and never below 1x", () => {
    const r = scorePlayer(consistent({}, [6]), S, S.end);
    expect(r.weeks[4].streak).toBe(5);
    expect(r.weeks[5].streak).toBe(3);
    expect(scorePlayer(blank(), S, S.end).booster).toBe(1);
  });
  it("freezes on a life pass", () => {
    expect(scorePlayer(consistent({ passes: [6] }, [6]), S, S.end).weeks[5].streak).toBe(5);
  });
  it("does not punish a week still in progress", () => {
    expect(scorePlayer(consistent({}, [6]), S, "2027-02-09").streak).toBe(5);
  });
});
describe("weight goal", () => {
  const line = (f: (i: number) => number) => allDays.map((date, i) => ({ date, kg: f(i) }));
  const goal = { goalType: "weight" as const, targetPct: 5 };
  it("pays full goal points for a steady on-target semester", () => {
    const r = scorePlayer(blank({ ...goal, weighIns: line((i) => 100 - (i / 116) * 6) }), S, S.end);
    expect(r.goalPointsBanked).toBeCloseTo(1000, 0);
    expect(Math.max(...r.weeks.map((w) => w.goalPoints))).toBeLessThanOrEqual(100);
  });
  it("does not pay twice for weight that was regained and lost again", () => {
    const r = scorePlayer(blank({ ...goal, weighIns: line((i) => { const w = Math.floor(i / 7); return w === 0 ? 100 : w % 2 ? 99.5 : 100.5; }) }), S, S.end);
    expect(r.goalPointsBanked).toBeCloseTo(100, 0);
  });
  it("releases a crash loss gradually and never above 1% a week", () => {
    const r = scorePlayer(blank({ goalType: "weight", targetPct: 10, weighIns: line((i) => (i < 7 ? 100 : 88)) }), S, "2027-01-31");
    expect(r.goalPointsBanked).toBeLessThanOrEqual(400);
  });
  it("pays nothing without weigh-ins", () => {
    expect(scorePlayer(blank(goal), S, S.end).goalPointsBanked).toBe(0);
  });
});
describe("strength goal", () => {
  it("ignores warm-ups, bodyweight and high-rep sets", () => {
    expect(estimatedMax({ name: "x", sets: [{ kg: 200, reps: 5, type: "warmup" }, { kg: null, reps: 8 }, { kg: 100, reps: 20 }] })).toBeNull();
    expect(estimatedMax({ name: "x", sets: [{ kg: 90, reps: 10 }] })).toBeCloseTo(120);
  });
  it("averages across chosen lifts, counting untrained ones as zero", () => {
    const r = scorePlayer(blank({ goalType: "strength", targetPct: 12, lifts: LIFTS, workouts: [wo("2027-01-05", 100), wo("2027-04-20", 118)] }), S, S.end);
    expect(r.change).toBeCloseTo(6);
  });
  it("uses the month before the game as the starting point", () => {
    const r = scorePlayer(blank({ goalType: "strength", targetPct: 10, lifts: [LIFTS[0]], workouts: [wo("2026-12-20", 100), wo("2027-01-12", 105)] }), S, "2027-01-17");
    expect(r.change).toBeCloseTo(5);
  });
});
it("neither goal has a built-in advantage", () => {
  const f = (i: number) => Math.max(0, (i - 6) / 110);
  const weight = scorePlayer(consistent({ goalType: "weight", targetPct: 5, weighIns: allDays.map((date, i) => ({ date, kg: 100 * (1 - 0.05 * f(i)) })) }), S, S.end);
  const days = trainDays();
  const strength = scorePlayer(consistent({ goalType: "strength", targetPct: 12, lifts: LIFTS,
    workouts: days.map((d) => ({ date: d, exercises: LIFTS.map((l) => ({ name: l.name, sets: [{ kg: 100 * (1 + 0.12 * f(allDays.indexOf(d))), reps: 1 }] })) })) }), S, S.end);
  console.log("weight", Math.round(weight.total), "strength", Math.round(strength.total));
  expect(Math.abs(weight.total - strength.total) / strength.total).toBeLessThan(0.05);
});
it("rejects unsafe or out-of-range goals", () => {
  expect(checkGoal({ goalType: "weight", targetPct: 12, kg: 100, heightCm: 180 })).toMatch(/between/);
  expect(checkGoal({ goalType: "weight", targetPct: 8, kg: 62, heightCm: 180 })).toMatch(/healthy weight/);
  expect(checkGoal({ goalType: "weight", targetPct: 5, kg: 90, heightCm: 180 })).toBeNull();
  expect(checkGoal({ goalType: "strength", targetPct: 12, liftCount: 2 })).toMatch(/3 to 5/);
});
it("tracks the group quest", () => {
  expect(quest(0)).toMatchObject({ last: "Calgary", next: "Canmore" });
  expect(quest(200000)).toMatchObject({ last: "Banff", next: "Lake Louise" });
  expect(quest(1e8)).toMatchObject({ last: "Cabo San Lucas", next: null, share: 1 });
});
