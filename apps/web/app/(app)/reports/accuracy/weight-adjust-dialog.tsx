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
import { ScaleIcon } from "lucide-react";
import { useActionState, useEffect, useRef, useState } from "react";
import { adjustJobWeight } from "./actions";

export function WeightAdjustDialog({
  printJobId,
  filename,
  currentGrams,
}: {
  printJobId: string;
  filename: string;
  currentGrams: number;
}) {
  const [state, formAction, pending] = useActionState(adjustJobWeight, { ok: true } as const);
  const [open, setOpen] = useState(false);
  const wasPending = useRef(false);
  const formId = `weight-${printJobId}`;

  useEffect(() => {
    if (wasPending.current && !pending && state.ok) setOpen(false);
    wasPending.current = pending;
  }, [pending, state]);

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger
        render={
          <Button variant="outline" size="sm">
            <ScaleIcon /> Corregir por pesaje
          </Button>
        }
      />
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Corregir por pesaje</DialogTitle>
          <DialogDescription>
            {filename} · registrado: {currentGrams} g
          </DialogDescription>
        </DialogHeader>
        <form id={formId} action={formAction} className="flex flex-col gap-4">
          <input type="hidden" name="printJobId" value={printJobId} />
          <div className="flex flex-col gap-1.5">
            <Label htmlFor={`grams-${printJobId}`}>Gramos pesados</Label>
            <Input
              // Tras guardar, el server component vuelve con otro peso: la
              // key remonta el input para que el nuevo `defaultValue` mande.
              key={currentGrams}
              id={`grams-${printJobId}`}
              name="weighedGrams"
              type="number"
              min={0}
              step="0.001"
              defaultValue={currentGrams}
              required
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
