import { prisma } from "@app3d/db";
import { printerEvent, type PrinterEvent } from "@app3d/shared";
import type { MoonrakerClient, StatusUpdate } from "./moonraker-client";
import type { NotifyClient } from "./notify";

const STATE_MAP: Record<string, PrinterEvent["state"]> = {
  standby: "ready",
  printing: "printing",
  paused: "paused",
  complete: "complete",
  cancelled: "cancelled",
  error: "error",
};

const THROTTLE_MS = 1000; // un push por segundo, salvo cambios de estado (nunca se pisan)

/**
 * Mantiene `Printer.lastState/lastSeenAt/lastSnapshot` al día y reenvía cada
 * delta relevante como PrinterEvent vía NOTIFY. Un cambio de *estado* nunca
 * se descarta por throttle; solo se limita el ruido de temperatura/progreso.
 */
export class PrinterSync {
  private lastPushAt = 0;
  private lastState: PrinterEvent["state"] = "offline";
  private snapshot: StatusUpdate = {};

  constructor(
    private readonly printerId: string,
    private readonly client: MoonrakerClient,
    private readonly notify: NotifyClient,
  ) {
    client.on("connected", (initial: StatusUpdate) => this.handleConnected(initial));
    client.on("disconnected", () => this.handleOffline());
    client.on("klippyDisconnected", () => this.handleOffline());
    client.on("klippyShutdown", () => this.handleOffline());
    client.on("status", (status: StatusUpdate) => this.handleStatus(status));
  }

  private async handleConnected(initial: StatusUpdate): Promise<void> {
    this.snapshot = initial;
    await this.push(initial, /* forceState */ true);
  }

  private async handleStatus(delta: StatusUpdate): Promise<void> {
    this.snapshot = deepMerge(this.snapshot, delta);
    await this.push(delta, false);
  }

  private async handleOffline(): Promise<void> {
    const event = printerEvent.parse({
      printerId: this.printerId,
      state: "offline",
      at: new Date().toISOString(),
    });
    this.lastState = "offline";
    await prisma.printer.update({
      where: { id: this.printerId },
      data: { lastState: "offline" },
    });
    await this.notify.notifyPrinterEvent(event);
  }

  private async push(delta: StatusUpdate, forceState: boolean): Promise<void> {
    const rawState = this.snapshot.print_stats?.state;
    const state = (rawState && STATE_MAP[rawState]) || "ready";
    const stateChanged = state !== this.lastState;
    const now = Date.now();

    if (!stateChanged && !forceState && now - this.lastPushAt < THROTTLE_MS) return;

    this.lastPushAt = now;
    this.lastState = state;

    const progress = this.snapshot.virtual_sdcard?.progress;
    const bedActual = this.snapshot.heater_bed?.temperature;
    const bedTarget = this.snapshot.heater_bed?.target;
    const extruderActual = this.snapshot.extruder?.temperature;
    const extruderTarget = this.snapshot.extruder?.target;

    const event = printerEvent.parse({
      printerId: this.printerId,
      state,
      ...(progress !== undefined ? { progress } : {}),
      ...(bedActual !== undefined &&
      bedTarget !== undefined &&
      extruderActual !== undefined &&
      extruderTarget !== undefined
        ? { temps: { bedActual, bedTarget, extruderActual, extruderTarget } }
        : {}),
      at: new Date().toISOString(),
    });

    await prisma.printer.update({
      where: { id: this.printerId },
      data: { lastState: state, lastSeenAt: new Date(), lastSnapshot: this.snapshot as object },
    });
    await this.notify.notifyPrinterEvent(event);
  }
}

/** Merge superficial de un nivel (los objetos de Moonraker son planos por sección). */
function deepMerge(base: StatusUpdate, delta: StatusUpdate): StatusUpdate {
  const merged: StatusUpdate = { ...base };
  for (const key of Object.keys(delta) as Array<keyof StatusUpdate>) {
    merged[key] = { ...(base[key] as object), ...(delta[key] as object) } as never;
  }
  return merged;
}
