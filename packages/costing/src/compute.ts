/**
 * Modelo de costeo. Función pura: sin DB, sin red, testeable a mano.
 * Ver /Users/jul879n/.claude/plans/quiero-mesclar-filaops-y-zany-wave.md → "Modelo de costeo".
 *
 * Regla de redondeo: todo el cálculo interno usa decimales; se redondea
 * UNA sola vez por campo, al final. Nunca se encadenan redondeos.
 */

export interface FilamentUsage {
  /** Gramos usados de esta bobina/extrusor. */
  grams: number;
  /** Costo por gramo de esa bobina, en CLP (viene de Spoolman: precio / peso inicial). */
  costPerGramCLP: number;
}

export interface CostingProfileInput {
  electricityCLPkWh: number;
  machineCostCLP: number;
  machineLifetimeHours: number;
  maintenanceCLPYear: number;
  annualUseHours: number;
  /** Tasa de fallo esperada, 0–1. Se valida < 0.9 para evitar división explosiva. */
  failureRatePct: number;
  laborCLPHour: number;
  setupMinutes: number;
  consumablesCLPJob: number;
  overheadPct: number;
  marginPct: number;
  vatPct: number;
}

export interface CostingJobInput {
  seconds: number;
  powerPrintingW: number;
  filaments: FilamentUsage[];
  postProcessMinutes: number;
}

export interface CostBreakdown {
  filamentCLP: number;
  energyCLP: number;
  machineCLP: number;
  laborSetupCLP: number;
  laborPostCLP: number;
  consumablesCLP: number;
  riskCLP: number;
  overheadCLP: number;
  costTotalCLP: number;
  marginCLP: number;
  priceNetCLP: number;
  priceGrossCLP: number;
}

export function computeCost(job: CostingJobInput, profile: CostingProfileInput): CostBreakdown {
  if (profile.failureRatePct < 0 || profile.failureRatePct >= 0.9) {
    throw new Error(
      `failureRatePct fuera de rango: ${profile.failureRatePct} (debe estar en [0, 0.9))`,
    );
  }

  const hours = job.seconds / 3600;

  const filamentCLPExact = job.filaments.reduce(
    (sum, f) => sum + f.grams * f.costPerGramCLP,
    0,
  );

  const energyCLPExact =
    (job.powerPrintingW / 1000) * hours * profile.electricityCLPkWh;

  const machineCLPHourExact =
    profile.machineCostCLP / profile.machineLifetimeHours +
    profile.maintenanceCLPYear / profile.annualUseHours;
  const machineCLPExact = hours * machineCLPHourExact;

  const laborSetupCLPExact = (profile.setupMinutes * profile.laborCLPHour) / 60;
  const laborPostCLPExact = (job.postProcessMinutes * profile.laborCLPHour) / 60;

  const directoExact =
    filamentCLPExact +
    energyCLPExact +
    machineCLPExact +
    laborSetupCLPExact +
    profile.consumablesCLPJob;

  const riskCLPExact = directoExact * (1 / (1 - profile.failureRatePct) - 1);

  const subtotalExact = directoExact + riskCLPExact + laborPostCLPExact;
  const overheadCLPExact = subtotalExact * profile.overheadPct;
  const costTotalCLPExact = subtotalExact + overheadCLPExact;
  const marginCLPExact = costTotalCLPExact * profile.marginPct;
  const priceNetCLPExact = costTotalCLPExact + marginCLPExact;
  const priceGrossCLPExact = priceNetCLPExact * (1 + profile.vatPct);

  return {
    filamentCLP: Math.round(filamentCLPExact),
    energyCLP: Math.round(energyCLPExact),
    machineCLP: Math.round(machineCLPExact),
    laborSetupCLP: Math.round(laborSetupCLPExact),
    laborPostCLP: Math.round(laborPostCLPExact),
    consumablesCLP: Math.round(profile.consumablesCLPJob),
    riskCLP: Math.round(riskCLPExact),
    overheadCLP: Math.round(overheadCLPExact),
    costTotalCLP: Math.round(costTotalCLPExact),
    marginCLP: Math.round(marginCLPExact),
    priceNetCLP: Math.round(priceNetCLPExact),
    priceGrossCLP: Math.round(priceGrossCLPExact),
  };
}
