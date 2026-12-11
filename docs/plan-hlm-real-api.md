# Plan: Hospital La María real con la API de Wolkvox (09/12/2026)

**Estado (09/12/2026):** código en el PR de HLM, **APAGADO**. No se consultó Wolkvox ni se tocó SSM. ⛔ Antes de
cualquier consulta real («Probar», «Diagnóstico de red» o «Ejecutar ahora») hace falta el OK explícito del usuario.

**Pedido escrito del usuario (09/12/2026).** Conectar Hospital La María (HLM) a la API, **igual que la Aurora real**
(`docs/plan-aurora-real-api.md`), con los skills de Wolkvox **4316 = Sede 33** y **4032 = Castilla**. **Nunca
`skill_7`**.

El usuario ya agregó la IP del servidor en el firewall de Wolkvox de HLM: operación `inconexion-hospital-lamaria`,
servidor `wv0063`. Por ahora no es permanente: Jhojan la deja permanente.

## 1. Parámetros de SSM (los crea el usuario; el token nunca pasa por el chat)

| Parámetro | Tipo | Valor |
|---|---|---|
| `/inconexion/prod/WOLKVOX_HLM_TOKEN` | SecureString | el token, con `read -s` |
| `/inconexion/prod/WOLKVOX_HLM_SERVIDOR` | String | `wv0063` |
| `/inconexion/prod/WOLKVOX_HLM_REAL_ACTIVO` | String | `0` hasta el OK; `1` enciende |
| `/inconexion/prod/WOLKVOX_HLM_REAL_MODULOS` | String | `flujo,cdr` (y `whatsapp,whatsapp_nivel` cuando haya colas) |
| `/inconexion/prod/WOLKVOX_HLM_PRUEBA_DIA` | String | solo durante la prueba de un día: ese día (`AAAA-MM-DD`); después se borra |

El servidor lee todo lo que empieza por `WOLKVOX_` (`server/secrets.js`), y el interruptor y la lista los lee frescos
antes de cada corrida (`wolkvox-auto.js`). Por eso no hace falta tocar `deploy.yml` ni redesplegar para encender o
apagar.

## 2. Cómo queda armado

- **Una sede, un destino.** `hlm_castilla` escribe en «HOSPITAL LA MARIA - CASTILLA» y `hlm_sede33` en «HOSPITAL LA
  MARIA - SEDE 33» (las campañas hijas de la Fase 354). El padre («Sin sede») nunca recibe nada. Las dos comparten
  operación (`HLM`), token, tope del día, interruptor y lista de módulos.
- **Qué es de cada sede:** se decide por `skill_id`.
  - Castilla: 4032. Sede 33: 4316.
  - El nombre de cada `skill_id` sale de `skill_1` y queda en el mapa de la operación (`wolkvox_skills_vistas`).
  - También vale un nombre que empiece por el código.
  - Las demás skills quedan fuera, y el Historial dice cuántas.

| Pestaña de la sede | Fuente | Módulo | Qué entra |
|---|---|---|---|
| Tráfico de llamadas (Flujo) | `skill_1`, un día por consulta | `flujo` | Solo el skill de la sede. Espera = ASA de `skill_1` sin decimales; AHT desde `cdr_1`. Las filas de otras skills, como las cargas manuales, no se tocan |
| Tipificación de llamadas | `cdr_1` | `cdr` | **Solo las llamadas de entrada del skill de la sede, de todos los agentes** (decisión del usuario, 09/12; como ORLANT). La **salida no se asigna a ninguna sede** hasta que Edwin diga cómo |
| Tráfico de WhatsApp | `skill_1` (colas de WhatsApp) | `flujo` | **Colas vacías** (decisión del usuario, 09/12): no entra nada hasta que Edwin diga cuáles son |
| Tipificación de WhatsApp | `chat_1` | `whatsapp` | Sin colas, **no consulta**: el Historial dice «sin colas de WhatsApp definidas para la sede (pendiente de Edwin)» |
| Nivel de servicio de WhatsApp | `skill_10` | `whatsapp_nivel` | Igual: sin colas, no consulta |
| Salida y Total tráfico | se calculan solos | — | La salida de llamadas desde diciembre queda pendiente (ver §5) |

**Siguen manuales:** Agendamiento, Inasistencia, Demanda, Entidades, Calidad y todo lo que no está en la tabla.
**Nunca se piden:** `skill_7` (también rechazado en «Probar» para HLM), `encuesta`, `no_conectadas`,
`abandonadas` ni `ocupacion`.

**Datos sensibles:** teléfonos, datos del cliente o paciente y comentarios de `cdr_1`, `chat_1` y `skill_10` se
descartan en memoria, como en ORLANT y Aurora.

## 3. Desde qué fecha, a qué hora y cuántas consultas

- **Desde diciembre de 2026** (recomendado): noviembre y antes siguen manuales y nunca se tocan. Reemplazar
  noviembre por la API sería una decisión aparte, después de comparar (como Aurora §8).
- **Hora:** una corrida al día a las **7:00 (Colombia), con el día anterior completo**. Va después del ORLANT real y de
  la Aurora real, primero Castilla y después Sede 33, una consulta a la vez.
- **Reglas:**
  - 5 s entre consultas;
  - un festivo que Wolkvox rechaza («Validate dates entered») se salta;
  - **al primer 403 (o 401 o 429) se para** y no se vuelve a consultar ese día; también la otra sede, porque es el
    mismo token;
  - respaldo antes de reemplazar.
- **«Ejecutar ahora»** (solo el administrador completo, desde el panel de Wolkvox de cada sede): el mes en curso hasta
  ayer, o una tanda de días. Noviembre y antes no consultan nada.

| Carga | Consultas |
|---|---|
| Corrida diaria, solo llamadas (`flujo,cdr`) | **4 al día**: 2 por sede (`skill_1` + `cdr_1`) |
| Corrida diaria con WhatsApp, cuando haya colas | **8 al día**: 4 por sede (+ `chat_1` + `skill_10`) |
| Del 01/12 al día de encendido, por sede con «Ejecutar ahora» | 1 `skill_1` por día + 1 `cdr_1` por semana |

El tope es de **2.800 consultas al día por el token de HLM**, aparte de ORLANT, Aurora y MOBILIZE.

## 4. Orden para encender (cada paso, con OK del usuario)

1. **Deploy de este PR.** No cambia nada: sin `WOLKVOX_HLM_REAL_ACTIVO=1` no consulta ni deja rastro.
2. **El usuario sube el token y el servidor a SSM** (§1). `WOLKVOX_HLM_REAL_ACTIVO` queda en `0`.
3. ⛔ **Con OK:** «Diagnóstico de red» (sin token, 0 consultas) y **1 «Probar»** de `skill_1` de un día cerrado
   (1 consulta). Solo muestra nombres de campos y de skills, nunca valores. Sirve para:
   - confirmar que 4032 y 4316 aparecen;
   - ver los nombres de las colas de WhatsApp, para Edwin.
4. **Edwin define** las colas de WhatsApp de cada sede y la regla de la salida. Se agregan en
   `server/wolkvox-destinos.js` (`SEDES_HLM`), en un PR chico.
5. ⛔ **Con OK:**
   - `WOLKVOX_HLM_REAL_MODULOS=flujo,cdr` y `WOLKVOX_HLM_REAL_ACTIVO=1`;
   - «Ejecutar ahora» del 01/12 a ayer, una sede por vez;
   - comparar en solo lectura con la carga manual de diciembre (llamadas, contestadas, abandono, espera y AHT).
6. Al día siguiente a las 7:00, la primera corrida automática. Se revisa en el Historial.

**Prueba de un día, sin encender (decisión del usuario, 09/12/2026):**
- Antes del paso 5, «Ejecutar ahora» puede pedir UN día de este mes, hasta ayer, con `{"campana": <sede>,
  "modulo": "todos", "dia": "AAAA-MM-DD"}`.
- **No usa `WOLKVOX_HLM_REAL_ACTIVO`:** solo corre si `WOLKVOX_HLM_PRUEBA_DIA` en SSM trae ese mismo día (lo crea y lo
  borra el usuario). Con otro valor o sin el parámetro, responde 409 y no consulta.
- Son 2 consultas por sede (`skill_1` y `cdr_1`; sin colas, WhatsApp no consulta). Hay respaldo antes de reemplazar.
- Hay una espera de 10 minutos entre una sede y la otra.
- El programador de las 7:00 sigue apagado.

**Apagar en cualquier momento,** sin redesplegar:
`aws ssm put-parameter --name /inconexion/prod/WOLKVOX_HLM_REAL_ACTIVO --type String --value 0 --overwrite`.

## 5. Pendientes de Edwin (antes de encender `cdr` o WhatsApp)

- **Colas de WhatsApp de cada sede** (los `skill_id`). Hasta entonces, `whatsapp` y `whatsapp_nivel` no consultan.
- **Salida de llamadas:** `cdr_1` la trae sin skill, así que no se sabe de qué sede es.
  - Hasta que Edwin lo diga, la API no la escribe.
  - Ojo: `cdr` reemplaza la Tipificación de llamadas de los días que trae. Una salida cargada a mano en esos días se
    reemplazaría. Por eso, antes de encender `cdr`, hay que decidir con Edwin la salida de diciembre.
- **Espera:** confirmar que la «espera» de HLM es el ASA de `skill_1`, como en ORLANT y Aurora. Si no, se ajusta
  antes de encender.

## 6. Riesgos

| Riesgo | Cómo se cubre |
|---|---|
| 403 por ráfagas | 5 s entre consultas, parar al primer 403 (las dos sedes), una corrida al día, nada de `skill_7` |
| Mezclar sedes | Una sede, un destino; el `skill_id` decide; el padre nunca recibe; pruebas con Wolkvox falso |
| La IP aún no es permanente en el firewall | Si Wolkvox bloquea, «Diagnóstico de red» lo muestra; Jhojan la deja permanente |
| Algo sale mal con un día reemplazado | «Deshacer» en el Centro de cargas y `WOLKVOX_HLM_REAL_ACTIVO=0` |
