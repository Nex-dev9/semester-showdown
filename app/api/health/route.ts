import { revalidatePath } from "next/cache";
import { z } from "zod";
import { sha256 } from "@/lib/crypto";
import { q } from "@/lib/db";
import { readSteps, toKg } from "@/lib/health";
import { today } from "@/lib/today";

// Shortcuts sends a list as lines of text, or sometimes as a real list.
const list = z.union([z.string(), z.number(), z.array(z.union([z.string(), z.number()]))]).transform((v) => (Array.isArray(v) ? v.join("\n") : String(v)));
const body = z.object({
  key: z.string().optional(), counts: list.optional(), days: list.optional(), sources: list.optional(),
  steps: z.unknown().optional(), weight: z.union([z.number(), z.string()]).optional(), unit: z.string().optional(),
});
const say = (text: string, status = 200) => new Response(text, { status, headers: { "Content-Type": "text/plain; charset=utf-8" } });

/** Receives step samples from the iPhone Shortcut. Answers in plain text so the phone can show it. */
export async function POST(req: Request) {
  let json: unknown = null;
  try { json = await req.json(); } catch {}
  const b = body.safeParse(json), header = req.headers.get("authorization");
  const key = (header ?? (b.success ? b.data.key : undefined))?.replace(/^\s*Bearer\s+/i, "").trim();
  if (!key) return say("Your key is missing from the Shortcut.", 401);
  const [owner] = await q("select h.player_id, v.unit from health_keys h join player_private v using (player_id) where key_hash = $1", [sha256(key)]);
  if (!owner) return say("That key isn't valid. Make a new one in Showdown.", 401);
  if (!b.success) return say("The Shortcut's request body needs to be JSON.", 400);
  if (b.data.steps !== undefined) return say("This is the old Shortcut, which could count steps twice. Set it up again from Settings > Automatic steps.", 400);

  const date = today();
  const r = readSteps({ counts: b.data.counts ?? "", days: b.data.days ?? "", sources: b.data.sources ?? "" }, date);
  if ("error" in r) return say(r.error, 400);
  // The first day may be cut off by the 7-day window, so it can only go up. Other days take the latest count.
  if (r.days.length) await q(`insert into steps (player_id, date, count, source)
    select $1, x.date, x.count, 'shortcut' from jsonb_to_recordset(($2::text)::jsonb) as x(date date, count int)
    on conflict (player_id, date) do update set source = 'shortcut',
      count = case when excluded.date = $3::date then greatest(steps.count, excluded.count) else excluded.count end`,
    [owner.player_id, JSON.stringify(r.days), r.firstDay ?? date]);

  const weight = parseFloat(String(b.data.weight ?? ""));
  if (Number.isFinite(weight)) {
    const kg = toKg(weight, b.data.unit === "kg" || b.data.unit === "lb" ? b.data.unit : owner.unit);
    if (kg < 25 || kg > 400) return say("Check the weight and its unit.", 400);
    await q(`insert into weigh_ins (player_id, date, kg, source) values ($1, $2::date, $3, 'shortcut')
      on conflict (player_id, date) do update set kg = excluded.kg, source = 'shortcut' where weigh_ins.source <> 'manual'`, [owner.player_id, date, kg]);
  }
  if (!r.days.length && !Number.isFinite(weight)) return say("No steps arrived. Check that Shortcuts can read Steps in the Health app.", 400);
  await q("update health_keys set last_used_at = now() where player_id = $1", [owner.player_id]);
  revalidatePath("/", "layout");
  const now = r.days.find((d) => d.date === date);
  return say(now ? `Sent. Today: ${now.count.toLocaleString("en-CA")} steps from ${now.source}.` : "Sent. No steps for today yet.");
}
