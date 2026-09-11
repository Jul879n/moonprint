"use server";

import { computeCost, type CostingProfileInput } from "@app3d/costing";
import { getOrCreateDefaultPrinter, prisma, upsertSpoolRef } from "@app3d/db";
import { spoolman } from "@/lib/spoolman";
import { workerClient } from "@/lib/worker-client";
import { revalidatePath } from "next/cache";
import { z } from "zod";

export type ActionState = { ok: true } | { ok: false; error: string };

function errorMessage(err: unknown, fallback: string): string {
  return err instanceof Error ? err.message : fallback;
}

function toCostingProfileInput(profile: {
  electricityCLPkWh: number;
  machineCostCLP: number;
  machineLifetimeHours: number;
  maintenanceCLPYear: number;
  annualUseHours: number;
  failureRatePct: { toNumber(): number };
  laborCLPHour: number;
  setupMinutes: number;
  consumablesCLPJob: number;
  overheadPct: { toNumber(): number };
  marginPct: { toNumber(): number };
  vatPct: { toNumber(): number };
}): CostingProfileInput {
  return {
    electricityCLPkWh: profile.electricityCLPkWh,
    machineCostCLP: profile.machineCostCLP,
    machineLifetimeHours: profile.machineLifetimeHours,
    maintenanceCLPYear: profile.maintenanceCLPYear,
    annualUseHours: profile.annualUseHours,
    failureRatePct: profile.failureRatePct.toNumber(),
    laborCLPHour: profile.laborCLPHour,
    setupMinutes: profile.setupMinutes,
    consumablesCLPJob: profile.consumablesCLPJob,
    overheadPct: profile.overheadPct.toNumber(),
    marginPct: profile.marginPct.toNumber(),
    vatPct: profile.vatPct.toNumber(),
  };
}

const enqueueSchema = z.object({
  orderLineId: z.string().min(1),
  gcodeFileId: z.string().min(1),
  spoolId: z.coerce.number().int().positive("Elige una bobina"),
  priority: z.coerce.number().int().default(0),
});

export async function enqueueOrderLine(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const parsed = enqueueSchema.safeParse(Object.fromEntries(formData.entries()));
  if (!parsed.success) return { ok: false, error: parsed.error.issues.map((i) => i.message).join("; ") };
  const { orderLineId, gcodeFileId, spoolId, priority } = parsed.data;

  try {
    const [gcodeFile, spool, profile, printer] = await Promise.all([
      prisma.gcodeFile.findUniqueOrThrow({ where: { id: gcodeFileId }, include: { filaments: true } }),
      spoolman.getSpool(spoolId),
      prisma.costingProfile.findFirst({ where: { isDefault: true } }),
      getOrCreateDefaultPrinter(process.env.MOONRAKER_URL ?? "http://localhost:7801"),
    ]);
    if (!profile) throw new Error("No hay un perfil de costeo configurado");
    if (gcodeFile.estimatedSeconds === null || gcodeFile.filaments.length === 0) {
      throw new Error("El G-code no tiene tiempo o filamento estimado: no se puede encolar");
    }

    const costPerGramCLP = (spool.filament.price ?? 0) / spool.filament.weight;
    const totalGrams = gcodeFile.filaments.reduce((sum, f) => sum + Number(f.grams), 0);
    const costingProfile = toCostingProfileInput(profile);
    const breakdown = computeCost(
      {
        seconds: gcodeFile.estimatedSeconds,
        powerPrintingW: printer.powerPrintingW,
        filaments: gcodeFile.filaments.map((f) => ({ grams: Number(f.grams), costPerGramCLP })),
        postProcessMinutes: 0,
      },
      costingProfile,
    );

    const spoolRef = await upsertSpoolRef({
      spoolmanSpoolId: spoolId,
      materialName: spool.filament.material ?? "Desconocido",
      colorName: spool.filament.name ?? "Sin nombre",
      colorHex: spool.filament.color_hex,
      costPerGramCLP,
    });

    await prisma.$transaction(async (tx) => {
      const estimate = await tx.costSnapshot.create({
        data: {
          kind: "ESTIMATE",
          profileId: profile.id,
          profileFrozen: JSON.parse(JSON.stringify(costingProfile)),
          seconds: gcodeFile.estimatedSeconds!,
          grams: totalGrams,
          filamentCLP: breakdown.filamentCLP,
          energyCLP: breakdown.energyCLP,
          machineCLP: breakdown.machineCLP,
          laborSetupCLP: breakdown.laborSetupCLP,
          laborPostCLP: breakdown.laborPostCLP,
          consumablesCLP: breakdown.consumablesCLP,
          riskCLP: breakdown.riskCLP,
          overheadCLP: breakdown.overheadCLP,
          costTotalCLP: breakdown.costTotalCLP,
          marginCLP: breakdown.marginCLP,
          priceNetCLP: breakdown.priceNetCLP,
          priceGrossCLP: breakdown.priceGrossCLP,
        },
      });

      await tx.printJob.create({
        data: {
          printerId: printer.id,
          gcodeFileId,
          orderLineId,
          spoolRefId: spoolRef.id,
          priority,
          estimatedSeconds: gcodeFile.estimatedSeconds!,
          estimatedGrams: totalGrams,
          estimateId: estimate.id,
        },
      });
    });
  } catch (err) {
    return { ok: false, error: errorMessage(err, "Error al encolar el trabajo") };
  }

  revalidatePath("/queue");
  revalidatePath("/orders");
  return { ok: true };
}

export async function startPrintJob(printJobId: string): Promise<ActionState> {
  try {
    await workerClient.start(printJobId);
  } catch (err) {
    return { ok: false, error: errorMessage(err, "No se pudo iniciar el trabajo") };
  }
  revalidatePath("/queue");
  return { ok: true };
}

export async function pausePrintJob(): Promise<ActionState> {
  try {
    await workerClient.pause();
  } catch (err) {
    return { ok: false, error: errorMessage(err, "No se pudo pausar") };
  }
  revalidatePath("/queue");
  return { ok: true };
}

export async function resumePrintJob(): Promise<ActionState> {
  try {
    await workerClient.resume();
  } catch (err) {
    return { ok: false, error: errorMessage(err, "No se pudo reanudar") };
  }
  revalidatePath("/queue");
  return { ok: true };
}

export async function cancelPrintJob(): Promise<ActionState> {
  try {
    await workerClient.cancel();
  } catch (err) {
    return { ok: false, error: errorMessage(err, "No se pudo cancelar") };
  }
  revalidatePath("/queue");
  return { ok: true };
}

export async function movePriority(printJobId: string, delta: number): Promise<ActionState> {
  try {
    const job = await prisma.printJob.findUniqueOrThrow({ where: { id: printJobId } });
    await prisma.printJob.update({
      where: { id: printJobId },
      data: { priority: job.priority + delta },
    });
  } catch (err) {
    return { ok: false, error: errorMessage(err, "No se pudo reordenar") };
  }
  revalidatePath("/queue");
  return { ok: true };
}
