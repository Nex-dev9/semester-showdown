import Link from "next/link";
import { Icon } from "./icons";

export const Top = ({ title, name }: { title: string; name: string }) => (
  <header className="top"><h1>{title}</h1><Link className="me" href="/settings" prefetch aria-label="Settings">{[...name][0]?.toUpperCase()}</Link></header>
);
export const Back = ({ href, children }: { href: string; children: string }) => <Link className="back" href={href}><Icon name="back" />{children}</Link>;
export const Bones = () => (
  <div className="gap" aria-label="Loading" role="status" style={{ gap: 28 }}>
    <div className="bone" style={{ height: 34, width: "45%" }} /><div className="bone" style={{ height: 150 }} />
    {[1, 2, 3].map((n) => <div key={n} className="bone" style={{ height: 56 }} />)}
  </div>
);
