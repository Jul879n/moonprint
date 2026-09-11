import { describe, expect, it } from "vitest";
import { computeCost } from "./compute";

describe("computeCost", () => {
  it("calcula el costo y precio para un trabajo de 2 horas (cifras verificadas a mano en CLP)", () => {
    const result = computeCost(
      {
        seconds: 7200,
        powerPrintingW: 120,
        filaments: [{ grams: 20, costPerGramCLP: 100 }],
        postProcessMinutes: 5,
      },
      {
        electricityCLPkWh: 160,
        machineCostCLP: 300_000,
        machineLifetimeHours: 5000,
        maintenanceCLPYear: 0,
        annualUseHours: 1000,
        failureRatePct: 0.07,
        laborCLPHour: 8000,
        setupMinutes: 10,
        consumablesCLPJob: 100,
        overheadPct: 0,
        marginPct: 0.4,
        vatPct: 0.19,
      },
    );

    expect(result).toEqual({
      filamentCLP: 2000,
      energyCLP: 38,
      machineCLP: 120,
      laborSetupCLP: 1333,
      laborPostCLP: 667,
      consumablesCLP: 100,
      riskCLP: 270,
      overheadCLP: 0,
      costTotalCLP: 4529,
      marginCLP: 1811,
      priceNetCLP: 6340,
      priceGrossCLP: 7545,
    });
  });

  it("suma múltiples filamentos a distinto costo por gramo", () => {
    const result = computeCost(
      {
        seconds: 3600,
        powerPrintingW: 100,
        filaments: [
          { grams: 10, costPerGramCLP: 50 },
          { grams: 5, costPerGramCLP: 200 },
        ],
        postProcessMinutes: 0,
      },
      {
        electricityCLPkWh: 150,
        machineCostCLP: 0,
        machineLifetimeHours: 5000,
        maintenanceCLPYear: 0,
        annualUseHours: 1000,
        failureRatePct: 0,
        laborCLPHour: 0,
        setupMinutes: 0,
        consumablesCLPJob: 0,
        overheadPct: 0,
        marginPct: 0,
        vatPct: 0,
      },
    );

    // 10*50 + 5*200 = 1500
    expect(result.filamentCLP).toBe(1500);
    // sin fallo, sin margen, sin IVA: el precio neto es el costo directo
    expect(result.riskCLP).toBe(0);
    expect(result.priceNetCLP).toBe(result.costTotalCLP);
    expect(result.priceGrossCLP).toBe(result.priceNetCLP);
  });

  it("rechaza una tasa de fallo fuera de rango para evitar división explosiva", () => {
    const job = {
      seconds: 60,
      powerPrintingW: 100,
      filaments: [],
      postProcessMinutes: 0,
    };
    const baseProfile = {
      electricityCLPkWh: 100,
      machineCostCLP: 0,
      machineLifetimeHours: 1,
      maintenanceCLPYear: 0,
      annualUseHours: 1,
      laborCLPHour: 0,
      setupMinutes: 0,
      consumablesCLPJob: 0,
      overheadPct: 0,
      marginPct: 0,
      vatPct: 0,
    };

    expect(() => computeCost(job, { ...baseProfile, failureRatePct: 0.9 })).toThrow();
    expect(() => computeCost(job, { ...baseProfile, failureRatePct: -0.01 })).toThrow();
    expect(() => computeCost(job, { ...baseProfile, failureRatePct: 0.89 })).not.toThrow();
  });
});
