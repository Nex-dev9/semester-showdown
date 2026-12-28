"use client";
import { useRouter } from "next/navigation";
import { useEffect } from "react";

/** Reloads the numbers when you come back to the app, and shortly after a background Hevy sync. */
export function Fresh({ syncing }: { syncing?: boolean }) {
  const router = useRouter();
  useEffect(() => {
    let left = 0;
    const seen = () => {
      if (document.hidden) left = Date.now();
      else if (left && Date.now() - left > 30_000) router.refresh();
    };
    document.addEventListener("visibilitychange", seen);
    return () => document.removeEventListener("visibilitychange", seen);
  }, [router]);
  useEffect(() => {
    if (!syncing) return;
    const t = setTimeout(() => router.refresh(), 6000);
    return () => clearTimeout(t);
  }, [syncing, router]);
  return null;
}
