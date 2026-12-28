"use client";
export default function ErrorPage({ reset }: { reset: () => void }) {
  return <main className="page plain"><section><h1>That didn&apos;t load</h1><p>Your data is safe. Check your connection and try again.</p><button onClick={reset}>Try again</button></section></main>;
}
