# Plan — integración con la API de Wolkvox (Fase 330, 10/11/2026)

**Estado:** W0 (este plan) y **W1** (réplica oculta, sin API) hechas: la réplica existe en producción
desde la v1.177.0 (12/11/2026, con el OK del usuario). **W2** (13/11/2026): cliente de la API en
el servidor (`server/wolkvox.js`) y botón «Probar conexión», solo para el administrador y solo en la
réplica (sección 8). La plataforma todavía no ha llamado a la API real: falta que el usuario guarde el
token y el servidor (sección 3) y use el botón. Si Wolkvox exige lista blanca de IP, se verá en esa
primera prueba.
Este documento no tiene tokens, números de servidor, URLs reales, nombres ni datos de
clientes (el repo es público). Donde hace falta una URL se escribe `<servidor>` y
`<reporte>`.

## 0. Lo que sabemos de la API y lo que hay que confirmar

| Tema | Lo que sabemos | Por confirmar (antes de la Fase W2) |
|---|---|---|
| Método | GET | — |
| URL | **Confirmado en Postman (13/11):** `https://<servidor>.wolkvox.com/api/v2/reports_manager.php?api=<reporte>&date_ini=AAAAMMDDHHMMSS&date_end=AAAAMMDDHHMMSS` | El valor de `api` de cada reporte que no sea el CDR (sección 2) |
| Autenticación | **Confirmado:** encabezado `wolkvox-token` (exactamente ese nombre), un token por operación, creado en Manager | ¿El token vence? ¿Se puede rotar sin cortar el servicio? ¿Exige IP de origen en lista blanca? (en Postman, desde el equipo del usuario, funcionó) |
| Límite de uso | **Confirmado:** 3000 consultas por día por token. La plataforma se pone un tope propio de 2800 (`WOLKVOX_MAX_CONSULTAS_DIA`) para dejar margen a Postman, que gasta del mismo token | Qué responde Wolkvox al pasarlo (¿429?) y a qué hora se reinicia el día |
| Fechas | `AAAAMMDDHHMMSS`, 24 h; la inicial y la final en el **mismo mes** | Zona horaria (¿hora Colombia?), y si la final es incluyente |
| Reportes | Los mismos de Manager › Reports (skills, CDR, agentes, chats…) | Nombre del reporte de la API para cada archivo de la sección 2 |
| Respuesta | **Confirmado:** 200 con un JSON `{ code, error, msg, data }`; `msg` dice «N records were found» y `data` es la lista de registros. En `cdr_1` se vieron `agent_name`, `date`, `destiny`, `telephone`, `cost`, `time_seg`, `time_min`, `cod_act`, `description_cod_act` y otros: los nombres de las columnas del Excel, en minúscula | Formato de % y tiempos, paginación y tamaño máximo de `data` |

## 1. Campaña réplica oculta: «MOBILIZE PRUEBAS API»

### 1.1 Cómo se arma sin duplicar código

- **Tablero.** La plataforma ya genera el tablero de un cliente a partir de sus módulos:
  `generarLayout(perfil)` en `server/plantillas-cliente.js`, con `PERFILES_ACTUALES.MOBILIZE`.
  Esa función ya se prueba para que reproduzca exacto el tablero guardado de Mobilize, la
  prueba de «foto». La réplica usa ese mismo perfil cambiando solo el nombre:
  `generarLayout({ ...PERFILES_ACTUALES.MOBILIZE, nombre: 'MOBILIZE PRUEBAS API', titulo: 'Mobilize pruebas API' })`.
  Cada panel lleva `campana: 'MOBILIZE PRUEBAS API'`, así que todas las consultas leen
  solo las filas de la réplica. Las tablas son las mismas de siempre, con su columna
  `campana`.
- **Registro de clientes.** Una fila nueva en `clientes_registro`, con los módulos de Mobilize
  que se alimentan de Wolkvox (`flujo_llamadas`, `tipificacion`, `llamadas_unicas`,
  `flujo_hora`, `encuesta`), los mismos `parametros` de Mobilize y uno nuevo,
  `interno: true`. Calidad y «Resumen por asesor» se dejan fuera porque no salen de
  Wolkvox; se pueden agregar después si el supervisor lo pide.
- **Se crea con una migración idempotente** (`runOnceMigration` en `server/db.js`), como
  manda CLAUDE.md para `dashboards_config`. No se usa un script manual. Esa migración no
  toca ninguna fila de `MOBILIZE`.
- **Lo que hoy está escrito a mano como `'MOBILIZE'`** y la réplica necesita igual. Hay que
  pasarlo a un parámetro del registro, o a una lista que incluya a la réplica:
  - `GD_CLIENTES_BOTONES_RESALTADOS` en `public/js/graficas-lineas-logic.js` (botones
    resaltados);
  - `claseUltimaActualizacion` y `salidaNoConectada`: ya están en `parametros`, solo se
    copian.
  - Configuración por campaña que hay que copiar o decidir: el mapeo de skills del cliente
    (Flujo de Llamadas solo cuenta las skills asignadas al cliente), los alias de asesores y
    la clasificación de asesores, si aplica.
  - Las ~75 menciones de `'MOBILIZE'` en `server/db.js` son migraciones viejas que solo
    corren una vez sobre la fila real. No se tocan.

### 1.2 Cómo se garantiza que solo la ve un administrador

Hoy, «visible solo para el administrador» quiere decir «nadie tiene el permiso
`cliente_`/`campana_` de ese cliente». Eso depende de que nadie lo marque por error. Además,
`GET /dashboard/clientes` muestra **todos** los clientes a quien gestiona usuarios
(`gestionPermisos`, `crearUsuarios` o `editarUsuarios`), aunque no sea administrador. Para la
réplica se vuelve una regla del servidor:

1. Una sola función, `esCampanaInterna(nombre)`, lee `parametros.interno` del registro
   (con caché, igual que el resto del registro).
2. Las funciones de acceso devuelven `false` para una campaña interna si el usuario **no**
   es administrador completo (`isFullAdmin`: el administrador maestro o el rol ADMIN),
   **aunque tenga el permiso marcado**. Son estas:
   - `campaignAccess`, `canEvaluateCampaign`, `canLoadCampaign` y la carga del supervisor
     en `server/auth.js`;
   - `clienteAccess` en `server/routes/dashboards.js`;
   - `puedeVerPlantillasDe` (asesor) en `server/routes/calidad.js`.
3. Las listas (`/dashboard/clientes`: `clientes`, `listaClientes`, `campanasCalidad`,
   `registro`) la quitan para quien no sea administrador completo, aunque gestione usuarios.
   El menú, el selector de Calidad y el Centro de cargas salen de esa lista, así que no
   aparece en ninguno.
4. Crear o editar un usuario rechaza (400) un permiso `cliente_`/`campana_`/`cargar_` de una
   campaña interna, y la pantalla de Usuarios no muestra esa casilla.
5. Todas las llamadas a Wolkvox y la comparación (sección 5) son rutas `/api/wolkvox/*`
   **solo para el administrador completo**.

**Pruebas que tienen que fallar antes del cambio:**

- **Matriz completa.** Para cada rol (`ASESOR`, `CALIDAD`, `SUPERVISOR`, `REPORTES`,
  `GERENCIA`, `CLIENTES_DASH`…), incluso con `cliente_`/`campana_` de la réplica metidos
  directo en la base: 403 o 404 en cada ruta GET que recibe `campana` o `cliente`. La lista
  de rutas se saca del propio `app` (`router.stack`), para que una ruta nueva entre sola a la
  prueba. Va como extensión de `fase118-matriz-acceso.test.js`.
- **Listas.** `/dashboard/clientes` no la trae para nadie que no sea administrador, tampoco
  para quien gestiona usuarios. El administrador sí la ve.
- **Enlace directo.** `GET /dashboard/MOBILIZE PRUEBAS API` da 403 para todos los demás.
- **Mobilize real intacto.** El layout y el registro de `MOBILIZE` son idénticos antes y
  después de la migración (prueba de «foto»), y ninguna consulta de la réplica devuelve filas
  con `campana = 'MOBILIZE'`.
- **Verificación en producción, solo lectura,** con una cuenta de cliente y una de
  supervisor: el menú no la muestra y el enlace directo da 403.

## 2. Qué sube hoy el supervisor para cada pestaña de Mobilize

Todas las lecturas pasan por el lector de cada módulo (`public/js/*-logic.js`, que corre en
el navegador y también en Node). Los lectores buscan las columnas **por nombre**, no por
posición. La última columna se deja vacía para que el supervisor diga qué reporte de la API
corresponde a cada archivo.

| # | Pestaña (y lo que alimenta) | Archivo que sube hoy (Wolkvox) | Carga en la plataforma | Columnas que usa la plataforma | Columnas que se leen pero nunca se guardan / se ignoran | Reporte de la API (lo completa el supervisor) |
|---|---|---|---|---|---|---|
| 1 | **Flujo de Llamadas** (resumen, sub-pestañas, nivel de servicio y de atención, tasa de abandono) | Reporte de cola por skill **por día** (hoja `HistQueue…`) | Flujo de Llamadas (`trafico-logic.js`) | Obligatorias: `SKILL_NAME`, `DATE`, `INBOUND_CALLS`, `ANSWER_CALLS`. Si vienen: `ABANDON_CALLS`, `SERVICE_LEVEL_10SEC`, `SERVICE_LEVEL_20SEC`, `SERVICE_LEVEL_30SEC`, `ASA`, `ATA`, `WAIT_TIME`, `AHT` | `ABANDON` se reconoce pero no se lee (la tasa de abandono se recalcula). Solo cuentan las skills asignadas a Mobilize | |
| 2 | **Flujo por hora** (mapas de calor) | Reporte de cola por skill **por hora** (hoja `HistQueue…`) | Flujo por hora (`flujo-hora-logic.js`) | `DATE`, `HOUR`, `SKILL_NAME`, `INBOUND_CALLS`, `ANSWER_CALLS`, `ABANDON_CALLS` | El resto de columnas del reporte no se lee | |
| 3 | **Tipificación**; también da **Eficacia**, las **contestadas** de Llamadas Únicas y las **conectadas** de Llamadas de salida | CDR, «1. Detalle de las llamadas» (hoja `HistCDR…`) | Tipificación, canal Llamadas (`tipificacion-logic.js`) | Obligatorias: `AGENT_NAME`, `DATE`, `DESCRIPTION_COD_ACT`, `SKILL_NAME`. Si vienen: `HORA`, `TIME_MIN`, `TIME_SEC`, `COD_ACT`, `TYPE_INTERACTION`, `HUNG_UP`, `SKILL_ID` | `TELEPHONE` se usa **solo en memoria** para marcar la primera llamada de cada número por día (únicas) y nunca se guarda. `CUSTOMER_ID`, `CONN_ID`, `AGENT_ID`, `DESTINY`, `COST` y `COMMENT` están **prohibidas**: una prueba falla si se leen | |
| 4 | **Llamadas Únicas** (las **abandonadas**) | Skills y servicios, «2. Detalle de llamadas abandonadas» (hoja `HistQueue…`) | Abandonadas (`llamadas-unicas-logic.js`) | Obligatorias: `DATE`, `ANI`, `SKILL_NAME`. Si vienen: `RESULT`, `TYPE_INTERACTION` | `ANI` (teléfono) solo en memoria, para contar un número una vez por día. `CONN_ID`, `CUSTOMER_ID`, `SKILL_ID` y `ABANDON_TIME` no se leen | |
| 5 | **Llamadas de salida** (las **no conectadas**) | CDR, «5. Detalle de las llamadas no conectadas» (hoja `HistCDR…`) | No conectadas (`llamadas-salida-logic.js`) | `AGENT_NAME`, `DATE`. `RING_TIME` y `RESULT` son obligatorias solo para reconocer el reporte | `TELEPHONE`, `DESTINY`, `CUSTOMER_ID`, `CAMPAIGN_ID`, `AGENT_ID` y `CONN_ID` nunca se leen | |
| 6 | **Encuesta** (NPS, resultados por pregunta, comentarios) | Reportes, «4.» encuesta post-llamada (hoja `HistIVR…`) | Encuesta (`encuesta-logic.js`) | Obligatorias: `AGENT_NAME`, `SKILL_NAME`, `DATE`, `Q01`, `Q02`, `Q03`, `Q04`. Si vienen: `VOICE_MESSAGE` (comentario), `CONN_ID` | `ANI`, `AGENT_DNI`, `CUSTOMER_ID`, `Q05`–`Q10`, `RESULT` y `FEELING` se ignoran por nombre | |
| 7 | **Calidad** | No es de Wolkvox: monitoreos hechos en la plataforma, más el Excel de resumen por asesor | Calidad / Resumen por asesor | — | — | No aplica |

Siguen aceptándose las plantillas viejas que el supervisor armaba a mano (Llamadas Únicas con
`AGENT_NAME`, `DATE`, `TELEPHONE`, `SKILL_NAME`, y Llamadas de salida con `TIPO` o
`SKILL_ID`). Con la API ya no harían falta.

### 2.1 Reporte de la API para cada archivo que hoy se sube a mano (W2, 13/11/2026)

Lo único confirmado es el CDR (`api=cdr_1`, probado en Postman). El resto queda como pregunta para
Edwin: el nombre del reporte en la API (el valor de `api`) y un ejemplo de los **nombres** de sus
campos, sin datos.

| Archivo que se sube hoy en Mobilize | Fila de la sección 2 | Reporte de la API (`api=`) | Estado | Preguntas para Edwin |
|---|---|---|---|---|
| **Flujo** de llamadas: cola por skill **por día** (`HistQueue…`) | 1 | — | Sin confirmar | ¿Qué reporte de la API es el de cola por skill por día? ¿Trae `skill_name`, `inbound_calls`, `answer_calls`, `abandon_calls`, `service_level_20sec`, `asa`, `aht`? ¿El nivel de servicio viene en % o en número de llamadas? |
| **Flujo por hora**: cola por skill **por hora** (`HistQueue…`) | 2 | — | Sin confirmar | ¿Es el mismo reporte del flujo con otro parámetro (por hora) o un reporte aparte? ¿Cómo viene la hora (`hour` 0–23, o dentro de `date`)? |
| **CDR**, «1. Detalle de las llamadas» (`HistCDR…`): Tipificación, Eficacia, contestadas únicas y conectadas de salida | 3 | **`cdr_1`** | **Confirmado en Postman** (200, `msg` «N records were found»; campos vistos: `agent_name`, `date`, `destiny`, `telephone`, `cost`, `time_seg`, `time_min`, `cod_act`, `description_cod_act` y otros) | ¿Trae `skill_name`, `type_interaction`, `hung_up` y `skill_id` (la plataforma los necesita)? ¿`date` trae también la hora (hoy el Excel la tiene en `HORA`)? ¿Hay tope de registros por respuesta o paginación? (el CDR del mes pasa de 15.000 filas) |
| **Abandonadas**: «2. Detalle de llamadas abandonadas» (`HistQueue…`) | 4 | — | Sin confirmar | ¿Qué reporte es? ¿Trae `ani`, `skill_name`, `result` y `type_interaction`? |
| **No conectadas**: «5. Detalle de las llamadas no conectadas» (`HistCDR…`) | 5 | — | Sin confirmar | ¿Es `cdr_5` (por la numeración del menú) u otro? ¿Trae `agent_name`, `ring_time` y `result`? |
| **Encuesta** post-llamada, «4.» (`HistIVR…`) | 6 | — | Sin confirmar | ¿Qué reporte es? ¿Las preguntas vienen como `q01`…`q04`? ¿Trae `voice_message` (comentario) y `conn_id`? |

En todos: ¿las fechas de la respuesta están en hora Colombia? ¿`date_end` es incluyente?

**Lo que necesito del supervisor en esta tabla:** para cada fila, el nombre del reporte de la
API y un ejemplo de su respuesta con **datos inventados**, o solo los nombres de los campos.
Así se ve si los campos se llaman igual que las columnas del Excel.

## 3. Dónde viven el token y el número de servidor

- **Solo en el servidor.** Ni en el repo, ni en el navegador, ni en GitHub, ni en un
  workflow, ni en el log de CI. Ninguna respuesta de la plataforma los devuelve.
- **Lugar:** AWS SSM Parameter Store, como `SecureString` bajo el prefijo que ya usa la
  instancia (`server/secrets.js`, `SSM_KEYS`; la política del rol de la instancia ya permite
  leer `/inconexion/prod/*`). Un par de parámetros por operación:
  - `WOLKVOX_MOBILIZE_TOKEN`
  - `WOLKVOX_MOBILIZE_SERVIDOR`

  **Estado (17/11/2026): los dos parámetros ya existen** (los creó el usuario en la consola el 17/11)
  y `/wolkvox/estado` dice «Sí». Las «Probar conexión» de ese día fallaron por conexión, no por el token. El «Diagnóstico de red»
  (Fase W3) mostró que la conexión TCP al 443 de Wolkvox no responde desde la IP estática del servidor
  (ver SSM / consola), mientras el DNS y la salida a internet funcionan: es un bloqueo de red del lado de
  Wolkvox. Se escribió a su soporte el 17/11. Ver `docs/pendientes.md`.

  Más adelante, `WOLKVOX_<OPERACION>_…` para cada operación nueva. `server/secrets.js` se
  amplía para leer las claves que empiezan por `WOLKVOX_`, sin tener que listarlas una por
  una.
- **Confirmado (W2):** producción arranca con `SSM_PARAM_PREFIX` definido en `app.env` (lo
  muestran las corridas en modo `revisar` del workflow `dominio-produccion.yml` del 09/10 y del
  13/10/2026), y `bootstrap.js` lee todos los parámetros bajo ese prefijo. Desde W2,
  `server/secrets.js` copia al entorno los que empiezan por `WOLKVOX_` (el log de arranque muestra
  solo los nombres). Los dos parámetros los crea el usuario en la consola de AWS, nunca un workflow
  del repo; el proceso los lee al arrancar, así que hay que crearlos **antes** del deploy de W2 (o
  esperar al deploy siguiente). Respaldo si algún día SSM no sirviera: los mismos dos valores en
  `app.env` de la instancia, con permisos `600`.
- **En local** (`NODE_ENV=development`), el token y el servidor van en
  `server/data/wolkvox.local.env`, ignorado por git (`server/data/` y `*.env` están en
  `.gitignore`). En las pruebas (`NODE_ENV=test`) ese archivo nunca se lee y nunca se sale a la red.
- **El código** (`server/wolkvox.js`) arma la URL en memoria y manda el token solo en el
  encabezado `wolkvox-token`. Los logs y el historial dicen «Wolkvox Mobilize: reporte X,
  01–10/11, 200, 1.234 filas, 2,1 s». Nunca registran la URL, el token, el número de
  servidor ni el cuerpo de la respuesta. Una prueba lo verifica revisando la salida de
  `console` durante una sincronización simulada.
- **Prueba de que no se filtra:** una búsqueda en `public/` y en las respuestas de `/api/*`
  no encuentra `wolkvox-token` ni el valor del token de prueba.

## 4. Cómo respetar el límite de uso

- **Nunca desde el navegador ni al abrir un tablero.** El tablero solo lee la base. Las
  llamadas a Wolkvox salen únicamente de la sincronización del servidor.
- **Sincronización programada** (un `setInterval` con `unref()`, como la limpieza de
  versiones en `server/server.js`, con un candado para que no corran dos a la vez):
  - **mes en curso:** cada N horas, para empezar 2 veces al día, desde el día 1 hasta ayer.
    Por defecto no se pide el día de hoy, que está incompleto;
  - **mes anterior:** una vez más los primeros días del mes siguiente, para cerrar el mes;
  - **meses cerrados:** no se vuelven a pedir, salvo con el botón «Sincronizar este mes» del
    administrador.
- **Consultas partidas:** siempre dentro de un mes, como exige la API. Si el reporte es
  grande (el CDR puede pasar de 15.000 filas al mes), se parte por días o semanas. El tamaño
  se decide con lo que se vea en la Fase W2.
- **Presupuesto:** una tabla `wolkvox_uso` (operación, día, llamadas hechas) y un tope
  configurable, `WOLKVOX_MAX_LLAMADAS_DIA`, menor que el límite de la licencia. Al llegar al
  tope, la sincronización se detiene y lo anota; no reintenta hasta el día siguiente. El
  botón manual también gasta del presupuesto y tiene una espera mínima entre usos.
- **Reintentos:**
  - con tiempo límite por llamada (≈30 s), hasta 3 intentos con espera creciente (30 s,
    2 min, 10 min) ante caída, tiempo agotado o error 5xx;
  - con 429, se espera lo que diga Wolkvox o se deja para la próxima corrida;
  - con 401 o 403 (token vencido o inválido) **no se reintenta**: queda en rojo para el
    administrador.
- **Registro de cada corrida:** tabla `wolkvox_sync` con operación, reporte, mes, desde,
  hasta, estado, filas, intentos, inicio, fin y un error corto. El error nunca guarda la URL
  ni la respuesta.
- **Escritura:** las filas pasan por **el mismo lector** del módulo, requerido en Node: se
  convierten los campos del JSON a las mismas columnas del Excel. Luego se guardan con el
  **mismo** escritor del servidor, que reemplaza por período en una transacción y respalda
  antes en `cargas_versiones`. Se registran en el Historial como «Sincronización Wolkvox» y
  se limpian las cachés de datos (`datos_version`). Así la API y el Excel calculan
  exactamente igual. Las columnas personales (teléfono y las prohibidas) se descartan en
  memoria; **nunca se guarda la respuesta cruda**.
- **Si Wolkvox está caído:** el tablero sigue mostrando lo último guardado. La «Última
  actualización» pasa a decir «Datos de Wolkvox al 10/11/2026 06:00». Si la última corrida
  falló, el administrador ve un aviso discreto, «No se pudo actualizar desde Wolkvox
  (reintento a las 12:00)». Nunca se borran datos por una sincronización fallida: si no llega
  respuesta completa, no se reemplaza nada.
- **Más adelante:** el monitor de producción (`monitor-produccion.yml`) o la revisión de
  salud del servidor pueden avisar si la última sincronización buena tiene más de X horas.
  Es un cambio de workflow, así que se consulta antes.

## 5. Carga manual y API en la réplica; cómo comparar

- **En la réplica, la fuente es la API.** La carga manual del Centro de cargas sigue
  funcionando ahí, por si hace falta, pero un mes cargado a mano lo reemplazaría la próxima
  sincronización. Por eso el Centro muestra el origen de cada mes («Wolkvox 10/11 06:00» o
  «Manual»), y la sincronización **no pisa** un mes marcado como manual salvo que el
  administrador lo pida.
- **Comparación sin tocar Mobilize real:** una pantalla, o un reporte, solo para el
  administrador: «Comparar con Mobilize». Para un mes, lee **en modo lectura** las cifras ya
  agregadas de `MOBILIZE` (cargado a mano) y las de la réplica (API), con las mismas
  funciones de agregación de cada pestaña, y muestra una tabla por indicador:

  | Indicador | Mobilize (manual) | Réplica (API) | Diferencia |
  |---|---|---|---|
  | Llamadas ingresadas / contestadas / abandonadas | … | … | … |
  | Nivel de servicio 10/20/30 s, ASA, AHT | … | … | … |
  | Flujo por hora (suma del mes y la hora pico) | … | … | … |
  | Tipificaciones (total y las 10 primeras) | … | … | … |
  | Eficacia | … | … | … |
  | Llamadas únicas, abandonadas, de salida conectadas y no conectadas | … | … | … |
  | Encuestas (cuántas, NPS y promedio por pregunta) | … | … | … |

- **Criterio para aprobar:**
  - los conteos deben ser **iguales**;
  - en porcentajes y tiempos se acepta ±0,1 punto o ±1 s, por redondeo;
  - cualquier otra diferencia se explica antes de seguir: hora de corte del reporte, zona
    horaria, llamadas de prueba, skills sin asignar o el día de hoy incompleto.

  Sale solo con totales, sin nombres de asesores ni teléfonos. Una prueba con datos
  sintéticos confirma que dos fuentes iguales dan diferencia 0.

## 6. Fases propuestas (de la más pequeña a la más grande)

Cada fase sigue el ciclo de siempre: rama, pruebas, CI verde, merge con
`--match-head-commit`, versión y verificación. Nada de esto se le muestra al cliente hasta
que esté aprobado.

| Fase | Qué se hace | Qué necesito de ti |
|---|---|---|
| **W0** (esta) | Este plan | Revisarlo con el supervisor y completar la columna de la sección 2 |
| **W1** | Réplica oculta **sin API**: `interno` en el registro, las funciones de acceso, la matriz de pruebas de la sección 1.2, y la migración que crea «MOBILIZE PRUEBAS API» con el tablero de Mobilize, vacío. Verificación en producción, solo lectura, con una cuenta de cliente y una de supervisor | El OK al nombre, y el OK para que la migración cree la réplica en producción (escribe en producción) |
| **W2** | `server/wolkvox.js`: cliente GET (encabezado, fechas `AAAAMMDDHHMMSS`, partición por mes, tiempo límite, reintentos, presupuesto, logs sin secretos), probado con un servidor falso local. Ruta del administrador «Probar conexión»: una llamada mínima que devuelve solo el estado, cuántas filas y los **nombres** de los campos | El token de Mobilize y el número de servidor, cargados por ti en SSM o en `app.env`, nunca por chat. La ruta y los parámetros de Postman **sin token**. El límite exacto de la licencia. Saber si Wolkvox exige lista blanca de IP (te doy la IP de salida de la instancia) |
| **W3** | **Flujo de Llamadas** desde la API (reporte por skill por día) en la réplica, con el botón «Sincronizar este mes» y la comparación contra Mobilize de un mes cerrado | El nombre del reporte, la lista de skills de Mobilize y un mes de referencia ya cargado a mano |
| **W4** | **Flujo por hora** | El reporte por hora, si es otro |
| **W5** | **CDR → Tipificación**, Eficacia, contestadas únicas y conectadas de salida: el de más volumen y con datos personales en la respuesta. Se descartan en memoria y hay prueba de que no se guardan | El nombre del reporte CDR y si viene paginado |
| **W6** | **Abandonadas** y **no conectadas** | Sus dos reportes |
| **W7** | **Encuesta** (HistIVR) | El reporte de la encuesta |
| **W8** | **Sincronización programada**, con `wolkvox_sync`, `wolkvox_uso`, el estado «Datos de Wolkvox al…», los avisos y el origen por mes en el Centro de cargas | La frecuencia deseada y el tope diario |
| **W9** | **Aprobación y paso a Mobilize real**, módulo por módulo, solo con el OK del supervisor y del cliente. La carga manual queda como respaldo | El OK escrito. Para otra operación, su token y su servidor |

## 7. Riesgos y preguntas abiertas

**Riesgos**

- **Límite de la licencia:** si se agota, se pierde la sincronización del día. Para
  mitigarlo: tope propio menor que el de la licencia, meses cerrados que no se vuelven a
  pedir, y nunca llamadas desde el navegador.
- **Datos personales en la respuesta:** el CDR y la encuesta traen teléfonos y otros datos
  del cliente final. Se aplica la misma lista de columnas permitidas que en los Excel, se
  descarta todo en memoria, nunca se guarda ni se registra la respuesta, y las pruebas usan
  solo datos sintéticos.
- **Secretos en un repo público:** el token o el servidor podrían colarse en logs, errores o
  capturas. Se mitiga con logs sin URL, errores recortados, la prueba de la sección 3 y que
  ningún workflow los use.
- **Las cifras no coinciden con el Excel:** puede pasar por zona horaria, hora de corte,
  formato de % o de tiempos, o llamadas de prueba. Por eso existe la comparación de la
  sección 5 antes de aprobar.
- **Fuga de la réplica:** que alguien la vea por una ruta que no revise el acceso. Se mitiga
  con la matriz generada desde `router.stack` y con la verificación en producción con
  cuentas reales de cliente y supervisor.
- **Wolkvox caído o lento:** se muestra el último dato con su fecha y hora, y nunca se borra
  nada si la respuesta no llegó completa.
- **Volumen:** el CDR tiene 15.000–30.000 filas al mes. Se pide por partes, se escribe en una
  transacción y nunca se mandan filas crudas al navegador.
- **Cargas simultáneas:** una sincronización mientras alguien sube a mano. Se usa el mismo
  candado de `server/cargas-simultaneas.js`.

**Preguntas abiertas** (para el supervisor y para Wolkvox)

1. ¿Qué reporte de la API corresponde a cada fila de la tabla de la sección 2?
2. ¿El límite es por día, por hora o por minuto? ¿Cuánto es para Mobilize? ¿Qué responde
   Wolkvox al pasarlo?
3. ¿Los campos del JSON se llaman igual que las columnas del Excel? ¿Cómo vienen los
   porcentajes y los tiempos?
4. ¿Las fechas de la respuesta están en hora Colombia? ¿La fecha final es incluyente?
5. ¿Los reportes grandes (CDR) vienen paginados o tienen un tope de filas por respuesta?
6. ¿El token vence? ¿Exige lista blanca de IP?
7. ¿Con qué frecuencia quiere el supervisor ver el mes en curso actualizado?
8. ¿La réplica debe tener también Calidad (monitoreos), o solo lo de Wolkvox?
9. ¿Se pide también el día de hoy, que está incompleto, o solo hasta ayer?

## 8. Fase W2: lo que se construyó (13/11/2026)

- **`server/wolkvox.js`** (cliente, solo en el servidor):
  - arma `https://<servidor>.wolkvox.com/api/v2/reports_manager.php?api=…&date_ini=…&date_end=…`
    en memoria y manda el token **solo** en el encabezado `wolkvox-token`. El servidor solo se
    acepta como nombre corto (letras, números y guiones), nunca como una URL;
  - **tiempo máximo** de espera por consulta: 30 s (`WOLKVOX_TIEMPO_MAXIMO_MS`), conexión y
    cuerpo incluidos;
  - **fechas** `AAAAMMDDHHMMSS` reales, en orden y **dentro del mismo mes**; si no, no se consulta;
  - **contador** por operación y día (hora Colombia) en la tabla `wolkvox_uso`. Cada consulta se
    cuenta **antes** de hacerla. Al llegar al tope (2800 por defecto, nunca más de 3000) no se
    llama más hasta el día siguiente;
  - **errores con texto fijo** (sin configurar, rango, tope, tiempo agotado, sin conexión, token
    rechazado 401/403, 429, otro código, JSON inválido). Nunca se reenvía el mensaje original, que
    puede traer la URL;
  - **el log** dice solo «[wolkvox] MOBILIZE cdr_1 200 N filas 1.2 s»: nada de URL, token,
    servidor ni cuerpo.
- **`server/routes/wolkvox.js`**: `GET /api/wolkvox/estado` y `POST /api/wolkvox/probar`. Solo el
  administrador completo (403 para los demás, aunque tengan el permiso de la réplica) y solo una
  campaña **interna** con operación de Wolkvox: hoy solo `MOBILIZE PRUEBAS API` → operación
  `MOBILIZE`. El Mobilize real y los demás clientes dan 404. «Probar» pide `cdr_1` de una hora
  (08:00 a 08:59) del día elegido (ayer, por defecto), con 30 s de espera mínima entre pruebas.
  Responde **solo** el código HTTP, `code`, `msg`, cuántas filas y los **nombres** de los campos;
  nunca un valor. Queda una línea en el Historial (`WOLKVOX_PRUEBA`, sin secretos ni valores).
- **Botón «Probar conexión»** en el encabezado del tablero, oculto salvo para el administrador
  completo en una campaña interna (`public/js/wolkvox-prueba.js`). Pinta todo con `textContent`.
- **Todavía no se guarda nada de la API** en las tablas de la réplica: eso empieza en W3.
- **Pruebas** (`faseW2-wolkvox.test.js`, con un Wolkvox falso y datos inventados): fechas, URL y
  encabezado, tiempo agotado, errores sin secretos, log sin secretos, tope, respuesta sin valores,
  permisos por rol, 404 para clientes reales, carga desde SSM y botón oculto.

## 9. Plan B (agente en la oficina): B1 hecho, cómo seguir (17/11/2026)

**B1 (v1.206.0):** `POST /api/wolkvox/agente/flujo` (`server/wolkvox-ingesta.js`), apagado sin
`WOLKVOX_AGENTE_CLAVE_SHA256` en SSM. Solo la réplica «MOBILIZE PRUEBAS API» y solo Flujo
(excepción escrita del usuario, anotada en `CLAUDE.md`).

**Lo que dijeron las consultas reales** (2 de 3 autorizadas usadas; la tercera NO se gastó):
- `skill_2`: no existe (404).
- `skill_1`: una fila por skill (llamadas, nivel de servicio, abandono, ASA, ATA), **sin fecha**, sin
  AHT ni espera. Responde por el rango pedido, así que para tener el día hay que pedir **un día por
  consulta**.
- `skill_3`: total del día, **sin skill**.

**Decisión pendiente del usuario (antes de B2):**
- **Opción A — `skill_1` día a día:** ~30 consultas por mes (una por día), con detalle por skill
  como el Flujo actual. Más consultas contra el límite de uso de Wolkvox (sección 4).
- **Opción B — `skill_3`:** pocas consultas, pero el Flujo quedaría con una sola «skill» (total del
  día), sin el desglose por skill que hoy tiene la pestaña.
- En las dos, AHT y espera siguen viniendo solo del archivo manual.

**Pasos que siguen (cada uno con su OK):**
1. Decidir A o B.
2. B2: el agente (script en el PC de la oficina, fuera de producción) que arme el cuerpo y lo envíe;
   la clave del agente vive solo en ese PC, nunca en el repo.
3. Generar la clave, guardar SOLO su huella sha256 en SSM (`WOLKVOX_AGENTE_CLAVE_SHA256`) y, si se
   quiere, la IP de la oficina en `WOLKVOX_AGENTE_IPS` — necesita OK explícito para tocar SSM.
4. Primer envío real a la réplica y comparar contra la carga manual de Mobilize del mismo mes
   (sección 5).

## 10. Plan A: consulta automática desde el servidor, fase A1 (18/11/2026)

**Decisión del usuario (18/11):** `skill_1` día por día. Wolkvox todavía no tiene la IP
del servidor (ver SSM / consola) en su firewall; A1 deja todo listo y **apagado**.

**Qué hace** (`server/wolkvox-auto.js`, arranca con `server.js`, nunca en pruebas):
- Revisa cada minuto si es la franja de las **7:00 o 13:00 (hora Colombia)**; cada franja corre
  una sola vez (tabla `wolkvox_auto_corridas`, sobrevive a un reinicio).
- Antes de correr lee el interruptor **`WOLKVOX_AUTO_ACTIVO` fresco de SSM** (mismo prefijo y
  permiso que el arranque). Solo con `1` corre. Si SSM no responde, no corre. Apagada no deja
  rastro. Borrar el parámetro o ponerle `0` la apaga sin redesplegar. Encenderla tampoco necesita
  redesplegar: basta con que el parámetro exista antes de la franja.
- Pide `skill_1` **un día por consulta** (`00:00:00` a `23:59:59`) del 1 del mes en curso a
  **ayer** (hoy está incompleto), y los días 1 a 3 también **todo el mes anterior**. Máximo ~62
  consultas por corrida, ~124 al día.
- **Tope:** el contador diario de W2 (2.800, nunca más de 3.000). Si lo que hay que pedir no cabe
  en lo que queda del día, no empieza.
- **Todo o nada por mes:** si un día falla, ese mes no se toca. Con el mes completo: la misma
  validación de la ingesta B1 (`validarCuerpo`), respaldo del mes (Deshacer del Centro de cargas)
  y reemplazo del mes de la réplica (`reemplazarMesFlujo`), sin tocar el mapeo de skills.
- **AHT y espera** no vienen en `skill_1`: para cada día y skill se conserva el valor que ya
  estaba (el del archivo manual). Si no había, queda vacío.
- **Si Wolkvox no responde** (tiempo agotado de 30 s, sin conexión, 401/403, 429, 5xx, respuesta
  rara): se detiene en la **primera** falla, lo anota y **no reintenta**; la próxima oportunidad
  es la franja siguiente.
- **Historial:** una línea `WOLKVOX_AUTO` por corrida (actor «Consulta automática Wolkvox»):
  mes, días, filas, cuántas skills, cuántas reemplazó, consultas y segundos, o el código del error.
  Nunca token, servidor, URL, cuerpo ni nombres de skills. Si los campos de `skill_1` no son los
  esperados, anota **solo los nombres** de los campos para ajustar el lector.
- **Lector de `skill_1`:** busca los campos sin importar mayúsculas: `skill_name`,
  `inbound_calls`, `answer_calls`, `abandon_calls`, `service_level_20seg` («75.0 %»),
  `abandon`, `asa`/`ata` («h:m:s»), con alternativas. La fila sin skill (total) se omite.
  Los nombres exactos de `skill_1` no se anotaron en B0: la primera corrida real los confirma.
- `GET /api/wolkvox/estado` (solo admin, réplica) suma `auto`: horarios, si el interruptor estaba
  en 1 al arrancar y la última corrida.
- **Pruebas** (`faseA1-wolkvox-auto`, 14, con Wolkvox simulado): plan de días, franjas, lector,
  corrida completa (URL, encabezado, respaldo, AHT conservado, Mobilize intacto), una franja una
  vez, tiempo agotado sin reintento, falla a mitad de mes, 401, campos desconocidos, validación,
  tope, sin credenciales, programador (apagado/encendido/fuera de franja/SSM caído), interruptor
  y estado sin secretos.

**Cómo encender (cuando Wolkvox agregue la IP), cada paso con OK:**
1. «Diagnóstico de red» en la réplica: debe decir TCP y TLS ok por IPv4 (no gasta consultas).
2. Crear `/inconexion/prod/WOLKVOX_AUTO_ACTIVO` = `1` (tipo String) en SSM.
3. Una sola corrida de prueba (la franja siguiente), revisar el Historial y comparar el Flujo de la
   réplica con el Flujo manual de Mobilize del mismo mes (sección 5).
4. Si algo no cuadra: poner el parámetro en `0` y, si hace falta, «Deshacer» el mes en el Centro
   de cargas de la réplica.

### 10.1 Fase A2 (18/11/2026): «Probar» con el mismo formato que funcionó desde el PC

- Wolkvox agregó la IP del servidor; el «Diagnóstico de red» dio DNS, TCP y TLS ok por IPv4. Pero
  «Probar» con el 17/11 respondió **HTTP 404**: pedía `cdr_1` de 08:00 a 08:59 y mandaba además
  `Accept: application/json`. Lo que funcionó desde el PC (B0) fue
  `/api/v2/reports_manager.php?api=skill_1&date_ini=AAAAMMDD000000&date_end=AAAAMMDD235959` con solo
  el encabezado `wolkvox-token`.
- Ahora «Probar» pide `skill_1` del **día completo** con ese mismo formato (la consulta automática
  ya lo usaba), sin `Accept`, y muestra los **nombres de skill** (no son datos personales).
- Ante un error HTTP se lee del JSON solo `code` y `msg` (limpios, recortados; el `msg` se descarta
  si trae el token, el servidor o algo con forma de clave) y salen en el mensaje y el Historial.
- La consulta automática toma un 404 cuyo `msg` dice «sin registros» como un día sin llamadas; otro
  404 detiene la corrida como antes.
- Columnas reales de `skill_1` (B0, 17/11): `skill_name, skill_id, inbound_calls, answer_calls,
  abandon_calls, service_level_10seg, service_level_20seg, service_level_30seg, service_level_0seg,
  abandon, asa, ata`: coinciden con el lector de la consulta automática.

### 10.2 Fase A3 (18/11/2026): «Ejecutar ahora»

- `POST /api/wolkvox/auto/ejecutar` (solo admin completo, solo la réplica) y botón «Ejecutar ahora»
  en la ventana de Wolkvox (con confirmación). Corre la misma corrida que la programada (mismo plan de
  días, tope diario, validación, respaldo y sin reintentos).
- Exige `WOLKVOX_AUTO_ACTIVO=1` (leído fresco de SSM): apagada → 409. Una vez cada 10 min (429).
  `maxConsultas` opcional (1 a 62): si el plan necesita más, no empieza. Un candado común impide
  que corra a la vez que la programada.
- Historial: `WOLKVOX_AUTO` con «Ejecutar ahora · …» y el administrador como actor.

### 10.3 Primera corrida real y comparación (18/11/2026); Fase A4

- **Primera corrida real (18/11, 10:28 Colombia, «Ejecutar ahora», autorizada hasta 20 consultas):** estado ok, 17 consultas (uso del día 20 de 2.800), noviembre 1–17: 68 filas (17 días × 4 skills), reemplazó 0 (la réplica no tenía noviembre), con respaldo, 1,6 s. Historial: una línea `WOLKVOX_AUTO` «Ejecutar ahora · …».
- **Comparación con el Flujo manual de MOBILIZE (solo lectura):** el manual de noviembre tiene solo SKILL SAC, 8 días (03–12/11). En esos 8 días × SKILL SAC: llamadas, contestadas, abandonadas, nivel de servicio 20 s, ASA y ATA **8/8 iguales (diferencia máxima 0)**. % de abandono no comparable (el manual lo tiene vacío). Totales SKILL SAC del mes: réplica 37 / 36 / 1, manual 29 / 29 / 0; la diferencia está en días sin fila manual (el archivo manual llega hasta el 12/11).
- **Skills que sobraban:** ENCUESTA LLAMADAS DE SALIDA, Skill Key Account y Wolk, con 0 llamadas los 17 días (51 filas en cero).
- **Decisiones del usuario (18/11) → Fase A4 (v1.208.1):** no excluir skills por nombre, sino **descartar las filas con 0 llamadas** (si una skill empieza a recibir llamadas, aparece sola; un mes con todo en cero no se reemplaza); **guardar el nivel de servicio a 10 s y 30 s** (`service_level_10seg`/`_30seg`) sin mostrarlos (la pestaña de Flujo muestra solo 20 s desde la Fase 68; Edwin decide si los quiere ver). La validación común (B1 y A1) acepta esos dos campos (0–100).
- **Interruptor:** queda en 1. Siguiente: comparar otra vez después de la corrida de las 7:00 del 19/11 y decidir si se pasa al MOBILIZE real (autorización nueva por escrito, ver `CLAUDE.md`).

### 10.4 Catálogo de reportes de la API (Fase A5, 18/11/2026)

**Fuente:** el centro de ayuda de Wolkvox (wolkvox.helpjuice.com: columnas de cada reporte de
Wolkvox Manager) y la guía de la API en wolkvox.com (patrón
`reports_manager.php?api=…&date_ini=…&date_end=…`, encabezado `wolkvox-token`, fechas
`AAAAMMDDHHMMSS`, máximo 2 consultas a la vez por token, límite diario = licencias × 1.000). El
portal developers.wolkvox.com no respondió (522). **Regla observada:** el `api=` es
`<grupo>_<número del reporte en Manager>`: `skill_1` = Skills 1 (columnas idénticas), `skill_3` =
Skills 3 (por día); `skill_2` dio 404, así que **no todos los reportes de Manager están en la API**.
Las columnas reales se confirman con «Probar» (abajo).

| Reporte (Manager) | `api=` probable | Columnas (documentación) | Sirve para |
|---|---|---|---|
| Skills 1 · Llamadas y NS por skill | `skill_1` ✔ prod | abandon, abandon_calls, answer_calls, asa, ata, inbound_calls, service_level_0seg, service_level_10seg, service_level_20seg, service_level_30seg, skill_id, skill_name | **Mobilize Flujo** (ya en uso) |
| Skills 3 · por día | `skill_3` ✔ | date + lo de skill_1, wait_time, aht (sin skill) | Total del día |
| Skills 4 · Llamadas y NS por hora | `skill_4` ✔ prod | abandon, abandon_calls, acw, aht, answer_calls, asa, ata, att, hour, inbound_calls, service_level_10seg, service_level_20seg, service_level_30seg, skill_id (**sin skill_name**) | **Mobilize Flujo por hora**; AHT por hora |
| Skills 7 · por hora y día, todas las skills | `skill_7` | date, skill_id, skill_name, hour, inbound/answer/abandon_calls, service_level_10/20/30sec, wait_time, abandon, aht, asa, ata | **Flujo por hora del mes** en una consulta; trae **AHT y espera** |
| Skills 9 · Abandonadas por intervalo | `skill_9` | skill_id, skill_name, abandon_calls, abandon_0sec_10sec … abandon_greater_than_51sec | **Abandonadas** por tiempo de espera |
| Agentes 1 · Tiempo por estado | `agent_1` ✔ prod | acw_time, agent_dni, agent_id, agent_name, aht, aht_inbound, aht_outbund (así, sin la «o»), aux_time, calls, hits, inbound, inbound_time, internal, login, login_time, logout, occupancy, outbound, outbound_time, ready_time, ring_time, rpc | **Portal Asesor** (llamadas, AHT, ocupación, pausas) |
| Agentes 5 · Estados por hora y agente | `agent_5` | agent_id, hour, calls, inbound, outbound, internal, ready/inbound/outbound/acw/ring/login/aux_time, aht, occupancy | Portal Asesor por hora |
| Agentes 7 · Login - Logout | `agent_7` ✔ prod | agent_dni, agent_id, agent_name, date, login, login_time, logout (una fila por sesión) | **Malla: puntualidad** (login vs. inicio del turno, logout vs. fin) |
| Agentes 8 · Estados hora a hora | `agent_8` | date, hour, agent_id, agent_dni, agent_name + lo de agentes 5 | Adherencia por franja |
| Chats 1 · Chats | `chat_1` ❌ 404 «Validate dates entered» con el día completo | conn_id, channel (whatsapp…), date, date_close, routing, customer_name/email/phone, agent_id/name, time_on_agent, chat_duration, cod_act, description_cod_act, transfer, skill_id, first_response_time, feeling, user_id, bsuid… | **ORLANT WhatsApp** (hoy HistChat; MOBILIZE no maneja WhatsApp); trae datos personales: se descartan |
| Chats 13 · Cerrados por canal | `chat_13` | conteo de chats cerrados por canal | Totales de WhatsApp |
| CDR 1 · Detalle de llamadas | `cdr_1` ✔ prod | agent_id, agent_name, campaign_id, cod_act, cod_act_2, comment, conn_id, cost, customer_id, date, description_cod_act, description_cod_act_2, destiny, hang_up, skill_id, skill_name, telephone, time_min, time_seg, type_interaction | **Tipificación, Eficacia, únicas, salida**; trae teléfonos: se descartan |

✔ prod = columnas confirmadas con «Probar» desde producción el 18/11/2026 (día 17/11, réplica, solo nombres de columnas y número de filas: skill_1 4 filas, skill_4 3, agent_1 3, agent_7 3, cdr_1 6; 5 consultas autorizadas). `cdr_1` con una sola hora (08:00–08:59) había dado 404 el mismo día: con el día completo responde. ✔ = confirmado en otra consulta real. Lo demás: nombre probable según la regla; se confirma con
«Probar» (lista cerrada en `server/wolkvox.js` → `REPORTES`).

### 10.5 Llenar la réplica con la API (plan aprobado el 18/11/2026)

**Autorización escrita del usuario (18/11, una sola vez, anotada en `CLAUDE.md`):** la consulta
automática puede guardar todos los reportes de esta tabla **solo para la réplica «MOBILIZE PRUEBAS
API», nunca para el MOBILIZE real**. De `cdr_1` se descartan en memoria, antes de guardar, los
teléfonos, los datos del cliente y los comentarios. Calidad queda fuera.

**Cómo:** cada reporte se convierte a las MISMAS columnas del Excel y pasa por el mismo lector
(`public/js/*-logic.js`) y el mismo escritor del servidor, con la campaña de la réplica y **sin
tocar el mapeo de skills** (si no, las skills de MOBILIZE pasarían a la réplica). Todo o nada por
mes, respaldo antes de reemplazar, sin reintentos, Historial sin datos. Cada módulo se enciende
aparte (`WOLKVOX_AUTO_MODULOS` en SSM, lista separada por comas) y se compara con lo manual de
MOBILIZE antes de pasar al siguiente.

| Paso | Pestaña | Reporte | Estado |
|---|---|---|---|
| 0 | Flujo (día) | `skill_1` | En marcha |
| 1 | Flujo por hora + AHT y espera del Flujo | `skill_7` ✔ (mes completo en 1 consulta, 33 filas el 1–17/11) | Hecho (Fase A7), apagado |
| 2 | Tipificación, Eficacia, únicas contestadas, conectadas de salida | `cdr_1` | Hecho (Fase A8), apagado |
| 3 | Llamadas de salida: no conectadas | `cdr_5` ✔ (mes completo, 35 filas; columnas agent_id, agent_name, campaign_id, conn_id, customer_id, date, destiny, result, ring_time, telephone, type_interaction) | Hecho (Fase A15); encendido y comparado (A17): 01–12/11 = real |
| 4 | Llamadas únicas: abandonadas | Manager «Skills & Servicios › 2. Detalle de llamadas abandonadas»; `skill_2` dio 404 (17/11, sin día ni mensaje anotados) | `skill_2` ✔ (A18: 200, mes completo en 1 consulta). Módulo `abandonadas` hecho (Fase A19, v1.234.0), apagado |
| 5 | Encuesta | Desconocido (hoja «HistIVR») | Preguntar |
| ~~6~~ | ~~WhatsApp~~ | — | **No aplica (usuario, 19/11):** MOBILIZE no maneja WhatsApp; sale de los pendientes de la réplica. `chat_1` (404 «Validate dates entered») queda solo como dato para otro cliente. |

### 10.6 Paso 1 hecho: `skill_7` (Fase A7, 18/11/2026)

- **Consultas de prueba (2 de 4 autorizadas, réplica, 1–17/11, solo columnas y filas):** `skill_7` con
  el mes completo en UNA consulta: 200, 33 filas, columnas abandon, abandon_calls, aht, answer_calls,
  asa, ata, date, hour, inbound_calls, service_level_10seg/20seg/30seg, skill_id, skill_name,
  wait_time. `cdr_5` con el mes completo: 200, 35 filas (columnas en la tabla de 10.5).
- **Módulo `flujo_hora`** (`server/wolkvox-modulos.js`): una consulta por mes (del 1 a ayer; los días
  1 a 3 también el mes anterior). Las filas se convierten a la hoja del Excel por hora (DATE, HOUR,
  SKILL_NAME, INBOUND_CALLS, ANSWER_CALLS, ABANDON_CALLS) y pasan por `flujoHoraParseFilas`, el
  mismo lector de la carga manual. Cualquier fila inválida o fuera del rango = el mes no cambia.
  Las filas en cero salen. Reemplaza el mes de `flujo_hora` de la réplica con respaldo.
- **AHT y espera del Flujo diario:** por día y skill, promedio ponderado de las horas (AHT por
  contestadas, espera por ingresadas), en las filas que ya escribió `skill_1`, con respaldo. La
  comparación con lo manual dirá si el ponderado coincide con el número de Wolkvox por día.
- **Encender:** `WOLKVOX_AUTO_MODULOS` = `flujo_hora` (String) en SSM; corre después del Flujo en la
  franja de las 7:00 y la 1:00, o con «Ejecutar ahora» (`modulo: 'flujo_hora'`). Historial
  `WOLKVOX_MODULO`.
- **Comparación tras la corrida de las 13:00 del 18/11 (solo lectura, Brave, sin consultas extra):**
  la corrida trajo 33 filas día-hora-skill (1 consulta) y AHT/espera en 11 filas del Flujo. En los 8
  días comunes con el manual de MOBILIZE (03–12/11, SKILL SAC): **25/25 celdas día-hora iguales**
  (ingresadas/contestadas/abandonadas 29/29/0 en las dos); espera **8/8** (±1 s); AHT **7/8** (el
  03/11 difiere 3 s: 269 vs 272, por el ponderado de las horas). Skill Key Account: 0 llamadas en
  las dos. La réplica tiene además 13–17/11 (37/36/1 en el mes).

### 10.7 Paso 2 hecho: `cdr_1` (Fase A8, 18/11/2026)

- **Módulo `cdr`** (`server/wolkvox-modulos.js`): una consulta `cdr_1` **por día** (del 1 a ayer; los
  días 1 a 3 también el mes anterior), porque el mes completo en una consulta no se probó. Las filas
  se convierten a la hoja del Excel del CDR **solo con las columnas que lee la plataforma**:
  AGENT_NAME, DATE (trae la hora), DESCRIPTION_COD_ACT, SKILL_NAME, TIME_MIN, TIME_SEC (de
  `time_seg`), COD_ACT, TYPE_INTERACTION, HUNG_UP (de `hang_up`), SKILL_ID y TELEPHONE. Las demás
  (`customer_id`, `comment`, `conn_id`, `destiny`, `cost`, `agent_id`, `campaign_id`,
  `cod_act_2`, `description_cod_act_2`) **nunca entran**. TELEPHONE solo sirve, en memoria, para
  marcar la primera llamada de cada número por día (`unicaDia`) y nunca se guarda.
- Pasa por `tipificacionParseFilas` con las mismas opciones que la carga manual de MOBILIZE (excluir
  «PRUEBA», marcar únicas del día, conservar las de salida) y se guarda con `cargarTipificaciones`
  (canal Llamadas) **reemplazando el mes completo** de la réplica, con respaldo. Eficacia, Llamadas
  únicas (contestadas) y Llamadas de salida (conectadas) leen de ahí.
- **Encender:** agregar `cdr` a `WOLKVOX_AUTO_MODULOS` (por ejemplo `flujo_hora,cdr`); o «Ejecutar
  ahora» con `modulo: 'cdr'`. Unas 17–31 consultas por corrida.

### 10.8 Fase A9 (18/11/2026, pedido de Edwin): `cdr_1` por mes y franja de medianoche

- `cdr_1` acepta el mes completo (consulta de prueba autorizada: 1–17/11 en UNA consulta, 200, 80
  filas, las mismas 20 columnas): el módulo `cdr` pide una sola consulta por mes (del 1 a ayer).
- Nueva franja **00:05–00:59 (Colombia)**, además de las 7:00 y la 13:00: a esa hora «ayer» es el día
  que acaba de terminar, así que la corrida lo cierra completo. Aplica a todo lo encendido (Flujo,
  login de agentes y módulos), siempre solo para la réplica.

### 10.9 Primera corrida de `cdr` y comparación (18/11/2026)

- **Corrida (15:39, «Ejecutar ahora», `modulo: 'cdr'`, tope 1 consulta, autorizada):** estado ok, 1
  consulta (uso del día 47 de 2.800), noviembre: 35 llamadas, **0 de salida**, 31 únicas de ingreso,
  reemplazó 0, con respaldo, 0,3 s. MOBILIZE real sin tocar.
- **Comparación solo lectura, por día, en los 8 días que están en los dos lados (03–12/11):**
  - **Únicas contestadas: 7/8 iguales**; el 04/11, réplica 4 y manual 5.
  - **Tipificación (ingreso): 7/8 días con el mismo total**; el 04/11, 6 contra 7 (la misma llamada
    que falta en únicas). El total de la pestaña difiere todos los días porque el manual incluye
    las llamadas de salida y `cdr_1` no trajo ninguna.
  - **Llamadas de salida conectadas: no comparable**: la réplica tiene 0 (`cdr_1` no trae salida);
    el manual, 38 de salida y 20 conectadas en esos 8 días. La salida tendría que venir de otro
    reporte (`cdr_5` u otro), por confirmar.
  - **Eficacia: no comparable**: la lista de códigos positivos (`EFICACIA_CODIGOS_POSITIVOS`,
    `server/eficacia.js`) es por nombre de campaña y solo tiene `MOBILIZE`; la réplica no la
    hereda (`replicaDe`). Las contestadas que usaría (ingreso) coinciden con el manual 7/8.
- **Privacidad:** la tabla `tipificaciones` no tiene columnas de teléfono, cliente ni comentario;
  el módulo descarta `customer_id`, `comment`, `conn_id`, `destiny` y demás, y el teléfono solo
  marca las únicas en memoria. Las respuestas de la réplica revisadas no traen esos campos ni
  números largos.
- **Fase A10 (v1.221.0):** la réplica usa los códigos positivos de MOBILIZE → **Eficacia 7/8 días
  igual** (04/11: 6 contestadas y 1 positiva contra 7 y 1, la misma llamada que falta).

### 10.10 Pruebas de reportes candidatos (18/11/2026, Fase A10; 10 de 12 consultas autorizadas)

Solo columnas y número de filas, réplica, desde producción. «mes» = 1–17/11 en una consulta.

| `api=` | Resultado | Columnas / lectura |
|---|---|---|
| `cdr_5` (04/11 y 10/11) | 200 · 2 y 7 filas | agent_id, agent_name, campaign_id, conn_id, customer_id, date, destiny, result, ring_time, telephone, type_interaction. **No cuadra** con la salida del manual (8 y 9 de salida; 5 y 4 no conectadas): el manual cuenta las filas `outbound_ma` del CDR y la «no conectada» por código de tipificación; `cdr_5` son intentos del marcador. |
| `skill_9` (mes) | 200 · 4 filas | abandon_calls y por intervalo (0–10 s … >51 s), skill_id, skill_name. **Conteo por skill, sin día ni llamada**: daría abandonadas por día con una consulta por día, pero no las únicas abandonadas (necesitan el detalle). |
| `cdr_2` (mes) | 200 · 3 filas | agent_name, calls, cost. No sirve (costo por agente). |
| `cdr_3` (mes) | 404 «Validate dates entered» | — |
| `chat_13` (mes) | 404 «Validate dates entered» | — (mismo error que `chat_1`: los chats piden otro formato o rango de fechas) |
| `chat_1` (mes) | 404 «Validate dates entered» | — |
| `diagram_1` (mes) | 200 · 72 filas | ani, cod_opc_menu, conn_id, customer_id, date, dn_transfer, result, rp_id, rp_name, time. Detalle del IVR (opción de menú), **no** las respuestas de la encuesta. |
| `ivr_1` | 400 «The api you want to consult does not exist» | — |
| `diagram_5` (mes) | 200 · 3 filas | agent_id, agent_name, average, q01…q10, surveys. **Promedios por agente** (no por encuesta); la hoja «HistIVR» del manual es por encuesta (numeral 4) → probar `diagram_4`. |
| `diagram_4` (mes, v1.221.1) | 200 · 43 filas | agent_dni, agent_id, agent_name, ani, conn_id, customer_id, date, feeling, q01…q10, result, skill_id, skill_name, time, type_interaction, voice_message, voice_message_duration (25 columnas). **Es la hoja «HistIVR» de la Encuesta** (mismas 25 columnas del export manual). `ani`, `agent_dni` y `customer_id` se descartan como en la carga manual. |
| `cdr_4` (04/11, v1.221.1) | 200 · 0 filas | Vacío el día que el manual tiene 8 de salida: **no es la salida**. |

**Conclusión (12/12 consultas usadas):** Encuesta → `diagram_4` (módulo `encuesta`, Fase A11, v1.222.0; encendido el 18/11, ver 10.11). Abandonadas →
`skill_9` solo da conteos por skill (sin detalle para únicas abandonadas). Salida → ninguno de
`cdr_1`, `cdr_4`, `cdr_5` cuadra con el manual; falta el reporte de salida/campaña. WhatsApp →
`chat_1`/`chat_13` rechazan las fechas (no aplica a la réplica: MOBILIZE no maneja WhatsApp, usuario 19/11).

### 10.11 Encuesta con la API: corrida y comparación (18/11/2026, Fase A11)

- **Encendido por el usuario:** `WOLKVOX_AUTO_MODULOS` = `flujo_hora,cdr,encuesta`.
- **Corrida «Ejecutar ahora»** (16:40): 1 consulta `diagram_4` del 1 al 17/11 → 43 encuestas, 1 aviso del
  lector, reemplazó 0, con respaldo, 2,4 s.
- **Comparación por día con MOBILIZE manual** (total de encuestas y respondieron Q01/Q02/Q03/Q04):

| Día | Réplica | Manual | |
|---|---|---|---|
| 03/11 | 1 (1/1/1/1) | 1 (1/1/1/1) | = |
| 04/11 | 7 (0/0/0/0) | 7 (0/0/0/0) | = |
| 05/11 | 4 (0/0/0/0) | 4 (0/0/0/0) | = |
| 06/11 | 4 (2/2/2/2) | 4 (2/2/2/2) | = |
| 09/11 | 5 (2/1/1/1) | 5 (2/1/1/1) | = |
| 10/11 | 4 (2/2/2/2) | 4 (2/2/2/2) | = |
| 11/11 | 8 (3/3/3/3) | 8 (3/3/3/3) | = |
| 12/11 | 2 (0/0/0/0) | 2 (0/0/0/0) | = |
| 13/11 | 5 (3/2/2/2) | — | solo réplica (el manual llega hasta el 12) |
| 17/11 | 3 (1/1/1/1) | — | solo réplica |

- **Resultado: 8/8 días iguales** en los días que están en los dos lados. Sin teléfono, documento, cliente,
  comentario ni CONN_ID guardados (el módulo los descarta; prueba `faseA11-wolkvox-encuesta`).

### 10.12 Salida completa con la API (19/11/2026, Fases A13–A15)

- **Conectadas (A13–A14):** `cdr_1` trae la salida (`outbound_ma`) **sin skill**; el lector la omitía. Desde v1.232.2 se completa con «-» y entra como «Llamadas de salida»: réplica = manual los 8 días comunes (03–12/11).
- **No conectadas (A15):** **`cdr_5` es el reporte «5»**: 04/11 = 2 y 10/11 = 7 filas, igual que el manual (la nota de §10.10 lo comparó contra otros números). Módulo `no_conectadas` (v1.233.0), apagado hasta el OK del usuario.

### 10.13 Comparación tarjeta por tarjeta (19/11/2026, Fase A16)

Réplica vs MOBILIZE real, 01–12/11: Flujo, Flujo por hora, Tipificación y Encuesta iguales; Eficacia y únicas difieren solo el 04/11 por una llamada que `cdr_1` trae sin tipificación (arreglo v1.233.1: entra como «Sin tipificación»). Faltan las no conectadas (`cdr_5`, módulo `no_conectadas`) y las abandonadas únicas (reporte «2», sin equivalente en la API). Detalle en `docs/historico/progress-fases.md` (Fase A16).

### 10.14 Salida completa en la réplica y abandonadas (19/11/2026, Fase A17)

- **Encendido por el usuario:** `no_conectadas` agregado a `WOLKVOX_AUTO_MODULOS`. «Ejecutar ahora» autorizado (19/11, solo la réplica): `no_conectadas` 14:34 (1 consulta `cdr_5`, 1–18/11: 43 no conectadas, reemplazó 0, con respaldo) y `cdr` 14:45 (1 consulta: 93 llamadas, 47 de salida, 37 únicas de ingreso, reemplazó 92, con respaldo; «sin tipificación 1» ya entra). Uso del día 68 de 2.800.
- **Comparación SOLO LECTURA, réplica vs MOBILIZE real, 01–12/11 — todo igual:** Llamadas de salida total 71 / conectadas 38 / no conectadas 33 / tasa 53,5 % en los dos; por día (total/conectadas/no conectadas) 03: 3/3/0 · 04: 10/8/2 · 05: 15/5/10 · 06: 17/7/10 · 07: 2/0/2 · 09: 3/3/0 · 10: 16/9/7 · 11: 2/2/0 · 12: 3/1/2. 04/11: Eficacia 1 de 7 y únicas 5 en los dos (la diferencia de A16 quedó resuelta); 01–12/11: Eficacia 10 de 29 (34,5 %) y únicas 25 en los dos. La réplica sigue hasta el 18/11 (90 / 47 / 43).
- **WhatsApp:** no aplica a la réplica (MOBILIZE no maneja WhatsApp).
- **Abandonadas únicas:** en el Manager son «Skills & Servicios › 2. Detalle de llamadas abandonadas». La única prueba de `skill_2` (B0, 17/11, desde el PC) no dejó anotado el día ni el mensaje. Un reporte inexistente responde **400** «The api you want to consult does not exist» (`ivr_1`), y Wolkvox también responde **404** cuando no hay registros. En noviembre la réplica tiene **una sola abandonada: 14/11, 14 h** (Flujo por hora). Hipótesis: el 404 de `skill_2` era un día sin abandonadas. Propuesta (máximo 3 consultas, espera OK; antes hay que agregar `skill_2` a la lista cerrada `REPORTES`): (1) `skill_2` el 14/11; (2) si responde 404, `skill_2` con el mes 1–18/11; (3) solo si el mensaje pide otro dato, `skill_2` el 14/11 con el parámetro que indique. Si ninguna sirve: preguntar al soporte de Wolkvox.

### 10.15 Abandonadas con la API: `skill_2` (19/11/2026, Fases A18–A19)

- **A18 (v1.233.2, #878):** `skill_2` entra a la lista cerrada de «Probar», que ahora dice cuántas filas trae cada día (`porDia`, solo la fecha).
- **Consultas autorizadas (usuario, 19/11, solo la réplica):** (1) `skill_2` del 14/11: **HTTP 200**, «1 records were found», 1 fila. (2) `skill_2` del 1 al 18/11 en UNA consulta: **HTTP 200**, 1 fila, del 14/11. Columnas: abandon_time, ani, conn_id, customer_id, date, result, skill_id, skill_name, type_interaction (las del Excel manual). La (3) no hizo falta. **El 404 de la prueba B0 era un día sin abandonadas, no un reporte inexistente.** Uso del día 70 de 2.800.
- **Comparación:** 14/11 → `skill_2` 1 = Flujo por hora de la réplica 1 (14 h). 01–12/11 → `skill_2` 0 = manual MOBILIZE 0 (Flujo y llamadas únicas). No hace falta escribirle al soporte de Wolkvox.
- **A19 (v1.234.0):** módulo `abandonadas` (`server/wolkvox-modulos.js`): una consulta `skill_2` por mes → hoja DATE, ANI, SKILL_NAME, RESULT, TYPE_INTERACTION → `llamadasAbandonadasParseFilas` (el lector manual: solo RESULT = ABANDON de ingreso, única por día+teléfono) → `cargarLlamadasAbandonadas` (ahora acepta desde/hasta: reemplaza el mes completo de la réplica, con respaldo). El teléfono solo vive en memoria para la clave; CONN_ID, cliente, skill_id y tiempo de abandono ni entran a la hoja. Sin filas o sin abandonadas válidas: el mes no cambia. Apagado: se enciende con `WOLKVOX_AUTO_MODULOS` = `flujo_hora,cdr,encuesta,no_conectadas,abandonadas`.

### 10.16 Meses anteriores en la réplica (19/11/2026, Fase A20)

- **Pedido (usuario, 19/11):** julio, agosto, septiembre y octubre de 2026 en la réplica, mes por mes, con respaldo; comparar cada mes con el MOBILIZE real (solo totales por pestaña, solo lectura).
- **Cambio (v1.235.0):** «Ejecutar ahora» acepta `mes` (AAAA-MM, un mes ya cerrado, hasta 12 atrás → el mes completo) y `modulo: 'todos'` (exige `mes`): el Flujo (`skill_1`, un día por consulta) y después cada módulo encendido en el orden de `MODULOS` (flujo_hora completa el AHT del Flujo, por eso va después); lo apagado se salta; la primera falla detiene el resto. Misma espera de 10 minutos entre corridas, mismo candado, tope, respaldo y validación de mes. Historial con la etiqueta «Ejecutar ahora (mes AAAA-MM)».
- **Costo por mes:** Flujo = días del mes (jul 31, ago 31, sep 30, oct 31) + 1 por módulo (flujo_hora, cdr, encuesta, no_conectadas, abandonadas = 5). Total 4 meses: **123 + 20 = 143 consultas** (tope 2.800/día). Con «todos»: 4 corridas × 10 min ≈ 35–40 minutos.

### 10.17 Julio–octubre en la réplica: corridas y comparación (19/11/2026, Fase A21)

- **Autorizado por el usuario (19/11):** «Ejecutar ahora» `modulo: 'todos'` para 2026-07, 08, 09 y 10, mes por mes, solo la réplica, con respaldo (Brave con la sesión de administrador del usuario). Consultas: julio 36, agosto 36, septiembre 35, octubre 36 = **143**; uso del día 213 de 2.800. Julio, agosto y octubre: ok. Septiembre: parcial (todo bien salvo `abandonadas`, ver abajo).
- **Comparación SOLO LECTURA con el MOBILIZE real (totales por pestaña y mes; «=» = igual):**

| Pestaña (réplica / real) | Julio | Agosto | Septiembre | Octubre |
|---|---|---|---|---|
| Flujo ingresadas/contestadas/abandonadas | 26/18/8 / sin datos | 67/64/3 = | 104/104/0 = | 131/129/2 = |
| Flujo por hora | 26/18/8 / sin datos | 67/64/3 = | 104/104/0 = | 131/129/2 = |
| Tipificación (llamadas, total) | — / sin datos | 81 = 81 | 170 = 170 | **205 / 204** |
| Eficacia (positivas de contestadas) | 0 de 5 / sin datos | 24 de 53 = | 55 de 103 = | 51 de 114 = |
| Llamadas únicas (contestadas + abandonadas) | 2+4 / sin datos | 48+2 = | 87+0 = | 83+2 = |
| Salida total/conectadas/no conectadas | 5/2/3 / sin datos | 81/28/53 = | 157/67/90 = | **167/91/76 / 166/90/76** |
| Encuesta (total) | 2 / sin datos | 21 = | 45 = | 113 = |

- **Julio:** el MOBILIZE real no tiene julio (nada que comparar).
- **Tipificación por tipo** (los totales cuadran): lo que la API trae sin tipificación (`-`, «Sin tipificación», Fase A16) y `TIMEOUTACW` en el real aparecen como **Otros_motivos**: ago 34+2 = 36; sep 22+5+1 = 28; oct 37+4 (+1) ≈ 42. Las demás diferencias son solo del agrupado «Otras (N tipificaciones)» del top 10. Propuesta (espera OK): en `hojaCdr`, tipificación vacía y `TIMEOUTACW` → «Otros_motivos» (cambia lo decidido en A16; Eficacia y únicas no cambian).
- **Octubre:** 1 llamada de salida de más en la réplica (91 vs 90 conectadas; total 205 vs 204). Por revisar por día.
- **Septiembre, abandonadas:** `skill_2` respondió **HTTP 404** (el mensaje no quedó en el detalle); septiembre tiene 0 abandonadas en el Flujo, así que es casi seguro el «sin registros» de `skill_2` con un texto que `SIN_REGISTROS` no reconoce. El mes no cambió (réplica 0 = real 0). Propuesta: guardar el `msg` del 404 en el detalle y reconocer ese texto.

### 10.18 Arreglos tras la comparación jul–oct (19/11/2026, Fase A22)

- **Arreglos (OK del usuario, v1.235.1):** (1) `hojaCdr`: tipificación vacía y `TIMEOUTACW` → «Otros_motivos» (antes «-», A16). (2) `_pedir`: todo 404 de `skill_2` = sin registros (mes sin abandonadas, sin error); en los demás reportes, solo si el mensaje dice «sin registros».
- **Octubre, 1 salida de más (91 vs 90):** solo lectura, día por día: **26/10**, réplica 5/3/2 contra real 4/2/2. Es una llamada de salida **sin tipificación** de un asesor que no aparece en la salida del real (en la réplica, 1 conectada; en el real, 0). El export manual de ese día no la trae; la API sí. Sin cambio de código: hay que preguntarle a Edwin si es una llamada de prueba. Aparte: un asesor sale con otro nombre en la réplica (35 conectadas en los dos lados, nombre distinto) porque los alias de MOBILIZE no se aplican a la réplica; no cambia ningún total.

### 10.19 Plan para pasar al MOBILIZE real (20/11/2026, Fase A23; solo plan, nada encendido)

**Estado al 20/11 (solo lectura):** las franjas automáticas de las 00:05 y 7:00 del 20/11 corrieron bien en la réplica: Flujo y los 5 módulos `ok`, 24 consultas cada una (noviembre: 19 días; `cdr` 103 llamadas; Encuesta 61; no conectadas 46; abandonadas 1). La réplica cuadra con el MOBILIZE real de agosto a noviembre, salvo la llamada del 26/10 (§10.18). Este plan **no** autoriza nada: el MOBILIZE real no se toca hasta que exista la autorización escrita de abajo en `CLAUDE.md`.

- **Módulos:** los mismos 6 de la réplica: Flujo (`skill_1`), Flujo por hora (`skill_7`), Tipificación + Eficacia + únicas contestadas + salida conectada (`cdr_1`), Encuesta (`diagram_4`), No conectadas (`cdr_5`) y Abandonadas (`skill_2`). Fuera: Calidad, WhatsApp (MOBILIZE no lo maneja) y puntualidad/`agent_7` (autorización aparte).
- **Paralelo y después reemplazo, en dos etapas:**
  1. **En paralelo (20/11 al 3/12):** la réplica sigue por la API y el MOBILIZE real por carga manual. Comparación de solo lectura por pestaña y por día. Incluye el cierre de noviembre: los días 1 a 3 la consulta vuelve a pedir el mes anterior.
  2. **Cambio desde diciembre (propuesta: 1/12/2026):** la API escribe en el MOBILIZE real **solo de diciembre en adelante**; noviembre y los meses anteriores quedan como los subió el supervisor (durante el primer mes, la consulta del real no pide el mes anterior). La API y la carga manual no conviven en el mismo mes: cada una reemplaza el mes completo y gana la última. El supervisor deja de subir esos archivos; la carga manual queda como plan de respaldo.
- **Alias de asesores:** el servidor aplica los alias de cada campaña al guardar (`alias_asesores`, por campaña). Con la campaña MOBILIZE se usan solos (la réplica no tiene alias, por eso un asesor sale con otro nombre, §10.18). Antes del cambio: una prueba automática que confirme que cada módulo aplica los alias de MOBILIZE, y un listado de solo lectura con **cuántos** nombres de la API no coinciden con el real (sin nombres en el repo); los alias que falten los crea el administrador en su pantalla.
- **Llamada del 26/10:** la decide Edwin. Si es de prueba, se excluye con la regla de llamadas de prueba (configurable, sin nombres en el código). Si es real, el MOBILIZE real no la tiene, pero octubre no se toca. No bloquea el cambio porque empieza en diciembre.
- **Interruptor propio, apagado:** `/inconexion/prod/WOLKVOX_REAL_ACTIVO` (`1` = encendido) y `/inconexion/prod/WOLKVOX_REAL_MODULOS` (lista separada por comas), aparte de los de la réplica y leídos frescos de SSM antes de cada franja. El código llega apagado; los parámetros los crea el usuario después de su OK. Borrarlos o ponerlos en `0` lo apaga sin redesplegar.
- **Respaldo y forma de deshacer:** cada corrida ya guarda un respaldo del mes («Deshacer» en el Centro de cargas). Antes del primer día: confirmar en `salud-servidor.yml` un respaldo diario en S3 de menos de 24 h. Para deshacer: (1) poner el interruptor en `0`; (2) usar «Deshacer» del mes en cada pestaña de MOBILIZE; (3) si hace falta, volver a subir los archivos manuales del mes.
- **Periodo de comparación:** antes del cambio, del 20/11 al 3/12, deben cuadrar los totales y los días de Flujo, Flujo por hora, Encuesta, salida (total, conectadas y no conectadas), abandonadas, Eficacia y únicas; en Tipificación, el total y cada tipo. Cualquier diferencia queda explicada y anotada. Después del cambio, en las dos primeras semanas de diciembre, Edwin sigue exportando los archivos manuales sin subirlos para comparar día por día.
- **Uso de la API:** mismo token, así que se duplica a unas 48 consultas por franja y unas 150 al día, lejos del tope de 2.800.
- **Cambios de código (PR futuro, versión menor, todo apagado):** campaña destino de una lista cerrada de dos (réplica y MOBILIZE); mapeo de skills del real; corte «desde 2026-12»; pruebas de que, con el interruptor apagado o sin la autorización, no se escribe en el MOBILIZE real.

**Texto propuesto para la autorización escrita en `CLAUDE.md` (se agrega solo con el OK del usuario):**

> **Excepción escrita (usuario, __/11/2026, Wolkvox al MOBILIZE real):** la consulta automática puede pedir y REEMPLAZAR en el **MOBILIZE real**, **desde diciembre de 2026**, los reportes de la réplica: Flujo (`skill_1`), Flujo por hora (`skill_7`), Tipificación/Eficacia/únicas/salida (`cdr_1`), Encuesta (`diagram_4`), No conectadas (`cdr_5`) y Abandonadas (`skill_2`). Mismos límites que la réplica: respaldo antes de reemplazar, todo o nada por mes, sin reintentos, tope de 2.800 consultas al día y los datos sensibles de `cdr_1` descartados en memoria. No toca meses anteriores a diciembre, ni Calidad, ni otro cliente. Arranca APAGADA: solo corre con `WOLKVOX_REAL_ACTIVO=1` y los módulos en `WOLKVOX_REAL_MODULOS` (SSM). Crear esos parámetros necesita OK explícito del usuario. Ampliar a otro reporte o cliente = autorización nueva por escrito.

**Pendiente del 20/11 (SURA, solo lectura):** todavía no hay malla de noviembre (0 grupos en todas las semanas), así que no hay días calificados; los Horarios de noviembre llegan hasta el 17/11 (10 días, 25 agentes).

### 10.20 Código para el MOBILIZE real, apagado (20/11/2026, Fase A24, v1.236.0)

**Autorización escrita del usuario (20/11/2026), anotada en `CLAUDE.md`:** el texto propuesto en §10.19, con fecha. Los parámetros de SSM **no** se crearon.

- **Lista cerrada de destinos** (`server/wolkvox-destinos.js`): `replica` («MOBILIZE PRUEBAS API», `WOLKVOX_AUTO_ACTIVO` / `WOLKVOX_AUTO_MODULOS`, sin corte) y `real` (MOBILIZE, `WOLKVOX_REAL_ACTIVO` / `WOLKVOX_REAL_MODULOS`, corte `2026-12`). Otro destino lanza un error; los escritores del Flujo y del Flujo por hora rechazan cualquier campaña fuera de esas dos. La réplica tiene que ser interna; el real tiene que existir y NO ser interno.
- **Corte:** el plan del real descarta los meses anteriores a 2026-12 (el 1/12 no pide noviembre; desde el 2/12 pide diciembre; en enero, los días 1 a 3, sí vuelve a pedir diciembre).
- **Solo el programador:** en cada franja (00:05, 7:00 y 13:00), después de la réplica: si el plan del real está vacío no hace nada (ni lee SSM); si no, lee `WOLKVOX_REAL_ACTIVO` fresco y solo con «1» corre el Flujo y después los módulos de `WOLKVOX_REAL_MODULOS` en el orden fijo (flujo_hora, cdr, encuesta, no_conectadas, abandonadas). Sin el parámetro, con otro valor o con SSM caído: nada, sin rastro. **«Ejecutar ahora» sigue siendo solo de la réplica.**
- **Skills del real:** el Flujo del real solo guarda las skills que el mapeo de tráfico ya tiene a nombre de MOBILIZE (sin sede); el mapeo no se toca y lo que quede fuera se cuenta en el Historial («N filas de skills sin mapear fuera»).
- **Alias:** los escritores de Tipificación y no conectadas ya aplican los alias de la campaña que reciben; con MOBILIZE se usan los suyos.
- **Registro:** franjas `AAAA-MM-DD HH real` (y `… real <módulo>`) en `wolkvox_auto_corridas`; Historial `WOLKVOX_AUTO` / `WOLKVOX_MODULO` con el prefijo «MOBILIZE ·», solo conteos. `/wolkvox/estado` suma `auto.real` (campaña, corte, nombre del interruptor y si estaba en 1 al arrancar).
- **Pruebas** (`faseA24-wolkvox-mobilize-real`, 6): lista cerrada; corte; sin parámetro, con «0», «true», «si», vacío, «11», «on», con SSM caído o con solo el interruptor de la réplica encendido → cero consultas y cero cambios en el MOBILIZE real (Flujo, Flujo por hora, Tipificación, Encuesta, salida, abandonadas, corridas, respaldos e Historial); con «1» antes de diciembre → nada; «Ejecutar ahora» con `destino: 'real'` escribe en la réplica; con «1» en diciembre → solo skills mapeadas, módulos en orden, respaldo al reemplazar y noviembre intacto.
- **Para encender (cada paso con OK del usuario):** (1) terminar la comparación del 20/11 al 3/12 (§10.19); (2) revisar el mapeo de skills y los alias de MOBILIZE; (3) crear `/inconexion/prod/WOLKVOX_REAL_MODULOS` y después `/inconexion/prod/WOLKVOX_REAL_ACTIVO` = `1`; (4) revisar el Historial de la primera franja y comparar con los archivos que Edwin siga exportando.

### 10.21 Comparación réplica / MOBILIZE real del 20/11/2026 (Fase A25, solo lectura)

**Corridas:** las franjas de las 00:05 y 7:00 del 20/11 de la réplica terminaron bien (Flujo y los 5 módulos `ok`). Del MOBILIZE real no hay corridas: el código (v1.236.0) está apagado y `WOLKVOX_REAL_*` no existen en SSM.

**Réplica contra MOBILIZE real, 01–12/11 (mes completo y día por día, solo lectura con la sesión de administrador del usuario):**

| Pestaña | Resultado |
|---|---|
| Flujo (ingresadas/contestadas/abandonadas) | Igual: 29/29/0, también por día |
| Flujo: nivel de servicio, ASA, ATA | Iguales en los días y skills comunes |
| Flujo: AHT y espera | 5 días con AHT ±1 s y espera 1 contra 0 s (redondeo del promedio ponderado por hora de `skill_7` contra el archivo manual) |
| Flujo por hora | Igual (25 filas día-hora) |
| Tipificación (totales y por tipo) | Igual, también por día |
| Salida (tarjetas y no conectadas) | Igual, también por día |
| Llamadas únicas y Eficacia | Igual, también por día |
| Encuesta | Igual, también por día |

- **Cobertura:** el MOBILIZE real tiene noviembre solo hasta el **12/11** en todas las pestañas (en Encuesta, del 13 al 19/11 el total es 0). La réplica sigue hasta el 19/11: 54/53/1 en el mes (25 llamadas de ingreso más). Esos días se comparan cuando el supervisor los suba.
- **Preparación del encendido:**
  - **Skills:** 1 skill con llamadas en noviembre (réplica) y está mapeada a MOBILIZE; 0 sin mapear. MOBILIZE tiene 2 skills mapeadas, ninguna con sede. El filtro de §10.20 no dejaría nada fuera.
  - **Alias:** MOBILIZE tiene 0 alias. Nombres de asesor (todos los meses cargados) que la API trae y el real no: Tipificación 2, Salida 2, Encuesta 1; ninguno tiene alias. Antes de encender, el usuario decide y crea los alias en la pantalla de alias de MOBILIZE (los nombres no se anotan en el repo).

### 10.22 Cuenta de pruebas de Wolkvox fuera; dos nombres para las mismas llamadas (20/11/2026, Fase A26, v1.236.1)

**Pedido de Edwin (20/11):** la cuenta de pruebas de Wolkvox sale de todas las pestañas de la réplica y del MOBILIZE real por API, sin nombres en el repo.

- **Código** (`server/wolkvox-modulos.js`): `quitarCuentasPrueba` antes de leer `cdr_1` (Tipificación, Eficacia, únicas contestadas y salida conectada), `cdr_5` (no conectadas) y `diagram_4` (Encuesta). La cuenta se reconoce por `agent_id` (`PRUEBA_IDS`, vacío por ahora) o por la **huella sha256 de su nombre normalizado** (`PRUEBA_HUELLAS`, mismo criterio de los alias); el nombre no está en el repo. La plataforma no tiene el `agent_id` (no hay datos de `agent_7`), así que cada corrida anota en el Historial los `agent_id` que ve en esas filas (solo el id) para poder pasar a `PRUEBA_IDS`. Si un mes solo trae filas de la cuenta de pruebas, se vacía con respaldo (los escritores de la carga no aceptan una lista vacía). Flujo, Flujo por hora y Abandonadas vienen por skill, sin asesor: no se pueden separar (y ya cuadran con el real). Pruebas: `faseA26-wolkvox-cuenta-prueba` (5).
- **Dónde estaba (solo lectura, 20/11):** réplica — julio: Tipificación 5 (23/07: 4, 28/07: 1), no conectadas 3 (23/07), Encuesta 2 (28/07); 26/10: 1 llamada de salida conectada, 1 tipificación y 1 encuesta. MOBILIZE real: solo **1 encuesta el 26/10** (el real no tiene julio).
- **Cómo queda cuando se vuelvan a pedir esos meses** (el código solo actúa en las corridas siguientes; noviembre se aplica solo en la próxima franja, julio y octubre necesitan «Ejecutar ahora» con `mes`): octubre, Tipificación 205 → **204 = real**; salida conectadas 91 → **90 = real**; 26/10 5/3/2 → **4/2/2 = real**. Encuesta de octubre 113 → **112 contra 113 del real**, porque el archivo manual del real sí trae esa encuesta: la diferencia se cierra si el supervisor la quita del archivo o con el encendido del real (desde diciembre la API ya la excluye).
- **«Sin asesor» del MOBILIZE real:** sale de filas antiguas de la carga clásica de salida (`AGENT_NAME` vacío se guarda así) en meses que ya tienen CDR, que **no cuentan en ningún total** (el filtro por ese asesor no devuelve nada en ningún mes); solo aparece en la lista de asesores. No tiene que ver con la cuenta de pruebas y no hay nada que cuadrar.
- **Dos nombres para las mismas llamadas (solo lectura, 20/11):** una asesora sale en la réplica (API) y otra en el real (archivo manual) con **exactamente las mismas llamadas día por día** en Tipificación (ago 34, sep 72, oct 65, nov 17 hasta el 12/11), salida (cada día igual en total, conectadas y no conectadas) y Encuesta (ago 6, sep 17, oct 29, nov 12). No es otro periodo ni otra cuenta en los archivos: son las mismas llamadas con otro nombre. Edwin dice que son personas y cuentas diferentes, así que **no se crea alias**. Explicación más probable: la API devuelve el nombre ACTUAL del agente de Wolkvox que atendió (la cuenta se renombró o se reasignó), y el export manual guardó el nombre que tenía la cuenta ese día. Hay que confirmarlo en el Manager de Wolkvox (agent_id de cada una). Consecuencia para el encendido del real: desde diciembre, esas llamadas saldrían con el nombre actual de la cuenta.
- **SURA (puntualidad solo en semanas con turnos):** solo la semana del 16/11 tiene turnos (2 grupos, 18 asesoras): Puntual 8, Llegaste tarde 7, Sin ingreso 3, pendientes 54 (sin Horarios después del 17/11); «Sin enlace» 0. Horarios de noviembre: 10 días, 25 agentes, hasta el 17/11.

### 10.23 Julio y octubre sin la cuenta de pruebas; su agent_id (20/11/2026, Fase A27, v1.236.2)

- **«Ejecutar ahora» autorizado (usuario, 20/11, solo la réplica, con respaldo):** 2026-10 y 2026-07, solo `cdr`, `no_conectadas` y `encuesta` (6 consultas; uso del día 54 de 2.800), todas `ok`:
  - octubre: `cdr` 204 llamadas (90 de salida, 83 únicas de ingreso), 1 de la cuenta de pruebas fuera; `no_conectadas` 76, sin cambios; `encuesta` 112, 1 fuera;
  - julio: `cdr` 2 llamadas (las 2 de salida), 16 filas de la cuenta de pruebas fuera (todas las de entrada de julio); `no_conectadas` y `encuesta` solo traían la cuenta de pruebas: mes vaciado con respaldo (3 y 2).
- **agent_id de la cuenta de pruebas: `12319`** (anotado en el Historial de esas corridas). Pasa a `PRUEBA_IDS`; la huella queda como respaldo.
- **Octubre, réplica contra MOBILIZE real (solo lectura) — igual:** Tipificación 204; salida 90 total / 55 conectadas por tipificación; salida conectadas 90 + no conectadas 76 = 166; llamadas únicas 83 + 2 = 85; Eficacia 51 de 114 (44,7 %); 26/10 igual. **Encuesta: 112 contra 113**, porque el archivo manual del real trae la encuesta de la cuenta de pruebas del 26/10 (7 contra 6 ese día). Se cierra si el supervisor la quita del archivo, o desde diciembre con el real encendido.
- **Julio en la réplica (el real no tiene julio):** Tipificación 2, salida 2 conectadas, Encuesta 0, llamadas únicas 0 contestadas + 4 abandonadas (las abandonadas vienen por skill, sin asesor). Las no conectadas de julio se ven como «pendientes» porque el mes quedó sin filas.
- **Corridas automáticas del 20/11:** 00:05 y 7:00, Flujo y 5 módulos `ok` (antes del cambio de la Fase A26, sin `agent_id` anotado).

### 10.24 MOBILIZE real encendido en SSM; primera corrida el 2/12 (20/11/2026, Fase A28, solo docs)

**Hecho por el usuario (20/11/2026), con la autorización de §10.19 / `CLAUDE.md`:** creó en SSM `WOLKVOX_REAL_ACTIVO=1` y `WOLKVOX_REAL_MODULOS=flujo_hora,cdr,encuesta,no_conectadas,abandonadas`. El agente no escribió nada en producción ni en SSM, ni abrió Brave.

- **Cómo los lee el servidor (revisión del código de v1.237.0, la versión en producción según `/api/health`):** `leerValor` (`server/wolkvox-auto.js`) pide por `GetParametersByPath` el prefijo `SSM_PARAM_PREFIX` (no recursivo, con descifrado) y busca el nombre exacto `<prefijo>WOLKVOX_REAL_ACTIVO`. Enciende solo si el valor, sin espacios, es exactamente `1`. Los módulos pasan por `modulosDe` (minúsculas, sin espacios, solo nombres de `MODULOS`): el valor creado da `["flujo_hora","cdr","encuesta","no_conectadas","abandonadas"]`, los 5 válidos; el Flujo (`skill_1`) no va en la lista porque lo enciende `WOLKVOX_REAL_ACTIVO`. Si el nombre o el prefijo no coinciden, o SSM falla, el real **no corre y no deja rastro** (no hay error visible): por eso la primera revisión mira que exista la franja `2026-12-02 00 real`.
- **No se pudo leer SSM desde el PC** (no hay AWS CLI y ningún workflow lee esos parámetros; crear uno requiere consulta previa). Confirmación indirecta disponible: tras el deploy de este PR (reinicio normal), `bootstrap.js` carga el prefijo al entorno y `/wolkvox/estado` muestra `auto.real.activoAlArrancar` (solo administrador).
- **Calendario simulado con el código real** (sin base de datos ni red; `planDe` y `correrReal` con un lector de SSM que registra cada lectura):
  - 36 franjas del 20/11 13:00 al **1/12 13:00**: plan del real vacío, **0 lecturas de SSM, 0 consultas, 0 escrituras** (el 1/12 el plan normal pide noviembre completo y el corte lo quita).
  - **Primera franja que actúa: 2/12 00:05** (`2026-12-02 00 real`), pide solo el **1/12**; 7:00 y 13:00 del 2/12 vuelven a pedir el 1/12; el 3/12, del 1 al 2/12.
  - **Noviembre no entra en ninguna franja** (Flujo y módulos usan el mismo `planDe` con el corte `2026-12`). `faseA24-wolkvox-mobilize-real`: 6/6 en local, incluida «no toca noviembre».
- **Lo que sigue abierto del plan (§10.19–10.21), no bloquea el 2/12 porque solo toca diciembre:** la comparación réplica / real sigue hasta el 3/12; los nombres de asesor sin alias en MOBILIZE (2/2/1, decisión del usuario) y las dos cuentas con las mismas llamadas (§10.22) saldrán en diciembre con el nombre que trae la API; el supervisor **no debe subir archivos manuales de diciembre** a MOBILIZE (cada lado reemplaza el mes completo y gana el último); antes del 2/12, confirmar en `salud-servidor.yml` un respaldo de menos de 24 h.
- **Para apagarlo:** `WOLKVOX_REAL_ACTIVO` en `0` (o borrarlo) en SSM; se lee fresco antes de cada franja, sin redesplegar.

### 10.25 Corte del MOBILIZE real adelantado a noviembre (20/11/2026, Fase A29, v1.237.1)

**Cambio escrito del usuario (20/11/2026), anotado en `CLAUDE.md`:** el MOBILIZE real se llena con la API **desde noviembre de 2026** (antes, desde diciembre), para que la API llene noviembre completo. Octubre y los meses anteriores nunca se tocan.

- **Código:** `DESDE_MES_REAL = '2026-11'` (`server/wolkvox-destinos.js`); nada más cambia (lista cerrada, interruptor, solo el programador, skills mapeadas, respaldo).
- **Calendario:** la primera franja tras el deploy es la del **21/11 00:05** (`2026-11-21 00 real`), que pide del 1 al 20/11; desde ahí, 00:05, 7:00 y 13:00. El 1/11 el plan normal solo pedía octubre (queda fuera). Del 1 al 3/12 vuelve a pedir noviembre completo para cerrarlo.
- **«Ejecutar ahora» sigue siendo solo de la réplica** (no se cambió): la primera corrida real es la franja programada.
- **Efectos a revisar en noviembre del real:** se reemplaza la carga manual (hasta el 12/11) con respaldo; el AHT y la espera salen de `skill_7` (en A25, ±1 s y 1 contra 0 s en 5 días por redondeo); los nombres de asesor son los que trae la API (2/2/1 sin alias y las dos cuentas con las mismas llamadas, §10.21–10.22); la cuenta de pruebas queda fuera (§10.22–10.23). Si el supervisor sube un archivo de noviembre después, lo reemplaza hasta la siguiente franja (gana el último): ya no debe subirlos.
- **Pruebas** (`faseA24-wolkvox-mobilize-real`, ajustadas, 6): corte en 2026-11 y barrido hora por hora de oct/2026 a feb/2027 sin ningún mes anterior a noviembre; con «1» el 1/11 no lee SSM ni consulta; desde noviembre: solo skills mapeadas, respaldo del noviembre manual antes de reemplazar y octubre intacto. `faseA1-wolkvox-auto` (programador): su interruptor falso encendía cualquier nombre y, con el corte nuevo, también el real (36 consultas en vez de 18); ahora enciende solo el de la réplica. Suite local 3380 de 3381 (1 saltada a propósito), 0 fallas; `npm audit` limpio.
- **Respaldo diario:** `salud-servidor.yml` del 20/11 (18:56 UTC): último respaldo de 15 h, timer activo.

### 10.26 Hueco de julio de 2026 del MOBILIZE real (20/11/2026, Fase A30, v1.238.0)

**Sondeo (20/11/2026, autorizado, solo lectura):** 16 consultas por «Probar» (`skill_7` y `cdr_1`, mes completo, nov/2025 a jun/2026). Las 16 respondieron **404 «Validate dates entered»**: Wolkvox **rechaza las fechas** (no es «sin registros»); con el mismo formato sí respondió jul–oct/2026. Esos 8 meses no se pueden llenar por la API. Uso del día: 94 de 2.800. Ningún dato escrito (solo la línea de auditoría `WOLKVOX_PRUEBA` de cada consulta).

**Autorización escrita del usuario (20/11/2026), anotada en `CLAUDE.md`:** llenar a mano, una sola vez por pestaña, SOLO julio de 2026 del MOBILIZE real en Flujo, Flujo por hora, Tipificación y Abandonadas, y solo si la pestaña está vacía.

- **Código:** lista cerrada `HUECOS_REAL = { '2026-07': ['flujo','flujo_hora','cdr','abandonadas'] }` (`server/wolkvox-destinos.js`, congelada); `rellenarHuecoReal` (`server/wolkvox-auto.js`) y la ruta `POST /api/wolkvox/real/hueco` (solo administrador, `{ mes }`, una vez cada 10 min). Orden: Flujo (`skill_1`, 31 consultas) → Flujo por hora (`skill_7`) → Tipificación (`cdr_1`) → Abandonadas (`skill_2`): 34 consultas. La primera falla detiene el resto.
- **Protecciones:** exige `WOLKVOX_REAL_ACTIVO=1` (leído fresco); cada pestaña se revisa vacía antes de consultar y otra vez justo antes de escribir (si alguien cargó algo mientras tanto, no se toca); el AHT/espera del Flujo solo se completa con `skill_7` si todo el Flujo del mes vino de la API; una marca por pestaña (`hueco real 2026-07 <pestaña>`) hace que no vuelva a correr aunque se vacíe; si `cdr_1` trae solo la cuenta de pruebas, no se escribe ni se vacía nada; mismo candado que el programador; respaldo, cuenta de pruebas fuera, datos sensibles de `cdr_1` descartados en memoria y skills mapeadas en el Flujo, como en la franja del real. El plan normal y el corte de 2026-11 no cambian: el programador nunca pide julio.
- **Pruebas** (`faseA30-wolkvox-hueco-real`, 7): lista cerrada (otros meses, otras pestañas y la réplica dan plan vacío); apagado/sin interruptor/mes fuera = 0 consultas; julio vacío = 34 consultas, cuenta de pruebas fuera, agosto/octubre/noviembre y la réplica idénticos; Flujo y Tipificación manuales en julio no se consultan ni cambian (tampoco el AHT); carga simultánea = no escribe; una sola vez aunque se vacíe; ruta solo admin (401/403/400/409/429). `fase118-matriz-acceso`: la ruta nueva declarada `admin`.
- **Corrida en producción (20/11/2026, 15:30 Colombia):** `ok`, 34 consultas. Julio del real: Flujo 7 filas/4 días, Flujo por hora 11/4, Tipificación 2/1 (16 de la cuenta de pruebas fuera), Abandonadas 4/4; igual a la réplica pestaña por pestaña (filas por día y contenido). Agosto–noviembre del real idénticos antes y después. Detalle en `docs/historico/progress-fases.md` (Fase A30).

### 10.27 WhatsApp por API: el sondeo de ORLANT funcionó; la réplica de ORLANT lo guarda, apagado (24/11/2026, Fase N3, v1.265.0)

- **Por qué fallaba antes:** `chat_1` y `chat_13` respondían «Validate dates entered» (10.10). Esas pruebas usaban el **token de MOBILIZE**, que no maneja WhatsApp. El formato de las fechas siempre estuvo bien (`AAAAMMDDHHMMSS`).
- **Sondeo** desde la réplica «ORLANT PRUEBAS API», autorizado por escrito por el usuario el 24/11: 3 consultas, solo estado, filas y nombres de columnas.

| Consulta | Resultado |
|---|---|
| `chat_1`, 23/11 | 200 · 624 chats · 32 columnas |
| `chat_13`, 23/11 | 200 · 1 fila · `chanel`, `interaction` |
| `chat_1`, 1–23/11 (mes en una consulta) | 200 · 8.180 chats |

- **Columnas de `chat_1`:** agent_answers, agent_average_response_time, agent_chars, agent_dni, agent_id, agent_name, assignment_time, bsuid, channel, chat_duration, cod_act, comment, comments, conn_id, customer_chars, customer_email, customer_id, customer_name, customer_phone, date, date_close, description_cod_act, extra_field, feeling, first_response_time, last_participant_who_spoke, routing, skill_id, time_on_agent, transfer, transfer_type, user_id.
- **Módulo `whatsapp`** (`server/wolkvox-modulos.js`, solo para `orlant_replica`):
  - una consulta por mes;
  - descarta en memoria `customer_name`, `customer_email`, `customer_phone`, `comment`, `comments` y `extra_field`;
  - deja fuera `skill_id` 0, que es la salida;
  - el nombre de la cola sale del mapa «Skills de WhatsApp» del cliente original.
- **Qué guarda:**
  - `trafico_whatsapp`, por día y cola: recibidos, contestados (con asesor) y ASA (promedio de `first_response_time`);
  - `whatsapp_tiempos`: una fila por chat contestado, con su tiempo.
  - Reemplaza el mes con respaldo, y las dos tablas en una sola transacción.
- **Por confirmar con Edwin:**
  - el **abandono**: queda vacío;
  - si «contestado = con asesor» es la regla correcta;
  - la unidad de `first_response_time`: se aceptan segundos y `HH:MM:SS`, y se confirma con la primera corrida.
- **MOBILIZE** (réplica y real) pasa de «todos los módulos» a su lista cerrada de siempre, sin WhatsApp.
- **Apagado:** solo corre con `WOLKVOX_ORLANT_AUTO_ACTIVO=1` y `whatsapp` en `WOLKVOX_ORLANT_AUTO_MODULOS` (no creados; OK del usuario).
