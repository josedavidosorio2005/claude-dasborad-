# H-08, parte C: sudo con contraseña para `ubuntu` (preparado, SIN aplicar)

Preparado el 30/11/2026. **Nada de esto está aplicado.** Lo hace el usuario, a mano, desde la terminal SSH del
navegador de Lightsail, un paso a la vez. Estado general de H-08 (A, B y C): `docs/infraestructura.md`, sección
«Seguridad de la instancia (H-08)».

## Qué cambia

Hoy `ubuntu`, el usuario del deploy por SSH, tiene `sudo` total **sin contraseña**
(`ubuntu ALL=(ALL) NOPASSWD:ALL` en `/etc/sudoers.d/90-cloud-init-users`). Quien tenga la llave SSH de deploy
(el secreto `DEPLOY_SSH_KEY` de GitHub) es root al instante.

Después del cambio:

- `sudo` pide la **contraseña de `ubuntu`**, que guardas en tu gestor de contraseñas.
- Sin contraseña quedan **solo** los comandos fijos del respaldo que los workflows llaman con `sudo -n`. Son
  todos de lectura, salvo «correr el respaldo ya», que ejecuta un servicio de root con un comando fijo.
- El deploy no cambia: usa `docker` y `docker compose` sin `sudo`, porque `ubuntu` está en el grupo `docker`.

**Límite conocido:** el grupo `docker` equivale a root (se puede montar `/` en un contenedor). Esta parte C quita
el camino directo, pero no lo cierra del todo. Para cerrarlo hace falta un usuario de deploy aparte que solo pueda
ejecutar un script fijo (opción 2 del plan: cambia `deploy.yml` y los workflows de SSH, en un PR aparte y con OK).

## Qué comandos usa la plataforma con `sudo` (revisado en el repo el 30/11/2026)

Nada del código de la app ni de `deploy.yml` usa `sudo`. Solo lo usan estos workflows, por SSH como `ubuntu`:

| Workflow | Comando con `sudo -n` | ¿Es obligatorio? | Con la parte C |
|---|---|---|---|
| `respaldo-produccion.yml`, modo `respaldar-ahora` | `systemctl start inconexion-backup.service` | Sí, sin alternativa | **Excepción** |
| mismo | `systemctl show inconexion-backup.service -p Result --value` | Sí (`set -e`) | **Excepción** |
| mismo | `ls -1 /opt/inconexion/data/backups` | Sí | **Excepción** |
| mismo | `stat -c %s /opt/inconexion/data/backups/<respaldo>` | Sí (`set -e`) | **Excepción** |
| mismo | `journalctl -u inconexion-backup.service -n 30 --no-pager` | Sí (`set -e`) | **Excepción** |
| `salud-servidor.yml` (diario) y `respaldo-produccion.yml` modo `estado` | `test -d` / `ls -1` / `stat -c %Y` / `stat -c %s` de la carpeta de respaldos, `test -r` / `stat -c %s` de la base, `journalctl` (el mismo de arriba) | Solo si `ubuntu` no puede leerlos directo. Si el último respaldo no se encuentra, salud **falla** (`sin-backup-encontrado`) | **Excepción** (solo metadatos) |
| mismos | `systemctl is-active`, `is-enabled` y `show …` del timer y del servicio, `docker info`, `test -f /etc/systemd/system/…` | No: primero se intenta sin `sudo` y eso funciona | Sin cambio |
| `respaldo-produccion.yml`, modo `activar-timer` | `tee /etc/systemd/system/inconexion-backup.*`, `systemctl daemon-reload`, `systemctl enable --now inconexion-backup.timer` | Sí | **NO se exceptúa**: escribir unidades de systemd como root equivale a root. El timer ya está `enabled` (salud del 29/11). Si algún día hay que reinstalarlo, se hace a mano con la contraseña |
| `dominio-produccion.yml` (modos `revisar` y `quitar`) | `crontab -l -u root`, `crontab -u root -`, `grep` en `/etc/cron.*`, `systemctl stop`/`disable` de unidades viejas | No: falla en silencio (`2>/dev/null`, `\|\| true`, `\|\| echo`) | Se salta esa limpieza de cron de root (restos de duckdns, ya retirado) |
| `audit-instance.yml` | `sudo -n -l`, `test`/`stat`/`find` de `/root/.aws` y `/opt/inconexion/aws` | No (tiene alternativa sin `sudo`) | Mostrará «sin sudo sin password» y menos detalle en `/root` |
| `fase134-inventario.yml` (de un solo uso; retirado el 17/12/2026, D10) | `ls -1` y `stat -c %Y` de la carpeta de respaldos | Sí | Cubierto por las excepciones |

## Contenido exacto de `/etc/sudoers.d/91-inconexion-respaldo`

```
# H-08 parte C (docs/h08-parte-c-sudo.md, 30/11/2026). Lo UNICO que ubuntu corre con sudo SIN contraseña:
# los comandos fijos del respaldo que llaman los workflows por SSH (respaldo-produccion.yml, salud-servidor.yml,
# fase134-inventario.yml). Todo lo demas con sudo pide la contraseña de ubuntu.
Cmnd_Alias INCO_RESPALDO = \
    /usr/bin/systemctl start inconexion-backup.service, \
    /usr/bin/systemctl show inconexion-backup.service -p Result --value, \
    /usr/bin/journalctl -u inconexion-backup.service -n 30 --no-pager, \
    /usr/bin/test -d /opt/inconexion/data/backups, \
    /usr/bin/ls -1 /opt/inconexion/data/backups, \
    /usr/bin/stat -c %s /opt/inconexion/data/backups/inconexion-*.db, \
    /usr/bin/stat -c %Y /opt/inconexion/data/backups/inconexion-*.db, \
    /usr/bin/test -r /opt/inconexion/data/inconexion.db, \
    /usr/bin/stat -c %s /opt/inconexion/data/inconexion.db
ubuntu ALL=(root) NOPASSWD: INCO_RESPALDO
```

Notas:

- Los argumentos tienen que coincidir **exactamente** con los de los workflows. Si alguien cambia uno de esos
  comandos en un workflow, hay que cambiar también esta lista.
- `inconexion-*.db`: en sudoers el `*` puede abarcar varios argumentos. En el peor caso, eso deja leer el tamaño
  o la fecha de otro archivo (solo metadatos, nunca el contenido). Se acepta.
- `systemctl start inconexion-backup.service` corre como root el comando fijo de la unidad
  (`docker compose … exec -T app node scripts/backup.js --keep 14`). La unidad solo se puede reescribir con la
  contraseña.
- Las rutas `/usr/bin/…` son las de Ubuntu. El paso 6 las comprueba antes de tocar nada.

## Paso a paso (terminal SSH del navegador de Lightsail)

**Antes de empezar:**

- Hazlo lejos del respaldo de las 10:15 p. m. (03:15 UTC, la hora del servidor), de las consultas de Wolkvox (00:05, 7:00 y
  13:00, todo en hora de Colombia) y de cualquier deploy o merge en curso.
- Opcional, como red extra: en Lightsail → `inconexion-prod` → pestaña **Instantáneas** → **Crear instantánea**.

1. En la consola de AWS → **Lightsail** → instancia `inconexion-prod` → **Conectarse mediante SSH**. Se abre la
   **ventana 1**.
2. En la ventana 1, vuelve root y **déjala abierta hasta el final**. Es tu red de seguridad:
   ```
   sudo -i
   ```
3. Mira cómo está hoy (todo de lectura):
   ```
   ls -l /etc/sudoers.d/
   cat /etc/sudoers.d/90-cloud-init-users
   grep -rn ubuntu /etc/sudoers /etc/sudoers.d/
   id ubuntu
   ```
   Esperado: una sola línea `ubuntu ALL=(ALL) NOPASSWD:ALL`, en `90-cloud-init-users`, y `ubuntu` en los grupos
   `sudo` y `docker`. **Si `ubuntu` aparece en otro archivo o con otra regla, detente y avísame.**
4. Respalda la carpeta tal como está:
   ```
   mkdir -p /root/h08-respaldo && cp -a /etc/sudoers.d /root/h08-respaldo/sudoers.d-$(date +%Y%m%d-%H%M) && ls /root/h08-respaldo/
   ```
5. Ponle contraseña a `ubuntu` y guárdala en tu gestor de contraseñas. **Nunca va al chat ni al repo.**
   ```
   passwd ubuntu
   ```
6. Comprueba las rutas de los comandos. Las 5 deben empezar por `/usr/bin/`:
   ```
   for c in systemctl journalctl test ls stat; do sudo -u ubuntu sh -c "command -v $c"; done
   ```
   Si alguna sale distinta (por ejemplo `/bin/ls`), detente y avísame.
7. Crea el archivo de excepciones. Se abre el editor nano: pega el contenido exacto de la sección de arriba,
   guarda con `Ctrl+O` y Enter, y sal con `Ctrl+X`. `visudo` revisa la sintaxis al guardar.
   ```
   EDITOR=nano visudo -f /etc/sudoers.d/91-inconexion-respaldo
   chmod 0440 /etc/sudoers.d/91-inconexion-respaldo
   visudo -cf /etc/sudoers.d/91-inconexion-respaldo
   ```
   Esperado: `parsed OK`.
8. Quita el «sin contraseña» general. En nano, cambia `ubuntu ALL=(ALL) NOPASSWD:ALL` por
   `ubuntu ALL=(ALL) ALL`, guarda y sal:
   ```
   EDITOR=nano visudo -f /etc/sudoers.d/90-cloud-init-users
   visudo -c
   ```
   Esperado: todos los archivos con `parsed OK`.
9. **Sin cerrar la ventana 1**, abre **otra** sesión con **Conectarse mediante SSH** (ventana 2, como `ubuntu`).
   Pruebas, en orden:
   ```
   sudo -n true; echo "codigo=$?"
   ```
   Esperado: «a password is required» y `codigo=1`.
   ```
   sudo -n systemctl show inconexion-backup.service -p Result --value
   sudo -n test -d /opt/inconexion/data/backups && echo carpeta-ok
   U=$(sudo -n ls -1 /opt/inconexion/data/backups | grep -E '^inconexion-[0-9]{8}-[0-9]{6}\.db$' | sort | tail -1); echo "$U"
   sudo -n stat -c %s "/opt/inconexion/data/backups/$U"
   sudo -n stat -c %Y "/opt/inconexion/data/backups/$U"
   sudo -n test -r /opt/inconexion/data/inconexion.db && echo base-ok
   sudo -n stat -c %s /opt/inconexion/data/inconexion.db
   sudo -n journalctl -u inconexion-backup.service -n 30 --no-pager | grep -c backup
   ```
   Esperado: `success`, `carpeta-ok`, el nombre del último respaldo, dos números, `base-ok`, otro número y un
   conteo mayor que 0. Ninguna debe pedir contraseña.
   ```
   docker ps --format '{{.Names}}'
   cd /opt/inconexion && docker compose ps
   ```
   Esperado: el contenedor de la app arriba, sin `sudo`. Así se confirma que el deploy sigue funcionando.
   ```
   sudo true; echo "codigo=$?"
   ```
   Esperado: pide la contraseña de `ubuntu`; con ella, `codigo=0`.
10. Si **todo** salió como se esperaba, cierra la ventana 2 y, en la ventana 1, escribe `exit` dos veces.
11. Avísame «listo C». Con tu OK, desde GitHub corro de lectura:
    - `salud-servidor.yml`, que debe salir en verde;
    - `respaldo-produccion.yml` en modo `estado`.

    El siguiente respaldo automático y el deploy siguiente confirman el resto.

## Cómo deshacerlo

**A. Con la ventana 1 (root) todavía abierta.** Es lo normal si algo de la prueba 9 falla:
```
cp -a /root/h08-respaldo/sudoers.d-*/90-cloud-init-users /etc/sudoers.d/90-cloud-init-users
rm -f /etc/sudoers.d/91-inconexion-respaldo
visudo -c
```
Con eso `ubuntu` vuelve a tener `sudo` sin contraseña, como antes. Compruébalo en otra sesión con `sudo -n true`
(debe salir sin error).

**B. Sin la ventana 1, pero con la contraseña de `ubuntu`:** los mismos tres comandos, cada uno con `sudo`
delante, escribiendo la contraseña cuando la pida.

**C. Sin root y sin la contraseña.** Por ejemplo, si un error de sintaxis deja `sudo` inutilizable, o si se
perdió la contraseña. `ubuntu` sigue en el grupo `docker`, así que se puede reparar con la imagen de la app, que ya
está en el servidor:
```
IMG=$(docker images --format '{{.Repository}}:{{.Tag}}' | grep inconexion | grep -v '<none>' | head -1); echo "$IMG"
docker run --rm --user 0 -v /etc/sudoers.d:/x -v /root/h08-respaldo:/r:ro --entrypoint sh "$IMG" -c 'cp /r/sudoers.d-*/90-cloud-init-users /x/90-cloud-init-users && rm -f /x/91-inconexion-respaldo && chmod 0440 /x/90-cloud-init-users && ls -l /x'
sudo -n true && echo "sudo restaurado"
```
Si `/root/h08-respaldo` no existiera, en lugar del `cp`:
`echo 'ubuntu ALL=(ALL) NOPASSWD:ALL' > /x/90-cloud-init-users`.

**D. Último recurso:** restaurar la instantánea del paso «Antes de empezar». Crea una instancia nueva: hay que
mover la IP estática y el disco de datos, así que avísame antes.
