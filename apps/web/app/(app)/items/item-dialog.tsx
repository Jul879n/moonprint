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
import { createItem, updateItem } from "./actions";

export interface ItemValues {
  id: string;
  sku: string;
  name: string;
  description: string | null;
  postProcessMin: number;
}

export function ItemDialog({
  mode,
  item,
  trigger,
}: {
  mode: "create" | "edit";
  item?: ItemValues;
  trigger?: React.ReactElement;
}) {
  const action = mode === "create" ? createItem : updateItem;
  const [state, formAction, pending] = useActionState(action, { ok: true });
  const [open, setOpen] = useState(false);
  const wasPending = useRef(false);
  const formId = `item-form-${mode}-${item?.id ?? "new"}`;

  useEffect(() => {
    if (wasPending.current && !pending && state.ok) setOpen(false);
    wasPending.current = pending;
  }, [pending, state]);

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger
        render={
          trigger ?? (
            <Button size="sm">
              <PlusIcon /> Nuevo item
            </Button>
          )
        }
      />
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{mode === "create" ? "Nuevo item" : "Editar item"}</DialogTitle>
          <DialogDescription>Catálogo de piezas imprimibles.</DialogDescription>
        </DialogHeader>
        <form id={formId} action={formAction} className="flex flex-col gap-4">
          {mode === "edit" && item && <input type="hidden" name="id" value={item.id} />}
          <div className="grid grid-cols-2 gap-3">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="sku">SKU</Label>
              <Input id="sku" name="sku" defaultValue={item?.sku} required />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="postProcessMin">Post-proceso (min)</Label>
              <Input
                id="postProcessMin"
                name="postProcessMin"
                type="number"
                min={0}
                defaultValue={item?.postProcessMin ?? 0}
              />
            </div>
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="name">Nombre</Label>
            <Input id="name" name="name" defaultValue={item?.name} required />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="description">Descripción</Label>
            <Textarea id="description" name="description" defaultValue={item?.description ?? ""} />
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
