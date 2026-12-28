import Link from "next/link";
import { after } from "next/server";
import { logSteps, logWeight, usePass } from "@/app/actions";
import { ActionForm } from "@/components/form";
import { addDays, daysBetween, prettyDate } from "@/lib/dates";
import { q } from "@/lib/db";
import { loadGame, recap } from "@/lib/game";
import { fromKg } from "@/lib/health";
import { syncPlayer } from "@/lib/hevy/sync";
import { BOOSTER_TOP, RULES, stepPace } from "@/lib/scoring";
import { requirePlayer } from "@/lib/session";

const n = (x: number) => Math.round(x).toLocaleString("en-CA");
export default async function Today() {
  const me = await requirePlayer();
  const [game, [stale]] = await Promise.all([
    loadGame(me),
    q("select 1 from hevy_connections where player_id = $1 and not needs_reconnect and (synced_at is null or synced_at < now() - interval '15 minutes')", [me.id]),
  ]);
  // Quietly catch up with Hevy after the page has loaded.
  if (stale) after(async () => { try { await syncPlayer(me.id); } catch (e) { console.error("Background sync failed", e instanceof Error ? e.message : e); } });

  const { date, season, mine: { data, score } } = game;
  const week = score.weeks.at(-1);
  const pace = game.phase === "on" && week ? stepPace(season, week.week, data.steps, date) : null;
  const story = recap(game);
  const weighed = data.weighIns.find((w) => w.date === date);
  const unit = me.unit;
  return (
    <>
      <div className="row"><h1>{prettyDate(date, { weekday: "long", month: "short", day: "numeric" })}</h1></div>
      {game.phase === "before" && <section className="card hero"><p>The game starts in</p><p className="big num">{daysBetween(date, season.start)} {daysBetween(date, season.start) === 1 ? "day" : "days"}</p><p>Week 1 sets your starting numbers. Weigh in most mornings from {prettyDate(season.start)} and train the lifts you picked.</p></section>}
      {game.phase === "over" && <section className="card hero"><p>That&apos;s the semester. You finished with</p><p className="big num">{n(score.total)}</p><p>points. <Link href="/standings" style={{ color: "inherit" }}>See the final standings</Link></p></section>}

      {pace && week && (
        <section className="card hero" aria-label="Steps">
          {pace.todayLeft > 0
            ? <div><p>Steps to go today</p><p className="big num">{n(pace.todayLeft)}</p><p>{pace.daysLeft === 1 ? "Last day of the week." : "That keeps you on track for the week."}</p></div>
            : <div><p>Steps today</p><p className="big num">{n(pace.doneToday)}</p><p>{pace.total >= pace.goal ? "Weekly goal done." : "That's enough for today. Anything more makes tomorrow easier."}</p></div>}
          <div className="meter" role="img" aria-label={`${n(pace.total)} of ${n(pace.goal)} steps this week`}>
            <i style={{ width: `${Math.min(100, (pace.total / pace.goal) * 100)}%` }} />
            <b style={{ left: `${((week.week.days - pace.daysLeft + 1) / week.week.days) * 100}%` }} />
          </div>
          <div className="row num"><span>{n(pace.total)} this week</span><span>{n(pace.goal)} goal</span></div>
        </section>
      )}

      {week && game.phase === "on" && (
        <div className="pair">
          <section className="card"><h2>Workouts</h2><p className="big stat num">{week.workoutsDone}<span className="muted"> / {week.workoutsPlanned}</span></p>
            <div className="pips" aria-hidden="true">{Array.from({ length: week.workoutsPlanned }, (_, i) => <i key={i} className={i < week.workoutsDone ? "on" : ""} />)}</div>
            <p className="small muted">{week.workoutsDone >= week.workoutsPlanned ? "Done for the week." : `${week.workoutsPlanned - week.workoutsDone} left this week`}</p></section>
          <section className="card"><h2>Booster</h2><p className="big stat num heat">{score.booster.toFixed(2)}x</p>
            <div className="pips hot" aria-hidden="true">{Array.from({ length: BOOSTER_TOP }, (_, i) => <i key={i} className={i < score.streak ? "on" : ""} />)}</div>
            <p className="small muted">{score.streak >= BOOSTER_TOP ? "Maxed out." : week.good ? "This week already counts." : "Finish your workouts and 80% of your steps to raise it."}</p></section>
        </div>
      )}

      {story && (
        <section className="card"><h2>Week {story.week.week.index} recap</h2>
          <p><strong className="num">{n(story.week.total)} points</strong>{story.of > 1 && `, ${["1st", "2nd", "3rd"][story.rank - 1] ?? `${story.rank}th`} of ${story.of}`}. {story.week.good ? "A good week, so your booster went up." : story.week.pass ? "Your life pass kept the booster steady." : story.week.status === "done" ? "Your booster dropped two steps." : "Not a good week yet, but there's still today."}</p>
          <p><strong>Next week:</strong> {story.focus}</p></section>
      )}

      {week && game.phase === "on" && (
        <section className="card"><div className="row"><h2>{week.challenge.title}</h2><span className="small muted">{week.challenge.done ? "Done, +10 points" : "10 points"}</span></div><p>{week.challenge.detail}</p></section>
      )}

      {game.phase !== "over" && (
        <section className="card"><h2>Log something</h2>
          <ActionForm action={logWeight} submit="Save" inline><label>Weight today ({unit})<input name="weight" inputMode="decimal" key={weighed?.kg} defaultValue={weighed ? fromKg(weighed.kg, unit).toFixed(1) : ""} /></label></ActionForm>
          <ActionForm action={logSteps} submit="Save" inline><label>Steps today<input name="steps" inputMode="numeric" key={data.steps[date]} defaultValue={data.steps[date] ?? ""} /></label></ActionForm>
          <details><summary>Fix an earlier day</summary><div className="gap">
            <ActionForm action={logWeight} submit="Save weight"><div className="pair"><label>Day<input type="date" name="date" min={addDays(date, -7)} max={date} defaultValue={addDays(date, -1)} /></label><label>Weight ({unit})<input name="weight" inputMode="decimal" /></label></div></ActionForm>
            <ActionForm action={logSteps} submit="Save steps"><div className="pair"><label>Day<input type="date" name="date" min={addDays(date, -7)} max={date} defaultValue={addDays(date, -1)} /></label><label>Steps<input name="steps" inputMode="numeric" /></label></div></ActionForm>
          </div></details>
          <Link className="button quiet" href="/workout">Log a workout by hand</Link>
        </section>
      )}
      {week && game.phase === "on" && data.passes.length < RULES.passes && (
        <section className="card"><h2>Sick, or buried in exams?</h2><p>A life pass stops a missed week from lowering your booster. You have {RULES.passes - data.passes.length} left for the semester.</p>
          <ActionForm action={usePass} submit="Use a pass" tone="quiet" confirm="Use one of your life passes? This can't be undone."><label>Which week?<select name="week">{[week.week.index, week.week.index - 1].filter((w) => w > 0 && !data.passes.includes(w)).map((w) => <option key={w} value={w}>Week {w}{w === week.week.index ? " (this week)" : " (last week)"}</option>)}</select></label></ActionForm></section>
      )}
    </>
  );
}
