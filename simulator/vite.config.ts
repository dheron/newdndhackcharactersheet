import { defineConfig } from "vitest/config";

// The simulator is its own app: one Node program, built from this folder plus the shared rules in ../src.
export default defineConfig({
  root: import.meta.dirname,
  build: { ssr: "src/cli.ts", outDir: "dist", target: "node22", minify: false, emptyOutDir: true, rollupOptions: { output: { entryFileNames: "cli.mjs" } } },
  // The tests roll thousands of dice, which takes a while on a busy or slow computer.
  test: { include: ["tests/**/*.test.ts"], testTimeout: 60_000 },
});
