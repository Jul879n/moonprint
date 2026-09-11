import { createServer, type IncomingMessage, type Server } from "node:http";
import { afterEach, describe, expect, it } from "vitest";
import { MoonrakerHttp } from "./moonraker-http";

/** Servidor HTTP real (no mocks) que solo registra los headers de la última request. */
function startHeaderCaptureServer(): Promise<{
  port: number;
  headers: () => IncomingMessage["headers"] | undefined;
  close: () => Promise<void>;
}> {
  let lastHeaders: IncomingMessage["headers"] | undefined;
  const server: Server = createServer((req, res) => {
    lastHeaders = req.headers;
    res.writeHead(200, { "content-type": "application/json" });
    res.end(JSON.stringify({ result: { jobs: [] } }));
  });
  return new Promise((resolve) => {
    server.listen(0, () => {
      const address = server.address();
      const port = typeof address === "object" && address ? address.port : 0;
      resolve({
        port,
        headers: () => lastHeaders,
        close: () => new Promise((res) => server.close(() => res())),
      });
    });
  });
}

describe("MoonrakerHttp — cabeceras Cloudflare Access", () => {
  let server: Awaited<ReturnType<typeof startHeaderCaptureServer>> | null = null;

  afterEach(async () => {
    await server?.close();
    server = null;
  });

  it("agrega CF-Access-Client-Id/Secret cuando están configurados", async () => {
    server = await startHeaderCaptureServer();
    const client = new MoonrakerHttp({
      url: `http://localhost:${server.port}`,
      cfAccessClientId: "test-id",
      cfAccessClientSecret: "test-secret",
    });

    await client.fetchHistory(5);

    expect(server.headers()?.["cf-access-client-id"]).toBe("test-id");
    expect(server.headers()?.["cf-access-client-secret"]).toBe("test-secret");
  });

  it("no agrega las cabeceras cuando no están configuradas", async () => {
    server = await startHeaderCaptureServer();
    const client = new MoonrakerHttp({ url: `http://localhost:${server.port}` });

    await client.fetchHistory(5);

    expect(server.headers()?.["cf-access-client-id"]).toBeUndefined();
    expect(server.headers()?.["cf-access-client-secret"]).toBeUndefined();
  });
});
