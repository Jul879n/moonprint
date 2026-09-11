"use server";

import { computeCost } from "@app3d/costing";
import { prisma } from "@app3d/db";
import { spoolman } from "@/lib/spoolman";
import { generateToken } from "@/lib/public-token";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { recomputeOrderTotals } from "./order-totals";

export type ActionState = { ok: true } | { ok: false; error: string };

function errorMessage(err: unknown, fallback: string): string {
  return err instanceof Error ? err.message : fallback;
}

async function nextOrderCode(): Promise<string> {
  const year = new Date().getFullYear();
  const prefix = `P-${year}-`;
  const last = await prisma.order.findFirst({
    where: { code: { startsWith: prefix } },
    orderBy: { code: "desc" },
  });
  const lastSeq = last ? Number(last.code.slice(prefix.length)) : 0;
  return `${prefix}${String(lastSeq + 1).padStart(4, "0")}`;
}

const createOrderSchema = z.object({ customerId: z.string().min(1, "Elige un cliente") });

export async function createOrder(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const parsed = createOrderSchema.safeParse(Object.fromEntries(formData.entries()));
  if (!parsed.success) return { ok: false, error: parsed.error.issues.map((i) => i.message).join("; ") };

  let orderId: string;
  try {
    const code = await nextOrderCode();
    const order = await prisma.order.create({
      data: { code, customerId: parsed.data.customerId },
    });
    orderId = order.id;
  } catch (err) {
    return { ok: false, error: errorMessage(err, "Error al crear el pedido") };
  }
  revalidatePath("/orders");
  redirect(`/orders/${orderId}`);
}

const manualLineSchema = z.object({
  orderId: z.string().min(1),
  description: z.string().trim().min(1, "La descripción es obligatoria"),
  quantity: z.coerce.number().int().min(1),
  unitPriceCLP: z.coerce.number().int().min(0),
});

export async function addManualLine(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const parsed = manualLineSchema.safeParse(Object.fromEntries(formData.entries()));
  if (!parsed.success) return { ok: false, error: parsed.error.issues.map((i) => i.message).join("; ") };
  try {
    await prisma.orderLine.create({ data: parsed.data });
    await recomputeOrderTotals(parsed.data.orderId);
  } catch (err) {
    return { ok: false, error: errorMessage(err, "Error al agregar la línea") };
  }
  revalidatePath(`/orders/${parsed.data.orderId}`);
  return { ok: true };
}

const gcodeLineSchema = z.object({
  orderId: z.string().min(1),
  gcodeFileId: z.string().min(1),
  spoolId: z.coerce.number().int().positive("Elige una bobina"),
  quantity: z.coerce.number().int().min(1),
  postProcessMinutes: z.coerce.number().int().min(0),
});

export async function addGcodeLine(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const parsed = gcodeLineSchema.safeParse(Object.fromEntries(formData.entries()));
  if (!parsed.success) return { ok: false, error: parsed.error.issues.map((i) => i.message).join("; ") };
  const { orderId, gcodeFileId, spoolId, quantity, postProcessMinutes } = parsed.data;

  try {
    const [gcodeFile, spool, profile] = await Promise.all([
      prisma.gcodeFile.findUniqueOrThrow({ where: { id: gcodeFileId }, include: { filaments: true } }),
      spoolman.getSpool(spoolId),
      prisma.costingProfile.findFirst({ where: { isDefault: true } }),
    ]);
    if (!profile) throw new Error("No hay un perfil de costeo configurado");
    if (gcodeFile.estimatedSeconds === null) {
      throw new Error("El G-code no tiene tiempo estimado: no se puede cotizar");
    }
    if (gcodeFile.filaments.length === 0) {
      throw new Error("El G-code no tiene consumo de filamento: no se puede cotizar");
    }

    const costPerGramCLP = (spool.filament.price ?? 0) / spool.filament.weight;
    const breakdown = computeCost(
      {
        seconds: gcodeFile.estimatedSeconds,
        powerPrintingW: 120, // TODO(F4): tomar de la impresora real, no hay una aún
        filaments: gcodeFile.filaments.map((f) => ({
          grams: Number(f.grams),
          costPerGramCLP,
        })),
        postProcessMinutes,
      },
      {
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
      },
    );

    const totalGrams = gcodeFile.filaments.reduce((sum, f) => sum + Number(f.grams), 0);

    await prisma.$transaction(async (tx) => {
      const quote = await tx.costSnapshot.create({
        data: {
          kind: "ESTIMATE",
          profileId: profile.id,
          profileFrozen: JSON.parse(
            JSON.stringify({
              electricityCLPkWh: profile.electricityCLPkWh,
              machineCostCLP: profile.machineCostCLP,
              machineLifetimeHours: profile.machineLifetimeHours,
              maintenanceCLPYear: profile.maintenanceCLPYear,
              annualUseHours: profile.annualUseHours,
              failureRatePct: profile.failureRatePct,
              laborCLPHour: profile.laborCLPHour,
              setupMinutes: profile.setupMinutes,
              consumablesCLPJob: profile.consumablesCLPJob,
              overheadPct: profile.overheadPct,
              marginPct: profile.marginPct,
              vatPct: profile.vatPct,
            }),
          ),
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

      await tx.orderLine.create({
        data: {
          orderId,
          gcodeFileId,
          description: gcodeFile.originalName,
          quantity,
          unitPriceCLP: breakdown.priceNetCLP,
          quoteId: quote.id,
        },
      });
    });

    await recomputeOrderTotals(orderId);
  } catch (err) {
    return { ok: false, error: errorMessage(err, "Error al cotizar el G-code") };
  }

  revalidatePath(`/orders/${orderId}`);
  return { ok: true };
}

export async function generatePublicLink(
  orderId: string,
): Promise<{ ok: true; token: string } | { ok: false; error: string }> {
  try {
    const { token, hash } = generateToken();
    await prisma.order.update({
      where: { id: orderId },
      data: { publicTokenHash: hash, publicTokenExpiresAt: null },
    });
    revalidatePath(`/orders/${orderId}`);
    return { ok: true, token };
  } catch (err) {
    return { ok: false, error: errorMessage(err, "No se pudo generar el link") };
  }
}

export async function revokePublicLink(orderId: string): Promise<ActionState> {
  try {
    await prisma.order.update({
      where: { id: orderId },
      data: { publicTokenHash: null, publicTokenExpiresAt: null },
    });
  } catch (err) {
    return { ok: false, error: errorMessage(err, "No se pudo revocar el link") };
  }
  revalidatePath(`/orders/${orderId}`);
  return { ok: true };
}

export async function deletePhoto(photoId: string, orderId: string): Promise<ActionState> {
  try {
    await prisma.orderPhoto.delete({ where: { id: photoId } });
  } catch (err) {
    return { ok: false, error: errorMessage(err, "No se pudo eliminar la foto") };
  }
  revalidatePath(`/orders/${orderId}`);
  return { ok: true };
}

export async function deleteLine(lineId: string, orderId: string): Promise<ActionState> {
  try {
    await prisma.orderLine.delete({ where: { id: lineId } });
    await recomputeOrderTotals(orderId);
  } catch (err) {
    return { ok: false, error: errorMessage(err, "No se pudo eliminar la línea") };
  }
  revalidatePath(`/orders/${orderId}`);
  return { ok: true };
}
