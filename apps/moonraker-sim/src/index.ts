/** Simulador de Moonraker. Ver ROADMAP.md — "Simulador de Moonraker". */
import { createServer } from "node:http";
import { handleRequest } from "./http-routes";
import { createWsServer } from "./ws-server";

const PORT = Number(process.env.MOONRAKER_SIM_PORT ?? "7801");

export function startServer(port = PORT) {
  const httpServer = createServer((req, res) => {
    handleRequest(req, res).catch((err: unknown) => {
      res.writeHead(500, { "content-type": "application/json" });
      res.end(JSON.stringify({ error: { message: err instanceof Error ? err.message : "Error" } }));
    });
  });
  const wss = createWsServer(httpServer);
  return new Promise<{ port: number; close: () => Promise<void> }>((resolve) => {
    httpServer.listen(port, () => {
      const address = httpServer.address();
      const actualPort = typeof address === "object" && address ? address.port : port;
      resolve({
        port: actualPort,
        close: () =>
          new Promise((res, rej) => {
            // http.Server.close() no fuerza el cierre de conexiones WebSocket ya
            // abiertas (quedan colgando indefinidamente) — hay que terminarlas.
            for (const client of wss.clients) client.terminate();
            httpServer.close((err) => (err ? rej(err) : res()));
          }),
      });
    });
  });
}

if (import.meta.url === `file://${process.argv[1]}`) {
  startServer().then(() => {
    console.log(`moonraker-sim escuchando en :${PORT}`);
  });
}
