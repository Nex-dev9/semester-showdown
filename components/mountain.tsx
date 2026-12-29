import type { ReactNode } from "react";
import { SCENE, trailPath, trailX, trailY } from "@/lib/trail";

const TREES = [[22, 536, 1], [54, 552, 1.25], [88, 544, .8], [318, 534, 1.1], [350, 550, 1.35], [286, 552, .9], [382, 536, 1]];
const STARS = [[290, 96], [336, 150], [362, 92], [308, 214], [372, 236], [52, 196], [118, 214], [84, 262], [22, 240], [278, 178], [352, 192], [150, 184]];

/** The still backdrop. It is drawn once, so nothing here is repainted while things move on top of it. */
export function Mountain({ camp, children, label }: { camp?: number | null; children?: ReactNode; label: string }) {
  const campY = camp == null ? 0 : trailY(camp);
  return (
    <div className="scene" role="img" aria-label={label}>
      <svg viewBox={`0 0 ${SCENE.w} ${SCENE.h}`} aria-hidden="true">
        <defs><linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="var(--sky1)" /><stop offset="1" stopColor="var(--sky2)" /></linearGradient></defs>
        <rect width="390" height="560" fill="url(#sky)" />
        <g className="stars" fill="#fff">{STARS.map(([x, y], i) => <circle key={i} cx={x} cy={y} r={i % 3 ? 1.2 : 1.9} />)}</g>
        <path d="M0 420L70 318L140 396L226 292L320 404L390 340V560H0Z" fill="var(--far)" />
        <path d="M-40 600L208 206L450 600Z" fill="var(--rock)" />
        <path d="M208 206L450 600H262L236 500L268 420L216 368L238 290Z" fill="var(--rock2)" />
        <path d="M208 206L144 308L174 298L192 330L214 302L236 326L268 304Z" fill="var(--snow)" />
        <path d="M208 206L268 304L236 326L214 302L222 262Z" fill="var(--snow2)" />
        <path d="M0 532Q90 482 200 524T390 506V560H0Z" fill="var(--hill)" />
        <path d={trailPath} fill="none" stroke="var(--path)" strokeWidth="4" strokeDasharray="1 10" strokeLinecap="round" />
        {camp != null && camp < 1 && <g transform={`translate(${trailX(campY)} ${campY})`}><path d="M-14 6L0 -16L14 6Z" fill="var(--tent)" stroke="var(--pin)" strokeWidth="2" strokeLinejoin="round" /><path d="M-4 6L0 -5L4 6Z" fill="var(--ink-fixed)" /></g>}
        <path d="M208 208V168" stroke="var(--pole)" strokeWidth="3" strokeLinecap="round" /><path d="M209 168L240 178L209 189Z" fill="var(--sun)" />
        {TREES.map(([x, y, s]) => <path key={x} transform={`translate(${x} ${y}) scale(${s})`} d="M0 -52L15 -20H8L19 4H-19L-8 -20H-15Z" fill="var(--tree)" />)}
        <path d="M0 556Q140 530 390 550V561H0Z" fill="var(--hill2)" />
      </svg>
      {children}
    </div>
  );
}
/** The small ridge behind each screen's title. */
export const Ridge = () => (
  <svg className="ridge" viewBox="0 0 390 120" preserveAspectRatio="none" aria-hidden="true">
    <path d="M0 96L54 58L98 84L170 34L236 88L300 52L390 92V120H0Z" fill="var(--far)" />
    <path d="M0 112L80 74L150 104L250 60L330 100L390 82V121H0Z" fill="var(--ridge)" />
  </svg>
);
