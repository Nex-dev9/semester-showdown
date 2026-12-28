import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";
const here = (p: string) => fileURLToPath(new URL(p, import.meta.url));
export default defineConfig({
  resolve: { alias: { "@": here("."), "server-only": here("tests/empty.ts") } },
  test: { fileParallelism: false, hookTimeout: 30000 },
});
