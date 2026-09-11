"use client";

import type { SpoolmanFilament, SpoolmanSpool } from "@app3d/spoolman";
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
import { Label } from "@/components/ui/label";
import { ComboboxField } from "@/components/combobox-field";
import { Input } from "@/components/ui/input";
import { spoolStockTone, type StatusTone } from "@/lib/status-tone";
import { ArchiveIcon, PlusIcon, SpoolIcon } from "lucide-react";
import { useActionState, useEffect, useRef, useState, useTransition } from "react";
import { toast } from "sonner";
import { archiveSpool, createSpool } from "./actions";

const STOCK_TONE_ICON_CLASS: Record<StatusTone, string> = {
  success: "text-green-600 dark:text-green-500",
  warning: "text-amber-600 dark:text-amber-500",
  danger: "text-red-600 dark:text-red-500",
  neutral: "text-muted-foreground",
};

const STOCK_TONE_LABEL: Record<StatusTone, string> = {
  success: "Stock ok",
  warning: "Stock bajo",
  danger: "Stock crítico",
  neutral: "Sin datos de stock",
};

export function SpoolSection({
  spools,
  filaments,
}: {
  spools: SpoolmanSpool[];
  filaments: SpoolmanFilament[];
}) {
  const [state, formAction, pending] = useActionState(createSpool, { ok: true });
  const [open, setOpen] = useState(false);
  const wasPending = useRef(false);

  useEffect(() => {
    if (wasPending.current && !pending && state.ok) setOpen(false);
    wasPending.current = pending;
  }, [pending, state]);

  const active = spools.filter((s) => !s.archived);

  return (
    <div className="flex flex-col gap-4 pt-4">
      <div className="flex justify-end">
        <Dialog open={open} onOpenChange={setOpen}>
          <DialogTrigger
            render={
              <Button size="sm" disabled={filaments.length === 0}>
                <PlusIcon /> Nueva bobina
              </Button>
            }
          />
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Nueva bobina</DialogTitle>
            </DialogHeader>
            <form id="spool-form" action={formAction} className="flex flex-col gap-4">
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="filament_id">Filamento</Label>
                <ComboboxField
                  id="filament_id"
                  name="filament_id"
                  placeholder="Elige un filamento"
                  items={filaments.map((f) => ({
                    value: String(f.id),
                    label: `${f.name} (${f.vendor?.name ?? "sin proveedor"})`,
                  }))}
                  defaultValue={filaments[0] ? String(filaments[0].id) : undefined}
                />
              </div>
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="initial_weight">Peso inicial (g)</Label>
                <Input id="initial_weight" name="initial_weight" type="number" min={1} defaultValue={1000} required />
              </div>
              {!state.ok && (
                <p role="alert" className="text-destructive text-sm">
                  {state.error}
                </p>
              )}
            </form>
            <DialogFooter>
              <DialogClose render={<Button variant="outline">Cancelar</Button>} />
              <Button type="submit" form="spool-form" disabled={pending}>
                {pending ? "Guardando…" : "Guardar"}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </div>
      {filaments.length === 0 && (
        <p className="text-muted-foreground text-sm">Crea un filamento primero.</p>
      )}
      <div className="divide-y rounded-lg border">
        {active.length === 0 && (
          <p className="text-muted-foreground p-6 text-sm">Aún no hay bobinas activas.</p>
        )}
        {active.map((spool) => {
          const remaining = spool.remaining_weight ?? 0;
          const total = spool.filament.weight;
          const pct = total > 0 ? Math.max(0, Math.min(100, (remaining / total) * 100)) : 0;
          const tone = spoolStockTone(remaining, total);
          const low = tone !== "success";
          return (
            <div key={spool.id} className="flex items-center justify-between gap-4 p-4">
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  {spool.filament.color_hex && (
                    <span
                      aria-hidden="true"
                      className="inline-block size-3 shrink-0 rounded-full border"
                      style={{ backgroundColor: `#${spool.filament.color_hex}` }}
                    />
                  )}
                  <p className="truncate font-medium">
                    {spool.filament.name} <span className="text-muted-foreground">#{spool.id}</span>
                  </p>
                </div>
                <div className="bg-muted mt-2 h-2 w-full max-w-xs overflow-hidden rounded-full">
                  <div
                    role="progressbar"
                    aria-valuenow={Math.round(pct)}
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-label={`${Math.round(remaining)} gramos restantes de ${total}`}
                    className={low ? "bg-destructive h-full" : "bg-primary h-full"}
                    style={{ width: `${pct}%` }}
                  />
                </div>
                <p className="text-muted-foreground mt-1 flex items-center gap-1.5 text-sm">
                  <SpoolIcon aria-hidden="true" className={`size-4 shrink-0 ${STOCK_TONE_ICON_CLASS[tone]}`} />
                  {Math.round(remaining)} g restantes de {total} g · {STOCK_TONE_LABEL[tone]}
                </p>
              </div>
              <ArchiveSpoolButton spoolId={spool.id} />
            </div>
          );
        })}
      </div>
    </div>
  );
}

function ArchiveSpoolButton({ spoolId }: { spoolId: number }) {
  const [archiving, startArchive] = useTransition();
  const [confirmOpen, setConfirmOpen] = useState(false);

  return (
    <AlertDialog open={confirmOpen} onOpenChange={setConfirmOpen}>
      <AlertDialogTrigger
        render={
          <Button variant="ghost" size="icon" aria-label={`Archivar bobina ${spoolId}`}>
            <ArchiveIcon />
          </Button>
        }
      />
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>¿Archivar la bobina {spoolId}?</AlertDialogTitle>
          <AlertDialogDescription>
            Dejará de estar disponible para nuevos pedidos y etiquetas.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Cancelar</AlertDialogCancel>
          <AlertDialogAction
            disabled={archiving}
            onClick={(e) => {
              e.preventDefault();
              startArchive(async () => {
                const result = await archiveSpool(spoolId);
                if (!result.ok) {
                  toast.error(result.error);
                } else {
                  setConfirmOpen(false);
                }
              });
            }}
          >
            {archiving ? "Archivando…" : "Archivar"}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
