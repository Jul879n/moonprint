import * as Sentry from "@sentry/node";
import { getOrCreateDefaultPrinter } from "@app3d/db";
import { config } from "./config";
import { startHealthServer, type HealthState } from "./health-server";
import { MoonrakerClient } from "./moonraker-client";
import { NotifyClient } from "./notify";
import { PrinterSync } from "./printer-sync";

if (process.env.SENTRY_DSN) {
  Sentry.init({ dsn: process.env.SENTRY_DSN, environment: process.env.NODE_ENV ?? "development" });
}

async function main() {
  const printer = await getOrCreateDefaultPrinter(config.moonrakerUrl);

  const notify = new NotifyClient(config.databaseUrl);
  await notify.connect();

  const client = new MoonrakerClient({
    url: printer.moonrakerUrl,
    apiKey: printer.apiKey ?? config.moonrakerApiKey,
    cfAccessClientId: printer.cfAccessId ?? config.cfAccessClientId,
    cfAccessClientSecret: printer.cfAccessSecret ?? config.cfAccessClientSecret,
  });

  const health: HealthState = { klippyState: "unknown", wsConnected: false, lastEventAt: null };
  client.on("connected", () => {
    health.wsConnected = true;
    health.lastEventAt = new Date().toISOString();
  });
  client.on("disconnected", () => {
    health.wsConnected = false;
  });
  client.on("capabilities", (components: string[]) => {
    if (!components.includes("history")) {
      // eslint-disable-next-line no-console
      console.warn(
        "Moonraker sin componente 'history': se degrada a fallback por transición de estado (F5)",
      );
    }
  });
  client.on("status", () => {
    health.lastEventAt = new Date().toISOString();
  });
  client.on("error", (err: Error & { code?: string }) => {
    Sentry.captureException(err);
    // err.message viene vacío en errores de socket crudos (ECONNREFUSED, etc.);
    // err.code/err.toString() sí llevan el detalle real.
    // eslint-disable-next-line no-console
    console.error("[moonraker-client]", err.code ?? err.message ?? String(err));
  });

  new PrinterSync(printer.id, client, notify);

  startHealthServer(config.port, () => health);
  client.start();

  const shutdown = async () => {
    client.stop();
    await notify.disconnect();
    process.exit(0);
  };
  process.on("SIGINT", shutdown);
  process.on("SIGTERM", shutdown);
}

main().catch((err) => {
  Sentry.captureException(err);
  // eslint-disable-next-line no-console
  console.error("[worker] fallo fatal al iniciar:", err);
  process.exit(1);
});
