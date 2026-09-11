/**
 * Varianza real vs. estimado. La razón se guarda como fracción (0.12 = +12 %)
 * para que `Intl.NumberFormat` con `style: "percent"` la formatee sin que
 * nadie tenga que multiplicar por 100 a mano (y sin redondear dos veces).
 */
export interface Variance {
  estimate: number;
  actual: number;
  delta: number;
  /** null cuando el estimado es 0: el porcentaje no está definido. */
  ratio: number | null;
}

export function variance(estimate: number, actual: number): Variance {
  const delta = actual - estimate;
  return { estimate, actual, delta, ratio: estimate === 0 ? null : delta / estimate };
}

/** Promedio simple de las razones definidas; null si ninguna lo está. */
export function meanRatio(variances: Variance[]): number | null {
  const ratios = variances.map((v) => v.ratio).filter((r): r is number => r !== null);
  if (ratios.length === 0) return null;
  return ratios.reduce((sum, r) => sum + r, 0) / ratios.length;
}
