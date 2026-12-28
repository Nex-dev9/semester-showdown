"use client";
import { useState } from "react";
import { saveGoal } from "@/app/actions";
import { fromKg } from "@/lib/health";
import { RULES } from "@/lib/scoring/rules";
import { ActionForm } from "./form";

const COMMON = ["Bench Press (Barbell)", "Squat (Barbell)", "Deadlift (Barbell)", "Overhead Press (Barbell)", "Bent Over Row (Barbell)", "Romanian Deadlift (Barbell)", "Bench Press (Dumbbell)", "Incline Bench Press (Barbell)", "Lat Pulldown (Cable)", "Leg Press (Machine)", "Hip Thrust (Barbell)"];
type Props = { goalType: "weight" | "strength" | null; targetPct: number | null; heightCm: number | null; unit: "lb" | "kg"; weeklyWorkouts: number; lifts: string[]; known: string[]; kg: number | null; submit: string };
export function GoalForm(p: Props) {
  const [goal, setGoal] = useState(p.goalType ?? "weight");
  const [unit, setUnit] = useState(p.unit);
  const [target, setTarget] = useState(String(p.targetPct ?? RULES.weight.suggested));
  const choose = (g: "weight" | "strength") => { setGoal(g); setTarget(String(p.goalType === g && p.targetPct ? p.targetPct : g === "weight" ? RULES.weight.suggested : RULES.strength.suggested.intermediate)); };
  const { beginner, intermediate, advanced } = RULES.strength.suggested;
  return (
    <ActionForm action={saveGoal} submit={p.submit}>
      <fieldset><legend>What are you going for?</legend>
        <div className="pick">
          <label><input type="radio" name="goalType" value="weight" checked={goal === "weight"} onChange={() => choose("weight")} />Lose weight</label>
          <label><input type="radio" name="goalType" value="strength" checked={goal === "strength"} onChange={() => choose("strength")} />Get stronger</label>
        </div>
      </fieldset>
      <label>{goal === "weight" ? "Lose this % of your body weight" : "Raise your lifts by this %"}
        <input name="targetPct" inputMode="decimal" value={target} onChange={(e) => setTarget(e.target.value)} required />
        <span className="small muted">{goal === "weight" ? `${RULES.weight.suggested}% suits most people. The most you can pick is ${RULES.weight.max}%.` : `Try ${beginner}% if you're new to lifting, ${intermediate}% if you've trained a year or two, ${advanced}% if you're advanced.`}</span>
      </label>
      {goal === "weight" ? (
        <>
          <div className="pair">
            <label>Weight today<input name="weight" inputMode="decimal" required defaultValue={p.kg ? fromKg(p.kg, p.unit).toFixed(1) : ""} /></label>
            <label>Unit<select name="unit" value={unit} onChange={(e) => setUnit(e.target.value as "lb" | "kg")}><option value="lb">lb</option><option value="kg">kg</option></select></label>
          </div>
          <label>Height in cm<input name="heightCm" inputMode="decimal" required defaultValue={p.heightCm ?? ""} /><span className="small muted">Only used to keep your target in a healthy range. Nobody else sees it.</span></label>
        </>
      ) : (
        <>
          <input type="hidden" name="unit" value={unit} />
          <fieldset><legend>Pick {RULES.lifts.min} to {RULES.lifts.max} lifts to track</legend>
            {Array.from({ length: RULES.lifts.max }, (_, i) => (
              <label key={i}><span className="sr">Lift {i + 1}</span><input name="lift" list="lifts" defaultValue={p.lifts[i] ?? ""} placeholder={i < RULES.lifts.min ? `Lift ${i + 1}` : "Optional"} /></label>
            ))}
            <span className="small muted">Use the exact names you use in Hevy so they match up.</span>
          </fieldset>
          <datalist id="lifts">{[...new Set([...p.known, ...COMMON])].map((n) => <option key={n} value={n} />)}</datalist>
        </>
      )}
      <label>Workouts a week
        <select name="weeklyWorkouts" defaultValue={p.weeklyWorkouts}>{[1, 2, 3, 4, 5, 6, 7].map((n) => <option key={n}>{n}</option>)}</select>
        <span className="small muted">Pick a number you can keep up through finals.</span>
      </label>
    </ActionForm>
  );
}
