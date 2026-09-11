"use server";

import { prisma } from "@app3d/db";
import { revalidatePath } from "next/cache";
import { z } from "zod";

export type ActionState = { ok: true } | { ok: false; error: string };

const itemSchema = z.object({
  sku: z.string().trim().min(1, "El SKU es obligatorio"),
  name: z.string().trim().min(1, "El nombre es obligatorio"),
  description: z.string().trim().optional().or(z.literal("")),
  postProcessMin: z.coerce.number().int().min(0),
});

function emptyToUndefined(v: string | undefined) {
  return v && v.length > 0 ? v : undefined;
}

export async function createItem(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const parsed = itemSchema.safeParse(Object.fromEntries(formData.entries()));
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues.map((i) => i.message).join("; ") };
  }
  try {
    await prisma.item.create({
      data: {
        sku: parsed.data.sku,
        name: parsed.data.name,
        description: emptyToUndefined(parsed.data.description),
        postProcessMin: parsed.data.postProcessMin,
      },
    });
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "Error al crear el item" };
  }
  revalidatePath("/items");
  return { ok: true };
}

export async function updateItem(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const id = formData.get("id");
  if (typeof id !== "string" || !id) return { ok: false, error: "Falta el id del item" };
  const parsed = itemSchema.safeParse(Object.fromEntries(formData.entries()));
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues.map((i) => i.message).join("; ") };
  }
  try {
    await prisma.item.update({
      where: { id },
      data: {
        sku: parsed.data.sku,
        name: parsed.data.name,
        description: emptyToUndefined(parsed.data.description),
        postProcessMin: parsed.data.postProcessMin,
      },
    });
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "Error al actualizar el item" };
  }
  revalidatePath("/items");
  return { ok: true };
}

export async function deleteItem(id: string): Promise<ActionState> {
  try {
    await prisma.item.delete({ where: { id } });
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? `No se pudo eliminar: ${err.message}` : "No se pudo eliminar el item",
    };
  }
  revalidatePath("/items");
  return { ok: true };
}
