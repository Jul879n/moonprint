/**
 * Conversión gramos -> mm (inversa de `gramsFromLengthMm` en packages/gcode/src/parse.ts,
 * función interna no exportada por ese paquete). Mismos supuestos por defecto (PLA).
 */
const DEFAULT_DENSITY_G_CM3 = 1.24;
const DEFAULT_DIAMETER_MM = 1.75;

export function mmFromGrams(
  grams: number,
  diameterMm = DEFAULT_DIAMETER_MM,
  densityGCm3 = DEFAULT_DENSITY_G_CM3,
): number {
  const crossSectionMm2 = Math.PI * (diameterMm / 2) ** 2;
  return ((grams / densityGCm3) * 1000) / crossSectionMm2;
}

export function totalFilamentMm(filaments: { grams: number; lengthMm?: number }[]): number {
  return filaments.reduce((sum, f) => sum + (f.lengthMm ?? mmFromGrams(f.grams)), 0);
}
