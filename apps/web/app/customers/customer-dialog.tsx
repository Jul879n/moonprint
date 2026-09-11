"use client";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { PlusIcon } from "lucide-react";
import { useActionState, useEffect, useRef, useState } from "react";
import { createCustomer, updateCustomer } from "./actions";

export interface CustomerValues {
  id: string;
  name: string;
  email: string | null;
  phone: string | null;
  rut: string | null;
  notes: string | null;
}

export function CustomerDialog({
  mode,
  customer,
  trigger,
}: {
  mode: "create" | "edit";
  customer?: CustomerValues;
  trigger?: React.ReactElement;
}) {
  const action = mode === "create" ? createCustomer : updateCustomer;
  const [state, formAction, pending] = useActionState(action, { ok: true });
  const [open, setOpen] = useState(false);
  const wasPending = useRef(false);
  const formId = `customer-form-${mode}-${customer?.id ?? "new"}`;

  // Cierra el diálogo justo cuando un submit en curso termina sin error;
  // nunca en el render inicial (wasPending arranca en false).
  useEffect(() => {
    if (wasPending.current && !pending && state.ok) {
      setOpen(false);
    }
    wasPending.current = pending;
  }, [pending, state]);

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
      }}
    >
      <DialogTrigger
        render={
          trigger ?? (
            <Button size="sm">
              <PlusIcon /> Nuevo cliente
            </Button>
          )
        }
      />
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{mode === "create" ? "Nuevo cliente" : "Editar cliente"}</DialogTitle>
          <DialogDescription>Datos de contacto y notas internas.</DialogDescription>
        </DialogHeader>
        <form id={formId} action={formAction} className="flex flex-col gap-4">
          {mode === "edit" && customer && <input type="hidden" name="id" value={customer.id} />}
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="name">Nombre</Label>
            <Input id="name" name="name" defaultValue={customer?.name} required />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="email">Correo</Label>
              <Input id="email" name="email" type="email" defaultValue={customer?.email ?? ""} />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="phone">Teléfono</Label>
              <Input id="phone" name="phone" defaultValue={customer?.phone ?? ""} />
            </div>
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="rut">RUT</Label>
            <Input id="rut" name="rut" defaultValue={customer?.rut ?? ""} />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="notes">Notas</Label>
            <Textarea id="notes" name="notes" defaultValue={customer?.notes ?? ""} />
          </div>
          {!state.ok && (
            <p role="alert" className="text-destructive text-sm">
              {state.error}
            </p>
          )}
        </form>
        <DialogFooter>
          <DialogClose render={<Button variant="outline">Cancelar</Button>} />
          <Button type="submit" form={formId} disabled={pending}>
            {pending ? "Guardando…" : "Guardar"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
