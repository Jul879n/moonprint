"use client";

import type { SpoolmanVendor } from "@app3d/spoolman";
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
import { PencilIcon, PlusIcon, Trash2Icon } from "lucide-react";
import { useActionState, useEffect, useRef, useState, useTransition } from "react";
import { toast } from "sonner";
import { createVendor, deleteVendor, updateVendor } from "./actions";

export function VendorSection({ vendors }: { vendors: SpoolmanVendor[] }) {
  return (
    <div className="flex flex-col gap-4 pt-4">
      <div className="flex justify-end">
        <VendorDialog
          mode="create"
          trigger={
            <Button size="sm">
              <PlusIcon /> Nuevo proveedor
            </Button>
          }
        />
      </div>
      <div className="divide-y rounded-lg border">
        {vendors.length === 0 && (
          <p className="text-muted-foreground p-6 text-sm">Aún no hay proveedores.</p>
        )}
        {vendors.map((vendor) => (
          <div key={vendor.id} className="flex items-center justify-between gap-4 p-4">
            <p className="font-medium">{vendor.name}</p>
            <div className="flex shrink-0 gap-1">
              <VendorDialog
                mode="edit"
                vendor={vendor}
                trigger={
                  <Button variant="ghost" size="icon" aria-label={`Editar ${vendor.name}`}>
                    <PencilIcon />
                  </Button>
                }
              />
              <DeleteVendorButton vendor={vendor} />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function VendorDialog({
  mode,
  vendor,
  trigger,
}: {
  mode: "create" | "edit";
  vendor?: SpoolmanVendor;
  trigger: React.ReactElement;
}) {
  const action = mode === "create" ? createVendor : updateVendor;
  const [state, formAction, pending] = useActionState(action, { ok: true });
  const [open, setOpen] = useState(false);
  const wasPending = useRef(false);
  const formId = `vendor-form-${mode}-${vendor?.id ?? "new"}`;

  useEffect(() => {
    if (wasPending.current && !pending && state.ok) setOpen(false);
    wasPending.current = pending;
  }, [pending, state]);

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={trigger} />
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{mode === "create" ? "Nuevo proveedor" : "Editar proveedor"}</DialogTitle>
        </DialogHeader>
        <form id={formId} action={formAction} className="flex flex-col gap-4">
          {mode === "edit" && vendor && <input type="hidden" name="id" value={vendor.id} />}
          <div className="flex flex-col gap-1.5">
            <Label htmlFor={`${formId}-name`}>Nombre</Label>
            <Input id={`${formId}-name`} name="name" defaultValue={vendor?.name} required />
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

function DeleteVendorButton({ vendor }: { vendor: SpoolmanVendor }) {
  const [pending, startTransition] = useTransition();
  const [confirmOpen, setConfirmOpen] = useState(false);

  return (
    <AlertDialog open={confirmOpen} onOpenChange={setConfirmOpen}>
      <AlertDialogTrigger
        render={
          <Button variant="ghost" size="icon" aria-label={`Eliminar ${vendor.name}`}>
            <Trash2Icon />
          </Button>
        }
      />
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>¿Eliminar {vendor.name}?</AlertDialogTitle>
          <AlertDialogDescription>
            Esta acción no se puede deshacer. Falla si el proveedor tiene filamentos asociados.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Cancelar</AlertDialogCancel>
          <AlertDialogAction
            disabled={pending}
            onClick={(e) => {
              e.preventDefault();
              startTransition(async () => {
                const result = await deleteVendor(vendor.id);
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
