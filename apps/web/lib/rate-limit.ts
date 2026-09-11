const buckets = new Map<string, { count: number; resetAt: number }>();

/**
 * Limitador en memoria, un solo proceso (suficiente para una app en un VPS).
 * Ventana fija simple: no necesita Redis para el volumen de esta app.
 */
export function isRateLimited(key: string, limit: number, windowMs: number): boolean {
  const now = Date.now();
  const bucket = buckets.get(key);
  if (!bucket || bucket.resetAt < now) {
    buckets.set(key, { count: 1, resetAt: now + windowMs });
    return false;
  }
  bucket.count += 1;
  return bucket.count > limit;
}
