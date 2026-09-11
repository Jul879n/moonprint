/** Desacopla la simulación (sim.ts) del transporte WebSocket (ws-server.ts). */
import { EventEmitter } from "node:events";

export interface NotifyEvent {
  method: string;
  params: unknown;
}

export const simBus = new EventEmitter();

export function emitNotify(method: string, params: unknown): void {
  simBus.emit("notify", { method, params } satisfies NotifyEvent);
}

/** ws_drop: pide al transporte cerrar todas las conexiones activas sin cierre limpio. */
export function emitDropConnections(): void {
  simBus.emit("drop-connections");
}
