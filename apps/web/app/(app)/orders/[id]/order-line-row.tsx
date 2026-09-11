"use client";

import type { SpoolmanSpool } from "@app3d/spoolman";
import { ComboboxField } from "@/components/combobox-field";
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
import { ListPlusIcon, Trash2Icon } from "lucide-react";
import { useActionState, useEffect, useRef, useState, useTransition } from "react";
import { toast } from "sonner";
import { deleteLine } from "../actions";
import { enqueueOrderLine } from "../../queue/actions";

const clpFormatter = new Intl.NumberFormat("es-CL", {
  style: "currency",
  currency: "CLP",
  maximumFractionDigits: 0,
});

export interface OrderLineValues {
  id: string;
  description: string;
  quantity: number;
  unitPriceCLP: number;
  gcodeFileId: string | null;
  queued: boolean;
  quote: { seconds: number; grams: number } | null;
}

export function OrderLineRow({
  line,
  orderId,
  spools,
}: {
  line: OrderLineValues;
  orderId: string;
  spools: SpoolmanSpool[];
}) {
  const [pending, startTransition] = useTransition();

  return (
    <div className="flex items-center justify-between gap-4 p-4">
      <div className="min-w-0">
        <div className="flex items-center gap-2">
          <p className="truncate font-medium">{line.description}</p>
          {line.queued && <Badge variant="secondary">En cola</Badge>}
        </div>
        <p className="text-muted-foreground text-sm">
          {line.quantity} × {clpFormatter.format(line.unitPriceCLP)}
          {line.quote && (
            <>
              {" "}
              · cotizado: {Math.round(line.quote.seconds / 60)} min · {line.quote.grams} g
            </>
          )}
        </p>
      </div>
      <div className="flex shrink-0 items-center gap-1">
        <p className="mr-2 font-medium">{clpFormatter.format(line.unitPriceCLP * line.quantity)}</p>
        {line.gcodeFileId && !line.queued && (
          <EnqueueDialog orderLineId={line.id} gcodeFileId={line.gcodeFileId} spools={spools} />
        )}
        <Button
          variant="ghost"
          size="icon"
          aria-label={`Eliminar línea ${line.description}`}
          disabled={pending}
          onClick={() =>
            startTransition(async () => {
              const result = await deleteLine(line.id, orderId);
              if (!result.ok) toast.error(result.error);
            })
          }
        >
          <Trash2Icon />
        </Button>
      </div>
    </div>
  );
}

function EnqueueDialog({
  orderLineId,
  gcodeFileId,
  spools,
}: {
  orderLineId: string;
  gcodeFileId: string;
  spools: SpoolmanSpool[];
}) {
  const [state, formAction, pending] = useActionState(enqueueOrderLine, { ok: true });
  const [open, setOpen] = useState(false);
  const wasPending = useRef(false);

  useEffect(() => {
    if (wasPending.current && !pending && state.ok) setOpen(false);
    wasPending.current = pending;
  }, [pending, state]);

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger
        render={
          <Button variant="ghost" size="icon" aria-label="Encolar para imprimir" disabled={spools.length === 0}>
            <ListPlusIcon />
          </Button>
        }
      />
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Encolar para imprimir</DialogTitle>
        </DialogHeader>
        <form id={`enqueue-${orderLineId}`} action={formAction} className="flex flex-col gap-4">
          <input type="hidden" name="orderLineId" value={orderLineId} />
          <input type="hidden" name="gcodeFileId" value={gcodeFileId} />
          <div className="flex flex-col gap-1.5">
            <Label htmlFor={`spool-${orderLineId}`}>Bobina</Label>
            <ComboboxField
              id={`spool-${orderLineId}`}
              name="spoolId"
              placeholder="Elige una bobina"
              items={spools.map((s) => ({
                value: String(s.id),
                label: `${s.filament.name ?? "Filamento"} #${s.id} (${Math.round(s.remaining_weight ?? 0)} g)`,
              }))}
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor={`priority-${orderLineId}`}>Prioridad</Label>
            <Input id={`priority-${orderLineId}`} name="priority" type="number" defaultValue={0} />
          </div>
          {!state.ok && (
            <p role="alert" className="text-destructive text-sm">
              {state.error}
            </p>
          )}
        </form>
        <DialogFooter>
          <DialogClose render={<Button variant="outline">Cancelar</Button>} />
          <Button type="submit" form={`enqueue-${orderLineId}`} disabled={pending}>
            {pending ? "Encolando…" : "Encolar"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
