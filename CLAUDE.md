# CLAUDE.md — reglas fijas de este repo (InConexión Platform)

Estas reglas aplican a CUALQUIER sesión de Claude Code en este repo, sin
importar la fase o el pedido. `PROGRESS.md` es la bitácora fuente de verdad
de todas las fases — leerla (junto con `gh pr list` y `git log`) antes de
asumir en qué quedó una fase anterior.

## Subagentes

- **Nunca uses un subagente de tipo `fork` en este repo.** Ya pasó DOS
  veces (Fase 64 y Fase 77) que un fork ignoró la instrucción de "solo
  investigación, no escribas código" y terminó editando archivos sin
  permiso. El costo de un fork que se sale de su alcance en este proyecto
  (datos reales de clientes, producción con carga real) es demasiado alto
  para el ahorro de contexto que da.
- Si usas cualquier otro tipo de subagente, dale un alcance explícito de
  **solo lectura**: prohibido editar archivos, comitear, hacer push,
  mergear, borrar ramas, tocar producción, o correr `git
  checkout`/`switch`/`stash`/`reset`. Nada de levantar servidores ni
  navegadores en paralelo al agente principal. El agente principal (vos)
  siempre verifica personalmente lo que el subagente reporte antes de
  confiar en ello — un reporte de subagente describe lo que INTENTÓ hacer,
  no necesariamente lo que hizo.

## Git y CI

- Nada de `git push --force` (ni siquiera a una rama propia sin pedirlo
  explícitamente).
- Nunca saltar hooks (`--no-verify`) ni bypassear firmas (`--no-gpg-sign`).
- Nunca mergear con CI en rojo.
- **Nunca commitear ni pushear directo a `main`.** Todo cambio, incluso si
  es solo de documentación (`PROGRESS.md`, `docs/`), va en una rama con
  PR y CI en verde antes de mergear — sin excepción de "es solo un doc".
  (Precedente real: Fase 85 cerró con un commit directo a `main`,
  `a440176`, solo `PROGRESS.md` — no debió pasar por fuera de un PR.)
- Ningún PR con migración destructiva o borrado de datos se mergea sin
  el "OK borrar" escrito del usuario en el chat, y el merge de esos PRs
  lo hace el usuario. Antes de cualquier migración destructiva:
  inventario + dry-run con cifras, y respaldo de menos de 24 h.
  (Precedente real: Fase 134 — el PR del borrado de 12 clientes se
  mergeó y desplegó a producción sin el dry-run ni el "OK borrar"
  planeados; la verificación posterior no encontró pérdida de datos,
  pero el incidente de proceso se documentó recién en la Fase 137 — ver
  `docs/historico/progress-fases.md`.)
- **Antes de `gh pr merge`, confirmar que la API de GitHub no quedó
  atrasada**: correr `git ls-remote origin <rama>` y comparar ese SHA
  contra `gh api repos/<owner>/<repo>/pulls/<N> --jq '.head.sha'` — si no
  coinciden, esperar y reintentar antes de mergear, nunca mergear a
  ciegas. Mergear siempre con `gh pr merge <N> --merge --match-head-commit
  <sha-de-ls-remote>` (la bandera hace que GitHub rechace el merge si su
  `head.sha` interno no coincide con el que se le pasa, en vez de
  mergear silenciosamente el commit viejo que tenía cacheado).
  (Precedente real: Fase 137, PR #382 — la API del PR quedó mostrando un
  commit viejo (sin 2 retoques ya aprobados) más de 10 minutos después
  de un push real y confirmado con `git ls-remote`; `gh pr merge` sin
  `--match-head-commit` mergeó ese commit viejo, desplegando a producción
  sin los retoques. Se corrigió con un PR de fast-follow — ver
  `docs/historico/progress-fases.md`.)
- Todo cambio sigue el ciclo completo: rama nueva → tests → CI verde
  (Node 24 + docker-build) → `npm audit` limpio → PR → merge →
  deploy automático (AWS vía OIDC) → verificación en producción real
  cuando aplica (no solo el test suite).
  (Desde la Fase 192, CI prueba Node 24 — la versión de producción,
  `server/Dockerfile`. Node 18/20 salieron de la matriz: ya no tienen
  soporte upstream y `better-sqlite3` no trae binario listo para ellos,
  lo que colgaba esos jobs.)
- Cualquier cosa que toque CI/workflows (`.github/workflows/`) o secretos
  de deploy se consulta con el usuario ANTES de tocarla — no asumir que
  "arreglar CI" autoriza cambiarlo sin avisar.
- Las acciones de terceros en los workflows van fijadas a SHA (`uses:
  x@<sha-completo>  # vN`, Fase 109) — nunca a un tag mutable (`@v4`). Para
  actualizar una acción: cambiar el SHA y el comentario con la versión.
- SSH al servidor desde un workflow: solo con `.github/actions/ssh-servidor`
  (el `ssh` del runner, con la llave del servidor verificada contra el
  secreto `DEPLOY_SSH_HOST_KEY`; revisión D1/D2, 14/12/2026). Nunca
  `appleboy/ssh-action` ni otra acción que baje binarios sin comprobar su
  huella, y nunca `StrictHostKeyChecking=no`, `accept-new` ni `ssh-keyscan`.
  Ver `docs/infraestructura.md`.
- El puerto 22 se abre y se cierra solo con `.github/actions/puerto-22`
  (revisión D7, 14/12/2026): nunca `put-instance-public-ports` a mano en un
  workflow. Ningún workflow imprime una IP ni un CIDR (el repo y sus logs son
  públicos): ni `echo` de IPs, ni la respuesta de AWS, ni el estado del
  firewall por `env:` (GitHub imprime el env de cada paso), ni logs crudos de
  Caddy (traen la IP de cada visitante).
- **Contenedores de producción** (revisión D4–D6 y D16, 14/12/2026): el
  `docker-compose.yml` de la instancia no se toca (tiene ajustes a mano);
  límites, endurecimiento y la versión de Caddy van en
  `deploy/docker-compose.override.yml`, que cada deploy copia con respaldo y
  vuelve al anterior si la app o Caddy no quedan estables. Caddy y las bases
  de Node van fijadas a versión y digest: actualizarlas es un PR a propósito
  (ver `docs/infraestructura.md`).

## Producción

- **Producción: `https://sinco.inconexion.com.co` (único dominio, desde
  la Fase 139, 13/10/2026).** El dominio anterior ("informa") se retiró
  a propósito (su registro DNS ya no existe) y duckdns se retiró el
  29/09/2026 (Fase 93); no volver a usar ninguno — no quedan como
  alterno, no redirigen, la app no se sirve por ningún otro nombre ni
  por la IP directa.
- **Para agregar o quitar un dominio, usar el workflow
  `dominio-produccion.yml`** (modo `revisar` primero, después `aplicar` o
  `quitar`) — nunca a mano por SSH. Agrega/quita el dominio del Caddyfile
  real de la instancia y de `CORS_ORIGIN`, con respaldo automático y
  reversión si algo falla (validate, health check o certificado). El
  Caddyfile del repo (`deploy/Caddyfile`) es solo una plantilla; el real
  vive en la instancia y ese workflow es la única forma auditada de
  tocarlo.
- Nunca escribir en producción sin autorización EXPLÍCITA del usuario en
  el pedido de esa fase — una autorización de una fase no se extiende a
  la siguiente ni a otros datos.
- Cuando el usuario autoriza una carga real en producción, es SOLO por la
  interfaz normal de la plataforma (como lo haría un usuario real) — nunca
  escribiendo directo en la base de datos, nunca por un workflow (los
  archivos reales de clientes no pueden pasar por GitHub).
- **Excepción escrita (usuario, 17/11/2026, Plan B de Wolkvox, fase B1):**
  el agente de la oficina puede ENVIAR datos a producción por
  `POST /api/wolkvox/agente/flujo` (`server/wolkvox-ingesta.js`) **solo
  para la réplica oculta «MOBILIZE PRUEBAS API» y solo el reporte de
  Flujo** (nivel de servicio diario). Nada más: ni el MOBILIZE real, ni
  otro cliente, ni otro reporte. El endpoint está apagado mientras no
  exista `WOLKVOX_AGENTE_CLAVE_SHA256` (huella sha256 de la clave, nunca
  la clave) en SSM; `WOLKVOX_AGENTE_IPS` (opcional) limita las IPs.
  Encenderlo en producción (crear la huella en SSM) sigue necesitando OK
  explícito del usuario. Ampliar a otro cliente o reporte = autorización
  nueva por escrito.
- **Excepción escrita (usuario, 18/11/2026, Plan A de Wolkvox, fase A1):**
  el propio servidor puede consultar Wolkvox (`skill_1`, un día por
  consulta) a las 00:05, 7:00 y 13:00 (Colombia; la de 00:05 desde la Fase A9, cierra el día anterior) y REEMPLAZAR el Flujo del mes
  (`server/wolkvox-auto.js`) **solo de la réplica oculta «MOBILIZE
  PRUEBAS API»**. Mismos límites que B1 (ni el MOBILIZE real, ni otro
  cliente, ni otro reporte), tope de 2.800 consultas al día, respaldo
  antes de reemplazar, sin reintentos en bucle. Arranca APAGADA: solo
  corre con `WOLKVOX_AUTO_ACTIVO=1` en SSM (se lee antes de cada corrida;
  borrarlo o ponerle `0` la apaga sin redesplegar). Crear ese parámetro
  necesita OK explícito del usuario.
- **Excepción escrita (usuario, 18/11/2026, Malla fase 2, Fase 363):** la
  consulta automática puede pedir y GUARDAR el reporte `agent_7` (login
  y logout de los agentes de MOBILIZE: un resumen por agente y día en
  `wolkvox_login_diario`, nunca la respuesta cruda) para la puntualidad
  de la malla, **solo para la réplica «MOBILIZE PRUEBAS API» al
  principio** (que usa las asesoras de MOBILIZE solo para leerlas, sin
  cambiar sus cuentas). Interruptor propio `WOLKVOX_LOGIN_ACTIVO=1` en
  SSM, apagado hasta el OK del usuario (P2). Pasar la puntualidad al
  MOBILIZE real u otra campaña = autorización nueva por escrito.
  **Ampliación (usuario, 18/11/2026, Fase 367):** puntualidad también por
  ARCHIVO (reporte de Login/Logout de Wolkvox, sección «Horarios» del Centro
  de cargas) para la réplica y para **SURA** (solo por archivo, con sus
  asesoras; la asesora ve solo lo suyo).
- **Excepción escrita (usuario, 18/11/2026, llenar la réplica con la API):**
  una sola autorización para que la consulta automática pida y GUARDE
  todos los reportes del plan (`docs/plan-api-wolkvox.md` 10.5:
  `skill_7`, `cdr_1`, `cdr_5` y los que se confirmen para
  abandonadas, encuesta y WhatsApp), **solo para la réplica «MOBILIZE
  PRUEBAS API» y nunca para el MOBILIZE real** ni otro cliente. De
  `cdr_1` los datos sensibles (teléfonos, datos del cliente,
  comentarios) se descartan en memoria antes de guardar. Calidad queda
  fuera. Cada módulo arranca apagado y se enciende con OK del usuario.
- **Réplica «MOBILIZE PRUEBAS API» RETIRADA (usuario, 26/11/2026, Fase
  W9):** el usuario puso en SSM `WOLKVOX_AUTO_ACTIVO=0` y
  `WOLKVOX_AUTO_MODULOS=ninguno`, y la migración
  `faseW9_retirar_replica_mobilize_v1` la sacó de los tableros
  (`dashboard = 0`). **No se borró nada**: su fila (sigue interna), su
  tablero y sus datos siguen en la base; borrarlos es una migración
  destructiva aparte (inventario, dry-run, respaldo y «OK borrar»). El
  MOBILIZE real sigue igual (`WOLKVOX_REAL_ACTIVO`, 00:05, 7:00 y 13:00) y
  se revisa con `/api/wolkvox/estado?campana=MOBILIZE PRUEBAS API` y el
  Historial. Volver a encender la réplica (o lo que colgaba de ella:
  «Ejecutar ahora», puntualidad por `agent_7`, entrada del agente de la
  oficina) = OK nuevo del usuario.
- **Réplica «MOBILIZE PRUEBAS API» BORRADA (pedido del usuario, 26/11/2026,
  Fase W10, v1.284.0):** el destino `replica` salió del código (sin
  destino, `D.destino()` lanza), con la entrada del agente de la oficina
  (B1, `POST /api/wolkvox/agente/flujo`) y el login por API (`agent_7`,
  Fase 363). La migración `borrarReplicaMobilizeApi` (`server/db.js`)
  hace un respaldo (`VACUUM INTO`, carpeta `antes-de-borrar/`) y después
  borra su tablero, su fila y sus datos en una sola transacción; si cambia
  una cifra del MOBILIZE real, se deshace. El Historial no se toca. Las
  excepciones B1, A1 (réplica), Fase 363 (`agent_7`) y «llenar la réplica»
  quedan sin efecto. El panel de Wolkvox (estado, Probar, Diagnóstico)
  pasó al **MOBILIZE real**, sin «Ejecutar ahora»; se revisa con
  `/api/wolkvox/estado?campana=MOBILIZE`. Dry-run: `GET
  /api/wolkvox/replica-mobilize/inventario` (solo conteos). El PR lo
  mergea el usuario tras su «OK borrar».
  **Código quitado (Edwin lo autorizó el 09/12/2026, por escrito del
  usuario; v1.334.6):** salieron de la app las migraciones de la réplica
  (crear, retirar y `borrarReplicaMobilizeApi`), `borrar-` e
  `inventario-replica-mobilize.js` con su ruta (ya no existe), el
  respaldo de Eficacia por `replicaDe` y la escritura de logins por API.
  No se borró ninguna tabla ni dato. `WOLKVOX_AUTO_ACTIVO`,
  `WOLKVOX_AUTO_MODULOS` y `WOLKVOX_LOGIN_ACTIVO` ya no los lee nadie
  (quedan en SSM; borrarlos lo decide el usuario). El MOBILIZE real no
  cambia.
- **Excepción escrita (usuario, 20/11/2026, Wolkvox al MOBILIZE real,
  Fase A24, `docs/plan-api-wolkvox.md` §10.19–10.20):** la consulta
  automática puede pedir y REEMPLAZAR en el **MOBILIZE real**, **desde
  noviembre de 2026** (cambio escrito del usuario, 20/11/2026, Fase A29:
  el corte pasó de diciembre a noviembre para que la API llene noviembre
  completo; octubre y anteriores nunca se tocan), los reportes de la réplica: Flujo (`skill_1`),
  Flujo por hora (`skill_7`), Tipificación/Eficacia/únicas/salida
  (`cdr_1`), Encuesta (`diagram_4`), No conectadas (`cdr_5`) y
  Abandonadas (`skill_2`). Mismos límites que la réplica: respaldo antes
  de reemplazar, todo o nada por mes, sin reintentos, tope de 2.800
  consultas al día y los datos sensibles de `cdr_1` descartados en
  memoria. No toca meses anteriores a noviembre de 2026, ni Calidad, ni otro
  cliente; solo desde el programador («Ejecutar ahora» sigue siendo solo
  de la réplica). Arranca APAGADA: solo corre con `WOLKVOX_REAL_ACTIVO=1`
  y los módulos en `WOLKVOX_REAL_MODULOS` (SSM). Crear esos parámetros
  necesita OK explícito del usuario. Ampliar a otro reporte o cliente =
  autorización nueva por escrito.
  **Ampliación (usuario, 24/11/2026, Fase A33):** la Encuesta (`diagram_4`)
  del **MOBILIZE real** guarda también el CONN_ID (solo el ID de la llamada,
  para enlazar Calidad de encuestas con sus monitoreos). El teléfono (ANI),
  los comentarios y los demás datos se siguen descartando. La réplica sigue
  sin CONN_ID.
- **Excepción escrita (usuario, 20/11/2026, hueco de julio de 2026 del
  MOBILIZE real con la API, Fase A30):** un administrador puede lanzar a
  mano (`POST /api/wolkvox/real/hueco`), una sola vez por pestaña, la
  consulta de Wolkvox para llenar en el **MOBILIZE real** SOLO **julio de
  2026** en Flujo (`skill_1`), Flujo por hora (`skill_7`), Tipificación
  (`cdr_1`) y Abandonadas (`skill_2`) (lista cerrada `HUECOS_REAL` en
  `server/wolkvox-destinos.js`), y SOLO si esa pestaña no tiene ninguna
  fila en julio (se revisa antes de consultar y al escribir). Nunca
  reemplaza ni modifica una carga manual, tampoco el AHT ni la espera de un
  Flujo manual. Respaldo antes de escribir, cuenta de pruebas fuera, datos
  sensibles de `cdr_1` descartados en memoria, solo skills mapeadas a
  MOBILIZE, sin reintentos, dentro del tope de 2.800 consultas al día;
  exige `WOLKVOX_REAL_ACTIVO=1`. Noviembre de 2025 a junio de 2026 no se
  piden: Wolkvox los rechaza («Validate dates entered», sondeo del
  20/11/2026). Otro mes, pestaña o cliente = autorización nueva por
  escrito.
  **Ampliación (usuario, 21/11/2026, Fase A32):** julio de 2026 del real
  también en **No conectadas** (`cdr_5`, módulo `no_conectadas` en
  `HUECOS_REAL`), con las mismas reglas (solo si la pestaña no tiene filas
  de julio, una sola vez, respaldo, cuenta de pruebas fuera). Un mes cuya
  consulta de `cdr_5` terminó bien sin dejar filas queda «consultado»
  (`llamadas_no_conectadas_meses`) y la pestaña lo muestra como 0, no
  «Pendiente».
- **Excepción escrita (usuario, 23/11/2026, ORLANT por API, Fase N5):** el
  deploy de la Fase N5 puede crear por migración la réplica oculta «ORLANT
  PRUEBAS API» (interna, vacía, solo el administrador completo). Desde esa
  réplica, un administrador puede usar contra la operación de Wolkvox
  `inconexion-orlant` (servidor `wv0034`):
  - «Diagnóstico de red»: DNS, TCP 443 y TLS; sin token, sin petición HTTP
    y sin gastar consultas.
  - «Probar»: `skill_1` de un día ya cerrado, 1 consulta; solo muestra
    nombres de campos y de skills, nunca valores.

  Token y servidor en SSM (`WOLKVOX_ORLANT_TOKEN` SecureString,
  `WOLKVOX_ORLANT_SERVIDOR`); los crea el usuario. Hasta nuevo OK, máximo 1
  diagnóstico y 1 «Probar». No guarda datos de Wolkvox en ninguna campaña y
  no toca el ORLANT real ni otro cliente. Mismo tope de 2.800 consultas al
  día por token. La consulta automática de ORLANT (Fase N6,
  `WOLKVOX_ORLANT_AUTO_ACTIVO`) y pasar al ORLANT real necesitan
  autorización nueva por escrito.
- **Excepción escrita (usuario, 23/11/2026, réplica de ORLANT con la API,
  Fase N6):** la consulta automática del servidor puede pedir a Wolkvox, de
  la operación `inconexion-orlant` (`wv0034`), y GUARDAR, **solo en la
  réplica oculta «ORLANT PRUEBAS API»**:
  - Flujo (`skill_1`, un día por consulta);
  - Flujo por hora (`skill_7`);
  - Tipificación (`cdr_1`): teléfonos, datos del cliente y comentarios se
    descartan en memoria antes de guardar;
  - No conectadas (`cdr_5`).

  Reglas:
  - Mismos horarios que la réplica de MOBILIZE (00:05, 7:00 y 13:00, hora
    de Colombia).
  - Reemplaza el mes completo: respaldo antes, todo o nada por mes, sin
    reintentos en bucle.
  - Tope de 2.800 consultas al día **por el token de ORLANT**, aparte del de
    MOBILIZE.
  - «Ejecutar ahora» también vale en esa réplica, para un mes ya cerrado de
    los últimos 12, y solo para meses que Wolkvox acepte.
  - Arranca **APAGADA**: solo corre con `WOLKVOX_ORLANT_AUTO_ACTIVO=1` en
    SSM (se lee antes de cada corrida; borrarlo o ponerle `0` la apaga sin
    redesplegar). Cada módulo se enciende aparte, en
    `WOLKVOX_ORLANT_AUTO_MODULOS`. Crear esos parámetros necesita OK
    explícito del usuario.
  - Nunca escribe en el **ORLANT real** ni en otro cliente, y no toca
    Calidad, Agendamiento, STA ni WhatsApp.
  - El mapa de skills a línea se guarda en la plataforma (configuración), no
    se pide a Wolkvox.
  - Pasar al ORLANT real (N9), WhatsApp por API o asesores (`agent_*`) =
    autorización nueva por escrito.
- **Réplica de ORLANT cada 2 horas y con las pestañas de la real (usuario, 30/11/2026, por escrito, Fases N12–N14):**
  cambia N6 solo para la réplica «ORLANT PRUEBAS API» (Aurora y MOBILIZE no cambian):
  - **N12 (v1.311.0):** la consulta automática corre **cada 2 horas** (00:05, 2:00, 4:00, …, 22:00), **día por día**:
    a las 00:05 cierra AYER y en las demás reemplaza HOY (solo ese día, con respaldo). **Sin `skill_7`**
    (`flujo_hora` fuera de sus módulos), 5 s entre consultas, espera = ASA de `skill_1` y AHT desde `cdr_1` por día
    y skill, sin constantes. Unas 4 consultas por corrida (~50 al día). «Ejecutar ahora» sigue por meses cerrados.
  - **N13 (pendiente):** Tráfico de WhatsApp, Salida y Total tráfico de la API; WhatsApp de salida y abandono en 0
    con «pendiente definición».
  - **N14 (pendiente):** lo que no sale de Wolkvox (Agendamiento, Inasistencia, Efectividad de Citas, Gestión de la
    base STA, Equidad, citas de Total tráfico y la clasificación de asesores General/3P de la salida) se LEE en solo
    lectura de ORLANT real, como AU14. Calidad fuera.
  - Encender: `WOLKVOX_ORLANT_AUTO_ACTIVO=1` y `WOLKVOX_ORLANT_AUTO_MODULOS=flujo,cdr,no_conectadas,whatsapp` en
    SSM, **solo el usuario** y después de N13–N14. Histórico ago–nov en tandas, 5 s entre consultas, al primer 403
    se para; después se compara con la real mes a mes.
- **Excepción escrita (AUTORIZADA POR EDWIN, 01/12/2026, transmitida por escrito por el usuario; Fase N15):** la API
  de Wolkvox va **DIRECTO al ORLANT real** («ORLANT»), sin pasar por la réplica y sin pruebas previas. Reemplaza N13 y
  N14 (la réplica de ORLANT ya no corre en el programador; sus datos siguen ahí, sin tocar).
  - **Fuentes exactas** (operación `inconexion-orlant`):
    - Tráfico de llamadas: `skill_1` (reporte 3), skills CALL INBOUND ORLANT 3P, CALL INBOUND ORLANT GENERAL y
      REGIMEN ESPECIALES.
    - Tráfico de WhatsApp: el mismo `skill_1`, CONFIRMACIONES y todos los skills que digan WHATSAPP.
    - Nivel de servicio de WhatsApp: `skill_10` («10. Detalle de llamadas contestadas»), cada skill que diga WHATSAPP
      (sin Confirmaciones), ANSWER_TIME en segundos, por cola (rangos de la pestaña).
    - Tipificación de llamadas: `cdr_1`. Tipificación de WhatsApp: `chat_1`. Dos bases separadas.
    - Sin filtro de agentes (en ORLANT todos son de Inconexión; el filtro de agentes propios es solo de Aurora).
    - Siguen solos (calculados): Total tráfico, Llamadas y WhatsApp de salida, Efectividad de citas y Gestión base
      STA. Siguen por carga de base: Agendamiento, Inasistencia, Calidad y Equidad de profesionales.
  - **Reglas:** nunca `skill_7`; 5 s entre consultas, sin ráfagas; al primer 403 (o 401/429) se para y no se vuelve a
    consultar ese día; **una sola corrida al día, a las 7:00, con el día ANTERIOR completo** (pedido de Edwin, 01/12/2026,
    Fase N22; antes cada 2 horas con el día actual); desde agosto de
    2026 (cambio escrito del usuario, 01/12/2026, Fase N19: todos los módulos; antes de agosto, manual); respaldo antes de reemplazar; datos sensibles de `cdr_1`, `chat_1` y `skill_10` descartados en memoria.
    «Ejecutar ahora» (solo administrador): un mes cerrado o una tanda de días de ese mes.
  - **La carga manual sigue funcionando** (si Wolkvox bloquea, se carga a mano): la API solo reemplaza el día o la tanda
    que pide. No recargar Equidad de octubre, STA ni Calidad.
  - **Encendido:** `WOLKVOX_ORLANT_AUTO_ACTIVO=1` y `WOLKVOX_ORLANT_AUTO_MODULOS` en SSM, solo el usuario.
  - Otro cliente u otro reporte = autorización nueva por escrito.
- **Excepción escrita (AUTORIZADA POR EDWIN, 02/12/2026, transmitida por escrito por el usuario; Fase OC1):** ocupación
  de llamadas del **ORLANT real** desde Wolkvox `agent_1` («Agentes › 1. Agente tiempo por estado», operación
  `inconexion-orlant`), módulo `ocupacion` de la consulta automática de las 7:00 (día anterior) y «Ejecutar ahora» por
  meses para el histórico de agosto a noviembre de 2026.
  - **Un día por consulta** (agent_1 no trae fecha por fila), 5 s entre consultas, al primer 403 (o 401/429) se para;
    tope de 2.800 consultas al día por el token de ORLANT. Antes, 1 «Probar» del 30/11 (hecho el 02/12: 18 filas, con
    `occupancy`).
  - **Solo se guarda** fecha, id y nombre del asesor, % de ocupación (OCCUPANCY), tiempo logueado y, desde la Fase
    OC3, tiempo ocupado (entrante + saliente + ACW) y base (conectado − auxiliares) para la fórmula de Wolkvox
    (`wolkvox_ocupacion`, respaldo por día en `wolkvox_ocupacion_respaldo`). La cédula (`agent_dni`) y lo demás se
    descartan en memoria.
  - **ACW y llamadas (autorización escrita del usuario, 10/12/2026, ORLANT nuevo):** de la MISMA respuesta diaria de
    `agent_1` se guardan también `acw_time` (`acwSeg`) y `calls` (`llamadas`), para el «ACW promedio». Sin consultas
    nuevas, solo desde el 10/12/2026. ⛔ El histórico (reconsultar `agent_1` día por día, unas 105 consultas) NO está
    autorizado: necesita OK nuevo.
  - Se enciende añadiendo `ocupacion` a `WOLKVOX_ORLANT_AUTO_MODULOS` en SSM (lo hace el usuario).
  - **Diagnóstico (OK del usuario, 02/12/2026, Fase OC2):** 1 consulta de `agent_1` del mes completo (como el informe
    de Edwin), sin guardar, para comparar la OCCUPANCY de Wolkvox con el tablero (`POST /wolkvox/diagnostico-ocupacion`,
    solo administrador). La ocupación cuenta solo los días conectados y nunca la cuenta «Pruebas».
  - **Ocupación de WhatsApp (decisión escrita del usuario, 07/12/2026, opción B):** tiempo con al menos un chat abierto (los
    que se cruzan cuentan una vez, tope en el disponible de cada día) ÷ (conectado − auxiliares). Sale de la **misma
    descarga diaria de `chat_1`** del módulo `whatsapp`, solo el ORLANT real: **sin consultas nuevas ni cambios en SSM**,
    y nunca `chat_16`. De cada chat se guarda solo el asesor y sus horas (`wolkvox_ocupacion_chats`). Para el histórico,
    «Ejecutar ahora» con `ocupacion_whatsapp` (1 consulta de `chat_1` por mes, sin tocar la Tipificación): decirle al
    usuario cuántas consultas son antes de pedirlas.
  - Otro cliente, otro reporte `agent_*` o la réplica = autorización
    nueva por escrito.
- **Chats que se abren un día y se cierran otro (OK del usuario, 28/12/2026; ORLANT y Aurora reales):** `chat_1` llega por el día del CIERRE y
  la Tipificación de WhatsApp cuenta por el de APERTURA. Cada corrida suma los de días anteriores a su día (`server/chats-cierre.js`,
  `sumarCierres`), **sin consultas nuevas** y sin borrar lo que ese día ya tiene. No toca un día cargado a mano ni los meses que la API no
  toca. ⛔ Recuperar los de diciembre (1 consulta por campaña) necesita OK nuevo.
- **ORLANT, colas de WhatsApp «Particulares 3P» y «LIBRE» de julio (decisión de Edwin, por escrito del usuario, 29/12/2026):** el Tráfico
  (`skill_1`) y el Nivel de servicio (`skill_10`) del ORLANT real traen también «PACIENTES PARTICULARES» (4324), que suma en 3P. Va por su
  nombre: si Wolkvox reutiliza el código, no entra sola. Los «LIBRE» de los códigos 4346 y 4345 son Vestibular y Tinnitus **solo en julio
  de 2026** (`server/orlant-colas.js`). OK a **7 consultas, una sola vez**, para el 23 al 28/12 (`POST /wolkvox/recuperar-cola`, lista
  cerrada `RECUPERAR_COLA`: solo escribe esa cola).
  **Julio de Vestibular y Tinnitus (segunda autorización escrita, 29/12/2026):** 24 consultas, una sola vez y solo por los códigos 4346 y
  4345: 23 de `skill_1` (los días con chats de esas colas) y 1 de `skill_10` (`cola: 'julio'`). Primero un solo día (16/07), que se guarda
  solo si se parece a la Tipificación. A la primera falla se para. Otro mes, código o cola = autorización nueva por escrito.
- **Excepción escrita (usuario, 18/12/2026, «Servicio Inbound» del ORLANT real; `docs/plan-orlant-servicio-inbound.md`):**
  - **1 sondeo de `diagram_1`** (ORLANT, 17/12/2026, solo columnas y número de filas, sin guardar): hecho el 18/12.
  - **IVR diario (segunda autorización escrita del usuario, 18/12/2026, definición de Jhojan):** módulo `ivr` del
    **ORLANT real** (`server/wolkvox-ivr.js`, `ivrDiagram`): `diagram_1` **1 vez al día** en la corrida de las 7:00 (día
    anterior). Se guardan SOLO conteos por día: total, OK, hang up y llamadas por opción del menú (`cod_opc_menu`). Nunca
    teléfonos (`ani`), `customer_id` ni `conn_id`. Backfill **solo de diciembre de 2026** («Ejecutar ahora» sin mes;
    decirle al usuario cuántas consultas son antes). Nunca `skill_7`. Se enciende añadiendo `ivr` a
    `WOLKVOX_ORLANT_AUTO_MODULOS` en SSM (lo hace el usuario). Otro mes, cliente o dato = autorización nueva por escrito.
  - **IVR por opción (OK escrito del usuario, 21/12/2026):** de la MISMA respuesta diaria se guarda también, por opción del
    menú, cuántas llamadas dieron OK y cuántas hang up (solo conteos, sin consultas nuevas), para que el abandono y el
    enrutamiento respondan al filtro de línea. **Diciembre se rehace una sola vez** («Ejecutar ahora», unas 21 consultas de
    `diagram_1`) **cuando Jhojan diga cuál es el «hang up»**; antes no se pide.
  - **Definición confirmada por Jhojan y autorizada por el usuario (21/12/2026):** `result` solo trae «OK» y «hungup»; `dn_transfer`
    vacío = no pasó a un skill (se lee solo si viene o no; su valor no se guarda). Abandono en IVR = hungup, sin «Conocer sede» ni la
    opción de 3P «Agendar citas por WhatsApp», ÷ llamadas al IVR. Enrutamiento correcto = con `dn_transfer` ÷ llamadas al IVR, sin
    «Conocer sede». Se guardan solo conteos por día y opción. OK escrito a volver a pedir diciembre una vez (unas 21 consultas).
  - **Precisión de Jhojan (21/12/2026, por escrito del usuario):** PULSE no es abandono: sale del numerador y también del denominador (no se
    sabe cómo terminó). La opción de 3P «Agendar citas por WhatsApp» sale también del denominador del enrutamiento. Se recalculó con lo
    guardado, sin consultas nuevas.
  - **Recontacto en 24 h: APAGADO** (Jhojan, 18/12: no aplica). `recontactoCdr: false`: el teléfono de `cdr_1` no se usa.
    El código (solo conteos en memoria, `server/wolkvox-recontacto.js`) queda; encenderlo = OK nuevo del usuario.
  - **Transferencias:** «Agentes › 13» por API (probable `agent_13`) no está autorizado; consultarlo = OK nuevo.
- **Excepción escrita (usuario, 24/11/2026, WhatsApp por API en la réplica de
  ORLANT, Fase N3):**
  - **Sondeo:** el usuario autorizó por escrito 3 consultas de `chat_1` y `chat_13`.
    Se hicieron el 24/11 y funcionaron.
  - **Qué se autoriza:** que la consulta automática pida `chat_1` (módulo
    `whatsapp`) y GUARDE, **solo en la réplica «ORLANT PRUEBAS API»**:
    - el tráfico de WhatsApp de entrada por día y cola, en `trafico_whatsapp`;
    - el tiempo de primera respuesta de cada chat contestado, en
      `whatsapp_tiempos`.
  - **Datos sensibles:** `customer_name`, `customer_email`, `customer_phone`,
    `comment`, `comments` y `extra_field` se descartan en memoria antes de
    guardar, como en `cdr_1`.
  - **Abandono:** queda vacío y marcado «¿Edwin?». `chat_1` no lo trae, y
    nunca se calcula como recibidos − contestados.
  - **Reglas:** las mismas de N6. Arranca **APAGADO**, y no se crea
    `WOLKVOX_ORLANT_AUTO_ACTIVO` sin OK explícito; se enciende añadiendo
    `whatsapp` a `WOLKVOX_ORLANT_AUTO_MODULOS`, también con OK.
  - **Flujo como módulo (Fase N3b, 26/11/2026):** en la réplica de ORLANT el
    Flujo (`skill_1`) tampoco corre solo con el interruptor: necesita `flujo`
    en `WOLKVOX_ORLANT_AUTO_MODULOS`. Así `whatsapp` puede correr solo. El
    Flujo de MOBILIZE (réplica y real) sigue igual.
  - **MOBILIZE** (réplica y real) no tiene este módulo: su lista de módulos es
    cerrada.
  - Pasarlo al ORLANT real = autorización nueva por escrito.
- **Excepción escrita (usuario, 26/11/2026, Aurora por API, Fase AU1):** el
  deploy de la Fase AU1 puede crear por migración la réplica oculta
  «CLINICA AURORA PRUEBAS API» (interna, vacía, solo el administrador
  completo; pestañas Tráfico de Llamadas, Tráfico de WhatsApp y Tipificación
  copiadas del tablero de Aurora). Desde esa réplica, un administrador puede
  usar contra la operación de Wolkvox de Aurora (`AURORA`):
  - «Diagnóstico de red»: DNS, TCP 443 y TLS; sin token, sin petición HTTP
    y sin gastar consultas.
  - «Probar»: `skill_1` de un día ya cerrado, 1 consulta; solo muestra
    nombres de campos y de skills, nunca valores.

  Token y servidor en SSM (`WOLKVOX_AURORA_TOKEN` SecureString,
  `WOLKVOX_AURORA_SERVIDOR`); los crea el usuario. Hasta nuevo OK, máximo 1
  diagnóstico y 1 «Probar». No guarda datos de Wolkvox en ninguna campaña y
  **no toca el Aurora real** (autorización expresamente negada) ni otro
  cliente. Tope de 2.800 consultas al día por el token de Aurora. La
  consulta automática de la réplica de Aurora (interruptor y módulos
  propios) y pasar al Aurora real necesitan autorización nueva por escrito.
- **Excepción escrita (usuario, 26/11/2026, réplica de Aurora con la API,
  Fase AU2):**
  - **Qué se autoriza:** que la consulta automática pida a Wolkvox, de la
    operación `inconexion-aurora` (servidor `wv0071`, token
    `WOLKVOX_AURORA_TOKEN`), `skill_1`, `cdr_1` y `chat_1`, y GUARDE **solo
    en la réplica «CLINICA AURORA PRUEBAS API»**: Flujo de llamadas,
    Tráfico de WhatsApp y Tipificación de llamadas y de WhatsApp.
  - **Mapeo de Edwin (26/11):** Flujo = skill `4009-LINEA DE ENTRADA`;
    Tráfico de WhatsApp = solo los skills «Confirmaciones WhatsApp»,
    «Recordaciones 3 Días» y «WhatsApp», **sin filtro de agente**;
    Tipificación de llamadas = skill LINEA DE ENTRADA y «-» (salida) y
    Tipificación de WhatsApp = esos 3 skills, las dos **solo con los
    agentes de Inconexión** de una lista editable en la plataforma. Total
    tráfico y salida se calculan solos. Nivel de servicio, Agendas,
    Inasistencia, Encuestas, Calidad, Errores y Líneas internas, fuera.
  - **Datos sensibles:** teléfonos, datos del cliente/paciente y
    comentarios se descartan en memoria antes de guardar (como `cdr_1` y
    `chat_1` en las otras réplicas).
  - **Reglas:** las mismas de N6 (horarios 00:05, 7:00 y 13:00, respaldo,
    todo o nada por mes, sin reintentos, tope de 2.800 por el token de
    Aurora). Arranca **APAGADA**: `WOLKVOX_AURORA_AUTO_ACTIVO` y
    `WOLKVOX_AURORA_AUTO_MODULOS` en SSM, creados por el usuario con OK
    explícito.
  - **«Probar» ampliado:** 3 consultas (`skill_1`, `cdr_1`, `chat_1`) del
    25/11/2026, más 1 «Diagnóstico de red». Solo nombres de campos, skills
    y agentes; nunca datos de pacientes.
  - Nunca el **Aurora real** ni otro cliente. Pasar al real = autorización
    nueva por escrito.
- **Excepción escrita (usuario, 26/11/2026, histórico de 2026 de la réplica
  de Aurora):** un administrador puede lanzar «Ejecutar ahora» por meses
  (`POST /api/wolkvox/auto/ejecutar` con `mes` y `modulo`: `flujo`, `cdr`,
  `whatsapp` o `todos`) para cargar el histórico de 2026 (meses cerrados que
  Wolkvox acepte) **solo en la réplica «CLINICA AURORA PRUEBAS API»**, con
  el mapeo de la Fase AU2. **Nunca el Aurora real** ni otro cliente.
  - Por tandas: un mes cada 10 min (la espera del servidor), parando en el
    primer error; fuera de 12:45–13:15 y lejos de las 00:05 y las 7:00.
  - **Ampliación (usuario, 26/11/2026, Fase AU4):** la espera entre «Ejecutar
    ahora» baja a **2 minutos SOLO para la réplica «CLINICA AURORA PRUEBAS
    API»** (`esperaEjecutarMs` de su destino). MOBILIZE, ORLANT (réplica y
    real) y el Aurora real siguen igual (10 min o sin «Ejecutar ahora»); las
    consultas siguen una detrás de otra. El deploy que lo trae se lanza entre
    dos pasos, nunca con uno en curso, y lejos de la corrida automática.
  - Antes, un sondeo de 1 consulta (CDR de junio de 2026) para saber si
    Wolkvox acepta meses viejos.
  - Mismas reglas de AU2: respaldo, todo o nada por mes, sin reintentos,
    datos sensibles descartados en memoria y tope de 2.800 consultas al día
    por el token de Aurora. Si una consulta pasa los 30 s, se para y se
    propone partir el mes (no se sube el tiempo máximo).
  - Por la sesión del usuario en el navegador, nunca por un workflow.
- **AU7-autorización (escrita del usuario, 30/11/2026, Fase AU7):**
  - **Qué se autoriza:** que la consulta automática (y «Ejecutar ahora» por meses cerrados) use `skill_7` (módulo
    `flujo_hora`, **una consulta al mes**) **solo en la réplica «CLINICA AURORA PRUEBAS API»**, para completar el
    **AHT y el tiempo de espera** de las llamadas en su Flujo diario.
  - **Alcance:**
    - solo las skills del Flujo del mapeo de Edwin (`LINEA DE ENTRADA`);
    - **no** escribe la tabla de flujo por hora (`flujoHoraSoloAht`).
  - **Reglas:** las mismas de AU2 (respaldo, todo o nada por mes, sin reintentos, tope de 2.800 consultas al día
    por el token de Aurora).
  - **Encendido:** se enciende añadiendo `flujo_hora` a `WOLKVOX_AURORA_AUTO_MODULOS` en SSM, y lo hace el
    usuario.
  - **Histórico:** junio a octubre de 2026 se cargan con «Ejecutar ahora» (`modulo: flujo_hora`), por la sesión
    del usuario.
  - **Aurora real:** sigue excluida. Pasar al real u otro uso de `skill_7` = autorización nueva por escrito.
  - **Ampliación (usuario, 30/11/2026, por escrito, Fase AU9):** `skill_7` se pide **un día por consulta** (unas
    30 consultas al mes, como `skill_1`), con el mismo alcance (solo AHT y espera, solo la réplica). Motivo: en la
    operación de Aurora, `skill_7` de más de un día responde algo que no es JSON (mes y semana); un día responde
    bien (diagnóstico del 30/11). Un día que responde 404 cuenta como «sin registros» solo si no tiene llamadas en
    el Flujo (la regla de la Fase AU6). El histórico de junio a octubre se carga partido en 2 días.
  - **Ampliación (usuario, 30/11/2026, por escrito, Fase AU10):** 2 s entre días y, si un día responde algo que no
    es JSON, hasta 3 reintentos (5 s, 15 s y 30 s). Si sigue igual, ese día queda «sin dato skill_7» (no se inventa
    ni se toca su AHT/espera) y el mes se guarda con los demás días: **para `skill_7` deja de ser todo o nada por
    mes**, con aviso en el Historial de qué días faltan. El tope del día cuenta 31 × 4 consultas por mes. Mismo
    alcance (solo la réplica, solo AHT y espera). Histórico de octubre a junio con el método que funcione, respetando
    el tope y fuera de 12:40–13:20.
  - **Ampliación (usuario, 30/11/2026, por escrito, Fase AU11):** en la réplica, la **espera** del Flujo sale del
    ASA de `skill_1` sin decimales (como la Aurora real: 114 de 114 días iguales en jul–nov), también en los meses ya
    cargados (migración); `skill_7` queda solo para el AHT, con **mínimo 5 s entre consultas**. Diagnóstico del AHT
    con `cdr_1` (`POST /api/wolkvox/diagnostico-aht`, solo administrador, solo la réplica): promedio de `time_seg`
    de las llamadas de entrada contestadas, **en memoria, sin guardar**, para compararlo con la real; usarlo como
    fuente del AHT necesita OK nuevo.
  - **Decisión (usuario, 30/11/2026, por escrito, Fase AU12):** el **AHT** de la réplica sale de `cdr_1` (promedio
    de `time_seg` de las llamadas de entrada contestadas de la skill del Flujo, todas las del día, **sin sumar
    constantes**), en el mismo módulo `cdr` (sin consultas extra), con respaldo; un día sin llamadas en el CDR no se
    toca. Queda unos 4 s por debajo del AHT de la real (oct 213 contra 218, sep 224 contra 228; llamadas iguales).
    La sub-pestaña AHT de la réplica dice «calculado desde el detalle de llamadas». **`skill_7` queda fuera de la
    carga automática** (el usuario quitó `flujo_hora` de `WOLKVOX_AURORA_AUTO_MODULOS`; dos ráfagas de `skill_7` dieron
    403 el 30/11). Pasar al Aurora real = autorización nueva por escrito.
- **Réplica de Aurora como el ORLANT real (usuario, 01/12/2026, por escrito, Fase AU16):** solo en la réplica «CLINICA
  AURORA PRUEBAS API» (el Aurora real sigue excluido):
  - **Nivel de servicio de WhatsApp desde `skill_10`** (módulo `whatsapp_nivel`, ANSWER_TIME en segundos, por cola): los
    skills de WhatsApp de Edwin que dicen WHATSAPP, sin Confirmaciones. `chat_1` sigue con el Tráfico y la Tipificación de
    WhatsApp pero ya no escribe los tiempos. Se enciende añadiendo `whatsapp_nivel` a `WOLKVOX_AURORA_AUTO_MODULOS` (lo
    hace el usuario).
  - **Festivos del CDR:** el 404 «Validate dates entered» parte el tramo de 7 días en días y salta solo ese día (anotado
    en el Historial); cualquier otro error sigue parando.
  - **Solo sus skills:** el Flujo reemplaza solo LINEA DE ENTRADA y los tiempos solo sus 3 colas de WhatsApp.
  - Mismas reglas de AU2 (5 s entre consultas, nada de `skill_7`, horario 00:05, 7:00 y 13:00 sin cambios).
- **Réplica de Aurora con las pestañas de la real (usuario, 30/11/2026, por escrito, Fases AU13–AU14):** la réplica
  «CLINICA AURORA PRUEBAS API» tiene las pestañas de la Aurora real salvo Calidad (y sin Errores ni Líneas internas).
  - **Salida y Total tráfico (AU13):** de los datos de la API de la réplica. El **WhatsApp de salida queda en 0**
    («pendiente definición de colas») hasta que Edwin diga qué colas cuentan; no se infiere.
  - **Agendas, Inasistencia y Encuestas (AU14):** sus paneles **LEEN (solo GET) la Aurora real** («CLINICA AURORA»),
    sin copiar ni modificar nada, con la nota «datos de la Clínica Aurora real (solo lectura)». La réplica no tiene
    casillas de carga para esas bases (sus módulos no cambian). Es la única excepción a «ningún panel de la réplica lee
    la Aurora real» (prueba de AU1, relajada solo para esas 3 pestañas). Total tráfico de Aurora no muestra citas.
- **Excepción escrita (AUTORIZADA POR EDWIN, transmitida por escrito por el usuario el 03/12/2026; Fase AUR1, plan en
  `docs/plan-aurora-real-api.md`):** la consulta automática puede pedir a Wolkvox (operación de Aurora, token
  `WOLKVOX_AURORA_TOKEN`) y REEMPLAZAR en la **Aurora real** («CLINICA AURORA») lo mismo que en su réplica (mapeo de
  Edwin, AU2–AU16):
  - Flujo (`skill_1`, LINEA DE ENTRADA; espera = ASA y AHT desde `cdr_1`), Tráfico de WhatsApp de sus 3 colas, Nivel de
    servicio de WhatsApp (`skill_10`) y Tipificación de llamadas y de WhatsApp (`cdr_1`, `chat_1`) solo con los agentes
    de Inconexión de su lista. Salida y Total tráfico se calculan solos.
  - **Reglas:** las del ORLANT real: una corrida a las 7:00 con el día anterior, 5 s entre consultas, nunca `skill_7`,
    al primer 403 (o 401/429) se para, respaldo antes de reemplazar, datos sensibles descartados en memoria y tope de
    2.800 consultas al día por el token de Aurora (compartido con la réplica).
  - **Desde diciembre de 2026:** noviembre y antes no se tocan (carga manual). Siguen manuales Agendas, Inasistencia,
    Encuestas, Calidad, Errores y Gestión de líneas internas.
  - **Encendido:** `WOLKVOX_AURORA_REAL_ACTIVO=1` y `WOLKVOX_AURORA_REAL_MODULOS` en SSM, solo el usuario. Sin el
    interruptor no consulta ni deja rastro.
  - **Panel del administrador completo** (botón Wolkvox de su tablero; las rutas, como el ORLANT real): estado,
    «Probar», «Diagnóstico de red» y «Ejecutar ahora» (el mes en curso hasta ayer, desde diciembre; noviembre y antes no
    consultan nada), más **su propia lista de agentes de Inconexión**, aparte de la de la réplica. Con la lista vacía,
    la Tipificación no se escribe. Nunca `skill_7` ni el diagnóstico del AHT.
  - Otro cliente u otro reporte = autorización nueva por escrito.
- **Excepción escrita (pedidos de Edwin en la reunión del 04/12/2026, transmitidos por escrito por el usuario):**
  «Gestión líneas internas» de la **Aurora real** con la API, **sin consultas nuevas** (reutiliza las descargas de
  `skill_1`, `cdr_1` y `chat_1` que la Aurora real ya hace) y **solo desde diciembre de 2026** (noviembre y antes,
  manuales, no se tocan):
  - Flujo WhatsApp de entrada (`aurora_li_flujo`): las skills de `skill_1` cuyo nombre empieza por «AREA», un registro por
    día y por área, con el lector de la carga manual (`server/wolkvox-lineas-internas.js`, v1.326.0).
  - CDR llamadas y CDR WhatsApp de líneas internas (`cdr_1` y `chat_1`): solo las filas cuyo AGENT_NAME esté en la lista
    de líneas internas, que se guarda en la base (editable en el panel de Wolkvox), nunca en el código; sin distinguir
    mayúsculas ni tildes.
  - Reemplaza solo los días que trae la descarga, con respaldo; la carga manual sigue funcionando. Se enciende añadiendo
    `lineas_internas` a `WOLKVOX_AURORA_REAL_MODULOS` en SSM (lo hace el usuario). Otro cliente u otro reporte =
    autorización nueva por escrito.
- **Réplica «CLINICA AURORA PRUEBAS API» RETIRADA (pedido del usuario, 04/12/2026, v1.325.0):** el usuario la apagó en
  SSM (`WOLKVOX_AURORA_AUTO_ACTIVO=0`) y la Aurora real queda como la única. La migración
  `ret04dic_retirar_replica_aurora_v1` pone `activo = 0` en su fila de `clientes_registro`: ese es el ÚNICO valor que la
  oculta (`esCampanaRetirada`, `server/clientes-registro.js`).
  - Sale de todas las listas para todos los roles, también el administrador completo: tarjetas, menú, «Cargar datos»,
    Centro de cargas, permisos, «Supervisa», Malla y Tickets. Su tablero no se abre (403) y su panel de Wolkvox responde
    404 (estado, «Probar», «Diagnóstico de red», «Ejecutar ahora» y su lista de agentes).
  - **No se borró nada:** su fila, su tablero, sus datos y su lista de agentes siguen en la base. El Historial no se
    toca (es la auditoría). El programador no cambió: la réplica solo corre con su interruptor en SSM.
  - Volver a mostrarla = `activo = 1` en esa fila, por migración, con OK del usuario. Encender otra vez su consulta
    automática = OK nuevo. Borrarla = migración destructiva aparte (inventario, dry-run, respaldo y «OK borrar»).
- **Excepción escrita (usuario, 09/12/2026, HLM real por API; plan en `docs/plan-hlm-real-api.md`):** la consulta
  automática puede pedir a Wolkvox (operación `inconexion-hospital-lamaria`, servidor `wv0063`; en SSM
  `WOLKVOX_HLM_TOKEN` SecureString y `WOLKVOX_HLM_SERVIDOR`, los crea el usuario) y REEMPLAZAR en las dos sedes de
  **Hospital La María** («HOSPITAL LA MARIA - CASTILLA», skill 4032, y «HOSPITAL LA MARIA - SEDE 33», skill 4316;
  nunca el padre «Sin sede»), igual que la Aurora real:
  - Flujo (`skill_1`, solo el skill de la sede; espera = ASA y AHT desde `cdr_1`);
  - Tipificación de llamadas (`cdr_1`): solo las de entrada del skill de la sede, todos los agentes. La salida no se
    asigna a ninguna sede hasta que Edwin diga cómo;
  - WhatsApp (`chat_1` y `skill_10`): solo las colas de la sede, que arrancan VACÍAS (sin colas no consulta).
  - **Reglas:** las de la Aurora real. **Nunca `skill_7`** (también rechazado en «Probar»).
  - **Desde diciembre de 2026;** noviembre y antes, manuales.
  - **Encendido:** `WOLKVOX_HLM_REAL_ACTIVO=1` y `WOLKVOX_HLM_REAL_MODULOS` en SSM, solo el usuario.
  - ⛔ Cualquier consulta real («Probar», «Diagnóstico de red», «Ejecutar ahora» o el encendido) necesita OK
    explícito del usuario.
  - **Prueba de un día (decisión del usuario, 09/12/2026):**
    - «Ejecutar ahora» con `dia` (un día de este mes, hasta ayer, una sede por vez) corre sin `ACTIVO=1`.
    - Solo corre si `WOLKVOX_HLM_PRUEBA_DIA` en SSM trae ese mismo día; lo crea y lo borra el usuario.
    - El programador de las 7:00 sigue apagado.
  - Otro reporte, otra sede o colas nuevas = autorización nueva por escrito.
- **Excepción escrita (usuario, 14/12/2026, backfill de julio de 2026 con la API):** un administrador completo puede
  lanzar «Ejecutar ahora» con `mes: 2026-07` (lista cerrada `BACKFILL` en `server/wolkvox-destinos.js`,
  `rellenarBackfill` en `server/wolkvox-auto.js`) para llenar **julio de 2026**:
  - **ORLANT real:** Flujo (`skill_1`), Tipificación (`cdr_1`), No conectadas (`cdr_5`), Nivel de servicio de WhatsApp
    (`skill_10`), WhatsApp (`chat_1`), Ocupación (`agent_1`, 31 consultas) y Ocupación de WhatsApp (`chat_1`).
  - **Aurora real:** Flujo (`skill_1`), Tipificación (`cdr_1`), Nivel de servicio de WhatsApp (`skill_10`) y WhatsApp
    (`chat_1`).
  - **Solo pestañas vacías:** una pestaña con cualquier fila de julio al empezar no se consulta ni se toca, y justo antes
    de escribir se vuelve a mirar que nadie haya cargado algo a mano. Nunca reemplaza ni modifica una carga manual,
    tampoco el AHT de un Flujo manual. Sin líneas internas.
  - **Reglas:** las del destino (5 s entre consultas, al primer 403 se para, respaldo, datos sensibles descartados en
    memoria, tope de 2.800 al día); exige su interruptor y el módulo en su lista de SSM; una vez por día y módulo. El corte
    de la consulta automática no cambia (ORLANT desde agosto, Aurora desde diciembre).
  - **Junio de 2026 de ORLANT no entra:** Wolkvox lo rechaza («Validate dates entered», sondeo del 14/12). Otro mes,
    módulo o cliente = autorización nueva por escrito.
- **Excepción escrita (usuario, 21/12/2026, Infondo y Clínica Bivett, primera conexión; plan en
  `docs/plan-campanas-api.md`):** operaciones `INFONDO` (`wv0016`) y `BIVETT` (`wv0010`). El usuario ya creó en SSM
  `WOLKVOX_<OP>_TOKEN`, `WOLKVOX_<OP>_SERVIDOR` y `WOLKVOX_<OP>_REAL_ACTIVO=0`. Autorizado en cada una: «Diagnóstico de
  red» (0 consultas) y **UN «Probar» de `skill_1`** para ver sus skills. **Nunca `skill_7`.** Tienen solo el panel: sin
  destino, ni el programador ni «Ejecutar ahora» las consultan, y no se guarda nada. Guardar datos, encenderlas u otra
  consulta = autorización nueva por escrito.
  **Código de la carga listo y APAGADO (v1.390.0; módulos `flujo,cdr` acordados por el usuario el 21/12/2026):** destinos
  `infondo_real` (skill 4157) y `bivett_real` (skill 4343; la 4398 «PRUEBA» fuera), con las reglas de HLM: 7:00 con el día
  anterior, 5 s entre consultas, al primer 403 se para, respaldo, solo la entrada de su skill, datos sensibles descartados
  en memoria, desde diciembre de 2026, sin WhatsApp y nunca `skill_7`. Interruptores `WOLKVOX_<OP>_REAL_ACTIVO` y listas
  `WOLKVOX_<OP>_REAL_MODULOS` en SSM, solo el usuario.
  **Encendidas por el usuario el 21/12/2026** (prueba del 18/12 comparada con Wolkvox; diciembre 1–20 cargado con su OK).
  **Histórico (pedido del usuario, 21/12/2026; cargarlo, con su OK escrito):** julio a noviembre de 2026, `flujo` y `cdr`, en la lista
  cerrada `BACKFILL` (`server/wolkvox-destinos.js`), con las reglas del backfill del 14/12: solo meses vacíos, respaldo, 5 s
  entre consultas, al primer 403 se para, nunca `skill_7`. Otro mes, módulo o dato = autorización nueva por escrito.
  **Salida (autorización escrita del usuario, 28/12/2026, pedido de Edwin; v1.433.0):** de la MISMA descarga diaria de `cdr_1` se guardan también
  las llamadas de salida, que llegan sin skill, separadas de la entrada. El skill «PRUEBA» sigue fuera, y las cifras de Tráfico Inbound no cambian.
  Julio a noviembre de 2026 se vuelve a pedir UNA vez con «Ejecutar ahora» y `modulo: cdr` (`RECARGA_SALIDA`, lista cerrada: solo un mes que vino de
  la API y sin salida; no toca el AHT ni deja menos entrada que la guardada); diciembre, con el mes en curso. Tope: 400 consultas por operación, después
  de las 13:20 y sin cruzarse con las corridas. Más 1 «Probar» de `cdr_1` por campaña, para comparar un día. Otro mes o dato = autorización nueva.
- **Excepción escrita (usuario, 21/12/2026, Consultorio Dr. Julián Molano, primera conexión; plan en `docs/plan-campanas-api.md`):**
  operación `MOLANO` (`wv0012`). El usuario ya creó en SSM `WOLKVOX_MOLANO_TOKEN`, `WOLKVOX_MOLANO_SERVIDOR` y
  `WOLKVOX_MOLANO_REAL_ACTIVO=0`, y la IP quedó permanente en el firewall. Autorizado: «Diagnóstico de red» (0 consultas), **UN
  «Probar» de `skill_1` del 18/12/2026** (**nunca `skill_7`**) y dejar listo su destino `molano_real`, **apagado**. La prueba de un día,
  guardar datos, encenderla u otra consulta = autorización nueva por escrito.
  **Hecho el 21/12/2026:** la red respondió bien y el «Probar» ya se gastó (1 consulta, sin guardar nada). **Código de la carga listo y APAGADO
  (v1.394.0):** `molano_real`, con las reglas de Infondo y Bivett y solo la skill 4054 «linea entrada» (`flujo,cdr`). Sus dos colas de WhatsApp
  (4044 y 4371) quedan fuera; agregarlas = autorización nueva por escrito.
- **La sesión nunca se guarda en el navegador** (decisión del usuario,
  31/12/2026, v1.453.1; hay computadores compartidos): vive en la memoria de
  la página. Cerrar sesión, cerrar la pestaña, F5 o que se venza piden la
  contraseña. Solo «Recargar ahora» la conserva, con un pase de un solo uso
  de 30 segundos (`server/pase-recarga.js`) y su misma hora de vencimiento:
  no la alarga ni la renueva. Cubrir F5 necesita OK del usuario.
- Nada de pruebas agresivas contra producción (sin límite de tasa, sin
  volumen alto, sin tocar datos que no sean los explícitamente
  autorizados). No destapar pestañas ocultas a mano, no tocar datos de
  otros clientes ni los datos de prueba de Calidad salvo que se pida.
- Verificación visual en producción o en local: **Playwright directo desde
  Node** (`server/node_modules/playwright`, o instalado ad hoc), NO la
  extensión de Claude in Chrome — mismo criterio que ya usaban los
  scripts de `.github/scripts/verificar-*` antes de que existiera esta
  regla escrita.
- Los cambios de `dashboards_config` en producción van por migración
  idempotente (`runOnceMigration`, `server/db.js`) — nunca un script que
  escriba una sola vez a mano. Así un ORLANT ya sembrado en producción
  recibe el cambio solo con el deploy (el proceso se reinicia y las
  migraciones corren solas), sin intervención manual.
- **Monitor automático de producción** (Fase 100, Tema C):
  `.github/workflows/monitor-produccion.yml` revisa produccion SOLO
  DESDE AFUERA (HTTP público) cada 15 minutos (`schedule`) + botón
  manual (`workflow_dispatch`): `GET /api/health` (200, `ok:true`, con 2
  reintentos y 30s de espera antes de dar la plataforma por caída),
  tiempo de respuesta, días que le quedan al certificado TLS (falla si
  quedan menos de 14) y que `http://` redirija a `https://`. Solo
  imprime estado/tiempo/certificado/versión — nunca un cuerpo de
  respuesta crudo (el repo es público). Si algo falla, el job termina en
  rojo (dispara el correo estándar de GitHub de "workflow failed" a
  quien tenga notificaciones activas) y abre — o comenta, si ya hay uno
  abierto — el issue "Producción caída o con problemas" con la etiqueta
  `produccion`; cuando se recupera, comenta ese issue y lo cierra solo.
  No toca AWS, secretos ni `deploy.yml`. Dos cosas a tener en cuenta:
  GitHub puede retrasar unos minutos una corrida programada (`schedule`)
  cuando hay mucha carga en sus runners — no es un fallo del workflow; y
  en un repo **público**, GitHub **desactiva automáticamente los
  workflows programados tras 60 días sin actividad** en el repo (commits,
  PRs, etc.) — se reactiva solo abriendo la pestaña Actions → el
  workflow → botón "Enable workflow" (o con cualquier commit nuevo al
  repo, que cuenta como actividad).
- **Salud del servidor** (Fase 113, Tema C, autorizado explícitamente):
  `.github/workflows/salud-servidor.yml` revisa POR DENTRO del servidor
  (vía SSH, reutilizando EXACTAMENTE el mismo mecanismo ya auditado de
  `audit-instance.yml`/`deploy.yml`: rol OIDC, puerto 22 abierto solo para
  la IP del runner y cerrado al final con `if: always()`, secrets SSH de
  siempre) una vez al día (6 a.m. Colombia) + botón manual
  (`workflow_dispatch`), **solo lectura** (ningún comando cambia nada en
  el servidor): % de uso del disco del sistema y del disco de datos
  (`/opt/inconexion/data`), memoria, cantidad y tamaño de imágenes
  Docker, tamaño de la base, fecha y tamaño del último respaldo local,
  estado de `inconexion-backup.timer` y resultado de la última corrida de
  `inconexion-backup.service` (según su log: si la subida a S3 dijo OK o
  error), y días restantes del certificado TLS. Solo imprime
  números/fechas/OK-ERROR — nunca una línea cruda de log, un nombre de
  archivo, una IP interna ni una ruta de más (el repo es público). Si no
  se puede leer algo sin ampliar los permisos que ya tiene el usuario de
  deploy (ej. el log del servicio sin sudo), lo reporta como
  `SIN_PERMISO` en vez de fallar o pedir más acceso. Falla (abre o
  comenta el issue "Salud del servidor con problemas", etiqueta
  `servidor`; se cierra solo al recuperarse) si: un disco queda por
  encima del 80 %, el último respaldo tiene más de 26 h, el servicio de
  respaldo no terminó en `success`, o quedan menos de 14 días de
  certificado. No toca `deploy.yml` ni amplía permisos IAM.

## Datos reales de clientes

- Los datos reales de clientes (hoy: la carpeta
  `C:\Users\filid\Documents\trabajo inconexion\bases edwin\`, o
  cualquier `.xlsx`/captura con datos reales) **nunca van al repo, a
  GitHub, a logs de CI, ni a capturas commiteadas**. Se referencian por
  ruta absoluta fuera del repo en scripts y documentación, nunca se copia
  su contenido.
- Verificar con datos reales localmente (para confirmar un fix contra el
  archivo real antes de tocar producción) está bien — pero solo imprimir
  estructura/conteos/agregados, nunca valores individuales sensibles
  (nombres de pacientes, etc.).
- Nunca mostrar valores de secretos, contraseñas, cookies, tokens ni
  `storageState` de sesión — ni en el chat, ni en archivos, ni en
  capturas. Si un script necesita una credencial de prueba local, la lee
  de un archivo ya gitignored (ej. `server/data/seed-demo-credenciales.txt`),
  nunca la pide por variable de entorno en texto plano en un comando que
  quede en el historial.

## Alcance del proyecto

- Clientes en producción: **ORLANT y MOBILIZE** (con datos reales),
  **Clínica Aurora** (creada de nuevo en la Fase 153) y **Hospital La
  María** (Fase 160; desde la Fase 354 dividido en Sede Castilla y Sede 33, dos campañas
  hijas — ver `docs/ARQUITECTURA.md`). Aurora y Hospital La María se
  crearon sin datos, con sus pestañas ocultas y visibles solo para el
  administrador; su estado al día (datos cargados, pestañas, sedes) está
  en `PROGRESS.md`. **SURA** (Fase 215) tiene un tablero propio,
  "Televentas" (el HTML de Edwin dentro de la plataforma), también sin
  datos y visible solo para el administrador; el HTML original trae datos
  reales embebidos y vive fuera del repo (se regenera con
  `scripts/sura/generar-televentas.js`). Los otros 12 clientes de antes se borraron en la Fase
  134 y no existen — no inventar datos ni adelantarse a pedidos que no
  han llegado.
- El repositorio es público por decisión del jefe (29/09/2026); no
  reportarlo como pendiente.
- **Inventario de sistemas = el HTML de Edwin, tal cual** (respuestas de
  Edwin, 07/12/2026, `docs/plan-gh-sistemas-desde-cero.md`). Lo genera
  `scripts/gestion-humana/generar-inventario.js` en `public/gestion-humana/`
  (no se edita a mano) y guarda en el servidor (`inv_estado`). **El HTML manda
  también en las reglas**, sobre las decisiones viejas 16, 18, 19 y 20. Lo que se
  agrega: una confirmación antes de «Restaurar» y de «Reemplazar todo» y, por
  pedido de Edwin (16/12/2026, v1.367.0), «Motivo / novedad», «Fecha de retiro» y
  «Adicionales» opcionales en «Ubicación» (Sede y Departamento siguen
  obligatorios; lo aplica el generador con `UBICACION_OPCIONAL`).
  Su HTML trae datos reales (`SEED_RAW`): no entra al repo, no se imprime y no
  se copia. Sigue «cada elemento por separado, sin "equipo de mesa"» (18/11 y
  27/11): su HTML hace lo mismo.
  - **El código de cada activo lo pone el servidor** (pedido del usuario, 23/12/2026,
    v1.410.0): consecutivo, sin repetidos y por rangos (`inventario-rangos.js`,
    `server/inv-codigos.js`). Un código usado nunca se reutiliza y `inv_codigos` no se
    borra. 80001–89999 y 90001–99999 están reservados: de ahí no se asigna. Entre los
    equipos administrables, switch, router y access point van en 50001–59999; los demás, en
    70001–79999. **Los activos que ya existían no se renumeran**, ni al editarlos ni al
    cambiarles el tipo: si su código no es de su rango, dice «Código anterior a los rangos»
    (decisión del usuario, 23/12/2026). Los cambios a su HTML van en `CODIGOS` (generador);
    lo nuevo, en `inventario-codigos.js`.
  - **«Torre / Todo en uno» en un solo registro** (pedido de Bryan, 28/12/2026, v1.435.0):
    solo en «Torres» y en los tipos propios de ese rango. Lleva el serial del equipo, el
    procesador, la RAM y el disco; el «Todo en uno», también el serial de su pantalla. Todo
    opcional. **Sin teclado, mouse ni sistema operativo** (corrección de Bryan, 28/12/2026, v1.436.1): el teclado y el mouse son
    su propio activo, y ningún tipo pide el sistema operativo. La pantalla es la única
    excepción a «cada elemento por separado»; un monitor suelto sigue siendo su propio activo.
    Un serial repetido se avisa, no se impide.
    **Cada tipo tiene su formulario y se nombra solo a sí mismo** (pedido del usuario, 30/12/2026,
    v1.450.2): Torres dice «Torre» y el tipo «Todo en uno», «Todo en uno». El rango de códigos, la
    regla del equipo completo y la ayuda del Excel siguen hablando de los dos.
    **Torre no pide el serial de la pantalla** (pedido del usuario, 31/12/2026, v1.452.1): su monitor
    es un elemento aparte. Lo que una torre ya tenga guardado, o traiga un Excel de antes, se
    conserva y se ve (`PANTALLA_ANTES`, en el generador).
  - **La tarjeta «Equipos asignados» cuenta equipos completos**, no elementos (pedido de
    Sistemas, 29/12/2026, v1.444.0): una persona, un equipo. Completo: portátil con mouse (la
    diadema es opcional), o torre con monitor, teclado, mouse y diadema; un «Todo en uno» vale
    por la torre y el monitor. La regla está solo en `REGLA` (`inventario-equipos.js`): si
    Sistemas pide quitar la diadema también con torre, se quita ahí.
  - **«Descargar el acta al guardar»** (pedido de Sistemas, 29/12/2026, v1.447.0): se elige al
    entregar, recibir o cambiar, y queda por cuenta en `inv_preferencias`. Sin marcar, el acta
    se crea igual, con su número, y queda en «Actas pendientes»: nunca se deja de crear.
  - **«Una sola acta con todo»** (pedido de Sistemas, 29/12/2026, v1.449.0): firmada, cierra las
    actas de ENTREGA pendientes que cubre por completo, con el mismo archivo. Nunca las de
    devolución, las de cambio ni las posteriores. Anular una de las cerradas no borra ese
    archivo; quitar la firma de la única las devuelve a pendientes.
  - **«Cambiar» un elemento** (pedido del usuario, 30/12/2026, v1.450.0): un solo paso y un solo
    guardado, todo o nada, por otro libre de la misma categoría y con el motivo. Sale UNA acta de
    cambio y las ya creadas no se tocan. A quien no está activo en Gestión Humana solo se le recibe.
  - **Qué usuario de SinCo es de cada persona lo confirma Sistemas** (decisión del usuario,
    30/12/2026, v1.452.0): una sola vez por persona y nunca solo por el nombre
    (`server/inv-enlace.js`). El mismo enlace sirve para «¿Cuál de tus equipos?» de Soporte y
    para firmar las actas. Quien no tenga usuario sigue firmando en papel.
  - **Firmar las actas dentro de SinCo** (pedido del usuario, 30/12/2026, v1.454.0): Sistemas
    pide la firma y la persona firma con su usuario. Firma solo la cuenta confirmada; para las
    demás, también el administrador, el pedido no existe. Si el acta cambia, hay que pedirla otra
    vez, y una firmada no se edita. Lo dibujado queda solo en el PDF: no se guarda aparte ni en el
    navegador. `server/firmas.js` no sabe de actas (servirá para Gestión Humana, sin construir);
    lo del Inventario va en `server/inv-firmas.js`. La hoja es una sola, `inventario-acta.js`, en
    la pantalla y en el servidor. Subir el PDF firmado a mano sigue igual.
  - **El inventario anterior (Fases 369 a INV7) y el de inmuebles se
    retiraron** (07/12/2026, v1.332.0): `/activos/*` responde 410. **Sus 9
    tablas `activos*` y los PDF de actas en S3 no se borran**; borrarlos es una
    migración destructiva aparte (inventario, dry-run, respaldo y «OK
    borrar»). Los inmuebles vuelven solo con pedido de Edwin.

## Sistema de diseño

- Tokens de color/tipografía/foco/objetivos táctiles (WCAG 2.1 AA,
  Fase 133): [`docs/sistema-de-diseno.md`](docs/sistema-de-diseno.md).
  Antes de agregar un color nuevo, leerlo.

## Versión y CHANGELOG

- La versión de la app vive en un solo lugar: `server/package.json`
  (`version`). Se expone en `/api/health` (campo `version`, junto a
  `buildId`, sin quitarlo) y discretamente en la interfaz (menú de
  usuario de cada página, clase `.navbar-app-version`).
- Cualquier fase que cambie la app (código, no solo `PROGRESS.md`/`docs/`)
  sube esa versión y agrega su entrada a `CHANGELOG.md` (español simple,
  para Edwin y Jairo — no técnico) en el MISMO PR de la fase:
  - parche (`1.0.x`) para arreglos;
  - menor (`1.x.0`) para funciones nuevas o actualizaciones visuales.
- `CHANGELOG.md` es aditivo igual que `PROGRESS.md`: se agregan entradas
  nuevas, nunca se reescribe una entrada de una versión ya publicada.

## Bitácora

- **Desde la Fase 112**, el detalle narrativo de cada fase (qué se hizo,
  verificación, PRs, estado final) se agrega a
  `docs/historico/progress-fases.md` — ese archivo es el aditivo, nunca
  se reescribe. `PROGRESS.md` (raíz del repo) es ahora un resumen corto
  que se actualiza EN EL SITIO al cerrar cada fase: versión, pestañas y
  bases de ORLANT, números de control, pendientes (apunta a
  `docs/pendientes.md`) y el índice de títulos — nunca crece sin límite.
  Actualizar ambos en el mismo PR de cierre de cada fase.
- Antes de reportar algo como "listo", verificarlo explícitamente (tests
  pasando, CI verde, deploy confirmado, o la verificación real que
  corresponda) — nunca asumir.

## Scripts de verificación (Fase 112)

- Un script que se sigue usando fase tras fase (auditoría local, revisión
  final en producción, generar la guía, patrón de carga real) va en
  `scripts/` (raíz del repo), ordenado por tema (`scripts/qa/`,
  `scripts/produccion/`, `scripts/guia/`) — ver `scripts/README.md`.
- Un script de un solo uso para verificar UNA fase puntual, ya cerrada,
  no se queda en el repo indefinidamente: al reorganizar (o cuando
  estorbe), se archiva con un tag `archivo/...` y sale de `main` — el
  historial completo de Fases 45–111 vive en el tag
  `archivo/scripts-fases-45-111`.
- `server/scripts/` es aparte: son scripts que corre la propia app en
  producción (`seed-demo.js`, `backup.js`, etc.), no QA.

## Capturas de pantalla (Fase 112)

- Las capturas que genera un script de verificación (local o contra
  producción) **nunca se commitean a `main`** — `docs/capturas-demo/`
  llegó a pesar 205 MB creciendo fase tras fase sin que nadie las
  volviera a mirar. Van fuera del repo (quedan en disco, sin subir) o,
  si hace falta adjuntarlas a una corrida puntual, como *artifact* de esa
  corrida de CI (ver el job `pantallas` de `ci.yml`, que sube capturas
  solo cuando falla, con `retention-days` corto).
- La única excepción: las capturas que la guía de uso **realmente usa**
  (`docs/img/guia-uso/` / `public/img/guia/`, generadas por
  `scripts/guia/generar-capturas.js`) — esas sí se commitean porque las
  sirve la app.
