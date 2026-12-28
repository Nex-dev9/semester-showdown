import { revalidatePath } from "next/cache";
import { sha256 } from "@/lib/crypto";
import { q } from "@/lib/db";
import { importHevyFile } from "@/lib/hevy/import";

/** Receives a Hevy export from the iPhone share menu. Answers in plain text so the Shortcut can show it. */
export async function POST(req: Request) {
  const say = (text: string, status = 200) => new Response(text, { status, headers: { "Content-Type": "text/plain; charset=utf-8" } });
  const key = req.headers.get("authorization")?.replace(/^Bearer\s+/i, "").trim();
  if (!key) return say("Your key is missing from the Shortcut.", 401);
  const [owner] = await q("select player_id from health_keys where key_hash = $1", [sha256(key)]);
  if (!owner) return say("That key isn't valid. Make a new one in Settings.", 401);
  let text: string;
  if (req.headers.get("content-type")?.includes("multipart/form-data")) {
    const file = [...(await req.formData()).values()].find((v) => v instanceof File);
    if (!file) return say("No file arrived.", 400);
    text = await (file as File).text();
  } else text = await req.text();
  const r = await importHevyFile(owner.player_id, text);
  if ("ok" in r) revalidatePath("/", "layout");
  return "ok" in r ? say(r.ok) : say(r.error, 400);
}
