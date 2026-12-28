import Link from "next/link";
import { deleteAccount, disconnectHevy, logOut, newHealthKey, newInvite, saveProfile, syncHevy, usePass } from "@/app/actions";
import { ActionForm } from "@/components/form";
import { GoalForm } from "@/components/goal-form";
import { Back } from "@/components/top";
import { addDays, prettyDate } from "@/lib/dates";
import { q } from "@/lib/db";
import { appUrl, hevyReady } from "@/lib/env";
import { goalFormData } from "@/lib/goal-form-data";
import { RULES, weekOf } from "@/lib/scoring";
import { requirePlayer } from "@/lib/session";
import { today } from "@/lib/today";

const HEVY: Record<string, string> = {
  connected: "Hevy is connected and your workouts are here.", declined: "You didn't approve the connection, so nothing changed.",
  failed: "Hevy didn't connect. Try again.", taken: "That Hevy account is already connected to another player.",
  later: "Hevy is connected, but the first sync didn't finish. Tap Sync now.", unavailable: "Hevy isn't set up for this app yet.",
};
const when = (d: string | Date | null) => (d ? new Intl.DateTimeFormat("en-CA", { dateStyle: "medium", timeStyle: "short", timeZone: "Etc/GMT+6" }).format(new Date(d)) : "never");
export default async function Settings({ searchParams }: { searchParams: Promise<{ hevy?: string }> }) {
  const me = await requirePlayer(), note = HEVY[(await searchParams).hevy ?? ""];
  const [[hevy], [key], goal, passes] = await Promise.all([
    q("select username, synced_at, needs_reconnect from hevy_connections where player_id = $1", [me.id]),
    q("select last_used_at from health_keys where player_id = $1", [me.id]), goalFormData(me),
    q<{ week: number }>("select week from passes where player_id = $1", [me.id]),
  ]);
  const a = addDays(me.group.start, 6), b = addDays(me.joined, 6), locks = a > b ? a : b;
  const now = weekOf({ start: me.group.start, end: me.group.end, dailySteps: me.group.dailySteps }, today());
  const used = passes.map((p) => p.week), left = RULES.passes - used.length;
  const choices = now ? [now.index, now.index - 1].filter((w) => w > 0 && !used.includes(w)) : [];
  const linked = hevy && !hevy.needs_reconnect;
  const Row = ({ title, value, open, children }: { title: string; value?: string; open?: boolean; children: React.ReactNode }) => (
    <li><details open={open}><summary><span>{title}</span>{value && <span className="small muted" style={{ fontWeight: 400 }}>{value}</span>}</summary><div className="gap body">{children}</div></details></li>
  );
  return (
    <main className="page plain">
      <div><Back href="/">Today</Back><h1>Settings</h1></div>
      {note && <p className="note callout" role="status">{note}</p>}
      <ul className="settings">
        <Row title="Invite friends"><p>Send them this link and code:</p><p className="secret">{appUrl()}/join<br />{me.group.inviteCode}</p>
          {me.isOwner && <ActionForm action={newInvite} submit="Change the code" tone="quiet" />}</Row>

        <Row title="Hevy" value={linked ? "Connected" : hevyReady() ? "Not connected" : "Import"} open={!!note}>
          {linked ? <>
            <p>Connected{hevy.username && <> as <strong>{hevy.username}</strong></>}. New workouts arrive on their own. Last checked {when(hevy.synced_at)}.</p>
            <ActionForm action={syncHevy} submit="Sync now" />
            <ActionForm action={disconnectHevy} submit="Disconnect" tone="danger" confirm="Disconnect Hevy? Workouts and weigh-ins that came from Hevy will be deleted here, and your score will change." />
            <p className="small muted">To remove access on Hevy&apos;s side too, open Hevy&apos;s settings and look under Apps and AI plugins.</p>
          </> : hevyReady() ? <><p>{hevy ? "Hevy signed you out. Connect again to keep syncing." : "Sign in to Hevy once and your workouts show up here on their own."}</p><a className="button" href="/api/hevy/connect">Connect Hevy</a></>
            : <><p>Export your workouts from Hevy and send them here about once a week. You don&apos;t need Hevy Pro.</p><Link className="button" href="/import">Import from Hevy</Link></>}</Row>

        <Row title="Automatic steps" value={key?.last_used_at ? "On" : "Off"}>
          <p>An iPhone Shortcut can send your step counts every day.{key ? ` Last received: ${when(key.last_used_at)}.` : ""}</p>
          <ActionForm action={newHealthKey} submit={key ? "Make a new key" : "Get my key"} tone="quiet" confirm={key ? "Make a new key? Any Shortcut using your old key stops working until you paste in the new one." : undefined} />
          <h3>Build the Shortcut</h3><ol className="steps">
            <li><span>In the Shortcuts app, make a new shortcut and add <strong>Find Health Samples</strong>. Choose Steps, Start Date in the last 7 days, and Group By Day.</span></li>
            <li><span>Add <strong>Repeat with Each</strong> using those samples.</span></li>
            <li><span>Inside it, add <strong>Text</strong>: the item&apos;s Start Date, a comma, then its Value. Set the date to a custom format of <code>yyyy-MM-dd</code>.</span></li>
            <li><span>After End Repeat, add <strong>Combine Text</strong> on Repeat Results, split by new lines.</span></li>
            <li><span>Add <strong>Get Contents of URL</strong> with <code style={{ overflowWrap: "anywhere" }}>{appUrl()}/api/health</code>. Method POST. Add a header named <code>Authorization</code> set to <code>Bearer</code>, a space, then your key.</span></li>
            <li><span>Set Request Body to JSON and add a text field named <code>steps</code> with the combined text.</span></li>
            <li><span>Run it once and allow access to Health. Then under Automation, run it daily at a time your phone is usually unlocked, set to Run Immediately.</span></li>
          </ol></Row>

        <Row title="Goal" value={me.goalType === "weight" ? `Lose ${me.targetPct}%` : `${me.targetPct}% stronger`}>
          {today() > locks ? <p>{me.goalType === "weight" ? `Lose ${me.targetPct}% of your body weight` : `Raise your lifts by ${me.targetPct}%`}, training {me.weeklyWorkouts} times a week. Goals locked after {prettyDate(locks)}.</p>
            : <><p className="small muted">You can change this until the end of {prettyDate(locks)}.</p><GoalForm {...goal} submit="Save goal" /></>}</Row>

        <Row title="Life passes" value={`${left} left`}>
          <p>Sick, or buried in exams? A pass stops a missed week from lowering your booster.</p>
          {left > 0 && choices.length > 0 ? <ActionForm action={usePass} submit="Use a pass" tone="quiet" confirm="Use one of your life passes? This can't be undone."><label>Which week?<select name="week">{choices.map((w) => <option key={w} value={w}>Week {w}{w === now!.index ? " (this week)" : " (last week)"}</option>)}</select></label></ActionForm>
            : <p className="muted">{left > 0 ? "You can use one once the game is running." : "You've used both."}</p>}</Row>

        <Row title="Name and privacy" value={me.name}>
          <ActionForm action={saveProfile} submit="Save">
            <label>Name<input name="name" defaultValue={me.name} maxLength={30} required /></label>
            <label>Units<select name="unit" defaultValue={me.unit}><option value="lb">lb</option><option value="kg">kg</option></select></label>
            <label className="check"><input type="checkbox" name="showWeight" defaultChecked={me.showWeight} />Show my weight to the group</label>
            <p className="small muted">Points and your booster are always visible. Photos are shared one at a time, from the Photos page.</p>
          </ActionForm></Row>

        <Row title="Delete account"><ActionForm action={deleteAccount} submit="Delete everything" tone="danger"><p>This permanently deletes your photos, weigh-ins, workouts and points.</p><label>Type delete to confirm<input name="confirm" autoCapitalize="none" autoComplete="off" /></label></ActionForm></Row>
      </ul>
      <form action={logOut} className="gap"><button className="quiet">Log out</button></form>
    </main>
  );
}
