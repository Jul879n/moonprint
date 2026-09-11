import { startServer } from "@app3d/moonraker-sim";
import { readFileSync } from "node:fs";
import type { IncomingHttpHeaders } from "node:http";
import type { AddressInfo } from "node:net";
import { fileURLToPath } from "node:url";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { WebSocketServer } from "ws";
import { MoonrakerClient } from "./moonraker-client";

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

async function uploadAndStart(port: number): Promise<void> {
  const gcode = readFileSync(FIXTURE);
  const form = new FormData();
  form.set("file", new Blob([gcode]), "orcaslicer.gcode");
  form.set("root", "gcodes");
  await fetch(`http://localhost:${port}/server/files/upload`, { method: "POST", body: form });
  await fetch(`http://localhost:${port}/printer/print/start?filename=orcaslicer.gcode`, {
    method: "POST",
  });
}

/** Worker real contra un simulador real (no mocks) — ver ROADMAP.md, "Verificación". */

let sim: Awaited<ReturnType<typeof startServer>> | null = null;
let client: MoonrakerClient | null = null;

afterEach(async () => {
  client?.stop();
  client = null;
  await sim?.close();
  sim = null;
});

function waitFor<T>(emitter: MoonrakerClient, event: string, timeoutMs = 5000): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`Timeout esperando '${event}'`)), timeoutMs);
    emitter.once(event, (arg: T) => {
      clearTimeout(timer);
      resolve(arg);
    });
  });
}

describe("MoonrakerClient — integración real contra el simulador", () => {
  it("hace el handshake completo y recibe telemetría de estado", async () => {
    sim = await startServer(0);
    client = new MoonrakerClient({ url: `http://localhost:${sim.port}` });

    const connectedPromise = waitFor(client, "connected");
    const capabilitiesPromise = waitFor<string[]>(client, "capabilities");
    client.start();

    await connectedPromise;
    const capabilities = await capabilitiesPromise;
    expect(capabilities).toContain("history");
  });

  it("emite 'disconnected' cuando el simulador se cae, sin lanzar fuera de sí mismo", async () => {
    sim = await startServer(0);
    client = new MoonrakerClient({ url: `http://localhost:${sim.port}` });

    await Promise.all([waitFor(client, "connected"), (client.start(), Promise.resolve())]);

    const disconnectedPromise = waitFor(client, "disconnected");
    await sim.close();
    sim = null;
    await disconnectedPromise;
  });

  it("escenario ws_drop: la conexión se corta a mitad de un trabajo real y el cliente lo detecta", async () => {
    process.env.SIM_SPEED = "6000"; // trabajo de ~2 min reales en ~1.3s de reloj
    sim = await startServer(0);
    client = new MoonrakerClient({ url: `http://localhost:${sim.port}` });

    await Promise.all([waitFor(client, "connected"), (client.start(), Promise.resolve())]);

    await fetch(`http://localhost:${sim.port}/_sim/scenario`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ name: "ws_drop" }),
    });

    const disconnectedPromise = waitFor(client, "disconnected", 8000);
    await uploadAndStart(sim.port);
    await disconnectedPromise;
    delete process.env.SIM_SPEED;
  });

  it("escenario offline: rechaza una conexión WebSocket nueva", async () => {
    sim = await startServer(0);
    await fetch(`http://localhost:${sim.port}/_sim/scenario`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ name: "offline" }),
    });

    client = new MoonrakerClient({ url: `http://localhost:${sim.port}` });
    const outcome = Promise.race([
      waitFor(client, "connected", 4000).then(() => "connected"),
      waitFor(client, "disconnected", 4000).then(() => "disconnected"),
      waitFor(client, "error", 4000).then(() => "error"),
    ]);
    client.start();
    await expect(outcome).resolves.not.toBe("connected");
  });
});

describe("MoonrakerClient — cabeceras Cloudflare Access en el handshake WS", () => {
  let wss: WebSocketServer | null = null;
  let client: MoonrakerClient | null = null;

  afterEach(async () => {
    client?.stop();
    client?.on("error", () => {}); // el "identify" queda pendiente contra un server falso
    client = null;
    if (wss) await new Promise<void>((resolve) => wss?.close(() => resolve()));
    wss = null;
  });

  async function captureUpgradeHeaders(
    opts: ConstructorParameters<typeof MoonrakerClient>[0],
  ): Promise<IncomingHttpHeaders> {
    wss = new WebSocketServer({ port: 0 });
    const port = (wss.address() as AddressInfo).port;
    const headersPromise = new Promise<IncomingHttpHeaders>((resolve) => {
      wss?.once("connection", (_ws, req) => resolve(req.headers));
    });
    client = new MoonrakerClient({ ...opts, url: `http://localhost:${port}` });
    client.on("error", () => {}); // sin implementación JSON-RPC real en este server
    client.start();
    return headersPromise;
  }

  it("agrega CF-Access-Client-Id/Secret cuando están configurados", async () => {
    const headers = await captureUpgradeHeaders({
      url: "",
      cfAccessClientId: "test-id",
      cfAccessClientSecret: "test-secret",
    });
    expect(headers["cf-access-client-id"]).toBe("test-id");
    expect(headers["cf-access-client-secret"]).toBe("test-secret");
  });

  it("no agrega las cabeceras cuando no están configuradas", async () => {
    const headers = await captureUpgradeHeaders({ url: "" });
    expect(headers["cf-access-client-id"]).toBeUndefined();
    expect(headers["cf-access-client-secret"]).toBeUndefined();
  });
});
