"use client";

import type { SpoolmanFilament, SpoolmanVendor } from "@app3d/spoolman";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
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
import { PencilIcon, PlusIcon, Trash2Icon } from "lucide-react";
import { useActionState, useEffect, useRef, useState, useTransition } from "react";
import { toast } from "sonner";
import { createFilament, deleteFilament, updateFilament } from "./actions";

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
  return (
    <div className="flex flex-col gap-4 pt-4">
      <div className="flex justify-end">
        <FilamentDialog
          mode="create"
          vendors={vendors}
          trigger={
            <Button size="sm" disabled={vendors.length === 0}>
              <PlusIcon /> Nuevo filamento
            </Button>
          }
        />
      </div>
      {vendors.length === 0 && (
        <p className="text-muted-foreground text-sm">Crea un proveedor primero.</p>
      )}
      <div className="divide-y rounded-lg border">
        {filaments.length === 0 && (
          <p className="text-muted-foreground p-6 text-sm">Aún no hay filamentos.</p>
        )}
        {filaments.map((f) => (
          <div key={f.id} className="flex items-center justify-between gap-4 p-4">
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
            <div className="flex shrink-0 gap-1">
              <FilamentDialog
                mode="edit"
                filament={f}
                vendors={vendors}
                trigger={
                  <Button variant="ghost" size="icon" aria-label={`Editar ${f.name}`}>
                    <PencilIcon />
                  </Button>
                }
              />
              <DeleteFilamentButton filament={f} />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function FilamentDialog({
  mode,
  filament,
  vendors,
  trigger,
}: {
  mode: "create" | "edit";
  filament?: SpoolmanFilament;
  vendors: SpoolmanVendor[];
  trigger: React.ReactElement;
}) {
  const action = mode === "create" ? createFilament : updateFilament;
  const [state, formAction, pending] = useActionState(action, { ok: true });
  const [open, setOpen] = useState(false);
  const wasPending = useRef(false);
  const formId = `filament-form-${mode}-${filament?.id ?? "new"}`;

  useEffect(() => {
    if (wasPending.current && !pending && state.ok) setOpen(false);
    wasPending.current = pending;
  }, [pending, state]);

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={trigger} />
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{mode === "create" ? "Nuevo filamento" : "Editar filamento"}</DialogTitle>
        </DialogHeader>
        <form id={formId} action={formAction} className="flex flex-col gap-4">
          {mode === "edit" && filament && <input type="hidden" name="id" value={filament.id} />}
          <div className="flex flex-col gap-1.5">
            <Label htmlFor={`${formId}-name`}>Nombre</Label>
            <Input
              id={`${formId}-name`}
              name="name"
              placeholder="PLA Negro"
              defaultValue={filament?.name ?? undefined}
              required
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor={`${formId}-vendor_id`}>Proveedor</Label>
              <ComboboxField
                id={`${formId}-vendor_id`}
                name="vendor_id"
                placeholder="Elige un proveedor"
                items={vendors.map((v) => ({ value: String(v.id), label: v.name }))}
                defaultValue={
                  filament?.vendor ? String(filament.vendor.id) : vendors[0] ? String(vendors[0].id) : undefined
                }
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor={`${formId}-material`}>Material</Label>
              <Input
                id={`${formId}-material`}
                name="material"
                placeholder="PLA"
                defaultValue={filament?.material ?? undefined}
                required
              />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor={`${formId}-price`}>Precio del rollo (CLP)</Label>
              <Input
                id={`${formId}-price`}
                name="price"
                type="number"
                min={1}
                defaultValue={filament?.price ?? undefined}
                required
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor={`${formId}-weight`}>Peso del rollo (g)</Label>
              <Input
                id={`${formId}-weight`}
                name="weight"
                type="number"
                min={1}
                defaultValue={filament?.weight ?? 1000}
                required
              />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor={`${formId}-density`}>Densidad (g/cm³)</Label>
              <Input
                id={`${formId}-density`}
                name="density"
                type="number"
                step={0.01}
                defaultValue={filament?.density ?? 1.24}
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor={`${formId}-diameter`}>Diámetro (mm)</Label>
              <Input
                id={`${formId}-diameter`}
                name="diameter"
                type="number"
                step={0.01}
                defaultValue={filament?.diameter ?? 1.75}
              />
            </div>
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor={`${formId}-color_hex`}>Color (hex, opcional)</Label>
            <Input
              id={`${formId}-color_hex`}
              name="color_hex"
              placeholder="000000"
              defaultValue={filament?.color_hex ?? undefined}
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
          <Button type="submit" form={formId} disabled={pending}>
            {pending ? "Guardando…" : "Guardar"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function DeleteFilamentButton({ filament }: { filament: SpoolmanFilament }) {
  const [pending, startTransition] = useTransition();
  const [confirmOpen, setConfirmOpen] = useState(false);
  const name = filament.name ?? `#${filament.id}`;

  return (
    <AlertDialog open={confirmOpen} onOpenChange={setConfirmOpen}>
      <AlertDialogTrigger
        render={
          <Button variant="ghost" size="icon" aria-label={`Eliminar ${name}`}>
            <Trash2Icon />
          </Button>
        }
      />
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>¿Eliminar {name}?</AlertDialogTitle>
          <AlertDialogDescription>
            Esta acción no se puede deshacer. Falla si el filamento tiene bobinas asociadas.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Cancelar</AlertDialogCancel>
          <AlertDialogAction
            disabled={pending}
            onClick={(e) => {
              e.preventDefault();
              startTransition(async () => {
                const result = await deleteFilament(filament.id);
                if (!result.ok) toast.error(result.error);
                else setConfirmOpen(false);
              });
            }}
          >
            {pending ? "Eliminando…" : "Eliminar"}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
