import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { randomToken } from "@/lib/crypto";
import { appUrl, hevyReady } from "@/lib/env";
import { authorizeUrl } from "@/lib/hevy/client";
import { currentPlayer } from "@/lib/session";

export async function GET() {
  if (!(await currentPlayer())) return NextResponse.redirect(`${appUrl()}/login`);
  if (!hevyReady()) return NextResponse.redirect(`${appUrl()}/settings?hevy=unavailable`);
  const state = randomToken();
  (await cookies()).set("hevy_state", state, { httpOnly: true, sameSite: "lax", secure: appUrl().startsWith("https"), maxAge: 600, path: "/api/hevy" });
  return NextResponse.redirect(authorizeUrl(state));
}
