import { defineConfig } from "vitest/config";
import path from "node:path";
import { fileURLToPath } from "node:url";

const rootDir = path.dirname(fileURLToPath(import.meta.url));

export default defineConfig({
  test: {
    environment: "node",
    include: ["tests/**/*.test.ts"],
    globals: false,
    setupFiles: ["tests/setup.ts"],
    restoreMocks: true,
  },
  resolve: {
    alias: {
      "@": rootDir,
      // The real package throws outside a React Server Component context.
      "server-only": path.resolve(rootDir, "tests/helpers/server-only-stub.ts"),
    },
  },
});
