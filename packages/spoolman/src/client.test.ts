import { afterEach, describe, expect, it, vi } from "vitest";
import { SpoolmanClient } from "./client";

const fixtureSpool = {
  id: 1,
  filament: {
    id: 10,
    name: "PLA Negro",
    material: "PLA",
    price: 12000,
    weight: 1000,
    density: 1.24,
    diameter: 1.75,
    color_hex: "000000",
  },
  remaining_weight: 850,
  used_weight: 150,
  archived: false,
};

describe("SpoolmanClient", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("valida la respuesta real de Spoolman con zod", async () => {
    const fetchMock = vi.fn(async () => new Response(JSON.stringify(fixtureSpool), { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);

    const client = new SpoolmanClient("http://spoolman:7912");
    const spool = await client.getSpool(1);

    expect(spool.remaining_weight).toBe(850);
    expect(spool.filament.price).toBe(12000);
  });

  it("lanza un error real (no silencioso) cuando Spoolman responde con fallo", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response("boom", { status: 500 })),
    );

    const client = new SpoolmanClient("http://spoolman:7912");
    await expect(client.getSpool(1)).rejects.toThrow(/500/);
  });

  it("rechaza una respuesta que no cumple el esquema en vez de dejarla pasar", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response(JSON.stringify({ id: "no-es-numero" }), { status: 200 })),
    );

    const client = new SpoolmanClient("http://spoolman:7912");
    await expect(client.getSpool(1)).rejects.toThrow();
  });
});
