import Link from "next/link";
import { deletePhoto, sharePhoto } from "@/app/actions";
import { Compare, TakePhoto, type Shot } from "@/components/photos";
import { prettyDate } from "@/lib/dates";
import { q } from "@/lib/db";
import { requirePlayer } from "@/lib/session";

export default async function Photos() {
  const me = await requirePlayer();
  const shots = await q<Shot>("select id, date::text, pose, shared from photos where player_id = $1 order by date desc, created_at desc", [me.id]);
  const canCompare = ["front", "side", "back"].some((p) => shots.filter((s) => s.pose === p).length > 1);
  return (
    <>
      <Link href="/progress">Back to progress</Link>
      <h1>Progress photos</h1>
      <section className="card"><h2>Add a photo</h2><p className="small muted">Photos are private unless you share them. Location data is removed.</p><TakePhoto shots={shots} /></section>
      {canCompare && <section className="card"><h2>Before and after</h2><Compare shots={shots} /></section>}
      {shots.length > 0 && <section className="card"><h2>All photos</h2><ul className="shots">{shots.map((s) => (
        <li key={s.id} className="stack"><img src={`/photos/${s.id}`} alt={`${s.pose}, ${prettyDate(s.date)}`} loading="lazy" />
          <span>{prettyDate(s.date)}, {s.pose}</span><span className="small muted">{s.shared ? "Shared with group" : "Only you"}</span>
          <div className="row"><form action={sharePhoto}><input type="hidden" name="id" value={s.id} /><button className="link">{s.shared ? "Make private" : "Share"}</button></form>
            <form action={deletePhoto}><input type="hidden" name="id" value={s.id} /><button className="link error">Delete</button></form></div></li>
      ))}</ul></section>}
    </>
  );
}
