import net from "node:net";
import { afterAll, expect, it } from "vitest";
import { asPlayer, q } from "../lib/db";

/**
 * Supabase's transaction pooler can lose answers when a second query arrives on a connection
 * before the first is answered. This stand-in goes silent in that case, so the test would time out.
 * Needs a real Postgres: set TEST_DATABASE_URL.
 */
const url = process.env.TEST_DATABASE_URL;
let server: net.Server | undefined;
afterAll(() => server?.close());

it.skipIf(!url)("never sends a second query before the first is answered", async () => {
  const target = new URL(url!), realPort = +target.port, realHost = target.hostname;
  let overlapped = 0;
  server = net.createServer((client) => {
    const db = net.connect(realPort, realHost);
    let started = false, waiting = 0, dead = false, up = Buffer.alloc(0), down = Buffer.alloc(0);
    client.on("data", (d: Buffer) => {
      up = Buffer.concat([up, Buffer.from(d)]);
      for (;;) {
        const head = started ? 1 : 0;
        if (up.length < head + 4) break;
        const size = head + up.readInt32BE(head);
        if (up.length < size) break;
        // Sync ("S") and simple Query ("Q") each expect one ready-for-query answer.
        if (started && "SQ".includes(String.fromCharCode(up[0])) && ++waiting > 1) { dead = true; overlapped++; }
        started = true;
        if (!dead) db.write(up.subarray(0, size));
        up = up.subarray(size);
      }
    });
    db.on("data", (d: Buffer) => {
      down = Buffer.concat([down, Buffer.from(d)]);
      while (down.length >= 5 && down.length >= 1 + down.readInt32BE(1)) {
        const size = 1 + down.readInt32BE(1);
        if (down[0] === 0x5a) waiting = Math.max(0, waiting - 1);
        if (!dead) client.write(down.subarray(0, size));
        down = down.subarray(size);
      }
    });
    client.on("close", () => db.destroy()); db.on("close", () => client.destroy());
    client.on("error", () => {}); db.on("error", () => {});
  });
  await new Promise<void>((ok) => server!.listen(0, "127.0.0.1", ok));
  target.hostname = "127.0.0.1"; target.port = String((server.address() as net.AddressInfo).port);
  process.env.DATABASE_URL = target.toString();
  (globalThis as unknown as { __showdownDb?: unknown }).__showdownDb = undefined;

  const work = Promise.all([
    ...Array.from({ length: 20 }, (_, n) => q<{ n: number }>("select $1::int as n", [n]).then((r) => r[0].n)),
    asPlayer("00000000-0000-0000-0000-000000000000", async (t) => (await t<{ n: number }>("select 20 as n"))[0].n),
  ]);
  const result = await Promise.race([work, new Promise((ok) => setTimeout(() => ok("hung"), 5000))]);
  expect(overlapped).toBe(0);
  expect(result).toEqual(Array.from({ length: 21 }, (_, n) => n));
}, 15000);
