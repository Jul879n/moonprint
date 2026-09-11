# app-3d

Gestión de impresión 3D: telemetría en vivo (Moonraker), costeo real en CLP, inventario de filamento (Spoolman) y pedidos de clientes.

Ver el plan completo de diseño en `docs/` (por escribir en F8) y el historial de decisiones en `/Users/jul879n/.claude/plans/quiero-mesclar-filaops-y-zany-wave.md`.

## Nota legal de origen

Este proyecto es una implementación nueva. Se evaluaron dos proyectos de terceros como referencia conceptual — **BLB3DPrinting/filaops** (BSL 1.1) y **MKloberg/3dmrp** (sin licencia) — y **no se copió código de ninguno de los dos**. En particular, 3dmrp no tiene licencia, por lo que copiar o derivar de él no está permitido. Las funciones de este repo se implementaron a partir de la documentación pública de Moonraker, Spoolman y los formatos de G-code de los slicers.

## Estructura

- `apps/web` — Next.js (App Router), interfaz.
- `apps/worker` — conexión persistente a Moonraker, escritura en Spoolman.
- `apps/moonraker-sim` — simulador de impresora para desarrollo y tests.
- `packages/db` — esquema Prisma y cliente.
- `packages/gcode` — parser de G-code (streaming).
- `packages/costing` — modelo de costeo (CLP).
- `packages/spoolman` — cliente tipado de la API de Spoolman.
- `packages/shared` — esquemas zod compartidos.

## Ambientes

- **Dev** (`docker-compose.dev.yml`): postgres + spoolman en Docker, publicados
  solo en `127.0.0.1` (puertos 5432 y 7912) porque `apps/web` corre con
  `pnpm dev` directo en el host, no en contenedor. `pnpm dev:db` los levanta.
- **Test** (`docker-compose.test.yml`): postgres + spoolman efímeros (sin
  volúmenes persistentes, `tmpfs`), en puertos propios (5433/7913) para no
  chocar con dev. `pnpm test:integration` los levanta, corre los tests y los
  baja automáticamente.
- **Producción** (`docker-compose.yml`): web, postgres y spoolman corren
  enteramente como contenedores en una sola red interna, sin puertos
  publicados al host (lo que deba exponerse hacia afuera lo resuelve el
  proxy de Coolify). `web` se construye desde `Dockerfile.web`
  (multi-stage, `node:24-bookworm-slim`, target `linux/arm64` para el VPS
  Oracle Cloud ARM). Pensado para gestionarse desde Coolify o Dockge; este
  README no cubre pasos de despliegue remoto, solo la arquitectura. El
  servicio `worker` (WebSocket a Moonraker) queda pendiente de una fase
  futura, cuando exista `apps/worker` como paquete construible.

## Desarrollo

```bash
corepack enable
pnpm install
cp .env.example .env
pnpm dev:db                          # postgres + spoolman
pnpm --filter @app3d/db run migrate:dev
pnpm typecheck && pnpm test
```
