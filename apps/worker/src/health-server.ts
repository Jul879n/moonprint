import { createServer } from "node:http";

export interface HealthState {
  klippyState: string;
  wsConnected: boolean;
  lastEventAt: string | null;
}

/** `GET /healthz` mínimo: sin autenticación, solo estado operativo del worker. */
export function startHealthServer(port: number, getState: () => HealthState) {
  const server = createServer((req, res) => {
    if (req.url === "/healthz") {
      res.writeHead(200, { "content-type": "application/json" });
      res.end(JSON.stringify(getState()));
      return;
    }
    res.writeHead(404);
    res.end();
  });
  server.listen(port);
  return server;
}
