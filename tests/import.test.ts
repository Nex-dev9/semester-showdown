import { beforeEach, describe, expect, it, vi } from "vitest";
import { sha256 } from "../lib/crypto";
import { q } from "../lib/db";
import { parseWhen, readHevyFile } from "../lib/hevy/csv";
import { importHevyFile } from "../lib/hevy/import";
import { saveConnection } from "../lib/hevy/sync";
import { addGroup, addPlayer, useTestDatabase } from "./setup-db";
vi.mock("../lib/today", () => ({ today: () => "2027-01-20" }));
vi.mock("next/cache", () => ({ revalidatePath: () => {} }));
import { POST } from "../app/api/import/route";

const HEAD = '"title","start_time","end_time","description","exercise_title","superset_id","exercise_notes","set_index","set_type","weight_lbs","reps","distance_miles","duration_seconds","rpe"';
const row = (title: string, start: string, end: string, ex: string, i: number, type: string, lbs: string, reps: string, note = "") => `"${title}","${start}","${end}","","${ex}",,"${note}",${i},"${type}",${lbs},${reps},,,`;
const A = [
  row("Push, heavy", "18 Jan 2027, 23:30", "19 Jan 2027, 00:45", "Bench Press (Barbell)", 0, "warmup", "135", "8"),
  row("Push, heavy", "18 Jan 2027, 23:30", "19 Jan 2027, 00:45", "Bench Press (Barbell)", 1, "normal", "225", "5", 'said ""go""\nthen went'),
  row("Push, heavy", "18 Jan 2027, 23:30", "19 Jan 2027, 00:45", "Pull Up", 0, "normal", "", "10"),
];
const B = [row("Legs", "5 Jan 2027, 09:00", "5 Jan 2027, 10:00", "Squat (Barbell)", 0, "normal", "315", "3")];
const OLD = [row("Ancient", "1 Mar 2024, 09:00", "1 Mar 2024, 10:00", "Squat (Barbell)", 0, "normal", "315", "3")];
const csv = (...rows: string[][]) => "\uFEFF" + [HEAD, ...rows.flat()].join("\r\n") + "\r\n";
let me: string, group: string;
beforeEach(async () => { await useTestDatabase(); group = await addGroup("I" + Math.random()); me = await addPlayer(group, "Ann"); });
const list = () => q("select title, date::text, minutes, source, exercises from workouts where player_id = $1 order by date", [me]);

describe("reading the file", () => {
  it("handles quotes, line breaks, commas, pounds and workouts past midnight", () => {
    const r = readHevyFile(csv(A));
    if (r.kind !== "workouts") throw new Error("wrong kind");
    expect(r.workouts).toHaveLength(1);
    expect(r.workouts[0]).toMatchObject({ title: "Push, heavy", date: "2027-01-18", minutes: 75 });
    expect(r.workouts[0].exercises.map((e) => [e.name, e.sets.length])).toEqual([["Bench Press (Barbell)", 2], ["Pull Up", 1]]);
    expect(r.workouts[0].exercises[0].sets[1]).toMatchObject({ reps: 5, type: "normal" });
    expect(r.workouts[0].exercises[0].sets[1].kg).toBeCloseTo(102.06, 1);
    expect(r.workouts[0].exercises[1].sets[0].kg).toBeNull();
  });
  it("reads kilograms and other date styles", () => {
    const r = readHevyFile("title,start_time,exercise_title,set_type,weight_kg,reps\nA,2027-01-05 18:00:00,Row,normal,80,5");
    expect(r).toMatchObject({ kind: "workouts", workouts: [{ date: "2027-01-05", exercises: [{ sets: [{ kg: 80 }] }] }] });
    expect(parseWhen("Jan 5, 2027, 6:05 PM")).toEqual({ date: "2027-01-05", minute: 1085 });
    expect(parseWhen("5 janv. 2027, 18:05")).toEqual({ date: "2027-01-05", minute: 1085 });
    expect(parseWhen("31 Feb 2027, 10:00")).toBeNull();
  });
  it("explains files it can't use", () => {
    for (const bad of ["", "hello", "a,b\n1,2", HEAD, csv([row("X", "5 二月 2027", "", "Row", 0, "normal", "1", "1")])]) expect(readHevyFile(bad).kind).toBe("error");
  });
});
describe("importing", () => {
  it("adds workouts once, ignores ones from before the game, and picks up edits and deletions", async () => {
    expect(await importHevyFile(me, csv(A, B, OLD))).toEqual({ ok: "Added 2 new workouts. Your latest is from Mon, Jan 18." });
    expect(await importHevyFile(me, csv(A, B, OLD))).toEqual({ ok: "No new workouts. Your latest is from Mon, Jan 18." });
    expect((await list()).map((w) => w.title)).toEqual(["Legs", "Push, heavy"]);
    await q("insert into workouts (player_id, source, title, date) values ($1, 'manual', 'By hand', '2027-01-12')", [me]);
    await importHevyFile(me, csv(A.map((r) => r.replace(",225,", ",235,"))));
    const after = await list();
    expect(after.map((w) => w.title)).toEqual(["By hand", "Push, heavy"]);
    expect(after[1].exercises[0].sets[1].kg).toBeCloseTo(106.6, 1);
  });
  it("leaves everything alone when the file is wrong, and never touches another player", async () => {
    const ben = await addPlayer(group, "Ben");
    await importHevyFile(me, csv(A)); await importHevyFile(ben, csv(B));
    expect(await importHevyFile(me, csv(OLD))).toHaveProperty("error");
    expect(await importHevyFile(me, "nope")).toHaveProperty("error");
    expect(await list()).toHaveLength(1);
    expect(await q("select 1 from workouts where player_id = $1", [ben])).toHaveLength(1);
  });
  it("reads the measurements file without replacing a weight typed in by hand", async () => {
    await q("insert into weigh_ins (player_id, date, kg) values ($1, '2027-01-05', 79)", [me]);
    expect(await importHevyFile(me, "date,weight_lbs,fat_percent\n\"5 Jan 2027, 08:00\",200,\n\"6 Jan 2027, 08:00\",198,\n\"7 Jan 2027, 08:00\",,20")).toEqual({ ok: "Imported 2 weigh-ins from Hevy." });
    const kg = (await q("select kg from weigh_ins where player_id = $1 order by date", [me])).map((r) => Math.round(r.kg));
    expect(kg).toEqual([79, 90]);
  });
  it("hands over cleanly if automatic sync is turned on later", async () => {
    process.env.TOKEN_KEY = Buffer.alloc(32, 7).toString("base64");
    await importHevyFile(me, csv(A));
    await saveConnection(me, { access_token: "a", refresh_token: "r", expires_in: 1, user_id: "h" });
    expect(await list()).toHaveLength(0);
    expect(await importHevyFile(me, csv(A))).toHaveProperty("error");
  });
});
it("accepts the share-menu Shortcut, as a raw file or a form, with the right key only", async () => {
  await q("insert into health_keys (player_id, key_hash) values ($1, $2)", [me, sha256("k")]);
  const send = async (body: BodyInit, key: string) => { const r = await POST(new Request("https://x/api/import", { method: "POST", body, headers: { Authorization: `Bearer ${key}` } })); return [r.status, await r.text()]; };
  expect((await send(csv(A), "wrong"))[0]).toBe(401);
  expect(await send(csv(A), "k")).toEqual([200, "Added 1 new workout. Your latest is from Mon, Jan 18."]);
  const f = new FormData(); f.set("file", new File([csv(A, B)], "workout_data.csv"));
  expect((await send(f, "k"))[1]).toMatch(/^Added 1 new workout/);
  expect((await send("junk", "k"))[0]).toBe(400);
});
