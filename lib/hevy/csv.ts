import { isDate } from "../dates";
import type { Exercise } from "../scoring/types";

/** Reads the files Hevy makes under Settings > Export & Import Data. No Hevy Pro needed. */
const LB = 0.45359237;
export type CsvWorkout = { external_id: string; title: string; date: string; minutes: number | null; exercises: Exercise[] };
export type CsvResult =
  | { kind: "workouts"; workouts: CsvWorkout[] }
  | { kind: "weights"; weights: { date: string; kg: number }[] }
  | { kind: "error"; error: string };

export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [], cell = "", quoted = false;
  const s = text.replace(/^\uFEFF/, "");
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (quoted) {
      if (c !== '"') cell += c;
      else if (s[i + 1] === '"') { cell += '"'; i++; } else quoted = false;
    } else if (c === '"') quoted = true;
    else if (c === ",") { row.push(cell); cell = ""; }
    else if (c === "\n" || c === "\r") {
      if (c === "\r" && s[i + 1] === "\n") i++;
      row.push(cell); cell = "";
      if (row.some(Boolean)) rows.push(row);
      row = [];
    } else cell += c;
  }
  row.push(cell);
  if (row.some(Boolean)) rows.push(row);
  return rows;
}

const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
/** Hevy writes the phone's local time, such as "28 Mar 2025, 17:29", so the day needs no time zone change. */
export function parseWhen(value: string): { date: string; minute: number } | null {
  const s = value.trim();
  let y = 0, m = 0, d = 0, x: RegExpMatchArray | null;
  if ((x = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/))) [y, m, d] = [+x[1], +x[2], +x[3]];
  else if ((x = s.match(/^(\d{1,2})\s+([a-z]{3})[a-z]*\.?,?\s+(\d{4})/i))) [y, m, d] = [+x[3], MONTHS.indexOf(x[2].toLowerCase()) + 1, +x[1]];
  else if ((x = s.match(/^([a-z]{3})[a-z]*\.?\s+(\d{1,2}),?\s+(\d{4})/i))) [y, m, d] = [+x[3], MONTHS.indexOf(x[1].toLowerCase()) + 1, +x[2]];
  const date = `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
  if (!m || !isDate(date)) return null;
  const t = s.slice(x![0].length).match(/(\d{1,2}):(\d{2})(?::\d{2})?\s*([ap])?\.?m?/i);
  let hour = t ? +t[1] : 0;
  if (t?.[3]) hour = (hour % 12) + (t[3].toLowerCase() === "p" ? 12 : 0);
  return { date, minute: hour * 60 + (t ? +t[2] : 0) };
}
const num = (v: string | undefined) => { const n = parseFloat(v ?? ""); return Number.isFinite(n) && n >= 0 ? n : null; };

export function readHevyFile(text: string): CsvResult {
  const [head, ...rows] = parseCsv(text);
  const at = new Map((head ?? []).map((h, i) => [h.trim().toLowerCase(), i]));
  const get = (r: string[], k: string) => (at.has(k) ? r[at.get(k)!]?.trim() : undefined);
  const kg = (r: string[]) => { const k = num(get(r, "weight_kg")), lb = num(get(r, "weight_lbs") ?? get(r, "weight_lb")); return k ?? (lb === null ? null : lb * LB); };

  if (at.has("exercise_title") && at.has("start_time")) {
    const found = new Map<string, CsvWorkout>();
    for (const r of rows) {
      const raw = get(r, "start_time") ?? "", title = get(r, "title") || "Workout", name = get(r, "exercise_title");
      const start = parseWhen(raw), end = parseWhen(get(r, "end_time") ?? "");
      if (!start) return { kind: "error", error: `Couldn't read the date "${raw.slice(0, 40)}". If Hevy isn't in English, switch it to English and export again.` };
      const id = `csv:${start.date}:${start.minute}:${title}`.slice(0, 200);
      let w = found.get(id);
      if (!w) {
        const minutes = end ? (Date.parse(end.date) - Date.parse(start.date)) / 60000 + end.minute - start.minute : null;
        found.set(id, (w = { external_id: id, title: title.slice(0, 80), date: start.date, minutes: minutes !== null && minutes >= 0 && minutes < 1440 ? minutes : null, exercises: [] }));
      }
      if (!name) continue;
      let ex = w.exercises.find((e) => e.name === name);
      if (!ex) w.exercises.push((ex = { name, templateId: null, sets: [] }));
      ex.sets.push({ kg: kg(r), reps: num(get(r, "reps")), type: get(r, "set_type") || "normal" });
    }
    return found.size ? { kind: "workouts", workouts: [...found.values()] } : { kind: "error", error: "That file has no workouts in it yet." };
  }
  if (at.has("date") && (at.has("weight_kg") || at.has("weight_lbs") || at.has("weight_lb"))) {
    const weights = rows.flatMap((r) => { const d = parseWhen(get(r, "date") ?? ""), w = kg(r); return d && w && w >= 25 && w <= 400 ? [{ date: d.date, kg: w }] : []; });
    return weights.length ? { kind: "weights", weights } : { kind: "error", error: "That file has no weigh-ins in it yet." };
  }
  return { kind: "error", error: "That doesn't look like a Hevy export. In Hevy, choose Export Workouts, then send that file." };
}
