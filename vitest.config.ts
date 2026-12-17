import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  test: {
    globals: true,
    // Hermetic: no test may reach a real API, whatever the machine has in .env or the shell (P4-NEW-8).
    // Port 1 refuses connections at once. Tests that need an API mock the api modules.
    env: { VITE_API_URL: "http://127.0.0.1:1" },
    environment: "jsdom",
    setupFiles: ["./src/test/setup.ts"],
    include: ["src/**/*.{test,spec}.{ts,tsx}"],
    coverage: {
      provider: "v8",
      reporter: ["text", "json", "html"],
      exclude: ["node_modules/", "src/test/"],
    },
  },
});
