import { z } from "zod";

export const spoolmanVendor = z.object({
  id: z.number().int(),
  name: z.string(),
});
export type SpoolmanVendor = z.infer<typeof spoolmanVendor>;
export const spoolmanVendorList = z.array(spoolmanVendor);

/** Subconjunto de la respuesta de Spoolman que realmente usamos. Todo lo demás se ignora. */
export const spoolmanFilament = z.object({
  id: z.number().int(),
  name: z.string().nullable().optional(),
  vendor: spoolmanVendor.nullable().optional(),
  material: z.string().nullable().optional(),
  price: z.number().nullable().optional(),
  weight: z.number(), // gramos totales del rollo lleno
  density: z.number(),
  diameter: z.number(),
  // Spoolman omite el campo por completo (no lo manda como null) cuando no
  // hay color configurado; se acepta ambos casos.
  color_hex: z.string().nullable().optional(),
});
export type SpoolmanFilament = z.infer<typeof spoolmanFilament>;
export const spoolmanFilamentList = z.array(spoolmanFilament);

export const spoolmanSpool = z.object({
  id: z.number().int(),
  filament: spoolmanFilament,
  remaining_weight: z.number().nullable(),
  used_weight: z.number(),
  archived: z.boolean(),
});
export type SpoolmanSpool = z.infer<typeof spoolmanSpool>;

export const spoolmanSpoolList = z.array(spoolmanSpool);
