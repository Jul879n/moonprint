"use client";

import type { Customer } from "@app3d/db";
import { ComboboxField } from "@/components/combobox-field";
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
import { Label } from "@/components/ui/label";
import { PlusIcon } from "lucide-react";
import { useActionState } from "react";
import { createOrder } from "./actions";

export function NewOrderDialog({ customers }: { customers: Customer[] }) {
  const [state, formAction, pending] = useActionState(createOrder, { ok: true });

  return (
    <Dialog>
      <DialogTrigger
        render={
          <Button size="sm" disabled={customers.length === 0}>
            <PlusIcon /> Nuevo pedido
          </Button>
        }
      />
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Nuevo pedido</DialogTitle>
          <DialogDescription>Elige el cliente para empezar a agregar líneas.</DialogDescription>
        </DialogHeader>
        <form id="order-form" action={formAction} className="flex flex-col gap-4">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="customerId">Cliente</Label>
            <ComboboxField
              id="customerId"
              name="customerId"
              placeholder="Elige un cliente"
              items={customers.map((c) => ({ value: c.id, label: c.name }))}
            />
          </div>
          {!state.ok && (
            <p role="alert" className="text-destructive text-sm">
              {state.error}
            </p>
          )}
        </form>
        <DialogFooter>
          <DialogClose render={<Button variant="outline">Cancelar</Button>} />
          <Button type="submit" form="order-form" disabled={pending}>
            {pending ? "Creando…" : "Crear"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
