import "server-only";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import sharp from "sharp";
import { admin } from "./admin";
import { DEMO } from "./env";

const local = (p: string) => join(tmpdir(), "semester-showdown-demo", p);

/** Re-encodes the image, which drops location and all other hidden data. */
export const cleanPhoto = (input: Buffer) =>
  sharp(input, { limitInputPixels: 50_000_000 }).rotate().resize(1600, 1600, { fit: "inside", withoutEnlargement: true }).jpeg({ quality: 82 }).toBuffer();

export async function putPhoto(path: string, body: Buffer) {
  if (DEMO) { await mkdir(dirname(local(path)), { recursive: true }); return writeFile(local(path), body); }
  const { error } = await admin().storage.from("photos").upload(path, body, { contentType: "image/jpeg" });
  if (error) throw error;
}
export async function removePhotos(paths: string[]) {
  if (!paths.length) return;
  if (DEMO) return void (await Promise.all(paths.map((p) => rm(local(p), { force: true }))));
  const { error } = await admin().storage.from("photos").remove(paths);
  if (error) throw error;
}
export async function openPhoto(path: string): Promise<{ url: string } | { body: Buffer }> {
  if (DEMO) return { body: await readFile(local(path)) };
  const { data, error } = await admin().storage.from("photos").createSignedUrl(path, 60);
  if (error) throw error;
  return { url: data.signedUrl };
}
