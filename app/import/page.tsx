import { newHealthKey } from "@/app/actions";
import { ActionForm } from "@/components/form";
import { ImportForm } from "@/components/import-form";
import { Back } from "@/components/top";
import { q } from "@/lib/db";
import { appUrl } from "@/lib/env";
import { requirePlayer } from "@/lib/session";

export default async function Import() {
  const me = await requirePlayer();
  const [key] = await q("select 1 from health_keys where player_id = $1", [me.id]);
  return (
    <main className="page plain">
      <div><Back href="/">Today</Back><h1>Import from Hevy</h1></div>
      <section>
        <ol className="steps">
          <li><span>In Hevy, open <strong>Profile &gt; Settings &gt; Export &amp; Import Data</strong>.</span></li>
          <li><span>Tap <strong>Export Data</strong>, then <strong>Export Workouts</strong>, and save it to Files.</span></li>
          <li><span>Come back here and choose that file.</span></li>
        </ol>
        <ImportForm />
        <p className="small muted">Once a week is enough. Every workout counts on the day you did it, and importing again never doubles anything. Hevy&apos;s <strong>Export Measurements</strong> file works here too, for your weight.</p>
      </section>
      <section>
        <h2>Skip the file picker</h2>
        <p>Set this up once on your iPhone, and you can send the export straight from Hevy&apos;s share menu.</p>
        <details><summary>Build the Shortcut</summary><div className="gap">
          <ol className="steps">
            <li><span>Get your key below and copy it.</span></li>
            <li><span>In the Shortcuts app, make a new shortcut named <strong>Send to Showdown</strong>. Tap the <strong>i</strong> button and turn on <strong>Show in Share Sheet</strong>.</span></li>
            <li><span>Add <strong>Get Contents of URL</strong> with <code style={{ overflowWrap: "anywhere" }}>{appUrl()}/api/import</code>.</span></li>
            <li><span>Open its options. Set Method to <strong>POST</strong>. Add a header named <code>Authorization</code> with <code>Bearer</code>, a space, then your key.</span></li>
            <li><span>Set Request Body to <strong>File</strong>, and choose <strong>Shortcut Input</strong> as the file.</span></li>
            <li><span>Add <strong>Show Notification</strong> with the contents of the URL.</span></li>
          </ol>
          <p>After that: export in Hevy, then tap <strong>Send to Showdown</strong> in the share menu.</p>
          <ActionForm action={newHealthKey} submit={key ? "Make a new key" : "Get my key"} tone="quiet" confirm={key ? "Make a new key? Any Shortcut using your old key, including automatic steps, stops working until you paste in the new one." : undefined} />
          <p className="small muted">This is the same key the automatic steps Shortcut uses.</p>
        </div></details>
      </section>
    </main>
  );
}
