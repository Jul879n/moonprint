"use client";

import type { SpoolmanSpool } from "@app3d/spoolman";
import type { UploadedGcodeFile } from "@/app/api/gcode/route";
import { ComboboxField } from "@/components/combobox-field";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import Image from "next/image";
import { useActionState, useState, type ChangeEvent } from "react";
import { addGcodeLine } from "../actions";

export function GcodeUploadForm({
  orderId,
  spools,
}: {
  orderId: string;
  spools: SpoolmanSpool[];
}) {
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [uploaded, setUploaded] = useState<UploadedGcodeFile | null>(null);
  const [state, formAction, pending] = useActionState(addGcodeLine, { ok: true });

  async function handleFileChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;
    setUploading(true);
    setUploadError(null);
    setUploaded(null);
    try {
      const res = await fetch("/api/gcode", {
        method: "POST",
        headers: { "x-filename": file.name },
        body: file,
      });
      const body = (await res.json()) as { gcodeFile?: UploadedGcodeFile; error?: string };
      if (!res.ok || !body.gcodeFile) {
        throw new Error(body.error ?? `Error ${res.status} al subir el archivo`);
      }
      setUploaded(body.gcodeFile);
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : "Error al subir el archivo");
    } finally {
      setUploading(false);
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Subir G-code</CardTitle>
        <CardDescription>Se cotiza solo con la bobina que elijas.</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="gcode-file">Archivo .gcode</Label>
          <Input id="gcode-file" type="file" accept=".gcode" onChange={handleFileChange} disabled={uploading} />
        </div>

        {uploading && <p className="text-muted-foreground text-sm">Subiendo y analizando…</p>}
        {uploadError && (
          <p role="alert" className="text-destructive text-sm">
            {uploadError}
          </p>
        )}

        {uploaded && (
          <div className="flex flex-col gap-4">
            <div className="flex items-center gap-3">
              {uploaded.thumbnailKey && (
                <Image
                  src={`/api/gcode/thumbnail/${uploaded.sha256}`}
                  alt={`Miniatura de ${uploaded.originalName}`}
                  width={64}
                  height={64}
                  unoptimized
                  className="rounded border"
                />
              )}
              <div className="min-w-0 text-sm">
                <p className="truncate font-medium">{uploaded.originalName}</p>
                <p className="text-muted-foreground">
                  {uploaded.slicer ?? "slicer desconocido"} ·{" "}
                  {uploaded.estimatedSeconds ? `${Math.round(uploaded.estimatedSeconds / 60)} min` : "sin tiempo"}
                </p>
              </div>
            </div>
            {uploaded.parseWarnings.length > 0 && (
              <ul className="text-muted-foreground list-inside list-disc text-xs">
                {uploaded.parseWarnings.map((w) => (
                  <li key={w}>{w}</li>
                ))}
              </ul>
            )}

            <form action={formAction} className="flex flex-col gap-4">
              <input type="hidden" name="orderId" value={orderId} />
              <input type="hidden" name="gcodeFileId" value={uploaded.id} />
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="spoolId">Bobina</Label>
                <ComboboxField
                  id="spoolId"
                  name="spoolId"
                  placeholder={spools.length === 0 ? "No hay bobinas activas" : "Elige una bobina"}
                  items={spools.map((s) => ({
                    value: String(s.id),
                    label: `${s.filament.name ?? "Filamento"} #${s.id} (${Math.round(s.remaining_weight ?? 0)} g)`,
                  }))}
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="flex flex-col gap-1.5">
                  <Label htmlFor="quantity-gcode">Cantidad</Label>
                  <Input id="quantity-gcode" name="quantity" type="number" min={1} defaultValue={1} required />
                </div>
                <div className="flex flex-col gap-1.5">
                  <Label htmlFor="postProcessMinutes">Post-proceso (min)</Label>
                  <Input
                    id="postProcessMinutes"
                    name="postProcessMinutes"
                    type="number"
                    min={0}
                    defaultValue={0}
                  />
                </div>
              </div>
              {!state.ok && (
                <p role="alert" className="text-destructive text-sm">
                  {state.error}
                </p>
              )}
              <Button type="submit" disabled={pending || spools.length === 0}>
                {pending ? "Cotizando…" : "Cotizar y agregar"}
              </Button>
            </form>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
