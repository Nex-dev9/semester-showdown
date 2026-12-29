import { Sub } from "@/components/top";
import { prettyDate } from "@/lib/dates";
import { requireGame } from "@/lib/game";
import { BOOSTER_TOP, CHALLENGES, RULES } from "@/lib/scoring";

const n = (x: number) => Math.round(x).toLocaleString("en-CA");
const Way = ({ title, got, max, children }: { title: string; got: number | null; max: number; children: React.ReactNode }) => (
  <li className="way"><div className="row"><h3>{title}</h3><strong className="num">{got === null ? `Up to ${max}` : `${n(got)} of ${max}`}</strong></div>
    {got !== null && <div className="meter" aria-hidden="true"><i style={{ width: `${Math.min(100, (got / max) * 100)}%` }} /></div>}
    <p className="muted">{children}</p></li>
);
export default async function Points() {
  const game = await requireGame(), { me, mine: { data, score } } = game;
  const w = game.phase === "on" ? score.weeks.at(-1) ?? null : null;
  const goal = data.goalType === "weight" ? "losing weight" : "getting stronger on the lifts you picked";
  const share = Math.round(RULES.goodWeekStepShare * 100);
  return (
    <main className="page plain">
      <Sub title="How points work" href="/leaderboard" back="Leaderboard" />
      <section>
        <h2>{w ? `Your week ${w.week.index} so far` : "Every week works like this"}</h2>
        {w ? <><p className="sum num"><span><b>{n(w.base)}</b> points</span><span>×</span><span><b className="heat">{w.booster.toFixed(2)}</b> booster</span><span>=</span><span><b>{n(w.total)}</b></span></p></>
          : <p>You earn points four ways. Your booster then multiplies the total.</p>}
      </section>
      <section><h2>Four ways to earn</h2>
        <ul>
          <Way title="Your goal" got={w && w.goalPoints} max={RULES.goalPointsWeeklyMax}>Earned by {goal}. Reaching your {me.targetPct}% target is worth {n(RULES.goalPointsTotal)} points over the semester. Only new ground counts, so losing the same weight twice pays once.{(!w || w.week.index === 1) && " Week 1 sets your starting numbers, so goal points begin in week 2."}</Way>
          <Way title="Workouts" got={w && w.workoutPoints} max={RULES.workoutPoints}>You planned {data.weeklyWorkouts} a week. Each day you train earns a share{w ? `, and you've done ${w.workoutsDone} of ${w.workoutsPlanned}` : ""}. Two workouts in one day count once.</Way>
          <Way title="Steps" got={w && w.stepPoints} max={RULES.stepPoints}>Full points at {n(w?.stepGoal ?? game.season.dailySteps * 7)} steps for the week, and a share for anything less.</Way>
          <Way title={w ? `Challenge: ${w.challenge.title}` : "Weekly challenge"} got={w && w.challengePoints} max={RULES.challengePoints}>{w ? w.challenge.detail : "A new small challenge every week."} All or nothing.</Way>
        </ul>
      </section>
      <section><h2>The booster</h2>
        <p>A good week means all your planned workouts and at least {share}% of your step goal. Every good week multiplies your booster by {RULES.boosterStep}, up to {RULES.boosterMax}x after {BOOSTER_TOP} good weeks.</p>
        <div className="pips hot" style={{ maxWidth: "none" }} role="img" aria-label={`${score.streak} of ${BOOSTER_TOP} steps`}>{Array.from({ length: BOOSTER_TOP }, (_, i) => <i key={i} className={i < score.streak ? "on" : ""} />)}</div>
        <p>Miss a week and it drops {RULES.boosterMissPenalty} steps. It never resets to zero. You also get {RULES.passes} life passes for sickness or exams, which stop the drop. They&apos;re in Settings.</p>
      </section>
      <section><h2>Weekly challenges</h2><p className="muted">They take turns in this order, then start again.</p>
        <ul>{CHALLENGES.map((c) => <li key={c.title} className="way"><div className="row"><h3>{c.title}</h3>{w?.challenge.title === c.title && <span className="small muted">This week</span>}</div><p className="muted">{c.detail}</p></li>)}</ul></section>
      <section><h2>Keeping it fair</h2>
        <ul className="gap"><li>Goals use percentages, so weight loss and strength earn at the same pace.</li>
          <li>Losing more than {RULES.maxWeeklyLossPct}% of your body weight a week earns nothing extra.</li>
          <li>Phone and watch steps are never added together.</li>
          <li>Anything you type in can only be changed for 7 days.</li>
          <li>The most points on {prettyDate(game.season.end, { month: "long", day: "numeric" })} wins.</li></ul></section>
    </main>
  );
}
