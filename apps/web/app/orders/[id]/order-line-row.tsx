"use client";

import { Button } from "@/components/ui/button";
import { Trash2Icon } from "lucide-react";
import { useTransition } from "react";
import { toast } from "sonner";
import { deleteLine } from "../actions";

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
  quote: { seconds: number; grams: number } | null;
}

export function OrderLineRow({ line, orderId }: { line: OrderLineValues; orderId: string }) {
  const [pending, startTransition] = useTransition();

  return (
    <div className="flex items-center justify-between gap-4 p-4">
      <div className="min-w-0">
        <p className="truncate font-medium">{line.description}</p>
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
      <div className="flex shrink-0 items-center gap-3">
        <p className="font-medium">{clpFormatter.format(line.unitPriceCLP * line.quantity)}</p>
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
