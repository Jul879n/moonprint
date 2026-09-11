# Despliegue en el VPS (Dockge o Coolify)

Runbook para desplegar `docker-compose.yml` (producción) en el VPS Oracle
Cloud ARM64 detrás del túnel Cloudflare **"Servidor oracle"** ya existente.
No duplica `docs/manual-usuario.md` (flujo de uso) ni `docs/backups.md`
(respaldos) — se enfoca solo en dejar la app corriendo en el VPS por
primera vez.

**Prerrequisito**: este runbook asume acceso ya autorizado al VPS. No
ejecutar contra el VPS real sin autorización explícita del usuario en ese
momento (ver `ROADMAP.md`, F7).

## 1. Variables de entorno

Copiar `.env.example` a `.env` en el VPS (o cargarlo como "Environment" en
Dockge/Coolify) y completar, como mínimo:

| Variable | Valor en producción |
|---|---|
| `DATABASE_URL` | `postgresql://app3d:<POSTGRES_PASSWORD>@postgres:5432/app3d` (hostname interno `postgres`, no `localhost`) |
| `SPOOLMAN_URL` | `http://spoolman:8000` (hostname interno, puerto interno del contenedor) |
| `POSTGRES_USER` / `POSTGRES_PASSWORD` / `POSTGRES_DB` | credenciales reales del Postgres del compose |
| `MOONRAKER_URL` | URL de Moonraker detrás del túnel Cloudflare "Depto" (ver `docs/deploy-printer-tunnel.md`) |
| `MOONRAKER_API_KEY`, `CF_ACCESS_CLIENT_ID`, `CF_ACCESS_CLIENT_SECRET` | si Moonraker queda protegido con Cloudflare Access (service token) |
| `WORKER_TOKEN` | secreto largo propio, distinto del valor de ejemplo |
| `GCODE_STORAGE_DIR` | **`/data/gcode`** exacto — debe coincidir con el mount del volumen `app3d-data` en `docker-compose.yml` |
| `SENTRY_DSN` | DSN de GlitchTip si se quiere reportar errores (opcional) |
| `DISCORD_WEBHOOK_URL` / `TELEGRAM_BOT_TOKEN` / `TELEGRAM_CHAT_ID` | notificaciones opcionales (F6) |
| `BACKUP_DIR` / `BACKUP_RETENTION_DAYS` | ver `docs/backups.md` |

Ver el `.env.example` completo para el detalle y las notas de cada bloque
— **no dupliques** `DATABASE_URL`/`SPOOLMAN_URL` en una segunda sección:
Docker Compose usa la primera ocurrencia de una clave repetida en `.env`,
así que hay que editar esos valores directamente donde están.

## 2. Desplegar el compose

### Opción A: Dockge

1. En Dockge, crear un nuevo stack apuntando al repo (o pegar el contenido
   de `docker-compose.yml`).
2. Cargar las variables de la sección 1 como archivo `.env` del stack
   (Dockge permite editar un `.env` junto al compose).
3. "Deploy" / "Up". Dockge construye las imágenes (`Dockerfile.web`) y
   levanta `web`, `postgres`, `spoolman`.

### Opción B: Coolify

1. Crear un recurso "Docker Compose" apuntando al repo (rama `main`) y al
   archivo `docker-compose.yml`.
2. En la sección de variables de entorno del recurso, cargar los valores
   de la sección 1 (Coolify los inyecta como `.env` al stack).
3. Deploy. Coolify construye y levanta los tres servicios.

En ambos casos, ninguno de los servicios publica puertos al host — lo que
deba quedar expuesto hacia afuera lo maneja el proxy que ya administra
Coolify/Dockge (labels / reverse proxy), no el compose.

## 3. Migraciones de Prisma (primera vez)

`Dockerfile.web` genera una imagen runtime mínima sin la CLI de Prisma, así
que `migrate deploy` **no corre dentro del contenedor** — se corre desde un
checkout del repo con `pnpm` instalado, apuntando al Postgres del VPS
(coincide con lo ya documentado en `docs/manual-usuario.md`, sección
"En producción"):

```bash
DATABASE_URL="postgresql://app3d:<POSTGRES_PASSWORD>@<host>:5432/app3d" \
  pnpm --filter @app3d/db exec prisma migrate deploy
```

`<host>` puede ser la IP/hostname del VPS si se expone el puerto de
Postgres temporalmente para este paso, o `localhost` si se corre
directamente en el VPS (por ejemplo con `pnpm` instalado ahí, o desde una
sesión SSH con el repo clonado). Correr esto **antes** de asumir que `web`
funciona — sin las tablas creadas, la app falla al primer query.

## 4. Verificar que el volumen persistente quedó montado

`docker-compose.yml` monta el volumen nombrado `app3d-data` en
`/data/gcode` en el servicio `web` (ver también el bloque comentado de
`worker`, para cuando ese servicio se active). Verificar después del
deploy:

```bash
docker compose -f docker-compose.yml ps
docker volume ls | grep app3d-data
docker compose -f docker-compose.yml exec web sh -c 'ls -la /data/gcode && touch /data/gcode/.write-test && rm /data/gcode/.write-test'
```

- `docker volume ls` debe listar `<proyecto>_app3d-data` (o el nombre que
  Dockge/Coolify le asigne al stack).
- El `touch`/`rm` confirma que `web` puede escribir en la ruta — si falla,
  revisar permisos o que `GCODE_STORAGE_DIR` en `.env` sea exactamente
  `/data/gcode`.

Para confirmar que los datos sobreviven un reinicio del contenedor (no del
volumen):

```bash
docker compose -f docker-compose.yml restart web
docker compose -f docker-compose.yml exec web sh -c 'ls /data/gcode'
```

Si aparece vacío tras el `restart`, el volumen no quedó realmente asociado
— revisar la sección `volumes:` del servicio `web` en `docker-compose.yml`.

## 5. Apuntar el túnel Cloudflare "Servidor oracle" al servicio `web`

El túnel ya existe (gestionado fuera de este repo, en el dashboard de
Cloudflare Zero Trust). Pasos para apuntarlo a este stack:

1. En el dashboard de Cloudflare, entrar a **Zero Trust → Networks →
   Tunnels** y abrir el túnel "Servidor oracle".
2. En la pestaña "Public Hostname" (o "Published application routes"),
   agregar (o editar) una ruta:
   - **Hostname público**: el subdominio que se quiera usar para la app
     (ej. `print.tudominio.cl`).
   - **Service**: `http://web:3000` si `cloudflared` corre en el mismo
     stack de Docker que `web` (misma red `default` de compose — hay que
     agregar `cloudflared` como servicio adicional en ese caso, o
   - `http://<ip-privada-del-vps>:3000` si `cloudflared` corre en el host
     fuera del compose y `web` publica el puerto 3000 solo en `127.0.0.1`
     (requiere agregar temporalmente ese `ports:` al servicio `web`, ya
     que hoy no publica ninguno).
3. Guardar. Cloudflare enruta ese hostname público al contenedor `web` sin
   exponer ningún puerto directamente a Internet.
4. Verificar accediendo al hostname público desde un navegador — debe
   cargar la app (pantalla de login/dashboard según corresponda).

Si se prefiere correr `cloudflared` como contenedor dentro del mismo
`docker-compose.yml` (para que quede en la misma red interna y no haya que
publicar el puerto 3000 ni siquiera en `127.0.0.1`), agregar un servicio
`cloudflared` con la imagen oficial `cloudflare/cloudflared` y el token del
túnel "Servidor oracle" como variable de entorno — decisión a tomar junto
al usuario según cómo tenga configurado hoy ese túnel en el VPS.

## 6. Checklist final

- [ ] `.env` completo con valores reales (sección 1).
- [ ] Stack desplegado (`web`, `postgres`, `spoolman` corriendo).
- [ ] `prisma migrate deploy` corrido una vez contra el Postgres del VPS.
- [ ] Volumen `app3d-data` verificado (sección 4).
- [ ] Túnel "Servidor oracle" apuntando a `web` y hostname público
      accesible.
- [ ] `docs/scripts/backup.sh` programado con `cron` (ver `docs/backups.md`).
