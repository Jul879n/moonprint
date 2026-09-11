"use server";

import { prisma } from "@app3d/db";
import { revalidatePath } from "next/cache";
import { z } from "zod";

export type ActionState = { ok: true } | { ok: false; error: string };

const adjustSchema = z.object({
  printJobId: z.string().min(1),
  weighedGrams: z.coerce
    .number()
    .nonnegative("El peso no puede ser negativo")
    .max(100_000, "Peso fuera de rango"),
});

/**
 * Corrige el consumo real de un trabajo terminado con el peso de balanza.
 *
 * El asiento ADJUSTMENT es absoluto, no incremental: se fija de modo que la
 * suma del ledger del trabajo (PRINT + PURGE + WASTE + ADJUSTMENT) sea igual
 * al peso pesado. Así una segunda corrección no arrastra el error de la
 * primera, y respeta `@@unique([printJobId, reason])` (un solo ADJUSTMENT por
 * trabajo) con un upsert en vez de acumular filas.
 *
 * El `CostSnapshot` ACTUAL no se recalcula a propósito: es la constancia
 * histórica del costo congelado al finalizar el trabajo.
 */
export async function adjustJobWeight(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const parsed = adjustSchema.safeParse(Object.fromEntries(formData.entries()));
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues.map((i) => i.message).join("; ") };
  }
  const { printJobId, weighedGrams } = parsed.data;

  try {
    await prisma.$transaction(async (tx) => {
      const job = await tx.printJob.findUniqueOrThrow({
        where: { id: printJobId },
        include: { consumptions: true },
      });
      if (!job.spoolRefId) {
        throw new Error("El trabajo no tiene bobina asociada: no se puede asentar la corrección");
      }
      if (job.finishedAt === null) {
        throw new Error("Solo se puede corregir por pesaje un trabajo ya terminado");
      }

      // `FilamentConsumption.grams` es entero: el ledger trabaja en gramos
      // enteros, así que se redondea una sola vez, aquí.
      const otherGrams = job.consumptions
        .filter((c) => c.reason !== "ADJUSTMENT")
        .reduce((sum, c) => sum + c.grams, 0);
      const adjustmentGrams = Math.round(weighedGrams) - otherGrams;

      await tx.filamentConsumption.upsert({
        where: { printJobId_reason: { printJobId: job.id, reason: "ADJUSTMENT" } },
        create: {
          spoolRefId: job.spoolRefId,
          grams: adjustmentGrams,
          reason: "ADJUSTMENT",
          printJobId: job.id,
          note: "Corrección por pesaje real",
        },
        update: { grams: adjustmentGrams, note: "Corrección por pesaje real" },
      });

      await tx.printJob.update({
        where: { id: job.id },
        data: { actualGrams: weighedGrams },
      });
    });
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "No se pudo registrar la corrección",
    };
  }

  revalidatePath("/reports/accuracy");
  revalidatePath("/filament");
  return { ok: true };
}
