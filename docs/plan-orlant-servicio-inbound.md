# Plan: «Servicio Inbound» en el ORLANT nuevo (contención y recontacto en 24 h)

**Estado:** diagnóstico, sin construir (18/12/2026, pedido del usuario). Objetivo: mostrarlo el **21/12/2026**.
**Reglas de esta revisión:** solo lectura, sin `skill_7` y sin consultas nuevas a Wolkvox. Las cifras de ejemplo salen de
lo que ya está guardado en producción para ORLANT, noviembre de 2026 (lectura con la sesión del usuario, solo conteos).

## 1. Qué hay en el HTML de Edwin

Archivo de referencia: `Plataforma_Llamadas_Orlant.html`. Vive fuera del repo y trae datos reales; se revisó la copia
del 15/12 y solo se leyó su código.

- **No tiene una sección «Servicio Inbound».** No aparecen contención, autoservicio ni recontacto. Sus páginas son
  Tráfico Inbound, Tráfico Outbound, Agendas y Administrativo.
- **HistIVR** se usa solo en «Confirmación de citas (WhatsApp)», el bot de confirmaciones de salida. Columnas:
  `SESSION_ID`, `CHANNEL`, `RP_ID`, `DATE`, `CUSTOMER_*`, `CUSTOMER_QUERY`, `ROUTING_ANSWER`, `CONN_ID` y `BSUID`.
  De ahí guarda solo la fecha de la cita, el documento cifrado y si el paciente confirmó.
- **«24 h»** aparece solo en el TMO de WhatsApp: no cuentan los chats abiertos 24 h o más. No es recontacto.
- La ficha de fórmulas ya lo tenía fuera de la Entrega 1 (`docs/orlant/nuevo-dashboard/ficha-formulas.md`, sección 5):
  «Autoservicio IVR (9)», en pausa (F3), a la espera de cómo bajar el flujo del IVR.

## 2. Qué guardamos hoy de Wolkvox para ORLANT

| Reporte | Dónde queda | Qué sirve aquí | Qué NO trae |
|---|---|---|---|
| `skill_1` (Flujo) | `calidad_nivel_servicio_diario`: día, skill, recibidas, contestadas y NS 20 s | Llamadas que llegaron a la cola, contestadas y abandono en cola | Las que entraron al IVR y no pasaron a una cola |
| `cdr_1` (CDR) | `tipificaciones`: asesor, fecha, hora, duración, código y skill | Motivo de cada llamada atendida por un asesor | **Teléfono**: en ORLANT ni se lee (perfil `orlant`, `telefono: false`). Tampoco `conn_id` ni el cliente |
| `chat_1` (WhatsApp) | `trafico_whatsapp`, `whatsapp_tiempos`, `tipificaciones` (WHATSAPP) y `wolkvox_ocupacion_chats` | Chats por día y cola, primera respuesta y motivo | **Teléfono, nombre y correo del cliente**: se descartan en memoria (`WA_DESCARTADAS`) |
| `skill_10` | Nivel de servicio de WhatsApp | Tiempos de respuesta por cola | — |
| HistIVR | **No se guarda nada** | — | Toda la información del IVR o del bot |

Sin un identificador del cliente por contacto (ANI o teléfono) no se puede medir el recontacto. Sin el detalle del IVR
no se puede medir la contención.

## 3. Indicador por indicador

| Indicador | ¿Se puede hoy? | Con qué | Noviembre de 2026 (ejemplo) |
|---|---|---|---|
| **Contención del IVR** (resueltas en el IVR ÷ entradas al IVR) | **No** | Falta el reporte del IVR: cuántas llamadas entran y cuántas pasan a una cola. Candidato: `diagram_1`, «Detalle de llamadas de IVR» (columnas `ani`, `cod_opc_menu`, `dn_transfer`, `result`, `rp_id`, `rp_name`, `time`). Se probó una sola vez con la operación de MOBILIZE el 18/11 (72 filas) y **nunca con ORLANT**. Otra opción es el export manual del Manager | — |
| **Recontacto en 24 h** (mismo cliente que vuelve en ≤ 24 h) | **No** | Falta el identificador del cliente. Llamadas: el `cdr_1` que ya se descarga cada día trae `telephone`, pero ORLANT lo descarta. WhatsApp: `customer_phone` se descarta. **No hace falta una consulta nueva**: basta procesar el teléfono en memoria y guardar solo conteos. Pero cambia el manejo de datos sensibles y necesita autorización escrita. Además, para cruzar la medianoche hay que guardar 24 h una huella del número (ver pregunta 4) | — |
| Abandono en cola | **Sí** | `skill_1`: recibidas − contestadas | Ya está en Tráfico Inbound |
| Volumen informativo (aproximado) | **Sí, como aproximación** | Contactos de entrada tipificados `INFORMACION_*` ÷ contactos de entrada tipificados. Lo marca el asesor, no el IVR | Llamadas: 2.263 de 8.793 (25,7 %). WhatsApp: 864 de 7.649 (11,3 %) |
| Transferencias (aproximado) | **Sí, como aproximación** | Código `TRANSFERENCIA_AGENTE` (lo marca el asesor) | Llamadas: 956 (10,9 %). WhatsApp: 732 (9,6 %) |
| Mal enrutadas (aproximado) | **Sí, como aproximación** | `TELEFONO_EQUIVOCADO`, `LLAMADA_MUDA` y `PACIENTE_CUELGA_LA_LLAMADA` | Llamadas: 547 (6,2 %) |
| Uso del menú, abandono en el IVR y enrutamiento correcto | **No** | El mismo reporte del IVR que la contención (`cod_opc_menu`, `result` y `dn_transfer`) | — |
| Contención del bot de WhatsApp | **No** | HistIVR del punto de enrutamiento de entrada (`RP_ID` y `ROUTING_ANSWER`). Hoy no se guarda, y no se sabe si existe un bot de entrada (pregunta 5) | — |

Las cifras de ejemplo son contactos de entrada tipificados (`sentido=entrada`) de noviembre de 2026. No son llamadas
únicas ni incluyen las que no llegaron a un asesor.

## 4. Propuesta para el 21/12

1. **Mostrar ya, con lo que hay:** una sub-pestaña «Servicio Inbound» con abandono en cola, volumen informativo,
   transferencias y mal enrutadas. Las tres últimas llevan la etiqueta «aproximado, según la tipificación del asesor».
   No pide consultas ni autorizaciones nuevas.
2. **Contención y recontacto** se muestran como «Pendiente: falta el reporte del IVR» y «Pendiente: falta autorización
   para usar el teléfono». No se inventan ni se estiman.
3. **Después del 21/12**, con las respuestas de Jhojan y las autorizaciones escritas:
   - 1 sondeo de `diagram_1` de ORLANT, de un día cerrado, solo columnas y número de filas (como 10.10 de
     `docs/plan-api-wolkvox.md`);
   - si sirve, el módulo nuevo con su interruptor en SSM, como los demás.

**Autorizaciones que harían falta.** Hoy ninguna está dada, y CLAUDE.md (Fase N15) dice «otro reporte = autorización
nueva por escrito»:
- consultar `diagram_1` (u otro reporte del IVR) de `inconexion-orlant`;
- usar en memoria el teléfono de `cdr_1` y `chat_1` de ORLANT para el recontacto, y guardar 24 h una huella con sal (o
  solo conteos).

**Actualización 18/12/2026 (v1.379.0).** El usuario dio por escrito las dos autorizaciones (el recontacto, **solo
conteos**, sin huella). Hecho:
- sondeo de `diagram_1` del 17/12: 546 filas; campos `ani`, `cod_opc_menu`, `conn_id`, `customer_id`, `date`,
  `dn_transfer`, `result`, `rp_id`, `rp_name`, `time`. No se guardó nada. La contención sigue «Pendiente»: guardar o
  leer sus valores necesita la definición de Jhojan y otra autorización;
- recontacto en 24 h calculado con `cdr_1` (solo llamadas, solo conteos por día), oculto tras `BANDERAS.recontacto`;
- sección «Servicio Inbound» con informativo, transferencias y mal enrutadas (aproximados).

**Actualización 18/12/2026 (v1.380.0), definición de Jhojan:** contención y recontacto «No aplica»; mal enrutadas «No
disponible»; volumen informativo como conteo; abandono en IVR y enrutamiento correcto con el `result` de `diagram_1` (OK y
hang up sobre el total que entró al IVR); uso del menú con `cod_opc_menu`; transferencias, aproximadas por tipificación
hasta tener el reporte «Agentes › 13» por API (probable `agent_13`, sin sondear). `diagram_1` autorizado 1 vez al día
(solo conteos); el recontacto queda apagado.

**Actualización 21/12/2026 (v1.385.0), pedidos de Edwin:** solo llamadas, sin WhatsApp; salen contención, recontacto y mal
enrutadas. Quedan seis tarjetas, y cada una abre su gráfica por día o por mes. El uso del menú sale en %: por línea (Flujo, porque
ninguna opción del menú nombra Regímenes Especiales) y por opción (IVR). El IVR responde al filtro de línea por el nombre de la
opción: las que dicen GENERAL son de General (también «OPC-3-GENERAL-3P-…», que entra por ese menú) y las demás que dicen 3P, de
3P. OK y hang up por opción se guardan desde el 21/12. **Dato para Jhojan:** el IVR de diciembre trae 1.548 llamadas sin OK ni hang
up, casi las mismas que quedan con la opción «PULSE» (1.505). Falta que diga con qué nombre llega el «hang up».

**Actualización 21/12/2026 (v1.391.2), respuesta de Jhojan:** `result` trae «OK» y «hungup»; `dn_transfer` vacío = nunca pasó a un skill.
«Conocer sede» termina en el IVR a propósito y, en 3P, quien prefiere WhatsApp recibe el mensaje y el IVR cuelga: ninguna de las dos es
abandono. La opción de WhatsApp es `MENU-OPC-1-3P-AGENDAR CITAS POR WHATSAPP`; las de sede, las tres con «SEDE» o «SEDES» en el nombre
(`MENU-OPC-3-3P-CONOCER SEDE`, `OPC-3-GENERAL-3P-OPC-3-CONOCER SEDES` y `OPC-5-GENERAL-SEDES`).
- Abandono en IVR = hungup sin esas opciones ÷ llamadas al IVR.
- Enrutamiento correcto = con `dn_transfer` ÷ llamadas al IVR, sin «Conocer sede».

**Actualización 21/12/2026 (v1.391.3), dos dudas resueltas por Jhojan:** PULSE no es abandono (el cliente no alcanzó a elegir, o esa parte del
IVR no muestra la opción en el reporte), y la opción de WhatsApp de 3P nunca pasa a un asesor, a propósito.
- Abandono en IVR = hungup sin PULSE, sede ni WhatsApp de 3P ÷ llamadas al IVR **sin PULSE**. Sede y WhatsApp siguen en el denominador: se sabe
  que terminaron bien. De PULSE no se sabe; dejarlo abajo lo contaría como llamada sin abandono y daría un total (5,5 %) menor que el de
  cada línea (3P 6,6 % y General 7,5 %).
- Enrutamiento correcto = con `dn_transfer` ÷ llamadas al IVR, sin «Conocer sede» ni la opción de WhatsApp de 3P.

## 5. Preguntas para Jhojan

1. **Contención:** ¿cómo la definen? Por ejemplo: llamadas que terminan en el IVR sin pasar a una cola ÷ llamadas que
   entran al IVR. ¿Quien cuelga dentro del menú cuenta como contenida o como abandono del IVR?
2. **Reporte del IVR:** ¿qué reporte de Wolkvox trae las llamadas que entran al IVR de ORLANT? ¿Es «Detalle de llamadas
   de IVR» (`diagram_1`)? ¿Qué `RP_ID` o diagrama es el de entrada de ORLANT, y qué opciones del menú (`cod_opc_menu`)
   son autoservicio y cuáles transfieren a un asesor? ¿Nos puede pasar un export manual de un día para ver las columnas?
3. **Recontacto en 24 h:** ¿es el mismo número que vuelve a llamar dentro de las 24 h siguientes, por cualquier línea?
   ¿Se cuenta desde la llamada contestada, la abandonada o también la que se quedó en el IVR? ¿Llamada y WhatsApp juntos
   o por separado?
4. **Identificador del cliente:** ¿el ANI del IVR y el `TELEPHONE` del CDR traen el mismo formato (con o sin 57)?
   ¿WhatsApp usa el mismo número?
5. **Bot de WhatsApp de entrada:** ¿existe, además del de confirmaciones? ¿Qué valor de `ROUTING_ANSWER` en HistIVR
   indica que el chat pasó a un asesor?
6. **Corte y meta:** ¿qué periodo se muestra el 21/12 (noviembre, diciembre a la fecha) y hay una meta de contención y
   de recontacto?
