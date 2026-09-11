import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    // e2e/ contiene specs de Playwright (@axe-core/playwright), no de Vitest.
    exclude: ["**/node_modules/**", "e2e/**"],
  },
});
