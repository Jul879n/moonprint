import { SpoolmanClient } from "@app3d/spoolman";

function createClient(): SpoolmanClient {
  const url = process.env.SPOOLMAN_URL;
  if (!url) throw new Error("SPOOLMAN_URL no está definida");
  return new SpoolmanClient(url);
}

/** Cliente singleton, igual que packages/db/src/client.ts. */
declare global {
  var __app3dSpoolman: SpoolmanClient | undefined;
}
export const spoolman = globalThis.__app3dSpoolman ?? createClient();
if (process.env.NODE_ENV !== "production") {
  globalThis.__app3dSpoolman = spoolman;
}
