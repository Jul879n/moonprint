import { Client } from "pg";
import type { PrinterEvent } from "@app3d/shared";

/**
 * Un solo cliente pg dedicado a NOTIFY (no el pool de Prisma: NOTIFY no
 * necesita transacciones ni pooling, y así no compite por conexiones).
 */
export class NotifyClient {
  private client: Client | null = null;

  constructor(private readonly connectionString: string) {}

  async connect(): Promise<void> {
    this.client = new Client({ connectionString: this.connectionString });
    await this.client.connect();
  }

  async notifyPrinterEvent(event: PrinterEvent): Promise<void> {
    if (!this.client) throw new Error("NotifyClient no conectado");
    // pg_notify soporta hasta 8000 bytes; el payload es siempre un delta chico.
    await this.client.query("SELECT pg_notify($1, $2)", ["app3d_events", JSON.stringify(event)]);
  }

  async disconnect(): Promise<void> {
    await this.client?.end();
    this.client = null;
  }
}
