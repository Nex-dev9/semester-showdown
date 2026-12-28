"use client";
import { startTransition, useActionState, type ReactNode } from "react";
import type { Result } from "@/app/actions";

/** A form that shows its result next to the button. Keeps what was typed if something needs fixing. */
export function ActionForm({ action, children, submit, tone, inline, confirm }: {
  action: (prev: Result, f: FormData) => Promise<Result>; children?: ReactNode; submit: string; tone?: "quiet" | "danger"; inline?: boolean; confirm?: string;
}) {
  const [state, run, pending] = useActionState(action, null);
  return (
    <form className="gap" onSubmit={(e) => {
      e.preventDefault();
      if (confirm && !window.confirm(confirm)) return;
      const data = new FormData(e.currentTarget);
      startTransition(() => run(data));
    }}>
      <div className={inline ? "inline" : "gap"}>
        {children}
        <button className={tone} disabled={pending}>{pending ? "Working…" : submit}</button>
      </div>
      <div role="status" aria-live="polite">
        {state?.error && <p className="note error">{state.error}</p>}
        {state?.ok && <p className="note">{state.ok}</p>}
        {state?.secret && <p className="secret">{state.secret}</p>}
      </div>
    </form>
  );
}
