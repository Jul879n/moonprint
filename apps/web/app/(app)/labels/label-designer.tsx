"use client";

import type { SpoolmanSpool } from "@app3d/spoolman";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { ComboboxField } from "@/components/combobox-field";
import { PrinterIcon } from "lucide-react";
import { useEffect, useState } from "react";
import QRCode from "qrcode";

const STORAGE_KEY = "etiquetas:tamano";

const SIZES = [
  { id: "40x25", label: "40 × 25 mm", w: 40, h: 25 },
  { id: "50x25", label: "50 × 25 mm", w: 50, h: 25 },
  { id: "brother62", label: "Brother 62 × 29 mm", w: 62, h: 29 },
  { id: "dymo57", label: "Dymo 57 × 32 mm", w: 57, h: 32 },
] as const;

type SizeId = (typeof SIZES)[number]["id"];

function isSizeId(value: string): value is SizeId {
  return SIZES.some((s) => s.id === value);
}

function readStoredSizeId(): SizeId {
  if (typeof window === "undefined") return "50x25";
  const stored = localStorage.getItem(STORAGE_KEY);
  return stored && isSizeId(stored) ? stored : "50x25";
}

export function LabelDesigner({ spools }: { spools: SpoolmanSpool[] }) {
  const [spoolId, setSpoolId] = useState<string | undefined>(
    spools[0] ? String(spools[0].id) : undefined,
  );
  // Arranca con el tamaño por defecto (igual en servidor y cliente) para evitar
  // un mismatch de hidratación; el valor guardado en localStorage (solo existe
  // en el navegador) se aplica después del montaje.
  const [initialSizeId, setInitialSizeId] = useState<SizeId>("50x25");
  const [sizeId, setSizeId] = useState<SizeId>("50x25");
  const [qrDataUrl, setQrDataUrl] = useState<string>("");

  useEffect(() => {
    const stored = readStoredSizeId();
    if (stored !== "50x25") {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setInitialSizeId(stored);
      setSizeId(stored);
    }
  }, []);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEY, sizeId);
  }, [sizeId]);

  const spool = spools.find((s) => String(s.id) === spoolId);
  const size = SIZES.find((s) => s.id === sizeId) ?? SIZES[0];

  useEffect(() => {
    if (!spool) return;
    let cancelled = false;
    QRCode.toDataURL(`spool:${spool.id}`, { margin: 0 }).then((url) => {
      if (!cancelled) setQrDataUrl(url);
    });
    return () => {
      cancelled = true;
    };
  }, [spool]);

  return (
    <>
      <style>{`@media print { @page { size: ${size.w}mm ${size.h}mm; margin: 0; } }`}</style>

      <div className="flex flex-col gap-4 print:hidden">
        <div className="grid grid-cols-2 gap-3">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="etiqueta-bobina">Bobina</Label>
            <ComboboxField
              id="etiqueta-bobina"
              name="spool_id"
              placeholder="Elige una bobina"
              items={spools.map((s) => ({
                value: String(s.id),
                label: `${s.filament.name ?? "Sin nombre"} #${s.id}`,
              }))}
              defaultValue={spoolId}
              onValueChange={setSpoolId}
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="etiqueta-tamano">Tamaño</Label>
            <ComboboxField
              key={initialSizeId}
              id="etiqueta-tamano"
              name="size_id"
              items={SIZES.map((s) => ({ value: s.id, label: s.label }))}
              defaultValue={initialSizeId}
              onValueChange={(v) => v && isSizeId(v) && setSizeId(v)}
            />
          </div>
        </div>

        {spools.length === 0 && (
          <p className="text-muted-foreground text-sm">No hay bobinas activas para etiquetar.</p>
        )}

        <div>
          <Button onClick={() => window.print()} disabled={!spool}>
            <PrinterIcon /> Imprimir
          </Button>
        </div>
      </div>

      {spool && (
        <Card
          className="flex flex-row items-center gap-3 overflow-hidden p-3 print:m-0 print:rounded-none print:p-0 print:shadow-none print:ring-0"
          style={{ width: `${size.w}mm`, height: `${size.h}mm` }}
        >
          {qrDataUrl && (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={qrDataUrl}
              alt={`Código QR de la bobina ${spool.id}`}
              className="h-full shrink-0"
              style={{ aspectRatio: "1 / 1" }}
            />
          )}
          <div className="flex min-w-0 flex-col justify-center gap-0.5 text-[8px] leading-tight">
            <div className="flex items-center gap-1 truncate font-semibold">
              {spool.filament.color_hex && (
                <span
                  aria-hidden="true"
                  className="inline-block size-2 shrink-0 rounded-full border"
                  style={{ backgroundColor: `#${spool.filament.color_hex}` }}
                />
              )}
              <span className="truncate">{spool.filament.name ?? "Sin nombre"}</span>
            </div>
            <div className="truncate">{spool.filament.material ?? "—"}</div>
            <div className="truncate">Bobina #{spool.id}</div>
          </div>
        </Card>
      )}
    </>
  );
}
