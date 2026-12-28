import "server-only";
import postgres from "postgres";
import { DEMO, env } from "./env";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type Row = Record<string, any>;
export type Query = <T = Row>(text: string, params?: unknown[]) => Promise<T[]>;
export type Database = { q: Query; tx: <T>(fn: (q: Query) => Promise<T>) => Promise<T> };

const store = globalThis as unknown as { __showdownDb?: Promise<Database> };

function connect(): Database {
  // Both settings are for Supabase's transaction pooler: it can't keep prepared statements, and it can
  // hang forever if a second query is sent on a connection before the first is answered.
  const url = env("DATABASE_URL"), local = /@(localhost|127\.0\.0\.1)[:/]/.test(url);
  const sql = postgres(url, { ssl: local ? false : "require", prepare: false, max_pipeline: 1, max: 5, idle_timeout: 20 });
  const run = (s: { unsafe: typeof sql.unsafe }): Query =>
    async (text, params = []) => [...(await s.unsafe(text, params as never[]))] as never;
  return { q: run(sql), tx: (fn) => sql.begin((s) => fn(run(s as never))) as never };
}
export function db(): Promise<Database> {
  return (store.__showdownDb ??= DEMO
    ? import("./demo/database").then((m) => m.demoDatabase())
    : Promise.resolve(connect()));
}
/** Full access. Callers must scope every query to the signed-in player themselves. */
export const q: Query = async (text, params) => (await db()).q(text, params);
export const tx = async <T>(fn: (q: Query) => Promise<T>) => (await db()).tx(fn);

/** Runs as the player, so the database's own privacy rules decide what comes back. */
export const asPlayer = <T>(id: string, fn: (q: Query) => Promise<T>) =>
  tx(async (t) => {
    await t("select set_config('request.jwt.claims', $1, true)", [JSON.stringify({ sub: id, role: "authenticated" })]);
    await t("set local role authenticated");
    return fn(t);
  });
