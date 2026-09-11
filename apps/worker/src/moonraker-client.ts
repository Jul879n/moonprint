import { EventEmitter } from "node:events";
import WebSocket from "ws";

export interface StatusUpdate {
  print_stats?: {
    state?: "standby" | "printing" | "paused" | "complete" | "cancelled" | "error";
    print_duration?: number;
    filename?: string;
  };
  virtual_sdcard?: { progress?: number };
  heater_bed?: { temperature?: number; target?: number };
  extruder?: { temperature?: number; target?: number };
}

export interface HistoryJob {
  job_id: string;
  filename: string;
  status: string;
  print_duration: number;
  filament_used: number; // mm
}

interface MoonrakerClientOptions {
  url: string;
  apiKey?: string | undefined;
  cfAccessClientId?: string | undefined;
  cfAccessClientSecret?: string | undefined;
}

const SUBSCRIBE_OBJECTS = {
  print_stats: null,
  virtual_sdcard: null,
  display_status: null,
  heater_bed: null,
  extruder: null,
  toolhead: null,
  idle_timeout: null,
  webhooks: null,
};

const PING_INTERVAL_MS = 20_000;
const STALE_TIMEOUT_MS = 45_000;
const BACKOFF_MAX_MS = 60_000;

/**
 * Cliente WebSocket JSON-RPC 2.0 a Moonraker (o al simulador). Emite:
 * - "status" (StatusUpdate delta)
 * - "connected" / "disconnected"
 * - "klippyDisconnected" / "klippyShutdown"
 * - "historyFinished" (HistoryJob)
 * - "capabilities" (string[] componentes reportados por server.info)
 *
 * Reconexión con backoff exponencial + jitter; nunca lanza fuera de sí mismo,
 * todo error se reporta como evento para que el llamador decida.
 */
export class MoonrakerClient extends EventEmitter {
  private ws: WebSocket | null = null;
  private nextId = 1;
  private readonly pending = new Map<number, (result: unknown) => void>();
  private reconnectAttempt = 0;
  private pingTimer: NodeJS.Timeout | null = null;
  private staleTimer: NodeJS.Timeout | null = null;
  private closedByUs = false;

  constructor(private readonly opts: MoonrakerClientOptions) {
    super();
  }

  start(): void {
    this.closedByUs = false;
    this.connect();
  }

  stop(): void {
    this.closedByUs = true;
    this.clearTimers();
    this.ws?.close();
  }

  private connect(): void {
    const headers: Record<string, string> = {};
    if (this.opts.cfAccessClientId) headers["CF-Access-Client-Id"] = this.opts.cfAccessClientId;
    if (this.opts.cfAccessClientSecret) {
      headers["CF-Access-Client-Secret"] = this.opts.cfAccessClientSecret;
    }
    if (this.opts.apiKey) headers["X-Api-Key"] = this.opts.apiKey;

    const wsUrl = this.opts.url.replace(/^http/, "ws").replace(/\/$/, "") + "/websocket";
    const ws = new WebSocket(wsUrl, { headers });
    this.ws = ws;

    ws.on("open", () => {
      this.handshake().catch((err) => this.emit("error", err));
    });

    ws.on("message", (data) => {
      this.resetStaleTimer();
      this.handleMessage(data.toString());
    });

    ws.on("close", () => {
      this.clearTimers();
      this.emit("disconnected");
      if (!this.closedByUs) this.scheduleReconnect();
    });

    ws.on("error", (err) => {
      this.emit("error", err);
    });
  }

  private scheduleReconnect(): void {
    this.reconnectAttempt += 1;
    const base = Math.min(1000 * 2 ** this.reconnectAttempt, BACKOFF_MAX_MS);
    const jitter = base * (0.5 + Math.random());
    setTimeout(() => {
      if (!this.closedByUs) this.connect();
    }, jitter);
  }

  private resetStaleTimer(): void {
    if (this.staleTimer) clearTimeout(this.staleTimer);
    this.staleTimer = setTimeout(() => {
      // Sin mensajes en STALE_TIMEOUT_MS: se asume la conexión muerta.
      this.ws?.terminate();
    }, STALE_TIMEOUT_MS);
  }

  private startPing(): void {
    this.pingTimer = setInterval(() => {
      this.ws?.ping();
    }, PING_INTERVAL_MS);
  }

  private clearTimers(): void {
    if (this.pingTimer) clearInterval(this.pingTimer);
    if (this.staleTimer) clearTimeout(this.staleTimer);
    this.pingTimer = null;
    this.staleTimer = null;
  }

  private call(method: string, params?: Record<string, unknown>): Promise<unknown> {
    return new Promise((resolve, reject) => {
      if (!this.ws || this.ws.readyState !== WebSocket.OPEN) {
        reject(new Error("WebSocket no está abierto"));
        return;
      }
      const id = this.nextId++;
      this.pending.set(id, resolve);
      this.ws.send(JSON.stringify({ jsonrpc: "2.0", method, params, id }));
      setTimeout(() => {
        if (this.pending.has(id)) {
          this.pending.delete(id);
          reject(new Error(`Timeout esperando respuesta de ${method}`));
        }
      }, 10_000);
    });
  }

  private async handshake(): Promise<void> {
    this.reconnectAttempt = 0;
    await this.call("server.connection.identify", {
      client_name: "app3d-worker",
      version: "0.1.0",
      type: "other",
      url: "https://github.com/Jul879n/moonprint",
    });

    const info = (await this.call("server.info")) as {
      klippy_state?: string;
      components?: string[];
    };
    const capabilities = info.components ?? [];
    this.emit("capabilities", capabilities);

    const snapshot = await this.call("printer.objects.subscribe", { objects: SUBSCRIBE_OBJECTS });
    this.startPing();
    this.resetStaleTimer();
    this.emit("connected", snapshot);
  }

  private handleMessage(raw: string): void {
    let msg: {
      id?: number;
      result?: unknown;
      method?: string;
      params?: unknown;
    };
    try {
      msg = JSON.parse(raw);
    } catch {
      return; // mensaje no-JSON, se ignora
    }

    if (msg.id !== undefined) {
      const resolve = this.pending.get(msg.id);
      if (resolve) {
        this.pending.delete(msg.id);
        resolve(msg.result);
      }
      return;
    }

    switch (msg.method) {
      case "notify_status_update": {
        const [status] = msg.params as [StatusUpdate, number];
        this.emit("status", status);
        break;
      }
      case "notify_klippy_disconnected":
        this.emit("klippyDisconnected");
        break;
      case "notify_klippy_shutdown":
        this.emit("klippyShutdown");
        break;
      case "notify_history_changed": {
        const [{ action, job }] = msg.params as [{ action: string; job: HistoryJob }];
        // La idempotencia frente a duplicados vive en finalize-job.ts (constraint
        // único en DB), no aquí: el cliente reporta fielmente lo que llega.
        if (action === "finished") this.emit("historyFinished", job);
        break;
      }
      default:
        break;
    }
  }
}
