import Link from "next/link";
import { after } from "next/server";
import { Fresh } from "@/components/fresh";
import { Icon } from "@/components/icons";
import { Climber } from "@/components/climber";
import { Mountain } from "@/components/mountain";
import { Me } from "@/components/top";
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
  const up = pace ? pace.total / pace.goal : game.phase === "over" ? 1 : 0;
  const camp = pace ? (pace.total - pace.doneToday + pace.todayTarget) / pace.goal : null;
  const story = recap(game), until = daysBetween(date, season.start), rank = game.board.findIndex((b) => b.isYou) + 1;
  return (
    <>
      <Fresh syncing={game.hevyStale} />
      <div className="stage">
        <Mountain camp={camp} label={pace ? `${n(pace.total)} of ${n(pace.goal)} steps up this week's mountain` : "The mountain ahead"}>
          <Climber progress={up} tag={pace ? n(pace.total) : me.name} />
        </Mountain>
        <header className="top"><p>{prettyDate(date, { weekday: "long", month: "short", day: "numeric" })}</p><Me name={me.name} /></header>
        <div className="say">
          {pace ? <>
            <h1 className="big hero">{n(pace.todayLeft > 0 ? pace.todayLeft : pace.doneToday)}</h1>
            <p>{pace.todayLeft > 0 ? "steps to today's camp" : pace.total >= pace.goal ? "steps today. You reached the top!" : "steps today. Camp reached!"}</p>
          </> : game.phase === "before" ? <>
            <h1 className="big hero">{until} {until === 1 ? "day" : "days"}</h1><p>until the climb starts</p>
          </> : <><h1 className="big hero">{n(score.total)}</h1><p>points, {place(rank)} of {game.board.length}. That&apos;s the summit.</p></>}
        </div>
        {on ? <dl className="facts">
          <Link href="/progress?show=workouts"><dd>{on.workoutsDone}/{on.workoutsPlanned}</dd><dt>Workouts</dt></Link>
          <div><dd>{score.booster.toFixed(2)}x</dd><dt>Booster</dt></div>
          <Link href="/leaderboard"><dd>{n(score.total)}</dd><dt>{game.board.length > 1 ? `Points, ${place(rank)}` : "Points"}</dt></Link>
        </dl> : game.phase === "before" && <p className="facts words">Week 1 sets your starting numbers. From {prettyDate(season.start)}, {data.goalType === "weight" ? "weigh in most mornings." : "train the lifts you picked."}</p>}
      </div>

      {game.phase !== "over" && (game.stepsAge === null || game.stepsAge > 48) && (
        <Link className="button quiet" href="/steps">{game.stepsAge === null ? "Set up automatic steps" : `No steps received in ${Math.floor(game.stepsAge / 24)} days. Fix it`}</Link>
      )}

      {story && (
        <section className="callout"><h2>Week {story.week.week.index} recap</h2>
          <p><strong>{n(story.week.total)} points</strong>{story.of > 1 && `, ${place(story.rank)} of ${story.of}`}. {story.week.good ? "A good week, so your booster went up." : story.week.pass ? "Your life pass kept the booster steady." : story.week.status === "done" ? "Your booster dropped two steps." : "Not a good week yet, but there's still today."}</p>
          <p>{story.focus}</p></section>
      )}

      {pace && on && (
        <section aria-label="This week's steps">
          <div className="row"><h2>This week</h2><span className="muted num">{n(pace.total)} of {n(pace.goal)}</span></div>
          <ol className="bars num">{days.map((d) => {
            const count = data.steps[d] ?? 0;
            return <li key={d} className={d === date ? "now" : undefined}>
              <span aria-hidden="true">{count ? `${(count / 1000).toFixed(1)}k` : "\u00a0"}</span>
              <span className="col"><i style={{ height: `${d > date ? 0 : (count / tallest) * 100}%` }} /></span>
              <span><span aria-hidden="true">{prettyDate(d, { weekday: "narrow" })}</span><span className="sr">{prettyDate(d, { weekday: "long" })}: {n(count)} steps</span></span>
            </li>;
          })}</ol>
        </section>
      )}
      {on && (
        <section>
          <div className="row"><div className="stack"><h2>{on.challenge.title}</h2><p className="muted">{on.challenge.detail}</p></div>
            {on.challenge.done ? <span className="tick"><Icon name="check" /><span className="sr">Done</span></span> : <span className="small muted nowrap">10 points</span>}</div>
          <div className="stack" style={{ gap: 8 }}><div className="row"><h2>Booster</h2><span className="small muted">{score.streak >= BOOSTER_TOP ? "Maxed out" : on.good ? "This week already counts" : "Grows with every good week"}</span></div>
            <div className="pips hot" aria-hidden="true">{Array.from({ length: BOOSTER_TOP }, (_, i) => <i key={i} className={i < score.streak ? "on" : ""} />)}</div></div>
        </section>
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
