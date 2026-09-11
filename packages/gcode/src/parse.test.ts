import { fileURLToPath } from "node:url";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { parseGcode } from "./parse";

const FIXTURES = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "test", "fixtures");
const fixture = (name: string) => path.join(FIXTURES, name);

describe("parseGcode — OrcaSlicer", () => {
  it("extrae slicer, tiempo, gramos por extrusor, capas, objetos y la miniatura mayor", async () => {
    const result = await parseGcode(fixture("orcaslicer.gcode"));

    expect(result.slicer).toBe("OrcaSlicer");
    expect(result.estimatedSeconds).toBe(2 * 3600 + 5 * 60 + 30); // 2h 5m 30s
    expect(result.layerCount).toBe(42);
    expect(result.objectNames).toEqual(["Bracket_1", "Bracket_2"]);

    expect(result.filaments).toEqual([
      { extruderIndex: 0, grams: 13.65, lengthMm: 4567.89 },
      { extruderIndex: 1, grams: 3.68, lengthMm: 1234.56 },
    ]);

    // Dos miniaturas (220x220 y 32x32): se queda con la de mayor área.
    expect(result.thumbnail).not.toBeNull();
    expect(result.thumbnail?.width).toBe(220);
    expect(result.thumbnail?.height).toBe(220);
    expect(result.thumbnail?.png.subarray(0, 8)).toEqual(
      Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    );

    expect(result.warnings).toEqual([]);
  });
});

describe("parseGcode — PrusaSlicer", () => {
  it("deriva gramos desde milímetros usando densidad y diámetro explícitos del archivo", async () => {
    const result = await parseGcode(fixture("prusaslicer.gcode"));

    expect(result.slicer).toBe("PrusaSlicer");
    expect(result.estimatedSeconds).toBe(45 * 60 + 12); // 45m 12s
    expect(result.layerCount).toBe(18);
    expect(result.objectNames).toEqual(["Vase"]);

    expect(result.filaments).toHaveLength(1);
    expect(result.filaments[0]!.lengthMm).toBe(2210.4);
    expect(result.filaments[0]!.grams).toBeCloseTo(6.592627471169201, 9);

    expect(result.thumbnail?.width).toBe(300);
    expect(result.thumbnail?.height).toBe(300);

    // Densidad y diámetro venían explícitos en el archivo: no hay warnings de fallback.
    expect(result.warnings).toEqual([]);
  });
});

describe("parseGcode — Cura", () => {
  it("lee el formato de cabecera de Cura y asume densidad/diámetro por defecto", async () => {
    const result = await parseGcode(fixture("cura.gcode"));

    expect(result.slicer).toBe("Cura");
    expect(result.estimatedSeconds).toBe(7530); // ;TIME:7530
    expect(result.layerCount).toBe(64);
    expect(result.objectNames).toEqual([]);

    expect(result.filaments).toHaveLength(1);
    expect(result.filaments[0]!.lengthMm).toBeCloseTo(2821, 6); // 2.821m -> mm
    expect(result.filaments[0]!.grams).toBeCloseTo(8.413772211440605, 9);

    expect(result.thumbnail?.width).toBe(150);

    // Cura no reporta densidad ni gramos: un único warning explicando el supuesto.
    expect(result.warnings).toEqual([
      "Cura no reporta densidad ni gramos; se asume 1.24 g/cm³ (PLA) y 1.75 mm de diámetro",
    ]);
  });
});

describe("parseGcode — miniatura que no cabe en 600x600", () => {
  it("no selecciona ninguna miniatura y avisa, sin descartar el resto de los datos", async () => {
    const result = await parseGcode(fixture("only-oversized-thumbnail.gcode"));

    expect(result.slicer).toBe("SuperSlicer");
    expect(result.thumbnail).toBeNull();
    expect(result.estimatedSeconds).toBe(10);

    // Sin densidad ni diámetro explícitos: dos warnings de supuesto + uno de miniatura.
    expect(result.warnings).toContain("Ninguna miniatura cabe en 600x600 (se encontraron 1)");
    expect(result.warnings).toContain(
      "Densidad de filamento no especificada; se asume 1.24 g/cm³ (PLA)",
    );
    expect(result.warnings).toContain("Diámetro de filamento no especificado; se asume 1.75 mm");
    expect(result.warnings).toHaveLength(3);
  });
});

describe("parseGcode — archivo sin metadata", () => {
  it("nunca inventa valores: todo lo ausente queda en warnings", async () => {
    const result = await parseGcode(fixture("minimal-no-metadata.gcode"));

    expect(result.slicer).toBeUndefined();
    expect(result.estimatedSeconds).toBeUndefined();
    expect(result.layerCount).toBeUndefined();
    expect(result.objectNames).toEqual([]);
    expect(result.thumbnail).toBeNull();
    expect(result.filaments).toEqual([]);

    expect(result.warnings).toEqual([
      "No se pudo identificar el slicer de origen",
      "El archivo no incluye miniatura embebida",
      "No se pudo determinar el tiempo estimado de impresión",
      "No se pudo determinar el consumo de filamento",
    ]);
  });
});
