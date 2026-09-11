import { z } from "zod";

/** Estados posibles de un trabajo de impresión (fuente de verdad: PrintJob.status en Prisma). */
export const printJobStatus = z.enum([
  "QUEUED",
  "UPLOADING",
  "PRINTING",
  "PAUSED",
  "COMPLETED",
  "CANCELLED",
  "FAILED",
]);
export type PrintJobStatus = z.infer<typeof printJobStatus>;

/** Delta enviado por el worker vía pg_notify y consumido por /api/events (SSE). */
export const printerEvent = z.object({
  printerId: z.string(),
  state: z.enum(["ready", "printing", "paused", "complete", "cancelled", "error", "offline"]),
  progress: z.number().min(0).max(1).optional(),
  jobId: z.string().optional(),
  etaAt: z.string().datetime().optional(),
  temps: z
    .object({
      bedActual: z.number(),
      bedTarget: z.number(),
      extruderActual: z.number(),
      extruderTarget: z.number(),
    })
    .optional(),
  at: z.string().datetime(),
});
export type PrinterEvent = z.infer<typeof printerEvent>;
