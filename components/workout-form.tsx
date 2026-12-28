"use client";
import { useState } from "react";
import { logWorkout } from "@/app/actions";
import { ActionForm } from "./form";

type SetRow = { weight: string; reps: string };
type Ex = { id: number; name: string; sets: SetRow[] };
const num = (s: string) => { const v = parseFloat(s.replace(",", ".")); return Number.isFinite(v) ? v : null; };
export function WorkoutForm({ today, min, unit, known }: { today: string; min: string; unit: string; known: string[] }) {
  const [list, setList] = useState<Ex[]>([{ id: 1, name: "", sets: [{ weight: "", reps: "" }] }]);
  const edit = (id: number, f: (e: Ex) => Ex) => setList((l) => l.map((e) => (e.id === id ? f(e) : e)));
  const payload = JSON.stringify(list.map((e) => ({ name: e.name, sets: e.sets.map((s) => ({ weight: num(s.weight), reps: num(s.reps) ?? 0 })) })));
  return (
    <ActionForm action={logWorkout} submit="Save workout">
      <input type="hidden" name="exercises" value={payload} />
      <div className="pair">
        <label>Name<input name="title" placeholder="Push day" maxLength={80} /></label>
        <label>Date<input type="date" name="date" defaultValue={today} max={today} min={min} required /></label>
      </div>
      {list.map((e, n) => (
        <fieldset key={e.id} className="card">
          <label>Exercise {n + 1}<input list="known" value={e.name} onChange={(v) => edit(e.id, (x) => ({ ...x, name: v.target.value }))} required /></label>
          {e.sets.map((s, i) => (
            <div className="sets" key={i}>
              {(["weight", "reps"] as const).map((k) => (
                <label key={k}><span className={i ? "sr" : undefined}>{k === "weight" ? `Weight (${unit})` : "Reps"}{i ? `, set ${i + 1}` : ""}</span>
                  <input inputMode="decimal" value={s[k]} required={k === "reps"} onChange={(v) => edit(e.id, (x) => ({ ...x, sets: x.sets.map((y, j) => (j === i ? { ...y, [k]: v.target.value } : y)) }))} /></label>
              ))}
              <button type="button" className="quiet" aria-label={`Remove set ${i + 1}`} disabled={e.sets.length === 1} onClick={() => edit(e.id, (x) => ({ ...x, sets: x.sets.filter((_, j) => j !== i) }))}>×</button>
            </div>
          ))}
          <div className="row">
            <button type="button" className="link" onClick={() => edit(e.id, (x) => ({ ...x, sets: [...x.sets, { ...x.sets[x.sets.length - 1] }] }))}>Add set</button>
            {list.length > 1 && <button type="button" className="link" onClick={() => setList((l) => l.filter((x) => x.id !== e.id))}>Remove exercise</button>}
          </div>
        </fieldset>
      ))}
      <button type="button" className="quiet" onClick={() => setList((l) => [...l, { id: Math.max(...l.map((x) => x.id)) + 1, name: "", sets: [{ weight: "", reps: "" }] }])}>Add exercise</button>
      <datalist id="known">{known.map((k) => <option key={k} value={k} />)}</datalist>
    </ActionForm>
  );
}
