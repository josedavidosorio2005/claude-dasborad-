# Plan: Clínica Aurora real con la API de Wolkvox (para el 04/12/2026)

**Estado: SOLO PLAN (03/12/2026).** No se tocó SSM ni producción. Se armó leyendo el código, en solo lectura:
`server/wolkvox-destinos.js`, `server/wolkvox-auto.js`, `server/wolkvox-modulos.js`, `server/secrets.js` y
`public/js/mes-global-logic.js`.

**Autorización.** El usuario transmitió por escrito el 03/12/2026 que Edwin aprobó conectar la Aurora real
(«CLINICA AURORA») a la API «como la réplica». Se ejecuta el 04/12 temprano. Cada paso de SSM lo corre el usuario
en CloudShell. El texto para `CLAUDE.md` va en el PR de código (§7).

## 1. Qué se conecta: lo mismo que la réplica «CLINICA AURORA PRUEBAS API»

| Pestaña del Aurora real | Fuente en Wolkvox (operación `AURORA`, mismo token) | Módulo |
|---|---|---|
| Tráfico de llamadas (Flujo) | `skill_1`, solo la skill `LINEA DE ENTRADA`. La espera es el ASA de `skill_1`; el AHT sale de `cdr_1` | `flujo` + `cdr` |
| Tráfico de WhatsApp | `skill_1` de las 3 colas de Edwin: Confirmaciones WhatsApp, Recordaciones 3 días y WhatsApp | `flujo` |
| Nivel de servicio de WhatsApp | `skill_10` (ANSWER_TIME), de las colas que dicen WHATSAPP, sin Confirmaciones | `whatsapp_nivel` |
| Tipificación de llamadas | `cdr_1`: `LINEA DE ENTRADA` y «-» (salida), solo agentes de Inconexión | `cdr` |
| Tipificación de WhatsApp | `chat_1`: las 3 colas, solo agentes de Inconexión | `whatsapp` |
| Llamadas y WhatsApp de salida, Total tráfico | Se calculan solos con lo anterior. El WhatsApp de salida va con el código 0, como en la réplica; las colas 4062/4063 siguen pendientes de Edwin | — |

**Siguen manuales, como pidió el usuario: Agendas, Inasistencia y Encuestas.** El destino nuevo no tiene módulos
para esas tablas y sus casillas de carga en el Centro de cargas no cambian. También siguen manuales Calidad, Errores
y Gestión líneas internas.

**Nunca se piden:** `skill_7` (flujo por hora), `encuesta`, `no_conectadas`, `abandonadas` ni `ocupacion`.

## 2. Código: un PR el 04/12, antes de tocar SSM

- **Destino nuevo `aurora_real`** en `server/wolkvox-destinos.js`, una copia de `aurora_replica` con estas
  diferencias:
  - `campana: 'CLINICA AURORA'` e `interna: false`;
  - **interruptor y lista propios:** `WOLKVOX_AURORA_REAL_ACTIVO` y `WOLKVOX_AURORA_REAL_MODULOS`. El deploy por sí
    solo no enciende nada;
  - `modulosPermitidos: ['cdr', 'whatsapp', 'whatsapp_nivel']`, y el Flujo va por la lista (`flujoPorModulos`);
  - el reloj del ORLANT real (N22): una sola corrida a las **7:00, con el día anterior completo**:
    `horasProgramadas: [7]`, `diaAnterior`, `porDia`;
  - 5 s entre consultas y `pararEn403`: al primer 401/403/429 se detiene la corrida;
  - `saltarDiaValidate`: un festivo que Wolkvox rechaza, como el 08/12, se salta;
  - `cdrDiasPorConsulta: 7`, como la réplica;
  - `ejecutarAhora` solo para el administrador completo: un mes cerrado o una tanda de días;
  - `desdeMes: '2026-12'`, o `'2026-11'` si se decide reemplazar noviembre (§4).
- **Panel del administrador (agregado en la revisión del 04/12):** el PR del 03/12 no abría las rutas de Wolkvox para
  «CLINICA AURORA» (estado, «Ejecutar ahora» y agentes daban 404), así que la lista de agentes del real no se podía
  guardar y su Tipificación nunca se habría escrito. Ahora la Aurora real tiene lo mismo que el ORLANT real (estado,
  «Probar», «Diagnóstico de red» y «Ejecutar ahora»), su propia lista de agentes y el botón Wolkvox en su tablero, solo
  para el administrador completo. El diagnóstico del AHT sigue solo en la réplica. «Ejecutar ahora» por tanda solo
  acepta meses cerrados: para diciembre se usa sin mes (el mes en curso hasta ayer), un módulo por vez.
- **El MOBILIZE real, ORLANT y la réplica no cambian.** Hay que revisar en el programador que el real y la réplica
  nunca consulten a la vez a las 7:00: una consulta detrás de otra, con el mismo candado de hoy.
- **Filtro de meses por pestaña, como ORLANT (Fase E2):**
  - agregar `'CLINICA AURORA'` (y la réplica) a `GD_CLIENTES_MESES_POR_PESTANA` en `public/js/mes-global-logic.js`;
  - cada pestaña de datos tiene su selector múltiple (Todos, uno o varios meses) y recuerda sus meses;
  - Calidad queda como está (`GD_TIPOS_SIN_MESES_POR_PESTANA`);
  - Errores y Gestión líneas internas se revisan una por una: tienen selector propio;
  - prueba como `faseE2-orlant-meses-por-pestana.test.js`.
- **CLAUDE.md:** la excepción escrita de §7.
- **Versión y entrega:** versión menor y CHANGELOG. El deploy va fuera de 12:40–13:20 y lejos de las 7:00.

## 3. SSM: lo corre el usuario en CloudShell (nada hoy)

El servidor lee todo `WOLKVOX_*` con el prefijo `/inconexion/prod/`, fresco antes de cada corrida (`secrets.js` y
`wolkvox-auto.js`). Por eso no hace falta redesplegar para encender ni apagar.

**No cambian:** `WOLKVOX_AURORA_TOKEN` ni `WOLKVOX_AURORA_SERVIDOR`, porque es la misma operación de Wolkvox.

**Paso A: la lista de módulos.** Va después del deploy y de elegir los agentes (§5, paso 4):

```
aws ssm put-parameter --name /inconexion/prod/WOLKVOX_AURORA_REAL_MODULOS --type String --value "flujo,cdr,whatsapp,whatsapp_nivel"
```

**Paso B: el encendido.** «Ejecutar ahora» exige el interruptor encendido (se lee fresco), así que este paso va
antes de cargar del 01/12 al 03/12:

```
aws ssm put-parameter --name /inconexion/prod/WOLKVOX_AURORA_REAL_ACTIVO --type String --value 1
```

**Apagar el real en cualquier momento,** sin redesplegar:

```
aws ssm put-parameter --name /inconexion/prod/WOLKVOX_AURORA_REAL_ACTIVO --type String --value 0 --overwrite
```

**Réplica.** Cuando el real lleve uno o dos días bien, el usuario decide si la apaga. Sus datos se quedan, como la
réplica de ORLANT en la Fase N15:

```
aws ssm put-parameter --name /inconexion/prod/WOLKVOX_AURORA_AUTO_ACTIVO --type String --value 0 --overwrite
```

## 4. Los datos manuales del 16 al 30/11

**Qué hace la API cuando un día ya tiene datos manuales:**
- reemplaza solo el día o la tanda que pide, y solo lo suyo: en el Flujo, la skill `LINEA DE ENTRADA`; en los tiempos
  de WhatsApp, sus 3 colas; en Tipificación, el canal de ese rango;
- antes de reemplazar, **guarda respaldo**: el «Deshacer» del Centro de cargas, que se puede restaurar.

**La respuesta corta:** si la API pasa por esos días, **se reemplazan y quedan respaldados**. Si el corte es
diciembre, **no se tocan**.

**Recomendación:**
1. **Comparar primero, sin gastar consultas.** La réplica ya tiene del 16 al 30/11 desde la API. Se arma una tabla
   réplica contra real por pestaña, en solo lectura: llamadas, contestadas, abandono, espera, AHT, WhatsApp
   recibidos y contestados, y tipificaciones.
2. **Diferencia esperada:** el AHT de `cdr_1` sale unos 4 s más bajo que el manual (octubre 213 contra 218,
   septiembre 224 contra 228, con las mismas llamadas). La espera es idéntica: 114 de 114 días.
3. **Decisión, con el usuario:**
   - **(a) Recomendado: corte en diciembre.** Noviembre queda completo y manual, con una sola forma de medir el AHT.
     Cuesta 0 consultas.
   - **(b) Noviembre completo desde la API.** Con «Ejecutar ahora» y respaldo. Cuesta 37 consultas. No conviene
     reemplazar solo del 16 al 30: el mes quedaría con dos formas de medir el AHT.
   - **(c) Solo del 16 al 30/11 desde la API**, si el usuario lo prefiere. Cuesta 20 consultas, con respaldo.

## 5. Orden del 04/12 y costo en consultas

**Costo por módulo:**
- `skill_1`: 1 consulta por día;
- `cdr_1`: 1 por tramo de 7 días (5 en un mes; 1 en la corrida diaria);
- `chat_1` y `skill_10`: 1 por rango pedido.

El tope es de 2.800 consultas al día por el token de Aurora, con 5 s entre consultas.

| Carga | Consultas |
|---|---|
| Corrida diaria a las 7:00 con el día anterior | **4 al día** (unas 120 al mes) |
| Del 01/12 al 03/12, una tanda con «Ejecutar ahora» | **6** (3 + 1 + 1 + 1) |
| Del 16 al 30/11 (opción c) | **20** (15 + 3 + 1 + 1) |
| Noviembre completo (opción b) | **37** (30 + 5 + 1 + 1) |
| De junio a octubre, si se quiere todo 2026 desde la API (como ORLANT de agosto a noviembre) | **188** (153 + 25 + 5 + 5), unos 16 min por tandas de un mes |
| La réplica, mientras siga encendida | hasta unas 114 al día a fin de mes (3 corridas de unas 38) |

Todo queda muy por debajo del tope.

**Orden del día:**
1. **Antes de las 7:00, nada.** La réplica corre a las 7:00 como siempre. Se confirma, en solo lectura, que la
   corrida de las 6:00 de `salud-servidor.yml` reporta un respaldo diario en S3 de menos de 24 h. Es el mismo
   requisito del MOBILIZE real (`docs/plan-api-wolkvox.md` §10.19), que también recomendó cortar en diciembre.
2. **Comparación del 16 al 30/11** (§4, solo lectura) y decisión del usuario.
3. **PR de código** (§2): CI verde, merge con `--match-head-commit` y deploy. Se verifica `/api/health`.
4. **Agentes de Inconexión del real.** En la plataforma (Wolkvox › Agentes de Inconexión de «CLINICA AURORA»), el
   administrador elige los mismos que tiene la réplica. Sin lista, la Tipificación queda «sin cambios»: el código no
   la vacía, pero tampoco la llena.
5. **SSM Paso A** (módulos) y **Paso B** (encendido), los dos por el usuario.
6. **«Ejecutar ahora» del 01/12 al 03/12** (6 consultas). Si se eligió la opción (b) o (c), también noviembre o del
   16 al 30/11.
7. **Verificación en Brave, solo lectura.** Cada pestaña del real contra la réplica en los mismos días, el Historial
   y ningún error de consola.
8. **El 05/12 a las 7:00,** primera corrida automática con el 04/12. Revisar el Historial esa mañana.

## 6. Riesgos y cómo se cubren

| Riesgo | Cómo se cubre |
|---|---|
| 403 por ráfagas: el token se bloquea el día | 5 s entre consultas, parar al primer 403, nada de `skill_7`. El real y la réplica nunca a la vez |
| Festivos que Wolkvox rechaza (08/12) | Se saltan y quedan en el Historial; se cargan a mano si hace falta |
| AHT unos 4 s más bajo que el manual | Nota en la pestaña, como la réplica («calculado desde el detalle de llamadas»), y explicarlo a Edwin |
| Lista de agentes vacía | Tipificación queda «sin cambios», y el Historial lo avisa |
| Algo sale mal con un día reemplazado | «Deshacer» en el Centro de cargas, y `WOLKVOX_AURORA_REAL_ACTIVO=0` sin redesplegar |

## 7. Texto para CLAUDE.md (va en el PR del 04/12)

> **Excepción escrita (AUTORIZADA POR EDWIN, transmitida por escrito por el usuario el 03/12/2026; Fase AUR1):** la
> API de Wolkvox va al **Aurora real** («CLINICA AURORA»), operación `AURORA`, **como la réplica**: Flujo y Tráfico de
> WhatsApp de `skill_1`, nivel de WhatsApp de `skill_10`, Tipificación de `cdr_1` y `chat_1`. Usa el mapeo de Edwin
> (AU2/AU16) y los agentes de Inconexión de la lista del real. Agendas, Inasistencia, Encuestas, Calidad, Errores y
> Gestión líneas internas siguen manuales. Una corrida al día a las 7:00 con el día anterior; 5 s entre consultas;
> al primer 403 se para; festivos saltados; respaldo antes de reemplazar; datos sensibles de `cdr_1`, `chat_1` y
> `skill_10` descartados en memoria; nada de `skill_7`. Desde diciembre de 2026, salvo otra decisión escrita sobre
> noviembre. «Ejecutar ahora» (solo administrador): un mes cerrado o una tanda de días. Interruptor y lista propios
> (`WOLKVOX_AURORA_REAL_ACTIVO`, `WOLKVOX_AURORA_REAL_MODULOS`), creados por el usuario. Otro reporte u otro cliente
> = autorización nueva por escrito.

## 8. Comparación de la réplica con la real, del 16 al 30/11 (03/12, 17:09, solo lectura)

Datos tomados de la base de producción (solo GET, sin gastar consultas de Wolkvox).

| Módulo | Aurora real | Réplica (API) | Resultado |
|---|---|---|---|
| Flujo de LINEA DE ENTRADA (13 días) | 623 recibidas, 603 contestadas, 20 abandonadas | igual | 13 de 13 días con las mismas cifras y la misma espera; el AHT de la réplica es 5 s menor en promedio (de 0 a 8 s) |
| Tráfico de WhatsApp: Confirmaciones | 1.409 recibidos, 1.403 contestados | igual | igual |
| Tráfico de WhatsApp: Recordaciones 3 días | 140 / 139, en 11 días | 141 / 140, en 12 días | la réplica tiene 1 de más (un día más) |
| Tráfico de WhatsApp: WhatsApp | 662 / 639 | igual | igual |
| Nivel de WhatsApp (noviembre completo) | 1.209 chats, 79,6 % en 0 a 3 min | igual | igual |
| Tipificación de llamadas | 2.886 | 2.884 | 2 menos en la réplica (\*) |
| Tipificación de WhatsApp | 2.779 | 2.773 | 6 menos en la réplica (\*) |

(\*) Es el total que da la pestaña. No confirmé que ese total respete el rango del 16 al 30/11.

**Conclusión para el 04/12:** reemplazar del 16 al 30/11 con la API casi no cambia las cifras. Lo único que sí
cambiaría es el AHT (unos 5 s menos), y noviembre quedaría medido de dos formas. Por eso se mantiene la recomendación
del corte en diciembre (opción a).
