"use client";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useActionState, useEffect, useRef } from "react";
import { addManualLine } from "../actions";

export function ManualLineForm({ orderId }: { orderId: string }) {
  const [state, formAction, pending] = useActionState(addManualLine, { ok: true });
  const formRef = useRef<HTMLFormElement>(null);
  const wasPending = useRef(false);

  useEffect(() => {
    if (wasPending.current && !pending && state.ok) formRef.current?.reset();
    wasPending.current = pending;
  }, [pending, state]);

  return (
    <Card>
      <CardHeader>
        <CardTitle>Línea manual</CardTitle>
        <CardDescription>Sin G-code: precio fijado a mano.</CardDescription>
      </CardHeader>
      <CardContent>
        <form ref={formRef} action={formAction} className="flex flex-col gap-4">
          <input type="hidden" name="orderId" value={orderId} />
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="description">Descripción</Label>
            <Input id="description" name="description" required />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="quantity">Cantidad</Label>
              <Input id="quantity" name="quantity" type="number" min={1} defaultValue={1} required />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="unitPriceCLP">Precio unitario (CLP)</Label>
              <Input id="unitPriceCLP" name="unitPriceCLP" type="number" min={0} required />
            </div>
          </div>
          {!state.ok && (
            <p role="alert" className="text-destructive text-sm">
              {state.error}
            </p>
          )}
          <Button type="submit" disabled={pending}>
            {pending ? "Agregando…" : "Agregar línea"}
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}
