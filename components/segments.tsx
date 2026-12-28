"use client";
import { useState, type ReactNode } from "react";

/** Switches between panels that are already on the page, so there's nothing to wait for. */
export function Segments({ label, panels, start = 0 }: { label: string; start?: number; panels: { name: string; body: ReactNode }[] }) {
  const [at, setAt] = useState(start);
  return (
    <section style={{ gap: 24 }}>
      <div className="segments" role="tablist" aria-label={label} onKeyDown={(e) => {
        const d = e.key === "ArrowLeft" ? -1 : e.key === "ArrowRight" ? 1 : 0;
        if (!d) return;
        const next = (at + d + panels.length) % panels.length;
        setAt(next); (e.currentTarget.children[next] as HTMLElement).focus();
      }}>
        {panels.map((p, i) => <button key={p.name} role="tab" id={`tab-${i}`} aria-controls="panel" aria-selected={i === at} tabIndex={i === at ? 0 : -1} onClick={() => setAt(i)}>{p.name}</button>)}
      </div>
      <div role="tabpanel" id="panel" aria-labelledby={`tab-${at}`} key={at}>{panels[at].body}</div>
    </section>
  );
}
