"use server";

import { prisma } from "@app3d/db";
import { revalidatePath } from "next/cache";
import { z } from "zod";

const profileSchema = z.object({
  id: z.string().min(1),
  electricityCLPkWh: z.coerce.number().int().min(0),
  machineCostCLP: z.coerce.number().int().min(0),
  machineLifetimeHours: z.coerce.number().int().min(1),
  maintenanceCLPYear: z.coerce.number().int().min(0),
  annualUseHours: z.coerce.number().int().min(1),
  failureRatePct: z.coerce.number().min(0).max(0.89),
  laborCLPHour: z.coerce.number().int().min(0),
  setupMinutes: z.coerce.number().int().min(0),
  consumablesCLPJob: z.coerce.number().int().min(0),
  overheadPct: z.coerce.number().min(0),
  marginPct: z.coerce.number().min(0),
  vatPct: z.coerce.number().min(0),
});

export type ProfileFormState = { ok: true } | { ok: false; error: string };

/** Persiste el perfil de costeo. Errores reales, nunca fallos silenciosos. */
export async function updateCostingProfile(
  _prev: ProfileFormState,
  formData: FormData,
): Promise<ProfileFormState> {
  const raw = Object.fromEntries(formData.entries());
  const parsed = profileSchema.safeParse(raw);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues.map((i) => i.message).join("; ") };
  }
  const { id, ...data } = parsed.data;
  try {
    await prisma.costingProfile.update({ where: { id }, data });
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "Error desconocido al guardar" };
  }
  revalidatePath("/costing");
  return { ok: true };
}
