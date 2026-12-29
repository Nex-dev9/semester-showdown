"use client";
import { useEffect, useLayoutEffect, useRef } from "react";
import { at, climb, hold, introCss, trailPath, trailX, trailY, uncover } from "@/lib/trail";

/** Where the climber stood last time it was on screen, so new steps move it on from there. */
let last: number | null = null;
const useBeforePaint = typeof window === "undefined" ? useEffect : useLayoutEffect;

export function Climber({ progress, tag }: { progress: number; tag: string }) {
  const climber = useRef<HTMLDivElement>(null), pane = useRef<HTMLDivElement>(null), inner = useRef<HTMLDivElement>(null);
  const first = useRef(last === null);
  useBeforePaint(() => {
    const from = last;
    last = progress;
    if (from === null || Math.abs(from - progress) < 0.0005 || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const c = climb(from, progress), ms = 700 + 900 * Math.min(1, Math.abs(progress - from) * 3);
    const run = [[climber, c.climber], [pane, c.window], [inner, c.inner]] as const;
    const started = run.map(([ref, frames]) => ref.current?.animate(frames.map((transform) => ({ transform })), { duration: ms, easing: "linear" }));
    return () => started.forEach((a) => a?.cancel());
  }, [progress]);
  const left = trailX(trailY(progress)) > 215;
  return (
    <div className={first.current ? "climb first" : "climb"} aria-hidden="true">
      {first.current && <style>{introCss(progress)}</style>}
      <div ref={pane} className="pane" style={{ transform: uncover(progress) }}>
        <div ref={inner} className="inner" style={{ transform: hold(progress) }}>
          <svg viewBox="0 0 390 560"><path d={trailPath} fill="none" stroke="var(--sun)" strokeWidth="6" strokeLinecap="round" strokeLinejoin="round" /></svg>
        </div>
      </div>
      <div ref={climber} className="spot" style={{ transform: at(progress) }}>
        <span className="dot" /><span className={left ? "tag left" : "tag"}>{tag}</span>
      </div>
    </div>
  );
}
