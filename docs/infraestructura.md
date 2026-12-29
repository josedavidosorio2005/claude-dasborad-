# Infraestructura — estado vigente (Fase 112)

Extracto vigente de `AWS_DEPLOY_REPORT.md` §14 (que se archivó completo en
`docs/historico/AWS_DEPLOY_REPORT.md` — ahí está el runbook paso a paso,
los costos estimados y la comparación de arquitecturas). Este documento es
corto a propósito: solo lo que sigue siendo cierto hoy. Para el detalle de
cómo se llegó aquí, o para reconstruir todo desde cero, usar el histórico.

## Cuenta AWS y dominio

- **Cuenta AWS vigente:** ver SSM / consola (`us-east-1`). La cuenta original
  (ver SSM / consola) quedó solo con un bucket S3 de backups viejos y los
  usuarios/rol IAM — sin instancia activa (confirmado Fase 93,
  29/09/2026).
- **Dominio único de producción: `https://sinco.inconexion.com.co`**
  (desde la Fase 139, 13/10/2026; el dominio anterior se retiró a
  propósito — su registro DNS ya no existe. duckdns se retiró el
  29/09/2026, Fase 93 — no volver a usar ninguno de los dos). Para
  agregar/quitar un dominio, el workflow `dominio-produccion.yml` — nunca
  a mano (ver `CLAUDE.md`).

## Recursos (cuenta vigente: ver SSM / consola)

| Recurso | Valor |
|---|---|
| Instancia Lightsail | `inconexion-prod`, `micro_3_0`, `us-east-1a` |
| Disco de datos | `inconexion-data`, 20 GB, montado por UUID en `/opt/inconexion/data` |
| ECR | repositorio `inconexion` en `us-east-1` (URI: ver SSM / consola) |
| S3 backups | bucket de respaldos (nombre: ver SSM / consola) (versionado activo) |
| SSM `/inconexion/prod/*` | `JWT_SECRET`, `CORS_ORIGIN`, `MASTER_ADMIN_USER`, `MASTER_ADMIN_PASSWORD_HASH`; desde la Fase W2, `WOLKVOX_MOBILIZE_TOKEN` y `WOLKVOX_MOBILIZE_SERVIDOR` (SecureString con `alias/aws/ssm`, creados por el usuario en la consola el 17/11/2026; `secrets.js` carga todo lo que empiece por `WOLKVOX_` y `/wolkvox/estado` dice «Sí»; la conexión con Wolkvox desde producción funciona desde el 18/11/2026; el bloqueo de red del 17/11 quedó resuelto); desde entonces también los de ORLANT, Aurora y HLM (`WOLKVOX_ORLANT_*`, `WOLKVOX_AURORA_*`, `WOLKVOX_HLM_*`). Los valores nunca van al repo |
| IAM rol de deploy (OIDC) | `inconexion-github-deploy` |
| IAM usuario de instancia | `inconexion-instance` (access key, no rol — Lightsail no soporta instance profiles; rotar periódicamente). Estado de permisos, llaves y sudo: sección «Seguridad de la instancia (H-08)» |

## Cómo se despliega

1. Push a `main` → workflow `CI` (tests Node 24 + `docker-build`) en verde.
2. `deploy.yml` se dispara solo si `CI` terminó OK en `main` (OIDC a AWS,
   sin claves de larga duración para el paso de build/push): build + push
   a ECR (`:sha` y `:latest`) → SSH a la instancia → `docker system prune
   -af` (Fase 111, evita quedarse sin disco al extraer la imagen nueva) →
   `docker compose pull && up -d` → espera a `/api/health` → `docker
   image prune -f`.
3. Monitor automático post-deploy: `.github/workflows/monitor-produccion.yml`
   revisa producción desde afuera cada 15 min + botón manual — `/api/health`,
   tiempo de respuesta, certificado TLS, redirección HTTP→HTTPS. Abre/
   comenta/cierra solo el issue "Producción caída o con problemas". No
   toca AWS ni secretos.
4. Salud del servidor (Fase 113, Tema C): `.github/workflows/salud-servidor.yml`
   revisa POR DENTRO del servidor una vez al día (6 a.m. Colombia) + botón
   manual, solo lectura, vía SSH (mismo mecanismo OIDC + puerto 22
   temporal que `audit-instance.yml`): disco (sistema y `/opt/inconexion/data`),
   memoria, imágenes Docker, tamaño de la base, fecha/tamaño del último
   respaldo local, estado de `inconexion-backup.timer`/`.service` (is-active
   **e is-enabled** desde la Fase 114 — is-active solo no bastaba: un timer
   puede estar activo y aun así nunca haberse habilitado para sobrevivir un
   reinicio) (incluida la subida a S3 según su log) y días de certificado
   TLS. Abre/comenta/cierra el issue "Salud del servidor con problemas"
   (etiqueta `servidor`) si un disco pasa 80 %, el último respaldo tiene más
   de 26 h, el servicio de respaldo no terminó en éxito, el timer no está
   `enabled`, o el certificado tiene menos de 14 días. Ver `CLAUDE.md` para
   el detalle completo.

## Respaldos: cómo se instalan, activan y verifican

Los respaldos (`scripts/backup.js`: copia local con `better-sqlite3`
`db.backup()` + subida a S3 si `BACKUP_S3_BUCKET` está definido) corren por
un timer systemd — `deploy/inconexion-backup.service`/`.timer` en el repo —
pero **instalar y habilitar esas 2 unidades en una instancia nueva es un
paso manual** (no lo hace `deploy.yml`, que solo despliega la app vía
Docker). Si se crea o reemplaza la instancia de Lightsail, hay que repetir
esto — es justo lo que no se repitió tras la migración de cuenta AWS que
dejó el timer sin habilitar (hallazgo de la Fase 113, resuelto en la
Fase 114, ver `docs/pendientes.md`/`docs/historico/progress-fases.md`).

`.github/workflows/respaldo-produccion.yml` (Fase 114) es la única forma
auditada de hacerlo — nunca a mano por SSH fuera de este pipeline. Mismo
mecanismo OIDC + puerto 22 temporal de siempre. 3 modos manuales
(`workflow_dispatch`, input `modo`):

- **`estado`** (solo lectura): si los 2 archivos de unidad existen en
  `/etc/systemd/system/`, `is-enabled`/`is-active` del timer, próxima
  corrida, resultado y fecha de la última corrida del servicio, fecha/tamaño
  del último respaldo local, y si la última subida a S3 dijo OK o error.
- **`respaldar-ahora`**: corre `inconexion-backup.service` una sola vez (lo
  mismo que haría el timer esa noche) y verifica el respaldo nuevo con
  `docker compose exec -T app node scripts/verificar-restore-backup.js
  --local <ruta>` — `integrity_check` + conteo de filas por tabla (solo
  números), **sin sacar el archivo del servidor**.
- **`activar-timer`**: copia el contenido actual de
  `deploy/inconexion-backup.{service,timer}` (del propio repo, vía
  `actions/checkout` — nunca texto hardcodeado en el workflow) a
  `/etc/systemd/system/`, `daemon-reload`, y
  `systemctl enable --now inconexion-backup.timer`. Idempotente: correrlo
  de nuevo con los mismos archivos no cambia nada.

Solo imprime estados/fechas/tamaños/conteos — nunca una fila real, el
nombre exacto de un archivo de respaldo, ni sube la base/el respaldo como
artifact de GitHub (el repo es público).

Secrets/variables de GitHub Actions: `AWS_DEPLOY_ROLE_ARN`,
`DEPLOY_SSH_HOST`, `DEPLOY_SSH_USER`, `DEPLOY_SSH_KEY`,
`DEPLOY_SSH_HOST_KEY` (secrets), `AWS_REGION` (variable). Nunca se imprimen
ni se piden por variable de entorno en texto plano en un comando que quede en
el historial.

### Retención de los respaldos en S3 (decisión del usuario, 17/12/2026)

Cómo restaurar uno, de ensayo o de verdad: [`docs/restaurar-respaldo.md`](restaurar-respaldo.md).

- **Diarios, 90 días** (`db-backups/`) y **uno mensual, 24 meses** (`db-backups-mensual/`). En el servidor siguen las últimas 14 copias.
- `scripts/backup.js` sube el respaldo del **día 1** a los dos prefijos, con cifrado AES256. El servidor trabaja en UTC: el del día 1 a
  las 03:15 son las 22:15 del último día del mes en Colombia, es decir, el cierre del mes.
- **Lo que vence lo borra la regla de ciclo de vida del bucket**, no la app. El bucket tiene versionado, así que la regla también borra las
  versiones viejas a los 7 días de vencer; sin eso, los archivos quedarían ocultos y ocupando espacio.
- **Permiso:** la instancia necesita `s3:PutObject` también en `db-backups-mensual/*` (`deploy/iam-policy-instance.json`). Si falta, el
  respaldo diario sube igual, y «Salud del servidor» abre su aviso el día 1.
- Si un mes queda sin copia (por ejemplo, el servidor estaba apagado el día 1), el paso (a) la crea con el primer respaldo de ese mes.

**Puesta en marcha: hecha por el usuario el 17/12/2026**, con 4 copias mensuales (septiembre a diciembre), la regla activa y el permiso
`RespaldoMensualS3`. Los comandos quedan para repetirla (CloudShell, en este orden y en la misma sesión). Con la regla ya puesta, (c)
la muestra en lugar de `NoSuchLifecycleConfiguration`.

(a) Copiar el primer respaldo de cada mes. Se puede repetir: no duplica lo que ya está.

```bash
export AWS_PAGER=""; B=$(aws s3api list-buckets --query "Buckets[?starts_with(Name,'inconexion-backups-')].Name" --output text); echo "Bucket: $B"
aws s3api list-objects-v2 --bucket "$B" --prefix db-backups/ --query 'Contents[].[Key]' --output text | grep -E '/inconexion-[0-9]{8}-[0-9]{6}\.db$' | sort | awk -F'inconexion-' '!v[substr($2,1,6)]++' > ~/mensuales.txt; cat ~/mensuales.txt
while read -r K; do N="db-backups-mensual/${K##*/}"; if aws s3api head-object --bucket "$B" --key "$N" >/dev/null 2>&1; then echo "ya estaba  $N"; else aws s3api copy-object --bucket "$B" --copy-source "$B/$K" --key "$N" --server-side-encryption AES256 >/dev/null </dev/null && echo "copiado    $N"; fi; done < ~/mensuales.txt
```

(b) Verificar que cada copia tenga el mismo tamaño, la misma huella (ETag) y AES256. Debe terminar en «TODO BIEN».

```bash
rm -f ~/mensuales.ok; M=0; T=0; while read -r K; do T=$((T+1)); Q='[ContentLength,ETag,ServerSideEncryption]'; X=$(aws s3api head-object --bucket "$B" --key "$K" --query "$Q" --output text </dev/null); Y=$(aws s3api head-object --bucket "$B" --key "db-backups-mensual/${K##*/}" --query "$Q" --output text </dev/null); if [ -n "$X" ] && [ "$X" = "$Y" ] && [[ "$Y" == *AES256 ]]; then echo "IGUAL  ${K##*/}  $Y"; else echo "MAL    ${K##*/}  original: $X  copia: $Y"; M=1; fi; done < ~/mensuales.txt; if [ "$T" -gt 0 ] && [ "$M" = 0 ]; then touch ~/mensuales.ok; echo "TODO BIEN: $T copias"; else echo "NO SIGA con la regla"; fi
```

(c) Primero, ver qué borraría la regla el primer día y que no haya ya otra regla (`NoSuchLifecycleConfiguration` es lo esperado; si
sale una, no seguir: el comando siguiente la reemplaza).

```bash
C=$(date -u -d "$(date -u +%F) -89 days" +%F); echo "El primer día se borran los anteriores a $C (UTC):"; aws s3api list-objects-v2 --bucket "$B" --prefix db-backups/ --query 'Contents[].[LastModified,Size,Key]' --output text | awk -v c="$C" '$1 < c' | tee ~/vencen.txt; echo "Archivos: $(wc -l < ~/vencen.txt)"
aws s3api get-bucket-versioning --bucket "$B"; aws s3api get-bucket-lifecycle-configuration --bucket "$B"
```

Después, aplicarla. Solo corre si (b) terminó en «TODO BIEN».

```bash
[ -f ~/mensuales.ok ] && aws s3api put-bucket-lifecycle-configuration --bucket "$B" --lifecycle-configuration '{"Rules":[{"ID":"respaldos-diarios-90-dias","Status":"Enabled","Filter":{"Prefix":"db-backups/"},"Expiration":{"Days":90},"NoncurrentVersionExpiration":{"NoncurrentDays":7}},{"ID":"respaldos-mensuales-730-dias","Status":"Enabled","Filter":{"Prefix":"db-backups-mensual/"},"Expiration":{"Days":730},"NoncurrentVersionExpiration":{"NoncurrentDays":7}}]}' && aws s3api get-bucket-lifecycle-configuration --bucket "$B"
```

(d) El permiso de la instancia, antes del 01/01/2027. Agrega una política aparte, sin tocar las que hay; las dos líneas deben decir
`allowed`.

```bash
aws iam put-user-policy --user-name inconexion-instance --policy-name RespaldoMensualS3 --policy-document "{\"Version\":\"2012-10-17\",\"Statement\":[{\"Sid\":\"SubirRespaldoMensual\",\"Effect\":\"Allow\",\"Action\":\"s3:PutObject\",\"Resource\":\"arn:aws:s3:::$B/db-backups-mensual/*\"}]}" && aws iam simulate-principal-policy --policy-source-arn "$(aws iam get-user --user-name inconexion-instance --query User.Arn --output text)" --action-names s3:PutObject --resource-arns "arn:aws:s3:::$B/db-backups-mensual/x.db" "arn:aws:s3:::$B/db-backups/x.db" --query 'EvaluationResults[].[EvalResourceName,EvalDecision]' --output text
```

### SSH desde los workflows (revisión D1/D2, 14/12/2026)

Los 7 workflows que entran al servidor (deploy, salud, respaldo, dominio,
auditoría, inventario, limpieza, seed y verificación del restore) usan la
acción del repo `.github/actions/ssh-servidor`: el cliente `ssh` del runner
(no descarga ningún binario) con `StrictHostKeyChecking=yes` contra la llave
pública del servidor guardada en el secreto `DEPLOY_SSH_HOST_KEY`. Antes
usaban `appleboy/ssh-action`, que bajaba `drone-ssh` sin comprobar su huella
(D1) y no verificaba la llave del servidor (D2). Lo comprueba
`server/tests/d1-d2-ssh-workflows-14dic.test.js`.

- **Qué guarda `DEPLOY_SSH_HOST_KEY`:** una o más líneas `algoritmo llave`
  (por ejemplo `ssh-ed25519 AAAA…`), la parte pública de las llaves de host de
  la instancia. No es una contraseña, pero va como secreto para no publicar
  nada que ayude a ubicar el servidor. La acción acepta las líneas tal como
  las da Lightsail (con el algoritmo repetido o con el servidor delante).
- **De dónde sale (así se hizo el 14/12/2026):** `ssh-keyscan -T 10 -t
  ed25519 sinco.inconexion.com.co` desde un equipo al que el firewall de
  Lightsail le permite el puerto 22 (solo hace el intercambio de llaves: no
  inicia sesión ni corre nada). Se guarda solo `ssh-ed25519 AAAA…` con
  `gh secret set DEPLOY_SSH_HOST_KEY < archivo`, sin imprimirla. Para
  descartar un engaño en el camino, la huella (`ssh-keygen -lf archivo`) debe
  ser la misma que da `ssh-keygen -lf /etc/ssh/ssh_host_ed25519_key.pub` en
  el SSH del navegador de Lightsail. El comando de CloudShell
  `aws lightsail get-instance-access-details … --query
  'accessDetails.hostKeys[]…'` salió **vacío** para esta instancia (y además
  hace que AWS emita una llave temporal de acceso): no sirve aquí.
- **Si falta o no coincide:** la acción no se conecta y el paso falla con
  «Falta el secreto DEPLOY_SSH_HOST_KEY…» o «la llave del servidor no
  coincide…». Pasa si la instancia se recrea o cambian sus llaves de host: se
  vuelve a sacar la llave como arriba y se actualiza el secreto.
- **Probar un workflow desde una rama no sirve:** el rol de AWS solo acepta
  OIDC de `main` («Not authorized to perform sts:AssumeRoleWithWebIdentity»
  desde cualquier otra rama), así que un workflow con AWS falla antes de
  llegar al servidor. La prueba real es la primera corrida desde `main`.

### El puerto 22 en los workflows (revisión D7, 14/12/2026)

El 22 de la instancia solo deja entrar la IP de la oficina. Cada workflow con
SSH agrega la IP de su runner justo antes de entrar y deja el firewall como
estaba al final. Lo hace la acción del repo `.github/actions/puerto-22`, con
`accion: abrir` antes del primer paso SSH y `accion: cerrar` al final, con
`if: always() && steps.fw.outcome != 'skipped'`.

- **Nunca imprime una IP:** el repo es público y sus logs también. Antes de
  D7 la IP del runner y la de la oficina salían por cuatro lados: los `echo`,
  la respuesta de `put-instance-public-ports` (`operationDetails`), el
  encabezado `env:` del paso de cerrar y el «Puerto 22 tras revertir». Ahora el
  estado previo va a un archivo del runner, las respuestas de AWS a
  `/dev/null`, y la IP del runner y las del 22 se enmascaran.
- **Comprueba al cerrar** que el 22 quedó igual que antes (sin imprimirlo). Si
  no, el paso falla con «El puerto 22 no quedó igual…»: hay que revisar el
  firewall en la consola de Lightsail.
- Los logs de corridas viejas (antes de D7) siguen mostrando esas IPs mientras
  GitHub los guarde (90 días por defecto); borrarlos lo decide el usuario.
- Lo comprueba `server/tests/d7-sin-ips-en-logs-14dic.test.js` (en CI también
  corre la acción con un `aws` falso e IPs inventadas).

### Contenedores: versiones fijas, límites y endurecimiento (revisión D4, D5, D6 y D16, 14/12/2026)

- **Versiones fijas (D4, D5):** Caddy va como `caddy:<versión>@sha256:…` (antes `caddy:2`, la 2.x del día en cada
  deploy) y las 2 bases de Node como `node:<versión>-bookworm[-slim]@sha256:…` en las líneas `FROM` de
  `server/Dockerfile`; `ci.yml` y `deploy.yml` las leen de ahí. Actualizar es cambiar versión y digest a propósito
  (`docker buildx imagetools inspect <imagen>:<versión>`), en un PR con CI:
  - Caddy: en `deploy/docker-compose.override.yml`, `deploy/docker-compose.prod.yml` y `docker-compose.yml` (una
    prueba exige que coincidan);
  - Node: las 2 líneas `FROM` (misma versión en las dos). El digest es el mismo en los 3 registros, pero ECR Public
    puede tardar en tener una versión nueva: CI y el deploy prueban los registros en orden.
- **El compose de la instancia no se toca.** `/opt/inconexion/docker-compose.yml` se copió de la plantilla y tiene
  ajustes hechos a mano (por ejemplo, de dónde sale la imagen cuando no se exporta `INCONEXION_IMAGE`). Lo que manda
  el repo va en **`deploy/docker-compose.override.yml`**: cada deploy lo copia a
  `/opt/inconexion/docker-compose.override.yml` y `docker compose` (sin `-f`) lo mezcla solo encima. En el deploy:
  - llega en base64 y se comprueba su sha256; si es igual al que ya está, no se hace nada más;
  - si cambió, se valida con `docker compose -f docker-compose.yml -f <nuevo> config -q` (si no es válido, no se
    cambia nada), se respalda el anterior en `respaldos-config/` (quedan los 20 más recientes) y se pone el nuevo;
  - después de `up -d`, la app tiene que responder `/api/health` y, 10 s después, seguir respondiendo, con Caddy
    corriendo y ninguno de los dos reiniciado. Si no, vuelve al override anterior, `up -d` otra vez y el deploy
    termina en rojo. Lo mismo si falla el `pull`;
  - imprime los límites de cada contenedor y la memoria que usa, antes y después.
- **Límites (D6), pensados para 913 MB de RAM y 2 GiB de swap:**
  - app: 640 MB de RAM y 1 GB con swap, con `NODE_OPTIONS=--max-old-space-size=448`. Con el límite, Node 24 bajaría
    solo su tope de memoria de JavaScript de 505 a 368 MB; con 448 queda en 496 MB. Probado en local con la imagen y
    los mismos límites: un cuerpo JSON de 61 MB (el tope de SURA es 40 MB) llegó a 431 MB, sin reinicio;
  - Caddy: 256 MB y 512 MB con swap (usa unos 15 MB);
  - si la app se pasa, el kernel la mata dentro de su contenedor y Docker la reinicia, sin tumbar Caddy, Docker ni
    sshd.
- **Endurecimiento (D6):** los dos con `no-new-privileges` y `cap_drop: [ALL]`; Caddy solo con `NET_BIND_SERVICE`
  (para abrir 80 y 443). Sin `read_only`: la verificación de respaldos copia la base a `/tmp`, y un tmpfs la pondría
  en la RAM.
- **Imagen final (D16):** sin npm, npx, corepack, yarn ni curl; el código es de root y el usuario `node` solo es
  dueño de `/app/server/data` (el volumen). El healthcheck usa `node` (en la imagen y en el override). CI lo revisa
  en cada PR y arranca la imagen con los mismos límites.
- **Deshacer los límites con un PR:** dejar `deploy/docker-compose.override.yml` solo con `services: {}` (o quitar lo
  que sobre); el deploy lo aplica con respaldo. **Un `git revert` de este cambio no basta:** el deploy de antes no conoce
  el override, así que el archivo queda en la instancia y `docker compose` lo sigue aplicando.
- **Deshacerlo a mano** (si hiciera falta sin redesplegar): en `/opt/inconexion`, devolver el respaldo de
  `respaldos-config/` (o borrar `docker-compose.override.yml`) y `docker compose up -d`. Ojo: sin el override, el
  healthcheck del compose de la instancia usa curl, que la imagen nueva ya no trae (el contenedor quedaría
  «unhealthy», aunque siga atendiendo).

### Memoria: cuándo mirar y cuándo actuar (29/12/2026)

«Salud del servidor» imprime la memoria cada mañana y con el botón, pero **no avisa por ella**: solo por los discos, el respaldo y el certificado. Tampoco mide el swap. Estos límites salen de lo medido en diciembre (entre 43 % y 67 %):

| Señal | Qué hacer |
|---|---|
| Hasta 74 % | Nada |
| 75 % o más, dos días seguidos | Mirar qué creció: `docker stats --no-stream` en el servidor, y si empezó con una versión nueva |
| 85 % o más | Pasar a 2 GB: [`servidor-2gb.md`](servidor-2gb.md) |
| La app pasa de 512 de sus 640 MB, o se reinicia sola | Lo mismo, aunque el total esté por debajo |

**Para que avise sola,** sin tocar código: una alarma en la consola de CloudWatch. La crea el usuario.

1. CloudWatch (`us-east-1`) › **Alarms** › **Create alarm** › **Select metric** › `InConexion/EC2` › `mem_used_percent`. Si no sale, el agente no está mandando datos: parar ahí y revisarlo.
2. Promedio de 5 minutos, **mayor o igual a 85**, en 3 de 3 mediciones. Así no avisa por un pico corto.
3. En la acción, crear un aviso por correo y confirmar el mensaje que llega.

AWS no cobra las primeras 10 alarmas. La otra opción es que falle «Salud del servidor»: toca un workflow, así que necesita el OK del usuario, y mira solo una vez al día.

**El disco de datos también crece:** pasó de 11 % a 24 % entre el 28/11 y el 29/12, porque la base subió (de 177 a 244 MB desde el 03/12) y se guardan varias copias. A ese ritmo llegaría al 80 % hacia mayo de 2027. Para eso sí hay aviso automático.

## Seguridad de la instancia (H-08)

H-08 es el hallazgo L-03 de la auditoría de la Fase 151. La instancia usa una **llave fija de AWS** del usuario IAM
`inconexion-instance` (Lightsail no admite roles), y el usuario de deploy `ubuntu` tiene `sudo` total sin
contraseña. Quien obtenga la llave SSH de deploy es root y tiene esa llave. El tope de intentos de login, la parte
de código, está en producción desde la v1.261.1 (#936). Las partes A, B y C son pasos manuales del usuario, sin
llaves ni secretos en el repo.

Estado al **30/11/2026**, revisado por el usuario en la consola de IAM y en CloudShell:

| Parte | Qué es | Estado |
|---|---|---|
| **A. Permisos mínimos** | Que la llave del servidor solo sirva para lo que la app necesita | **Hecho.** `inconexion-instance` tiene solo 3 políticas inline: `inconexion-instance-minpriv`, `ActasFirmadasS3` y la de soportes de Talento humano. Ninguna política amplia. La plantilla del repo es `deploy/iam-policy-instance.json` |
| **B. Rotar la llave** | Cambiar la llave del servidor por una nueva sin cortar el servicio y borrar la vieja | **Bloqueado.** Ver abajo |
| **C. Limitar sudo** | `sudo` con contraseña para `ubuntu`, salvo los comandos fijos del respaldo | **Preparado, sin aplicar.** Procedimiento, contenido exacto del sudoers y cómo deshacerlo: `docs/h08-parte-c-sudo.md` |

**Por qué B está bloqueado.** `inconexion-instance` tiene **2 llaves activas**, y IAM permite como máximo 2 por
usuario, así que no queda cupo para crear la nueva:

1. **La del servidor.** Creada el 14/09/2026 con el usuario de la migración (`inco-cli-migracion`) y en uso hoy.
   Es la que hay que rotar.
2. **«Llamdas Televentas».** Creada el 10/11/2026 con la cuenta root. Se usa para leer, desde otro sistema, las
   grabaciones de Televentas que un proveedor replica en un bucket de otra región (`us-east-2`). No la usa la
   plataforma. Para sacarla de `inconexion-instance`, el usuario creó el usuario IAM propio
   **`televentas-grabaciones`**, con solo lectura de las grabaciones de Televentas. Falta saber dónde está
   configurada la llave, para cambiarla allá (se espera la respuesta de quien lo configuró).

Orden para desbloquear B:

1. Crear la llave de `televentas-grabaciones` y ponerla donde hoy está «Llamdas Televentas».
2. Comprobar que ese sistema sigue leyendo las grabaciones.
3. Marcar «Llamdas Televentas» como **Inactiva** en `inconexion-instance`, esperar unos días y borrarla.
4. Con el cupo libre, rotar la llave del servidor (B): crear la nueva, cambiarla en `/home/ubuntu/.aws/credentials`
   y `/root/.aws/credentials`, reiniciar la app y el agente de CloudWatch, comprobar el respaldo, desactivar la vieja,
   esperar 24 h y borrarla. Anotar aquí **solo la fecha** de la rotación; nunca la llave.

**Otros hallazgos del 30/11/2026:**

- El usuario IAM **`inco-cli-migracion`** no tiene uso desde hace 60 días. En el repo nada lo usa: ningún workflow,
  script ni configuración (los workflows usan el rol OIDC `inconexion-github-deploy`), y el equipo de trabajo no
  tiene perfiles de AWS CLI. Solo lo nombran dos documentos históricos de septiembre (`AWS_DEPLOY_REPORT.md` §14,
  «no borrar» durante la migración, que ya terminó). Se puede **desactivar** sus llaves sin riesgo para la
  plataforma: primero marcarlas Inactivas, esperar unos días y después borrarlas. Lo decide y lo hace el usuario.
- La llave «Llamdas Televentas» se creó con la cuenta **root**. Conviene no usar root para el trabajo diario (y
  tener MFA en root).

## CSP estricta: cómo revertirla (SGSI S8, desde el 21/12/2026)

El navegador bloquea todo manejador en línea (`onclick="…"`). Si una pantalla deja de responder y la consola dice «Refused to
execute inline event handler», se vuelve a «solo informe» **sin tocar código ni desplegar** (`server/csp-modo.js`). Basta una de
las dos; después, cada persona recarga la página:

1. **Por AWS** (sirve aunque la página no abra; tarda hasta 1 minuto):
   `aws ssm put-parameter --name /inconexion/prod/CSP_ESTRICTA --type String --value 0 --overwrite`
   Para volver a ponerla: `aws ssm delete-parameter --name /inconexion/prod/CSP_ESTRICTA` (o `--value 1 --overwrite`).
2. **Desde la plataforma** (inmediata), con sesión de administrador, en la consola del navegador (F12):
   `apiRequest('PUT', '/seguridad/csp-modo', { modo: 'informe' })`
   Para volver a ponerla: lo mismo con `{ modo: 'obligatoria' }`. Queda en el Historial (`CSP_MODO`).

El modo vigente y los avisos se ven en `GET /api/seguridad/csp-informe` (administrador completo).

## Qué NO está aquí

- El runbook completo para reconstruir todo desde cero (instancia, disco,
  SSM, ECR, S3, firewall, CloudWatch, alarma) — `docs/historico/AWS_DEPLOY_REPORT.md`
  §7.
- Recuperación ante desastre (instancia caída, restaurar desde S3,
  revertir un deploy malo) — mismo documento, §9.
- Costos estimados y la comparación SQLite-en-una-máquina vs RDS+varias
  instancias — mismo documento, §2 y §10.
