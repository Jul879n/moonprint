/**
 * Parsea duraciones de slicers: "2h 5m 30s", "1d 3h 34m", "45m 12s", "38s".
 * PrusaSlicer/OrcaSlicer usan este formato en el resumen final del archivo.
 */
const DURATION_RE = /(?:(\d+)d\s*)?(?:(\d+)h\s*)?(?:(\d+)m\s*)?(?:(\d+)s)?/;

export function parseDurationToSeconds(text: string): number | undefined {
  const match = DURATION_RE.exec(text.trim());
  if (!match) return undefined;
  const [, d, h, m, s] = match;
  if (!d && !h && !m && !s) return undefined;
  const days = Number(d ?? 0);
  const hours = Number(h ?? 0);
  const minutes = Number(m ?? 0);
  const seconds = Number(s ?? 0);
  return days * 86400 + hours * 3600 + minutes * 60 + seconds;
}
