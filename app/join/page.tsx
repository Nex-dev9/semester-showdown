import Link from "next/link";
import { join } from "@/app/actions";
import { ActionForm } from "@/components/form";
import { Sub } from "@/components/top";
export const dynamic = "force-dynamic";
export default function Join() {
  return (
    <main className="page plain"><Sub title="Join the game" />
      <section><ActionForm action={join} submit="Create account">
        <label>Group code<input name="code" autoComplete="off" autoCapitalize="characters" required /></label>
        <label>Name<input name="name" autoComplete="given-name" maxLength={30} required /><span className="small muted">This is what your friends see.</span></label>
        <label>Email<input name="email" type="email" autoComplete="email" required /></label>
        <label>Password<input name="password" type="password" autoComplete="new-password" minLength={10} required /><span className="small muted">At least 10 characters.</span></label>
      </ActionForm></section>
      <p>Already in? <Link href="/login">Log in</Link></p></main>
  );
}
