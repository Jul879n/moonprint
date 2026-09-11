import type { CostingProfile } from "@prisma/client";
import { prisma } from "./client";

/** Valores iniciales razonables para una Ender 3 V3 KE en Chile (CLP). */
const SEED_DEFAULTS = {
  name: "Perfil por defecto",
  isDefault: true,
  electricityCLPkWh: 160,
  machineCostCLP: 250_000,
  machineLifetimeHours: 5000,
  maintenanceCLPYear: 15_000,
  annualUseHours: 1000,
  failureRatePct: 0.07,
  laborCLPHour: 6000,
  setupMinutes: 10,
  consumablesCLPJob: 0,
  overheadPct: 0,
  marginPct: 0.4,
  vatPct: 0.19,
} as const;

/** Obtiene el perfil de costeo marcado como default, o lo crea con valores semilla. */
export async function getOrCreateDefaultProfile(): Promise<CostingProfile> {
  const existing = await prisma.costingProfile.findFirst({ where: { isDefault: true } });
  if (existing) return existing;
  return prisma.costingProfile.create({ data: SEED_DEFAULTS });
}
