/** The path up the mountain, in the scene's 390 x 560 drawing units. Its height rises steadily with progress. */
export const SCENE = { w: 390, h: 560 };
const BASE = 512, PEAK = 218;
export const trailY = (progress: number) => BASE - (BASE - PEAK) * Math.min(1, Math.max(0, progress));
export const trailX = (y: number) => 208 + (y - PEAK + 4) * 0.27 * Math.sin(((BASE - y) / (BASE - PEAK)) * Math.PI * 4);
export const trailPath = "M" + Array.from({ length: 81 }, (_, i) => { const y = trailY(i / 80); return `${trailX(y).toFixed(1)} ${y.toFixed(1)}`; }).join("L");

export const at = (progress: number) => {
  const y = trailY(progress);
  return `translate3d(${((trailX(y) / SCENE.w) * 100).toFixed(3)}%,${((y / SCENE.h) * 100).toFixed(3)}%,0)`;
};
const slide = (progress: number, sign: 1 | -1) => `translate3d(0,${((sign * trailY(progress) * 100) / SCENE.h).toFixed(3)}%,0)`;
/** The walked part of the trail is uncovered by sliding a window over it, which costs a phone almost nothing. */
export const uncover = (progress: number) => slide(progress, 1);
export const hold = (progress: number) => slide(progress, -1);

/** Matching steps for the climber, the window and its contents, already eased so they never drift apart. */
export function climb(from: number, to: number, steps = 24) {
  const ps = Array.from({ length: steps + 1 }, (_, i) => from + (to - from) * (1 - (1 - i / steps) ** 3));
  return { climber: ps.map(at), window: ps.map(uncover), inner: ps.map(hold) };
}
const css = (name: string, frames: string[]) =>
  `@keyframes ${name}{${frames.map((f, i) => `${((i / (frames.length - 1)) * 100).toFixed(2)}%{transform:${f}}`).join("")}}`;
export function introCss(progress: number) {
  const c = climb(0, progress);
  return css("climb", c.climber) + css("uncover", c.window) + css("hold", c.inner);
}
