import type { Printer } from "@prisma/client";
import { prisma } from "./client";

/** Obtiene la única impresora configurada, o la crea con la URL dada (dev: el simulador). */
export async function getOrCreateDefaultPrinter(moonrakerUrl: string): Promise<Printer> {
  const existing = await prisma.printer.findFirst();
  if (existing) return existing;
  return prisma.printer.create({
    data: { name: "Ender 3 V3 KE", moonrakerUrl },
  });
}
