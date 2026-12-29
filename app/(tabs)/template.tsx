/** Re-created on every tab change, which lets each screen settle in with a short, cheap movement. */
export default function Enter({ children }: { children: React.ReactNode }) {
  return <div className="page enter">{children}</div>;
}
