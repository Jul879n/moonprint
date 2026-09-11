import { stat } from "node:fs/promises";
import { parseDurationToSeconds } from "./duration";
import { extractRawThumbnails, selectAndDecodeThumbnail } from "./thumbnail";
import type { GcodeFilamentUsage, ParsedGcode } from "./types";
import { readWindow } from "./window";

const HEADER_BYTES_INITIAL = 2 * 1024 * 1024; // 2 MB
const HEADER_BYTES_MAX = 8 * 1024 * 1024; // 8 MB
const TAIL_BYTES = 256 * 1024; // 256 KB

/** Supuestos por defecto cuando el slicer no reporta el dato (PLA típico). */
const DEFAULT_DENSITY_G_CM3 = 1.24;
const DEFAULT_DIAMETER_MM = 1.75;

const SLICER_PATTERNS: Array<[RegExp, string]> = [
  [/OrcaSlicer/i, "OrcaSlicer"],
  [/SuperSlicer/i, "SuperSlicer"],
  [/PrusaSlicer/i, "PrusaSlicer"],
  [/Cura_SteamEngine/i, "Cura"],
];

const LAYER_COUNT_RES = [/;\s*total layer number:\s*(\d+)/i, /;LAYER_COUNT:(\d+)/i];

const EXCLUDE_OBJECT_RE = /^EXCLUDE_OBJECT_DEFINE\s+NAME=(\S+)/gm;

// --- PrusaSlicer / OrcaSlicer / SuperSlicer (resumen al final del archivo) ---
const TIME_RE = /;\s*estimated printing time \(normal mode\)\s*=\s*(.+)/i;
const FIL_G_RE = /;\s*filament used \[g\]\s*=\s*(.+)/i;
const FIL_MM_RE = /;\s*filament used \[mm\]\s*=\s*(.+)/i;
const DENSITY_RE = /;\s*filament_density\s*=\s*(.+)/i;
const DIAMETER_RE = /;\s*filament_diameter\s*=\s*(.+)/i;

// --- Cura (cabecera) ---
const CURA_TIME_RE = /;TIME:(\d+)/;
const CURA_FIL_RE = /;Filament used:\s*(.+)/i;

function splitNumberList(raw: string): number[] {
  return raw
    .split(",")
    .map((s) => s.trim())
    .filter((s) => s.length > 0)
    .map(Number)
    .filter((n) => Number.isFinite(n));
}

function gramsFromLengthMm(lengthMm: number, diameterMm: number, densityGCm3: number): number {
  const radiusMm = diameterMm / 2;
  const crossSectionMm2 = Math.PI * radiusMm * radiusMm;
  const volumeMm3 = lengthMm * crossSectionMm2;
  const volumeCm3 = volumeMm3 / 1000;
  return volumeCm3 * densityGCm3;
}

function detectSlicer(text: string): string | undefined {
  for (const [re, name] of SLICER_PATTERNS) {
    if (re.test(text)) return name;
  }
  return undefined;
}

function detectLayerCount(text: string): number | undefined {
  for (const re of LAYER_COUNT_RES) {
    const m = re.exec(text);
    if (m?.[1]) return Number(m[1]);
  }
  return undefined;
}

function detectObjectNames(text: string): string[] {
  const names: string[] = [];
  for (const m of text.matchAll(EXCLUDE_OBJECT_RE)) {
    if (m[1]) names.push(m[1]);
  }
  return names;
}

/** Filamento según el resumen de PrusaSlicer/OrcaSlicer/SuperSlicer (cola del archivo). */
function filamentsFromPrusaFamily(tail: string, warnings: string[]): GcodeFilamentUsage[] | null {
  const gMatch = FIL_G_RE.exec(tail);
  const mmMatch = FIL_MM_RE.exec(tail);
  if (!gMatch && !mmMatch) return null;

  if (gMatch?.[1]) {
    const grams = splitNumberList(gMatch[1]);
    const lengths = mmMatch?.[1] ? splitNumberList(mmMatch[1]) : [];
    return grams.map((g, i) => ({
      extruderIndex: i,
      grams: g,
      ...(lengths[i] !== undefined ? { lengthMm: lengths[i] } : {}),
    }));
  }

  // Solo hay longitud: derivar gramos con densidad/diámetro (propios o por defecto).
  const lengths = splitNumberList(mmMatch![1]!);
  const densityMatch = DENSITY_RE.exec(tail);
  const diameterMatch = DIAMETER_RE.exec(tail);
  const densities = densityMatch?.[1] ? splitNumberList(densityMatch[1]) : [];
  const diameters = diameterMatch?.[1] ? splitNumberList(diameterMatch[1]) : [];

  if (!densityMatch) {
    warnings.push(
      `Densidad de filamento no especificada; se asume ${DEFAULT_DENSITY_G_CM3} g/cm³ (PLA)`,
    );
  }
  if (!diameterMatch) {
    warnings.push(`Diámetro de filamento no especificado; se asume ${DEFAULT_DIAMETER_MM} mm`);
  }

  return lengths.map((lengthMm, i) => {
    const density = densities[i] ?? densities[0] ?? DEFAULT_DENSITY_G_CM3;
    const diameter = diameters[i] ?? diameters[0] ?? DEFAULT_DIAMETER_MM;
    return {
      extruderIndex: i,
      grams: gramsFromLengthMm(lengthMm, diameter, density),
      lengthMm,
    };
  });
}

/** Filamento según la cabecera de Cura: solo longitud en metros, sin densidad. */
function filamentsFromCura(header: string, warnings: string[]): GcodeFilamentUsage[] | null {
  const match = CURA_FIL_RE.exec(header);
  if (!match?.[1]) return null;

  warnings.push(
    `Cura no reporta densidad ni gramos; se asume ${DEFAULT_DENSITY_G_CM3} g/cm³ (PLA) y ${DEFAULT_DIAMETER_MM} mm de diámetro`,
  );

  const lengthsM = match[1]
    .split(",")
    .map((s) => s.trim())
    .map((s) => parseFloat(s)) // "2.821m" -> 2.821
    .filter((n) => Number.isFinite(n));

  return lengthsM.map((lengthM, i) => {
    const lengthMm = lengthM * 1000;
    return {
      extruderIndex: i,
      grams: gramsFromLengthMm(lengthMm, DEFAULT_DIAMETER_MM, DEFAULT_DENSITY_G_CM3),
      lengthMm,
    };
  });
}

function detectEstimatedSeconds(header: string, tail: string): number | undefined {
  const prusaMatch = TIME_RE.exec(tail);
  if (prusaMatch?.[1]) {
    const seconds = parseDurationToSeconds(prusaMatch[1]);
    if (seconds !== undefined) return seconds;
  }
  const curaMatch = CURA_TIME_RE.exec(header);
  if (curaMatch?.[1]) return Number(curaMatch[1]);
  return undefined;
}

async function readHeaderWithThumbnails(filePath: string, fileSize: number) {
  let windowBytes = Math.min(HEADER_BYTES_INITIAL, fileSize);
  let text = await readWindow(filePath, 0, windowBytes);
  let scan = extractRawThumbnails(text);

  while (scan.truncated && windowBytes < Math.min(HEADER_BYTES_MAX, fileSize)) {
    windowBytes = Math.min(windowBytes * 2, HEADER_BYTES_MAX, fileSize);
    text = await readWindow(filePath, 0, windowBytes);
    scan = extractRawThumbnails(text);
  }

  return { text, thumbnails: scan.thumbnails };
}

/**
 * Parser de G-code. Nunca lee el archivo completo: solo una ventana acotada
 * de la cabecera (con reintento si la miniatura no cupo) y otra de la cola,
 * donde los slicers escriben el resumen. Ver plan: "Parser de G-code".
 */
export async function parseGcode(filePath: string): Promise<ParsedGcode> {
  const { size } = await stat(filePath);
  const warnings: string[] = [];

  const { text: header, thumbnails: rawThumbnails } = await readHeaderWithThumbnails(
    filePath,
    size,
  );
  const tailStart = Math.max(0, size - TAIL_BYTES);
  const tail = await readWindow(filePath, tailStart, size);

  const slicer = detectSlicer(header);
  if (!slicer) warnings.push("No se pudo identificar el slicer de origen");

  const layerCount = detectLayerCount(header);
  const objectNames = detectObjectNames(header);
  const thumbnail = selectAndDecodeThumbnail(rawThumbnails, warnings);
  const estimatedSeconds = detectEstimatedSeconds(header, tail);
  if (estimatedSeconds === undefined) {
    warnings.push("No se pudo determinar el tiempo estimado de impresión");
  }

  const filaments =
    filamentsFromPrusaFamily(tail, warnings) ?? filamentsFromCura(header, warnings) ?? [];
  if (filaments.length === 0) {
    warnings.push("No se pudo determinar el consumo de filamento");
  }

  return {
    ...(slicer !== undefined ? { slicer } : {}),
    ...(estimatedSeconds !== undefined ? { estimatedSeconds } : {}),
    ...(layerCount !== undefined ? { layerCount } : {}),
    filaments,
    objectNames,
    thumbnail,
    warnings,
  };
}
