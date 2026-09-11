import * as Sentry from "@sentry/node";
import { getOrCreateDefaultPrinter, prisma } from "@app3d/db";
import { SpoolmanClient } from "@app3d/spoolman";
import { config } from "./config";
import { finalizeJob } from "./finalize-job";
import { startHttpServer, type HealthState } from "./http-server";
import { MoonrakerClient, type HistoryJob } from "./moonraker-client";
import { MoonrakerHttp } from "./moonraker-http";
import { NotifyClient } from "./notify";
import { PrinterSync } from "./printer-sync";

if (process.env.SENTRY_DSN) {
  Sentry.init({ dsn: process.env.SENTRY_DSN, environment: process.env.NODE_ENV ?? "development" });
}

async function main() {
  const printer = await getOrCreateDefaultPrinter(config.moonrakerUrl);
  const spoolman = new SpoolmanClient(config.spoolmanUrl);

  const notify = new NotifyClient(config.databaseUrl);
  await notify.connect();

  const moonrakerOpts = {
    url: printer.moonrakerUrl,
    apiKey: printer.apiKey ?? config.moonrakerApiKey,
    cfAccessClientId: printer.cfAccessId ?? config.cfAccessClientId,
    cfAccessClientSecret: printer.cfAccessSecret ?? config.cfAccessClientSecret,
  };
  const client = new MoonrakerClient(moonrakerOpts);
  const moonrakerHttp = new MoonrakerHttp(moonrakerOpts);

  const health: HealthState = { klippyState: "unknown", wsConnected: false, lastEventAt: null };

  const onError = (err: unknown, context: string) => {
    Sentry.captureException(err);
    // eslint-disable-next-line no-console
    console.error(`[worker:${context}]`, err instanceof Error ? err.message || err.stack : err);
  };

  client.on("connected", () => {
    health.wsConnected = true;
    health.lastEventAt = new Date().toISOString();
    catchUp(printer.id, moonrakerHttp, spoolman).catch((err) => onError(err, "catch-up"));
  });
  client.on("disconnected", () => {
    health.wsConnected = false;
  });
  client.on("capabilities", (components: string[]) => {
    if (!components.includes("history")) {
      // eslint-disable-next-line no-console
      console.warn(
        "Moonraker sin componente 'history': se degrada a fallback por transición de estado (pendiente)",
      );
    }
  });
  client.on("status", () => {
    health.lastEventAt = new Date().toISOString();
  });
  client.on("historyFinished", (job: HistoryJob) => {
    finalizeJob(job, printer.id, spoolman).catch((err) => onError(err, "finalize-job"));
  });
  client.on("error", (err: Error & { code?: string }) => {
    Sentry.captureException(err);
    // err.message viene vacío en errores de socket crudos (ECONNREFUSED, etc.);
    // err.code/String(err) sí llevan el detalle real.
    // eslint-disable-next-line no-console
    console.error("[moonraker-client]", err.code ?? err.message ?? String(err));
  });

  new PrinterSync(printer.id, client, notify);

  startHttpServer(config.port, config.workerToken, moonrakerHttp, () => health);
  client.start();

  const shutdown = async () => {
    client.stop();
    await notify.disconnect();
    process.exit(0);
  };
  process.on("SIGINT", shutdown);
  process.on("SIGTERM", shutdown);
}

/**
 * Al (re)conectar, cierra cualquier trabajo que haya terminado mientras el
 * worker estuvo caído: el historial de Moonraker es la fuente de verdad, no
 * la memoria del proceso.
 */
async function catchUp(printerId: string, moonrakerHttp: MoonrakerHttp, spoolman: SpoolmanClient) {
  const pending = await prisma.printJob.findMany({
    where: { printerId, status: { in: ["PRINTING", "PAUSED"] } },
  });
  if (pending.length === 0) return;

  const history = await moonrakerHttp.fetchHistory(20);

  for (const printJob of pending) {
    const match = history.find((h) => h.filename === printJob.moonrakerFilename);
    if (match) await finalizeJob(match, printerId, spoolman);
  }
}

main().catch((err) => {
  Sentry.captureException(err);
  // eslint-disable-next-line no-console
  console.error("[worker] fallo fatal al iniciar:", err);
  process.exit(1);
});
