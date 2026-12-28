import Link from "next/link";
import { after } from "next/server";
import { Fresh } from "@/components/fresh";
import { Icon } from "@/components/icons";
import { Top } from "@/components/top";
import { addDays, daysBetween, prettyDate } from "@/lib/dates";
import { recap, requireGame } from "@/lib/game";
import { syncPlayer } from "@/lib/hevy/sync";
import { BOOSTER_TOP, stepPace } from "@/lib/scoring";

const n = (x: number) => Math.round(x).toLocaleString("en-CA");
const place = (r: number) => ["1st", "2nd", "3rd"][r - 1] ?? `${r}th`;
export default async function Today() {
  const game = await requireGame();
  const { me, date, season, mine: { data, score } } = game;
  // Quietly catch up with Hevy after the page has loaded.
  if (game.hevyStale) after(async () => { try { await syncPlayer(me.id); } catch (e) { console.error("Background sync failed", e instanceof Error ? e.message : e); } });

  const week = score.weeks.at(-1), on = game.phase === "on" && week ? week : null;
  const pace = on && stepPace(season, on.week, data.steps, date);
  const days = on ? Array.from({ length: on.week.days }, (_, i) => addDays(on.week.start, i)) : [];
  const tallest = Math.max(season.dailySteps, ...days.map((d) => data.steps[d] ?? 0));
  const recent = [...game.mine.workouts].reverse().slice(0, 4);
  const story = recap(game), until = daysBetween(date, season.start), rank = game.board.findIndex((b) => b.isYou) + 1;
  return (
    <>
      <Fresh syncing={game.hevyStale} />
      <Top title={prettyDate(date, { weekday: "long", month: "short", day: "numeric" })} name={me.name} />

      {game.phase === "before" && <section><p className="muted">The game starts in</p><p className="big hero">{until} {until === 1 ? "day" : "days"}</p>
        <p>Week 1 sets your starting numbers. From {prettyDate(season.start)}, {data.goalType === "weight" ? "weigh in most mornings." : "train the lifts you picked."}</p></section>}
      {game.phase === "over" && <section><p className="muted">You finished with</p><p className="big hero">{n(score.total)}</p><p>points, {place(rank)} of {game.board.length}. That&apos;s the semester.</p></section>}

      {pace && on && (
        <section aria-label="Steps">
          <div className="stack">
            <p className="muted">{pace.todayLeft > 0 ? "Steps to go today" : "Steps today"}</p>
            <p className="big hero">{n(pace.todayLeft > 0 ? pace.todayLeft : pace.doneToday)}</p>
          </div>
          <ol className="bars num">{days.map((d) => {
            const count = data.steps[d] ?? 0;
            return <li key={d} className={d === date ? "now" : undefined}>
              <span aria-hidden="true">{count ? `${(count / 1000).toFixed(1)}k` : " "}</span>
              <span className="col"><i style={{ height: `${d > date ? 0 : (count / tallest) * 100}%` }} /></span>
              <span><span aria-hidden="true">{prettyDate(d, { weekday: "narrow" })}</span><span className="sr">{prettyDate(d, { weekday: "long" })}: {n(count)} steps</span></span>
            </li>;
          })}</ol>
          <p className="muted small num">{pace.total >= pace.goal ? `Weekly goal done: ${n(pace.total)} steps.` : `${n(pace.total)} of ${n(pace.goal)} this week${pace.todayLeft > 0 ? "" : ". That's enough for today"}.`}</p>
        </section>
      )}

      {game.phase !== "over" && (game.stepsAge === null || game.stepsAge > 48) && (
        <Link className="button quiet" href="/steps">{game.stepsAge === null ? "Set up automatic steps" : `No steps received in ${Math.floor(game.stepsAge / 24)} days. Fix it`}</Link>
      )}

      {story && (
        <section className="callout"><h2>Week {story.week.week.index} recap</h2>
          <p><strong>{n(story.week.total)} points</strong>{story.of > 1 && `, ${place(story.rank)} of ${story.of}`}. {story.week.good ? "A good week, so your booster went up." : story.week.pass ? "Your life pass kept the booster steady." : story.week.status === "done" ? "Your booster dropped two steps." : "Not a good week yet, but there's still today."}</p>
          <p>{story.focus}</p></section>
      )}

      {on && (
        <ul className="rows">
          <li><Link className="item" href="/progress?show=workouts"><div><h2>Workouts</h2><div className="pips" aria-hidden="true">{Array.from({ length: on.workoutsPlanned }, (_, i) => <i key={i} className={i < on.workoutsDone ? "on" : ""} />)}</div></div>
            <span className="big value">{on.workoutsDone} of {on.workoutsPlanned}</span></Link></li>
          <li className="item"><div><h2>Booster</h2><div className="pips hot" aria-hidden="true">{Array.from({ length: BOOSTER_TOP }, (_, i) => <i key={i} className={i < score.streak ? "on" : ""} />)}</div></div>
            <span className="big value heat">{score.booster.toFixed(2)}x</span></li>
          <li className="item"><div className="stack"><h2>{on.challenge.title}</h2><p className="small muted">{on.challenge.detail}</p></div>
            {on.challenge.done ? <span className="tick"><Icon name="check" /><span className="sr">Done</span></span> : <span className="small muted">10 points</span>}</li>
          <li><Link className="item" href="/standings"><div className="stack"><h2>Points</h2><p className="small muted">{game.board.length > 1 ? `${place(rank)} of ${game.board.length}` : "Invite friends from Settings"}</p></div>
            <span className="big value">{n(score.total)}</span></Link></li>
        </ul>
      )}
      {game.phase === "before" && (
        <section><h2>Your recent workouts</h2>
          {recent.length ? <><ul className="rows">{recent.map((w) => <li key={w.id}><Link className="item" href="/progress?show=workouts"><span>{w.title}</span><span className="small muted">{prettyDate(w.date, { weekday: "short", month: "short", day: "numeric" })}</span></Link></li>)}</ul>
            <p className="small muted">These set your starting strength. Workouts earn points from {prettyDate(season.start)}.</p></>
            : <p>None yet. <Link href="/import">Import from Hevy</Link> to bring them in.</p>}</section>
      )}
      {game.phase === "before" && game.board.length < 2 && <Link className="button" href="/settings">Invite your friends</Link>}
    </>
  );
}
