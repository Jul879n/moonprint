import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    // --expose-gc: permite forzar una recolección antes/después de medir heapUsed
    // en el test de memoria (packages/gcode/src/memory.test.ts).
    pool: "forks",
    execArgv: ["--expose-gc"],
  },
});
