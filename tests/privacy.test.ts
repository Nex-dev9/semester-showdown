import { beforeAll, describe, expect, it, vi } from "vitest";
import { asPlayer, q } from "../lib/db";
import { loadGame } from "../lib/game";
import { addGroup, addPlayer, useTestDatabase } from "./setup-db";

vi.mock("react", async (o) => ({ ...(await o<typeof import("react")>()), cache: (f: unknown) => f }));
vi.mock("@supabase/ssr", () => ({}));
vi.mock("next/headers", () => ({}));
vi.mock("next/navigation", () => ({}));
vi.mock("../lib/today", () => ({ today: () => "2027-01-20" }));

let ann: string, ben: string, cat: string, group: string;
beforeAll(async () => {
  await useTestDatabase();
  group = await addGroup("AAA");
  ann = await addPlayer(group, "Ann"); ben = await addPlayer(group, "Ben", { showWeight: true });
  cat = await addPlayer(await addGroup("BBB"), "Cat", { showWeight: true });
  for (const p of [ann, ben, cat]) {
    await q("insert into weigh_ins (player_id, date, kg) values ($1, '2027-01-19', 81.234)", [p]);
    await q("insert into steps (player_id, date, count) values ($1, '2027-01-19', 7777)", [p]);
    await q("insert into workouts (player_id, source, title, date) values ($1, 'manual', 'W', '2027-01-19')", [p]);
    await q("insert into photos (player_id, date, pose, path, shared) values ($1, '2027-01-19', 'front', $2, false), ($1, '2027-01-19', 'side', $3, true)", [p, p + "/private", p + "/shared"]);
    await q("insert into health_keys (player_id, key_hash) values ($1, $2)", [p, "h" + p]);
  }
});
const see = (who: string, sql: string) => asPlayer(who, (t) => t(sql));
const owners = async (who: string, table: string) => (await see(who, `select player_id from ${table}`)).map((r) => r.player_id).sort();

describe("database privacy rules", () => {
  it("shows only your own steps, workouts and targets", async () => {
    for (const t of ["steps", "workouts", "player_private"]) expect(await owners(ann, t)).toEqual([ann]);
  });
  it("shows a friend's weight only if they share it, and never outside the group", async () => {
    expect(await owners(ann, "weigh_ins")).toEqual([ann, ben].sort());
    expect(await owners(ben, "weigh_ins")).toEqual([ben]);
    expect(await owners(cat, "weigh_ins")).toEqual([cat]);
  });
  it("shows a friend's photo only if they shared that photo", async () => {
    const paths = (await see(ann, "select path from photos")).map((r) => r.path).sort();
    expect(paths).toEqual([ann + "/private", ann + "/shared", ben + "/shared"].sort());
  });
  it("hides other groups entirely", async () => {
    expect((await see(ann, "select display_name from players")).map((r) => r.display_name).sort()).toEqual(["Ann", "Ben"]);
    expect(await see(ann, "select id from groups")).toHaveLength(1);
  });
  it("blocks secrets and every direct write", async () => {
    for (const sql of ["select * from health_keys", "select * from hevy_connections", "update players set is_owner = true", "insert into steps values (auth.uid(), '2027-01-20', 1)", "delete from weigh_ins"])
      await expect(see(ann, sql)).rejects.toThrow(/permission denied/);
  });
  it("does not leak the player role into later queries", async () => {
    expect(await q("select * from health_keys")).toHaveLength(3);
  });
});
it("gives the leaderboard points but no private numbers", async () => {
  const { board, feed, mine } = (await loadGame(ben))!;
  expect(mine.workouts).toHaveLength(1);
  expect(await loadGame("not-a-player")).toBeNull();
  expect(board).toHaveLength(2);
  expect(board.find((b) => b.id === ann)!.sharedWeightKg).toBeNull();
  expect(board.find((b) => b.id === ben)!.sharedWeightKg).toBeCloseTo(81.234);
  expect(JSON.stringify(board.find((b) => b.id === ann))).not.toMatch(/81\.2|7777|target/i);
  expect(feed.filter((f) => f.kind === "photo")).toHaveLength(2);
});
