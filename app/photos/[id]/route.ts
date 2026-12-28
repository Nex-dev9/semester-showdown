import { asPlayer } from "@/lib/db";
import { openPhoto } from "@/lib/photos";
import { currentUserId } from "@/lib/session";

export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await currentUserId();
  if (!user) return new Response("Sign in first", { status: 401 });
  // The database's privacy rules decide whether this player may see the photo.
  const [photo] = await asPlayer(user, async (q) => q("select path from photos where id::text = $1", [(await params).id]));
  if (!photo) return new Response("Not found", { status: 404 });
  const file = await openPhoto(photo.path);
  const headers = { "Cache-Control": "private, no-store" };
  return "url" in file
    ? new Response(null, { status: 307, headers: { ...headers, Location: file.url } })
    : new Response(new Uint8Array(file.body), { headers: { ...headers, "Content-Type": "image/jpeg" } });
}
