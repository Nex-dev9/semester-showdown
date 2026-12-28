import { loadGame } from "@/lib/game";
import { showWeight } from "@/lib/health";
import { quest } from "@/lib/scoring/quest";
import { requirePlayer } from "@/lib/session";

const n = (x: number) => Math.round(x).toLocaleString("en-CA");
export default async function Standings() {
  const me = await requirePlayer(), game = await loadGame(me), top = Math.max(1, game.board[0]?.total ?? 1), trip = quest(game.groupSteps);
  return (
    <>
      <h1>{game.phase === "over" ? "Final standings" : "Standings"}</h1>
      <section className="card">
        {game.phase === "before" && <p>Everyone starts level on day one.</p>}
        <ol className="lanes">{game.board.map((p, i) => (
          <li key={p.id} className={`lane${p.isYou ? " you" : ""}`}>
            <div className="row"><h2>{p.name}{p.isYou && " (you)"}</h2><span className="big num" style={{ fontSize: 24 }}>{n(p.total)}</span></div>
            <div className="track" aria-hidden="true"><i style={{ width: `calc(28px + (100% - 28px) * ${p.total / top})` }} /><span style={{ left: `calc(28px + (100% - 28px) * ${p.total / top})` }}>{i + 1}</span></div>
            <p className="small muted num">{p.goalType === "weight" ? "Weight loss" : p.goalType === "strength" ? "Strength" : "Goal not set yet"}, {p.booster.toFixed(2)}x booster{p.sharedWeightKg !== null && `, ${showWeight(p.sharedWeightKg, me.unit)}`}</p>
          </li>
        ))}</ol>
      </section>

      <section className="card"><h2>Group trip</h2>
        <p>Together you&apos;ve walked <strong className="num">{n(trip.km)} km</strong>. {trip.next ? <>You&apos;re past {trip.last}, with {n(trip.kmToNext)} km to {trip.next}.</> : <>You made it all the way to {trip.last}.</>}</p>
        <div className="meter" role="img" aria-label={`${Math.round(trip.share * 100)}% of the way to ${trip.next ?? trip.last}`}><i style={{ width: `${trip.share * 100}%` }} /></div>
        <div className="row small"><span>{trip.last}</span><span>{trip.next}</span></div>
        <p className="small muted">Distances are approximate, counting everyone&apos;s steps.</p></section>

      {game.phase !== "before" && <section className="card"><h2>How the points were earned</h2>
        {game.board.map((p) => (
          <details key={p.id} open={p.isYou}><summary>{p.name}</summary><div className="scroll">
            <table className="num"><thead><tr><th>Week</th><th>Goal</th><th>Gym</th><th>Steps</th><th>Extra</th><th>Boost</th><th>Total</th></tr></thead>
              <tbody>{[...p.weeks].reverse().map((w) => <tr key={w.index}><td>{w.index}{w.pass && " (pass)"}</td><td>{n(w.goal)}</td><td>{n(w.workouts)}</td><td>{n(w.steps)}</td><td>{n(w.challenge)}</td><td>{w.booster.toFixed(2)}x</td><td><strong>{n(w.total)}</strong></td></tr>)}</tbody></table>
          </div></details>
        ))}</section>}
      <details className="card"><summary>How scoring works</summary><div className="gap">
        <p><strong>Goal, 1,000 points over the semester.</strong> You earn them by moving toward your own target, up to 100 a week. Only new ground counts, so losing the same weight twice pays once.</p>
        <p><strong>Gym, up to 25 a week.</strong> Each day you train counts toward the number you planned.</p>
        <p><strong>Steps, up to 15 a week.</strong> Full points at your weekly step goal.</p>
        <p><strong>Extra, 10 a week.</strong> Finish the weekly mini-challenge.</p>
        <p><strong>Booster, up to 1.5x.</strong> A good week means all your workouts and at least 80% of your steps. Each one multiplies your booster by 1.05. A missed week drops you two steps.</p>
      </div></details>
    </>
  );
}
