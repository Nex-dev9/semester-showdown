import { addDays } from "./dates";
import { parseWhen } from "./hevy/csv";

export type DaySteps = { date: string; count: number; source: string };
const lines = (v: string) => v.replace(/\r/g, "").replace(/\n+$/, "").split("\n").map((l) => l.trim());

/**
 * Reads the three matching lists the iPhone Shortcut sends: step counts, start times and the device each came from.
 * A phone and a watch both record the same walk, so adding devices together would count it twice.
 * Each day uses the single device that counted the most.
 */
export function readSteps(input: { counts: string; days: string; sources: string }, today: string): { days: DaySteps[]; firstDay: string | null } | { error: string } {
  if (!input.counts.trim()) return { days: [], firstDay: null };
  const [counts, days, sources] = [lines(input.counts), lines(input.days), lines(input.sources)];
  if (counts.length !== days.length || counts.length !== sources.length)
    return { error: `The three lists don't match (${counts.length} counts, ${days.length} days, ${sources.length} sources). Check that each one uses Health Samples, and that Group By is None.` };
  const totals = new Map<string, Map<string, number>>();
  let firstDay: string | null = null;
  for (let i = 0; i < counts.length; i++) {
    const n = parseFloat(counts[i].replace(/[,\s\u00a0\u202f]/g, "")), when = parseWhen(days[i]);
    if (!when) return { error: `Couldn't read this date: ${days[i].slice(0, 40)}. Set its format to ISO 8601.` };
    if (!Number.isFinite(n) || n < 0) return { error: `Couldn't read this step count: ${counts[i].slice(0, 40)}. Set it to Value.` };
    // The phone's own calendar day, wherever it was at the time.
    if (when.date > addDays(today, 1) || when.date < addDays(today, -14)) continue;
    if (!firstDay || when.date < firstDay) firstDay = when.date;
    const day = totals.get(when.date) ?? new Map<string, number>();
    day.set(sources[i], (day.get(sources[i]) ?? 0) + n);
    totals.set(when.date, day);
  }
  const out = [...totals].map(([date, by]) => {
    const [source, count] = [...by].sort((a, b) => b[1] - a[1])[0];
    return { date, count: Math.min(150000, Math.round(count)), source };
  });
  return { days: out.filter((d) => d.date <= today).sort((a, b) => a.date.localeCompare(b.date)), firstDay };
}
export const LB = 0.45359237;
export const toKg = (n: number, unit: string) => (unit === "lb" ? n * LB : n);
export const fromKg = (kg: number, unit: string) => (unit === "lb" ? kg / LB : kg);
export const showWeight = (kg: number, unit: string) => `${fromKg(kg, unit).toFixed(1)} ${unit}`;
