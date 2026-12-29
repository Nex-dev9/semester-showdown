"use client";
import { usePathname } from "next/navigation";
import { Bones } from "@/components/top";
export default function Loading() {
  const path = usePathname();
  return <Bones scene={path === "/" || path === "/leaderboard"} />;
}
