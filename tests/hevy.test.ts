import { beforeEach, describe, expect, it, vi } from "vitest";
import { hevySignature, seal, unseal } from "../lib/crypto";
import { q } from "../lib/db";
import { accessToken, disconnect, saveConnection, syncPlayer } from "../lib/hevy/sync";
import { addGroup, addPlayer, useTestDatabase } from "./setup-db";

const pending: Promise<unknown>[] = [];
vi.mock("next/server", () => ({ after: (f: () => Promise<unknown>) => void pending.push(f()) }));
process.env.TOKEN_KEY = Buffer.alloc(32, 7).toString("base64");
Object.assign(process.env, { HEVY_CLIENT_ID: "id", HEVY_CLIENT_SECRET: "secret", APP_URL: "https://app.test" });

const workout = (id: string, start: string, kg = 100) => ({
  id, title: "Push", start_time: start, end_time: start.replace("T18", "T19"), extra: "ignored",
  exercises: [{ index: 0, title: "Bench Press (Barbell)", exercise_template_id: "79D0BB3A", sets: [{ index: 0, type: "normal", weight_kg: kg, reps: 5, rpe: null }] }],
});
let me: string, group: string, routes: Record<string, (u: URL, i?: RequestInit) => unknown>, calls: string[];
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status });
beforeEach(async () => {
  await useTestDatabase();
  group = await addGroup("G" + Math.random()); me = await addPlayer(group, "Ann", { goal: "strength" });
  calls = [];
  routes = {
    "/v1/workouts": () => ({ page: 1, page_count: 1, workouts: [workout("w2", "2027-01-06T18:00:00Z"), workout("w1", "2027-01-05T05:30:00Z"), workout("old", "2026-01-01T18:00:00Z")] }),
    "/v1/body_measurements": () => ({ page: 1, page_count: 1, body_measurements: [{ date: "2027-01-05", weight_kg: 80 }, { date: "2027-01-06", weight_kg: null }] }),
    "/v1/workouts/events": () => ({ page: 1, page_count: 1, events: [] }),
  };
  vi.stubGlobal("fetch", async (input: string, init?: RequestInit) => {
    const u = new URL(input); calls.push(u.pathname);
    const r = routes[u.pathname]?.(u, init);
    return r instanceof Response ? r : r ? json(r) : json({}, 404);
  });
  await saveConnection(me, { access_token: "a1", refresh_token: "r1", expires_in: 3600, user_id: "hu1", username: "ann" });
});
const list = () => q("select external_id, date::text, minutes, exercises from workouts where player_id = $1 order by external_id", [me]);

describe("sync", () => {
  it("loads recent workouts once, on the Calgary date, and skips old ones", async () => {
    await syncPlayer(me);
    const rows = await list();
    expect(rows.map((r) => [r.external_id, r.date])).toEqual([["w1", "2027-01-04"], ["w2", "2027-01-06"]]);
    expect(rows[1].exercises[0]).toMatchObject({ name: "Bench Press (Barbell)", templateId: "79D0BB3A", sets: [{ kg: 100, reps: 5 }] });
    expect(await q("select kg from weigh_ins where player_id = $1", [me])).toEqual([{ kg: 80 }]);
  });
  it("applies edits and deletions, newest first", async () => {
    await syncPlayer(me);
    routes["/v1/workouts/events"] = () => ({ page: 1, page_count: 1, events: [
      { type: "deleted", id: "w1", deleted_at: "x" }, { type: "updated", workout: workout("w2", "2027-01-06T18:00:00Z", 110) }, { type: "updated", workout: workout("w1", "2027-01-05T18:00:00Z") }] });
    await syncPlayer(me);
    const rows = await list();
    expect(rows).toHaveLength(1);
    expect(rows[0].exercises[0].sets[0].kg).toBe(110);
  });
  it("still works when weight access wasn't granted, and never overwrites a manual weigh-in", async () => {
    await q("insert into weigh_ins (player_id, date, kg) values ($1, '2027-01-05', 79)", [me]);
    await syncPlayer(me);
    expect(await q("select kg from weigh_ins where player_id = $1", [me])).toEqual([{ kg: 79 }]);
    routes["/v1/body_measurements"] = () => json({}, 403);
    expect(await syncPlayer(me)).toBe("ok");
  });
  it("removes synced data on disconnect but keeps manual entries", async () => {
    await syncPlayer(me);
    await q("insert into workouts (player_id, source, title, date) values ($1, 'manual', 'Mine', '2027-01-07')", [me]);
    await disconnect(me);
    expect(await list()).toHaveLength(1);
    expect(await q("select 1 from weigh_ins")).toHaveLength(0);
  });
  it("won't let two players use one Hevy account", async () => {
    const other = await addPlayer(group, "Ben");
    expect(await saveConnection(other, { access_token: "a", refresh_token: "r", expires_in: 1, user_id: "hu1" })).toBe(false);
  });
});
describe("tokens", () => {
  const expire = () => q("update hevy_connections set expires_at = now() - interval '1 minute'");
  it("are encrypted, and refresh once even with simultaneous requests", async () => {
    const stored = (await q("select access_token from hevy_connections"))[0].access_token;
    expect(stored).not.toBe("a1");
    expect(unseal(stored)).toBe("a1");
    expect(seal("a long enough secret")).not.toContain("a long enough secret");
    await expire();
    let n = 1;
    routes["/api/token"] = (_, i) => { expect(String(i!.body)).toContain(`refresh_token=r${n}`); n++; return { access_token: `a${n}`, refresh_token: `r${n}`, expires_in: 3600 }; };
    expect(await Promise.all([accessToken(me), accessToken(me), accessToken(me)])).toEqual(["a2", "a2", "a2"]);
    expect(calls.filter((c) => c === "/api/token")).toHaveLength(1);
  });
  it("ask the player to reconnect when Hevy rejects them, but not when Hevy is down", async () => {
    await expire();
    routes["/api/token"] = () => json({}, 503);
    await expect(accessToken(me)).rejects.toThrow(/503/);
    expect((await q("select needs_reconnect from hevy_connections"))[0].needs_reconnect).toBe(false);
    routes["/api/token"] = () => json({}, 400);
    expect(await syncPlayer(me)).toBe("reconnect");
    expect((await q("select needs_reconnect from hevy_connections"))[0].needs_reconnect).toBe(true);
  });
});
describe("new-workout alerts", () => {
  const send = async (sig?: string) => {
    const { POST } = await import("../app/api/hevy/webhook/route");
    const raw = JSON.stringify({ type: "workout.created", workoutId: "w9", userId: "hu1" });
    const res = await POST(new Request("https://app.test/api/hevy/webhook", { method: "POST", body: raw, headers: { "Hevy-Signature": sig ?? hevySignature(raw, "secret") } }));
    await Promise.all(pending); return res.status;
  };
  it("count a repeated alert once and reject forged ones", async () => {
    routes["/v1/workouts/w9"] = () => workout("w9", "2027-01-08T18:00:00Z");
    expect(await send("sha256=forged")).toBe(401);
    expect(await list()).toHaveLength(0);
    expect([await send(), await send()]).toEqual([200, 200]);
    expect(await list()).toHaveLength(1);
  });
});
