"use client";

import type { SpoolmanFilament, SpoolmanVendor } from "@app3d/spoolman";
import { Badge } from "@/components/ui/badge";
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
import { ComboboxField } from "@/components/combobox-field";
import { PlusIcon } from "lucide-react";
import { useActionState, useEffect, useRef, useState } from "react";
import { createFilament } from "./actions";

const clpFormatter = new Intl.NumberFormat("es-CL", {
  style: "currency",
  currency: "CLP",
  maximumFractionDigits: 0,
});

export function FilamentSection({
  filaments,
  vendors,
}: {
  filaments: SpoolmanFilament[];
  vendors: SpoolmanVendor[];
}) {
  const [state, formAction, pending] = useActionState(createFilament, { ok: true });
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
              <Button size="sm" disabled={vendors.length === 0}>
                <PlusIcon /> Nuevo filamento
              </Button>
            }
          />
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Nuevo filamento</DialogTitle>
            </DialogHeader>
            <form id="filament-form" action={formAction} className="flex flex-col gap-4">
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="filament-name">Nombre</Label>
                <Input id="filament-name" name="name" placeholder="PLA Negro" required />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="flex flex-col gap-1.5">
                  <Label htmlFor="vendor_id">Proveedor</Label>
                  <ComboboxField
                    id="vendor_id"
                    name="vendor_id"
                    placeholder="Elige un proveedor"
                    items={vendors.map((v) => ({ value: String(v.id), label: v.name }))}
                    defaultValue={vendors[0] ? String(vendors[0].id) : undefined}
                  />
                </div>
                <div className="flex flex-col gap-1.5">
                  <Label htmlFor="material">Material</Label>
                  <Input id="material" name="material" placeholder="PLA" required />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="flex flex-col gap-1.5">
                  <Label htmlFor="price">Precio del rollo (CLP)</Label>
                  <Input id="price" name="price" type="number" min={1} required />
                </div>
                <div className="flex flex-col gap-1.5">
                  <Label htmlFor="weight">Peso del rollo (g)</Label>
                  <Input id="weight" name="weight" type="number" min={1} defaultValue={1000} required />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="flex flex-col gap-1.5">
                  <Label htmlFor="density">Densidad (g/cm³)</Label>
                  <Input id="density" name="density" type="number" step={0.01} defaultValue={1.24} />
                </div>
                <div className="flex flex-col gap-1.5">
                  <Label htmlFor="diameter">Diámetro (mm)</Label>
                  <Input id="diameter" name="diameter" type="number" step={0.01} defaultValue={1.75} />
                </div>
              </div>
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="color_hex">Color (hex, opcional)</Label>
                <Input id="color_hex" name="color_hex" placeholder="000000" />
              </div>
              {!state.ok && (
                <p role="alert" className="text-destructive text-sm">
                  {state.error}
                </p>
              )}
            </form>
            <DialogFooter>
              <DialogClose render={<Button variant="outline">Cancelar</Button>} />
              <Button type="submit" form="filament-form" disabled={pending}>
                {pending ? "Guardando…" : "Guardar"}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </div>
      {vendors.length === 0 && (
        <p className="text-muted-foreground text-sm">Crea un proveedor primero.</p>
      )}
      <div className="divide-y rounded-lg border">
        {filaments.length === 0 && (
          <p className="text-muted-foreground p-6 text-sm">Aún no hay filamentos.</p>
        )}
        {filaments.map((f) => (
          <div key={f.id} className="flex items-center justify-between p-4">
            <div>
              <div className="flex items-center gap-2 font-medium">
                {f.color_hex && (
                  <span
                    aria-hidden="true"
                    className="inline-block size-3 rounded-full border"
                    style={{ backgroundColor: `#${f.color_hex}` }}
                  />
                )}
                {f.name}
                <Badge variant="secondary">{f.material}</Badge>
              </div>
              <p className="text-muted-foreground text-sm">
                {f.vendor?.name} · {f.weight} g · {clpFormatter.format(f.price ?? 0)} ·{" "}
                {clpFormatter.format((f.price ?? 0) / f.weight)}/g
              </p>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
