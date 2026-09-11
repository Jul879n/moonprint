import {
  spoolmanFilament,
  spoolmanFilamentList,
  spoolmanSpool,
  spoolmanSpoolList,
  spoolmanVendor,
  spoolmanVendorList,
  type SpoolmanFilament,
  type SpoolmanSpool,
  type SpoolmanVendor,
} from "./schemas";

export interface CreateVendorInput {
  name: string;
}

export interface CreateFilamentInput {
  name: string;
  vendor_id: number;
  material: string;
  price: number;
  density: number;
  diameter: number;
  weight: number;
  color_hex?: string;
}

export interface CreateSpoolInput {
  filament_id: number;
  initial_weight: number;
}

/**
 * Cliente tipado de la API v1 de Spoolman. Toda respuesta se valida con zod
 * en el borde: nada entra al dominio sin validar. Spoolman corre sin puerto
 * publicado en producción, solo alcanzable en la red interna de Docker — su
 * interfaz web nunca se usa; toda la gestión ocurre en pantallas propias (F3).
 */
export class SpoolmanClient {
  constructor(private readonly baseUrl: string) {}

  private async request<T>(path: string, init?: RequestInit): Promise<T> {
    const res = await fetch(`${this.baseUrl}${path}`, {
      ...init,
      headers: { "content-type": "application/json", ...init?.headers },
    });
    if (!res.ok) {
      throw new Error(`Spoolman ${path} → ${res.status}: ${await res.text()}`);
    }
    if (res.status === 204) return undefined as T;
    return res.json() as Promise<T>;
  }

  // --- Proveedores ---
  async listVendors(): Promise<SpoolmanVendor[]> {
    return spoolmanVendorList.parse(await this.request<unknown>("/api/v1/vendor"));
  }

  async createVendor(input: CreateVendorInput): Promise<SpoolmanVendor> {
    const raw = await this.request<unknown>("/api/v1/vendor", {
      method: "POST",
      body: JSON.stringify(input),
    });
    return spoolmanVendor.parse(raw);
  }

  async updateVendor(id: number, input: CreateVendorInput): Promise<SpoolmanVendor> {
    const raw = await this.request<unknown>(`/api/v1/vendor/${id}`, {
      method: "PATCH",
      body: JSON.stringify(input),
    });
    return spoolmanVendor.parse(raw);
  }

  /** Spoolman rechaza el borrado si el proveedor está referenciado; el error se propaga tal cual. */
  async deleteVendor(id: number): Promise<void> {
    await this.request<void>(`/api/v1/vendor/${id}`, { method: "DELETE" });
  }

  // --- Filamentos (specs de material) ---
  async listFilaments(): Promise<SpoolmanFilament[]> {
    return spoolmanFilamentList.parse(await this.request<unknown>("/api/v1/filament"));
  }

  async createFilament(input: CreateFilamentInput): Promise<SpoolmanFilament> {
    const raw = await this.request<unknown>("/api/v1/filament", {
      method: "POST",
      body: JSON.stringify(input),
    });
    return spoolmanFilament.parse(raw);
  }

  async updateFilament(id: number, input: CreateFilamentInput): Promise<SpoolmanFilament> {
    const raw = await this.request<unknown>(`/api/v1/filament/${id}`, {
      method: "PATCH",
      body: JSON.stringify(input),
    });
    return spoolmanFilament.parse(raw);
  }

  /** Spoolman responde 403 si una bobina real usa este filamento; el error se propaga tal cual. */
  async deleteFilament(id: number): Promise<void> {
    await this.request<void>(`/api/v1/filament/${id}`, { method: "DELETE" });
  }

  // --- Bobinas físicas ---
  async listSpools(): Promise<SpoolmanSpool[]> {
    const raw = await this.request<unknown>("/api/v1/spool");
    return spoolmanSpoolList.parse(raw);
  }

  async getSpool(id: number): Promise<SpoolmanSpool> {
    const raw = await this.request<unknown>(`/api/v1/spool/${id}`);
    return spoolmanSpool.parse(raw);
  }

  async createSpool(input: CreateSpoolInput): Promise<SpoolmanSpool> {
    const raw = await this.request<unknown>("/api/v1/spool", {
      method: "POST",
      body: JSON.stringify(input),
    });
    return spoolmanSpool.parse(raw);
  }

  /** Descuenta gramos de una bobina. Único punto de escritura de consumo: el worker. */
  async useSpool(id: number, grams: number): Promise<SpoolmanSpool> {
    const raw = await this.request<unknown>(`/api/v1/spool/${id}/use`, {
      method: "PUT",
      body: JSON.stringify({ use_weight: grams }),
    });
    return spoolmanSpool.parse(raw);
  }

  /** Archiva en vez de borrar: conserva el historial de una bobina agotada. */
  async archiveSpool(id: number): Promise<SpoolmanSpool> {
    const raw = await this.request<unknown>(`/api/v1/spool/${id}`, {
      method: "PATCH",
      body: JSON.stringify({ archived: true }),
    });
    return spoolmanSpool.parse(raw);
  }

  /** Borrado real: solo para una bobina creada por error, sin consumos registrados. */
  async deleteSpool(id: number): Promise<void> {
    await this.request<void>(`/api/v1/spool/${id}`, { method: "DELETE" });
  }
}
