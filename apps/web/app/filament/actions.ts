"use server";

import { spoolman } from "@/lib/spoolman";
import { revalidatePath } from "next/cache";
import { z } from "zod";

export type ActionState = { ok: true } | { ok: false; error: string };

function errorMessage(err: unknown, fallback: string): string {
  return err instanceof Error ? err.message : fallback;
}

// --- Proveedores ---
const vendorSchema = z.object({ name: z.string().trim().min(1, "El nombre es obligatorio") });

export async function createVendor(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const parsed = vendorSchema.safeParse(Object.fromEntries(formData.entries()));
  if (!parsed.success) return { ok: false, error: parsed.error.issues.map((i) => i.message).join("; ") };
  try {
    await spoolman.createVendor(parsed.data);
  } catch (err) {
    return { ok: false, error: errorMessage(err, "Error al crear el proveedor") };
  }
  revalidatePath("/filament");
  return { ok: true };
}

// --- Filamentos (specs) ---
const filamentSchema = z.object({
  name: z.string().trim().min(1, "El nombre es obligatorio"),
  vendor_id: z.coerce.number().int().positive("Elige un proveedor"),
  material: z.string().trim().min(1, "El material es obligatorio"),
  price: z.coerce.number().positive("El precio debe ser mayor a 0"),
  density: z.coerce.number().positive().default(1.24),
  diameter: z.coerce.number().positive().default(1.75),
  weight: z.coerce.number().positive("El peso del rollo debe ser mayor a 0"),
  color_hex: z.string().trim().optional().or(z.literal("")),
});

export async function createFilament(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const parsed = filamentSchema.safeParse(Object.fromEntries(formData.entries()));
  if (!parsed.success) return { ok: false, error: parsed.error.issues.map((i) => i.message).join("; ") };
  try {
    const { color_hex, ...rest } = parsed.data;
    await spoolman.createFilament({ ...rest, ...(color_hex ? { color_hex } : {}) });
  } catch (err) {
    return { ok: false, error: errorMessage(err, "Error al crear el filamento") };
  }
  revalidatePath("/filament");
  return { ok: true };
}

// --- Bobinas ---
const spoolSchema = z.object({
  filament_id: z.coerce.number().int().positive("Elige un filamento"),
  initial_weight: z.coerce.number().positive("El peso inicial debe ser mayor a 0"),
});

export async function createSpool(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const parsed = spoolSchema.safeParse(Object.fromEntries(formData.entries()));
  if (!parsed.success) return { ok: false, error: parsed.error.issues.map((i) => i.message).join("; ") };
  try {
    await spoolman.createSpool(parsed.data);
  } catch (err) {
    return { ok: false, error: errorMessage(err, "Error al crear la bobina") };
  }
  revalidatePath("/filament");
  return { ok: true };
}

export async function archiveSpool(id: number): Promise<ActionState> {
  try {
    await spoolman.archiveSpool(id);
  } catch (err) {
    return { ok: false, error: errorMessage(err, "No se pudo archivar la bobina") };
  }
  revalidatePath("/filament");
  return { ok: true };
}
