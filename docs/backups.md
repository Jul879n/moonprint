# Respaldos

Respaldo local (en el mismo VPS) de la base de datos y de los archivos
(G-code, miniaturas, fotos de pedidos). Cubre: correr el script a mano,
programarlo con `cron`, dónde quedan los archivos, y cómo restaurar.

Script: [`docs/scripts/backup.sh`](./scripts/backup.sh).

## Qué respalda

1. **Base de datos**: `pg_dump` del servicio `postgres` del compose (vía
   `docker compose exec`, sin necesitar el puerto publicado), comprimido con
   `gzip`.
2. **Archivos**: `tar.gz` del directorio apuntado por `GCODE_STORAGE_DIR`
   (contiene los `.gcode` subidos, `thumbnails/` y `photos/`).

No incluye Spoolman: su volumen (`spoolman-data`) es reconstruible desde
cero y de bajo riesgo (catálogo de filamentos/bobinas); si se quiere
respaldarlo también, se puede agregar más adelante con el mismo patrón
(`docker compose exec spoolman ...` no aplica — sería un `tar` directo del
volumen `spoolman-data` vía un contenedor auxiliar).

## Importante: volumen de archivos en producción

`docker-compose.yml` (producción) hoy **no monta** un volumen para
`GCODE_STORAGE_DIR` en el servicio `web` — ese volumen queda pendiente de
la fase de despliegue real (ver `ROADMAP.md`, F7). Antes de depender de este
script en producción, hay que:

1. Agregar un volumen (named volume o bind mount) al servicio `web` (y al
   futuro `worker`) montado en la ruta que indique `GCODE_STORAGE_DIR`.
2. Apuntar `BACKUP_DIR`/`GCODE_STORAGE_DIR` en el `.env` del VPS a esa
   misma ruta.

Sin ese volumen, el script igual corre (y respalda lo que encuentre en
`GCODE_STORAGE_DIR` del host donde se ejecuta), pero no representará los
archivos reales de los contenedores hasta que el volumen exista.

## Uso manual

```bash
cd /ruta/al/repo   # docker-compose.yml y .env deben estar ahí
./docs/scripts/backup.sh
```

Por defecto usa `docker-compose.yml` y `.env` de la raíz del repo. Para
apuntar a otros archivos (por ejemplo probar contra dev):

```bash
./docs/scripts/backup.sh --compose-file docker-compose.dev.yml --env-file .env
```

Requiere que el servicio `postgres` del compose esté corriendo
(`docker compose -f docker-compose.yml up -d postgres`).

## Variables de entorno (`.env`)

| Variable | Uso | Default si falta |
|---|---|---|
| `POSTGRES_USER` | usuario para `pg_dump` | `app3d` |
| `POSTGRES_DB` | base a respaldar | `app3d` |
| `GCODE_STORAGE_DIR` | carpeta con G-code/miniaturas/fotos | se omite el tar si no está definida |
| `BACKUP_DIR` | dónde quedan los respaldos | `<repo>/backups` |
| `BACKUP_RETENTION_DAYS` | días a conservar antes de borrar | `14` |

`POSTGRES_PASSWORD` no lo necesita el script: `pg_dump` corre **dentro**
del contenedor de Postgres (autenticación local, sin exponer el puerto).

## Programar con cron (en el VPS)

Todos los días a las 3:30 AM, log en `backup.log` junto a los respaldos:

```cron
30 3 * * * cd /ruta/al/repo && ./docs/scripts/backup.sh >> backups/backup.log 2>&1
```

Editar con `crontab -e` (como el usuario que tiene permiso de ejecutar
`docker`).

## Dónde quedan los respaldos

En `BACKUP_DIR` (por defecto `<repo>/backups/`), un par de archivos por
corrida:

```
app3d_db_20260911_033000.sql.gz
app3d_gcode_20260911_033000.tar.gz
```

El script borra automáticamente los que tengan más de
`BACKUP_RETENTION_DAYS` días.

**Recomendación opcional**: copiar periódicamente `BACKUP_DIR` fuera del
VPS (por ejemplo con `rclone` a algún storage propio) para no depender de
un solo disco. No implementado en v1 — el VPS no tiene ningún servicio de
almacenamiento externo contratado hoy.

## Restaurar

### Base de datos

Sobre una instancia de Postgres **nueva/vacía** (por ejemplo tras perder el
volumen `postgres-data`, tras `docker compose up -d postgres` recién
creado):

```bash
gunzip -c backups/app3d_db_20260911_033000.sql.gz \
  | docker compose -f docker-compose.yml exec -T postgres \
      psql -U app3d -d app3d
```

Si la base **ya tiene datos** que se quieren descartar, primero recrearla
vacía (¡destructivo!):

```bash
docker compose -f docker-compose.yml exec -T postgres \
  psql -U app3d -d postgres -c "DROP DATABASE app3d;" \
  -c "CREATE DATABASE app3d OWNER app3d;"
```

y luego correr el `gunzip | psql` de arriba.

### Archivos (G-code, miniaturas, fotos)

Extraer sobre el directorio padre de `GCODE_STORAGE_DIR` (recrea la carpeta
completa, sobrescribiendo si ya existe):

```bash
tar -xzf backups/app3d_gcode_20260911_033000.tar.gz -C "$(dirname "$GCODE_STORAGE_DIR")"
```

Después de restaurar, reiniciar `web` (y `worker` cuando exista) para que
tomen los archivos:

```bash
docker compose -f docker-compose.yml restart web
```
