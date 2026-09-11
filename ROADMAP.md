# Roadmap — moonprint

Plan detallado, decisiones cerradas y avance real del proyecto. Este documento se actualiza en cada fase; el historial de decisiones vive en los mensajes de commit.

---

## Contexto

Gestión de una **Creality Ender 3 V3 KE** (una sola impresora): operarla y vigilarla desde cualquier lugar, calcular costos reales por pieza, controlar inventario de filamento, y atender clientes ocasionales con cola de impresión.

La idea original era "mezclar" dos proyectos de terceros — **filaops** (BLB3DPrinting, ERP completo pero telemetría en vivo capada tras pago PRO, licencia BSL) y **3dmrp** (MKloberg, telemetría Moonraker real pero **sin licencia** → sin permiso legal para derivar código). Se descartó el merge: son complementarios, no mezclables, y 3dmrp bloquea legalmente cualquier derivación en un proyecto que se va a publicar.

**Resultado**: aplicación nueva. De ambos se toma el *modelo mental* (qué entidades, qué fórmulas), nunca el código — todo derivado de la documentación oficial de Moonraker, Spoolman y los specs de los slicers.

---

## Decisiones cerradas

- **Stack**: Next.js 16 (App Router) + TypeScript · shadcn/ui (`base-nova`/Base UI) + Tailwind 4 con tema propio · PostgreSQL 18 + Prisma 7 · worker Node separado para el WebSocket a Moonraker · **Spoolman como almacén de inventario** (nunca expuesto directo — solo vía pantallas propias).
- **Gestor de paquetes**: pnpm, por `pnpm deploy --filter` (imágenes Docker sin arrastrar el monorepo) y por bloquear dependencias fantasma.
- **Interfaz**: escritorio y móvil tratados por igual · tema claro/oscuro/sistema · base visual shadcn `dashboard-01` · **Combobox con búsqueda preferido sobre `Select`** siempre que sea razonable.
- **Idioma**: todas las rutas, nombres de archivo, funciones y variables **en inglés**; la interfaz visible para el usuario, en español.
- **Despliegue**: tres ambientes (ver abajo), producción pensada para el VPS Oracle ARM del usuario, gestionable desde Coolify o Dockge.
- **Red hacia la impresora**: Moonraker en casa, VPS no la alcanza directo → `cloudflared` corriendo en la propia KE, túnel Cloudflare dedicado, protegido con Cloudflare Access + service token. Mientras no exista la impresora física, todo se desarrolla contra un simulador.
- **Repo**: [github.com/Jul879n/moonprint](https://github.com/Jul879n/moonprint), privado por ahora, público más adelante (licencia a definir al abrir).
- **Alcance v1** (congelado): impresora en vivo + cola · costeo en CLP · inventario vía Spoolman · clientes y pedidos · parsing de G-code (miniatura, tiempo, gramos, objetos) · acceso interno + link público por pedido.
- **Fuera de v1**: NFC, multi-impresora, facturación electrónica, app móvil nativa.

### Versiones fijadas (exactas, sin `^`/`~`)

| Componente | Versión | Nota |
|---|---|---|
| Node | 24.21.0 LTS "Krypton" | `node:24-bookworm-slim`, nunca alpine (motores de Prisma) |
| pnpm | 12.3.4 | vía `corepack enable` |
| Next.js | 16.3.4 | App Router, `output: "standalone"` para producción |
| React / React DOM | 19.3.0 | |
| TypeScript | 7.0.2 en paquetes puros · **6.0.3 en `apps/web`** | `typescript-eslint` aún no soporta TS 7 |
| Tailwind CSS | 4.3.3 | CSS-first, tokens propios |
| shadcn (CLI) | 4.21.0 | preset `base-nova` / Base UI |
| Prisma / @prisma/client | 7.10.0 | driver adapters obligatorios (`@prisma/adapter-pg`), `url` ya no va en el schema |
| PostgreSQL | 18.6 | `postgres:18-trixie`; monta en `/var/lib/postgresql`, no `.../data` |
| Spoolman | `ghcr.io/donkie/spoolman` fijado por digest | MIT, sin puerto publicado |
| ESLint | 10.10.0 en paquetes puros · **9.39.5 en `apps/web`** | `eslint-plugin-react` rompe con la API de contexto de ESLint 10 |
| Zod / Vitest / Playwright | 4.6.2 / 5.0.0 / 1.63.0 | |

---

## Avance por fase

### ✅ F0 — Andamiaje (completa)
- Monorepo pnpm workspaces: `apps/{web,worker,moonraker-sim}` + `packages/{db,gcode,costing,spoolman,shared}`.
- `tsconfig.base.json` en `module: ESNext` / `moduleResolution: Bundler` (no `NodeNext`: Turbopack no remapea `.js`→`.ts` de paquetes del workspace consumidos como fuente).
- Esquema Prisma completo (impresora, filamento, catálogo, cola/trabajos, clientes/pedidos, costeo), migrado contra Postgres real.
- Next 16 + Tailwind 4 + shadcn `dashboard-01`, tema claro/oscuro/sistema, tipografía Roboto (se corrigió un bug real: `--font-sans` circular en `globals.css`).
- CI en GitHub Actions con Postgres y Spoolman como servicios reales.
- Prueba de humo completa del stack (typecheck/lint/test/build) verde.

### ✅ F1 — Parser de G-code (completa)
- `packages/gcode`: lectura por ventanas acotadas (cabecera 2→8 MB, cola 256 KB), nunca el archivo completo.
- Soporta OrcaSlicer, PrusaSlicer, SuperSlicer y Cura. Extrae miniatura PNG (validada, máx. 2 MB, mayor área ≤600×600), tiempo estimado, gramos por extrusor (directo o derivado de mm+densidad+diámetro con warning explícito), capas, objetos excluidos.
- 6 tests reales con fixtures por slicer + un test que genera y parsea un **archivo real de 300 MB** verificando que el heap crece menos de 50 MB.
- Nunca inventa valores ausentes: todo queda en `warnings[]`.

### ✅ F2 — Costeo (completa)
- `packages/costing/src/compute.ts`: función pura, fórmula completa en CLP (filamento, energía, amortización de máquina, mano de obra, riesgo de fallo, gastos generales, margen, IVA), un solo redondeo final por campo.
- `packages/db/src/costing-profile.ts`: perfil con valores semilla para una Ender 3 V3 KE.
- Página `/costing`: calculadora en vivo + formulario del perfil persistido vía Server Action. Verificado en el navegador con cifras exactas y persistencia real.

### ✅ F3 — Datos maestros (completa)
- CRUD real: `/customers`, `/items` (Server Actions + zod + diálogos).
- `/filament`: pantallas propias sobre Spoolman real (proveedores, filamentos, bobinas con barra de gramos restantes). `packages/spoolman` extendido con create/list/archive/delete, validación zod en el borde.
- `/orders`: subida de G-code en **streaming real** (`api/gcode/route.ts`, nunca `request.formData()`, dedupe por sha256, miniatura servida por `api/gcode/thumbnail/[sha]`) que cotiza sola contra el perfil por defecto y el precio real de la bobina elegida; líneas manuales también soportadas.
- `/labels`: diseñador de etiquetas con QR (`qrcode`), tamaños de impresión predefinidos, persistidos en `localStorage`.
- Componente reutilizable `combobox-field.tsx` (Base UI Combobox con búsqueda).
- **Tres ambientes formalizados**:
  - `docker-compose.dev.yml` — host + Docker, puertos en `127.0.0.1`.
  - `docker-compose.test.yml` — efímero y aislado (`pnpm test:integration`), nunca contamina los datos de dev.
  - `docker-compose.yml` + `Dockerfile.web` — producción, contenedores puros, sin puertos publicados, **validado con `docker build` real** contra un digest fijo de Spoolman.
- Todas las rutas y nombres de código en inglés; interfaz visible en español.

**Bugs reales encontrados y corregidos en el camino** (F0–F3): `color_hex` de Spoolman puede venir ausente y no `null`; un test de integración sin limpieza contaminaba los datos de desarrollo; `moduleResolution: NodeNext` incompatible con Turbopack; Prisma `Decimal` no cruza el borde Server→Client Component sin serializar; `.env.example` con claves duplicadas habría hecho que producción usara silenciosamente valores de dev (detectado por el propio proceso de verificación).

---

### ✅ F4 — Simulador + worker + telemetría en vivo (completa)
- `apps/moonraker-sim`: JSON-RPC 2.0 sobre WebSocket + HTTP (handshake, `subscribe`/`query`, upload real con `@app3d/gcode`, historial), máquina de estados con temperaturas simuladas y 9 escenarios (`happy`, `pause_resume`, `cancel_midway`, `klippy_shutdown`, `thermal_error`, `ws_drop`, `duplicate_history`, `slow_finish`, `offline`). 6 tests reales.
- `apps/worker`: `MoonrakerClient` (reconexión con backoff+jitter, sin idempotencia propia — eso vive en la capa de finalización para no invalidar el escenario `duplicate_history`), `PrinterSync` (throttle 1/s salvo cambios de estado), `NotifyClient` (`pg_notify`). 4 tests reales contra el simulador real (handshake, desconexión, `ws_drop` a mitad de trabajo real, `offline`).
- `apps/web`: `/api/events` (SSE, un solo `LISTEN` por proceso con fan-out), `/api/printer/snapshot`, `usePrinterStream`, `PrinterStatusCard` en el dashboard.
- Sidebar compartido vía `app/(app)/layout.tsx` (bug real corregido: cada página vivía aislada, sin navegación).
- Errores reportados a GlitchTip (protocolo Sentry) desde el worker y desde Next (`instrumentation.ts`, `@sentry/nextjs`) — `SENTRY_DSN` vacío = desactivado.
- **Verificado real**: impresión real subida al simulador → dashboard muestra "Imprimiendo" con progreso y temperaturas en vivo sin recargar la página; simulador muerto → "Sin conexión" propagado por SSE; revivido → el worker reconecta solo (backoff exponencial visible en los logs) y el dashboard vuelve a "Lista".

### ✅ F5 — Cola y ciclo de vida (completa)
- `/queue`: encolar desde una línea de pedido (bobina + prioridad, cotización congelada en un `CostSnapshot(ESTIMATE)`), subir/pausar/reanudar/cancelar reales vía `apps/worker` (`MoonrakerHttp`, subida con `openAsBlob` — nunca carga el archivo completo en memoria), reordenar prioridad.
- `finalizeJob`: transacción atómica — ledger (`FilamentConsumption`, único punto de idempotencia real vía `@@unique([printJobId, reason])`) → `CostSnapshot(ACTUAL)` con el mismo perfil congelado que la estimación → avance automático del pedido a `READY` cuando todas sus líneas terminan. El descuento en Spoolman ocurre **fuera** de la transacción y solo si el ledger se escribió por primera vez (nunca dos veces frente a un evento duplicado).
- Catch-up al reconectar: compara trabajos `PRINTING`/`PAUSED` contra `/server/history/list` real.
- Bus web→worker: `POST /commands/*` con `Authorization: Bearer WORKER_TOKEN`, consolidado en el mismo servidor HTTP que expone `/healthz`.
- **Verificado real de punta a punta** (simulador con `SIM_SPEED=6000`): encolar → subir G-code real → imprimir → `PrintJob` COMPLETED (17.3 g reales, casi exacto a la estimación) → ledger escrito → Spoolman descontado de verdad (1000 g → 982.7 g) → pedido avanzado solo a `READY`.

**Bugs reales encontrados y corregidos**: `GCODE_STORAGE_DIR` relativo resolvía a carpetas físicas distintas para `web` y `worker` (procesos con `cwd` diferente) — ahora debe ser ruta absoluta en dev; un fallo de subida dejaba el trabajo trabado en `UPLOADING` sin poder reintentar — ahora hace rollback a `QUEUED` con `failureReason`; `SpoolmanFilament` no validaba `diameter` (la API real sí lo entrega) — lo necesitábamos para convertir mm→gramos en la finalización.

### ✅ F6 — Acceso público + notificaciones (completa)
- `apps/web/lib/public-token.ts`: token de 256 bits generado con `crypto.randomBytes`, solo se persiste su hash (SHA-256); `apps/web/lib/rate-limit.ts` para limitar intentos por IP.
- `app/(app)/orders/[id]/public-link-panel.tsx` y `actions.ts` (`generatePublicLink`, `revokePublicLink`): generar/revocar el link desde el detalle del pedido.
- `app/p/[token]/page.tsx`: página pública sin login — resuelve el token contra su hash, `noindex`, muestra código de pedido/estado/líneas **sin precios**, y fotos de la galería; token inválido o revocado → `notFound()` (404 genérico).
- `photo-manager.tsx` + `app/api/photos/route.ts` (subida) y `app/api/photos/[key]/route.ts` (descarga/borrado, `deletePhoto` en `actions.ts`): galería de fotos por pedido, valida tipo MIME real (rechaza con 415 los archivos que no son imagen).
- `apps/worker/src/notifications.ts` (`sendJobOutcomeNotifications`): notificación best-effort a Discord (webhook) y Telegram (bot token + chat id) al finalizar un trabajo, invocada desde `apps/worker/src/finalize-job.ts` después del descuento en Spoolman — un fallo de un canal no bloquea al otro ni la finalización del trabajo.
- `.env` / `.env.example`: `DISCORD_WEBHOOK_URL`, `TELEGRAM_BOT_TOKEN`, `TELEGRAM_CHAT_ID` documentadas como opcionales (sin credenciales por defecto, notificación se omite en silencio si faltan).
- **Conscientemente fuera de alcance**:
  - **Cámara (snapshots/video en vivo)**: requiere la impresora física, que aún no existe — diferido a F7 una vez haya hardware real donde probarla.
  - **Web Push y correo**: requieren credenciales que el usuario no ha entregado (claves VAPID + service worker para Web Push; SMTP para correo). Se implementó Discord y Telegram porque no exigen credenciales propias del usuario más allá de una URL de webhook o un token de bot; la brecha queda documentada aquí, no como pendiente olvidado.
- **Verificado real**: generación de link público desde el detalle del pedido; subida de foto real (rechazo 415 correcto para tipo incorrecto) y la foto aparece en la galería; `/p/[token]` renderiza código/estado/líneas sin precios ni datos internos; token inválido devuelve 404 genérico.

### ⬜ F7 — Despliegue real
- [ ] Compose de producción desplegado en el VPS vía Dockge o Coolify.
- [ ] `cloudflared` instalado en la propia Ender 3 V3 KE, túnel dedicado, Cloudflare Access con service token.
- [ ] Cambiar la URL del simulador por la impresora real y completar una impresión corta de verdad.
- [ ] El `docker-compose.yml` de producción no monta volumen para `GCODE_STORAGE_DIR` en el servicio `web` (detectado durante F8) — agregarlo antes de desplegar, o el storage de G-code no persistirá entre reinicios del contenedor. *(código corregido: volumen nombrado `app3d-data` montado en `/data/gcode` en `web` y en el bloque comentado de `worker`; queda sin marcar porque no se ha verificado montado en el VPS real.)*

**Preparación lista**: volumen de datos corregido en `docker-compose.yml`, runbooks de despliegue y de `cloudflared` en la impresora documentados en `docs/` (`docs/deploy-vps.md`, `docs/deploy-printer-tunnel.md` + `docs/scripts/setup-printer-tunnel.sh`). Bloqueado en: impresora física (no comprada) y autorización explícita del usuario para tocar el VPS en vivo. Verificado y cubierto con test real (sin mocks de red): `CF-Access-Client-Id`/`CF-Access-Client-Secret` se agregan al handshake WS (`moonraker-client.ts`) y a las llamadas HTTP planas (`moonraker-http.ts`) solo cuando `CF_ACCESS_CLIENT_ID`/`CF_ACCESS_CLIENT_SECRET` están configurados, sin afectar el comportamiento actual sin Cloudflare Access (`moonraker-client.test.ts`, `moonraker-http.test.ts`).

### ✅ F8 — Pulido (completa)
- `app/(app)/reports/accuracy/{page.tsx,variance.ts,actions.ts,weight-adjust-dialog.tsx}`: informe de precisión estimado vs. real por pedido/línea (varianza de gramos y CLP), con ajuste manual por pesaje real de la bobina (`weight-adjust-dialog.tsx` + Server Action) cuando el descuento automático de Spoolman no coincide con lo pesado en la balanza. Entrada "Precisión" agregada al `app-sidebar.tsx`.
- `docs/scripts/backup.sh` + `docs/backups.md`: respaldo real (`pg_dump` de Postgres + `tar` de `GCODE_STORAGE_DIR`), rotación por antigüedad vía `BACKUP_RETENTION_DAYS`, destino configurable vía `BACKUP_DIR` (ambas agregadas a `.env.example`).
- `docs/manual-usuario.md`: documentación de usuario final en español, flujo completo (pedidos, filamento, cola, etiquetas, precisión, respaldos).
- Auditoría WCAG 2.2 AA sobre toda la app: contraste (`globals.css`), `aria-label` en trigger/clear/remove-chip del combobox (`components/ui/combobox.tsx`), foco visible en el botón de eliminar foto (`orders/[id]/photo-manager.tsx`), landmark `<main>` en la página pública (`app/p/[token]/page.tsx`), `aria-hidden` en swatches decorativos de color (`spool-section.tsx`, `filament-section.tsx`, `label-designer.tsx`), confirmación por toast al copiar el link público (`public-link-panel.tsx`), textos de `data-table.tsx` traducidos a español. Suite `apps/web/e2e/a11y.spec.ts` (Playwright + `@axe-core/playwright`) contra light/dark en las rutas principales — **0 violaciones**, re-verificado tras integrar los tres trabajos de F8. `vitest.config.ts` excluye `e2e/**` para no chocar con Vitest.

**Bugs reales encontrados y corregidos**: `FilamentConsumption.grams` es `Int` en el schema, pero `finalize-job.ts` redondeaba a milésimas (`Math.round(actualGrams * 1000) / 1000`) antes de guardar — el redondeo era ilusorio porque Postgres igual truncaba la fracción; ahora se redondea una sola vez a gramos enteros (`Math.round(actualGrams)`), la unidad real del ledger. Contraste insuficiente de `--muted-foreground`; controles del combobox sin nombre accesible; foco no visible en el botón de eliminar foto; página pública sin landmark `<main>`; swatches de color decorativos expuestos a lectores de pantalla como contenido.

**Pendiente declarado (decisión de arquitectura, no corregido en F8)**: ~12 formularios muestran el error de servidor con `role="alert"` genérico, sin `aria-describedby`/`aria-invalid` ligado al campo que falló. Corregirlo bien requiere que las Server Actions devuelvan qué campo específico falló (no solo un string de error), lo que implica cambiar el contrato de retorno de esas actions — se deja para una iteración futura en vez de un parche superficial.

---

## Modelo de costeo (referencia)

```
horas          = segundos / 3600
costoPorGramo  = precioRollo / gramosIniciales        (desde Spoolman)
filamentCLP    = Σ (gramos_i × costoPorGramo_i)
energyCLP      = (vatiosImpresion / 1000) × horas × tarifaCLPkWh
machineCLPh    = costoMaquina / vidaUtilHoras + mantencionAnual / horasUsoAnual
machineCLP     = horas × machineCLPh
laborSetupCLP  = minutosPreparacion × costoHora / 60
laborPostCLP   = minutosPostProceso × costoHora / 60

directo   = filament + energy + machine + laborSetup + consumibles
riskCLP   = directo × (1/(1 − tasaFallo) − 1)
subtotal  = directo + riskCLP + laborPostCLP
costTotal = subtotal × (1 + gastosGenerales)
precioNeto  = redondear(costTotal × (1 + margen))
precioBruto = redondear(precioNeto × (1 + IVA))
```

## Spoolman: reparto de responsabilidades

- **Spoolman**: catálogo de filamentos, bobinas físicas, gramos restantes, precio por rollo. Sin puerto publicado en producción; interfaz web nunca se usa.
- **Nuestra base**: ledger inmutable de consumos para auditoría y conciliación.
- La integración nativa `[spoolman]` de Moonraker **no se usa** (expondría Spoolman a internet y duplicaría el descuento) — el worker es el único escritor.

---

## Riesgos abiertos

| # | Riesgo | Mitigación planeada |
|---|---|---|
| 1 | Límite de 100 MB de Cloudflare al subir G-code | Aviso sobre 90 MB + ruta alternativa por LAN |
| 2 | Firmware Creality puede no exponer `history` de Moonraker | Probe de capacidades + fallback por transición de estado |
| 3 | `cloudflared` en la KE puede perderse en una actualización de firmware | Script de reinstalación documentado + Plan B (cloudflared en otra máquina de la LAN) |
| 4 | `filament_used` de Klipper incluye purgas | Ledger inmutable + reajuste por pesaje real |
| 5 | SSE cortado por proxies | Heartbeat cada 15s + reconexión con snapshot idempotente |
| 6 | Arranque automático de cola con la cama ocupada | `autoStartQueue` en `false` por defecto |
| 7 | Spoolman caído deja la app sin inventario | Cliente tipado con zod, error real visible, degradación parcial (solo bloquea cotizar/encolar) |

---

## Archivos críticos por fase pendiente

- `apps/moonraker-sim/src/index.ts`
- `apps/worker/src/moonraker-client.ts`
- `apps/worker/src/finalize-job.ts`
- `apps/web/app/api/events/route.ts`
- `apps/web/app/p/[token]/page.tsx`
