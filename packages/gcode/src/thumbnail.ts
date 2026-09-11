import type { GcodeThumbnail } from "./types";

const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const MAX_THUMBNAIL_BYTES = 2 * 1024 * 1024; // 2 MB
const MAX_DIMENSION = 600;

interface RawThumbnail {
  width: number;
  height: number;
  base64: string;
  /** true si el bloque venía marcado como JPG/QOI (se ignora, no se decodifica). */
  unsupportedFormat: boolean;
}

const BEGIN_RE = /^;\s*thumbnail(_QOI|_JPG)?\s+begin\s+(\d+)x(\d+)\s+\d+\s*$/i;
const END_RE = /^;\s*thumbnail(_QOI|_JPG)?\s+end\s*$/i;

export interface RawThumbnailScan {
  thumbnails: RawThumbnail[];
  /** true si un bloque empezó pero la ventana leída se acabó antes de "thumbnail end". */
  truncated: boolean;
}

/** Extrae todos los bloques `; thumbnail begin WxH bytes` … `; thumbnail end` de un texto. */
export function extractRawThumbnails(headerText: string): RawThumbnailScan {
  const lines = headerText.split(/\r?\n/);
  const result: RawThumbnail[] = [];
  let truncated = false;

  let i = 0;
  while (i < lines.length) {
    const line = lines[i] ?? "";
    const begin = BEGIN_RE.exec(line);
    if (!begin) {
      i++;
      continue;
    }
    const unsupportedFormat = Boolean(begin[1]);
    const width = Number(begin[2]);
    const height = Number(begin[3]);
    const b64Parts: string[] = [];
    i++;
    while (i < lines.length && !END_RE.test(lines[i] ?? "")) {
      const content = (lines[i] ?? "").replace(/^;\s?/, "").trim();
      if (content) b64Parts.push(content);
      i++;
    }
    if (i < lines.length) {
      // Encontramos la línea "end": bloque completo.
      result.push({ width, height, base64: b64Parts.join(""), unsupportedFormat });
    } else {
      // Se acabó la ventana sin encontrar "end": puede que haya más en el archivo.
      truncated = true;
    }
    i++;
  }

  return { thumbnails: result, truncated };
}

/**
 * Elige la miniatura de mayor área dentro de MAX_DIMENSION x MAX_DIMENSION,
 * decodifica y valida la firma PNG. Nunca inventa una miniatura: si ninguna
 * candidata es válida, devuelve null y dependerá de `warnings` avisarlo.
 */
export function selectAndDecodeThumbnail(
  raw: RawThumbnail[],
  warnings: string[],
): GcodeThumbnail | null {
  const candidates = raw.filter((t) => {
    if (t.unsupportedFormat) {
      warnings.push(`Miniatura ${t.width}x${t.height} en formato no PNG (ignorada)`);
      return false;
    }
    if (t.width > MAX_DIMENSION || t.height > MAX_DIMENSION) return false;
    return true;
  });

  if (candidates.length === 0) {
    if (raw.length > 0) {
      warnings.push(
        `Ninguna miniatura cabe en ${MAX_DIMENSION}x${MAX_DIMENSION} (se encontraron ${raw.length})`,
      );
    } else {
      warnings.push("El archivo no incluye miniatura embebida");
    }
    return null;
  }

  candidates.sort((a, b) => b.width * b.height - a.width * a.height);
  const best = candidates[0]!;

  let png: Buffer;
  try {
    png = Buffer.from(best.base64, "base64");
  } catch {
    warnings.push("La miniatura no se pudo decodificar como base64");
    return null;
  }

  if (png.length > MAX_THUMBNAIL_BYTES) {
    warnings.push(`Miniatura descartada por tamaño (${png.length} bytes > límite)`);
    return null;
  }

  if (!png.subarray(0, 8).equals(PNG_SIGNATURE)) {
    warnings.push("La miniatura decodificada no tiene firma PNG válida");
    return null;
  }

  return { width: best.width, height: best.height, png };
}
