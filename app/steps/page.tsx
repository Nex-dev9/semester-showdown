import { checkSteps, newHealthKey } from "@/app/actions";
import { ActionForm } from "@/components/form";
import { Segments } from "@/components/segments";
import { Back } from "@/components/top";
import { q } from "@/lib/db";
import { appUrl } from "@/lib/env";
import { requirePlayer } from "@/lib/session";
import { STEPS_SHORTCUT_URL } from "@/lib/shortcut";

const permissions = <li><span>Let Shortcuts read <strong>Steps</strong> when it asks, and choose <strong>Always Allow</strong> for sending to Showdown.</span></li>;
export default async function Steps() {
  const me = await requirePlayer();
  const [key] = await q("select 1 from health_keys where player_id = $1", [me.id]);
  const devices = [
    { name: "Garmin", body: <ol className="steps">
      <li><span>In <strong>Garmin Connect</strong>, open <strong>More &gt; Settings &gt; Connected Apps &gt; Apple Health</strong>.</span></li>
      <li><span>Tap <strong>Connect with Apple Health</strong>, turn on <strong>Steps</strong> and allow it.</span></li>
      <li><span>Sync your watch. Its steps then go to Apple Health after every sync.</span></li></ol> },
    { name: "Fitbit", body: <ol className="steps">
      <li><span>Update the <strong>Google Health</strong> app. Older versions can&apos;t do this.</span></li>
      <li><span>Open <strong>Connections &gt; Apps and services &gt; Apple Health</strong> and tap <strong>Get started</strong>.</span></li>
      <li><span>Turn on <strong>Steps</strong> and allow it to <strong>write</strong> to Apple Health.</span></li></ol> },
    { name: "Apple Watch", body: <p>Nothing to do. Your watch already sends its steps to Apple Health.</p> },
    { name: "iPhone", body: <p>Nothing to do. Your iPhone already counts steps. Keep it on you when you walk.</p> },
  ];
  return (
    <main className="page plain">
      <div><Back href="/settings">Settings</Back><h1>Automatic steps</h1></div>
      <section><h2>1. What counts your steps?</h2><Segments label="Your device" panels={devices} /></section>

      <section><h2>2. Get your key</h2><p>It tells Showdown the steps are yours. Copy it, and don&apos;t share it.</p>
        <ActionForm action={newHealthKey} submit={key ? "Make a new key" : "Get my key"} tone="quiet" confirm={key ? "Make a new key? Any Shortcut using your old key stops working until you paste in the new one." : undefined} /></section>

      <section><h2>3. Add the Shortcut</h2>
        {STEPS_SHORTCUT_URL ? <><a className="button" href={STEPS_SHORTCUT_URL}>Add Showdown Steps</a>
          <ol className="steps"><li><span>Tap <strong>Add Shortcut</strong> and paste your key when it asks.</span></li><li><span>Open the Shortcuts app and run it once.</span></li>{permissions}</ol></>
          : <ol className="steps">
            <li><span>In the Shortcuts app, tap <strong>+</strong> and name it <strong>Showdown Steps</strong>.</span></li>
            <li><span>Add a <strong>Text</strong> action and paste your key into it.</span></li>
            <li><span>Add <strong>Find Health Samples</strong>. Set the type to <strong>Steps</strong> and add the filter <strong>Start Date is in the last 7 days</strong>. Leave Group By on <strong>None</strong> and Limit off.</span></li>
            <li><span>Add <strong>Get Contents of URL</strong> with <code style={{ overflowWrap: "anywhere" }}>{appUrl()}/api/health</code>. Open its options, set Method to <strong>POST</strong> and Request Body to <strong>JSON</strong>.</span></li>
            <li><span className="stack" style={{ gap: 8 }}><span>Add four <strong>Text</strong> fields to the body, named exactly like this:</span>
              <span><code>key</code>: the <strong>Text</strong> from step 2</span>
              <span><code>counts</code>: <strong>Health Samples</strong>, then tap it and pick <strong>Value</strong></span>
              <span><code>days</code>: <strong>Health Samples</strong>, tap it, pick <strong>Start Date</strong>, format <strong>ISO 8601</strong></span>
              <span><code>sources</code>: <strong>Health Samples</strong>, tap it, pick <strong>Source</strong></span></span></li>
            <li><span>Run it once.</span></li>{permissions}</ol>}
        <ActionForm action={checkSteps} submit="Check it worked" /></section>

      <section><h2>4. Make it run every day</h2>
        <ol className="steps">
          <li><span>In Shortcuts, open <strong>Automation</strong> and tap <strong>+</strong>.</span></li>
          <li><span>Pick <strong>App</strong>, choose one you open every day, such as Instagram or Messages, and select <strong>Is Opened</strong>.</span></li>
          <li><span>Select <strong>Run Immediately</strong>, turn off <strong>Notify When Run</strong>, and choose <strong>Showdown Steps</strong>.</span></li>
        </ol>
        <p className="small muted">Your iPhone locks Health data while the screen is locked, so a set time like midnight often fails. Opening an app is much more reliable. Each run resends the last 7 days, so a missed day fills itself in.</p></section>

      <section><h2>How steps are counted</h2><p>If your phone and watch both count a walk, Showdown never adds them together. Each day uses whichever device counted the most.</p></section>
    </main>
  );
}
