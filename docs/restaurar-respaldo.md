# Restaurar un respaldo de la base

Para dos casos: el **ensayo** (cada mes, en un equipo y sin tocar producción) y la **restauración de verdad** (si la base de producción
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

1. **Bajar un respaldo de S3** (lo hace el usuario): consola de AWS → S3 → el bucket `inconexion-backups-…` → `db-backups/` → el archivo →
   **Descargar**. Guardarlo fuera del repo. Trae datos reales: no se sube a ningún lado ni se manda por chat o correo.
2. **Correr el ensayo**, con `npm ci` ya hecho en `server/`:

   ```bash
   node scripts/respaldos/ensayar-restauracion.js "C:/ruta/inconexion-AAAAMMDD-HHMMSS.db" --navegador
   ```

   - Trabaja sobre una copia temporal, que borra al final. No usa secretos, AWS ni Wolkvox, y solo imprime conteos.
   - Revisa que la base esté sana, que la app de hoy arranque con ella, que abran los tableros de ORLANT, Aurora, HLM (2 sedes), MOBILIZE y
     SURA, y que ninguna tabla pierda filas.
   - Debe terminar en **`RESULTADO: TODO BIEN`**.
3. **Comparar los conteos con producción.** El workflow «Respaldo de produccion», modo `respaldar-ahora`, imprime los de ese respaldo en su
   registro. Con esos números en un archivo, el ensayo los exige: `--esperado conteos.json`. Para el del **16/12/2026 a las 16:58 UTC**:

   ```json
   {"users":90,"dashboard_cargas":6,"monitoreos":1476,"tipificaciones":272398,"agendas":50915,"inasistencias":1359,"efectividad_agendamiento":0,"efectividad_citas":0}
   ```
4. **Borrar el archivo descargado** (también de la papelera) y anotar el resultado abajo.

| Fecha | Respaldo | Resultado |
| --- | --- | --- |
| 17/12/2026 | Base de demostración (1,7 MB), hecho con `scripts/backup.js` | TODO BIEN, 4 s |
| ⛔ pendiente | Uno real, de S3 | Lo tiene que bajar el usuario |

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
