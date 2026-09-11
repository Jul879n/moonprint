"use client";

import { computeCost, type CostBreakdown } from "@app3d/costing";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useActionState, useMemo, useState } from "react";
import { updateCostingProfile, type ProfileFormState } from "./actions";

export interface ProfileFormValues {
  id: string;
  electricityCLPkWh: number;
  machineCostCLP: number;
  machineLifetimeHours: number;
  maintenanceCLPYear: number;
  annualUseHours: number;
  failureRatePct: number;
  laborCLPHour: number;
  setupMinutes: number;
  consumablesCLPJob: number;
  overheadPct: number;
  marginPct: number;
  vatPct: number;
}

const clpFormatter = new Intl.NumberFormat("es-CL", {
  style: "currency",
  currency: "CLP",
  maximumFractionDigits: 0,
});
function formatCLP(value: number): string {
  return clpFormatter.format(value);
}

const BREAKDOWN_ROWS: Array<{ key: keyof CostBreakdown; label: string }> = [
  { key: "filamentCLP", label: "Filamento" },
  { key: "energyCLP", label: "Energía" },
  { key: "machineCLP", label: "Amortización de máquina" },
  { key: "laborSetupCLP", label: "Mano de obra (preparación)" },
  { key: "laborPostCLP", label: "Mano de obra (post-proceso)" },
  { key: "consumablesCLP", label: "Consumibles" },
  { key: "riskCLP", label: "Riesgo de fallo" },
  { key: "overheadCLP", label: "Gastos generales" },
];

const initialActionState: ProfileFormState = { ok: true };

export function CostingForm({ profile }: { profile: ProfileFormValues }) {
  const [state, formAction, pending] = useActionState(updateCostingProfile, initialActionState);

  // Calculadora: independiente del guardado del perfil, recalcula en vivo.
  const [grams, setGrams] = useState(20);
  const [hours, setHours] = useState(2);
  const [costPerGramCLP, setCostPerGramCLP] = useState(100);
  const [postProcessMinutes, setPostProcessMinutes] = useState(0);

  const breakdown = useMemo(() => {
    try {
      return computeCost(
        {
          seconds: Math.max(0, hours) * 3600,
          powerPrintingW: 120,
          filaments: [{ grams: Math.max(0, grams), costPerGramCLP: Math.max(0, costPerGramCLP) }],
          postProcessMinutes: Math.max(0, postProcessMinutes),
        },
        profile,
      );
    } catch {
      return null;
    }
  }, [grams, hours, costPerGramCLP, postProcessMinutes, profile]);

  return (
    <div className="grid gap-6 md:grid-cols-2">
      <Card>
        <CardHeader>
          <CardTitle>Calculadora</CardTitle>
          <CardDescription>Precio sugerido sin necesidad de un pedido ni una impresora.</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <div className="grid grid-cols-2 gap-3">
            <Field label="Gramos" id="calc-grams" value={grams} onChange={setGrams} />
            <Field label="Horas" id="calc-hours" value={hours} onChange={setHours} step={0.1} />
            <Field
              label="Costo por gramo (CLP)"
              id="calc-cost-gram"
              value={costPerGramCLP}
              onChange={setCostPerGramCLP}
            />
            <Field
              label="Post-proceso (min)"
              id="calc-postprocess"
              value={postProcessMinutes}
              onChange={setPostProcessMinutes}
            />
          </div>

          {breakdown ? (
            <div className="flex flex-col gap-1 text-sm">
              {BREAKDOWN_ROWS.map((row) => (
                <div key={row.key} className="flex justify-between">
                  <span className="text-muted-foreground">{row.label}</span>
                  <span>{formatCLP(breakdown[row.key])}</span>
                </div>
              ))}
              <div className="mt-2 flex justify-between border-t pt-2 font-medium">
                <span>Costo total</span>
                <span>{formatCLP(breakdown.costTotalCLP)}</span>
              </div>
              <div className="flex justify-between text-lg font-semibold">
                <span>Precio sugerido (neto)</span>
                <span>{formatCLP(breakdown.priceNetCLP)}</span>
              </div>
              <div className="flex justify-between text-muted-foreground">
                <span>Precio con IVA</span>
                <span>{formatCLP(breakdown.priceGrossCLP)}</span>
              </div>
            </div>
          ) : (
            <p role="alert" className="text-destructive text-sm">
              Parámetros del perfil inválidos (revisa la tasa de fallo).
            </p>
          )}
        </CardContent>
      </Card>

      <Card>
        <form action={formAction}>
          <CardHeader>
            <CardTitle>Perfil de costeo</CardTitle>
            <CardDescription>Estos valores se congelan en cada cotización emitida.</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
            <input type="hidden" name="id" value={profile.id} />
            <div className="grid grid-cols-2 gap-3">
              <NamedField label="Electricidad (CLP/kWh)" name="electricityCLPkWh" defaultValue={profile.electricityCLPkWh} />
              <NamedField label="Costo máquina (CLP)" name="machineCostCLP" defaultValue={profile.machineCostCLP} />
              <NamedField label="Vida útil (horas)" name="machineLifetimeHours" defaultValue={profile.machineLifetimeHours} />
              <NamedField label="Mantención anual (CLP)" name="maintenanceCLPYear" defaultValue={profile.maintenanceCLPYear} />
              <NamedField label="Uso anual (horas)" name="annualUseHours" defaultValue={profile.annualUseHours} />
              <NamedField
                label="Tasa de fallo (0–0.89)"
                name="failureRatePct"
                defaultValue={profile.failureRatePct}
                step={0.01}
              />
              <NamedField label="Mano de obra (CLP/hora)" name="laborCLPHour" defaultValue={profile.laborCLPHour} />
              <NamedField label="Preparación (min)" name="setupMinutes" defaultValue={profile.setupMinutes} />
              <NamedField label="Consumibles por trabajo (CLP)" name="consumablesCLPJob" defaultValue={profile.consumablesCLPJob} />
              <NamedField label="Gastos generales (%)" name="overheadPct" defaultValue={profile.overheadPct} step={0.01} />
              <NamedField label="Margen (%)" name="marginPct" defaultValue={profile.marginPct} step={0.01} />
              <NamedField label="IVA (%)" name="vatPct" defaultValue={profile.vatPct} step={0.01} />
            </div>
            {!state.ok && (
              <p role="alert" className="text-destructive text-sm">
                {state.error}
              </p>
            )}
          </CardContent>
          <div className="flex justify-end gap-2 px-6 pb-6">
            <Button type="submit" disabled={pending}>
              {pending ? "Guardando…" : "Guardar perfil"}
            </Button>
          </div>
        </form>
      </Card>
    </div>
  );
}

function Field({
  label,
  id,
  value,
  onChange,
  step,
}: {
  label: string;
  id: string;
  value: number;
  onChange: (v: number) => void;
  step?: number;
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <Label htmlFor={id}>{label}</Label>
      <Input
        id={id}
        type="number"
        step={step ?? 1}
        value={value}
        onChange={(e) => onChange(e.target.valueAsNumber || 0)}
      />
    </div>
  );
}

function NamedField({
  label,
  name,
  defaultValue,
  step,
}: {
  label: string;
  name: string;
  defaultValue: number;
  step?: number;
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <Label htmlFor={name}>{label}</Label>
      <Input id={name} name={name} type="number" step={step ?? 1} defaultValue={defaultValue} />
    </div>
  );
}
