/** WebSocket JSON-RPC 2.0 en /websocket. Ver ROADMAP.md — "Simulador de Moonraker". */
import type { Server as HttpServer } from "node:http";
import { WebSocket, WebSocketServer } from "ws";
import { simBus, type NotifyEvent } from "./bus";
import { getKlippyState, getPrinterState, getScenario } from "./sim";

interface JsonRpcRequest {
  jsonrpc: "2.0";
  method: string;
  params?: Record<string, unknown>;
  id?: number | string;
}

const PRINTER_OBJECT_NAMES = [
  "print_stats",
  "virtual_sdcard",
  "display_status",
  "heater_bed",
  "extruder",
  "toolhead",
  "idle_timeout",
  "webhooks",
] as const;

function snapshotObjects(requested: Record<string, unknown>): Record<string, unknown> {
  const printer = getPrinterState();
  const all: Record<string, unknown> = {
    print_stats: printer.print_stats,
    virtual_sdcard: printer.virtual_sdcard,
    display_status: printer.display_status,
    heater_bed: printer.heater_bed,
    extruder: printer.extruder,
    toolhead: printer.toolhead,
    idle_timeout: printer.idle_timeout,
    webhooks: printer.webhooks,
  };
  const result: Record<string, unknown> = {};
  for (const key of Object.keys(requested)) {
    if (PRINTER_OBJECT_NAMES.includes(key as (typeof PRINTER_OBJECT_NAMES)[number])) {
      result[key] = all[key];
    }
  }
  return result;
}

export function createWsServer(httpServer: HttpServer): WebSocketServer {
  const wss = new WebSocketServer({
    server: httpServer,
    path: "/websocket",
    verifyClient: (_info, cb) => {
      cb(getScenario() !== "offline");
    },
  });

  const allConnections = new Set<WebSocket>();
  const subscribed = new Set<WebSocket>();
  let nextConnectionId = 1;

  const onNotify = ({ method, params }: NotifyEvent): void => {
    const targets = method === "notify_status_update" ? subscribed : allConnections;
    const payload = JSON.stringify({ jsonrpc: "2.0", method, params });
    for (const ws of targets) {
      if (ws.readyState === WebSocket.OPEN) {
        try {
          ws.send(payload);
        } catch {
          // conexión ya caída; se limpia en el handler "close".
        }
      }
    }
  };
  const onDropConnections = (): void => {
    for (const ws of allConnections) ws.terminate(); // sin cierre limpio (simula corte de red)
  };
  simBus.on("notify", onNotify);
  simBus.on("drop-connections", onDropConnections);

  wss.on("connection", (ws) => {
    const connectionId = nextConnectionId++;
    allConnections.add(ws);

    ws.on("close", () => {
      allConnections.delete(ws);
      subscribed.delete(ws);
    });
    ws.on("error", () => {
      allConnections.delete(ws);
      subscribed.delete(ws);
    });

    ws.on("message", (raw) => {
      let msg: JsonRpcRequest;
      try {
        msg = JSON.parse(raw.toString());
      } catch {
        return;
      }
      if (msg.id === undefined) return; // notificación del cliente, sin respuesta

      const respond = (result: unknown): void =>
        ws.send(JSON.stringify({ jsonrpc: "2.0", id: msg.id, result }));

      switch (msg.method) {
        case "server.connection.identify":
          respond({ connection_id: connectionId });
          return;
        case "server.info":
          respond({
            klippy_state: getKlippyState() === "ready" ? "ready" : getKlippyState(),
            components: ["history", "webhooks", "file_manager", "machine", "update_manager"],
          });
          return;
        case "printer.objects.subscribe": {
          subscribed.add(ws);
          const objects = (msg.params?.objects as Record<string, unknown>) ?? {};
          respond({ eventtime: Date.now() / 1000, status: snapshotObjects(objects) });
          return;
        }
        case "printer.objects.query": {
          const objects = (msg.params?.objects as Record<string, unknown>) ?? {};
          respond({ eventtime: Date.now() / 1000, status: snapshotObjects(objects) });
          return;
        }
        default:
          ws.send(
            JSON.stringify({
              jsonrpc: "2.0",
              id: msg.id,
              error: { code: -32601, message: `Method not found: ${msg.method}` },
            }),
          );
      }
    });
  });

  return wss;
}
