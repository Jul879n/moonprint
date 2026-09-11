import type { SpoolRef } from "@prisma/client";
import { prisma } from "./client";

export interface SpoolRefInput {
  spoolmanSpoolId: number;
  materialName: string;
  colorName: string;
  colorHex?: string | null;
  costPerGramCLP: number;
}

/** Espejo mínimo de una bobina de Spoolman. Refresca la caché en cada uso. */
export async function upsertSpoolRef(input: SpoolRefInput): Promise<SpoolRef> {
  return prisma.spoolRef.upsert({
    where: { spoolmanSpoolId: input.spoolmanSpoolId },
    create: {
      spoolmanSpoolId: input.spoolmanSpoolId,
      materialName: input.materialName,
      colorName: input.colorName,
      colorHex: input.colorHex ?? null,
      costPerGramCLP: input.costPerGramCLP,
    },
    update: {
      materialName: input.materialName,
      colorName: input.colorName,
      colorHex: input.colorHex ?? null,
      costPerGramCLP: input.costPerGramCLP,
      cachedAt: new Date(),
    },
  });
}
