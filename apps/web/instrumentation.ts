/**
 * Hook de arranque de Next (estable desde Next 15, sin flag experimental).
 * Solo inicializa Sentry en el runtime Node del servidor — nunca en edge ni
 * en el navegador, así el SDK no entra al bundle del cliente.
 * Apunta a la instancia de GlitchTip del usuario (protocolo compatible con
 * Sentry): basta con SENTRY_DSN en el .env.
 */
export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs" && process.env.SENTRY_DSN) {
    const Sentry = await import("@sentry/nextjs");
    Sentry.init({
      dsn: process.env.SENTRY_DSN,
      environment: process.env.NODE_ENV ?? "development",
    });
  }
}

/** Reporta errores no capturados de Server Components/Actions/Route Handlers. */
export async function onRequestError(error: unknown) {
  if (process.env.SENTRY_DSN) {
    const Sentry = await import("@sentry/nextjs");
    Sentry.captureException(error);
  }
}
