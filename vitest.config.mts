import path from "path";
import { fileURLToPath } from "url";
import { defineConfig } from "vitest/config";

const dirname = path.dirname(fileURLToPath(import.meta.url));

export default defineConfig({
  resolve: {
    alias: [{ find: "@", replacement: dirname }],
  },
  test: {
    environment: "node",
    globals: true,
    setupFiles: ["./vitest.setup.ts"],
    exclude: ["node_modules/**", ".next/**"],
    coverage: {
      provider: "v8",
      reporter: ["text", "html"],
    },
    projects: [
      {
        extends: true,
        test: {
          name: "unit",
          include: ["**/*.test.ts"],
          exclude: ["node_modules/**", ".next/**", "**/*.integration.test.ts"],
        },
      },
      {
        // The real-database tests (skipped unless OSSG_TEST_DATABASE_URL is set) TRUNCATE the tables
        // they use, so two of them must never run at the same moment against one database.
        extends: true,
        test: {
          name: "integration",
          include: ["**/*.integration.test.ts"],
          fileParallelism: false,
        },
      },
    ],
  },
});
