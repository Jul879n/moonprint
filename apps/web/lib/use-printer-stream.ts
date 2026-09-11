"use client";

import { printerEvent, type PrinterEvent } from "@app3d/shared";
import { useEffect, useState } from "react";

export interface PrinterStreamState {
  state: PrinterEvent["state"];
  progress?: number;
  temps?: PrinterEvent["temps"];
  lastEventAt: string | null;
}

interface SnapshotResponse {
  printer: { id: string; name: string; state: string; lastSeenAt: string | null } | null;
}

/**
 * Snapshot inicial (GET) + deltas por SSE. Reconecta solo (EventSource nativo);
 * al reconectar, vuelve a pedir el snapshot antes de aplicar deltas, porque el
 * estado es idempotente pero no incremental.
 */
export function usePrinterStream(): PrinterStreamState {
  const [snapshot, setSnapshot] = useState<PrinterStreamState>({
    state: "offline",
    lastEventAt: null,
  });

  useEffect(() => {
    let cancelled = false;

    fetch("/api/printer/snapshot")
      .then((res) => res.json() as Promise<SnapshotResponse>)
      .then((body) => {
        if (cancelled || !body.printer) return;
        setSnapshot((prev) => ({
          ...prev,
          state: (body.printer!.state as PrinterEvent["state"]) ?? "offline",
          lastEventAt: body.printer!.lastSeenAt,
        }));
      })
      .catch(() => {
        // sin snapshot inicial: se queda en "offline" hasta que llegue el primer SSE
      });

    const source = new EventSource("/api/events");
    source.onmessage = (event) => {
      const parsed = printerEvent.safeParse(JSON.parse(event.data));
      if (!parsed.success) return;
      setSnapshot({
        state: parsed.data.state,
        ...(parsed.data.progress !== undefined ? { progress: parsed.data.progress } : {}),
        ...(parsed.data.temps !== undefined ? { temps: parsed.data.temps } : {}),
        lastEventAt: parsed.data.at,
      });
    };

    return () => {
      cancelled = true;
      source.close();
    };
  }, []);

  return snapshot;
}
