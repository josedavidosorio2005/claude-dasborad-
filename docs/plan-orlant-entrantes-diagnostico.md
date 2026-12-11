# ORLANT · Tablero de llamadas de entrada — diagnóstico por indicador (09/12/2026)

> **Nota (11/12/2026): es anterior al ORLANT nuevo.** Este diagnóstico es del 09/12. El 10 y el 11/12 se construyó el
> ORLANT nuevo (botón «Nuevo» del tablero de ORLANT, hecho como el HTML de Edwin), que ya tomó en la práctica algunas de
> estas decisiones, como qué líneas cuentan (las 3 de entrada) y quién lo ve (los mismos que ven el tablero de ORLANT).
> Otras siguen abiertas, como el nivel de servicio de 20 s; la auditoría del 11/12 encontró además que el ORLANT de
> siempre lo saca con promedio simple y el nuevo, ponderado por recibidas. Se guarda como registro: el estado al día
> está en `PROGRESS.md` y `docs/pendientes.md`.

Complementa [`plan-orlant-entrantes.md`](plan-orlant-entrantes.md) (07/12). **Es solo diagnóstico y estructura:** no
hay pantallas nuevas ni datos de demo, y no se hicieron consultas a Wolkvox ni lecturas de producción. Se revisó el
código en solo lectura. Las cifras son las del plan del 07/12 (producción, solo lectura). Las preguntas para Edwin
están en [`preguntas-edwin-09dic.md`](preguntas-edwin-09dic.md).

**Marcas:** ✔ ya guardado · ◐ el dato llega, pero falta código (con OK) o recarga · ✖ necesita un reporte de Wolkvox que
ORLANT no consulta (autorización nueva por escrito, CLAUDE.md N15) · ⛔ espera OK o respuesta.

**Skills de entrada:** CALL INBOUND ORLANT 3P (4308), CALL INBOUND ORLANT GENERAL (4323) y REGIMEN ESPECIALES (4082).

## 1. Dónde vive cada dato hoy (verificado en el código)

| Tabla | Llega por | Grano | Columnas útiles para entrada |
|---|---|---|---|
| `calidad_nivel_servicio_diario` | `skill_1`, 7:00, día anterior | día × skill (`skillName`) | `totalLlamadas`, `contestadas`, `llamadasAbandonadas`, `serviceLevel10/20/30secPct`, `contestadas20sEstimado`, `asaSegundos`, `ataSegundos`, `waitTimeSegundos`, `ahtSegundos` (este desde `cdr_1`) |
| `tipificaciones` (canal LLAMADAS) | `cdr_1`, 7:00, día anterior | una llamada **contestada** | `fecha`, `hora`, `duracionSeg`, `agente`, `skill`, `skillId`, `tipoInteraccion` (`inbound` / «otro»), `hungUp`, `tipificacion` |
| `wolkvox_ocupacion` | `agent_1`, 7:00 | día × asesor | `ocupacion`, `loginSeg`, ocupado y base (todas sus llamadas, no solo de entrada) |
| `skill_linea` (Mapa de skills) | lo guarda el administrador | skill | línea General / 3P / No cuenta — **hoy vacío** |

**Corrección de `docs/pendientes.md` § 3, punto 9.3:** decía que la hora del CDR «hoy no se guarda». **Sí se guarda**
(`tipificaciones.hora`, `HH:MM:SS`). Todas las filas de entrada de los 3 skills la tienen (plan § 2.2).

## 2. Indicadores pedidos, por skill y por día

| Indicador | Fórmula | Fuente guardada | Por skill y día | Por hora | Falta | Consulta de Wolkvox |
|---|---|---|---|---|---|---|
| **Recibidas** | Σ `totalLlamadas` | Flujo | ✔ | ✖ | Por hora | `skill_10` de voz + `skill_2` (recibidas = contestadas + abandonadas), o `skill_4` |
| **Contestadas** | Σ `contestadas` del Flujo (cifra oficial). El CDR, = `inbound` + «otro», cuadra: ≤ 0,6 % al mes, ≤ 4 llamadas al día | Flujo / CDR | ✔ | ✔ desde el CDR (`hora`) | Que Edwin confirme «otro» (¿doble conteo de transferencias entre colas?) ⛔ | — |
| **Abandonadas y % abandono** | abandonadas ÷ recibidas | Flujo | ✔ | ✖ | Por hora; **sin las cortas** | `skill_2` (tiempo de cada abandonada) o `skill_9` (rangos de 10 s) |
| **NS 20 s** (y 10 y 30 s) | Σ (NS × recibidas) ÷ Σ recibidas, con el % de Wolkvox | Flujo | ✔ | ✖ | Por hora; **sin abandonos cortos**; la meta ⛔ | `skill_10` de voz (ANSWER_TIME) + `skill_2`, o `skill_4` |
| **TMO** (conversación) | Σ (AHT × contestadas) ÷ Σ contestadas | Flujo (`ahtSegundos`, de `time_seg` de `cdr_1`) | ✔ todos los días con contestadas | ✔ desde el CDR (`duracionSeg`) | Cuál es el oficial: sale 3–6 % por debajo del manual ⛔ | — |
| TMO con ACW | + ACW | `agent_1` (`acw_time`) | ◐ | ✖ | Guardar `acw_time` aparte (hoy solo va sumado en la ocupación; OC1 fija los campos ⛔) | ninguna nueva |
| TMO con Hold | + Hold | — | ✖ | ✖ | Todo | Agentes 9 o 10 (nombre en la API por confirmar) |
| ASA y espera | ponderadas por contestadas | Flujo | ✔ | ✖ | — | — |
| Nivel de atención | contestadas ÷ recibidas | Flujo | ✔ | ✖ | — | — |
| Tipificación de entrada | top 15 + «Otras» | CDR | ✔ | ✔ | «Sin tipificación» no se guarda (◐, cambio de código + unas 4 consultas de `cdr_1` para ago–nov ⛔) | `cdr_1` (ya autorizado) |
| Asesores | contestaron (CDR) o conectados (`agent_1`) | CDR / `agent_1` | ✔ | ✔ (CDR) | Cuál cuenta ⛔ | — |

**Días sin dato:** domingos (ORLANT no atiende) y festivos. El 08/12 el Flujo trae llamadas y ninguna contestada, igual
que el 17/08, el 12/10, el 02/11 y el 16/11; Wolkvox rechaza su CDR («Validate dates entered»). Desde la v1.334.3, el
404 de `cdr_5` y `skill_10` de un día así queda «ok» (#1109). En el tablero se muestran como «sin dato», nunca en 0.

## 3. Consultas de Wolkvox que harían falta (ninguna está autorizada para ORLANT)

Todas necesitan **autorización nueva por escrito** ⛔ y que el usuario las encienda en SSM. Con 5 s entre consultas y
el tope de 2.800 al día por el token de ORLANT. Nunca `skill_7`.

| Reporte | Para qué | Consultas al día | Histórico ago–nov | Datos sensibles que se descartarían |
|---|---|---|---|---|
| `skill_10`, filas de **voz** | NS y contestadas por franja; NS sin cortas (con `skill_2`) | **0 nuevas**: ya se pide a diario para WhatsApp y hoy descarta los «otros skills» sin decir cuáles son | 0 (ya se pidió); habría que volver a pedir ago–nov si se quiere el histórico | ANI y datos del cliente |
| `skill_2` | Abandonadas con hora y tiempo de espera: abandono por franja y sin cortas | 1 | unas 105 (1 por día), o menos si acepta tramos (por confirmar con un «Probar») | ANI (teléfono) |
| `skill_4` | Plan B: recibidas, contestadas, abandonadas, NS, ASA y AHT por hora y skill | 1 | unas 105 | — (la API trae `skill_id`, no el nombre) |
| `skill_9` | Abandonadas por rangos de 10 s (alternativa a `skill_2`, sin hora) | 1 | unas 105 | — |
| Agentes 9 o 10 | Hold por asesor | 1 | unas 105 | TELEPHONE y CUSTOMER_ID (Agentes 10) |
| `agent_8` | Estados por hora del asesor (adherencia) | 1 | unas 105 | — |

**Orden recomendado si Edwin pide franjas o «sin cortas»:**
1. Primero, sin consultas nuevas: un cambio de código que **cuente en memoria, por skill,** lo que `skill_10` hoy
   descarta (sin guardarlo). Así se sabe si trae la voz. Igual necesita OK ⛔, porque usa `skill_10` para algo
   distinto de lo autorizado en N15.
2. Si trae la voz: `skill_10` de voz + `skill_2` (opción A del plan, § 4.1).
3. Si no la trae: `skill_4`.

## 4. Estructura del tablero (sin construir)

Se reusa el tablero nuevo (N1–N2): `server/orlant-tablero.js` (`llamadas`, `tipificacionEntrada`) y
`GET /api/orlant/tablero`. Hoy le falta lo siguiente, **sin consultas nuevas** (es código; se hace cuando Edwin
responda):

| Hueco | Hoy | Qué haría falta |
|---|---|---|
| Qué skills cuentan | El Mapa de skills está vacío: todo cae en «Sin definir» y Confirmaciones, Cancelaciones y Tutelas suman al total (ago: 10.411 contra 8.911 de Tráfico de llamadas) | Guardar el Mapa (lo hace el administrador, en la pantalla) según la pregunta 1 |
| Régimen especiales | No hay línea para él (`LINEAS_ENTRADA` = General, 3P y Sin definir) | Una tercera línea o asignarlo a una, según la pregunta 2 |
| Por skill | `porSkill` solo da recibidas, contestadas y participación del rango | Todos los indicadores por skill, también en la serie por día |
| NS a 10 y 30 s, ATA y espera | No se devuelven (solo NS 20 s, TMO y ASA) | Agregarlos con la misma ponderación |
| Por hora | No hay | Contestadas y TMO por hora desde `tipificaciones` (`inbound` + «otro», los 3 skills, sin `-`). Recibidas, abandonadas y NS solo con § 3 |
| Días sin dato | La serie omite el día | Marcar domingos y festivos como «sin dato» |
| Metas y semáforos | No hay | Metas de NS, abandono, TMO y ASA (preguntas 4 a 6) |
| Quién lo ve | Solo el administrador completo | Según la pregunta 10; para el cliente, asesores con seudónimo |

**Vista propuesta** (igual que el plan § 7):
- 5 tarjetas con variación y semáforo: Recibidas, NS 20 s, % Abandono, Nivel de atención y TMO.
- Tendencia por día: contestadas y abandonadas apiladas, y NS 20 s contra la meta.
- Participación por línea o por skill.
- Debajo, «Ver más»: tiempos, por hora, asesores, motivos, cierre de la llamada y comparativo de meses.
- Diseño con los tokens de `docs/sistema-de-diseno.md`, claro y oscuro, revisado a 375, 768 y 1440 px.

## 5. Resumen

- **Ya sale, por skill y por día:** recibidas, contestadas, abandonadas, % abandono, nivel de atención, NS a 10, 20 y
  30 s (el % de Wolkvox), ASA, espera y TMO de conversación. Por hora: contestadas y TMO.
- **Solo código, sin consultas nuevas:** Mapa de skills, Régimen, indicadores por skill, NS 10/30, días sin dato,
  contestadas y TMO por hora, metas. ACW y «Sin tipificación» necesitan además OK ⛔.
- **Consultas nuevas de Wolkvox (autorización por escrito ⛔):** recibidas, abandonadas y NS por hora; abandono y NS sin
  las cortas; Hold; adherencia.
