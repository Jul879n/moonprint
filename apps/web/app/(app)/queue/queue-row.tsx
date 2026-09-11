"use client";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  ArrowDownIcon,
  ArrowUpIcon,
  OctagonXIcon,
  PauseIcon,
  PlayIcon,
} from "lucide-react";
import { useTransition } from "react";
import { toast } from "sonner";
import { cancelPrintJob, movePriority, pausePrintJob, resumePrintJob, startPrintJob } from "./actions";

const STATUS_LABEL: Record<string, string> = {
  QUEUED: "En cola",
  UPLOADING: "Subiendo",
  PRINTING: "Imprimiendo",
  PAUSED: "Pausado",
};

export interface QueueJobValues {
  id: string;
  status: string;
  priority: number;
  filename: string;
  orderCode: string | null;
  estimatedSeconds: number | null;
}

export function QueueRow({ job }: { job: QueueJobValues }) {
  const [pending, startTransition] = useTransition();

  function run(action: () => Promise<{ ok: boolean; error?: string }>) {
    startTransition(async () => {
      const result = await action();
      if (!result.ok) toast.error(result.error ?? "Error");
    });
  }

  return (
    <div className="flex items-center justify-between gap-4 p-4">
      <div className="min-w-0">
        <div className="flex items-center gap-2">
          <p className="truncate font-medium">{job.filename}</p>
          <Badge variant="secondary">{STATUS_LABEL[job.status] ?? job.status}</Badge>
        </div>
        <p className="text-muted-foreground text-sm">
          {job.orderCode ?? "sin pedido"} · prioridad {job.priority}
          {job.estimatedSeconds && ` · ${Math.round(job.estimatedSeconds / 60)} min`}
        </p>
      </div>
      <div className="flex shrink-0 items-center gap-1">
        {job.status === "QUEUED" && (
          <>
            <Button
              variant="ghost"
              size="icon"
              aria-label="Subir prioridad"
              disabled={pending}
              onClick={() => run(() => movePriority(job.id, 1))}
            >
              <ArrowUpIcon />
            </Button>
            <Button
              variant="ghost"
              size="icon"
              aria-label="Bajar prioridad"
              disabled={pending}
              onClick={() => run(() => movePriority(job.id, -1))}
            >
              <ArrowDownIcon />
            </Button>
            <Button
              size="sm"
              disabled={pending}
              onClick={() => run(() => startPrintJob(job.id))}
            >
              <PlayIcon /> Iniciar
            </Button>
          </>
        )}
        {job.status === "PRINTING" && (
          <>
            <Button variant="outline" size="sm" disabled={pending} onClick={() => run(pausePrintJob)}>
              <PauseIcon /> Pausar
            </Button>
            <Button variant="destructive" size="sm" disabled={pending} onClick={() => run(cancelPrintJob)}>
              <OctagonXIcon /> Cancelar
            </Button>
          </>
        )}
        {job.status === "PAUSED" && (
          <>
            <Button size="sm" disabled={pending} onClick={() => run(resumePrintJob)}>
              <PlayIcon /> Reanudar
            </Button>
            <Button variant="destructive" size="sm" disabled={pending} onClick={() => run(cancelPrintJob)}>
              <OctagonXIcon /> Cancelar
            </Button>
          </>
        )}
      </div>
    </div>
  );
}
