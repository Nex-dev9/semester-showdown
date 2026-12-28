"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Icon } from "./icons";

const TABS = [["/", "Today", "today"], ["/standings", "Standings", "standings"], ["/progress", "Progress", "progress"], ["/feed", "Feed", "feed"], ["/settings", "Settings", "settings"]] as const;
export function Tabs() {
  const path = usePathname();
  return (
    <nav className="tabs" aria-label="Main">
      <ul>{TABS.map(([href, label, icon]) => (
        <li key={href}><Link href={href} aria-current={(href === "/" ? path === "/" || path === "/workout" : path.startsWith(href)) ? "page" : undefined}><Icon name={icon} />{label}</Link></li>
      ))}</ul>
    </nav>
  );
}
