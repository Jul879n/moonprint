#!/usr/bin/env bash
#
# Instala cloudflared como servicio systemd en la Ender 3 V3 KE (Debian ARM,
# Klipper/Moonraker) y lo configura para exponer Moonraker (localhost:7125)
# a través del túnel Cloudflare "Depto" ya existente.
#
# CORRER COMO ROOT, DIRECTAMENTE EN LA IMPRESORA REAL. Este script NO trae
# ningún secreto — pide el token del túnel como argumento o variable de
# entorno; ver docs/deploy-printer-tunnel.md para cómo obtenerlo.
#
# Uso:
#   sudo ./setup-printer-tunnel.sh <CLOUDFLARE_TUNNEL_TOKEN>
#   # o
#   CLOUDFLARE_TUNNEL_TOKEN=<token> sudo -E ./setup-printer-tunnel.sh
#
# Cada paso se valida explícitamente (descarga, permisos de ejecución,
# instalación del servicio, estado activo) — si algo falla, el script
# aborta con un mensaje claro en vez de seguir en un estado a medias.

set -euo pipefail

TUNNEL_TOKEN="${1:-${CLOUDFLARE_TUNNEL_TOKEN:-}}"
BIN_PATH="/usr/local/bin/cloudflared"
SERVICE_NAME="cloudflared-moonraker"
SERVICE_FILE="/etc/systemd/system/${SERVICE_NAME}.service"
MOONRAKER_URL="http://localhost:7125"

log()  { echo "==> $*"; }
fail() { echo "Error: $*" >&2; exit 1; }

if [[ "${EUID}" -ne 0 ]]; then
  fail "este script debe correr como root (sudo)."
fi

if [[ -z "${TUNNEL_TOKEN}" ]]; then
  fail "falta el token del túnel. Uso: sudo $0 <CLOUDFLARE_TUNNEL_TOKEN> (ver docs/deploy-printer-tunnel.md, sección 1, para obtenerlo)."
fi

# --- 1. Detectar arquitectura (debe ser arm64/aarch64) ---
ARCH="$(uname -m)"
case "${ARCH}" in
  aarch64|arm64)
    CF_ARCH="arm64"
    ;;
  *)
    fail "arquitectura no soportada por este script: ${ARCH} (esperado aarch64/arm64 — la Ender 3 V3 KE corre Debian ARM). Si de verdad es otra arquitectura, ajustar CF_ARCH manualmente."
    ;;
esac
log "Arquitectura detectada: ${ARCH} -> binario cloudflared-linux-${CF_ARCH}"

# --- 2. Descargar el binario estático oficial ---
DOWNLOAD_URL="https://github.com/cloudflare/cloudflared/releases/latest/download/cloudflared-linux-${CF_ARCH}"
TMP_BIN="$(mktemp)"

log "Descargando cloudflared desde ${DOWNLOAD_URL}"
if ! curl -fsSL --retry 3 -o "${TMP_BIN}" "${DOWNLOAD_URL}"; then
  rm -f "${TMP_BIN}"
  fail "falló la descarga de cloudflared. Revisa conectividad a internet o si GitHub Releases está accesible desde esta red."
fi

if [[ ! -s "${TMP_BIN}" ]]; then
  rm -f "${TMP_BIN}"
  fail "el archivo descargado quedó vacío."
fi

# Verificación mínima de que es un binario ELF (no una página de error HTML).
if ! head -c4 "${TMP_BIN}" | grep -q $'\x7fELF'; then
  rm -f "${TMP_BIN}"
  fail "el archivo descargado no parece un binario ELF válido (¿URL de release incorrecta o bloqueo de red devolviendo HTML?)."
fi
log "Descarga OK ($(du -h "${TMP_BIN}" | cut -f1))"

# --- 3. Instalar el binario ---
install -m 0755 -o root -g root "${TMP_BIN}" "${BIN_PATH}"
rm -f "${TMP_BIN}"

if [[ ! -x "${BIN_PATH}" ]]; then
  fail "el binario no quedó ejecutable en ${BIN_PATH}."
fi

if ! "${BIN_PATH}" --version >/dev/null 2>&1; then
  fail "${BIN_PATH} no ejecuta correctamente (--version falló). Binario corrupto o arquitectura incorrecta."
fi
log "Binario instalado y verificado en ${BIN_PATH} ($("${BIN_PATH}" --version))"

# --- 4. Crear el servicio systemd ---
log "Escribiendo ${SERVICE_FILE}"
cat > "${SERVICE_FILE}" <<EOF
[Unit]
Description=cloudflared tunnel (Depto) -> Moonraker ${MOONRAKER_URL}
After=network-online.target
Wants=network-online.target

[Service]
Type=simple
ExecStart=${BIN_PATH} tunnel run --token ${TUNNEL_TOKEN}
Restart=on-failure
RestartSec=5
User=root
NoNewPrivileges=true

[Install]
WantedBy=multi-user.target
EOF

chmod 0600 "${SERVICE_FILE}"  # el token queda en este archivo, restringir lectura

# --- 5. Habilitar y arrancar el servicio ---
systemctl daemon-reload
systemctl enable "${SERVICE_NAME}" >/dev/null

log "Iniciando servicio ${SERVICE_NAME}"
systemctl restart "${SERVICE_NAME}"

sleep 2
if ! systemctl is-active --quiet "${SERVICE_NAME}"; then
  echo "--- Últimas líneas de journalctl para diagnóstico ---" >&2
  journalctl -u "${SERVICE_NAME}" -n 30 --no-pager >&2 || true
  fail "el servicio ${SERVICE_NAME} no quedó activo. Revisa el token del túnel y la salida de journalctl arriba."
fi

log "Servicio ${SERVICE_NAME} activo."
log "Verifica en el dashboard de Cloudflare (Zero Trust > Networks > Tunnels > Depto) que el conector aparece \"HEALTHY\"."
log "Config del túnel apuntando a ${MOONRAKER_URL} debe estar hecha en el dashboard (public hostname), este script solo instala el conector."
log "Listo."
