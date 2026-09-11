# Manual de usuario

Guía para usar **moonprint** día a día: instalación, flujo principal de un
pedido, filamentos, costeo, conexión de la impresora real y notificaciones.
No requiere conocimientos de programación (salvo la instalación inicial,
que se hace una sola vez desde una terminal).

## 1. Instalar y levantar la app

### Primera vez, en desarrollo (tu computador)

Requiere Docker y Node 24 instalados.

```bash
corepack enable
pnpm install
cp .env.example .env
pnpm dev:db                              # levanta Postgres + Spoolman (docker-compose.dev.yml)
pnpm --filter @app3d/db run migrate:dev  # crea las tablas
pnpm --filter @app3d/web run dev         # levanta la app en http://localhost:3000
```

`.env` ya trae valores de desarrollo listos para usar (Postgres y Spoolman
locales, impresora simulada). No hace falta tocarlo para empezar a probar.

### En producción (VPS)

La app corre en contenedores con `docker-compose.yml` (sin puertos
publicados al host — lo expone el proxy que administra Coolify o Dockge).
Pasos, una vez que el VPS y Coolify/Dockge estén configurados:

```bash
cp .env.example .env   # completar valores reales (contraseñas, URLs)
docker compose -f docker-compose.yml up -d --build
```

La imagen de `web` (`Dockerfile.web`) es un runtime mínimo sin las
herramientas de desarrollo (no incluye la CLI de Prisma). Para aplicar las
migraciones contra el Postgres del VPS, se corre desde un checkout del
repo con `DATABASE_URL` apuntando a ese Postgres (por ejemplo con el puerto
expuesto temporalmente, o desde el propio VPS con `pnpm` instalado):

```bash
DATABASE_URL="postgresql://app3d:<POSTGRES_PASSWORD>@<host>:5432/app3d" \
  pnpm --filter @app3d/db exec prisma migrate deploy
```

El despliegue real contra el VPS y la conexión con la impresora física
(túnel `cloudflared`) todavía no está hecho — queda para cuando exista la
impresora (ver `ROADMAP.md`, fase F7).

## 2. Flujo principal: de cliente a pedido entregado

1. **Clientes** (menú "Clientes", `/customers`): botón "Nuevo cliente"
   para registrar nombre y datos de contacto. Se pueden editar o eliminar
   desde la misma lista.
2. **Pedido** (menú "Pedidos", `/orders`): botón "Nuevo pedido" → elegir el
   cliente. Se crea el pedido y entra a su detalle.
3. **Subir G-code** (dentro del pedido): sección "Subir G-code" → elegir el
   archivo `.gcode` exportado del slicer (OrcaSlicer, PrusaSlicer,
   SuperSlicer o Cura) y la bobina de filamento a usar. La app **cotiza
   sola**: lee miniatura, tiempo estimado, gramos y capas del archivo, y
   calcula el precio contra el perfil de costeo y el precio real de esa
   bobina. También se pueden agregar líneas manuales (sin G-code) con
   "Línea manual".
4. **Encolar**: en cada línea del pedido, el botón "Encolar para imprimir"
   (ícono de impresora) abre un diálogo para elegir la bobina y la
   prioridad; queda en la **Cola** (`/queue`).
5. **Cola de impresión** (`/queue`): lista de trabajos en cola. Desde ahí
   se puede subir/bajar la prioridad, y una vez que la impresora está
   libre, "Iniciar" empieza a imprimir. Mientras imprime se puede pausar,
   reanudar o cancelar.
6. **Progreso en vivo**: el **Dashboard** (`/dashboard`) muestra el estado
   de la impresora en tiempo real (Lista / Imprimiendo / Pausada / Sin
   conexión) y su progreso, sin recargar la página.
7. **Cierre del trabajo**: al terminar, el sistema registra el consumo real
   de filamento, calcula el costo real (además del estimado) y descuenta
   los gramos de la bobina en el inventario automáticamente. Cuando todas
   las líneas de un pedido terminan, el pedido pasa solo a "Listo".
8. **Link público para el cliente**: en el detalle del pedido, sección
   "Link público" → botón "Generar" crea una URL (`/p/<token>`) que se
   puede copiar y enviar al cliente. Esa página, sin necesidad de cuenta,
   muestra el código del pedido, su estado, las líneas (sin precios) y las
   fotos que se hayan subido. "Regenerar" invalida el link anterior y crea
   uno nuevo; "Revocar" lo desactiva. También se pueden subir fotos del
   trabajo terminado desde la sección "Fotos" del pedido — quedan visibles
   en ese mismo link público.

## 3. Filamentos y bobinas

Menú "Filamento" (`/filament`). Por debajo usa Spoolman, pero **nunca se
entra directo a Spoolman** — todo se gestiona desde esta pantalla, con tres
pestañas:

- **Bobinas**: bobinas físicas registradas, con barra de gramos restantes.
- **Filamentos**: tipos de filamento (material, color, proveedor, precio
  por rollo, gramos iniciales).
- **Proveedores**: marcas/proveedores de filamento.

Se crean primero el proveedor, luego el filamento (asociado a un
proveedor), y luego la bobina (asociada a un filamento). Los gramos se
descuentan solos cuando un trabajo termina de imprimir — no hay que
ajustarlos a mano salvo que se detecte una diferencia real por pesaje.

## 4. Perfil de costeo

Menú "Costeo" (`/costing`). Una calculadora en vivo (arriba) más un
formulario con el perfil que queda guardado (abajo): tarifa eléctrica
($/kWh), costo y vida útil de la máquina, mantención anual, horas de uso al
año, tasa de fallo esperada, costo por hora de mano de obra, minutos de
preparación, consumibles por trabajo, gastos generales, margen e IVA. Cada
vez que se cotiza un pedido, se usa el perfil guardado en este momento — si
se cambia después, no afecta cotizaciones ya hechas.

## 5. Conectar la impresora real

Hoy la app apunta al **simulador** (`apps/moonraker-sim`) mientras no exista
la Ender 3 V3 KE físicamente. La conexión se controla con la variable de
entorno `MOONRAKER_URL` (en `.env`):

```
MOONRAKER_URL="http://localhost:7801"   # simulador (valor actual)
```

Cuando exista la impresora, hay que reemplazar esa URL por la real
(típicamente detrás de un túnel Cloudflare, ver `ROADMAP.md`), y las
variables `MOONRAKER_API_KEY`, `CF_ACCESS_CLIENT_ID` y
`CF_ACCESS_CLIENT_SECRET` si la impresora queda protegida con Cloudflare
Access. Este cambio de red y el túnel en la impresora son parte de la fase
F7 (despliegue real), todavía no realizada.

## 6. Notificaciones opcionales (Discord / Telegram)

Al terminar un trabajo (completado, cancelado o con error), el worker puede
avisar por Discord y/o Telegram. Es opcional: si no se configuran, la app
sigue funcionando igual y simplemente no envía avisos (sin errores
visibles). Variables en `.env`:

```
DISCORD_WEBHOOK_URL=""     # URL de un webhook de un canal de Discord
TELEGRAM_BOT_TOKEN=""      # token del bot de Telegram (@BotFather)
TELEGRAM_CHAT_ID=""        # id del chat/usuario que recibe los avisos
```

Se pueden dejar solo una de las dos, ambas, o ninguna — cada canal se
intenta de forma independiente y un fallo en uno no afecta al otro ni al
cierre del trabajo (ver `apps/worker/src/notifications.ts`).

Web Push y correo (SMTP) no están implementados todavía por falta de
credenciales propias (ver `ROADMAP.md`, F6).

## 7. Respaldos y restauración

Ver [`docs/backups.md`](./backups.md) para el detalle completo. En
resumen: `docs/scripts/backup.sh` genera un dump comprimido de la base de
datos y un `tar.gz` de los archivos (G-code, miniaturas, fotos), programable
con `cron`. Para restaurar:

```bash
gunzip -c backups/app3d_db_<fecha>.sql.gz \
  | docker compose -f docker-compose.yml exec -T postgres psql -U app3d -d app3d

tar -xzf backups/app3d_gcode_<fecha>.tar.gz -C "$(dirname "$GCODE_STORAGE_DIR")"
```
