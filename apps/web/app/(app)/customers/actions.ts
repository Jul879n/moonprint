"use server";

import { prisma } from "@app3d/db";
import { revalidatePath } from "next/cache";
import { z } from "zod";

export type ActionState = { ok: true } | { ok: false; error: string };

const customerSchema = z.object({
  name: z.string().trim().min(1, "El nombre es obligatorio"),
  email: z.string().trim().email("Correo inválido").optional().or(z.literal("")),
  phone: z.string().trim().optional().or(z.literal("")),
  rut: z.string().trim().optional().or(z.literal("")),
  notes: z.string().trim().optional().or(z.literal("")),
});

function emptyToUndefined(v: string | undefined) {
  return v && v.length > 0 ? v : undefined;
}

export async function createCustomer(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const parsed = customerSchema.safeParse(Object.fromEntries(formData.entries()));
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues.map((i) => i.message).join("; ") };
  }
  try {
    await prisma.customer.create({
      data: {
        name: parsed.data.name,
        email: emptyToUndefined(parsed.data.email),
        phone: emptyToUndefined(parsed.data.phone),
        rut: emptyToUndefined(parsed.data.rut),
        notes: emptyToUndefined(parsed.data.notes),
      },
    });
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "Error al crear el cliente" };
  }
  revalidatePath("/customers");
  return { ok: true };
}

export async function updateCustomer(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const id = formData.get("id");
  if (typeof id !== "string" || !id) return { ok: false, error: "Falta el id del cliente" };
  const parsed = customerSchema.safeParse(Object.fromEntries(formData.entries()));
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues.map((i) => i.message).join("; ") };
  }
  try {
    await prisma.customer.update({
      where: { id },
      data: {
        name: parsed.data.name,
        email: emptyToUndefined(parsed.data.email),
        phone: emptyToUndefined(parsed.data.phone),
        rut: emptyToUndefined(parsed.data.rut),
        notes: emptyToUndefined(parsed.data.notes),
      },
    });
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "Error al actualizar el cliente" };
  }
  revalidatePath("/customers");
  return { ok: true };
}

export async function deleteCustomer(id: string): Promise<ActionState> {
  try {
    await prisma.customer.delete({ where: { id } });
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof Error
          ? `No se pudo eliminar: ${err.message}`
          : "No se pudo eliminar el cliente",
    };
  }
  revalidatePath("/customers");
  return { ok: true };
}
