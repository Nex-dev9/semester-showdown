import { cookies } from "next/headers";
import { NextResponse, type NextRequest } from "next/server";
import { safeEqual } from "@/lib/crypto";
import { appUrl } from "@/lib/env";
import { exchangeCode } from "@/lib/hevy/client";
import { saveConnection, syncPlayer } from "@/lib/hevy/sync";
import { currentPlayer } from "@/lib/session";

export const maxDuration = 60;
export async function GET(req: NextRequest) {
  const back = (s: string) => NextResponse.redirect(`${appUrl()}/settings?hevy=${s}`);
  const me = await currentPlayer();
  if (!me) return NextResponse.redirect(`${appUrl()}/login`);
  const p = req.nextUrl.searchParams, jar = await cookies(), expected = jar.get("hevy_state")?.value;
  jar.delete({ name: "hevy_state", path: "/api/hevy" });
  if (p.get("error")) return back("declined");
  const code = p.get("code"), state = p.get("state");
  if (!code || !state || !expected || !safeEqual(state, expected)) return back("failed");
  try {
    if (!(await saveConnection(me.id, await exchangeCode(code)))) return back("taken");
  } catch (e) {
    console.error("Hevy connect failed", e instanceof Error ? e.message : e);
    return back("failed");
  }
  try { await syncPlayer(me.id); } catch (e) {
    console.error("First Hevy sync failed", e instanceof Error ? e.message : e);
    return back("later");
  }
  return back("connected");
}
