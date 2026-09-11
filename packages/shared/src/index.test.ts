import { describe, expect, it } from "vitest";
import { printerEvent, printJobStatus } from "./index";

describe("printJobStatus", () => {
  it("acepta los estados válidos del ciclo de vida", () => {
    expect(printJobStatus.parse("QUEUED")).toBe("QUEUED");
    expect(printJobStatus.parse("COMPLETED")).toBe("COMPLETED");
  });

  it("rechaza un estado inventado", () => {
    expect(() => printJobStatus.parse("DONE")).toThrow();
  });
});

describe("printerEvent", () => {
  it("valida un delta típico del worker", () => {
    const parsed = printerEvent.parse({
      printerId: "printer_1",
      state: "printing",
      progress: 0.42,
      jobId: "job_1",
      temps: { bedActual: 60, bedTarget: 60, extruderActual: 210, extruderTarget: 210 },
      at: new Date().toISOString(),
    });
    expect(parsed.state).toBe("printing");
  });

  it("rechaza progress fuera de [0,1]", () => {
    expect(() =>
      printerEvent.parse({
        printerId: "printer_1",
        state: "printing",
        progress: 1.5,
        at: new Date().toISOString(),
      }),
    ).toThrow();
  });
});
