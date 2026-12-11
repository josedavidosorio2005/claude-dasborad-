# ORLANT · Tablero de llamadas de entrada (Teleacción) — plan de datos

Escrito el 07/12/2026, mientras Edwin responde las 10 preguntas (`docs/pendientes.md` § 3, punto 9). Entrega: 09/12.

**09/12:** diagnóstico por indicador (qué está guardado, qué falta y qué consulta de Wolkvox lo trae) en
[`plan-orlant-entrantes-diagnostico.md`](plan-orlant-entrantes-diagnostico.md), y la lista final de preguntas en
[`preguntas-edwin-09dic.md`](preguntas-edwin-09dic.md). Los dos son anteriores al ORLANT nuevo (10–11/12).

**Actualizado el 07/12 (Fase N24):**
- **CDR de General: confirmado y explicado.** No faltan llamadas: las que no son `inbound` se guardan como «otro».
  **La entrada es `inbound` + «otro»** (§ 2.2).
- **AHT de noviembre: faltaban 6 días, no 8,** y ya está completo (§ 2.1).

**Es solo un plan.** No hay pantallas nuevas, datos de prueba, módulos nuevos en SSM ni consultas nuevas a Wolkvox.
Todo lo de este documento se leyó en solo lectura:
- **El código:** qué guarda cada módulo de la API.
- **Producción:** conteos por mes con la sesión del administrador, solo GET y sin nombres de asesores.
- **El centro de ayuda de Wolkvox:** wolkvox.helpjuice.com, leído el 07/12.

Este documento se apoya en el plan anterior del tablero nuevo (`docs/orlant/nuevo-dashboard/plan.md`), en su ficha de
fórmulas (`ficha-formulas.md`) y en el catálogo de la API (`docs/plan-api-wolkvox.md` § 10.4).

**Convenciones:**

| Marca | Significado |
|---|---|
| ✔ | Sale de lo que ya cargamos. |
| ◐ | Los datos ya llegan, pero hace falta un cambio de código (con OK) o recargar lo histórico. |
| ✖ | Necesita un reporte de Wolkvox que ORLANT no consulta hoy (autorización nueva por escrito). |

## 1. Los 3 skills de entrada

| Línea | Skill (nombre en Wolkvox) | SKILL_ID (visto en el CDR) |
|---|---|---|
| 3P | CALL INBOUND ORLANT 3P | 4308 |
| General | CALL INBOUND ORLANT GENERAL | 4323 |
| Régimen especiales | REGIMEN ESPECIALES | 4082 |

El Flujo guarda el **nombre** del skill (`skillName`) y el CDR guarda el **nombre y el SKILL_ID** (`skill`, `skillId`).
En los 5 meses revisados, cada nombre tiene siempre el mismo ID.

## 2. Qué hay hoy en la base (producción, 07/12, solo lectura)

Todo llega por la API: la corrida de las 7:00 trae el día anterior, y desde el 01/08 cubre todos los módulos (N15–N22,
OC1). En los 3 skills no hay filas manuales de agosto en adelante.

### 2.1 Flujo diario (`skill_1` → `calidad_nivel_servicio_diario`, una fila por día y skill)

| Mes | Días 3P / General / Régimen | Recibidas 3P / General / Régimen | Abandonadas 3P / General / Régimen |
|---|---|---|---|
| Ago | 25 / 25 / 24 | 4.011 / 4.050 / 850 | 74 / 828 / 48 |
| Sep | 26 / 26 / 26 | 4.264 / 4.057 / 722 | 50 / 99 / 11 |
| Oct | 27 / 25 / 25 | 4.130 / 4.155 / 537 | 57 / 68 / 4 |
| Nov | 25 / 24 / 22 | 3.729 / 3.823 / 481 | 32 / 79 / 7 |
| Dic (1–5) | 5 / 5 / 5 | 701 / 770 / 114 | 5 / 47 / 2 |

- **Cada fila trae:** recibidas, contestadas, abandonadas, NS a 10, 20 y 30 s (el % de Wolkvox), ASA, ATA y espera.
  Todos los días tienen esos datos, salvo 1 día sin ASA de General en noviembre.
- **AHT:** sale del CDR: promedio de `time_seg` de las contestadas de entrada, `inbound` y «otro» (Fase N15).
  - **Desde el 07/12, todos los días con contestadas tienen AHT,** de agosto a diciembre.
  - **Festivos sin AHT (no aplica):** 17/08, 12/10, 02/11 y 16/11. El Flujo trae recibidas pero 0 contestadas, así que
    no hay nada que promediar, y Wolkvox rechaza su CDR («Validate dates entered»).
  - **Noviembre faltaban 6 días** (24, 25, 26, 27, 28 y 30/11): 17 filas, 6 en 3P, 6 en General y 5 en Régimen.
    - **La causa fue el orden de la carga a mano del 01/12.** El `cdr` de noviembre corrió a las 14:04, antes que el
      Flujo del 24 al 30 (14:27). El AHT solo se escribía en filas del Flujo que ya existían, aunque el CDR de esos
      días estaba guardado.
    - **Se corrigió el 07/12** con «Ejecutar ahora» de `cdr` del 24 al 30/11 (7 consultas).
    - **Desde v1.327.14,** el Flujo calcula el AHT de un día nuevo con el CDR ya guardado y lo anota en el Historial.
  - **TMO de noviembre, antes → después:** 3P 3:20 → 3:24, General 4:30 → 4:21, Régimen 4:41 → 4:41. Total del
    tablero: 3:42 → 3:44.
- **Sin datos:** los domingos (ORLANT no atiende) y los festivos cuyo CDR rechaza Wolkvox (17/08, 12/10, 02/11 y 16/11).
- **Otros skills del Flujo** (no son de entrada de estos 3): CONFIRMACIONES, CANCELACIONES Y REPROGRAMACION y ATENCION
  TUTELAS. Hoy sí suman en el tablero nuevo (§ 2.4).

### 2.2 CDR de llamadas (`cdr_1` → `tipificaciones`, canal Llamadas, una fila por llamada contestada)

**Qué guarda cada fila:** asesor, fecha, **hora (HH:MM:SS)**, duración en segundos, tipificación, skill, SKILL_ID,
tipo de interacción y quién colgó (`customer`, `agent` o `agent_tran`, que es transferida). No guarda el teléfono, el
cliente ni los comentarios. Todas las filas de entrada de los 3 skills tienen hora y duración.

**La entrada en el CDR es `inbound` + «otro»** (confirmado el 07/12, solo lectura):

| Mes | CDR `inbound` (3P / General / Régimen) | CDR «otro» (3P / General / Régimen) | Contestadas en el Flujo | General, CDR − Flujo: solo `inbound` → con «otro» |
|---|---|---|---|---|
| Ago | 3.866 / 2.629 / 739 | 63 / 575 / 61 | 3.937 / 3.222 / 802 | −593 (−18,4 %) → −18 (−0,6 %) |
| Sep | 4.120 / 3.120 / 633 | 77 / 816 / 81 | 4.214 / 3.958 / 711 | −838 (−21,2 %) → −22 (−0,6 %) |
| Oct | 4.002 / 3.165 / 498 | 45 / 903 / 37 | 4.073 / 4.087 / 533 | −922 (−22,6 %) → −19 (−0,5 %) |
| Nov | 3.596 / 2.924 / 435 | 90 / 817 / 40 | 3.697 / 3.744 / 474 | −820 (−21,9 %) → −3 (−0,1 %) |
| Dic (1–5) | 684 / 604 / 103 | 13 / 121 / 9 | 696 / 723 / 112 | −119 (−16,5 %) → +2 (+0,3 %) |

- **«Otro» son las `internalcall_que` de Wolkvox,** más unas pocas `internalcall_inb` e `internalcall`. El lector las
  guarda como «otro» porque no son `inbound` ni de salida.
  - **Todas son de los 3 skills de entrada.**
  - **Según el Historial, la API trajo** 728, 1.004, 1.017 y 984 al mes de agosto a noviembre, y 149 del 1 al 5/12.
  - Las 29 a 37 al mes que no se guardaron parecen ser de las que llegan sin tipificación, que no se guardan (ver
    «Sin tipificación», abajo).
  - **Son llamadas de clientes:** la mayoría las cuelga el cliente (546 de 817 en General en noviembre) y duran como
    las demás.
  - Por el nombre, parecen llamadas que llegan a la cola por transferencia interna. **Falta confirmarlo con Edwin.**
- **Con «otro», el CDR cuadra con el Flujo:**
  - por mes, 0,6 % de diferencia o menos en las 3 colas;
  - por día, nunca más de 4 llamadas de diferencia. En General, de 103 días, 41 dan exacto.
- **Las pantallas de hoy ya las cuentan como entrada:**
  - el tablero nuevo no filtra por tipo;
  - la Tipificación de ORLANT separa «Entrada o salida» con la regla de salida (Fase 219), no con el tipo;
  - el AHT del Flujo las incluye.

  **El tablero de entrantes debe contar igual:** todo lo que no es salida en los 3 skills, nunca solo `inbound`.
- **Pendiente con Edwin:** si muchas «otro» son transferencias entre colas de ORLANT, el total de las 3 colas las
  cuenta dos veces, igual que el Flujo de Wolkvox.
- **Días:** en agosto y noviembre, el CDR tiene 1 o 2 días menos que el Flujo.
- **Asesores distintos al mes, por skill:** 3P entre 6 y 13, General entre 9 y 13, Régimen entre 7 y 11.
- **«Sin tipificación»:**
  - **las llamadas sin tipificación de ORLANT no se guardan.** El lector las descarta como «falta un dato»; solo
    queda el conteo en el texto del Historial (por ejemplo, «sin tipificación 3» el 04/12);
  - TIMEOUTACW sí se guarda tal cual (entre 15 y 37 al mes en 3P y General);
  - con lo guardado hoy, «Sin tipificación» siempre sale en 0.
- **Contestadas por hora de los 3 skills:** de 07 a 17 h. El pico es entre las 9 y las 11 (unas 1.000 al mes en cada
  hora) y el valle entre las 12 y las 13.

### 2.3 Ocupación por asesor (`agent_1` → `wolkvox_ocupacion`, una fila por asesor y día)

| Mes | Días | Asesores | Con línea (General / 3P / sin línea) |
|---|---|---|---|
| Ago | 31 | 22 | 465 / 217 / 31 filas |
| Sep | 30 | 22 | 430 / 210 / 30 |
| Oct | 31 | 22 | 434 / 215 / 31 |
| Nov | 30 | 21 | 409 / 177 / 25 |
| Dic (1–5) | 5 | 18 | 46 / 18 / 0 |

- **Qué guarda:** % de ocupación, tiempo conectado, tiempo ocupado (entrante + saliente + ACW) y base (conectado −
  auxiliares). No guarda Hold, el ACW por separado ni el tiempo de conversación.
- **Línea del asesor:** sale de «Clasificación de asesores» (General / 3P). Hay un asesor sin línea (1 fila por día).
- **Es de todas las llamadas del asesor** (entrada y salida), no solo de estos 3 skills.

### 2.4 Mapa de skills del tablero nuevo (`/api/orlant/skills-linea`)

**Ningún skill tiene línea guardada.**
- 3P y General solo tienen una propuesta; Régimen especiales, Confirmaciones, Cancelaciones y Tutelas no tienen
  ninguna.
- Con el mapa así, el tablero nuevo (N1–N2):
  - deja **todo en «Sin definir»** y no muestra nada en General ni en 3P;
  - **suma en el total Confirmaciones, Cancelaciones y Tutelas.** En agosto da 10.411 recibidas, cuando Tráfico de
    llamadas (E7–E8) da 8.911 con los 3 skills.
- **Detalle menor:** la columna «días API» del mapa dice 0 para todos los skills, aunque desde agosto todo llega por
  la API. Revisar cómo se detecta el origen antes de mostrarla.

## 3. Indicadores: de dónde sale cada uno

Por línea: 3P, General y Régimen. «Total» es la suma de los 3 (o lo que diga Edwin, pregunta 1).

### 3.1 Por día (y por semana o mes)

| Indicador | Fórmula | Fuente | Estado |
|---|---|---|---|
| Recibidas, contestadas y abandonadas | Σ por día y skill | Flujo | ✔ |
| Nivel de atención | contestadas / recibidas | Flujo | ✔ |
| % Abandono (todas) | abandonadas / recibidas | Flujo | ✔ |
| NS 20 s (también a 10 y 30 s) | Σ (NS × recibidas) / Σ recibidas | Flujo (% de Wolkvox) | ✔ |
| ASA y espera | ponderadas por contestadas | Flujo | ✔ |
| TMO (solo conversación) | Σ (AHT × contestadas) / Σ contestadas | Flujo (AHT desde el CDR) | ✔ todos los días con contestadas (§ 2.1) |
| TMO con ACW | (conversación + ACW) / contestadas | `agent_1` `acw_time` | ◐ el dato llega a diario, pero solo se guarda sumado en la ocupación |
| TMO con Hold | + Hold | Agentes 9 o 10 (§ 4) | ✖ |
| Abandono sin las cortas (< 10 s, < 20 s …) | (abandonadas − cortas) / (recibidas − cortas) | `skill_9` (rangos de 10 s) o `skill_2` (tiempo por llamada) | ✖ |
| NS sin abandonos cortos | contestadas ≤ 20 s / (recibidas − cortas) | `skill_10` (ANSWER_TIME por llamada) + `skill_2` | ✖ (ver § 4.1) |

### 3.2 Por hora (o franja de 30 min)

| Indicador | Fuente | Estado |
|---|---|---|
| Contestadas por hora o por cualquier franja | CDR (hora de cada llamada) | ✔ con la entrada = `inbound` + «otro» (§ 2.2) |
| TMO por hora | CDR (duración de cada llamada) | ✔ igual que arriba |
| **Recibidas y abandonadas por hora** | No se guarda: el Flujo es por día y el CDR solo trae contestadas | ✖ |
| **NS por hora** | No se guarda | ✖ |

### 3.3 Por asesor

| Indicador | Fuente | Estado |
|---|---|---|
| Contestadas, TMO, % transferidas y % colgadas por el asesor | CDR (asesor, duración, `hungUp`) | ✔ con la entrada = `inbound` + «otro» (§ 2.2) |
| Tipificación por asesor | CDR | ✔ (sin las «sin tipificación», que no se guardan) |
| Ocupación, horas conectadas y base | `agent_1` | ✔ (es de todas sus llamadas, no solo de entrada) |
| Línea del asesor | Clasificación de asesores | ✔ (1 asesor sin línea) |
| ACW, conversación de entrada y llamadas de entrada por asesor | `agent_1` (`acw_time`, `inbound_time`, `inbound`, `aht_inbound`) | ◐ llegan a diario, pero no se guardan |
| Hold por asesor | Agentes 9 o 10 | ✖ |
| Estados por hora (adherencia) | `agent_8` | ✖ |

### 3.4 Tipificación

| Indicador | Fuente | Estado |
|---|---|---|
| Motivos (top 15 y «Otras»), por línea | CDR | ✔ |
| «Sin tipificación» y su % | El Historial la cuenta, pero la fila se descarta | ◐ cambio de código para guardarla como «Sin tipificación», más recargar ago–nov (unas 4 consultas de `cdr_1`) |
| TIMEOUTACW (el asesor no tipificó a tiempo) | CDR | ✔ |

## 4. Lo que falta y qué reporte de Wolkvox lo trae

Ninguno de estos reportes está encendido para ORLANT. **Usarlos necesita autorización nueva por escrito** (CLAUDE.md,
excepción N15: «otro reporte = autorización nueva») y después encenderlos en SSM, cosa que hace el usuario.

### 4.1 Por hora: recibidas, abandonadas y NS

| Opción | Qué trae (centro de ayuda y API) | Consultas | Comentario |
|---|---|---|---|
| **A. `skill_10` (voz) + `skill_2`** | **`skill_10`:** una fila por llamada contestada, con fecha y hora y ANSWER_TIME. **`skill_2`:** una fila por abandonada, con fecha y hora, ABANDON_TIME, skill y ANI (el teléfono se descarta en memoria). | `skill_10` ya se pide a diario para WhatsApp: **0 consultas nuevas si trae la voz**. `skill_2`: 1 al día. | Da cualquier franja (hora, 30 min, 10 min), NS por franja, NS y abandono sin las cortas, y recibidas = contestadas + abandonadas. **Por confirmar:** que `skill_10` traiga las llamadas de voz. Hoy el módulo descarta «otros skills» (345 el 04/12) sin decir cuáles son. |
| **B. `skill_4` por día** | Una fila por hora y skill: recibidas, contestadas, abandonadas, NS a 10, 20 y 30 s, ASA, AHT, ATT y ACW. La API trae `skill_id` y no `skill_name` (prueba del 18/11 con MOBILIZE); el centro de ayuda dice lo contrario. | 1 al día (unas 26 al mes); el histórico de ago–nov son unas 105. | Ya está en la lista cerrada de «Probar». Solo por hora. |
| C. Skills 4.1 (30 min) o 4.2 (10 min) | Lo mismo que `skill_4`, por media hora o por 10 min. | 1 al día | El nombre en la API no se conoce (¿`skill_4_1`?). No está en la lista cerrada: hace falta un «Probar» nuevo. |
| ~~D. `skill_7`~~ | Por hora y día, de todos los skills | — | **Prohibido para ORLANT** (N15: «nunca `skill_7`»). |

**Recomendación:**
1. Si Edwin pide la franja (pregunta 6), primero confirmar que `skill_10` trae la voz. Basta con un cambio de código
   que cuente en memoria, por skill, lo que hoy se descarta, sin consultas nuevas. Si la trae, la opción A sale casi
   gratis y además resuelve las preguntas 3 y 5.
2. Si no la trae, la opción B (`skill_4`).

### 4.2 Abandonos cortos

- **`skill_9`:** abandonadas por skill en rangos de 0–10, 11–20, 21–30, 31–40, 41–50 y más de 51 s. Es un conteo por
  skill para todo el periodo consultado, así que hace falta 1 consulta al día para tenerlo por día.
- **`skill_2`** (opción A de § 4.1) trae el tiempo exacto de cada abandonada, así que sirve para cualquier umbral.

### 4.3 Hold, ACW y conversación por asesor

- **Hold:** solo los reportes de Agentes «9. Hold Time y Mute x Agente» y «10. Detalle Hold y Mute Time».
  - **Agentes 9:** una fila por asesor con COUNT, HOLD_TIME, MUTE_TIME y TOTAL_TIME, sin fecha. Para tenerlo por día,
    1 consulta al día.
  - **Agentes 10:** un evento por fila, con TYPE_ACTION (HOLD o MUTE), asesor, CONN_ID, skill, fecha y hora y TIME.
    Trae TELEPHONE y CUSTOMER_ID, que se descartarían en memoria.
  - Los nombres en la API (¿`agent_9`, `agent_10`?) se confirmarían con un «Probar».
  - **Ningún reporte de Skills ni el CDR trae Hold.**
- **ACW y conversación de entrada:** ya llegan en `agent_1`, que ORLANT consulta a diario. Para guardarlos aparte
  basta un cambio de código, pero OC1 dice qué campos se guardan, así que también necesita OK.
- **Por hora:** `agent_8` (estados hora a hora por asesor, sin Hold) o `agent_5` (por hora, sin fecha ni nombre).

## 5. Qué depende de cada pregunta a Edwin

Las preguntas son las de `docs/pendientes.md` § 3, punto 9.

| # | Pregunta | Qué cambia según la respuesta |
|---|---|---|
| 1 | ¿Qué skills cuentan? | Con los 3: guardar en el Mapa a Confirmaciones, Cancelaciones y Tutelas como «No cuenta», con lo que el total cuadra con Tráfico de llamadas. Con más skills: Tráfico de llamadas (E7–E8) y el tablero dejan de coincidir, y hay que decir cuál manda. |
| 2 | ¿Régimen especiales es General, 3P o una línea aparte? | Define el filtro de línea (2 o 3 botones) y el Mapa de Régimen, que hoy no tiene propuesta. |
| 3 | NS 20 s: ¿el % de Wolkvox o sin abandonos cortos? ¿Meta? | Si vale el de Wolkvox: ✔ hoy. Si hay que descontar las cortas: § 4.1 opción A o `skill_9` (✖). La meta da el semáforo. |
| 4 | TMO: ¿el del CDR o el manual? ¿Con Hold y ACW? | Solo conversación: ✔. Con ACW: ◐ (`agent_1`). Con Hold: ✖ (Agentes 9 o 10). |
| 5 | Abandono: ¿todas o sin las cortas? ¿Meta? | Todas: ✔. Sin las cortas: ✖ (`skill_9` o `skill_2`). |
| 6 | ¿Tendencia por hora o por 30 min para el 09/12? | Solo contestadas y TMO por hora: ✔ hoy desde el CDR. Recibidas, abandonadas o NS por franja: ✖ (§ 4.1); no llega al 09/12. |
| 7 | ¿«Sin tipificación» va en el denominador? | Hoy esas llamadas no se guardan (§ 2.2): si cuentan, es cambio de código y recarga (◐). |
| 8 | Número de asesores: ¿los que contestaron o los conectados? | Contestaron: CDR, por skill y línea. Conectados: `agent_1`, por línea de la clasificación. Los dos ✔. |
| 9 | ¿Quién lo ve el 09/12? | Solo el administrador: nada que hacer. Jairo (GERENCIA) o el cliente: OK del usuario y revisar la privacidad de asesores (seudónimos, como en Ocupación). |
| 10 | ¿Se atiende el 08/12 (festivo)? | Si Wolkvox lo rechaza, queda sin dato, como el 12/10, el 02/11 y el 16/11; se carga a mano si Edwin lo pide. Mostrar los días sin dato marcados, nunca en 0. |

## 6. Antes de construir (sin depender de Edwin)

1. ~~Diferencia del CDR de General~~ — **hecho el 07/12 (§ 2.2).**
   - Son las `internalcall*` guardadas como «otro»; con ellas el CDR cuadra con el Flujo.
   - La entrada es `inbound` + «otro».
   - No hace falta guardar el tipo real ni recargar nada.
2. **Mapa de skills (§ 2.4):** guardarlo según la pregunta 1. Es configuración en la plataforma y la hace el
   administrador.
3. ~~AHT de noviembre~~ — **hecho el 07/12 (§ 2.1).**
   - Eran 6 días, no 8: los otros 2 son festivos sin contestadas.
   - Se corrigió con «Ejecutar ahora» de `cdr` del 24 al 30/11.
   - Desde v1.327.14, el Flujo completa solo un día nuevo sin AHT.
4. **«Sin tipificación» (§ 3.4):** guardarla en ORLANT, con OK. La de MOBILIZE no cambia.

## 7. Propuesta de estructura (sin construir)

Se reusa el tablero nuevo (N1–N2, `server/orlant-tablero.js`), que ya lee el Flujo y el CDR. Las pantallas se hacen
cuando Edwin responda.

**Barra de filtros fija:**
- **Línea:** Total / General / 3P (/ Régimen, según la pregunta 2).
- **Fechas:** desde y hasta, con atajos (ayer, semana, mes, mes anterior).
- **Granularidad:** día, semana o mes (más hora, si la pregunta 6 lo pide).

### Vista gerencial (lo que se ve al abrir)

- **5 tarjetas,** cada una con la variación contra el período anterior y un semáforo con símbolo y texto, según las
  metas de las preguntas 3 y 5:

  | Tarjeta | Estado |
  |---|---|
  | Recibidas | ✔ |
  | NS 20 s | ✔ |
  | % Abandono | ✔ |
  | Nivel de atención | ✔ |
  | TMO | ✔ |

- **2 gráficas:**
  - tendencia por día: contestadas y abandonadas en barras apiladas, y el NS 20 s como línea contra la meta;
  - participación por línea o por skill.
- **Días sin dato** (domingos y festivos rechazados) marcados como «sin dato», nunca en 0.

### «Ver más indicadores» (desplegable; se recuerda abierto o cerrado por usuario)

| Bloque | Contenido | Estado |
|---|---|---|
| Tiempos | ASA, espera, NS a 10 y 30 s, TMO por línea | ✔ |
| Por hora | Mapa de calor día × hora de contestadas y TMO por hora | ✔; recibidas, abandonadas y NS ✖ |
| Asesores | Tabla: contestadas, TMO, % transferidas, % colgadas por el asesor, ocupación, horas conectadas, línea | ✔ |
| Motivos | Tipificación top 15 + «Otras», TIMEOUTACW aparte | ✔ («Sin tipificación» ◐) |
| Cierre de la llamada | Colgó el cliente, colgó el asesor, transferida | ✔ |
| Comparativo | Mes contra mes anterior, por línea | ✔ |
| Abandono por tiempo de espera | Rangos de 10 s | ✖ |
| Hold y ACW por asesor | — | ✖ / ◐ |

**Exportar:** Excel (una hoja por bloque) y PDF con lo visible, con el motor de hoy.

**Privacidad:** para el cliente, los asesores con seudónimo, como en Ocupación.

**Diseño:** tokens de `docs/sistema-de-diseno.md`, tema claro y oscuro, revisión a 375, 768 y 1440 px.

## 8. Resumen

- **Sale de lo que ya cargamos:**
  - recibidas, contestadas, abandonadas, nivel de atención, % de abandono, NS a 10, 20 y 30 s, ASA y espera, por día y
    por línea;
  - contestadas y TMO por hora y por asesor;
  - tipificación, transferidas y colgadas;
  - ocupación y horas conectadas;
  - número de asesores.
- **Resuelto el 07/12 (Fase N24):**
  - la diferencia del CDR de General: la entrada es `inbound` + «otro»;
  - el AHT de 6 días de noviembre.
- **Necesita un arreglo o un cambio de código** (sin reporte nuevo, con OK):
  - el Mapa de skills;
  - guardar «Sin tipificación»;
  - guardar el ACW y la conversación de `agent_1`.
- **Necesita un reporte nuevo de Wolkvox** (autorización por escrito):
  - recibidas, abandonadas y NS por hora o por franja: `skill_10` de voz + `skill_2`, o `skill_4`;
  - abandonos cortos: `skill_9` o `skill_2`;
  - Hold: Agentes 9 o 10;
  - estados por hora del asesor: `agent_8`.
