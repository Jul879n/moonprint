import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { prisma } from "@app3d/db";
import { gcodeAbsolutePath } from "./gcode-path";
import type { MoonrakerHttp } from "./moonraker-http";

export interface HealthState {
  klippyState: string;
  wsConnected: boolean;
  lastEventAt: string | null;
}

async function readJsonBody(req: IncomingMessage): Promise<Record<string, unknown>> {
  const chunks: Buffer[] = [];
  for await (const chunk of req) chunks.push(chunk as Buffer);
  const raw = Buffer.concat(chunks).toString("utf8");
  return raw ? (JSON.parse(raw) as Record<string, unknown>) : {};
}

function send(res: ServerResponse, status: number, body: unknown): void {
  res.writeHead(status, { "content-type": "application/json" });
  res.end(JSON.stringify(body));
}

/**
 * Un solo servidor HTTP del worker:
 * - `GET /healthz` — sin auth, estado operativo.
 * - `POST /commands/*` — "HTTP con secreto compartido" (ver plan), solo lo
 *   llama apps/web desde su servidor, nunca el navegador.
 */
export function startHttpServer(
  port: number,
  token: string,
  moonraker: MoonrakerHttp,
  getHealth: () => HealthState,
): ReturnType<typeof createServer> {
  const server = createServer((req, res) => {
    if (req.method === "GET" && req.url === "/healthz") {
      send(res, 200, getHealth());
      return;
    }
    void handleCommand(req, res, token, moonraker).catch((err: unknown) => {
      send(res, 500, { error: err instanceof Error ? err.message : "Error desconocido" });
    });
  });
  server.listen(port);
  return server;
}

async function handleCommand(
  req: IncomingMessage,
  res: ServerResponse,
  token: string,
  moonraker: MoonrakerHttp,
): Promise<void> {
  if (req.headers.authorization !== `Bearer ${token}`) {
    send(res, 401, { error: "No autorizado" });
    return;
  }
  if (req.method !== "POST" || !req.url) {
    send(res, 404, { error: "Ruta no encontrada" });
    return;
  }

  const [path] = req.url.split("?");

  if (path === "/commands/start") {
    const { printJobId } = (await readJsonBody(req)) as { printJobId?: string };
    if (!printJobId) return send(res, 400, { error: "Falta printJobId" });
    await startJob(printJobId, moonraker);
    return send(res, 200, { ok: true });
  }

  if (path === "/commands/pause") {
    await moonraker.pause();
    return send(res, 200, { ok: true });
  }

  if (path === "/commands/resume") {
    await moonraker.resume();
    return send(res, 200, { ok: true });
  }

  if (path === "/commands/cancel") {
    await moonraker.cancel();
    return send(res, 200, { ok: true });
  }

  if (path === "/commands/emergency-stop") {
    await moonraker.emergencyStop();
    return send(res, 200, { ok: true });
  }

  send(res, 404, { error: "Ruta no encontrada" });
}

async function startJob(printJobId: string, moonraker: MoonrakerHttp): Promise<void> {
  const printJob = await prisma.printJob.findUniqueOrThrow({
    where: { id: printJobId },
    include: { gcodeFile: true },
  });
  if (printJob.status !== "QUEUED") {
    throw new Error(`El trabajo está en estado ${printJob.status}, no QUEUED`);
  }

  await prisma.printJob.update({ where: { id: printJobId }, data: { status: "UPLOADING" } });

  try {
    const absolutePath = gcodeAbsolutePath(printJob.gcodeFile.storageKey);
    const filename = printJob.gcodeFile.originalName;
    await moonraker.uploadGcode(absolutePath, filename);
    await moonraker.startPrint(filename);

    await prisma.printJob.update({
      where: { id: printJobId },
      data: { status: "PRINTING", startedAt: new Date(), moonrakerFilename: filename },
    });
  } catch (err) {
    // Vuelve a QUEUED para poder reintentar — nunca se queda trabado en
    // UPLOADING sin salida.
    await prisma.printJob.update({
      where: { id: printJobId },
      data: { status: "QUEUED", failureReason: err instanceof Error ? err.message : String(err) },
    });
    throw err;
  }
}
