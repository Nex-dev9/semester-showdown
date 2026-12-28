import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { Database, Query } from "../db";
import { AUTH_STUB } from "./auth-stub";

/** An in-memory Postgres with the real schema and privacy rules. */
export async function localDatabase(): Promise<Database> {
  const pg = await PGlite.create();
  await pg.exec(AUTH_STUB);
  await pg.exec(readFileSync(join(process.cwd(), "supabase/migrations/0001_init.sql"), "utf8"));
  const run = (c: { query: PGlite["query"] }): Query => async (text, params) => (await c.query(text, params)).rows as never;
  return { q: run(pg), tx: (fn) => pg.transaction((t) => fn(run(t as never))) as never };
}
