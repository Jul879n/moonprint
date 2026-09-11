# Túnel Cloudflare en la impresora (Ender 3 V3 KE)

Runbook para instalar `cloudflared` **directamente en la Ender 3 V3 KE**
(Debian ARM con Klipper/Moonraker) una vez que exista físicamente, usando
el túnel Cloudflare **"Depto"** ya existente, protegido con Cloudflare
Access. Script asociado: [`docs/scripts/setup-printer-tunnel.sh`](./scripts/setup-printer-tunnel.sh).

**No ejecutar nada de esto hoy** — la impresora no está comprada. Este
documento y el script quedan preparados para cuando exista (ver
`ROADMAP.md`, F7).

## 1. Obtener el token del túnel "Depto"

1. Entrar al dashboard de Cloudflare → **Zero Trust → Networks → Tunnels**.
2. Abrir el túnel llamado **"Depto"** (ya creado).
3. Pestaña "Configure" → "Overview" (o el paso de instalación del
   conector): Cloudflare muestra un comando `cloudflared service install
   <token>` — el `<token>` largo (empieza con `eyJ...`) es lo que necesita
   el script.
4. Copiar solo el token (no el comando completo) y guardarlo en un gestor
   de secretos propio — **nunca pegarlo en este repo ni en el script**.

## 2. Configurar la ruta pública del túnel hacia Moonraker

Antes o después de correr el script (el conector y la ruta son
independientes):

1. En el mismo túnel "Depto", pestaña **"Public Hostname"**.
2. Agregar una ruta:
   - **Hostname**: el subdominio que se quiera usar (ej.
     `moonraker.tudominio.cl`).
   - **Service**: `HTTP` → `localhost:7125` (puerto real de Moonraker en la
     Ender 3 V3 KE con Klipper).
3. Guardar.

## 3. Proteger el acceso con Cloudflare Access + service token

Moonraker no tiene autenticación propia fuerte por defecto, así que el
acceso público vía el túnel debe quedar detrás de Cloudflare Access:

1. **Zero Trust → Access → Applications** → "Add an application" → "Self-hosted".
2. Dominio: el mismo hostname configurado en el paso 2.
3. Política de acceso: para uso humano (login desde el navegador), agregar
   una regla con el email del usuario (`usuario@example.com`) o el dominio de
   correo permitido.
4. Para que **la app web (`apps/web`) pueda llamar a Moonraker sin login
   interactivo**, crear además un **Service Token**:
   - **Zero Trust → Access → Service Auth → Service Tokens** → "Create Service Token".
   - Copiar el `Client ID` y `Client Secret` generados.
   - Agregar una política adicional en la Application del paso 2 que
     permita ese Service Token (regla "Service Auth" con el token creado).
5. En el `.env` del VPS (ver `docs/deploy-vps.md`), completar:
   ```
   MOONRAKER_URL="https://moonraker.tudominio.cl"
   CF_ACCESS_CLIENT_ID="<Client ID del service token>"
   CF_ACCESS_CLIENT_SECRET="<Client Secret del service token>"
   ```
   **Verificado en el código actual**: `CF_ACCESS_CLIENT_ID` y
   `CF_ACCESS_CLIENT_SECRET` ya están en `.env.example` como variables
   reservadas para esto, pero `apps/worker` (que es quien habla con
   Moonraker) **todavía no las lee ni las envía** como headers
   `CF-Access-Client-Id`/`CF-Access-Client-Secret`. Antes de proteger
   Moonraker con Access + service token en producción, hay que agregar ese
   envío de headers en `apps/worker/src/moonraker-http.ts` (o donde
   corresponda) — pendiente de código, no solo de configuración.

## 4. Correr el script en la impresora

En una sesión root sobre la Ender 3 V3 KE real (SSH, o consola directa):

```bash
scp docs/scripts/setup-printer-tunnel.sh root@<ip-impresora>:/root/
ssh root@<ip-impresora>
chmod +x /root/setup-printer-tunnel.sh
./root/setup-printer-tunnel.sh '<CLOUDFLARE_TUNNEL_TOKEN>'
```

El script:

- Detecta la arquitectura (debe ser `aarch64`/`arm64`; aborta si no lo es).
- Descarga el binario estático oficial desde
  `https://github.com/cloudflare/cloudflared/releases/latest/download/cloudflared-linux-arm64`.
- Valida que la descarga no esté vacía y que sea un binario ELF real (no
  una página de error).
- Lo instala en `/usr/local/bin/cloudflared` y valida que `--version`
  corra.
- Crea y habilita un servicio `systemd` (`cloudflared-moonraker`) con
  `Restart=on-failure`, para que sobreviva reinicios de la impresora.
- Verifica que el servicio quedó `active`; si no, imprime las últimas
  líneas de `journalctl` y aborta con mensaje claro.

## 5. Verificar que el túnel quedó activo

```bash
systemctl status cloudflared-moonraker --no-pager
journalctl -u cloudflared-moonraker -n 50 --no-pager
```

Y en el dashboard: **Zero Trust → Networks → Tunnels → Depto** debe
mostrar el conector como **"HEALTHY"**. Luego probar el hostname público
configurado en el paso 2 desde un navegador — debe pedir login de
Cloudflare Access (paso 3) antes de llegar a Moonraker.

## 6. Riesgo: actualización de firmware borra el binario

Las actualizaciones de firmware de Creality pueden sobrescribir el
sistema de archivos de la impresora, incluyendo `/usr/local/bin/cloudflared`
y el servicio `systemd` creado (riesgo ya identificado en el plan del
proyecto). Reinstalación rápida tras una actualización:

```bash
# Copiar de nuevo el script (o si sigue en /root/, solo re-ejecutarlo) y
# correr con el mismo token guardado en el gestor de secretos:
sudo /root/setup-printer-tunnel.sh '<CLOUDFLARE_TUNNEL_TOKEN>'
```

El script es idempotente: puede correrse de nuevo sin efectos secundarios
(reinstala el binario, reescribe el archivo de servicio y reinicia el
servicio). Guardar el token en un gestor de secretos propio para no
depender de recuperarlo de nuevo del dashboard cada vez.

## 7. Plan B: `cloudflared` fuera de la impresora

Si tras probar con la impresora real `cloudflared` no puede vivir de forma
estable en la propia Ender 3 V3 KE (por ejemplo si el firmware de Creality
resulta demasiado restrictivo, de solo lectura, o revierte cambios en cada
boot), la alternativa ya decidida en el proyecto es:

- Correr `cloudflared` en **otra máquina de la misma red LAN** (ej. un
  Raspberry Pi, un NAS, o cualquier equipo Linux/macOS/Windows ya
  disponible en la red "Depto").
- Configurar la ruta pública del túnel (paso 2) apuntando no a
  `localhost:7125` sino a **la IP LAN de la impresora**, por ejemplo
  `http://192.168.1.XX:7125`.
- El resto (Cloudflare Access, service token, verificación) queda
  igual — solo cambia dónde corre el conector, no cómo se protege ni
  cómo se consume desde `apps/web`/`apps/worker`.
- `docs/scripts/setup-printer-tunnel.sh` sirve igual en esa otra máquina
  (mismo binario arm64/amd64 según corresponda — ajustar `CF_ARCH` en el
  script si la máquina alternativa no es arm64); solo cambia el `Service`
  configurado en el paso 2 del túnel.
