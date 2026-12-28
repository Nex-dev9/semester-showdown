import postgres from "postgres";
import { readFileSync } from "node:fs";
import { AUTH_STUB } from "../lib/demo/auth-stub";
import { localDatabase } from "../lib/demo/pglite";
import { db, q } from "../lib/db";

/** Uses in-memory Postgres, or a throwaway real one when TEST_DATABASE_URL is set. */
export async function useTestDatabase() {
  const g = globalThis as unknown as { __showdownDb?: unknown };
  const url = process.env.TEST_DATABASE_URL;
  if (url) {
    const name = "t" + Date.now() + Math.floor(Math.random() * 1e6), admin = postgres(url);
    await admin.unsafe(`create database ${name}`);
    const u = new URL(url); u.pathname = "/" + name;
    const s = postgres(u.toString(), { onnotice: () => {} });
    const [roles] = await s`select 1 from pg_roles where rolname = 'authenticated'`;
    await s.unsafe(roles ? AUTH_STUB.replace("create role anon; create role authenticated;", "") : AUTH_STUB);
    await s.unsafe(readFileSync("supabase/migrations/0001_init.sql", "utf8"));
    await s.end(); await admin.end();
    process.env.DATABASE_URL = u.toString();
    g.__showdownDb = undefined;
    await db();
  } else g.__showdownDb = localDatabase();
}
export async function addGroup(code: string) {
  return (await q("insert into groups (name, invite_code) values ('G', $1) returning id", [code]))[0].id as string;
}
export async function addPlayer(groupId: string, name: string, o: { goal?: string; showWeight?: boolean } = {}) {
  const [u] = await q("insert into auth.users (email) values ($1) returning id", [`${name}-${Math.random()}@example.com`]);
  await q("insert into players (id, group_id, display_name, goal_type, show_weight) values ($1,$2,$3,$4,$5)", [u.id, groupId, name, o.goal ?? "weight", o.showWeight ?? false]);
  await q("insert into player_private (player_id, target_pct, height_cm) values ($1, 5, 180)", [u.id]);
  return u.id as string;
}
