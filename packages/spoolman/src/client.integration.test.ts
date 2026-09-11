import { afterEach, describe, expect, it } from "vitest";
import { SpoolmanClient } from "./client.js";

/**
 * Contra un Spoolman real (docker-compose.dev.yml / servicio de CI), no un
 * mock. Se salta si SPOOLMAN_URL no está definida (p.ej. al correr solo
 * `pnpm test` sin `pnpm dev:db`).
 *
 * Limpia lo que crea: esta instancia se comparte con la UI en desarrollo,
 * así que dejar basura aquí contamina lo que se ve al probar manualmente.
 */
const url = process.env.SPOOLMAN_URL;
const describeIfAvailable = url ? describe : describe.skip;

let createdIds: { spoolId?: number; filamentId?: number; vendorId?: number } = {};

describeIfAvailable("SpoolmanClient — integración real", () => {
  const client = new SpoolmanClient(url ?? "");

  afterEach(async () => {
    if (createdIds.spoolId) await fetch(`${url}/api/v1/spool/${createdIds.spoolId}`, { method: "DELETE" });
    if (createdIds.filamentId)
      await fetch(`${url}/api/v1/filament/${createdIds.filamentId}`, { method: "DELETE" });
    if (createdIds.vendorId) await fetch(`${url}/api/v1/vendor/${createdIds.vendorId}`, { method: "DELETE" });
    createdIds = {};
  });

  it("lista, obtiene y descuenta una bobina real de Spoolman", async () => {
    const vendorRes = await fetch(`${url}/api/v1/vendor`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ name: `test-vendor-${Date.now()}` }),
    });
    const vendor = await vendorRes.json();
    createdIds.vendorId = vendor.id;

    const filamentRes = await fetch(`${url}/api/v1/filament`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        name: "test-filament",
        material: "PLA",
        price: 10000,
        density: 1.24,
        diameter: 1.75,
        weight: 1000,
        vendor_id: vendor.id,
      }),
    });
    const filament = await filamentRes.json();
    createdIds.filamentId = filament.id;

    const spoolRes = await fetch(`${url}/api/v1/spool`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ filament_id: filament.id, initial_weight: 1000 }),
    });
    const createdSpool = await spoolRes.json();
    createdIds.spoolId = createdSpool.id;

    const fetched = await client.getSpool(createdSpool.id);
    expect(fetched.remaining_weight).toBe(1000);
    expect(fetched.filament.price).toBe(10000);

    const afterUse = await client.useSpool(createdSpool.id, 42);
    expect(afterUse.remaining_weight).toBe(958);
    expect(afterUse.used_weight).toBe(42);

    const list = await client.listSpools();
    expect(list.some((s) => s.id === createdSpool.id)).toBe(true);
  });
});
