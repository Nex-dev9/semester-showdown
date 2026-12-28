import { beforeAll, expect, it, vi } from "vitest";
import { sha256 } from "../lib/crypto";
import { q } from "../lib/db";
import { parseSteps } from "../lib/health";
import { addGroup, addPlayer, useTestDatabase } from "./setup-db";
vi.mock("../lib/today", () => ({ today: () => "2027-01-10" }));
import { POST } from "../app/api/health/route";

let me: string;
beforeAll(async () => { await useTestDatabase(); me = await addPlayer(await addGroup("H"), "Ann"); await q("insert into health_keys (player_id, key_hash) values ($1, $2)", [me, sha256("k")]); });
const send = async (body: unknown, key = "k") => { const r = await POST(new Request("https://x/api/health", { method: "POST", body: JSON.stringify(body), headers: { Authorization: `Bearer ${key}` } })); return [r.status, await r.json()]; };
const steps = async () => Object.fromEntries((await q("select date::text, count from steps order by date")).map((r) => [r.date, r.count]));

it("reads Shortcut text, including thousands separators and decimals", () => {
  expect(parseSteps("2027-01-09,8,123\n2027-01-10, 512.6\n", "2027-01-10")).toEqual({ rows: [{ date: "2027-01-09", count: 8123 }, { date: "2027-01-10", count: 513 }] });
  expect(parseSteps("2027-01-09,1\n2027-01-09,2", "2027-01-10")).toHaveProperty("error");
  expect(parseSteps("Jan 9, 1000", "2027-01-10")).toHaveProperty("error");
});
it("rejects a wrong key", async () => { expect((await send({ steps: "" }, "nope"))[0]).toBe(401); });
it("resends safely, fills gaps, and won't shrink a day that was only partly covered", async () => {
  await send({ steps: "2027-01-08,9000\n2027-01-10,3000" });
  expect(await send({ steps: "2027-01-08,4000\n2027-01-09,7000\n2027-01-10,6500", weight: "180.5", unit: "lb" })).toEqual([200, { ok: true, days: 3, weight: true }]);
  expect(await steps()).toEqual({ "2027-01-08": 9000, "2027-01-09": 7000, "2027-01-10": 6500 });
  expect((await q("select kg from weigh_ins"))[0].kg).toBeCloseTo(81.87, 1);
});
