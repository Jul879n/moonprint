import { prisma, type PrismaClient } from "@app3d/db";

/**
 * Recalcula los totales de un pedido a partir de sus líneas.
 * unitPriceCLP siempre se guarda en neto; el bruto usa el IVA del perfil
 * de costeo por defecto de forma uniforme (simplificación deliberada: no
 * se rastrea IVA por línea para líneas manuales sin cotización).
 */
export async function recomputeOrderTotals(
  orderId: string,
  tx: Pick<PrismaClient, "orderLine" | "order" | "costingProfile"> = prisma,
): Promise<void> {
  const lines = await tx.orderLine.findMany({ where: { orderId } });
  const totalNetCLP = lines.reduce((sum, l) => sum + l.unitPriceCLP * l.quantity, 0);
  const profile = await tx.costingProfile.findFirst({ where: { isDefault: true } });
  const vatPct = profile ? profile.vatPct.toNumber() : 0.19;
  const totalGrossCLP = Math.round(totalNetCLP * (1 + vatPct));

  await tx.order.update({ where: { id: orderId }, data: { totalNetCLP, totalGrossCLP } });
}
