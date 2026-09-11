"use client";

import type { SpoolmanVendor } from "@app3d/spoolman";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { PlusIcon } from "lucide-react";
import { useActionState, useEffect, useRef, useState } from "react";
import { createVendor } from "./actions";

export function VendorSection({ vendors }: { vendors: SpoolmanVendor[] }) {
  const [state, formAction, pending] = useActionState(createVendor, { ok: true });
  const [open, setOpen] = useState(false);
  const wasPending = useRef(false);

  useEffect(() => {
    if (wasPending.current && !pending && state.ok) setOpen(false);
    wasPending.current = pending;
  }, [pending, state]);

  return (
    <div className="flex flex-col gap-4 pt-4">
      <div className="flex justify-end">
        <Dialog open={open} onOpenChange={setOpen}>
          <DialogTrigger
            render={
              <Button size="sm">
                <PlusIcon /> Nuevo proveedor
              </Button>
            }
          />
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Nuevo proveedor</DialogTitle>
            </DialogHeader>
            <form id="vendor-form" action={formAction} className="flex flex-col gap-4">
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="vendor-name">Nombre</Label>
                <Input id="vendor-name" name="name" required />
              </div>
              {!state.ok && (
                <p role="alert" className="text-destructive text-sm">
                  {state.error}
                </p>
              )}
            </form>
            <DialogFooter>
              <DialogClose render={<Button variant="outline">Cancelar</Button>} />
              <Button type="submit" form="vendor-form" disabled={pending}>
                {pending ? "Guardando…" : "Guardar"}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </div>
      <div className="divide-y rounded-lg border">
        {vendors.length === 0 && (
          <p className="text-muted-foreground p-6 text-sm">Aún no hay proveedores.</p>
        )}
        {vendors.map((vendor) => (
          <div key={vendor.id} className="p-4 font-medium">
            {vendor.name}
          </div>
        ))}
      </div>
    </div>
  );
}
