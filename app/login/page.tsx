import Link from "next/link";
import { demoLogIn, logIn } from "@/app/actions";
import { ActionForm } from "@/components/form";
import { Sub } from "@/components/top";
import { q } from "@/lib/db";
import { DEMO } from "@/lib/env";
export const dynamic = "force-dynamic";
export default async function LogIn() {
  const demo = DEMO ? await q("select id, display_name from players order by created_at, display_name") : [];
  return (
    <main className="page plain"><Sub title="Semester Showdown" /><p>One semester. Your own goal. Friends keeping score.</p>
      {DEMO ? <section><h2>Demo: play as</h2>{demo.map((p) => <form key={p.id} action={demoLogIn} className="gap"><input type="hidden" name="id" value={p.id} /><button className="quiet">{p.display_name}</button></form>)}</section>
        : <section><h2>Log in</h2><ActionForm action={logIn} submit="Log in"><label>Email<input name="email" type="email" autoComplete="email" required /></label><label>Password<input name="password" type="password" autoComplete="current-password" required /></label></ActionForm></section>}
      <p>Got a group code? <Link href="/join">Join the game</Link></p></main>
  );
}
