import Link from "next/link";
import { Icon } from "./icons";
import { Ridge } from "./mountain";

export const Me = ({ name }: { name: string }) => <Link className="me" href="/settings" prefetch aria-label="Settings">{[...name][0]?.toUpperCase()}</Link>;
export const Top = ({ title, name }: { title: string; name: string }) => (
  <header className="top"><Ridge /><h1>{title}</h1><Me name={name} /></header>
);
/** Title for screens you open from another one. */
export const Sub = ({ title, href, back }: { title: string; href?: string; back?: string }) => (
  <header className="top sub"><Ridge /><div>{href && <Link className="back" href={href}><Icon name="back" />{back}</Link>}<h1>{title}</h1></div></header>
);
export const Bones = ({ scene }: { scene?: boolean }) => (
  <>
    <div className={scene ? "bone-sky tall" : "bone-sky"} role="status" aria-label="Loading"><Ridge /></div>
    {[1, 2, 3].map((n) => <div key={n} className="bone" />)}
  </>
);
