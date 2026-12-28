import Link from "next/link";
import { deleteWorkout } from "@/app/actions";
import { LineChart } from "@/components/chart";
import { addDays, prettyDate } from "@/lib/dates";
import { q } from "@/lib/db";
import { loadGame } from "@/lib/game";
import { fromKg, showWeight } from "@/lib/health";
import { liftHistory, weightTrend, type Exercise } from "@/lib/scoring";
import { requirePlayer } from "@/lib/session";

export default async function Progress() {
  const me = await requirePlayer();
  const [game, recent] = await Promise.all([
    loadGame(me),
    q<{ id: string; title: string; date: string; minutes: number | null; source: string; exercises: Exercise[] }>("select id, title, date::text, minutes, source, exercises from workouts where player_id = $1 order by date desc, id limit 12", [me.id]),
  ]);
  const { data, score } = game.mine, { unit } = me;
  const val = (kg: number) => +fromKg(kg, unit).toFixed(1);
  const dots = data.weighIns.map((w) => ({ date: w.date, value: val(w.kg) }));
  const trend = data.weighIns.map((w) => ({ date: w.date, value: val(weightTrend(data.weighIns, w.date)!) }));
  const names = data.lifts.length ? data.lifts : [...new Set(data.workouts.flatMap((w) => w.exercises.map((e) => e.name)))].slice(0, 3).map((name) => ({ name }));
  const lifts = names.map((l) => ({ name: l.name, points: liftHistory(data.workouts, l).map((h) => ({ date: h.date, value: val(h.max) })) }));
  const change = score.change;
  return (
    <>
      <h1>Your progress</h1>
      <section className="card"><h2>{me.goalType === "weight" ? "Weight-loss goal" : "Strength goal"}</h2>
        <p className="big stat num">{change === null ? "Not started" : `${change < 0 ? "−" : ""}${Math.abs(change).toFixed(1)}%`}<span className="muted" style={{ fontSize: 18 }}> of {me.targetPct}%</span></p>
        <div className="meter" role="img" aria-label={`${Math.round(score.goalPointsBanked / 10)}% of goal points earned`}><i style={{ width: `${score.goalPointsBanked / 10}%` }} /></div>
        <p className="small muted">{Math.round(score.goalPointsBanked)} of 1,000 goal points earned. {change === null && (me.goalType === "weight" ? "Weigh in during week 1 to set your start." : "Train your lifts during week 1 to set your start.")}</p></section>

      <Link className="button" href="/progress/photos">Progress photos</Link>

      <section className="card"><h2>Weight</h2>
        {trend.length ? <><p className="small muted">The line is your 7-day average. Dots are single weigh-ins.</p><LineChart points={trend} dots={dots} unit={unit} label="7-day average" /></> : <p>No weigh-ins yet. Add one from Today, or log your weight in Hevy.</p>}</section>

      <section className="card"><h2>Lifts</h2><p className="small muted">Estimated one-rep max, worked out from your sets of 10 reps or fewer.</p>
        {!lifts.length && <p>No lifts yet. They show up here after your first workout.</p>}
        {lifts.map((l) => <div key={l.name} className="gap"><h3>{l.name}</h3>{l.points.length ? <LineChart points={l.points} unit={unit} label={l.name} /> : <p>Nothing logged for this one yet.</p>}</div>)}</section>

      <section className="card"><h2>Recent workouts</h2>
        {!recent.length && <p>Nothing yet. <Link href="/settings">Connect Hevy</Link> or <Link href="/workout">log one by hand</Link>.</p>}
        <ul className="list">{recent.map((w) => (
          <li key={w.id}><details><summary style={{ color: "inherit" }}><span className="stack" style={{ flex: 1 }}><span>{w.title}</span><span className="small muted" style={{ fontWeight: 400 }}>{prettyDate(w.date, { weekday: "short", month: "short", day: "numeric" })}{w.minutes ? `, ${w.minutes} min` : ""}, {w.exercises.length} {w.exercises.length === 1 ? "exercise" : "exercises"}{w.source === "hevy" ? ", from Hevy" : ""}</span></span></summary>
            <ul className="gap small" style={{ paddingTop: 8 }}>{w.exercises.map((e, i) => <li key={i}><strong>{e.name}</strong><br /><span className="num">{e.sets.filter((s) => s.type !== "warmup").map((s) => [s.kg ? showWeight(s.kg, unit) : null, s.reps ? `${s.reps} reps` : null].filter(Boolean).join(" × ") || "done").join(", ")}</span></li>)}</ul>
            {w.source === "manual" && w.date >= addDays(game.date, -7) && <form action={deleteWorkout}><input type="hidden" name="id" value={w.id} /><button className="link error">Delete workout</button></form>}
          </details></li>
        ))}</ul></section>
    </>
  );
}
