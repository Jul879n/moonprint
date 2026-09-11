"use client";

import type { SpoolmanFilament, SpoolmanSpool } from "@app3d/spoolman";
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
import { ArchiveIcon, PlusIcon } from "lucide-react";
import { useActionState, useEffect, useRef, useState, useTransition } from "react";
import { toast } from "sonner";
import { archiveSpool, createSpool } from "./actions";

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
  const [archiving, startArchive] = useTransition();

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
          const low = remaining < 150;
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
                <p className="text-muted-foreground mt-1 text-sm">
                  {Math.round(remaining)} g restantes de {total} g{low ? " · stock bajo" : ""}
                </p>
              </div>
              <Button
                variant="ghost"
                size="icon"
                aria-label={`Archivar bobina ${spool.id}`}
                disabled={archiving}
                onClick={() =>
                  startArchive(async () => {
                    const result = await archiveSpool(spool.id);
                    if (!result.ok) toast.error(result.error);
                  })
                }
              >
                <ArchiveIcon />
              </Button>
            </div>
          );
        })}
      </div>
    </div>
  );
}
