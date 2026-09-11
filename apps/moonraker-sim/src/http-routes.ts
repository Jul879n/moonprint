/** Endpoints HTTP mínimos de Moonraker + `/_sim/scenario` propio del simulador. */
import type { IncomingMessage, ServerResponse } from "node:http";
import { getUpload, storeUpload } from "./gcode-store";
import {
  cancelPrint,
  emergencyStop,
  getHistory,
  pausePrint,
  resumePrint,
  setScenario,
  SimError,
  startPrint,
} from "./sim";
import type { ScenarioName } from "./types";

const SCENARIOS: ScenarioName[] = [
  "happy",
  "pause_resume",
  "cancel_midway",
  "klippy_shutdown",
  "thermal_error",
  "ws_drop",
  "duplicate_history",
  "slow_finish",
  "offline",
];

async function readBody(req: IncomingMessage): Promise<Buffer> {
  const chunks: Buffer[] = [];
  for await (const chunk of req) chunks.push(chunk as Buffer);
  return Buffer.concat(chunks);
}

function sendJson(res: ServerResponse, status: number, body: unknown): void {
  res.writeHead(status, { "content-type": "application/json" });
  res.end(JSON.stringify(body));
}

function withErrorHandling(
  res: ServerResponse,
  fn: () => void | Promise<void>,
): void | Promise<void> {
  try {
    const result = fn();
    if (result instanceof Promise) {
      return result.catch((err: unknown) => sendError(res, err));
    }
  } catch (err) {
    sendError(res, err);
  }
}

function sendError(res: ServerResponse, err: unknown): void {
  if (err instanceof SimError) {
    sendJson(res, err.status, { error: { message: err.message } });
    return;
  }
  sendJson(res, 500, { error: { message: err instanceof Error ? err.message : "Error interno" } });
}

export async function handleRequest(req: IncomingMessage, res: ServerResponse): Promise<void> {
  const url = new URL(req.url ?? "/", "http://localhost");
  const method = req.method ?? "GET";

  if (method === "POST" && url.pathname === "/server/files/upload") {
    const body = await readBody(req);
    const formResponse = new Response(new Uint8Array(body), {
      headers: { "content-type": req.headers["content-type"] ?? "" },
    });
    const form = await formResponse.formData();
    const file = form.get("file");
    if (!(file instanceof File)) {
      sendJson(res, 400, { error: { message: "Falta el campo 'file'" } });
      return;
    }
    const data = Buffer.from(await file.arrayBuffer());
    await storeUpload(file.name, data);

    const shouldPrint = form.get("print") === "true";
    if (shouldPrint) {
      await withErrorHandling(res, () => startPrint(file.name));
    }
    sendJson(res, 200, { result: { item: { path: file.name, root: "gcodes" } } });
    return;
  }

  if (method === "GET" && url.pathname === "/server/files/metadata") {
    const filename = url.searchParams.get("filename") ?? "";
    const upload = getUpload(filename);
    if (!upload) {
      sendJson(res, 404, { error: { message: `Archivo no encontrado: ${filename}` } });
      return;
    }
    sendJson(res, 200, { result: { filename: upload.filename, ...upload.metadata } });
    return;
  }

  if (method === "POST" && url.pathname === "/printer/print/start") {
    await withErrorHandling(res, () => {
      startPrint(url.searchParams.get("filename") ?? "");
      sendJson(res, 200, { result: "ok" });
    });
    return;
  }

  if (method === "POST" && url.pathname === "/printer/print/pause") {
    await withErrorHandling(res, () => {
      pausePrint();
      sendJson(res, 200, { result: "ok" });
    });
    return;
  }

  if (method === "POST" && url.pathname === "/printer/print/resume") {
    await withErrorHandling(res, () => {
      resumePrint();
      sendJson(res, 200, { result: "ok" });
    });
    return;
  }

  if (method === "POST" && url.pathname === "/printer/print/cancel") {
    await withErrorHandling(res, () => {
      cancelPrint();
      sendJson(res, 200, { result: "ok" });
    });
    return;
  }

  if (method === "POST" && url.pathname === "/printer/emergency_stop") {
    emergencyStop();
    sendJson(res, 200, { result: "ok" });
    return;
  }

  if (method === "GET" && url.pathname === "/server/history/list") {
    const limit = Number(url.searchParams.get("limit") ?? "50");
    sendJson(res, 200, { result: { count: getHistory(limit).length, jobs: getHistory(limit) } });
    return;
  }

  if (method === "GET" && url.pathname === "/access/oneshot_token") {
    sendJson(res, 200, { result: "sim-oneshot-token" });
    return;
  }

  if (method === "POST" && url.pathname === "/_sim/scenario") {
    const body = await readBody(req);
    const { name } = JSON.parse(body.toString() || "{}") as { name?: string };
    if (!SCENARIOS.includes(name as ScenarioName)) {
      sendJson(res, 400, { error: { message: `Escenario desconocido: ${String(name)}` } });
      return;
    }
    setScenario(name as ScenarioName);
    sendJson(res, 200, { result: "ok" });
    return;
  }

  sendJson(res, 404, { error: { message: `Ruta no encontrada: ${method} ${url.pathname}` } });
}
