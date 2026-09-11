import { openAsBlob } from "node:fs";
import { basename } from "node:path";

export interface MoonrakerHttpOptions {
  url: string;
  apiKey?: string | undefined;
  cfAccessClientId?: string | undefined;
  cfAccessClientSecret?: string | undefined;
}

/**
 * Llamadas HTTP planas a Moonraker (subir archivo, control de impresión).
 * Separado de `MoonrakerClient` (JSON-RPC sobre WebSocket): Moonraker expone
 * ambos protocolos contra el mismo servidor para cosas distintas.
 */
export class MoonrakerHttp {
  constructor(private readonly opts: MoonrakerHttpOptions) {}

  private headers(): Record<string, string> {
    const headers: Record<string, string> = {};
    if (this.opts.cfAccessClientId) headers["CF-Access-Client-Id"] = this.opts.cfAccessClientId;
    if (this.opts.cfAccessClientSecret) {
      headers["CF-Access-Client-Secret"] = this.opts.cfAccessClientSecret;
    }
    if (this.opts.apiKey) headers["X-Api-Key"] = this.opts.apiKey;
    return headers;
  }

  private async request(path: string, init?: RequestInit): Promise<unknown> {
    const res = await fetch(`${this.opts.url.replace(/\/$/, "")}${path}`, {
      ...init,
      headers: { ...this.headers(), ...init?.headers },
    });
    if (!res.ok) {
      throw new Error(`Moonraker ${path} → ${res.status}: ${await res.text()}`);
    }
    return res.json();
  }

  /**
   * Sube un G-code ya guardado en disco (mismo volumen que apps/web).
   * `openAsBlob` (stdlib) respalda el Blob en el archivo real — nunca lo
   * carga completo en memoria, igual que el resto del pipeline de G-code.
   */
  async uploadGcode(absolutePath: string, filename = basename(absolutePath)): Promise<void> {
    const form = new FormData();
    const blob = await openAsBlob(absolutePath);
    form.set("file", blob, filename);
    form.set("root", "gcodes");
    await this.request("/server/files/upload", { method: "POST", body: form });
  }

  async startPrint(filename: string): Promise<void> {
    await this.request(`/printer/print/start?filename=${encodeURIComponent(filename)}`, {
      method: "POST",
    });
  }

  async pause(): Promise<void> {
    await this.request("/printer/print/pause", { method: "POST" });
  }

  async resume(): Promise<void> {
    await this.request("/printer/print/resume", { method: "POST" });
  }

  async cancel(): Promise<void> {
    await this.request("/printer/print/cancel", { method: "POST" });
  }

  async emergencyStop(): Promise<void> {
    await this.request("/printer/emergency_stop", { method: "POST" });
  }

  /** Para el catch-up al reconectar: el historial de Moonraker es la fuente de verdad. */
  async fetchHistory(limit: number): Promise<import("./moonraker-client").HistoryJob[]> {
    const body = (await this.request(`/server/history/list?limit=${limit}`, {
      method: "GET",
    })) as { result: { jobs: import("./moonraker-client").HistoryJob[] } };
    return body.result.jobs;
  }
}
