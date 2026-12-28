import { Icon } from "@/components/icons";
import { prettyDate } from "@/lib/dates";
import { loadGame } from "@/lib/game";
import { requirePlayer } from "@/lib/session";

export default async function Feed() {
  const { feed } = await loadGame(await requirePlayer());
  return (
    <>
      <h1>Feed</h1>
      <section className="card">
        {!feed.length && <p>Nothing yet. Personal records, trophies, weekly wins and shared photos show up here.</p>}
        <ul className="list feed">{feed.map((f) => (
          <li key={f.key}><Icon name={f.kind} /><div className="stack"><p><strong>{f.who}</strong> {f.text}</p><p className="small muted">{prettyDate(f.date, { weekday: "short", month: "short", day: "numeric" })}</p>
            {f.photoId && <img src={`/photos/${f.photoId}`} alt={`Progress photo from ${f.who}`} loading="lazy" />}</div></li>
        ))}</ul>
      </section>
    </>
  );
}
