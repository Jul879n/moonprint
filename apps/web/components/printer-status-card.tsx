"use client";

import { usePrinterStream } from "@/lib/use-printer-stream";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { StatusDot } from "@/components/ui/status-dot";
import { printerStateTone } from "@/lib/status-tone";
import { CircleAlertIcon, CircleCheckIcon, PauseIcon, PrinterIcon, WifiOffIcon } from "lucide-react";

const STATE_LABEL: Record<string, string> = {
  ready: "Lista",
  printing: "Imprimiendo",
  paused: "Pausada",
  complete: "Completado",
  cancelled: "Cancelado",
  error: "Error",
  offline: "Sin conexión",
};

const STATE_ICON: Record<string, typeof PrinterIcon> = {
  printing: PrinterIcon,
  paused: PauseIcon,
  complete: CircleCheckIcon,
  error: CircleAlertIcon,
  offline: WifiOffIcon,
};

function timeAgo(iso: string | null): string {
  if (!iso) return "sin datos";
  const seconds = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 1000));
  if (seconds < 60) return "hace un instante";
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `hace ${minutes} min`;
  return `hace ${Math.floor(minutes / 60)} h`;
}

export function PrinterStatusCard() {
  const printer = usePrinterStream();
  const Icon = STATE_ICON[printer.state] ?? PrinterIcon;
  const progressPct = printer.progress !== undefined ? Math.round(printer.progress * 100) : null;

  return (
    <Card className="mx-4 lg:mx-6">
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Icon className="size-5" aria-hidden />
          Impresora
        </CardTitle>
        <CardDescription>
          <span role="status" aria-live="polite" className="flex items-center gap-1.5">
            <StatusDot tone={printerStateTone[printer.state] ?? "neutral"} />
            {STATE_LABEL[printer.state] ?? printer.state} · última señal {timeAgo(printer.lastEventAt)}
          </span>
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        {progressPct !== null && (
          <div className="flex flex-col gap-1.5">
            <div
              role="progressbar"
              aria-valuenow={progressPct}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuetext={`${progressPct} por ciento`}
              className="bg-muted h-2 w-full overflow-hidden rounded-full"
            >
              <div className="bg-primary h-full transition-[width]" style={{ width: `${progressPct}%` }} />
            </div>
            <p className="text-muted-foreground text-sm">{progressPct}%</p>
          </div>
        )}
        {printer.temps && (
          <div className="text-muted-foreground grid grid-cols-2 gap-2 text-sm">
            <span>
              Cama: {Math.round(printer.temps.bedActual)}° / {Math.round(printer.temps.bedTarget)}°
            </span>
            <span>
              Hotend: {Math.round(printer.temps.extruderActual)}° /{" "}
              {Math.round(printer.temps.extruderTarget)}°
            </span>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
