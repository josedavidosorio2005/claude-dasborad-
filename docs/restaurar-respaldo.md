# Restaurar un respaldo de la base

Para dos casos: el **ensayo** (cada mes, dentro de AWS y sin tocar producción) y la **restauración de verdad** (si la base de producción
se daña o se pierde). Reemplaza el paso «Hay que restaurar desde un backup de S3» de `docs/historico/AWS_DEPLOY_REPORT.md`, que no
funciona: la llave del servidor solo puede **subir** respaldos, no listarlos ni bajarlos.

## Dónde están los respaldos

| Dónde | Cuáles |
| --- | --- |
| En el servidor, `/opt/inconexion/data/backups/` | Los últimos 14 |
| En S3, `db-backups/` | Diarios, 90 días |
| En S3, `db-backups-mensual/` | El del día 1 de cada mes, 24 meses |

El nombre lleva la fecha y la hora en UTC: `inconexion-20261217-031512.db` son las 22:15 del 16/12 en Colombia.

## Ensayo (cada mes)

Se hace en **CloudShell**, la terminal que trae la consola de AWS en el navegador. El respaldo tiene datos de pacientes, y así **no sale de la
cuenta de AWS**: pasa de S3 a una máquina temporal, se prueba y se borra. No se baja a ningún computador ni toca el servidor de producción. Lo
corre el usuario.

En la pantalla solo salen conteos, así que el resultado se puede copiar. Lo que no se hace: abrir la base, bajarla con «Download file» ni sacar
enlaces.

1. **Abrir CloudShell.** Consola de AWS → región **N. Virginia (us-east-1)**, arriba a la derecha → el ícono de la terminal, `>_`. Cada bloque se
   pega entero y se espera a que termine. Si pregunta por el texto de varias líneas, «Paste».

2. **Preparar**, todavía sin datos. Baja la versión de Node que usa producción, comprueba su huella, baja el
   código publicado y abre una base vacía, para saber que todo funciona antes de traer el respaldo.

   ```bash
   umask 077; mkdir -p /tmp/ensayo/tmp && cd /tmp/ensayo && export TMPDIR=/tmp/ensayo/tmp npm_config_cache=/tmp/ensayo/npm
   uname -m; df -h /tmp/ensayo | tail -1
   N=node-v24.24.0-linux-x64
   curl -fsSO https://nodejs.org/dist/v24.24.0/$N.tar.gz
   echo "dde10a3a9dc4b3a942ecd0aef322dd9ed3ad869eebe7988cfba8101efd6ea937  $N.tar.gz" | sha256sum -c && tar xf $N.tar.gz && export PATH="$PWD/$N/bin:$PATH"
   git clone -q --depth 1 https://github.com/josedavidosorio2005/claude-dasborad-.git sinco
   (cd sinco/server && npm ci --ignore-scripts --omit=dev --no-audit --no-fund && node -e "new (require('better-sqlite3'))(':memory:')") && node -v
   ```

   Debe decir `x86_64`; en la línea del disco, **2G o más en la cuarta columna**, lo libre; `node-v24.24.0-linux-x64.tar.gz: OK`; y al final
   `v24.24.0`. Si algo de eso no sale, no seguir: borrar (paso 5) y avisar.

3. **Traer el último respaldo**, de S3 a la máquina temporal.

   ```bash
   B=$(aws s3api list-buckets --query "Buckets[?starts_with(Name,'inconexion-backups-')].Name" --output text)
   F=$(aws s3 ls "s3://$B/db-backups/" | awk '{print $4}' | grep '^inconexion-.*\.db$' | sort | tail -1); echo "$F"
   aws s3 cp --only-show-errors "s3://$B/db-backups/$F" /tmp/ensayo/respaldo.db && ls -lh /tmp/ensayo/respaldo.db
   ```

   El nombre debe traer la fecha de hoy: las 22:15 de anoche son las 03:15 en UTC.

4. **Ensayar.**

   ```bash
   cd /tmp/ensayo/sinco && node scripts/respaldos/ensayar-restauracion.js /tmp/ensayo/respaldo.db
   ```

   Todas las líneas deben decir `OK` y la última, **`RESULTADO: TODO BIEN`**. Revisa que la base esté sana, que la app de hoy arranque con ella, que
   respondan los tableros de ORLANT, Aurora, HLM (2 sedes), MOBILIZE y SURA, y que ninguna tabla pierda filas. Usa una copia, que borra al final, sin
   secretos, sin AWS y con Wolkvox apagado. Copiar el resultado antes de seguir.

5. **Borrar todo**, también si algo falló.

   ```bash
   cd ~ && rm -rf /tmp/ensayo; ls -d /tmp/ensayo; find ~ /tmp -name '*.db' 2>/dev/null
   ```

   Debe decir que `/tmp/ensayo` no existe, y nada más. Después se cierra la pestaña.

6. **Comparar con el servidor**, el mismo día, antes de las 22:15 y sin un deploy en curso. GitHub → Actions → «Verificacion - restauracion real de un backup (produccion, solo
   lectura)» → Run workflow. Abre el último respaldo que quedó en el servidor, el mismo archivo que se subió a S3, e imprime ocho conteos: deben ser
   iguales a los del paso 4.

7. **Anotar el resultado** en la tabla de abajo.

| Si sale | Qué hacer |
| --- | --- |
| `AccessDenied` en el paso 3 | Ese usuario de la consola no puede leer los respaldos. Borrar (paso 5) y avisar; no se cambian permisos sobre la marcha |
| `MAL` en `integrity_check`, o «no abre como base de datos» | Repetir los pasos 3 y 4 con el respaldo anterior (en el paso 3, `tail -2 \| head -1` en lugar de `tail -1`) y avisar ese mismo día |
| «la app no arrancó con el respaldo» | Copiar la línea completa (trae el código del error, sin datos), borrar y avisar |
| La sesión se cerró: pasa a los 20 o 30 minutos sin tocarla | Lo que había en `/tmp` se borra con la sesión. Empezar otra vez en el paso 2 |

**Lo que este ensayo no prueba:** los pasos dentro del servidor (parar la app, cambiar el archivo y volver a arrancar), que piden una instancia aparte, ni
los PDF de actas y soportes, que viven en otros buckets.

En un computador, el guion se corre solo con una base **inventada**. Con `--navegador` abre además los tableros en pantalla.

| Fecha | Respaldo | Resultado |
| --- | --- | --- |
| 17/12/2026 | Base de demostración (1,7 MB), hecho con `scripts/backup.js` | TODO BIEN, 4 s |
| 28/12/2026 | Base inventada (1,3 MB), en un computador, corriendo de seguido los pasos 2 a 5. AWS, las descargas (Node, código y paquetes) y el `find` del paso 5 eran sustitutos locales. La línea de los paquetes se corrió después de verdad, aparte. Siguen sin probar el espacio y los permisos de CloudShell | TODO BIEN, 2 s |
| 28/12/2026 | **Uno real** de producción (223,6 MB), fuera de producción y sin conexión con ella, con `--esperado` y `--navegador` | TODO BIEN, 9 s: base sana, los ocho conteos iguales a los de ese día, la app 1.434.0 arranca en 1,2 s, los seis tableros abren en pantalla y ninguna tabla perdió filas |
| ⛔ pendiente | Uno real traído de S3, en CloudShell | Lo corre el usuario |

## Restauración de verdad (producción)

**Se decide con el usuario y la hace él**, por la consola SSH de Lightsail; nunca un workflow. **Se pierde todo lo que se cargó después del
respaldo.** La plataforma queda fuera de servicio unos minutos.

1. **Elegir el respaldo.** Si el servidor está bien, uno local, que es lo más rápido:

   ```bash
   cd /opt/inconexion && sudo ls -l data/backups
   R=/opt/inconexion/data/backups/inconexion-AAAAMMDD-HHMMSS.db
   ```

   Si hay que traerlo de S3, sacar en **CloudShell** un enlace que vence en 10 minutos. El enlace da acceso a toda la base: no se
   pega en ningún chat.

   ```bash
   B=$(aws s3api list-buckets --query "Buckets[?starts_with(Name,'inconexion-backups-')].Name" --output text)
   aws s3 ls "s3://$B/db-backups/" | tail -20
   aws s3 presign "s3://$B/db-backups/inconexion-AAAAMMDD-HHMMSS.db" --expires-in 600
   ```

   Y en el servidor, con el enlace entre comillas simples:

   ```bash
   cd /opt/inconexion && R=/opt/inconexion/data/backups/restaurar.db && sudo curl -fSo "$R" 'ENLACE'
   ```

2. **Revisarlo antes de parar nada.** Debe decir `integrity_check: ok` y traer usuarios.

   ```bash
   sudo chown 1000:1000 "$R"
   docker compose exec -T app node scripts/verificar-restore-backup.js --local "/app/server/data/backups/$(basename "$R")"
   ```

   Si la app no está corriendo, usar `docker compose run --rm --no-deps -T app` en lugar de `docker compose exec -T app`.

3. **Parar la app, apartar la base actual y poner el respaldo.** La actual se guarda, no se borra. Se apartan también sus archivos
   `-wal` y `-shm` (cambios sin pasar, que dañarían la restaurada) y `.orlant-nuevo` (la copia lista del tablero de ORLANT).

   ```bash
   docker compose stop app
   A=data/antes-de-restaurar-$(date -u +%Y%m%d-%H%M%S)
   sudo sh -c "mkdir $A && mv data/inconexion.db* $A/ && cp $R data/inconexion.db && chown 1000:1000 data/inconexion.db" && docker compose start app
   ```

   Si un comando falla, no sigue con los demás y la app no arranca: revisar el mensaje antes de repetir.

4. **Comprobar:** `https://sinco.inconexion.com.co/api/health` responde `ok:true`; entrar como administrador y abrir los 5 tableros.
5. **Después:** volver a cargar lo que falte desde la fecha del respaldo (los Excel por el Centro de cargas; lo de Wolkvox, con «Ejecutar
   ahora» en los meses que lo permiten), anotarlo en la bitácora y, cuando todo esté bien, borrar la carpeta `antes-de-restaurar-…` y
   `restaurar.db`.

**Para deshacer:** parar la app, apartar la base restaurada igual que en el paso 3, devolver los archivos de `antes-de-restaurar-…` a `data/`
y arrancar.

**Si se perdió la instancia:** crear la nueva con `docs/historico/AWS_DEPLOY_REPORT.md` §7 y seguir desde el paso 1 con el respaldo de S3. Los
secretos no están en el respaldo: viven en SSM. Los PDF de actas y los soportes de Talento humano tampoco: viven en sus buckets.
