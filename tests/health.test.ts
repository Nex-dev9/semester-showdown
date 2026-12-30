import { beforeEach, describe, expect, it, vi } from "vitest";
import { sha256 } from "../lib/crypto";
import { q } from "../lib/db";
import { readSteps } from "../lib/health";
import { addGroup, addPlayer, useTestDatabase } from "./setup-db";
vi.mock("../lib/today", () => ({ today: () => "2027-01-10" }));
vi.mock("next/cache", () => ({ revalidatePath: () => {} }));
import { POST } from "../app/api/health/route";

type S = [string, number | string, string];
const pack = (s: S[]) => ({ counts: s.map((x) => x[1]).join("\n"), days: s.map((x) => x[0]).join("\n"), sources: s.map((x) => x[2]).join("\n") });
const PHONE = "Ann\u2019s iPhone", WATCH = "Ann\u2019s Apple\u00a0Watch";
const totals = (s: S[]) => { const r = readSteps(pack(s), "2027-01-10"); if ("error" in r) throw new Error(r.error); return r.days.map((d) => [d.date, d.count, d.source]); };

describe("counting", () => {
  it("never adds a phone and a watch together", () => {
    expect(totals([["2027-01-09T08:00:00-06:00", 4000, PHONE], ["2027-01-09T08:00:10-06:00", 4200, WATCH], ["2027-01-09T18:00:00-06:00", 1000, WATCH]])).toEqual([["2027-01-09", 5200, WATCH]]);
  });
  it("works for Garmin, Fitbit and a phone on its own, choosing per day", () => {
    expect(totals([["2027-01-08T00:00:00-06:00", "11,250", "Connect"], ["2027-01-08T09:00:00-06:00", 6000, PHONE], ["2027-01-09T09:00:00-06:00", 3000.4, PHONE], ["2027-01-10T09:00:00-06:00", 900, "Google Health"], ["2027-01-10T09:00:00-06:00", 800, PHONE]]))
      .toEqual([["2027-01-08", 11250, "Connect"], ["2027-01-09", 3000, PHONE], ["2027-01-10", 900, "Google Health"]]);
  });
  it("uses the phone's own calendar day around midnight, and reads other date styles", () => {
    expect(totals([["2027-01-08T23:59:00-06:00", 10, PHONE], ["2027-01-09T00:01:00-06:00", 20, PHONE], ["Jan 9, 2027 at 6:05 PM", 5, PHONE]])).toEqual([["2027-01-08", 10, PHONE], ["2027-01-09", 25, PHONE]]);
  });
  it("explains a Shortcut that's set up wrong", () => {
    expect(readSteps({ counts: "1\n2", days: "2027-01-09T00:00:00Z", sources: "a\nb" }, "2027-01-10")).toHaveProperty("error");
    expect(readSteps({ counts: "1", days: "yesterday", sources: "a" }, "2027-01-10")).toHaveProperty("error");
    expect(readSteps({ counts: "Steps", days: "2027-01-09T00:00:00Z", sources: "a" }, "2027-01-10")).toHaveProperty("error");
  });
  it("copes with a week of samples from two devices", () => {
    const many: S[] = Array.from({ length: 6000 }, (_, i) => [`2027-01-0${4 + (i % 6)}T12:00:00-06:00`, 10, i % 12 < 6 ? PHONE : WATCH]);
    expect(totals(many).every((d) => d[1] === 5000)).toBe(true);
  });
});
describe("receiving", () => {
  let me: string;
  beforeEach(async () => { await useTestDatabase(); me = await addPlayer(await addGroup("H"), "Ann"); await q("insert into health_keys (player_id, key_hash) values ($1, $2)", [me, sha256("k")]); });
  const send = async (body: unknown, headers: Record<string, string> = {}) => { const r = await POST(new Request("https://x/api/health", { method: "POST", body: typeof body === "string" ? body : JSON.stringify(body), headers })); return [r.status, await r.text()] as const; };
  const saved = async () => Object.fromEntries((await q("select date::text, count from steps order by date")).map((r) => [r.date, r.count]));
  it("needs the right key, in the body or a header", async () => {
    expect((await send({ ...pack([]), key: "nope" }))[0]).toBe(401);
    expect((await send("not json"))[0]).toBe(401);
    expect(await send({ ...pack([["2027-01-10T09:00:00-06:00", 1234, "Connect"]]), key: " k\n" })).toEqual([200, "Sent. Today: 1,234 steps from Connect."]);
    expect((await send(pack([["2027-01-10T09:00:00-06:00", 1300, "Connect"]]), { Authorization: "Bearer k" }))[0]).toBe(200);
  });
  it("updates through the day, fills gaps, corrects counts, and won't shrink the cut-off first day", async () => {
    await send({ key: "k", ...pack([["2027-01-07T09:00:00-06:00", 9000, PHONE], ["2027-01-08T09:00:00-06:00", 9999, PHONE], ["2027-01-10T09:00:00-06:00", 3000, PHONE]]) });
    await q("insert into steps (player_id, date, count) values ($1, '2027-01-09', 50)", [me]);
    await send({ key: "k", ...pack([["2027-01-07T20:00:00-06:00", 100, PHONE], ["2027-01-08T09:00:00-06:00", 8000, PHONE], ["2027-01-09T09:00:00-06:00", 7000, PHONE], ["2027-01-10T09:00:00-06:00", 6500, PHONE]]) });
    expect(await saved()).toEqual({ "2027-01-07": 9000, "2027-01-08": 8000, "2027-01-09": 7000, "2027-01-10": 6500 });
  });
  it("gives yesterday its full count when the phone was locked at midnight", async () => {
    await send({ key: "k", ...pack([["2027-01-08T09:00:00-06:00", 100, "Connect"], ["2027-01-09T21:00:00-06:00", 8200, "Connect"]]) });
    await send({ key: "k", ...pack([["2027-01-08T09:00:00-06:00", 100, "Connect"], ["2027-01-09T21:00:00-06:00", 8200, "Connect"], ["2027-01-09T23:59:30-06:00", 650, "Connect"], ["2027-01-10T00:01:00-06:00", 40, "Connect"]]) });
    expect(await saved()).toEqual({ "2027-01-08": 100, "2027-01-09": 8850, "2027-01-10": 40 });
  });
  it("accepts real lists, and refuses the old Shortcut and empty runs without marking them as received", async () => {
    expect((await send({ key: "k", steps: "2027-01-09,8000" }))[1]).toMatch(/old Shortcut/);
    expect((await send({ key: "k", counts: "", days: "", sources: "" }))[1]).toMatch(/No steps arrived/);
    expect((await q("select last_used_at from health_keys"))[0].last_used_at).toBeNull();
    expect((await send({ key: "k", counts: [500, 700], days: ["2027-01-10T09:00:00-06:00", "2027-01-10T10:00:00-06:00"], sources: ["Connect", "Connect"] }))[1]).toMatch(/1,200/);
  });
});
