"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Icon } from "./icons";
import { LogButton } from "./log-sheet";

const TABS = [["/", "Today", "today"], ["/leaderboard", "Leaders", "standings"], null, ["/progress", "Progress", "progress"], ["/feed", "Feed", "feed"]] as const;
export function Tabs({ demoDate }: { demoDate?: string }) {
  const path = usePathname();
  return (
    <nav className="tabs" aria-label="Main">
      <ul>{TABS.map((t) => t
        ? <li key={t[0]}><Link href={t[0]} prefetch aria-current={path === t[0] ? "page" : undefined}><Icon name={t[2]} />{t[1]}</Link></li>
        : <li key="log"><LogButton demoDate={demoDate} /></li>)}</ul>
    </nav>
  );
}
