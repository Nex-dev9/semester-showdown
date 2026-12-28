import { isDate, addDays } from "./dates";

/** Reads "2027-01-04,8123" lines from the iPhone Shortcut. */
export function parseSteps(text: string, today: string): { rows: { date: string; count: number }[] } | { error: string } {
  const rows = new Map<string, number>();
  for (const line of text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean)) {
    const m = line.match(/^(\d{4}-\d{2}-\d{2})\s*[,=\s]\s*(.+)$/);
    const count = m ? Math.round(parseFloat(m[2].replace(/[,\s]/g, ""))) : NaN;
    if (!m || !isDate(m[1]) || !(count >= 0 && count <= 150000)) return { error: `Couldn't read this line: ${line.slice(0, 60)}` };
    if (rows.has(m[1])) return { error: `${m[1]} appears twice. In the Shortcut, set Group By to Day.` };
    // The day's edge can spill outside the window, so skip rather than fail.
    if (m[1] <= today && m[1] >= addDays(today, -14)) rows.set(m[1], count);
  }
  return { rows: [...rows].map(([date, count]) => ({ date, count })) };
}
export const LB = 0.45359237;
export const toKg = (n: number, unit: string) => (unit === "lb" ? n * LB : n);
export const fromKg = (kg: number, unit: string) => (unit === "lb" ? kg / LB : kg);
export const showWeight = (kg: number, unit: string) => `${fromKg(kg, unit).toFixed(1)} ${unit}`;
