import { computeCost, type CostingProfileInput } from "@app3d/costing";
import { prisma, Prisma } from "@app3d/db";
import type { SpoolmanClient } from "@app3d/spoolman";
import type { HistoryJob } from "./moonraker-client";
import { sendJobOutcomeNotifications } from "./notifications";

const STATUS_MAP: Record<string, "COMPLETED" | "CANCELLED" | "FAILED"> = {
  completed: "COMPLETED",
  cancelled: "CANCELLED",
  error: "FAILED",
};

/** mm de filamento extruido -> gramos, con la densidad/diámetro reales del filamento en Spoolman. */
function gramsFromMm(lengthMm: number, diameterMm: number, densityGCm3: number): number {
  const radiusMm = diameterMm / 2;
  const volumeCm3 = (lengthMm * Math.PI * radiusMm * radiusMm) / 1000;
  return volumeCm3 * densityGCm3;
}

/**
 * Cierra un trabajo terminado: asienta el ledger, descuenta en Spoolman,
 * genera el costo real, avanza el pedido. Idempotente frente a duplicados
 * de `notify_history_changed`: la unicidad vive en el ledger
 * (`@@unique([printJobId, reason])`), no en el cliente ni en este archivo.
 * Si ya se procesó, esta función no vuelve a descontar nada.
 */
export async function finalizeJob(
  job: HistoryJob,
  printerId: string,
  spoolman: SpoolmanClient,
): Promise<void> {
  const printJob = await prisma.printJob.findFirst({
    where: {
      printerId,
      moonrakerFilename: job.filename,
      status: { in: ["PRINTING", "PAUSED"] },
    },
    include: { estimate: true, spoolRef: true, printer: true, orderLine: { include: { order: true } } },
  });
  // Un trabajo ad-hoc (subido fuera de nuestra cola) no tiene fila que cerrar.
  if (!printJob || !printJob.spoolRef) return;

  const status = STATUS_MAP[job.status] ?? "FAILED";
  const spool = await spoolman.getSpool(printJob.spoolRef.spoolmanSpoolId);
  const actualGrams = gramsFromMm(job.filament_used, spool.filament.diameter, spool.filament.density);
  const costPerGramCLP = (spool.filament.price ?? 0) / spool.filament.weight;

  let alreadyProcessed = false;

  try {
    await prisma.$transaction(async (tx) => {
      // Único punto de idempotencia real: si esta fila ya existe, P2002 aborta
      // la transacción completa antes de tocar nada más (ni Spoolman, ni el
      // pedido) — así una repetición de notify_history_changed no hace nada.
      await tx.filamentConsumption.create({
        data: {
          spoolRefId: printJob.spoolRefId!,
          // `FilamentConsumption.grams` es entero: redondear a milésimas aquí
          // era ilusorio (Postgres truncaba la fracción igual). Se redondea
          // una sola vez, a gramos enteros, que es la unidad del ledger.
          grams: Math.round(actualGrams),
          reason: "PRINT",
          printJobId: printJob.id,
        },
      });

      let actualId: string | undefined;
      if (printJob.estimate) {
        const profile = printJob.estimate.profileFrozen as unknown as CostingProfileInput;
        const breakdown = computeCost(
          {
            seconds: job.print_duration,
            powerPrintingW: 120, // TODO: leer de Printer cuando exista ese dato en vivo
            filaments: [{ grams: actualGrams, costPerGramCLP }],
            postProcessMinutes: 0,
          },
          profile,
        );
        const actual = await tx.costSnapshot.create({
          data: {
            kind: "ACTUAL",
            profileId: printJob.estimate.profileId,
            profileFrozen: printJob.estimate.profileFrozen as Prisma.InputJsonValue,
            seconds: job.print_duration,
            grams: actualGrams,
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
        actualId = actual.id;
      }

      await tx.printJob.update({
        where: { id: printJob.id },
        data: {
          status,
          moonrakerJobId: job.job_id,
          finishedAt: new Date(),
          actualSeconds: job.print_duration,
          actualGrams,
          ...(actualId ? { actualId } : {}),
          ...(status === "FAILED" ? { failureReason: "Reportado por Moonraker como error" } : {}),
        },
      });

      if (printJob.orderLine && status === "COMPLETED") {
        const remaining = await tx.printJob.count({
          where: {
            orderLine: { orderId: printJob.orderLine.orderId },
            status: { notIn: ["COMPLETED"] },
            id: { not: printJob.id },
          },
        });
        if (remaining === 0) {
          await tx.order.update({
            where: { id: printJob.orderLine.orderId },
            data: { status: "READY" },
          });
        }
      }
    });
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") {
      alreadyProcessed = true;
    } else {
      throw err;
    }
  }

  // Efecto externo (Spoolman): fuera de la transacción, y solo en la primera
  // pasada — nunca se descuenta dos veces frente a un evento duplicado.
  if (!alreadyProcessed) {
    await spoolman.useSpool(printJob.spoolRef.spoolmanSpoolId, actualGrams);
    await sendJobOutcomeNotifications({
      printerName: printJob.printer.name,
      filename: job.filename,
      status,
      orderCode: printJob.orderLine?.order.code ?? null,
    });
  }
}
