"use client";
import Link from "next/link";
import { startTransition, useActionState } from "react";
import { importHevy } from "@/app/actions";

export function ImportForm() {
  const [state, run, pending] = useActionState(importHevy, null);
  return (
    <div className="gap">
      <label className="button" aria-disabled={pending} style={{ position: "relative", fontSize: 16, display: "inline-flex" }}>
        {pending ? "Importing…" : "Choose Hevy file"}
        <input type="file" accept=".csv,text/csv,text/comma-separated-values,text/plain" disabled={pending} style={{ position: "absolute", inset: 0, height: "100%", opacity: 0 }}
          onChange={(e) => { const file = e.target.files?.[0]; if (!file) return; const f = new FormData(); f.set("file", file); e.target.value = ""; startTransition(() => run(f)); }} />
      </label>
      <div role="status" aria-live="polite">{state?.error && <p className="note error">{state.error}</p>}{state?.ok && <p className="note">{state.ok}</p>}</div>
      {state?.ok && <Link className="button quiet" href="/progress?show=workouts">See my workouts</Link>}
    </div>
  );
}
