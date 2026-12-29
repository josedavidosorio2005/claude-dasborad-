# Plan: las campañas que faltan, con la API y el diseño del ORLANT nuevo (21/12/2026)

**Estado: SOLO PLAN.** No se escribió código, no se tocó SSM ni producción y no se consultó Wolkvox ni Reamaze. Lo que no se sabe va como
**pregunta** (§8), nunca supuesto.

**Pedido (usuario, 21/12/2026, por escrito):** Gerencia decidió montar en SinCo las campañas que faltan: **Infondo, Clínica Bivett, Sascha
Fitness** (correo por Reamaze), **Consultorio Dr. Andrés Yepes** y **Consultorio Dr. Julián Molano**. El modelo es Hospital La María (HLM), que ya
corre por API (`docs/plan-hlm-real-api.md`), igual que la Aurora real (`docs/plan-aurora-real-api.md`). Todos los tableros nuevos llevan el
estilo del **ORLANT nuevo** (§6).

⛔ Conectar cada campaña necesita su propia autorización escrita en `CLAUDE.md` (§9), y cada consulta real, un OK del usuario.

## 1. Resumen

| Campaña (nombre en la plataforma) | Fuente | Operación propuesta | Consultas al día | Qué la frena hoy |
|---|---|---|---|---|
| Infondo (`INFONDO`) | Wolkvox | `INFONDO` | 2 a 4 | Servidor, token, firewall y skills |
| Clínica Bivett (`CLINICA BIVETT`) | Wolkvox | `BIVETT` | 2 a 4 | Lo mismo |
| Consultorio Dr. Andrés Yepes (`CONSULTORIO DR. ANDRES YEPES`) | Wolkvox | `YEPES` | 2 a 4 | Lo mismo |
| Consultorio Dr. Julián Molano (`CONSULTORIO DR. JULIAN MOLANO`) | Wolkvox | `MOLANO` | 2 a 4 | Lo mismo |
| Sascha Fitness (`SASCHA FITNESS`) | Reamaze (correo); Wolkvox, por confirmar | `SASCHA` | 0 de Wolkvox; 4 de Reamaze | Cuenta, marca, token y plan de Reamaze |

- **Las cinco ya existen en la plataforma** desde la Fase CM2 (27/11/2026), solo con el módulo **Calidad**. No se crean de nuevo: se les
  agregan módulos y su tablero.
- **La carga de consultas no es problema:** 4 al día de un tope propio de 2.800 (Wolkvox corta en 3.000). El tope es **por token**, o sea por
  operación: lo que gaste una no le quita a otra.
- **`CARTERA`** se creó junto con estas cinco y **no está en la lista de Gerencia**. No se incluye; se pregunta (§8).

## 2. Lo que hay que tener para conectar una campaña de Wolkvox

| # | Qué | Quién | Cómo se comprueba |
|---|---|---|---|
| 1 | Nombre de la operación y su **servidor** (`wvXXXX`) | Jhojan | — |
| 2 | **Token** creado en Wolkvox Manager › Integraciones | Jhojan se lo entrega al usuario por un canal seguro, **nunca por el chat ni por correo** | El panel dice «token encontrado: sí», sin mostrarlo |
| 3 | **IP del servidor de SinCo en el firewall, de forma permanente** | Jhojan | «Diagnóstico de red»: 0 consultas, sin token |
| 4 | Los 4 parámetros de SSM, con el interruptor en `0` (§3) | Usuario | El estado del panel |
| 5 | **Skills de entrada** (número y nombre) y **colas de WhatsApp** | Edwin | 1 «Probar» de `skill_1`: muestra los nombres de los skills |
| 6 | Qué indicadores y qué metas | Edwin | — |

La IP no se escribe en este repo, que es público: está en la consola de Lightsail.

**Lección de HLM:** su IP quedó puesta de forma temporal. Aquí se pide **permanente desde el principio**; si no, un día la corrida de las 7:00
deja de entrar.

## 3. Parámetros de SSM (los crea el usuario; hoy ninguno)

Todos van con el prefijo `/inconexion/prod/`. `<OP>` es `INFONDO`, `BIVETT`, `YEPES` o `MOLANO`.

| Parámetro | Tipo | Valor |
|---|---|---|
| `WOLKVOX_<OP>_TOKEN` | SecureString | el token |
| `WOLKVOX_<OP>_SERVIDOR` | String | `wvXXXX` (lo da Jhojan) |
| `WOLKVOX_<OP>_REAL_ACTIVO` | String | **`0`**; `1` enciende |
| `WOLKVOX_<OP>_REAL_MODULOS` | String | `flujo,cdr`; con colas de WhatsApp, `flujo,cdr,whatsapp,whatsapp_nivel` |
| `WOLKVOX_<OP>_PRUEBA_DIA` | String | solo durante la prueba de un día; después se borra |

- **El nombre de la operación va sin números:** el lector del interruptor solo acepta letras y guion bajo (`leerValor`, `server/wolkvox-auto.js`).
- El servidor ya lee todo lo que empieza por `WOLKVOX_`, y el interruptor y la lista se leen antes de cada corrida: encender y apagar **no
  necesita deploy**. El token y el servidor se leen **al arrancar**: después de crearlos hace falta un reinicio, que trae el siguiente deploy.
- **Si dos campañas comparten operación** (posible en los dos consultorios y Bivett), comparten token, servidor, interruptor y tope, y se
  separan por `skill_id`, como las dos sedes de HLM. Por eso es la primera pregunta para Jhojan.

Comandos, cuando llegue el momento (AWS CloudShell; el token se escribe sin que se vea):

```
read -s TOKEN
aws ssm put-parameter --name /inconexion/prod/WOLKVOX_<OP>_TOKEN --type SecureString --value "$TOKEN"; unset TOKEN
aws ssm put-parameter --name /inconexion/prod/WOLKVOX_<OP>_SERVIDOR --type String --value wvXXXX
aws ssm put-parameter --name /inconexion/prod/WOLKVOX_<OP>_REAL_MODULOS --type String --value "flujo,cdr"
aws ssm put-parameter --name /inconexion/prod/WOLKVOX_<OP>_REAL_ACTIVO --type String --value 0
```

## 4. Campaña por campaña

### 4.1. Lo común a las cuatro de Wolkvox

| Pestaña | Reporte | Módulo |
|---|---|---|
| Tráfico de llamadas (con la espera) | `skill_1` | `flujo` |
| Tipificación de llamadas y AHT | `cdr_1` | `cdr` |
| Tráfico de WhatsApp | el mismo `skill_1` | `flujo` |
| Tipificación de WhatsApp | `chat_1` | `whatsapp` |
| Nivel de servicio de WhatsApp | `skill_10` | `whatsapp_nivel` |

- **Reutiliza de HLM:** el destino con sus skills por `skill_id`, el reloj de las 7:00, los respaldos, la parada al primer 403, la prueba de un
  día, «Ejecutar ahora», el panel de Wolkvox y el descarte en memoria de teléfonos, datos del cliente y comentarios. **Nunca `skill_7`.**
- **Nuevo en cada una:** su entrada en la lista de destinos, sus módulos por migración, la configuración de su tablero (§6) y sus pruebas.
- **Mientras no haya colas de WhatsApp definidas**, `whatsapp` y `whatsapp_nivel` no consultan nada, como en HLM.
- **Desde cuándo:** el mes en que se encienda. Meses anteriores, solo si Wolkvox los acepta (ya rechazó los más viejos en ORLANT y MOBILIZE) y con
  otro OK.

### 4.2. Infondo

- **Falta:** todo lo de §2. Parámetros `WOLKVOX_INFONDO_*`.
- **Consultas:** 2 al día (`skill_1` y `cdr_1`); 4 con WhatsApp. Si hace llamadas de salida, `cdr_5` (no conectadas) suma 1.
- **Reutiliza:** §4.1. Si es sobre todo de salida, también la sección «Tráfico Outbound» del ORLANT nuevo y el módulo `no_conectadas`.
- **Sería nuevo:** los indicadores propios que Edwin defina. Un documento viejo la trataba como cobranza (promesas de pago, recaudo), pero era un
  tablero de ejemplo que se borró en la Fase 134: **no se da por cierto**. Y si se quieren, no salen de estos reportes: harían falta la
  tipificación o una base cargada a mano.
- **La salida se puede asignar sin duda si la operación es solo de Infondo.** El problema de HLM (la salida llega sin skill y no se sabe de qué
  sede es) solo existe cuando varias campañas comparten operación.

### 4.3. Clínica Bivett

- **Falta:** todo lo de §2. Parámetros `WOLKVOX_BIVETT_*`.
- **Consultas:** 2 al día; 4 con WhatsApp.
- **Reutiliza:** §4.1. Es una clínica, así que se cuidan los datos como en Aurora y HLM: nada de pacientes se guarda.
- **Sería nuevo:** Agendas e Inasistencia, solo si Edwin las pide. **No salen de Wolkvox:** se cargan de la base de citas, y hay que ver qué
  formato tiene.

### 4.4. Consultorio Dr. Andrés Yepes

- **Falta:** todo lo de §2. Parámetros `WOLKVOX_YEPES_*`.
- **Consultas:** 2 al día; 4 con WhatsApp.
- **Reutiliza:** §4.1.
- **Sería nuevo:** lo mismo que Bivett (citas, si las piden). Si comparte operación con Molano o Bivett, un destino por campaña sobre el mismo
  token, como `hlm_castilla` y `hlm_sede33`.

### 4.5. Consultorio Dr. Julián Molano

- **Avance:** destino listo y apagado desde la v1.394.0 (ver §7).
- **Consultas:** 2 al día; 4 con WhatsApp.
- **Reutiliza y nuevo:** igual que Yepes. Conviene hacer los dos consultorios en el mismo PR, porque el tablero sería el mismo con otra
  configuración.

### 4.6. Sascha Fitness (correo por Reamaze)

Es la única que **no se parece a HLM**: Reamaze es otro proveedor, con otra API.

**Lo que dice su documentación oficial** (leída el 21/12/2026, sin cuenta ni token; enlaces al final). No se ha probado con la cuenta real:

| Reporte (`https://{marca}.reamaze.io/api/v1/…`) | Qué trae | ¿Datos del cliente? |
|---|---|---|
| `reports/volume` | Conversaciones por día | No |
| `reports/response_time` | Tiempo de respuesta por día, en segundos, y el % respondido en menos de 1 hora, 1 día y 1 semana | No |
| `reports/staff` | Por asesor: respuestas, tiempo de respuesta y respuestas por día | No (nombre del asesor) |
| `reports/tags` | Cuántas veces se usó cada etiqueta | No |
| `conversations` y `messages` | Asunto, texto, nombre y correo de cada persona | **Sí: no se usan** |

- **Con los 4 reportes alcanza** para volumen, tiempo de respuesta, asesores y motivos (si el equipo etiqueta), **sin tocar ningún correo de un
  cliente**.
- **Autenticación:** el correo de un usuario de Reamaze y su token (HTTP Basic). El token actúa **con los permisos de ese usuario** y también
  sirve para escribir. Por eso conviene un usuario propio para la integración, con los permisos mínimos, y nuestro código **solo haría `GET`**.
- **Límite:** por minuto y por token; la documentación no dice cuánto. Al pasarlo responde 429, y se pararía ese día, como con Wolkvox.
- **Qué falta:** cuenta, marca, usuario y token, y saber el plan contratado: según su centro de ayuda, los reportes por asesor y por etiqueta no
  vienen en el plan básico. La documentación no menciona una lista de IP permitidas, así que **en principio no necesita firewall**.
- **Parámetros de SSM:**

  | Parámetro | Tipo | Valor |
  |---|---|---|
  | `REAMAZE_SASCHA_TOKEN` | SecureString | el token |
  | `REAMAZE_SASCHA_USUARIO` | SecureString | el correo del usuario de la integración |
  | `REAMAZE_SASCHA_SERVIDOR` | String | la marca (lo que va antes de `.reamaze.io`) |
  | `REAMAZE_SASCHA_REAL_ACTIVO` | String | **`0`** |
  | `REAMAZE_SASCHA_REAL_MODULOS` | String | `volumen,respuesta,asesores,etiquetas` |

- **Consultas:** 4 al día (una por reporte, del día anterior), **0 de Wolkvox**. Hasta 8 si además se pide el mes acumulado: el promedio y los
  porcentajes de un mes no se pueden sacar bien promediando los de cada día.
- **Reutiliza:** el reloj de las 7:00, el patrón del interruptor y la lista, el respaldo y el Historial, el Centro de cargas y Calidad (que ya
  tiene el canal «Correo» para Sascha).
- **Nuevo:** el cliente de Reamaze (`server/reamaze.js`: solo `GET`, tiempo máximo, errores con textos fijos), que `secrets.js` y `leerValor`
  acepten `REAMAZE_` (hoy solo `WOLKVOX_`), sus tablas (correo por día, por asesor y por etiqueta), el canal «Correo» en el tablero y sus pruebas.
- **Si también atiende llamadas o WhatsApp en Wolkvox**, esa parte va como §4.1, con `WOLKVOX_SASCHA_*`, 2 a 4 consultas más al día y el mismo
  tablero con más canales.

## 5. Consultas y horario

| Reporte | Diaria | Primera carga de un mes ya empezado |
|---|---|---|
| `skill_1` | 1 | 1 por día |
| `cdr_1` | 1 | 1 por cada 7 días |
| `chat_1` (con colas) | 1 | 1 |
| `skill_10` (con colas) | 1 | 1 |
| **Total por campaña** | **2, o 4 con WhatsApp** | **38 en un mes de 31 días** |

- **Las cuatro de Wolkvox juntas:** de 8 a 16 consultas al día, repartidas en sus operaciones. Cada una gasta como mucho el **0,2 %** de sus
  2.800. Aun con extras (`cdr_5`, `agent_1`, `diagram_1`), son 7 por campaña.
- **Hora: las 7:00, con el día anterior completo**, en fila después de ORLANT, Aurora y HLM: una consulta a la vez y 5 s entre una y otra.
- **Cuánto se alarga la corrida:** 16 consultas más, a 5 s de espera y 30 s de tiempo máximo cada una, son **9 min 20 s en el peor caso**. Lo
  normal es bastante menos.
- **Un 403 (o 401 o 429) para solo a las campañas de ese token** por ese día; las demás siguen.
- Lejos de las 7:00 y de 12:40–13:20: deploys, «Probar» y «Ejecutar ahora».

## 6. Diseño: el del ORLANT nuevo, sin copiarlo cinco veces

**Decisión del usuario (21/12):** misma estructura, menú lateral, colores, tarjetas que se tocan y gráficas.

**Cómo hacerlo:** hoy ese tablero solo sirve para ORLANT. En vez de copiar los archivos, se vuelve **un tablero con la configuración de cada
campaña** (nombre, logo, secciones, canales, líneas, metas y códigos de agenda). Una mejora o un arreglo les llega a todas a la vez.

### 6.1. Se usa tal cual

| Pieza | Dónde está | Qué da |
|---|---|---|
| **CSS completo** | `public/css/orlant-nuevo.css` (clases `on-*`) y `paleta.css` | Menú, tarjetas, filtros, ventanas, tema claro y oscuro, celular |
| **Gráficas SVG** | `public/js/orlant-nuevo-svg.js`: `svFlujo`, `svPanel`, `svLineaPeriodo`, `svApiladas`, `svPorAsesor`, `svBarrasAsesor`, `svTorta`, `svHbars`, `svSalida`, `svLeyenda`, `svCifras` | Funciones puras: reciben números y devuelven el dibujo. No saben de ORLANT |
| **Menú lateral** | `_onMenuItemHtml`, `onMenuTogHtml`, `onPintarMenu` | Secciones, plegar y recordar |
| **Filtros** | `onFiltrosHtml`: línea o cola, año, meses, día, desde y hasta, Limpiar | Los mismos en todas |
| **Por día / Por mes** | `onPerSeg`, `onSeg` | Los mismos botones |
| **Tarjetas que se tocan** | `onKpis`, `onGraficaHtml` y la ventana «Ver más» | Tocar un indicador cambia la gráfica |
| **Estados** | `onEsqueletoHtml`, `_onVacio`, el error con «Intentar de nuevo» y el globo al pasar el mouse | Cargando, sin datos, falla |
| **Formatos** | `onFmtN`, `onFmtP`, `onFmtM`, `onFmtS` | Miles, %, minutos y segundos iguales |
| **Sección Calidad** | `onCalidadHtml` y sus ventanas; en el servidor, `datosCalidad(db, actor, campana)` ya recibe la campaña | Estas campañas ya tienen monitoreos |

### 6.2. Hay que quitarle lo que hoy es fijo de ORLANT

| Qué está fijo | Dónde |
|---|---|
| El encabezado: estructura y botones sirven, pero el logo y el título son de ORLANT | `public/index.html` (`#on-overlay`) |
| Las 3 líneas y las colas: nombre, orden y color | `onLineaDeSkill`, `ON_LINEA_NOMBRE`, `ON_COLA_NOMBRE`, `ON_COLA_ORDEN` y los botones «Línea 3P / General» (`onRapidosHtml`) |
| Las metas (80 %, 5 %, 75–85 %): son de ORLANT, no se heredan | `ON_METAS` y los textos «Meta …» de las tarjetas |
| Los códigos que cuentan como agenda | `AGENDA_COD` (`server/orlant-nuevo.js`) |
| Qué skills son de entrada | `skillFlujoOrlant` y `colaWaEntrada` (`server/orlant-nuevo.js`). `datos()` ya recibe la campaña, pero filtra con los de ORLANT |
| La ruta y el permiso | `server/routes/orlant-nuevo.js`: la campaña es una constante. La nueva recibiría la campaña, con `campaignAccess` y la lista cerrada |
| La caché, la copia en disco y el precalentado | `opciones-precalentar.js`: todas las que tienen ficha (ORLANT primero). `orlant-nuevo-disco.js`: solo ORLANT |
| El botón que lo abre | `onPintarBotonNuevo`: solo en ORLANT. En las nuevas, la tarjeta de la campaña abriría directo este tablero |

### 6.3. Qué secciones ve cada campaña

| Sección | Infondo, Bivett, Yepes y Molano | Sascha |
|---|---|---|
| Tráfico Inbound (Llamadas / WhatsApp) | Sí; WhatsApp solo si hay colas | Canal **Correo** (nuevo) |
| Tráfico Outbound | Solo si Edwin confirma que hay salida | — |
| Agendas | Solo si hay base de citas | — |
| Calidad | Sí | Sí |
| Servicio Inbound (IVR) | Solo con el módulo `ivr`; necesita otro OK | — |
| STA y Equidad | No: son de ORLANT | No |

**Una sección o un indicador sin datos no se muestra, o sale «—» con el motivo.** Nunca un 0 inventado. En Sascha las tarjetas serían
conversaciones, tiempo de respuesta, % en menos de 1 hora, respuestas por asesor y etiquetas, con `svLineaPeriodo`, `svPorAsesor` y `svHbars`.

### 6.4. La CSP estricta (obligatoria desde la 1.387.0)

- Nada de `onclick="…"` ni `<script>` dentro de la página: `data-onclick`, atendido por `public/js/acciones.js`, o eventos delegados
  (`data-on-…`), como ya hace el ORLANT nuevo.
- Si alguna parte va en un Shadow DOM, llama a `Acciones.escuchar(raíz)`. Olvidarlo rompió los desplegables de STA el 21/12.
- Todo servido desde la plataforma: ni librerías ni letras ni imágenes de otros sitios. Los logos van en `public/img/clientes/`.
- Lo cuidan las pruebas que ya existen (`sgsi-s8-csp-obligatoria-21dic`, `sgsi-s8-acciones-21dic`), y cada tablero se recorre en un navegador
  real, cambiando desplegables y fechas, no solo abriéndolo.

### 6.5. Cómo no romper ORLANT

El primer PR **solo separa la configuración, sin cambiar nada a la vista**. Antes y después se comparan las cifras y el HTML de cada sección de
ORLANT con los mismos datos, y las capturas de 1920 a 320 px. Si algo cambia, no se mergea.

## 7. Orden de trabajo

**Avance (21/12/2026):** Infondo (`wv0016`) y Clínica Bivett (`wv0010`) ya tienen token y servidor en SSM. En las dos
salieron bien «Diagnóstico de red» y el único «Probar» de `skill_1` (18/12, sin guardar nada):

| Campaña | Skills vistas | Módulos propuestos |
|---|---|---|
| Infondo | 4157 · LINEA DE ENTRADA | `flujo,cdr` |
| Clínica Bivett | 4343 · LINEA DE ENTRADA y 4398 · PRUEBA (fuera) | `flujo,cdr` |

**Encendidas el 21/12/2026 (v1.391.0):** destinos `infondo_real` y `bivett_real`, sobre el camino de HLM; datos de julio al 20/12. La salida no se
guardaba: de julio al 20/12 hubo 1.244 llamadas en Infondo y 141 en Bivett. **Desde el 28/12/2026 (v1.433.0) sí,** separada de la entrada (pedido de
Edwin). Llega en la misma descarga de `cdr_1`, sin consultas nuevas; los meses anteriores se vuelven a pedir una sola vez (`RECARGA_SALIDA`,
`server/wolkvox-destinos.js`): 5 consultas por mes y campaña.

**Su tablero (v1.393.0, 21/12/2026, pedido escrito del usuario): el básico.** Una ficha con `basico: true` en `ON_CAMPANAS` y en
`server/tablero-campanas.js`:

- **Qué trae:** solo llamadas de entrada, con los indicadores de HLM (recibidas, contestadas, abandonadas, % de abandono, nivel de servicio en
  20 s, ASA y TMO), por día y por mes, más Calidad. Sin salida, WhatsApp ni «Ver más». El servidor manda solo el Flujo de `LINEA DE ENTRADA`.
- **Metas:** `null` = «Meta sin definir», sin semáforo. Cuando Edwin las dé, se escriben en la ficha.
- **Quién lo ve** (`puedeVer`, `server/routes/orlant-nuevo.js`): administrador completo, GERENCIA por su rol (sin marcarle la campaña) y quien
  supervisa la campaña. Los monitoreos de Calidad, solo con acceso a la campaña. Los demás roles siguen con el tablero de siempre.
- **Cómo se abre:** directo desde la tarjeta de la campaña (`TABLEROS_DIRECTOS`, que manda `GET /dashboard/clientes`). El administrador completo
  tiene ahí mismo «Probar conexión» (Wolkvox).
- **Molano** entra con otra ficha igual cuando se encienda.

Ninguna mostró colas de WhatsApp en `skill_1`. CARTERA no entra por ahora (el usuario le pregunta a Edwin).

**Molano (21/12/2026, `wv0012`):** token, servidor y `REAL_ACTIVO=0` ya en SSM, y la IP permanente en el firewall. «Diagnóstico de red» bien y el
único «Probar» de `skill_1` (18/12, sin guardar nada) hecho a las 17:09. Skills: **4054 «linea entrada»** (llamadas) y dos colas de WhatsApp, **4044** y
**4371** (no se nombran aquí porque su nombre trae el número de teléfono). Desde la v1.394.0 tiene su destino `molano_real`, **apagado**: solo la 4054,
`flujo,cdr`. Sigue:

1. Usuario, en SSM: `WOLKVOX_MOLANO_REAL_MODULOS` = `flujo,cdr` y `WOLKVOX_MOLANO_PRUEBA_DIA` = `2026-12-18`. `REAL_ACTIVO` sigue en `0`.
2. Con su OK, la prueba de ese día (2 consultas) y compararla con el reporte de Wolkvox. Después se borra `PRUEBA_DIA`.
3. Con su OK, `REAL_ACTIVO=1`, diciembre con «Ejecutar ahora» y su ficha del tablero básico. Ojo: `server/tablero-campanas.js` filtra por el nombre
   `LINEA DE ENTRADA`, y aquí la skill se llama «linea entrada».
4. Con Edwin: para qué es cada cola de WhatsApp (atención o confirmaciones) y si se guardan. Agregarlas necesita `whatsapp,whatsapp_nivel` en la
   lista, 2 consultas más al día y un OK nuevo.

| Paso | Qué | Necesita |
|---|---|---|
| 0 | Respuestas de Jhojan y de Edwin (§8) | — |
| 1 | ✅ PR: tablero por campaña (§6), ORLANT igual (21/12, v1.388.1: `ON_CAMPANAS` y `server/tablero-campanas.js`) | Hecho |
| 2 | PR: destinos de Wolkvox por tabla. Además de su destino, hoy cada campaña se escribe a mano en 6 sitios (`destinoAuto`, `CAMPANAS_PERMITIDAS`, `OPERACION_DE_CAMPANA`, `operacionPermitida`, `SIN_SKILL7` y el programador), y olvidar uno es un error fácil | OK |
| 3 | La primera campaña de Wolkvox: la que tenga antes token, firewall y skills. Todo **apagado** | Autorización escrita (§9) |
| 4 | Usuario: SSM con `REAL_ACTIVO=0` y reinicio. Con OK: «Diagnóstico de red» (0 consultas) y 1 «Probar» de `skill_1` | OK |
| 5 | Edwin confirma skills y colas con lo que se vio. Prueba de **un día** contra el reporte de Wolkvox | OK |
| 6 | `REAL_ACTIVO=1`, el mes en curso con «Ejecutar ahora» y revisión de la primera corrida de las 7:00 | OK |
| 7 | Las otras tres, una por una (3 a 6) | Un OK por campaña |
| 8 | Sascha, aparte: cliente de Reamaze, tablas y canal «Correo» | Cuenta y autorización |

- El paso 8 no depende del 2 ni del 3: puede ir en paralelo si la cuenta de Reamaze llega antes.
- Cada campaña empieza **visible solo para el administrador**. La cuenta del cliente se abre cuando Edwin la revise.

## 8. Preguntas

### Para Jhojan

1. ¿Cuál es la **operación** y el **servidor** (`wvXXXX`) de Infondo, Bivett, Yepes y Molano?
2. ¿**Comparten operación** entre ellas o con otra campaña? Si la comparten, ¿qué skills son de cada una?
3. ¿Puede crear un **token** en Integraciones para cada operación? ¿Vence?
4. ¿Puede dejar la **IP del servidor de SinCo permanente** en el firewall de cada operación, y de una vez en la de HLM, que quedó temporal?
5. ¿Alguna de esas operaciones **no tiene la API contratada**?
6. ¿Sascha tiene operación en Wolkvox, además del correo?
7. ¿Quién administra la cuenta de **Reamaze**: marca, plan contratado y zona horaria? ¿Puede crear un usuario para la integración, con los
   permisos mínimos?

### Para Edwin

1. **Skills de entrada** de cada campaña (número y nombre).
2. **Colas de WhatsApp** de cada una: ¿cuáles son de atención y cuáles de confirmaciones o salida?
3. ¿Qué **indicadores** quiere en cada una? ¿Los del ORLANT nuevo sirven, o falta o sobra alguno?
4. **Metas** de cada una: nivel de servicio, abandono y ocupación. No se copian las de ORLANT.
5. ¿Los asesores de cada operación son **todos de InConexión**, o hay que filtrar con una lista, como en Aurora?
6. **Infondo:** ¿es de entrada, de salida o las dos? ¿Qué mide el cliente? ¿Qué tipificaciones cuentan como resultado?
7. **Bivett y los consultorios:** ¿manejan agendas e inasistencia? ¿De qué base salen y qué tipificaciones cuentan como agenda?
8. **Sascha:** ¿qué mide del correo (volumen, tiempo de respuesta, por asesor, motivos)? ¿El equipo **etiqueta** las conversaciones? ¿Hay meta de
   respuesta?
9. ¿Qué **cliente** verá cada tablero, y con el nombre real de los asesores o con «Asesor N»?
10. Los **logos**. Hoy en la plataforma están los de ORLANT, Aurora, MOBILIZE e Infondo.

### Para el usuario o Gerencia

1. ¿En qué **orden** van? Propuesta: primero la que tenga antes token, firewall y skills.
2. ¿**`CARTERA`** también entra? No venía en la lista.
3. ¿El **OK para empezar por el paso 1** (tablero por campaña)? No depende de nadie más y no consulta nada.

## 9. Texto para `CLAUDE.md` (se agrega al autorizar cada campaña, no antes)

> **Excepción escrita (usuario, FECHA, CAMPAÑA real por API; plan en `docs/plan-campanas-api.md`):** la consulta automática puede pedir a Wolkvox
> (operación OPERACIÓN; en SSM `WOLKVOX_<OP>_TOKEN` y `WOLKVOX_<OP>_SERVIDOR`, los crea el usuario) y REEMPLAZAR en CAMPAÑA, igual que HLM: Flujo
> (`skill_1`), Tipificación de llamadas (`cdr_1`) y, con colas definidas, WhatsApp (`chat_1` y `skill_10`). Solo los skills y colas de la lista.
> Reglas de HLM: una corrida a las 7:00 con el día anterior, 5 s entre consultas, al primer 403 se para, respaldo antes de reemplazar, datos
> sensibles descartados en memoria, tope de 2.800 al día y **nunca `skill_7`**. Desde MES. Encendido: `WOLKVOX_<OP>_REAL_ACTIVO=1`, solo el
> usuario. ⛔ Cualquier consulta real necesita OK explícito. Otro reporte, skill o cliente = autorización nueva por escrito.

Para Sascha, el mismo texto con Reamaze: solo `GET` a los 4 reportes de §4.6; nunca `conversations`, `messages` ni `contacts`.

## 10. Riesgos

| Riesgo | Cómo se cubre |
|---|---|
| La IP queda temporal en el firewall | Pedirla permanente; «Diagnóstico de red» antes de encender |
| Mezclar campañas que comparten operación | Un destino por campaña y el `skill_id` decide, como HLM; pruebas con un Wolkvox falso |
| La salida llega sin skill | Solo es problema si se comparte operación: ahí queda fuera hasta que Edwin dé la regla |
| Romper el ORLANT nuevo al volverlo de varias campañas | §6.5: primero separar sin cambios a la vista |
| Metas o indicadores de ORLANT en otra campaña | La configuración no trae valores por defecto: sin meta, la tarjeta no dice «Cumple» |
| El token de Reamaze también puede escribir | Usuario con permisos mínimos y código solo con `GET` |
| Reamaze no da los reportes en el plan contratado | Preguntarlo antes de escribir código |

**Fuentes de Reamaze (21/12/2026):** [introducción](https://www.reamaze.com/api), [volumen](https://www.reamaze.com/api/get_reports_volume),
[tiempo de respuesta](https://www.reamaze.com/api/get_reports_response_time), [asesores](https://www.reamaze.com/api/get_reports_staff),
[etiquetas](https://www.reamaze.com/api/get_reports_tags) y
[qué trae cada plan](https://reamaze.reamaze.io/kb/everything-about-reporting/what-does-each-report-mean-2).
