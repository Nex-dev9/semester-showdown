"use client";
import { useState } from "react";
import { daysBetween, prettyDate } from "@/lib/dates";

type Point = { date: string; value: number };
/** One line over time, with faint dots for single readings when a smoothed line is shown. */
export function LineChart({ points, dots = [], unit, label }: { points: Point[]; dots?: Point[]; unit: string; label: string }) {
  const [at, setAt] = useState<number | null>(null);
  const W = 340, H = 170, L = 38, R = 10, T = 12, B = 24;
  const all = [...points, ...dots].map((p) => p.value);
  const lo0 = Math.min(...all), hi0 = Math.max(...all), pad = Math.max((hi0 - lo0) * 0.12, 1);
  const lo = lo0 - pad, hi = hi0 + pad, first = points[0].date, span = Math.max(1, daysBetween(first, points[points.length - 1].date));
  const x = (d: string) => L + (daysBetween(first, d) / span) * (W - L - R);
  const y = (v: number) => T + (1 - (v - lo) / (hi - lo)) * (H - T - B);
  const step = [0.5, 1, 2, 5, 10, 20, 25, 50, 100].find((s) => (hi - lo) / s <= 4) ?? 200;
  const ticks: number[] = [];
  for (let v = Math.ceil(lo / step) * step; v <= hi; v += step) ticks.push(v);
  const p = at === null ? points[points.length - 1] : points[at];
  const fmt = (v: number) => `${v.toFixed(1)} ${unit}`;
  const nearest = (clientX: number, box: DOMRect) => {
    const px = ((clientX - box.left) / box.width) * W;
    setAt(points.reduce((best, q, i) => (Math.abs(x(q.date) - px) < Math.abs(x(points[best].date) - px) ? i : best), 0));
  };
  return (
    <figure className="gap">
      <div className="chart" tabIndex={0} role="img" aria-label={`${label}: ${fmt(points[0].value)} on ${prettyDate(first)} to ${fmt(points[points.length - 1].value)} on ${prettyDate(points[points.length - 1].date)}. Use the arrow keys to read each point.`}
        onPointerMove={(e) => nearest(e.clientX, e.currentTarget.getBoundingClientRect())}
        onPointerDown={(e) => nearest(e.clientX, e.currentTarget.getBoundingClientRect())}
        onPointerLeave={() => setAt(null)} onBlur={() => setAt(null)}
        onKeyDown={(e) => {
          const d = e.key === "ArrowLeft" ? -1 : e.key === "ArrowRight" ? 1 : 0;
          if (d) { e.preventDefault(); setAt(Math.min(points.length - 1, Math.max(0, (at ?? points.length - 1) + d))); }
        }}>
        <svg viewBox={`0 0 ${W} ${H}`} aria-hidden="true">
          {ticks.map((v) => <g key={v}><line x1={L} x2={W - R} y1={y(v)} y2={y(v)} stroke="var(--line)" /><text x={L - 8} y={y(v) + 4} textAnchor="end">{+v.toFixed(1)}</text></g>)}
          <text x={L} y={H - 6}>{prettyDate(first)}</text>
          {points.length > 1 && <text x={W - R} y={H - 6} textAnchor="end">{prettyDate(points[points.length - 1].date)}</text>}
          {dots.map((d) => <circle key={d.date} cx={x(d.date)} cy={y(d.value)} r="2.5" fill="var(--muted)" opacity="0.5" />)}
          <polyline points={points.map((q) => `${x(q.date)},${y(q.value)}`).join(" ")} fill="none" stroke="var(--go)" strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" />
          {at !== null && <line x1={x(p.date)} x2={x(p.date)} y1={T} y2={H - B} stroke="var(--muted)" />}
          <circle cx={x(p.date)} cy={y(p.value)} r="5.5" fill="var(--go)" stroke="var(--surface)" strokeWidth="2" />
        </svg>
        <div className="tip num" style={{ left: `${Math.min(86, Math.max(14, (x(p.date) / W) * 100))}%` }}><b>{fmt(p.value)}</b>{prettyDate(p.date)}</div>
      </div>
      <details><summary className="small">See the numbers</summary>
        <table className="num"><thead><tr><th>Date</th><th>{label}</th></tr></thead>
          <tbody>{[...points].reverse().map((q) => <tr key={q.date}><td>{prettyDate(q.date)}</td><td>{fmt(q.value)}</td></tr>)}</tbody></table>
      </details>
    </figure>
  );
}
