"use client";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { logSteps, logWeight } from "@/app/actions";
import { addDays, localDate } from "@/lib/dates";
import { ActionForm } from "./form";
import { Icon } from "./icons";

/** The + button. Everything you log by hand starts here. */
export function LogButton({ demoDate }: { demoDate?: string }) {
  const sheet = useRef<HTMLDialogElement>(null);
  const [kind, setKind] = useState<"steps" | "weight">("steps");
  const [date, setDate] = useState("");
  const [round, setRound] = useState(0);
  const [toast, setToast] = useState("");
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(""), 2200);
    return () => clearTimeout(t);
  }, [toast]);
  // Build the sheet while nothing is moving, so opening it only has to slide it up.
  useEffect(() => { setDate(demoDate ?? localDate()); }, [demoDate, round]);
  const open = () => {
    sheet.current?.showModal();
    const now = demoDate ?? localDate();
    if (now !== date) setDate(now);
  };
  const done = (message: string) => { sheet.current?.close(); setToast(message); };
  return (
    <>
      <button className="plus" aria-label="Log something" onClick={open}><Icon name="plus" /></button>
      <dialog ref={sheet} className="sheet" aria-label="Log something" onClose={() => setTimeout(() => setRound((n) => n + 1), 350)} onClick={(e) => { if (e.target === e.currentTarget) e.currentTarget.close(); }}>
        {date && <div className="gap" key={`${round}-${date}`}>
          <div className="row"><h2>Log something</h2><button type="button" className="quiet close" aria-label="Close" onClick={() => sheet.current?.close()}><Icon name="close" /></button></div>
          <div className="pick" role="group" aria-label="What to log">
            {(["steps", "weight"] as const).map((k) => <label key={k}><input type="radio" name="kind" checked={kind === k} onChange={() => setKind(k)} />{k === "steps" ? "Steps" : "Weight"}</label>)}
          </div>
          <ActionForm key={kind} action={kind === "steps" ? logSteps : logWeight} submit="Save" onDone={done}>
            <div className="pair">
              <label>{kind === "steps" ? "Total steps" : "Weight"}{kind === "steps"
                ? <input name="steps" inputMode="numeric" autoComplete="off" required /> : <input name="weight" inputMode="decimal" autoComplete="off" required />}</label>
              <label>Day<input type="date" name="date" defaultValue={date} min={addDays(date, -7)} max={date} required /></label>
            </div>
          </ActionForm>
          <Link className="button quiet" href="/import" prefetch onClick={() => sheet.current?.close()}>Import from Hevy</Link>
          <Link className="button quiet" href="/workout" prefetch onClick={() => sheet.current?.close()}>Type in a workout</Link>
        </div>}
      </dialog>
      {toast && <div className="toast" role="status">{toast}</div>}
    </>
  );
}
