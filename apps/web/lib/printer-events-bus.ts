import { Client } from "pg";

type Listener = (payload: string) => void;

/**
 * Un único cliente Postgres `LISTEN app3d_events` por proceso, con fan-out en
 * memoria a cada pestaña conectada — nunca una conexión Postgres por
 * pestaña SSE (ver plan: riesgo "una conexión Postgres por cliente agota
 * el pool"). Se conecta perezosamente en el primer suscriptor.
 */
class PrinterEventsBus {
  private client: Client | null = null;
  private connecting: Promise<void> | null = null;
  private readonly listeners = new Set<Listener>();

  async subscribe(listener: Listener): Promise<() => void> {
    this.listeners.add(listener);
    await this.ensureConnected();
    return () => {
      this.listeners.delete(listener);
    };
  }

  private async ensureConnected(): Promise<void> {
    if (this.client) return;
    if (this.connecting) return this.connecting;

    this.connecting = (async () => {
      const client = new Client({ connectionString: process.env.DATABASE_URL });
      await client.connect();
      await client.query("LISTEN app3d_events");
      client.on("notification", (msg) => {
        if (msg.payload) this.broadcast(msg.payload);
      });
      client.on("error", (err) => {
        console.error("[printer-events-bus] conexión perdida, se reintenta en el próximo suscriptor", err);
        this.client = null;
        this.connecting = null;
      });
      this.client = client;
    })();

    try {
      await this.connecting;
    } finally {
      this.connecting = null;
    }
  }

  private broadcast(payload: string): void {
    for (const listener of this.listeners) listener(payload);
  }
}

export const printerEventsBus = new PrinterEventsBus();
