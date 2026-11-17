import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  build: {
    // The approved static prototype remains in /dist. Production builds use a
    // separate directory so Slice 1 cannot overwrite that protected baseline.
    outDir: "build",
    emptyOutDir: true,
  },
  test: {
    environment: "jsdom",
    setupFiles: "./src/shared/testing/setupTests.ts",
    css: true,
  },
});
