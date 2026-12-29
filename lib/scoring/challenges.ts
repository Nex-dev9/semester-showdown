import { addDays } from "../dates";
import type { PlayerData, Season, Week } from "./types";

export type ChallengeResult = { title: string; detail: string; done: boolean };
type Check = (p: PlayerData, w: Week, asOf: string, s: Season) => boolean;

const days = (w: Week) => Array.from({ length: w.days }, (_, i) => addDays(w.start, i));
const workoutDays = (p: PlayerData, from: string, to: string) =>
  new Set(p.workouts.filter((x) => x.date >= from && x.date <= to).map((x) => x.date)).size;
const total = (p: PlayerData, from: string, n: number, asOf: string) =>
  Array.from({ length: n }, (_, i) => addDays(from, i)).reduce((a, d) => a + (d <= asOf ? p.steps[d] ?? 0 : 0), 0);

const LIST: { title: string; detail: string; check: Check }[] = [
  { title: "Show up", detail: "Train on two different days this week.",
    check: (p, w, asOf) => workoutDays(p, w.start, asOf) >= 2 },
  { title: "Beat last week", detail: "Average more daily steps than you did last week.",
    check: (p, w, asOf) => {
      const last = total(p, addDays(w.start, -7), 7, asOf);
      return last > 0 && total(p, w.start, w.days, asOf) / w.days > last / 7;
    } },
  { title: "Fast start", detail: "Get two workouts done by Wednesday.",
    check: (p, w, asOf) => { const wed = addDays(w.start, 2); return workoutDays(p, w.start, asOf < wed ? asOf : wed) >= 2; } },
  { title: "No zero days", detail: "Walk at least 5,000 steps every day.",
    check: (p, w) => days(w).every((d) => (p.steps[d] ?? 0) >= 5000) },
  { title: "Big day out", detail: "Hit 15,000 steps in a single day.",
    check: (p, w, asOf) => days(w).some((d) => d <= asOf && (p.steps[d] ?? 0) >= 15000) },
  { title: "Five for five", detail: "Walk 10,000 steps on five days.",
    check: (p, w, asOf) => days(w).filter((d) => d <= asOf && (p.steps[d] ?? 0) >= 10000).length >= 5 },
];
export const CHALLENGES = LIST.map(({ title, detail }) => ({ title, detail }));
/** Challenges rotate in a fixed order and avoid favouring either goal. */
export function challengeFor(w: Week, p: PlayerData, s: Season, asOf: string): ChallengeResult {
  const c = LIST[(w.index - 1) % LIST.length];
  return { title: c.title, detail: c.detail, done: c.check(p, w, asOf, s) };
}
