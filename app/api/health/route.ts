import { z } from "zod";
import { sha256 } from "@/lib/crypto";
import { q } from "@/lib/db";
import { parseSteps, toKg } from "@/lib/health";
import { today } from "@/lib/today";

const body = z.object({
  steps: z.string().max(5000).optional(),
  weight: z.union([z.number(), z.string()]).optional(),
  unit: z.string().optional(),
});
const fail = (message: string, status = 400) => Response.json({ error: message }, { status });

/** Receives daily totals from the iPhone Shortcut. */
export async function POST(req: Request) {
  const key = req.headers.get("authorization")?.replace(/^Bearer\s+/i, "").trim();
  if (!key) return fail("Missing key", 401);
  const [owner] = await q("select h.player_id, v.unit from health_keys h join player_private v using (player_id) where key_hash = $1", [sha256(key)]);
  if (!owner) return fail("That key isn't valid. Make a new one in Settings.", 401);
  let json: unknown;
  try { json = await req.json(); } catch { return fail("Send the body as JSON"); }
  const b = body.safeParse(json);
  if (!b.success) return fail("Send steps as text");
  const steps = parseSteps(b.data.steps ?? "", today());
  if ("error" in steps) return fail(steps.error);
  // Keep the higher number: the oldest day in the window may only be partly covered.
  for (const r of steps.rows) await q(`insert into steps (player_id, date, count, source) values ($1, $2::date, $3, 'shortcut')
    on conflict (player_id, date) do update set source = 'shortcut',
      count = case when steps.source = 'shortcut' then greatest(steps.count, excluded.count) else excluded.count end`, [owner.player_id, r.date, r.count]);
  const weight = parseFloat(String(b.data.weight ?? ""));
  let savedWeight = false;
  if (Number.isFinite(weight)) {
    const kg = toKg(weight, b.data.unit === "kg" || b.data.unit === "lb" ? b.data.unit : owner.unit);
    if (kg < 25 || kg > 400) return fail("Check the weight and its unit");
    await q(`insert into weigh_ins (player_id, date, kg, source) values ($1, $2::date, $3, 'shortcut')
      on conflict (player_id, date) do update set kg = excluded.kg, source = 'shortcut' where weigh_ins.source <> 'manual'`, [owner.player_id, today(), kg]);
    savedWeight = true;
  }
  await q("update health_keys set last_used_at = now() where player_id = $1", [owner.player_id]);
  return Response.json({ ok: true, days: steps.rows.length, weight: savedWeight });
}
