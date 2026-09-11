#!/usr/bin/env bash
#
# Respaldo de producción: pg_dump de Postgres (comprimido) + tar del
# directorio de datos (G-code, miniaturas, fotos), con limpieza de
# respaldos antiguos. Pensado para correr como cron job en el VPS, contra
# docker-compose.yml (producción) — también sirve contra
# docker-compose.dev.yml para pruebas locales.
#
# Ver docs/backups.md para el detalle de uso, cron y restauración.
#
# Variables leídas (desde --env-file, por defecto ".env" en la raíz del
# repo): POSTGRES_USER, POSTGRES_PASSWORD (no se usa directamente: el dump
# corre dentro del contenedor de postgres, que ya tiene el rol creado),
# POSTGRES_DB, GCODE_STORAGE_DIR, BACKUP_DIR, BACKUP_RETENTION_DAYS.

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "$SCRIPT_DIR/../.." && pwd)"

COMPOSE_FILE="${COMPOSE_FILE:-$REPO_ROOT/docker-compose.yml}"
ENV_FILE="${ENV_FILE:-$REPO_ROOT/.env}"
POSTGRES_SERVICE="${POSTGRES_SERVICE:-postgres}"

usage() {
  cat <<EOF
Uso: $(basename "$0") [--compose-file archivo] [--env-file archivo]

Variables de entorno (definidas en --env-file, o ya exportadas en el shell):
  POSTGRES_USER            (default: app3d)
  POSTGRES_DB               (default: app3d)
  GCODE_STORAGE_DIR         ruta con los .gcode, thumbnails/ y photos/
  BACKUP_DIR                dónde guardar los respaldos (default: $REPO_ROOT/backups)
  BACKUP_RETENTION_DAYS     días a conservar (default: 14)
EOF
}

while [[ $# -gt 0 ]]; do
  case "$1" in
    --compose-file) COMPOSE_FILE="$2"; shift 2 ;;
    --env-file) ENV_FILE="$2"; shift 2 ;;
    -h|--help) usage; exit 0 ;;
    *) echo "Argumento desconocido: $1" >&2; usage; exit 1 ;;
  esac
done

if [[ -f "$ENV_FILE" ]]; then
  set -a
  # shellcheck disable=SC1090
  source "$ENV_FILE"
  set +a
else
  echo "Aviso: no se encontró $ENV_FILE, se usan solo variables ya exportadas." >&2
fi

POSTGRES_USER="${POSTGRES_USER:-app3d}"
POSTGRES_DB="${POSTGRES_DB:-app3d}"
BACKUP_DIR="${BACKUP_DIR:-$REPO_ROOT/backups}"
BACKUP_RETENTION_DAYS="${BACKUP_RETENTION_DAYS:-14}"

if ! command -v docker >/dev/null 2>&1; then
  echo "Error: docker no está instalado o no está en PATH." >&2
  exit 1
fi

if [[ ! -f "$COMPOSE_FILE" ]]; then
  echo "Error: no existe el compose file $COMPOSE_FILE" >&2
  exit 1
fi

if ! docker compose -f "$COMPOSE_FILE" ps --status running --services 2>/dev/null | grep -qx "$POSTGRES_SERVICE"; then
  echo "Error: el servicio '$POSTGRES_SERVICE' no está corriendo en $COMPOSE_FILE" >&2
  echo "Levántalo con: docker compose -f \"$COMPOSE_FILE\" up -d $POSTGRES_SERVICE" >&2
  exit 1
fi

mkdir -p "$BACKUP_DIR"

TIMESTAMP="$(date +%Y%m%d_%H%M%S)"
DB_DUMP_PATH="$BACKUP_DIR/app3d_db_${TIMESTAMP}.sql.gz"
GCODE_TAR_PATH="$BACKUP_DIR/app3d_gcode_${TIMESTAMP}.tar.gz"

echo "==> Respaldando base de datos ($POSTGRES_DB) a $DB_DUMP_PATH"
docker compose -f "$COMPOSE_FILE" exec -T "$POSTGRES_SERVICE" \
  pg_dump -U "$POSTGRES_USER" -d "$POSTGRES_DB" --format=plain \
  | gzip > "$DB_DUMP_PATH"

if [[ ! -s "$DB_DUMP_PATH" ]]; then
  echo "Error: el dump quedó vacío, se aborta (no se limpia nada)." >&2
  rm -f "$DB_DUMP_PATH"
  exit 1
fi
echo "    OK ($(du -h "$DB_DUMP_PATH" | cut -f1))"

if [[ -n "${GCODE_STORAGE_DIR:-}" && -d "$GCODE_STORAGE_DIR" ]]; then
  echo "==> Respaldando archivos ($GCODE_STORAGE_DIR) a $GCODE_TAR_PATH"
  tar -czf "$GCODE_TAR_PATH" -C "$(dirname "$GCODE_STORAGE_DIR")" "$(basename "$GCODE_STORAGE_DIR")"
  echo "    OK ($(du -h "$GCODE_TAR_PATH" | cut -f1))"
else
  echo "Aviso: GCODE_STORAGE_DIR no está definida o no existe, se omite el respaldo de archivos." >&2
fi

echo "==> Limpiando respaldos con más de $BACKUP_RETENTION_DAYS días en $BACKUP_DIR"
find "$BACKUP_DIR" -maxdepth 1 -type f -name "app3d_*.gz" -mtime "+$BACKUP_RETENTION_DAYS" -print -delete

echo "==> Listo."
