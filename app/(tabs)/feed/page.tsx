import { Icon } from "@/components/icons";
import { Top } from "@/components/top";
import { prettyDate } from "@/lib/dates";
import { requireGame } from "@/lib/game";

export default async function Feed() {
  const { feed, me } = await requireGame();
  return (
    <>
      <Top title="Feed" name={me.name} />
      <section>
        {!feed.length && <p>Nothing yet. Personal records, trophies, weekly wins and shared photos show up here.</p>}
        <ul className="feed">{feed.map((f) => (
          <li key={f.key}><Icon name={f.kind} /><div className="stack"><p><strong>{f.who}</strong> {f.text}</p><p className="small muted">{prettyDate(f.date, { weekday: "short", month: "short", day: "numeric" })}</p>
            {f.photoId && <img src={`/photos/${f.photoId}`} alt={`Progress photo from ${f.who}`} loading="lazy" />}</div></li>
        ))}</ul>
      </section>
    </>
  );
}
