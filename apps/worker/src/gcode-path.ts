import path from "node:path";

/**
 * Mismo volumen que `apps/web/lib/gcode-storage.ts` (GCODE_STORAGE_DIR
 * montado en ambos servicios) — el worker solo lee, nunca escribe aquí.
 */
export function gcodeAbsolutePath(storageKey: string): string {
  const dir = process.env.GCODE_STORAGE_DIR;
  if (!dir) throw new Error("GCODE_STORAGE_DIR no está definida");
  return path.join(path.resolve(dir), storageKey);
}
