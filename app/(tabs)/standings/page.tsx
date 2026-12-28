import { Top } from "@/components/top";
import { requireGame } from "@/lib/game";
import { showWeight } from "@/lib/health";
import { quest } from "@/lib/scoring/quest";

const n = (x: number) => Math.round(x).toLocaleString("en-CA");
export default async function Standings() {
  const game = await requireGame(), { me } = game, top = Math.max(1, game.board[0]?.total ?? 1), trip = quest(game.groupSteps);
  return (
    <>
      <Top title={game.phase === "over" ? "Final standings" : "Standings"} name={me.name} />
      <section>
        <ol>{game.board.map((p, i) => {
          const at = `calc(28px + (100% - 28px) * ${p.total / top})`;
          return <li key={p.id} className={`lane${p.isYou ? " you" : ""}`}><details>
            <summary>
              <span className="row"><span className="stack"><strong style={{ fontSize: 18 }}>{p.isYou ? "You" : p.name}</strong><span className="small muted num">{p.goalType === "weight" ? "Weight loss" : p.goalType === "strength" ? "Strength" : "Picking a goal"}, {p.booster.toFixed(2)}x{p.sharedWeightKg !== null && `, ${showWeight(p.sharedWeightKg, me.unit)}`}</span></span><span className="big score">{n(p.total)}</span></span>
              <span className="track" aria-hidden="true"><i style={{ width: at }} /><span style={{ left: at }}>{i + 1}</span></span>
            </summary>
            {p.weeks.length ? <div className="scroll"><table className="num"><thead><tr><th>Week</th><th>Goal</th><th>Gym</th><th>Steps</th><th>Extra</th><th>Boost</th><th>Total</th></tr></thead>
              <tbody>{[...p.weeks].reverse().map((w) => <tr key={w.index}><td>{w.index}{w.pass && " (pass)"}</td><td>{n(w.goal)}</td><td>{n(w.workouts)}</td><td>{n(w.steps)}</td><td>{n(w.challenge)}</td><td>{w.booster.toFixed(2)}x</td><td><strong>{n(w.total)}</strong></td></tr>)}</tbody></table></div>
              : <p className="small muted" style={{ paddingBottom: 16 }}>Points start on day one.</p>}
          </details></li>;
        })}</ol>
        <p className="small muted">Tap a player to see how they earned their points.</p>
      </section>

      <section><div className="row"><h2>Group trip</h2><span className="num">{n(trip.km)} km</span></div>
        <div className="meter" role="img" aria-label={`${Math.round(trip.share * 100)}% of the way to ${trip.next ?? trip.last}`}><i style={{ width: `${trip.share * 100}%` }} /></div>
        <p className="muted">{trip.next ? `Everyone's steps have taken you past ${trip.last}. ${trip.next} is about ${n(trip.kmToNext)} km away.` : `You walked all the way to ${trip.last}.`}</p></section>

      <details><summary>How scoring works</summary><div className="gap" style={{ paddingTop: 8 }}>
        <p><strong>Goal, 1,000 over the semester.</strong> Earned by moving toward your own target, up to 100 a week. Only new ground counts, so losing the same weight twice pays once.</p>
        <p><strong>Gym, up to 25 a week.</strong> Each day you train counts toward the number you planned.</p>
        <p><strong>Steps, up to 15 a week.</strong> Full points at your weekly step goal.</p>
        <p><strong>Extra, 10 a week.</strong> Finish the mini-challenge.</p>
        <p><strong>Booster, up to 1.5x.</strong> A good week means all your workouts and at least 80% of your steps. Each one multiplies your booster by 1.05. A missed week drops you two steps.</p>
      </div></details>
    </>
  );
}
