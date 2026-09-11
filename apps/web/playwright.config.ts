import { defineConfig, devices } from "@playwright/test";

/** Config mínima para tests de accesibilidad contra un dev server ya corriendo. */
export default defineConfig({
  testDir: "./e2e",
  fullyParallel: true,
  reporter: "list",
  use: {
    baseURL: "http://localhost:3000",
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
});
