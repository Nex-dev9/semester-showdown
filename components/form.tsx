"use client";
import { startTransition, useActionState, useEffect, useRef, type ReactNode } from "react";
import type { Result } from "@/app/actions";

/** A form that shows its result next to the button. Keeps what was typed if something needs fixing. */
export function ActionForm({ action, children, submit, tone, confirm, onDone }: {
  action: (prev: Result, f: FormData) => Promise<Result>; children?: ReactNode; submit: string; tone?: "quiet" | "danger"; confirm?: string; onDone?: (message: string) => void;
}) {
  const [state, run, pending] = useActionState(action, null);
  const done = useRef(onDone);
  useEffect(() => { done.current = onDone; });
  useEffect(() => { if (state?.ok) done.current?.(state.ok); }, [state]);
  return (
    <form className="gap" onSubmit={(e) => {
      e.preventDefault();
      if (confirm && !window.confirm(confirm)) return;
      const data = new FormData(e.currentTarget);
      startTransition(() => run(data));
    }}>
      {children}
      <button className={tone} disabled={pending}>{pending ? "Saving…" : submit}</button>
      <div role="status" aria-live="polite">
        {state?.error && <p className="note error">{state.error}</p>}
        {state?.ok && !onDone && <p className="note">{state.ok}</p>}
        {state?.secret && <p className="secret">{state.secret}</p>}
      </div>
    </form>
  );
}
