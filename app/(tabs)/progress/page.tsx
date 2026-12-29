import Link from "next/link";
import { deleteWorkout } from "@/app/actions";
import { LineChart } from "@/components/chart";
import { Segments } from "@/components/segments";
import { Top } from "@/components/top";
import { addDays, prettyDate } from "@/lib/dates";
import { requireGame } from "@/lib/game";
import { fromKg, showWeight } from "@/lib/health";
import { liftHistory, weightTrend } from "@/lib/scoring";

export default async function Progress({ searchParams }: { searchParams: Promise<{ show?: string }> }) {
  const show = (await searchParams).show;
  const game = await requireGame(), { me, mine: { data, score, workouts } } = game, { unit } = me;
  const val = (kg: number) => +fromKg(kg, unit).toFixed(1);
  const dots = data.weighIns.map((w) => ({ date: w.date, value: val(w.kg) }));
  const trend = data.weighIns.map((w) => ({ date: w.date, value: val(weightTrend(data.weighIns, w.date)!) }));
  const names = data.lifts.length ? data.lifts : [...new Set(workouts.flatMap((w) => w.exercises.map((e) => e.name)))].slice(0, 3).map((name) => ({ name }));
  const lifts = names.map((l) => ({ name: l.name, points: liftHistory(workouts, l).map((h) => ({ date: h.date, value: val(h.max) })) }));
  const { change } = score, recent = [...workouts].reverse().slice(0, 12);

  const weight = { name: "Weight", body: trend.length
    ? <div className="gap"><LineChart points={trend} dots={dots} unit={unit} label="7-day average" /><p className="small muted">The line is your 7-day average. Dots are single weigh-ins.</p></div>
    : <p>No weigh-ins yet. Tap + to add one, or log your weight in Hevy.</p> };
  const strength = { name: "Lifts", body: <div className="gap" style={{ gap: 28 }}>
    {!lifts.length && <p>Your lifts show up here after your first workout.</p>}
    {lifts.map((l) => <div key={l.name} className="gap"><h2>{l.name}</h2>{l.points.length ? <LineChart points={l.points} unit={unit} label={l.name} /> : <p className="muted">Nothing logged yet.</p>}</div>)}
    {lifts.length > 0 && <p className="small muted">Estimated one-rep max, from sets of 10 reps or fewer.</p>}
  </div> };
  const gym = { name: "Workouts", body: recent.length ? <ul className="rows">{recent.map((w) => (
    <li key={w.id}><details><summary style={{ padding: "12px 0" }}><span className="stack"><span>{w.title}</span><span className="small muted" style={{ fontWeight: 400 }}>{prettyDate(w.date, { weekday: "short", month: "short", day: "numeric" })}{w.minutes ? `, ${w.minutes} min` : ""}{w.source === "hevy" ? ", from Hevy" : ""}</span></span></summary>
      <ul className="gap small" style={{ paddingBottom: 16 }}>{w.exercises.map((e, i) => <li key={i}><strong>{e.name}</strong><br /><span className="num muted">{e.sets.filter((s) => s.type !== "warmup").map((s) => [s.kg ? showWeight(s.kg, unit) : null, s.reps ? `${s.reps} reps` : null].filter(Boolean).join(" × ") || "done").join(", ")}</span></li>)}</ul>
      {w.source === "manual" && w.date >= addDays(game.date, -7) && <form action={deleteWorkout}><input type="hidden" name="id" value={w.id} /><button className="link error">Delete workout</button></form>}
    </details></li>))}</ul> : <p>Nothing yet. <Link href="/import">Import from Hevy</Link>, or tap + to type one in.</p> };
  return (
    <>
      <Top title="Progress" name={me.name} />
      <section>
        <div className="stack"><p className="muted">{me.goalType === "weight" ? "Weight lost" : "Strength gained"}</p>
          <p className="big" style={{ fontSize: 56 }}>{change === null ? "0.0%" : `${change < -0.05 ? "−" : ""}${Math.abs(change).toFixed(1)}%`}</p></div>
        <div className="meter" role="img" aria-label={`${Math.round(score.goalPointsBanked / 10)}% of goal points earned`}><i style={{ width: `${score.goalPointsBanked / 10}%` }} /></div>
        <p className="small muted num">Goal: {me.targetPct}%. {change === null ? (me.goalType === "weight" ? "Weigh in during week 1 to set your start." : "Train your lifts in week 1 to set your start.") : `${Math.round(score.goalPointsBanked)} of 1,000 goal points earned.`}</p>
      </section>
      <section><Segments key={show} label="Progress" start={show === "workouts" ? 2 : 0} panels={me.goalType === "weight" ? [weight, strength, gym] : [strength, weight, gym]} /></section>
      <Link className="button quiet" href="/progress/photos">Progress photos</Link>
    </>
  );
}
