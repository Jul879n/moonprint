import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { WebSocket, type RawData } from "ws";
import { startServer } from "./index";

const FIXTURE = path.join(
  path.dirname(fileURLToPath(import.meta.url)),
  "..",
  "..",
  "..",
  "packages",
  "gcode",
  "test",
  "fixtures",
  "orcaslicer.gcode",
);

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

let baseUrl: string;
let wsUrl: string;
let close: () => Promise<void>;

beforeAll(async () => {
  const server = await startServer(0);
  close = server.close;
  baseUrl = `http://127.0.0.1:${server.port}`;
  wsUrl = `ws://127.0.0.1:${server.port}/websocket`;
});

afterAll(async () => {
  await close();
});

async function setScenario(name: string): Promise<void> {
  await fetch(`${baseUrl}/_sim/scenario`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ name }),
  });
}

function connect(): Promise<WebSocket> {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(wsUrl);
    ws.once("open", () => resolve(ws));
    ws.once("error", reject);
  });
}

function rpc(ws: WebSocket, method: string, params?: unknown): Promise<any> {
  return new Promise((resolve, reject) => {
    const id = Math.floor(Math.random() * 1e9);
    const onMessage = (raw: RawData): void => {
      const msg = JSON.parse(raw.toString());
      if (msg.id !== id) return;
      ws.off("message", onMessage);
      if (msg.error) reject(new Error(msg.error.message));
      else resolve(msg.result);
    };
    ws.on("message", onMessage);
    ws.send(JSON.stringify({ jsonrpc: "2.0", method, params, id }));
  });
}

function waitForNotify(ws: WebSocket, method: string, timeoutMs = 5000): Promise<any> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      ws.off("message", onMessage);
      reject(new Error(`timeout esperando ${method}`));
    }, timeoutMs);
    const onMessage = (raw: RawData): void => {
      const msg = JSON.parse(raw.toString());
      if (msg.method !== method) return;
      clearTimeout(timer);
      ws.off("message", onMessage);
      resolve(msg.params);
    };
    ws.on("message", onMessage);
  });
}

/**
 * Junta `count` notificaciones notify_history_changed con action "finished",
 * ignorando el "added" que siempre llega primero al iniciar el trabajo. El
 * listener se registra antes de disparar la impresión para no perder eventos
 * que puedan llegar antes de que el test empiece a esperar.
 */
function collectFinishedHistory(ws: WebSocket, count: number, timeoutMs = 5000): Promise<any[]> {
  return new Promise((resolve, reject) => {
    const found: any[] = [];
    const timer = setTimeout(() => {
      ws.off("message", onMessage);
      reject(new Error(`timeout esperando ${count} notify_history_changed (finished)`));
    }, timeoutMs);
    const onMessage = (raw: RawData): void => {
      const msg = JSON.parse(raw.toString());
      if (msg.method !== "notify_history_changed") return;
      if (msg.params[0]?.action !== "finished") return;
      found.push(msg.params);
      if (found.length >= count) {
        clearTimeout(timer);
        ws.off("message", onMessage);
        resolve(found);
      }
    };
    ws.on("message", onMessage);
  });
}

describe("handshake", () => {
  it("identify -> server.info -> subscribe -> llegan notify_status_update", async () => {
    await setScenario("happy");
    await fetch(`${baseUrl}/printer/print/start?filename=none`, { method: "POST" });

    const ws = await connect();
    const identify = await rpc(ws, "server.connection.identify", {});
    expect(typeof identify.connection_id).toBe("number");

    const info = await rpc(ws, "server.info");
    expect(info.klippy_state).toBe("ready");
    expect(info.components).toContain("history");

    const sub = await rpc(ws, "printer.objects.subscribe", { objects: SUBSCRIBE_OBJECTS });
    expect(sub.status.print_stats.state).toBe("printing");

    const update = await waitForNotify(ws, "notify_status_update");
    expect(update[0]).toHaveProperty("print_stats");
    expect(update[0]).toHaveProperty("extruder");

    ws.close();
    await fetch(`${baseUrl}/printer/print/cancel`, { method: "POST" });
  });
});

describe("metadata real vía @app3d/gcode", () => {
  it("parsea el fixture real y expone tiempo/gramos/miniaturas", async () => {
    await setScenario("happy");
    const form = new FormData();
    form.append("file", new Blob([readFileSync(FIXTURE)]), "orcaslicer.gcode");
    form.append("root", "gcodes");
    form.append("print", "false");

    const uploadRes = await fetch(`${baseUrl}/server/files/upload`, {
      method: "POST",
      body: form,
    });
    expect(uploadRes.status).toBe(200);
    const uploadBody = await uploadRes.json();
    expect(uploadBody.result.item.path).toBe("orcaslicer.gcode");

    const metaRes = await fetch(`${baseUrl}/server/files/metadata?filename=orcaslicer.gcode`);
    const meta = (await metaRes.json()).result;
    expect(meta.estimated_time).toBe(2 * 3600 + 5 * 60 + 30);
    expect(meta.filament_weight_total).toBeCloseTo(13.65 + 3.68, 6);
    expect(meta.layer_count).toBe(42);
    expect(meta.thumbnails.length).toBeGreaterThan(0);
    expect(meta.thumbnails[0]).toMatchObject({ width: 220, height: 220 });
    expect(meta.thumbnails[0].relative_path).toBeTypeOf("string");
  });
});

describe("impresión completa a alta velocidad", () => {
  it("llega a complete con notify_history_changed", async () => {
    process.env.SIM_SPEED = "6000";
    try {
      await setScenario("happy");
      const ws = await connect();
      await rpc(ws, "server.connection.identify", {});
      await rpc(ws, "printer.objects.subscribe", { objects: SUBSCRIBE_OBJECTS });

      const finishedPromise = collectFinishedHistory(ws, 1);
      await fetch(`${baseUrl}/printer/print/start?filename=orcaslicer.gcode`, { method: "POST" });
      const [finished] = await finishedPromise;
      expect(finished[0].action).toBe("finished");
      expect(finished[0].job.status).toBe("completed");
      expect(finished[0].job.filament_used).toBeGreaterThan(0);

      ws.close();
    } finally {
      delete process.env.SIM_SPEED;
    }
  }, 10000);
});

describe("escenario duplicate_history", () => {
  it("emite el fin del trabajo dos veces con el mismo job_id", async () => {
    process.env.SIM_SPEED = "6000";
    try {
      await setScenario("duplicate_history");
      const ws = await connect();
      await rpc(ws, "server.connection.identify", {});
      await rpc(ws, "printer.objects.subscribe", { objects: SUBSCRIBE_OBJECTS });

      const finishedPromise = collectFinishedHistory(ws, 2);
      await fetch(`${baseUrl}/printer/print/start?filename=none`, { method: "POST" });
      const [first, second] = await finishedPromise;
      expect(first[0].job.job_id).toBe(second[0].job.job_id);

      ws.close();
    } finally {
      delete process.env.SIM_SPEED;
      await setScenario("happy");
    }
  }, 10000);
});

describe("escenario ws_drop", () => {
  it("cierra el socket sin código de cierre limpio a mitad de un trabajo", async () => {
    process.env.SIM_SPEED = "6000";
    try {
      await setScenario("ws_drop");
      const ws = await connect();
      await rpc(ws, "server.connection.identify", {});
      await rpc(ws, "printer.objects.subscribe", { objects: SUBSCRIBE_OBJECTS });

      const closed = new Promise<number>((resolve) => {
        ws.once("close", (code: number) => resolve(code));
      });
      await fetch(`${baseUrl}/printer/print/start?filename=none`, { method: "POST" });
      const code = await closed;
      expect(code).not.toBe(1000);
    } finally {
      delete process.env.SIM_SPEED;
      await setScenario("happy");
    }
  }, 10000);
});

describe("escenario offline", () => {
  it("rechaza cualquier conexión websocket nueva", async () => {
    await setScenario("offline");
    await expect(connect()).rejects.toBeTruthy();
    await setScenario("happy");
  });
});
