/**
 * Mapeo semántico de estados a "semáforo" (verde/amarillo/rojo/neutro).
 * Siempre se usa junto a texto/ícono existente — nunca reemplaza el badge.
 */
export type StatusTone = "success" | "warning" | "danger" | "neutral";

/** OrderStatus (packages/db/prisma/schema.prisma) */
export const orderStatusTone: Record<string, StatusTone> = {
  DRAFT: "neutral",
  QUOTED: "neutral",
  APPROVED: "warning",
  IN_PRODUCTION: "warning",
  READY: "success",
  DELIVERED: "success",
  CANCELLED: "danger",
};

/** PrintJobStatus (packages/db/prisma/schema.prisma) */
export const jobStatusTone: Record<string, StatusTone> = {
  QUEUED: "neutral",
  UPLOADING: "neutral",
  PRINTING: "success",
  PAUSED: "warning",
  COMPLETED: "success",
  CANCELLED: "danger",
  FAILED: "danger",
};

/** PrinterEvent["state"] (packages/shared + apps/web/lib/use-printer-stream.ts) */
export const printerStateTone: Record<string, StatusTone> = {
  ready: "success",
  printing: "success",
  complete: "success",
  paused: "warning",
  cancelled: "danger",
  error: "danger",
  offline: "danger",
};

/**
 * Stock de una bobina de filamento, según % de peso restante sobre el peso
 * inicial (Spoolman `filament.weight`). Umbrales: >=30% ok, 10-30% bajo,
 * <10% crítico.
 */
export function spoolStockTone(remainingGrams: number, initialGrams: number): StatusTone {
  if (initialGrams <= 0) return "neutral";
  const pct = (remainingGrams / initialGrams) * 100;
  if (pct < 10) return "danger";
  if (pct < 30) return "warning";
  return "success";
}
