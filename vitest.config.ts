import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

const at = (p: string) => fileURLToPath(new URL(p, import.meta.url));
export default defineConfig({
  // "server-only" exists to stop server code reaching the browser. Tests run on the server side.
  resolve: { alias: { "@": at("./src"), "server-only": at("./tests/empty.ts") } },
  // GitHub's computers can be several times slower than a laptop. What is tested stays the same.
  test: { include: ["tests/**/*.test.ts"], testTimeout: process.env["CI"] ? 30_000 : 5_000 },
});
