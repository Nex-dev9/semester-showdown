import Link from "next/link";
import { Mountain } from "@/components/mountain";
import { Segments } from "@/components/segments";
import { Me } from "@/components/top";
import { requireGame, type Entry } from "@/lib/game";
import { showWeight } from "@/lib/health";
import { seasonWeeks } from "@/lib/scoring";
import { quest } from "@/lib/scoring/quest";
import { at, trailX, trailY } from "@/lib/trail";

const n = (x: number) => Math.round(x).toLocaleString("en-CA");
const Place = ({ rank, p, unit }: { rank: number; p: Entry; unit: string }) => <>
  <span className="rank">{rank}</span>
  <span className="stack"><strong>{p.isYou ? "You" : p.name}</strong><span className="small muted num">{p.goalType === "weight" ? "Weight loss" : p.goalType === "strength" ? "Strength" : "Picking a goal"}, {p.booster.toFixed(2)}x{p.sharedWeightKg !== null && `, ${showWeight(p.sharedWeightKg, unit)}`}</span></span></>;
/** Equal scores share a place. */
const Simple = ({ rows, show, unit }: { rows: { p: Entry; value: number }[]; show: (v: number) => string; unit: string }) => (
  <ol className="rows">{rows.map(({ p, value }) => <li key={p.id} className={p.isYou ? "line you" : "line"}><Place rank={rows.findIndex((r) => show(r.value) === show(value)) + 1} p={p} unit={unit} /><span className="big score">{show(value)}</span></li>)}</ol>
);
export default async function Leaderboard() {
  const game = await requireGame(), { me } = game, top = Math.max(1, game.board[0]?.total ?? 1), trip = quest(game.groupSteps);
  // The leader's height is how far through the semester we are, so everyone nears the summit by the last week.
  const all = seasonWeeks(game.season).length, done = game.phase === "over" ? 1 : Math.max(0, (game.board[0]?.weeks.length ?? 0) / all);
  let above = -1;
  const climbers = game.board.map((p, i) => {
    let up = game.phase === "before" ? 0 : (p.total / top) * done;
    // Close rivals would sit on top of each other, so leave room for each name.
    if (i > 0) up = Math.min(up, above - 0.1);
    above = up;
    return { p, i, up };
  });
  const lowest = Math.min(0, ...climbers.map((c) => c.up));
  if (lowest < 0) for (const c of climbers) c.up -= lowest;
  const ranked = (value: (p: Entry) => number) => game.board.map((p) => ({ p, value: value(p) })).sort((a, b) => b.value - a.value);
  return (
    <>
      <div className="stage">
        <Mountain label={game.board.map((p, i) => `${i + 1}. ${p.name}, ${n(p.total)} points`).join(". ")}>
          {climbers.map(({ p, i, up }) => (
            <div key={p.id} className="spot rise" style={{ transform: at(up) }} aria-hidden="true">
              <span className={p.isYou ? "face you" : "face"} style={{ animationDelay: `${i * 50}ms` }}>{[...p.name][0]?.toUpperCase()}</span>
              <span className={trailX(trailY(up)) > 215 ? "tag left" : "tag"}>{p.isYou ? "You" : p.name}</span>
            </div>
          ))}
        </Mountain>
        <header className="top"><h1>{game.phase === "over" ? "Final leaderboard" : "Leaderboard"}</h1><Me name={me.name} /></header>
        <p className="say">{game.phase === "before" ? "Everyone starts at the bottom." : game.phase === "over" ? "The climb is done." : `Week ${game.board[0]?.weeks.length ?? 1} of ${all}`}</p>
      </div>
      <section className="lift"><Segments label="Leaderboard" panels={[
        { name: "Semester", body: <ol className="rows">{game.board.map((p, i) => (
          <li key={p.id} className={p.isYou ? "you" : undefined}><details>
            <summary><Place rank={i + 1} p={p} unit={me.unit} /><span className="big score">{n(p.total)}</span></summary>
            {p.weeks.length ? <div className="scroll"><table className="num"><thead><tr><th>Week</th><th>Goal</th><th>Gym</th><th>Steps</th><th>Extra</th><th>Boost</th><th>Total</th></tr></thead>
              <tbody>{[...p.weeks].reverse().map((w) => <tr key={w.index}><td>{w.index}{w.pass && " (pass)"}</td><td>{n(w.goal)}</td><td>{n(w.workouts)}</td><td>{n(w.steps)}</td><td>{n(w.challenge)}</td><td>{w.booster.toFixed(2)}x</td><td><strong>{n(w.total)}</strong></td></tr>)}</tbody></table></div>
              : <p className="small muted" style={{ paddingBottom: 16 }}>Points start on day one.</p>}
          </details></li>))}</ol> },
        { name: game.phase === "over" ? "Last week" : "This week", body: <Simple rows={ranked((p) => p.weeks.at(-1)?.total ?? 0)} show={(v) => n(v)} unit={me.unit} /> },
        { name: "Boosters", body: <Simple rows={ranked((p) => p.booster)} show={(v) => `${v.toFixed(2)}x`} unit={me.unit} /> },
      ]} />
        <Link className="button quiet" href="/points" prefetch>How points work</Link>
      </section>

      <section><div className="row"><h2>Group trip</h2><span className="num">{n(trip.km)} km</span></div>
        <div className="meter" role="img" aria-label={`${Math.round(trip.share * 100)}% of the way to ${trip.next ?? trip.last}`}><i style={{ width: `${trip.share * 100}%` }} /></div>
        <p className="muted">{trip.next ? `Everyone's steps have taken you past ${trip.last}. ${trip.next} is about ${n(trip.kmToNext)} km away.` : `You walked all the way to ${trip.last}.`}</p></section>

    </>
  );
}
