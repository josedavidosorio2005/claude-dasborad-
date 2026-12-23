> **Archivo cerrado (23/12/2026).** Así estaba `docs/pendientes.md` antes de rehacerlo. Lo que falta hoy está en [`pendientes.md`](../pendientes.md); este
> archivo no se actualiza.

# Pendientes (reorganizado Fase 124, 2026-10-06; reorganizado de nuevo en 3 bloques en la Fase 137, Parte D)

Un solo lugar para lo que falta, en 3 bloques: (1) esperando una
decisión tuya, (2) esperando una respuesta de Edwin, (3) técnico, sin
dueño (deuda técnica con costo/riesgo ya estimado, nadie tiene que
decidir nada, solo priorizar cuándo invertir el tiempo). Lo ya cerrado
no se deja aquí — queda en `docs/historico/progress-fases.md`. Cada
ítem tiene prioridad, cómo se cierra, y la fecha en que se anotó.

## Para el miércoles 23/12/2026 (actualizado el 22/12 al cierre)

~~**Malla del «Equipo Sistemas»**~~ — **hecha (v1.404.0, 23/12).** Falta que la persona encargada (cuenta 45) arme el primer grupo; la malla empieza vacía.

**#1293, el conteo de gestiones, abierto y sin mergear: espera a Edwin.** Por cada caso y cada mes cuenta una gestión, la última de ese mes, en la STA, Inasistencia y Ordenamiento 3P.
Cambia cifras que el cliente ya vio, así que Edwin debe aprobar la tabla de antes y después (la tiene el usuario, en el chat y en el relevo; aquí no va porque el repositorio es público).
Va con la versión que siga a la de `main`, y no se mergea hasta que el usuario confirme el OK de Edwin (el 23/12 aún no lo había dado). Si entra otro PR antes, hay que volver a traer `main` y
revisar que su versión siga siendo la mayor.

**Hecho el miércoles 23/12:** 1.404.0 (malla del «Equipo Sistemas»), 1.405.0 (Clínica Aurora, parte 2), 1.406.0 (los módulos en el menú de ORLANT nuevo), 1.407.0 (Clínica Aurora, parte 3), 1.408.0 (parte 4a) y 1.409.0 (parte 4b).

**Hecho el martes 22/12:** versiones 1.395.0 a 1.401.2, 1.403.0 (Clínica Aurora, parte 1) y 1.403.1 (botones de Codificación). La 1.403.1 (#1296) se mergeó a las 17:45 (histórico, partes 1 a 13). La 1.401.2 es el festivo del 13/07/2026 y del 12/07/2027 en las vacaciones de Talento
humano (#1292), comprobada en el archivo que se sirve.

**Hecho el lunes 21/12:**
- **IVR del ORLANT real encendido** (el usuario agregó `ivr` a `WOLKVOX_ORLANT_AUTO_MODULOS` en SSM, después de la corrida de
  las 7:00) y **backfill de diciembre** (OK escrito del usuario): un solo «Ejecutar ahora» a las 08:14 con `modulo: ivr`, 20
  consultas de `diagram_1` (del 1 al 20/12), 5 s entre consultas (decisión del usuario: «Ejecutar ahora» del mes en curso no
  acepta días sueltos), sin errores ni 403, nunca `skill_7`. Quedaron 26 de 2.800 consultas en el día.
- **Servicio Inbound, diciembre** (solo lectura, todas las líneas): ya no sale «—».

  | Indicador | Diciembre (al 20/12) |
  |---|---|
  | Número de llamadas | 5.301 |
  | Volumen informativo atendido por asesor | 1.429 (de 5.113 tipificadas) |
  | Tasa de transferencia (aprox.) | 11,0 % (564 de 5.113) |
  | Abandono en IVR | 7,0 % (391 de 5.587), con la definición de Jhojan y sin PULSE |
  | Enrutamiento correcto | 74,0 % (4.755 de 6.423) |
  | Uso del menú | ASIGNAR CITA 3P 26,3 %, AUDÍFONOS 22,2 %, PULSE 21,2 % (17 opciones, 7.092 llamadas) |

- **#1250 (v1.380.4), pendiente #4:** la cuenta «Pruebas» ya no cuenta en la Encuesta de MOBILIZE ni en Calidad de encuestas,
  **sin borrar filas** (filtro al leer). En producción quedaba 1 fila suya (diciembre, sin respuesta en la pregunta 1); la del
  26/10 ya no aparece con ese nombre. Antes → después: total 377 → 376, diciembre 97 → 96, asesores 6 → 5; FCR de diciembre
  73,3 % (22 de 30) igual; agosto a noviembre y Calidad de encuestas (2 pendientes, 52 resueltas) sin cambio.
- **#1251 (v1.381.0), pendiente #2:** botón «Wolkvox» en el ORLANT real para el administrador completo, sin «Ejecutar ahora»
  (decisión del usuario); «Probar» rechaza `skill_7` en ORLANT, y el estado no lo ofrece en ORLANT ni en HLM. Revisado en
  producción (solo GET): el estado de ORLANT no lista `skill_7`, el de MOBILIZE sí, y el JS servido trae el cambio.

- **Pedidos de Edwin del 21/12, hechos y revisados en producción** (solo lectura, 1920 a 320 px, sin desbordes ni errores):
  Servicio Inbound (#1259, v1.385.0), STA (#1261, v1.386.0), Agendas por mes (#1258, v1.384.0) y Equidad «Total» (#1257, v1.383.0).
- **SGSI:** D12 (#1253) y S8 sin manejadores en línea (#1254, #1255, #1256 y #1260).

- **CSP estricta obligatoria (S8): hecha el 21/12** (#1263, v1.387.0, OK del usuario el mismo día; reemplaza la revisión del 28/12).
  Producción recorrida solo leyendo, con 0 bloqueos. Si alguien reporta un botón que no responde: `GET /api/seguridad/csp-informe`,
  filas con `modo: obligatoria`; para revertir, `docs/infraestructura.md` › «CSP estricta».

- **Campañas nuevas por API (Gerencia, 21/12):** `docs/plan-campanas-api.md`. **Infondo y Clínica Bivett: encendidas el 21/12** (`flujo,cdr`) y con
  datos desde julio (Bivett, desde su primera llamada, el 30/07). Falta:
  1. Con Edwin: **las metas** de abandono y de nivel de servicio. Su tablero ya está (v1.393.0) y dice «Meta sin definir»; se escriben en su ficha
     (`ON_CAMPANAS`). También, si quiere otro indicador y el logo de cada una.
  2. Con Edwin: qué hacer con las llamadas de salida, que no se guardan (de julio al 20/12: 1.244 en Infondo y 141 en Bivett).
  3. Con Edwin: si las llamadas tipificadas «PRUEBA» de Infondo (3 en diciembre) se excluyen.
  4. Con Edwin: Bivett, 8 llamadas el festivo 8/12 y las 8 abandonadas. ¿Atienden festivos?
  5. Con Jhojan: confirmar que el permiso de firewall de Infondo es permanente (el de Bivett ya lo es).
  **Molano** (`wv0012`, v1.394.0): red y «Probar» hechos el 21/12; destino `molano_real` listo y **apagado**, solo la skill 4054. La prueba del
  18/12 se hizo el 21/12 (2 consultas): sin errores, pero **ese día no hubo ninguna llamada**, de entrada ni de salida, y no se guardó nada. Falta:
  1. Usuario: confirmar en Wolkvox que el 18/12 la «linea entrada» sale en 0, y elegir un día de diciembre que sí tenga llamadas.
  2. Con ese día en `WOLKVOX_MOLANO_PRUEBA_DIA` y su OK, repetir la prueba (2 consultas) y comparar. Después se borra el parámetro. Si casi todo le entra por
     WhatsApp, `flujo,cdr` traerá muy poco: conviene resolver antes el punto 3.
  3. Con Edwin: para qué es cada cola de WhatsApp (4044 y 4371) y si se guardan. Es una autorización aparte.
  Yepes y Sascha siguen esperando a Jhojan y a Edwin. **CARTERA no entra por ahora** (el usuario le pregunta a Edwin).
- **SGSI: S9, D10, D12, D14 y D15, los cinco cerrados.** El escaneo de la imagen de Docker (lo opcional de D14) está en `ci.yml` desde el
  #1267; solo avisa, no frena un PR.

- ~~18 vulnerabilidades altas en la imagen de Docker~~ — **cerrado el 21/12** (#1273, v1.391.1, OK del usuario): huellas nuevas en `server/Dockerfile`;
  el escaneo da 0 altas y 0 críticas.

**IVR de ORLANT: definición de Jhojan aplicada el 21/12** (#1274 y #1276, v1.391.3) y diciembre rehecho. Sus dos dudas quedaron cerradas ese día:
- ~~**PULSE**~~ no es abandono: sale del numerador y del denominador (no se sabe cómo terminó).
- ~~**WhatsApp de 3P en el enrutamiento**~~ sale también del denominador, como «Conocer sede».
- **Queda para Jhojan:** ¿la opción del menú que nombra General y 3P a la vez cuenta como General? Hoy cuenta así.
- Sigue abierta la otra pregunta: «total enrutadas» = el total que entró al IVR (hoy 7.092).
- **Transferencias** (`agent_13`) y **contención y recontacto** siguen como estaban (ver abajo).

**Martes 22/12 (pedido del usuario al cierre del 21/12):**
1. Revisar en el Historial la corrida de las 7:00: la primera automática de Infondo y de Bivett (`flujo,cdr`) y la primera del IVR de ORLANT
   (1 consulta de `diagram_1`). Las tres traen el 21/12. Molano está apagado: no debe salir.
2. **Inasistencia, Ordenamiento 3P y Gestión correo** con el HTML de Edwin (no entra al repo). **Hechos el 22/12 (v1.396.0 a v1.399.0), sin datos,
   con la vista del cliente (solo totales).** Falta:
   - Del supervisor: montar la primera base real de Inasistencia y de Ordenamiento 3P y habilitar a las asesoras, desde la ventana. En Gestión correo,
     activar a las asesoras y revisar las opciones de cada campo (la lista de entidades del HTML traía el nombre de una persona y no se incluyó).
     **El cliente empieza a ver cada módulo apenas tenga datos:** conviene revisar esa primera carga antes de avisarle.
   - ~~A la malla le falta un festivo~~ — **hecho (v1.401.1, 22/12):** Virgen de Chiquinquirá, 13/07/2026 y 12/07/2027 (`MALLA_FESTIVOS_DEMANDADOS`,
     `public/js/malla-logic.js`). Producción, solo lectura: ninguna de las 15 campañas tenía turnos esos dos días. Queda:
     - **La demanda contra la Ley 2578 de 2026** seguía sin fallo conocido el 22/12 (según la prensa, un fallo valdría de 2027 en adelante). Si la tumban, el administrador
       le da «Quitar» al 12/07/2027 en la Malla › «Festivos», y aparte se borra de Talento humano (`th-festivo-chiquinquira.js`). Si queda en firme, se pasa a la regla: con la lista de hoy, en 2028 no sale (sería el 10/07).
     - ~~Las vacaciones de Talento humano no traían este festivo~~ — **hecho (v1.401.2, 22/12, OK del usuario)**, por su generador. Las vacaciones ya registradas conservan sus días.
3. ~~**STA, el histórico de cargas**~~ — **hecho (v1.395.0, #1283, 22/12)**: tiene la columna «Reactivados».
4. **STA, los 131 de Terapias:** Edwin pidió que una carga reactive las autorizaciones retiradas, y ya funciona (v1.395.0, 22/12). Falta que el supervisor
   vuelva a cargar esa base: entran con su gestión y su asesora, y se puede revertir desde el historial de cargas.
5. Molano y lo de Jhojan, arriba.
6. **STA: ¿cuentan todas las gestiones de un caso, o solo la última?** (pregunta de Edwin, 22/12; él espera que cuenten todas). Hoy cuenta **solo la última**: al regresar un
   caso a disponibles y volverlo a codificar, o al gestionar un «Volver a llamar», la anterior deja de sumar. Es igual en Inasistencia y en Ordenamiento 3P, que aún no tienen
   datos. **No se cambió** (decisión del usuario). Si contaran todas:
   - **Cambian:** Gestionados y Efectividad, las gráficas por día y por mes, Codificación con sus servicios, y las gestiones por asesor, por servicio y por entidad. En los dos
     tableros, en «Gráficas» y Gestionados del supervisor y en lo que ve cada asesora de lo suyo.
   - **No cambian:** Pendientes en bandejas, Sin asignar y las gráficas de la base (servicio, entidad, estado y CUPS de los casos).
   - **Agendas:** con los datos de hoy no cambia, porque ninguna de las gestiones que se sumarían tiene cita. En adelante subiría si se regresa un caso que ya tenía cita, y esa
     cita contaría dos veces.
   - **Efectividad** (agendas ÷ gestiones): baja en todos los meses, porque solo se suman gestiones sin cita.
   - **Lo anterior se puede recalcular** desde septiembre de 2026: `sta_gestiones` tiene todas las de la plataforma y coincide con los casos (producción, 22/12, solo conteos). No
     está todo el histórico de septiembre a noviembre: de una autorización repetida en esos Excel solo entró la gestión más reciente, y para contar las otras hay que volver a leerlos.
   - **Para Edwin:** si cuentan todas; si un caso que se regresa para corregir un error cuenta dos veces; y desde qué mes, porque cambiaría cifras que el cliente ya vio. Las cifras,
     mes a mes, las tiene el usuario (no van aquí: el repositorio es público).
7. **Revisión visual de tableros:** los 11 fallos de Clínica Aurora, corregidos en todos los tableros de siempre (v1.400.0, 22/12). El usuario decide si se sigue con otro
   tablero.
8. **Piloto de Clínica Aurora al estilo del ORLANT nuevo:** la tabla de cada pestaña e indicador, y dónde queda en el nuevo, está en
   [`plan-aurora-nuevo.md`](../plan-aurora-nuevo.md), comprobada contra el código y producción (22/12, solo conteos). **El usuario dio el OK a la tabla (22/12), sin agrupar por año.**
   - **Parte 1, las llamadas (v1.403.0, #1294):** el usuario revisó las capturas y pidió mergearla (22/12). Siguen Agendas e Inasistencia; y el resto con lo común (Exportar, «Ver datos»,
     variación contra el mes anterior, mes parcial y «Actualizar datos»).
   - **Parte 2, WhatsApp y salida (v1.405.0, #1299, 23/12):** el usuario revisó las capturas y pidió mergearla. Las cifras cuadran con el tablero de siempre.
   - **Parte 3, Agendas e Inasistencia (v1.407.0, #1302, 23/12):** el usuario revisó las capturas y pidió mergearla. Las cifras cuadran con el tablero de siempre.
   - **Parte 4a, Total tráfico, Tipificación, Encuestas y Calidad (v1.408.0, 23/12):** hecha. Las cifras cuadran con el tablero de siempre, con datos inventados y con las filas de producción.
   - **Parte 4b, Errores, Gestión líneas internas y lo común (v1.409.0, 23/12):** hecha. Con ella están todas las secciones del tablero de siempre. Sigue solo para el administrador.
   - **Antes de abrirlo a otros roles:** la sección 6 del plan. Edwin ya respondió que el cliente SÍ puede leer las observaciones de Errores (23/12).
   - **Para Edwin:** los chats de Confirmaciones y Recordaciones suman en Total tráfico como entrada y otra vez como salida (la pregunta del 04/12, más abajo); si el nivel de
     servicio a 20 s de llamadas debe ser el promedio simple de los días (hoy) o ponderado por llamadas; y si la codificación «PRUEBA» debe salir en la Tipificación.

**Antes (lunes 21/12), pendientes de la entrega con Jhojan:**
   - **Revisar con Jhojan:** se tomó «total enrutadas» como el total que entró al IVR. Las 1.548 llamadas con
     otro resultado eran los «hungup» (cerrado el 21/12, v1.391.2).
   - **Transferencias:** el reporte «Agentes › 13» por API sería `agent_13` (sin verificar). Hasta tener OK escrito para
     1 sondeo, sigue la aproximación por tipificación.
   - **Contención y recontacto:** «No aplica» hasta que el usuario lo confirme con Jairo e Isabel. El recontacto en
     memoria quedó apagado (`recontactoCdr: false`).

**Próximos de código (pedido del usuario, 19/12; los demás puntos de la auditoría siguen en espera):**
- ~~**#4:** filtrar la cuenta «Pruebas» en la Encuesta de MOBILIZE~~ — **hecho (v1.380.4, #1250, 21/12)**.
- ~~**#2:** el botón «Wolkvox» en el ORLANT real para el administrador~~ — **hecho (v1.381.0, #1251, 21/12)**.

**Sigue igual:**
- **Malla del 21/12 y del 28/12: hecha el 18/12** (solo lectura, todas las campañas). Lo pendiente es de los líderes:
  - la semana del 28/12 no tiene grupos en ninguna campaña;
  - en la del 21/12 hay 8 grupos cortos de horas, casi todos por el jueves 24 sin turno;
  - 9 grupos de 34,5 h muestran «meta 42 h»;
  - hay campañas sin la Malla armada (Aurora, Bivett, los 2 consultorios y personas sueltas de INFONDO, CARTERA y
    MOBILIZE).
- **Reimportación del Excel demográfico:** la hace el usuario.
- **Observación de Errores de Aurora para el cliente:** en espera de Edwin (ver la auditoría, abajo).
- **Correos y SMS para el 23/12 con Isabel:** por definir con ella.
- **Monitoreo 1265 de HLM:** ¿se corrige el dato (escritura en producción)? Lo decide el usuario.

## Auditoría de funcionamiento del 17–18/12/2026: lo que falta (producción 1.375.1)

Revisados con clics y contra la base (copia local del 16/12, sin internet) los 5 clientes, Calidad, Malla, Talento humano, Inventario,
Tickets, permisos y el Historial de Wolkvox, en 5 áreas: (a) ORLANT y STA, (b) Aurora y HLM, (c) MOBILIZE y SURA, (d) Calidad, Malla,
Talento humano e Inventario, (e) Administración, permisos y Wolkvox. Lo arreglado está en la bitácora (v1.373.2 a v1.373.6 y v1.375.1).

**Revisado en producción (18/12):** la Tipificación de WhatsApp de la Aurora real del 16/12 sigue en 245 filas (arreglo #1225/#1226).

**Para decidir (el usuario):**

| # | Qué pasa | Dónde | Qué hay que decidir |
|---|---|---|---|
| 1 | ~~Aurora › Errores: la cuenta del cliente veía los nombres de las asesoras y de quien registró~~ | **Hecho (v1.378.1, PR #1237, 18/12):** al cliente le salen «Asesor N» e «InConexión». En producción («Ver como» el cliente): mismos 9 errores, 0 nombres reales | **En espera de Edwin (usuario, 18/12):** el cliente sigue leyendo la observación de cada error (diseño de Edwin, Fase 284; desde la Fase 347 puede traer documentos). ¿Se le oculta? |
| 2 | ~~El botón «Wolkvox» no sale en el ORLANT real, aunque el servidor lo permite~~ | **Hecho (v1.381.0, PR #1251, 21/12):** sale para el administrador completo, sin «Ejecutar ahora»; «Probar» sin `skill_7` | — |
| 3 | ~~La carga masiva de Calidad acepta monitoreos con ítems sin calificar; el formulario no~~ | **Hecho (v1.380.2, 19/12):** con una plantilla que exige el monitoreo completo, la carga se rechaza entera con la fila del Excel y el ítem | — |
| 4 | ~~MOBILIZE, Encuesta: 1 fila de la cuenta «Pruebas» del 14/12 (API) y 1 del 26/10 (Excel)~~ | **Hecho (v1.380.4, PR #1250, 21/12):** filtrada al leer (`server/encuestas.js`), sin borrar filas (decisión del usuario). Diciembre 97 → 96 | — |
| 5 | En ORLANT y Aurora, un chat que cierra al día siguiente no entra en ningún día de la carga diaria. ORLANT: 22 a 72 por día | `server/wolkvox-modulos.js` (`correrWhatsapp`) | ¿Se repasa el día anterior en cada corrida? Son 2 consultas de `chat_1` al día |
| 6 | HLM: de diciembre solo hay datos del 7 y desde el 10; faltan del 1 al 6, el 8 y el 9 | La consulta automática arrancó el 10/12 | ¿Se cargan a mano o con «Ejecutar ahora»? |
| 7 | Las versiones guardadas de SURA (30 días) no tienen pantalla para restaurar | `sura_versiones` | ¿Se hace? |
| 8 | HLM, Calidad: el monitoreo 1265 (09/12) tiene un nombre de asesor escrito en «ID/Llamada», y la cuenta del cliente lo ve en esa columna | **Validación hecha (v1.380.3, 19/12):** el campo ya no acepta letras, salvo en SASCHA FITNESS (decisión del usuario) | **Falta decidir:** ¿se corrige el dato del 1265 (escritura en producción)? |
| 9 | ~~El supervisor de Aurora y HLM (#56) tiene `supervisa_*` de Clínica Bivett y los 2 consultorios (CM2)~~ | **Descartado (usuario, 18/12):** es a propósito; esa supervisora supervisa esas 3 campañas. No se cambian sus permisos | — |
| 10 | Un supervisor de una sola sede de HLM no puede calificar: los monitoreos se califican en el padre | `server/calidad-sedes.js` (decisión del usuario, 17/12). Lectura del 18/12: hoy nadie tiene una sola sede | No es un error, es la regla del 17/12. Cambiarla solo si va a haber supervisores de una sola sede |
| 11 | ~~La réplica retirada de Aurora: rutas de datos respondían al administrador~~ | **Hecho (v1.378.3, PR #1239, 18/12):** `campaignAccess` y las demás funciones de acceso niegan una campaña retirada, también al administrador. En producción: antes 518 filas de WhatsApp, ahora 403 en todas; la Aurora real igual. Nada borrado | — |
| 12 | ~~Errores por API aceptaba una asesora que no está en la lista~~ | **Hecho (v1.378.2, PR #1238, 18/12):** crear, editar y «Guardar» exigen una asesora de la lista del desplegable. En producción: los 9 errores guardados tienen su asesora en la lista (se siguen editando) | — |

**Para Edwin:**

| # | Qué pasa | Dónde |
|---|---|---|
| 13 | Inventario: en Libres, Asignados, En reparación y Malos, y en su Excel y PDF, el código sale vacío en torres, monitores, teclados, mouse y diademas (en portátiles sale bien). En Malos también el serial de casi todos. Viene de su HTML | `public/gestion-humana/inventario-app.js` |
| 14 | SURA, diciembre: «Ventas por día» da 186 de cumplimiento y «Agentes» 164, porque una cuenta por fecha y la otra por la base del mes. ¿Cuál manda? | Televentas |
| 15 | MOBILIZE: Eficacia y FCR no cambian con el filtro de línea | `public/js/eficacia.js`, `public/js/encuesta.js` |
| 16 | La pestaña Calidad del tablero abre en la plantilla con más monitoreos, no en la nueva (Aurora y HLM Castilla abren en la vieja) | `public/js/calidad-panel.js:73` |
| 17 | Aurora, WhatsApp de diciembre: 0 abandonados en todos los días (noviembre tuvo 56). Es lo que responde Wolkvox | Confirmar con el reporte de Wolkvox |

**Sin probar:** el editor de permisos de usuario, el contenido de los PDF (solo se vio que abren), el tema oscuro a 768 px, y las sedes de
HLM en octubre y noviembre (la base no tiene datos de sede en esos meses).

## Talento humano, Indicadores de impacto (18/12/2026, v1.374.0)

- **Para Jairo (confirmar):** «Primer empleo formal» cuenta a quien tiene marcada «PRIMER EMPLEO» **o** «PRIMER EMPLEO FORMAL» en la base
  demográfica (18 + 24 = 42 de 81), porque el empleo en InConexión es formal (decisión del usuario, 18/12). Si solo debe contar «PRIMER
  EMPLEO FORMAL», se cambia la lista `impPrimer` de `IMPX_IMP` (`scripts/gestion-humana/th-importar-empleados.app.js`) y se reimporta.
- **Para el usuario:** reimportar la base demográfica en producción (Empleados › Importar Excel › «Ya existen» › marcar) para que se
  guarden cabeza de hogar y primer empleo. Hasta entonces solo sale «Con hijos».
- **Sin dato en la base:** régimen de salud de origen. Sale «Sin dato» hasta que se llene con 🌱 en cada empleado.

## Tickets abiertos: informe y borradores de respuesta (16/12/2026, esperan la decisión de Edwin)

Leídos el 16/12 a las 15:14 y revisados contra el código (v1.368.0). **Quedan tres abiertos: #7, #6 y #9, sin responder en
esta revisión. El #8 está hecho (v1.369.0), respondido y en «Resuelto»** (16/12, 16:18, autorizado por el usuario). Van en
orden de prioridad, sin nombres (el repositorio es público): el autor se ve en «Sugerencias / Tickets». Cada borrador se envía cuando Edwin decida; «[nombre]» se cambia al pegarlo.

| Ticket | Qué pide | Quién | ¿Viable? | Tamaño | Riesgo |
|---|---|---|---|---|---|
| #7 (10/12) | Corregir un monitoreo ya guardado | Supervisión de SURA | Sí | Chico (mediano si se guarda la versión anterior) | Medio |
| #8 (10/12) | Que el asesor vea el motivo y la causa de afectación | Supervisión de SURA | **Hecho y respondido (v1.369.0)** | — | — |
| #6 (25/11) | Baño de 10 min al día en los auxiliares | Supervisión de SURA | Depende de qué quiere decir | Chico a mediano (informativo) o grande (medirlo) | Bajo o medio |
| #9 (16/12) | Guardar el coaching mensual y sus compromisos | Supervisión, General | Sí, como módulo nuevo | Grande | Medio (datos de empleados) |

**Ya hecho (v1.368.1):** en SURA, editar un monitoreo revisa los mismos textos que crearlo. Era el paso previo a #7 y #8.

### #7: corregir un monitoreo guardado

- **Hoy:** no hay estado «cerrado»; quiere decir «guardado». Editan el administrador, Reportes de la campaña y el rol Calidad
  (solo lo que calificó): `puedeEditarMonitoreo`, `server/routes/calidad.js`. Un supervisor, aunque lo haya calificado, solo
  puede «Cambiar fecha» (Fase 337), y el aviso «Solo quien lo calificó…» lo confunde.
- **Propuesta:** la misma regla de Calidad para el supervisor que calificó, y el Historial con la nota de antes y la de después
  (hoy solo queda la nueva).
- **Riesgo:** cambia notas y metas de meses ya revisados; si el asesor ya lo había visto, no se entera.
- **Mientras tanto:** un administrador puede corregirlos por la pantalla (escritura en producción: necesita OK).
- **Preguntas para Edwin:** ¿edita solo quien calificó? ¿Hay plazo (por ejemplo, el mismo mes)? ¿Se le avisa al asesor? ¿Se
  guarda la versión anterior?
- **Borrador:** «Hola, [nombre], gracias por contarnos. Hoy, una vez guardado el monitoreo, desde tu usuario solo se puede
  cambiar la fecha; lo demás lo corrige el administrador o el rol Reportes. Vamos a revisar que puedas corregir los que tú
  calificaste, dejando registro de cada cambio. Mientras tanto, dinos cuáles son (asesor, fecha e ID de la llamada) y qué hay
  que corregir, y los revisamos.»

### #8: cerrado; queda una pregunta

- ¿El equipo de Calidad también debe ver la causa y el motivo escrito en «Detalle por mes»? Hoy no los ve; no se pidió.

### #6: baño de 10 minutos al día

- **Hoy:** SinCo no maneja auxiliares por tipo. La Malla solo tiene dos pausas activas y el almuerzo (`public/js/malla-logic.js`);
  «baño» no se puede agregar sin código. La puntualidad de SURA (archivo de Login/Logout) no trae auxiliares.
- **Lo más probable:** que se refiera a la Malla (las pausas se pidieron el 24/11 y el ticket es del 25/11). Hay que
  confirmarlo. Edwin ya respondió que se revisaría para todas las campañas.
- **Opciones:** informativo en la Malla y en «Mi malla» (sin migración, para todas las campañas), o medir el tiempo real: un
  reporte de Wolkvox con auxiliares por tipo y, si es por la API, una autorización nueva por escrito.
- **Preguntas para Edwin:** ¿informativo o medido? ¿10 minutos para todos o por campaña? ¿Se descuentan de las horas del día?
- **Borrador:** «Hola, [nombre]. Seguimos con la revisión que te comentamos. Para dejarlo bien, ¿nos confirmas qué necesitas?
  Puede ser que en la Malla y en «Mi malla» aparezca «Baño: 10 minutos al día», como hoy salen las pausas y el almuerzo, o que
  la plataforma mida cuánto tiempo estuvo cada asesor en ese auxiliar. Con tu respuesta lo definimos.»

### #9: coaching mensual por asesor

- **Hoy:** no existe nada parecido. El «Plan de acción» de Errores es por campaña, no por asesor, y lo ve el cliente: no sirve
  de base.
- **Propuesta:** módulo nuevo (tablas, pantalla del supervisor, sección en el Portal Asesor, permisos, pruebas y guía). Lo
  piden para «más adelante»; primero hay que diseñarlo.
- **Riesgo:** es información personal del empleado: nunca al cliente, y en el Historial solo conteos.
- **Preguntas para Edwin:** ¿formulario nuevo o subir el formato que ya usan? ¿Qué campos, y cómo se sigue cada compromiso?
  ¿Quién carga y quién ve? ¿El asesor confirma que lo leyó?
- **Borrador:** «Hola, [nombre], gracias por la sugerencia. Hoy SinCo no tiene un espacio para los coaching, y nos parece muy
  útil llevar el histórico de los compromisos de cada asesor. Vamos a definir cómo se cargarían, quién los vería y cómo sería el
  seguimiento mes a mes. Te contamos cuando tengamos la propuesta.»

## HLM, al 17/12/2026 (producción 1.370.1, revisado en solo lectura)

- **Encendido y corriendo solo.** El 17/12 a las 7:00 trajo el 16/12 sin errores: Flujo de las dos sedes y Tipificación de
  llamadas (239 en Castilla y 68 en Sede 33). Hace 2 consultas por sede.
- **Esperan a Edwin:**
  - la regla de la salida: ese día quedaron fuera 332 llamadas;
  - las colas de WhatsApp de cada sede: sin ellas, no se consulta WhatsApp;
  - confirmar que la espera es el ASA.
- ~~**Calidad no sale en Castilla ni en Sede 33**~~ — **hecho (v1.371.0, decisión del usuario del 17/12):** la pestaña sale
  también en cada sede, filtrada por la plantilla, sin mover datos. «Hospital La María» sigue mostrando todos (178 el 17/12:
  49 de noviembre y 129 de diciembre).
  - **Al crear una plantilla nueva de HLM, su nombre debe decir «Sede Castilla» o «Sede 33».** Si no lo dice, sus monitoreos
    salen solo en «Hospital La María».

## SURA, contactos de diciembre: la diferencia que hay que contarle a Edwin (17/12/2026)

- Según «Códigos» (el cuadro por asesor) son **10.543**; según la columna `contacto` del Excel, **10.556**.
- Las 13 de diferencia son registros **sin asesor**, todos «cliente no quiere volver a ser contactado». El cuadro es por asesor
  y no los puede contar; los demás coinciden uno a uno.

## Malla de turnos: «no deja hacer scroll ni salir» (reporte del 15/12/2026, reproducido con el rol Calidad)

- **Reporte (usuario, 15/12):** en producción, la Malla no deja hacer scroll y no deja salir del módulo.
- **Revisado el 15/12 (16:30–16:45), sin reproducirlo:**
  - **Producción** (sesión de administrador, solo lectura), escritorio y 375 px:
    - la Malla abre y hace scroll con la rueda y con el dedo (eventos táctiles reales), y se sale con su X;
    - el panel de un día se cierra con su X, con Esc y con clic fuera;
    - no queda encima ningún overlay, `<dialog>` ni `inert`, y el body no queda con el scroll bloqueado.
  - **Local** (supervisora de demo): Chromium y WebKit (el motor de Safari), escritorio y 375 px: igual.
- **Lo único raro, en el celular:** la X del módulo está arriba y se va con el contenido (1.405 px en producción). Al cerrar
  el panel de un día, el foco vuelve a la celda, la Malla queda desplazada y la X queda fuera de la pantalla: para salir hay que
  subir hasta arriba. Si en algún aparato el scroll falla, eso deja a la persona sin salida.
- **Falta, para reproducirlo:**
  - quién (rol);
  - qué aparato y navegador, sobre todo si es iPhone con Safari;
  - qué hizo antes: abrió un día, guardó, Esc…;
  - si se puede, un video o una captura.
- **Hecho (v1.363.1, 15/12):** en el celular la X del módulo queda fija arriba mientras se hace scroll.
- **Reproducido y arreglado (v1.363.2, 15/12):** con el rol **Calidad**, «Mi malla» abierta desde el módulo de Calidad quedaba
  bloqueada (ni scroll, ni X, ni Escape), en cualquier ancho y navegador.
- **Verificado en producción (16/12, 9:21, solo lectura, tras #1193 y #1194):** scroll, X, panel del día y «Mi malla» con
  el rol Calidad funcionan a 375 px y en escritorio. Detalle en `docs/historico/progress-fases.md`.
- **Hecho (v1.363.3, 16/12):** el aviso «Hay una versión nueva» (la otra causa posible) ya no tapa la X: va abajo de la
  pantalla y cada módulo termina encima de él.
- **Falta confirmar (usuario):** si quien lo reportó es una persona de Calidad.

## Calidad: plantillas nuevas de Aurora y HLM Castilla (importadas el 15/12/2026)

- **Hecho el 15/12 a las 14:18** (OK del usuario): versión 2 de Aurora (14 ítems, 6 críticos) y de HLM Castilla (15 ítems,
  5 críticos), las dos principales; Sede 33 no cambia. Decisión del usuario: en Aurora «Confirmación de la cita» es crítico y
  en Castilla entra «Frases de cortesía» (5 %). Los 230 monitoreos de antes siguen con su nota y su plantilla (comprobado
  uno por uno). Detalle en `docs/historico/progress-fases.md`.
- **Avisar a Edwin:** los monitoreos del formato viejo no se deben volver a subir por Excel: se calificarían con la
  plantilla nueva (la carga avisa los ítems que faltan desde la v1.361.2).
- **Regla de críticos (sin cambio):** cada crítico en NO baja 20 puntos en total (1 = 80, 2 = 60), igual que en las fórmulas
  de sus Excel. Solo cambiaría si Edwin quiere que valgan el 20 % de la nota.

## ORLANT nuevo, «Tráfico Outbound» (15/12/2026, v1.360.0)

- **Codificaciones sin clasificar (pregunta para Edwin):** con la clasificación de su HTML, en diciembre (el periodo que
  abre, datos al 14/12) quedan 13 llamadas de salida sin clasificar, en 6 codificaciones: PRUEBA (5), INFORMACION_SECRETARIA (4),
  ESCALAR_MICROAUDIOMETRIA, INFORMACION_RESULTADOSEXAMENS, SIN_AGENDA_CONTROL_Y_MONITOREO y SIN_AGENDA_OTOLOGIA_PRIMERA_VEZ
  (1 cada una). De julio a diciembre son 23 codificaciones en llamadas y 19 en WhatsApp (la grande: TIMEOUTCHAT, 557 chats de
  julio a noviembre). No entran en la contactabilidad hasta que alguien las clasifique como contestada o no contestada.
  Falta que Edwin diga dónde va cada una (y si PRUEBA se saca del todo).
- **Tiempos de WhatsApp de diciembre (1 al 10):** agosto a noviembre se llenaron el 15/12 (detalle en la bitácora). Del 1 al
  10 de diciembre se llenan cuando cierre el mes, con «Ejecutar ahora» (`ocupacion_whatsapp`, diciembre): 1 consulta.
- **No conectadas, timbre y resultado de días anteriores:** noviembre quedó completo el 15/12 (2.296, igual que el HTML).
  Agosto, septiembre y octubre también quedaron completos el 15/12, con timbre y resultado (2 tandas por mes): las cifras
  no cambiaron, salvo octubre (2.353 → 2.350: salen 3 llamadas de la cuenta de pruebas). Julio sigue sin timbre ni
  resultado: «Ejecutar ahora» de ORLANT va desde agosto y el backfill de julio solo llena pestañas vacías, así que pedirlo
  necesita autorización nueva. Del 1 al 15 de diciembre se piden cuando cierre el mes (la corrida de las 7:00 los guarda
  desde el 16/12).
- **Chats sin tipificar:** el lector del CDR los descarta (48 de 3.383 chats de salida en noviembre); el HTML los cuenta como
  contestados. Pasa igual en el ORLANT de siempre.
- **Intentos por registro y números distintos (esperando tu decisión):** el HTML los calcula con el teléfono, que aquí no
  se guarda. Se puede contar en memoria al recibir el CDR y guardar solo la cantidad por día, nunca el número.
- **«Codificaciones» se guarda en cada navegador**, como en el HTML: dos personas pueden ver contactabilidades distintas.
  Si Edwin quiere una sola clasificación para todos, hay que guardarla en el servidor y decidir quién la edita.
- **Tiempo de los chats de salida:** solo en los chats que se pudieron unir con su tipificación (la tarjeta dice cuántos).
- **Lo que el HTML marca pendiente o imposible no se muestra:** ocupación de salida, costo de transacción, conversión y
  confirmaciones.
- ~~**Caché del ORLANT nuevo en disco (sería 1.359.4):** el usuario decidió no hacerla por ahora (15/12).~~ **Hecha en la v1.371.2**
  (OK del usuario, 17/12; #1212). **Medido en producción justo después de un deploy (17/12, 11:24): la primera apertura pasó de
  10,0 s (15/12) a 0,7 s.** Meta de menos de 2 s cumplida; detalle en `docs/historico/progress-fases.md`.

## Estado al 15/12/2026, 11:10: ORLANT nuevo con caché (v1.359.2) y arranque sin bloquear (v1.359.3, medido)

- **En caliente:**
  - los datos tardan de 120 a 420 ms (antes, de 1,2 a 6,6 s);
  - el tablero queda listo en 443 a 512 ms;
  - el menú completo sale a los 122 ms.

  Detalle en `docs/historico/progress-fases.md`.
- **Justo después de un deploy** (10:06, deploy del #1181):
  - la primera apertura, en los primeros segundos del arranque, tardó 8,2 s. Mientras los datos se arman en el hilo
    principal, el servidor no atiende otras peticiones;
  - a los 10 s ya salía de la caché;
  - desde los 30 s, el tablero queda listo en 437 a 463 ms.

  **Causa:**
  - la caché vive en la memoria del proceso, así que el deploy la vacía;
  - el hilo aparte empieza a los 3 s y devuelve todas las consultas de todos los clientes juntas, al final;
  - hasta entonces, quien abra el tablero lo arma en el hilo principal.

  Propuesta del 15/12:
  1. ✅ **Que el arranque no bloquee: hecho en la v1.359.3** (OK del usuario, 15/12). El hilo aparte arma primero el
     ORLANT nuevo y lo entrega apenas lo tiene. Empieza a los 500 ms del arranque, o antes si alguien abre el tablero.
     La ruta espera ese resultado, con un tope de 30 s, en vez de armarlo en el hilo principal.
     - **Medido justo después del deploy (11:00):**
       - mientras tanto, el servidor atiende a los demás: la sonda de `/api/health` respondió en 109 ms;
       - **la primera apertura tardó 10,0 s, y la meta era menos de 2 s.** Justo después de un deploy, armar el tablero
         tardó 7,9 s en el hilo principal (1.359.2) y 9,7 s en el aparte (1.359.3). En local tarda 1,6 a 2,1 s, y en
         producción en caliente ~1 s. Lo más
         probable es que la base (211,5 MB, en un servidor de 913 MB) se lea del disco.

       Detalle en `docs/historico/progress-fases.md`.
     - **Queda (prioridad baja):** durante la espera de quietud después de una carga (15 s sin cambios de datos, porque
       una carga escribe en ráfagas), la ruta todavía lo arma en el hilo principal (~1 s en producción, en caliente).
  2. ✅ **Que la primera apertura después de un deploy baje de 2 s: hecho en la v1.371.2** (OK del usuario, 17/12;
     `server/orlant-nuevo-disco.js`). Además de lo propuesto, la copia lleva la versión del esquema de la base: una migración
     que rehace una tabla puede cambiar los datos sin subir `datos_version`. El primer deploy con esto todavía no tenía copia;
     sirve desde el siguiente: **706 ms** la primera apertura (17/12). Propuesta original: La respuesta tiene que estar lista sin leer la base:
     - cada vez que el hilo aparte la arma, el hilo principal la guarda en un archivo de la carpeta de datos, junto a la
       base (nunca en el repo; no hace falta respaldarlo, porque se vuelve a armar solo). Se escribe entera o nada
       (archivo temporal y cambio de nombre);
     - el archivo lleva la versión de los datos (`datos_version`) y una huella del código que arma la respuesta
       (`orlant-nuevo.js` y los módulos que usa). La huella reemplaza a la versión de la app, que cambia en casi todos los
       deploys y casi nunca dejaría reusarlo. La respuesta no depende del día (solo convierte fechas guardadas);
     - al arrancar, si las dos coinciden, se carga en la caché: una sola lectura de ~1,8 MB, menos de medio segundo aun
       con el disco frío. La primera apertura quedaría como en caliente (~0,5 s);
     - si cambiaron los datos o el código del tablero, todo sigue como ahora: el hilo lo arma (~10 s para el primero, sin
       frenar a nadie).
- **Lo que queda es red:**
  - unos 80 ms de ida y vuelta;
  - unos 290 ms para bajar 204 KB comprimidos (1.852 KB de JSON) cuando la conexión estuvo quieta. TCP vuelve a arrancar
    despacio y necesita unas 4 idas y vueltas.
- **Si se quiere bajar más** (prioridad baja: la meta de 0,5 s ya casi se cumple):
  1. **Achicar el JSON** (lo que más rinde; el usuario lo dejó aquí el 15/12, para más adelante). Con unos 100 KB comprimidos o menos se ahorra una ida y vuelta, unos 80 ms.
     Hay dos caminos: mandar menos (por ejemplo, el último mes primero) o una forma más compacta (columnas en vez de
     objetos). Requiere tocar el servidor y el navegador, con pruebas de «misma respuesta».
  2. **Precomprimir en la caché** (brotli alto, una vez por cambio de datos, en el hilo del precalentado). Ahorra comprimir
     en cada apertura, pero solo no alcanza para ganar una ida y vuelta: en local, la calidad 11 achica un 34 % y tarda
     ~3 s.
  3. **Ajustes de TCP del servidor** (que no vuelva a arrancar despacio tras un rato quieto, o una ventana inicial más
     grande). Es infraestructura: se consulta antes con el usuario.

## Estado al 09/12/2026, 16:20: HLM, ASA de Castilla vacío (v1.342.1, sale como v1.347.2)

- **Prueba del 07/12 hecha** (opción B, 4 consultas, 15:49 y 15:59). Sede 33 trajo todo; Castilla, el ASA vacío y por
  eso la espera vacía.
- **Diagnóstico:** v1.347.2 (antes v1.342.1) agrega a «Probar» la forma del ASA y del ATA, con los dígitos tapados. El usuario dio OK a
  1 «Probar» de `skill_1` del 07/12 en Castilla.
- **La salida** (428 llamadas del 07/12) no se guarda hasta que Edwin dé la regla.
- ~~**Falta:** poner `WOLKVOX_HLM_REAL_ACTIVO=1`~~ — **encendido: corre solo a las 7:00** (comprobado en el Historial el 16 y el
  17/12, ver «HLM, al 17/12/2026»). El `asa` con coma de miles ya se lee bien (v1.347.3).

## Estado al 09/12/2026, 14:40: HLM real por API (v1.340.0; encendido después, ver «HLM, al 17/12/2026»)

- **Hecho:**
  - el código de las dos sedes (`hlm_castilla` 4032 y `hlm_sede33` 4316), como la Aurora real;
  - SSM ya creado por el usuario: token, servidor `wv0063`, `ACTIVO=0` y `MODULOS=flujo,cdr,whatsapp,whatsapp_nivel`;
  - la IP del servidor ya está en el firewall de Wolkvox de HLM; falta que Jhojan la deje permanente.
- ~~**⛔ Esperan OK del usuario:** la primera consulta real y poner `WOLKVOX_HLM_REAL_ACTIVO=1`~~ — hechos.
- **Esperan a Edwin:**
  - las colas de WhatsApp de cada sede (sin ellas, `whatsapp` y `whatsapp_nivel` no consultan);
  - la regla de la salida de llamadas. Ojo: `cdr` reemplaza la Tipificación de llamadas de los días que trae;
  - confirmar que la espera de HLM es el ASA.
- **Detalle:** `docs/plan-hlm-real-api.md`.

## Estado al 09/12/2026, 12:10: malla del equipo de Calidad

- **#1117 (malla del equipo de Calidad):** mergeado a las 12:10.

- **Pedido de Edwin (09/12, urgente):** armar desde su cuenta la malla del equipo de Calidad, desde el 5 de diciembre,
  y que cada persona de Calidad vea la suya al entrar.
- **Cómo era:** la malla es por campaña. La editan el ADMIN y el SUPERVISOR de la campaña, la lee REPORTES, y sus
  integrantes son las asesoras (rol ASESOR) de la campaña. Las personas de Calidad no tenían malla ni «Mi malla».
- **Qué se agregó:**
  - **«Equipo Calidad»**, al final de la lista de campañas (solo para el administrador, que es el único que la ve y la
    edita). Sus integrantes son los usuarios activos con rol CALIDAD. Todo lo de la malla funciona igual: grupos,
    horarios, pausas, copiar semana, festivos, novedades y horario especial. Puntualidad no aplica.
  - **«Mi malla»** para el rol CALIDAD: un botón arriba en su módulo de Calidad (entran directo ahí) y una tarjeta en
    su inicio. Muestran su turno de esta semana y de la siguiente, como la asesora.
- **Sin tocar:** las mallas de las campañas, sus permisos y lo que ve la asesora.
- **Pruebas:** `malla-equipo-calidad-09dic.test.js` (6) y las 213 de la malla. Revisión local en Brave a 1440, 768 y
  375 px: 0 errores, sin desbordes.
- ⛔ **En producción no se creó ninguna persona ni turno:** los carga Edwin. Si algún analista de Calidad tiene otro
  rol (por ejemplo, SUPERVISOR), no aparece en el equipo: hay que decidir si se suma.

- **OK del usuario (09/12)** al § 3 punto 3: cuando la consulta de un panel falla, se ve «No se pudo cargar, intenta
  de nuevo» con un botón **Reintentar**, distinto del «Sin datos» real. No cambia datos ni números.
- **Dónde:**
  - Tráfico de Llamadas y de WhatsApp, Total tráfico y Agendas.
  - Ranking de asesores, Efectividad de citas e Inasistencia (por mes y por especialidad).
  - Tipificación, Llamadas y WhatsApp de salida, Llamadas únicas y Llamadas de salida.
  - Las listas de meses ya no guardan un fallo como «vacío»: Reintentar vuelve a preguntar.
  - Exportar a Excel: las 10 consultas que se tragaban el error dejan «No se pudo cargar» en su hoja.
- **Sin tocar:** las cargas previas del arranque del tablero (sus paneles muestran el aviso al dibujarse) y los
  `catch` que no son de lectura de datos (gráficas, preferencias, tema).
- **Pruebas:** `aviso-error-carga-09dic.test.js` (19), más una revisión local en Brave a 1440, 768 y 375 px: 0
  errores, sin desbordes, y Reintentar vuelve a cargar.

- **Decisión de Edwin (09/12):** una meta por campaña, igual para todos sus asesores: 85 %. El usuario eligió «Nota
  por asesor» y «Promedio contra meta»: cumple el asesor cuya nota promedio del mes llega a su meta.
  - **Antes:** «Cumplimiento individual» medía a los evaluadores (monitoreos hechos contra el cronograma de Admin ›
    Metas Calidad). Nadie lo programó, así que salía vacío en ORLANT, Mobilize, Aurora y SURA.
  - **Ahora:**
    - 85 % vive en el código (`server/calidad-meta-nota.js`): **no se escribió ninguna meta en producción**;
    - un administrador cambia la de una campaña o pone a mano la de un asesor (siempre gana) en Admin › Metas Calidad
      › «Meta de nota». Las dos quedan en tablas nuevas y vacías: `calidad_meta_nota_campana` y
      `calidad_meta_nota_asesor`;
    - los asesores nuevos toman la de su campaña.
  - **Calidad › Reportes:** torta de cuántos cumplen, barras por asesor con su meta y tabla de detalle. Con «Todos
    los meses» se ve el último mes con monitoreos. CALIDAD y SUPERVISOR lo ven sobre sus propios monitoreos.
  - **El cronograma de evaluadores no cambia:** sus tarjetas y su tabla salen solo si alguien lo programó.
  - **Pruebas:** `calidad-meta-nota-09dic.test.js` (6), con datos inventados (las 4 campañas dejan de salir vacías
    sin configurar nada; la del asesor gana; el cronograma existente no cambia; permisos y valores inválidos). También
    se verificó a mano en local, con una base nueva de datos inventados, a 1440, 768 y 375 px: 0 errores.
  - ⛔ **Cambiar la meta en producción** (de una campaña o de un asesor) lo hace un administrador desde la pantalla; yo
    no escribo metas en producción sin tu OK.

- **Edwin autorizó el 09/12** (por escrito del usuario) quitar el código de la réplica «MOBILIZE PRUEBAS API». La
  réplica ya se había borrado de producción en la Fase W10 (#978, 26–30/11).
  - **Salió:** las migraciones de la réplica en `server/db.js` (crear, W1, que solo usaban las pruebas; retirar, W9; y
    `borrarReplicaMobilizeApi`, W10, que revisaba en cada arranque si la fila seguía); `server/borrar-replica-mobilize.js`
    y `server/inventario-replica-mobilize.js`, con la ruta `GET /api/wolkvox/replica-mobilize/inventario`; el respaldo
    de Eficacia por `replicaDe` (solo servía a la réplica); y `puntualidad.guardarResumen` (login por la API, `agent_7`).
    `leerInterruptor` sin nombre ya no lee `WOLKVOX_AUTO_ACTIVO`: da «apagado».
  - **No se tocó:** el MOBILIZE real (00:05, 7:00 y 13:00, con `WOLKVOX_REAL_ACTIVO` y `WOLKVOX_REAL_MODULOS`), su
    panel de Wolkvox, la puntualidad por archivo de SURA, ni `replicaDe` (la siguen usando las réplicas de ORLANT y
    Aurora).
  - **Antes de quitarlo, en producción (solo lectura, Brave, 10:58):** el inventario dice que la réplica no existe:
    0 filas en sus tablas, 0 logins de agentes de la operación MOBILIZE, 0 asesoras y 0 usuarios con permiso. Quitar
    el borrado que corría en cada arranque no cambia nada.
  - **Lo que queda en la base, sin uso (no se borra nada):** las marcas de sus migraciones, las 176 filas del Historial
    que la nombran (son la auditoría), las corridas viejas de la réplica en el Historial de Wolkvox y el respaldo
    `antes-de-borrar/` del 26/11 en el disco de datos. Las tablas `wolkvox_login_diario` y `wolkvox_login_hasta` siguen
    porque las usa la puntualidad por archivo de SURA; las filas de MOBILIZE ya se habían borrado en la W10.
  - **SGSI, hallazgos bajos:**
    - **D10 y D14:** hechos el 17/12/2026 (2 workflows de un solo uso retirados; Dependabot semanal y `npm audit` en los PR). Las imágenes de
      Node y de Caddy se siguen actualizando a mano: Dependabot no las cubre.
    - **S8, segunda etapa:** hecha el 21/12/2026 (v1.382.0 a 1.382.2 y 1.385.1) y **obligatoria** desde ese
      día (v1.387.0). Cerrado.
    - **D12:** cerrado el 21/12/2026 (better-sqlite3 13, v1.381.1).
  - ✅ **Retención de los respaldos en S3: puesta en marcha por el usuario el 17/12** (comandos en `docs/infraestructura.md` › «Retención de
    los respaldos en S3»).
    - (a) y (b) 4 copias en `db-backups-mensual/` (septiembre a diciembre), las 4 iguales al original y con AES256.
    - (c) Regla activa: `db-backups/` 90 días, `db-backups-mensual/` 730 días y versiones ocultas 7 días. El bucket tiene versionado
      (`Enabled`). El primer día borra 1 archivo, el del 18/09, que ya tiene su copia mensual.
    - (d) Política `RespaldoMensualS3` creada; la simulación de IAM da `allowed` para `db-backups-mensual/`.
    - ⛔ **Falta revisar el 01/01/2027:** que «Salud del servidor» diga S3 OK y que exista la copia mensual de enero, la primera que sube la
      app. Es el respaldo de las 03:15 UTC, las 22:15 del 31/12 en Colombia.
  - **Variables de SSM (revisado el 17/12 con la lista real de 26 nombres que pasó el usuario).** `WOLKVOX_AUTO_ACTIVO`,
    `WOLKVOX_AUTO_MODULOS`, `WOLKVOX_LOGIN_ACTIVO`, `WOLKVOX_AGENTE_CLAVE_SHA256` y `WOLKVOX_AGENTE_IPS` ya no existen.
    - ✅ **Borradas por el usuario el 17/12** las 2 que sobraban, de la réplica retirada de Aurora: `WOLKVOX_AURORA_AUTO_ACTIVO` y
      `WOLKVOX_AURORA_AUTO_MODULOS`. Quedan 24.
      - El código todavía las nombra: solo el destino `aurora_replica` (`server/wolkvox-destinos.js`), que el programador revisa en
        cada franja (`correrReplicaInterna`, `server/wolkvox-auto.js`).
      - Sin ellas la réplica sigue apagada: solo corre con `1` exacto. Probado el 17/12 con el programador y un SSM de mentira: 0
        consultas, nada en el Historial y ningún error. La Aurora real usa otras (`WOLKVOX_AURORA_REAL_*`).
    - **Las 24 que quedan se usan; no borrar.** `WOLKVOX_REAL_ACTIVO` y `WOLKVOX_REAL_MODULOS` son del MOBILIZE real (00:05, 7:00 y
      13:00). `WOLKVOX_ORLANT_AUTO_*` son del ORLANT real, aunque digan «AUTO».
  - **«No se pudo cargar» no viene de la réplica:** el recorrido de solo lectura de las 10:59 (MOBILIZE con todas sus
    pestañas, su panel de Wolkvox, la Malla y el Centro de cargas) dio 0 avisos y 0 respuestas con error. El punto 3
    de § 3 (errores de la API que se ven como «sin datos») sigue esperando tu OK.
  - **Pruebas:** nueva `quitar-replica-mobilize-09dic.test.js` (6), incluida la del horario del MOBILIZE real (corre a
    las 00:05, 7:00 y 13:00, y no a las 00:04, 9:00, 12:59 ni 22:00). Las pruebas que usaban la réplica como campaña de
    ejemplo (W1, malla y puntualidad) la arman con un fixture neutro, solo en la base temporal. Suite del servidor:
    4.006 de 4.007 (1 omitida: SURA byte a byte).
  - **En producción:** mergeado a las 11:06 con `--match-head-commit` y desplegado a las 11:12 (`/api/health`:
    1.334.6). Revisado en solo lectura: el estado de Wolkvox de MOBILIZE sigue con 00:05, 7:00 y 13:00,
    `WOLKVOX_REAL_ACTIVO` y `WOLKVOX_REAL_MODULOS`, y su última corrida es la de las 07:01 (bien). **Falta:** ver en el
    Historial la corrida de las 13:00, la primera después del deploy.
- **Medición en producción** (Brave, solo lectura, 10:57; sesión iniciada a mano por el usuario; 0 escrituras):
  - **Gestión STA:** la lectura completa (primera apertura) pesa 8.282,7 KB de JSON, 378 KB por la red, con 423 ms de
    servidor y 851 ms en el navegador. La parcial (volver a abrir, 3 veces) pesa 7,9 KB, 2 KB por la red, con ~90 ms
    de servidor y ~160 ms en el navegador.
  - **ORLANT** (antes = 9:03; ahora = 10:57; ms del navegador · ms de servidor):

    | Pestaña | Fría antes | Fría ahora | Tibia antes | Tibia ahora |
    | --- | --- | --- | --- | --- |
    | Abrir el tablero | 974 · 295 | 835 · 178 | 914 · 165 | 1.323 · 706 |
    | Total tráfico | 1.747 · 1.703 | 269 · 224 | 127 · 83 | 259 · 220 |
    | Agendamiento | 1.522 · 1.394 | 468 · 315 | 119 · 82 | 145 · 97 |
    | Tipificación | 1.273 · 1.134 | 816 · 478 | 129 · 85 | 1.168 · 1.145 |
    | Salida | 1.249 · 1.116 | 1.018 · 763 | 113 · 83 | 232 · 200 |

  - En fría, las 4 pestañas bajaron. En tibia, Tipificación subió de 129 a 1.168 ms y abrir el tablero, de 914 a
    1.323 ms. A las 10:57 había usuarios trabajando. Sin confirmar la causa; puede ser que sus cambios vacíen la
    caché de datos. Volver a medir en otra hora antes de tocar nada.

## Estado al 09/12/2026, 10:10: Gestión STA con lectura parcial (producción 1.334.5)

- **#1112 (v1.334.5):** Gestión STA ya no descarga los ~7,1 MB de casos después de cada acción del supervisor; pide
  solo lo que cambió (`GET /api/orlant/sta/estado?desde=<rev>&epoca=<época>`).
  - Cada cambio de `sta_casos` y `sta_gestiones` lo anota un disparador en la tabla nueva `sta_cambios`: solo campaña,
    número de autorización y tipo de cambio, nunca datos del caso. Guarda los últimos 100.000 y no cuenta para
    `datos_version`.
  - Si no se puede leer por partes, devuelve el estado completo, como antes. Pasa con un `rev` inválido, futuro o ya
    podado, con otra `epoca` (otro arranque del servidor) o con más de 20.000 casos cambiados.
  - El HTML de Edwin no se toca: el cambio va en el generador (`scripts/orlant/generar-sta.js`) y en el envoltorio
    (`public/js/orlant-sta.js`). La vista de la asesora y la del cliente no cambian.
  - **Local** (7.000 casos inventados, 7,29 MB; tiempos de servidor, mediana):

    | Lectura del supervisor | Antes | Ahora |
    | --- | --- | --- |
    | Sin cambios | 7,29 MB · 237 ms | 0,00 MB · 12 ms |
    | Después de asignar 200 casos | 7,29 MB · 237 ms | 0,21 MB · 20 ms |
    | Primera apertura o después de un deploy | 7,29 MB | 7,29 MB (completa) |

  - Pruebas: `sta-estado-parcial-09dic.test.js` (7); suite del servidor 4.013 de 4.014 (1 omitida: SURA byte a byte,
    que necesita el HTML de Edwin).
  - Mergeado a las 9:52 con `--match-head-commit`; CI y deploy en verde; `/api/health` dice 1.334.5.
  - ~~**Falta:** medirlo en producción con Brave y en solo lectura~~ — **hecho a las 10:57** (ver la sección de
    arriba): completa 8,3 MB (378 KB por la red), parcial 7,9 KB (2 KB).

## Estado al 09/12/2026, 9:30: revisión del miércoles (producción 1.334.4)

- **Corridas de las 7:00** (Historial, solo lectura). ORLANT corre 6 módulos y la Aurora real 5; `lineas_internas` no
  hace consultas propias.
  - **08/12** (consulta el 07/12): ORLANT, 6 consultas; Aurora real, 4. Todas bien.
  - **09/12** (consulta el 08/12, festivo):
    - `cdr_1` saltó el día por «Validate dates entered» (regla N20), como en los otros festivos.
    - Quedaron como error, con 404: `cdr_5` y `skill_10` de ORLANT, y `skill_10` de Aurora.
    - **No se perdió nada.** El 08/12 no tuvo llamadas ni WhatsApp contestados, así que no hay que volver a consultar.
  - **Arreglo (#1109, v1.334.3).** El 404 de `cdr_5` o `skill_10` queda «ok», sin escribir nada y con la nota «día DD
    sin llamadas ni WhatsApp contestados (festivo o sin atención)…». Solo si se cumple todo esto:
    - es una corrida de un solo día;
    - el Flujo de ese día tiene llamadas y ninguna contestada;
    - el WhatsApp tampoco tiene contestados.

    En cualquier otro caso sigue siendo error: algo contestado, una tanda de varios días u otro reporte.
  - **MOBILIZE** (00:05, 7:00 y 13:00): bien. Su consulta incluye `skill_7` (Flujo por hora, autorización A24), como
    siempre. En esta revisión no se le pidió nada a Wolkvox a mano.
- **Precalentado en un hilo aparte (#1108, v1.334.2):** revisado con `/code-review high`, sin fallas que frenaran el
  merge. Se mergeó a las 8:11 con `--match-head-commit` y está desplegado.
  - **Falta (lo hace el usuario):** ver en CloudShell la línea «[precalentar] hilo aparte» del registro, con el comando
    de solo lectura que se pasó en el chat.
    - La medición ya lo respalda de forma indirecta: al abrir ORLANT, las rutas de opciones ya no esperan (máximo
      ~0,3 s; el 07/12 una sola tardaba 1,6 s).
  - **A tener en cuenta:** se repite después de **cualquier** cambio de datos, también al guardar un monitoreo de
    Calidad. Es lo previsto: unos segundos de un segundo hilo, sin bloquear a nadie.
  - **Nota de proceso:** `/code-review` revisó con un subagente de tipo `fork`. Lo lanza la propia herramienta, y
    `CLAUDE.md` lo prohíbe en este repo.
    - No cambió nada: se verificó con `git status` y el diff.
    - La próxima vez: revisar el diff sin esa herramienta, o pedir el OK antes.
- **Mediciones en producción.**
  - **Cómo se midió:** Brave a 1440 px, cuenta de administrador, solo lectura. Toda petición que no fuera GET quedaba
    bloqueada, y no salió ninguna.
  - **Fría** = primera apertura de la sesión. **Tibia** = cerrar y volver a abrir.

  | Abrir el tablero | 07/12 (1.334.1), fría / tibia | 09/12 8:18 (1.334.2), fría / tibia | 09/12 9:03 (1.334.4), fría / tibia |
  | --- | --- | --- | --- |
  | ORLANT | 3.535 / 894 ms | 1.028 / 877 ms | 974 / 914 ms |
  | Clínica Aurora | 1.645 / 1.039 ms | 997 / 863 ms | 1.071 / 894 ms |
  | MOBILIZE | — / 1.148 ms | 919 / 861 ms | 957 / 884 ms |
  | SURA | 3.049 / 1.605 ms | 2.453 / 1.488 ms | 2.064 / 1.129 ms |

  - **ORLANT:** la espera máxima del servidor al abrir bajó de 2.737 ms a unos 290 ms.
  - **SURA:** el trabajo del navegador (tareas largas) bajó de 800 a 316 ms en fría y de 667 a 279 ms en tibia.
  - Las dos mediciones del 09/12 se hicieron unos 2 minutos después de un deploy.
- **Cambios de pestaña de ORLANT, lentos en frío justo después de un deploy** (8:18 / 9:03):

  | Pestaña | 8:18 | 9:03 |
  | --- | --- | --- |
  | Total tráfico | 3.102 ms | 1.747 ms |
  | Agendamiento | 1.443 ms | 1.522 ms |
  | Tipificación | 811 ms | 1.273 ms |
  | Llamadas y WhatsApp de salida | 837 ms | 1.249 ms |
  | Gestión de la base STA | 2.069 ms | 661 ms |

  - El 07/12 tardaban menos de 460 ms, salvo Tipificación (958 ms) y STA (737 ms).
  - Las cuatro primeras están en la caché por usuario (`cache-datos.js`): cada persona las calcula una vez después de
    cada cambio de datos o deploy.
  - Ninguna de esas rutas cambió en estos PR. Lo más probable es el disco frío después de tres deploys seguidos.
  - **Propuesta, sin aplicar:** medirlas otra vez lejos de un deploy. Si siguen por encima de 1 s, abaratar esas
    consultas o precalentarlas también.
- **SURA (#1110, v1.334.4), por el generador:**
  - **Causas** (perfilador del navegador en producción, solo lectura):
    1. Se dibujaba todo dos veces al abrir: primero `cargar()` y enseguida `anio()` con el mismo año.
    2. Se creaba un formateador de números nuevo por cada número pintado (~110 ms).
    3. «Detalle de ventas» leía el filtro de campaña una vez por cada registro de la base inicial.
  - **Arreglo:**
    - `anio()` con el año ya dibujado solo pinta las metas;
    - un solo formateador de números;
    - el filtro de campaña se lee una vez.

    El HTML de Edwin no se toca: regenerado, el tablero sale igual byte a byte.
  - **No cambia nada de lo que se ve** (prueba local con 12 bases inventadas, 3,2 MB):
    - 13 de 13 fotos iguales a 1440, 768 y 375 px: al abrir, las 7 pestañas, «Base inicial», «Análisis inteligente»,
      el filtro de campaña y el cambio de año;
    - coinciden los valores de 137 selectores y casillas; el HTML solo difiere en el atributo `selected` de la opción
      que ya estaba elegida;
    - sin errores de consola;
    - apertura (mediana): de 724 a 467 ms.
  - **En producción** (9:05, solo lectura), a 1440, 768 y 375 px: las 7 pestañas con contenido, sin avisos de error,
    sin desborde horizontal y 0 errores de consola.
  - **Lo que sigue pesando son las bases, no la app.** En fría son 18 peticiones y 3.381 KB comprimidos (unos 13 MB de
    JSON):

    | Base | Meses | Tamaño |
    | --- | --- | --- |
    | Ventas | 10 | 1.891 KB |
    | Base inicial | 3 | 936 KB |
    | Estrategias | 3 | 554 KB |

    - Todas son de 2026, así que pedir solo el año elegido hoy no ahorra nada.
    - En tibia no se descargan (responden 304), pero se vuelven a pedir y a procesar.
  - **Propuestas, sin aplicar** (cada una en su PR, con la misma comparación de fotos):
    - (a) guardar en memoria las bases ya leídas mientras no cambien, para que la tibia no las vuelva a procesar;
    - (b) mandar solo las columnas que la app usa: es lo que más ahorra, pero hay que probar cada pantalla;
    - (c) pedir la base inicial y las estrategias solo cuando una pestaña las necesite.
- **Meses de Excel cargados antes del #1102** (fase 4: solo lectura en producción, 62 meses de ORLANT, MOBILIZE,
  Aurora y HLM; no se escribió nada):
  - **Agendas de ORLANT** (agosto a noviembre): todas las filas tienen hora y ninguna cae en domingo.
  - **Tipificación de llamadas:** se revisó qué parte de las llamadas seguidas de un mismo asesor se pisan en el
    tiempo. Da lo mismo en los meses del Excel que en los de la API, así que no hay huella de celdas corridas.

    | Campaña | Excel | API |
    | --- | --- | --- |
    | Aurora | 8,4–10,7 % | 8,3 % |
    | MOBILIZE | 0–4,7 % | 0–3,8 % |
    | ORLANT | — (todo de la API) | 15–17,4 % |
  - **Flujo:**
    - los ASA de 0,17–0,48 s son reales;
    - en HLM (agosto), los porcentajes de nivel de servicio son conteos exactos (por ejemplo, 1 de 150 = 0,67 %);
    - en ORLANT, CONFIRMACIONES no tiene AHT en ningún mes: es de ese skill, no de la falla.
  - **Sigue pendiente (bloque 2, Edwin):** el AHT de WhatsApp de Aurora (julio a noviembre) y de HLM (agosto) está
    vacío en todas las filas.
    - Primero, preguntarle a Edwin si sus archivos lo traen.
    - Recargar esas bases, si hiciera falta, necesita el OK del usuario.

## Estado al 07/12/2026, 17:40: primera apertura lenta de ORLANT y Aurora (producción 1.334.1)

- **Causa, medida en producción** (orden de llegada de las respuestas de la apertura fría de las 17:16; el servidor
  atiende de a una petición):
  - ORLANT: `/calidad/efectividad-agendamiento/opciones` ~1,6 s y `/calidad/salida/opciones` ~0,7 s; las otras 20
    rutas suman menos de 0,3 s.
  - Aurora: `salida/opciones` ~0,3 s, `/monitoreos` ~0,24 s y `tipificacion/meses` ~0,17 s.
  - En local, con la base demo, ninguna pasa de 11 ms: la demo no lo reproduce.
  - Todas son de la caché de **opciones**, que es común a todos los usuarios (no por usuario). Ya están en el
    precalentado de la Fase 294, pero ese solo corre al arrancar. Cualquier cambio de datos vacía la caché y la
    siguiente apertura las vuelve a calcular en el único hilo del servidor.
- **Arreglo: hecho el 09/12** (#1108, v1.334.2). El precalentado se repite después del arranque y de cada cambio de
  datos, en un hilo aparte. La apertura fría de ORLANT bajó de 3.535 a unos 1.000 ms (ver la sección del 09/12).

## Estado al 07/12/2026, tarde: rendimiento medido en producción (producción 1.334.1)

- **Medición en producción, solo lectura** (17:16–17:18, Brave a 1440 px, cuenta de administrador, sin recargar la
  página). Se bloqueó toda petición que no fuera GET y no salió ninguna. Fría = primera apertura en la sesión;
  tibia = cerrar y volver a abrir. La red sola ya pone unos 77 ms a cada petición.

  | # | Paso | Navegador | Peticiones / datos | Espera máxima del servidor | Por qué |
  | --- | --- | --- | --- | --- | --- |
  | 1 | ORLANT, abrir (fría) | 3.535 ms | 22 / 108 KB | 2.737 ms | Las 22 respuestas llegaron juntas, a ~2,7 s: el servidor (un solo hilo) calculó una por una las opciones y los datos, con la caché fría |
  | 2 | SURA, abrir (fría) | 3.049 ms | 18 / 3.381 KB | 530 ms | Descarga 3,4 MB de bases (octubre a diciembre) y el navegador pasa 1.350 ms procesándolas |
  | 3 | Clínica Aurora, abrir (fría) | 1.645 ms | 19 / 23 KB | 995 ms | Lo mismo que ORLANT, con ~0,9 s de servidor |
  | 4 | SURA, abrir (tibia) | 1.605 ms | 18 / 2 KB | 253 ms | Ya no descarga nada, pero el navegador sigue ocupado 803 ms |
  | 5 | MOBILIZE, abrir (tibia) | 1.148 ms | 12 / 14 KB | 86 ms | 313 ms de trabajo del navegador |

  - **Tibia:** ORLANT abre en 894 ms y Clínica Aurora en 1.039 ms.
  - **Cambios de pestaña más lentos (fría / tibia):**
    - ORLANT › Tipificación: 958 / 139 ms (514 ms en `/calidad/tipificacion/totales`);
    - SURA › Calidad: 754 / 704 ms;
    - ORLANT › Gestión de la base STA: 737 / 575 ms (490 ms en `/orlant/sta/estado`);
    - ORLANT › Tráfico de WhatsApp: 687 / 61 ms;
    - Clínica Aurora › Tipificación: 581 / 121 ms.
  - Los demás cambios de pestaña tardan menos de 460 ms. Las pestañas de SURA, sin Calidad, tardan menos de 35 ms.
- **Índices `(campana, id)` para «Última actualización»: NO vale la pena** (decisión pendiente del usuario).
  - **Corrección:** son 21 tablas, no 22. De las 24 fuentes, `agendas`, `tipificaciones` y `whatsapp_tiempos` ya tienen
    ese índice.
  - **Ganancia en producción:**
    - con 5 llamadas que se calculan (un parámetro distinto cada vez) y 5 repetidas que salen de la caché, la mediana
      fue 80 contra 77 ms (ORLANT), 80 contra 78 ms (Aurora) y 79 contra 77 ms (MOBILIZE);
    - la consulta cuesta unos **2–3 ms**, y eso es lo máximo que ahorraría el índice en cada apertura fría;
    - una sola llamada, la primera de ORLANT, tardó 182 ms (disco frío).
  - **Banco local** (base temporal con datos inventados; una tabla con 10.000, 50.000 y 200.000 filas):
    - la consulta de hoy: 0,4, 2,4 y 9,1 ms; con el índice, 0,005 ms;
    - crear el índice: 6, 30 y 191 ms; ocupa 0,2, 1,1 y 4,6 MB;
    - 5.000 filas nuevas pasan de ~21 a ~27,5 ms (~30 % más lento, desde 50.000 filas).
  - **Riesgo de la migración:** bajo, pero no nulo.
    - Toca las 21 tablas de datos al arrancar: unos segundos, y no se puede escribir mientras se crean.
    - La base y el respaldo crecen.
    - Las cargas grandes (Wolkvox, Excel) se vuelven un poco más lentas.
    - No borra datos y se deshace con `DROP INDEX`.
  - **Alternativa sin migración, si algún día hiciera falta:** reescribir la consulta con `MAX(id)`, que lee solo el
    índice que ya existe (−30 % en el banco).
- **Pendiente técnico, sin dueño:**
  - **Primera apertura de cada persona después de un cambio de datos o de un deploy.** Las opciones ya se precalientan
    (#1108, 09/12) y ORLANT abre en ~1 s. Quedan las rutas de la caché por usuario (Total tráfico, Agendamiento,
    Tipificación y Salida): ver la sección del 09/12.
  - **SURA.** El trabajo del navegador ya bajó (#1110, 09/12) y las respuestas sí viajan comprimidas. Quedan los
    3,4 MB de bases: las propuestas están en la sección del 09/12. Su app sale del generador
    (`scripts/sura/generar-televentas.js`), así que cualquier cambio va por ahí.
  - **STA:** sigue fuera, por decisión del usuario.

## Estado al 07/12/2026, cierre (producción 1.333.1)

- **ORLANT, ocupación de WhatsApp:** histórico cargado (agosto al 6 de diciembre) y tabla mensual ya enviada a Edwin.
- **Meses cargados con Excel** (la falla corregida en la v1.333.1): revisados, **sin daño**. No se recarga nada.
- **Falta preguntarle a Edwin** por el AHT de WhatsApp de Aurora y de Hospital La María (bloque 2).

## Estado al 05/12/2026, sábado (producción 1.327.13)

- **Día de deuda técnica, fallas y seguridad** (pedido del usuario): sin funciones nuevas ni datos de prueba, sin tocar
  SSM, las bases ni las consultas de Wolkvox.
  - Primero, un diagnóstico de solo lectura. Después, arreglos en lotes, uno a la vez, con CI en verde,
    `--match-head-commit` y deploy verificado en `/api/health`:
    - #1075 (1.327.6): la API responde `Cache-Control: no-store`, también en 401, 404 y 429;
    - #1076 (1.327.7): el reloj de la consulta automática ya no puede tumbar el servidor, y el AHT de ORLANT cuenta
      días reales;
    - #1077 (1.327.8): pruebas sin esperas reales (`test (24)` de unos 6 min a entre 3 min 20 s y 5 min),
      `express-rate-limit` 8.7.5 y `supertest` 7.3.2;
    - #1078 (solo pruebas): «hoy» con la hora de Colombia en 30 pruebas (de noche fallaban 68 de 182);
    - #1079 (1.327.9): el historial de Inventario filtra por el día de Colombia.
  - **Parte 2, pedida por el usuario el mismo día:**
    - #1081 (1.327.10), errores no capturados: un rechazo se anota con detalle y el servidor sigue; una excepción se
      anota y el proceso sale con código 1 para que Docker lo reinicie;
    - #1082 (1.327.11): `@aws-sdk` 3.1185;
    - #1083 (solo pruebas): `playwright` 1.65.2, con la imagen del job `pantallas` fijada al digest de `v1.65.2-noble`.
  - **Parte 3, cifrado, pedida por el usuario el mismo día:**
    - #1085 (1.327.12): el respaldo de la base se sube a S3 cifrado (AES256);
    - #1086 (1.327.13): bcrypt costo 12 (346 ms medidos en producción), con re-hash al iniciar sesión y tope de 72 bytes.
  - **Revisión de solo lectura del mismo día (11:20–11:55), sin mergear:** el TLS del sitio ya es poscuántico
    (X25519MLKEM768) y el tablero nuevo de ORLANT tiene lista de preguntas para Edwin el lunes 07/12 (entrega del
    09/12). Detalle en § 3, puntos 8 y 9.
  - Lo que no alcanzó, por prioridad: § 3, «Revisión de deuda técnica, fallas y seguridad del 05/12/2026».

## Estado al 04/12/2026, tarde (producción 1.327.1)

- **Mergeados el 04/12 por la tarde**, uno a la vez, con CI en verde, `--match-head-commit` y deploy verificado en
  `/api/health`:
  - #1065 (1.325.1), #1066 (1.326.0) y #1067 (1.327.0): pedidos de Edwin para la Aurora real;
  - #1068 (1.327.1): lentitud, puntos 1, 4 y 7.
- **Líneas internas de la Aurora real encendidas:** `lineas_internas` en SSM (lo puso el usuario) y la lista de 16 líneas
  guardada por la pantalla. Del 1 al 3/12, cargados con «Ejecutar ahora» (5 consultas).
  - Revisar la corrida del 05/12 a las 7:00, la primera automática con líneas internas, que trae el 4/12.
- **Para Edwin (líneas internas, 1 al 3/12):**
  - El CDR llamadas de las líneas sale todo de salida (143): ninguna llamada de entrada quedó a nombre de una línea.
    ¿Así es en Wolkvox, o las llamadas de entrada de las líneas llegan con otro nombre de agente?
  - Enfermería (4170): 4 chats recibidos y 0 contestados.
  - Solo 6 líneas tuvieron llamadas y 8 tuvieron chats. Con el mes completo se verá si alguna nunca aparece, por
    ejemplo porque en Wolkvox se escribe distinto.
- **Lentitud, pendiente:** el punto 2 del informe (Gestión STA) no se hizo, por decisión del usuario.
  `/api/orlant/sta/estado` sigue siendo la ruta más lenta: unos 350 ms de servidor y cerca de 7 MB sin comprimir en
  la vista del supervisor.

## Estado al 04/12/2026 (producción 1.325.0)

- **Mergeados el 04/12** (CI verde, `--match-head-commit`, uno a la vez con deploy verificado):
  - #1059, Aurora real con la API (1.324.0), apagada hasta que el usuario cree el SSM;
  - #1060, SURA › Tipificaciones en el celular (1.324.1).
- **Aurora real, decidido:**
  - corte en diciembre (noviembre y antes, manual);
  - lista propia de 6 agentes de Inconexión, guardada con OK del usuario.
- **Para Edwin:** el WhatsApp de salida de la Aurora real cuenta el código 0 + las colas 4062/4063 (507 del 01 al 03/12)
  y la réplica solo el código 0 (188). Esas colas también suman en el Tráfico de WhatsApp de entrada. ¿Cuál regla queda?
- **Técnico, hecho el 04/12 (#1063, 1.324.2):** el Historial de WhatsApp de Aurora ya no dice «-N de otros agentes
  fuera»; la cuenta incluye los chats de salida de la AU17. Solo el texto; los datos no cambian.
- **Calidad de ORLANT, hecho el 04/12 (sin código):** los 16 «Sin asesor» de septiembre corregidos y una asesora a
  Línea 3P (detalle en `docs/historico/progress-fases.md`).

## Estado al 03/12/2026, cierre (producción 1.323.0)

- **Mergeados el 03/12 por la tarde** (CI verde, `--match-head-commit`, uno a la vez con deploy verificado):
  - #1052 a #1055, la revisión técnica (1.322.2–1.322.5);
  - #1056, Fase E13 de Gestión STA (1.323.0).

## Estado al 30/11/2026 (producción 1.301.1)

- **Mergeados el 30/11** (CI verde, `--match-head-commit`):
  - #902, B1 de ORLANT (1.301.0). Las 4 preguntas a Edwin siguen en el bloque 2.
  - #995, Inventario en el celular (1.301.1).
  - #996, H-08 (solo docs).
- **Cerrados hoy en esta lista** (revisado contra el código y el CHANGELOG):
  - la contraseña temporal de CLIENTES_DASH (la cambió el usuario);
  - los 429 de Docker (los secretos de Docker Hub ya existen);
  - W10 y #966 (mergeados el 27/11 y el 25/11);
  - del pedido 8 del 23/11: la plantilla de la base STA, el filtro «Servicio» al asignar y la plataforma de Gestión
    humana y Sistemas;
  - las vistas extra del Panel del Inventario (GH5).
- **H-08:** A hecho, B bloqueado y C preparado (`docs/infraestructura.md`).
- **Gestión humana:** el rol GESTION_HUMANA está encendido (`GH_ROL_ACTIVO=1`) y tiene su primera cuenta. Talento
  humano aún no tiene empleados cargados.

## Estado al 26/11/2026 (producción 1.283.2)

## Estado al 25/11/2026, cierre de la tarde (producción 1.275.1)

- **Mergeados y desplegados el 25/11 en la tarde** (CI verde, `--match-head-commit`, `/api/health` comprobado):
  - #959, «Actualizar estado» del STA (1.270.0);
  - #960, usuarios de Gerencia con «Acceso a clientes», para Jairo (1.271.0);
  - #961, cédula y nombre en el Inventario (1.272.0);
  - #962, Equidad por mes (1.273.0);
  - #963, trazabilidad, filtro «Mes» e histórico del STA (1.274.0);
  - #964, la gestión del histórico de los disponibles con codificación cuenta (1.275.0);
  - #965, «Cargar histórico» hasta 8 MB (1.275.1).
- **Equidad profesionales:**
  - visible para la cuenta cliente de ORLANT (#950, OK de Edwin);
  - desde la 1.273.0 se carga por base y mes, con filtro «Mes» en el dashboard;
  - lo ya cargado quedó en el mes de sus citas, por migración.
- **Gestión STA de ORLANT:**
  - «Actualizar estado»: solo «En proceso» y «Sin contacto» se gestionan, el resto queda «Fuera de gestión»;
  - «Cambios de estado» dice quién hizo cada cambio;
  - «Gráficas» y «Gestionados» tienen filtro «Mes».
- **Histórico del STA cargado en producción** (OK del usuario, por la interfaz, con su sesión, en el orden noviembre → octubre → septiembre). Cada archivo cuadró con la revisión aprobada antes de confirmarlo.
  - La base quedó con **6.770 casos**:
    - 5.425 gestionados (septiembre 4.009, octubre 1.132, noviembre 284);
    - 1.102 disponibles sin asignar;
    - 243 asignados pendientes.
  - Las gestiones del histórico de casos disponibles que cuentan son **1.102** (noviembre 345, octubre 367, septiembre 390).
  - Septiembre primero dio 413 por tamaño, sin escribir nada; se cargó después de #965.
- **Jairo (Gerencia):**
  - el código está en producción desde la 1.271.0;
  - marcarle los clientes, Gerencia y Tickets se hace con la sesión del usuario;
  - **falta dejar anotada la verificación con «Ver como»**.
- **PR abiertos, sin mergear:**
  - ~~**#966** (1.276.0)~~: mergeado.
  - ~~**#902** (B1)~~: mergeado el 30/11 (v1.301.0).
- **Para revisar (bajo):** en una captura a 375 px del portal de la asesora, una gráfica de Calidad salió montada sobre «Mis codificaciones» del STA. Parece un efecto de la captura por elemento, pero no se ha confirmado a mano.
- **Sigue igual:**
  - WhatsApp de ORLANT por API (N3) apagado;
  - el buscador de autorización del STA más visible, para después;
  - esperan a Edwin: ~~#902~~ (mergeado el 30/11), el mapa de skills de ORLANT, los nombres de las 14 asesoras de SURA y la lista de entidades de Isa.

## Estado al 25/11/2026 (producción 1.269.0)

- **Lectura del 25/11** (solo lectura, solo conteos, sesión del administrador en un perfil aparte de Brave, borrado al terminar):
  - La consulta automática de Wolkvox de las **00:05** salió igual que la del 24/11: los **6 módulos bien** en la réplica y en el MOBILIZE real, sin errores y con respaldo. Los números de la réplica y del real son idénticos.
  - Noviembre (24/11 → 25/11): Flujo 23 → 24 días, 16 → 17 filas · Flujo por hora 58 → 61 · Tipificación 124 → 131 llamadas (salida 55 → 58, únicas 57 → 61) · Encuesta 78 → 83 · No conectadas 48 → 50 · Abandonadas 1 → 1.
  - La corrida de las 7:00 del 25/11 dio los mismos números. Cada corrida gasta unas 58 consultas (29 la réplica y 29 el real), lejos del tope de 2.800.
- **Mergeados y desplegados el 25/11** (con OK del usuario, de a uno): #953 y #954 (docs y prueba), #952 «Ver como» en el celular (1.267.2), #955 accesibilidad (1.267.3), #956 Historial ligero (1.267.4), #957 Equidad con el estilo de la plataforma (1.268.0) y #950 Equidad para el cliente (1.269.0).
- **PR abiertos, sin mergear:** ~~**#902** (B1, citas asignadas en Total tráfico): espera a Edwin.~~ Mergeado el 30/11.
- **Equidad profesionales:**
  - Las 3 bases reales están cargadas en producción (24/11). **No recargar.**
  - **Visible para la cuenta cliente de ORLANT desde el 25/11** (OK de Edwin). La opción se activó por la interfaz, con la sesión del usuario.
  - Se verificó con «Ver como»: la pestaña aparece justo después de «Gestión de la base STA», con 403 / 305 / 256 citas e índices de 44,7 / 39,6 / 53,7 %.
- **WhatsApp de ORLANT por API (N3):** sigue **apagado**. No se crea nada en SSM sin OK explícito.
- **Gestión STA, para después (pedido de Edwin, 25/11):** que el buscador de autorización se vea más (hoy está en «Gestionados», arriba de la tabla).
- **Esperan a Edwin:** ~~#902~~ (mergeado el 30/11), el mapa de skills de ORLANT, los nombres completos de las 14 asesoras de SURA con nombre estilo login y la lista de entidades de Isa (Equidad).

## Estado al 24/11/2026 (producción 1.260.0)

- **Hecho del 20 al 24/11** (detalle en `PROGRESS.md` y `docs/historico/progress-fases.md`):
  - **Gestión humana:**
    - «Talento humano» (la app de Edwin dentro de SinCo) guarda en la plataforma, también los soportes (GH1–GH3).
    - Salario y sede son obligatorios (GH6, v1.258.1, #928).
    - El Inventario de sistemas ve las «Novedades de Gestión Humana» (GH4).
    - El Inventario se ve como el diseño de Edwin (GH5, v1.258.0, #927).
    - La Gestión humana anterior (personal por campaña) se retiró (GH7, v1.259.0, #929). Respaldo antes del merge, fuera del repo: 0 registros. `GH_ROL_ACTIVO` sigue apagado.
  - **Verificado en producción el 24/11** (solo lectura, sesión del administrador, escrituras bloqueadas):
    - #927 (todas las vistas del Inventario), #928 (avisos de salario y sede) y #929 (tarjeta y menú fuera, `/gh/personal` 410, tablero 404).
    - Talento humano, el Inventario, Gerencia y los 8 tableros de clientes abren con 0 errores de consola.
    - Mobilize «Calidad de encuestas» (Fase 331): pestaña con 0 pendientes y 20 resueltas, sin teléfonos, aviso de las 16 sin ID; filtro «Origen» con 3 opciones; botón «Monitoreo» en las 4 preguntas de la Encuesta, el modal abre y cierra con Escape. Sin desborde a 1440 ni a 375 px.
  - **STA de ORLANT:** el filtro «Servicio» va en cascada (STA7) y hay «Descargar plantilla» (STA8). Ticket #3 de SURA (ID de agente automático en Calificar).
  - **Wolkvox:** el MOBILIZE real llena noviembre por la API (A29); el hueco de julio y las no conectadas (A30–A32); la réplica de ORLANT con la API (N6, apagada hasta el OK).
- **Mergeados el 24/11 con OK del usuario:** #932 (estos pendientes), #930 GH8 (v1.259.1) y #931 Fase M1, malla «casos especiales» A+B+C (v1.260.0).
- **Malla, festivos (Fase M1):** con «festivo = descanso» no cambió ningún número. Lectura en producción del 24/11: la réplica no tiene malla en semanas con festivo; SURA tiene malla en las semanas del 02/11 y el 16/11 (lunes), pero ningún grupo trabaja los lunes.
  **Al armar diciembre:** a los grupos de SURA que trabajen el **08/12** o el **25/12**, marcarles la fila «Festivos» (con su horario). Si no, ese día les sale descanso.
- **Esperan a Edwin:** ~~**#902** (ORLANT, citas asignadas en Total tráfico).~~ Mergeado el 30/11. ~~**N2** (rama local).~~ N2 está en producción desde la v1.264.0 (#941).
- **Mobilize, Calidad de encuestas sin ID desde noviembre (causa encontrada el 24/11, solo lectura):**
  - Desde el 21/11 la consulta automática reemplaza la Encuesta de noviembre del MOBILIZE real, y ese módulo guardaba las encuestas **sin CONN_ID**.
  - Por eso noviembre tiene 16 mal calificadas «sin ID» y 0 pendientes.
  - Los 5 monitoreos de noviembre que se calificaron con el archivo manual quedaron sin su encuesta: 25 monitoreos de origen «encuesta» contra 20 resueltas.
  - **Decisión del usuario (24/11, opción a):** el módulo de Encuesta del MOBILIZE real guarda el CONN_ID (solo el ID de la llamada; teléfono y comentarios se siguen descartando). Va en un PR aparte, que espera el OK del merge. **Hecho:** #933, en producción desde la v1.260.1 (24/11). Falta mirar en «Calidad de encuestas» que las encuestas de noviembre ya traen el ID.
- **Auditoría del 24/11, puntos de prioridad baja (solo anotados):**
  - ~~Talento humano: en el celular, las pestañas miden 41 px y los botones 35 px.~~ Arreglado en v1.267.1 (24/11) por su generador; el HTML de Edwin no se tocó.
  - ~~Botones chicos (`.btn-sm`) de la malla y el «Ver» del aviso de monitoreos nuevos del Portal Asesor (36×24 px).~~ Arreglado en v1.267.1 (24/11): 44 px en ≤768 px.
  - ~~En Talento humano, una novedad sin fecha de fin no sale como «ausente» en el Inventario.~~ Arreglado en v1.264.1 (24/11): cuenta como ausente desde su inicio, «sin fecha de regreso». El HTML de Edwin no se tocó.
  - ~~En modo demostración, la franja de aviso tapa parte del botón de cerrar del Inventario.~~ Arreglado en v1.264.1 (24/11), en las 13 ventanas de pantalla completa.
- **Pendiente, del usuario:**
  - **Docker Hub:** crear los 2 secretos de GitHub (`DOCKERHUB_USERNAME` y `DOCKERHUB_TOKEN`) para quitar los 429 de CI y deploy (24/11, en curso con el usuario, paso a paso). El token nunca va al chat ni al repo.
  - **SURA no tiene malla de turnos.** Sin turnos, la puntualidad no da a tiempo ni tarde: las asesoras salen en
    «con ingreso sin turno» y «Mi malla» dice «Todavía no tienes turno asignado». Hay que armar la malla de SURA
    (supervisor o administrador) o que Edwin diga los turnos.
  - **Wolkvox, reportes que faltan** (salida, abandonadas con detalle y WhatsApp):
    1. el usuario revisa en el Manager las pantallas sugeridas (CDR 1 y su filtro de salida, Campañas, el
       detalle de abandonadas y Chats 1 con su rango de fechas);
    2. después se proponen las consultas de prueba con un número exacto, y se espera su OK.
  - **MOBILIZE real por la API:** encendido (20/11). **Falta:** que el supervisor no suba archivos manuales de
    noviembre ni diciembre a MOBILIZE, y decidir los alias de MOBILIZE (2/2/1 nombres). Ver `docs/plan-api-wolkvox.md` §10.24.
  - **Para después (24/11, decisión del usuario):** H-08 (llave de AWS y sudo; estado al 30/11 en `docs/infraestructura.md`: A hecho, B bloqueado, C preparado), inventario de la cuenta AWS vieja y la política IAM, y las decisiones pequeñas del bloque 1.
  - **Pregunta para Edwin:** si quiere ver el nivel de servicio a 10 s y a 30 s (ya se guarda).
- **Inventario anterior:** retirado (Fase 383); las tablas se quedan. Opcional: quitar el rol INVENTARIO (sin usuarios) y el código de su ventana.
- **Malla fase 2 (puntualidad):** SURA por archivo funciona (falta su malla, ver arriba). MOBILIZE real necesita autorización
  nueva por escrito.
- **Esperando a Edwin:** Malla fase 3 (Portal Asesor ampliado). ~~N2 y #902~~ (en producción) — ver el bloque 2.
- **Plan B de Wolkvox (agente en la oficina):** B1 hecho (v1.206.0, endpoint apagado). Decidido (18/11): `skill_1` día a día.
- **Réplica completa con la API (pedido del 18/11):** Flujo, Flujo por hora, Tipificación de ingreso, Eficacia y únicas contestadas ya salen de la API (7/8 o mejor contra el manual); Encuesta 8/8. **Falta:** salida, abandonadas con detalle y WhatsApp. Detalle en `docs/plan-api-wolkvox.md` §10.9–10.10.

## 1. Esperando una decisión tuya

- **Usuario «test» y el STA de ORLANT** (pedido 4 de Edwin, 23/11/2026; lectura en producción autorizada
  por el usuario, solo lectura): el usuario «test» (id 39, activo) es **ASESOR de MOBILIZE**, no de ORLANT.
  Tiene **4 casos del STA, todos «gestionado», 0 pendientes**, pero no aparece en la lista de asesoras del STA
  (solo salen las de ORLANT, 20). O sea, gestionó esos casos cuando era de ORLANT y luego lo cambiaron de
  campaña. No se cambió nada. Falta que el usuario decida: dejarlo así, devolverlo a ORLANT o regresar esos
  4 casos a disponibles. Cualquier escritura en producción necesita su OK.

- **Apagar «Datos anteriores» de HLM cuando agosto esté repartido entre las sedes** (Fase 354b). Una
  migración nueva que pone `datosAnteriores.visible: false` en el padre: el botón desaparece y el
  tablero del padre vuelve a ser solo del administrador. Depende de que Edwin diga de qué sede es agosto.
- **ORLANT: 30 monitoreos de 3 nombres sin usuario ASESOR** (Fase 353, 13/11/2026). No se parecen a
  ningún usuario, de ningún rol ni campaña: nunca han tenido usuario. Uno tiene 8 (septiembre y octubre),
  otro 6 (septiembre y octubre) y otro 16 (solo septiembre). Sus monitoreos cuentan en Calidad, pero no
  llegan a ningún Portal Asesor. Si siguen en la campaña: se crea el usuario ASESOR de ORLANT y se enlazan
  en Calidad › Configuración › «Enlazar monitoreos a usuario». Si ya no están, no hay nada que hacer.
  Decide el usuario con Edwin. Los nombres se ven solo en la plataforma, nunca en el repo.

- **Usuario de Calidad para que Edwin pruebe** (Fase 253) — la cuenta de
  Edwin en producción es SUPERVISOR (ORLANT y MOBILIZE, sin "crear
  usuarios"): puede calificar desde su pantalla, pero no entra directo a
  Calificar ni ve "solo lo suyo" (eso es del rol CALIDAD), y no puede crear
  usuarios. Decidir si se le crea un usuario CALIDAD de prueba (Usuarios →
  Nuevo → rol CALIDAD → campaña MOBILIZE → plantilla de Mobilize) o se le
  cambia el rol. **No hay usuarios ASESOR activos**: el nombre del asesor se
  escribe a mano; para que el asesor vea "Mis resultados" hay que crearlo
  (rol ASESOR, campaña MOBILIZE, mismo nombre).
- **CALIDAD ve solo lo que califica** (Fase 254, pedido del 05/11) — aplicado
  a todo el rol CALIDAD (también ORLANT). El único usuario CALIDAD activo hoy
  deja de ver los monitoreos de otros evaluadores (los viejos sin id cuentan
  como suyos si el evaluador tiene su nombre). Si alguno necesita ver todo,
  se le da rol REPORTES o SUPERVISOR.
- **Enlace Encuesta NPS → Calidad** (Fase 257) — solo diseño en
  `docs/calidad-plan-edwin-nov.md`; se construye (N1–N3) con tu OK y las
  respuestas de Edwin.
- **Permiso "ver Calidad" para el cliente** (plan C8) — hoy cualquier usuario
  con el dashboard de Mobilize ve la pestaña Calidad (y desde la v1.130.0 el
  resultado por asesor, porque Mobilize permite nombres). Decidir si hace
  falta la casilla `ver_calidad`.

- **Salida conectada de Mobilize: filas "-" con "Cliente_no_contesta"**
  (Fase 191) — por el pedido, las conectadas de los meses con CDR son
  todas las filas con SKILL_NAME "-". Parte de esas filas están tipificadas
  "Cliente_no_contesta" (la regla de "no conectada" de Tipificación de
  Mobilize, Fase 174). Confirmar con Edwin si se dejan como conectadas o
  se descuentan.

- **Volver a subir la salida de agosto y septiembre de Mobilize** (Fase
  171) — se cargaron cuando el sistema dejaba una sola llamada por día y
  teléfono, así que les faltan filas. Octubre ya se recargó completo (85).
  Hace falta el archivo de Edwin de cada mes y tu OK.
- **Cuenta @admin compartida** (Fase 166, 23/10/2026) — los cambios del
  Centro de cargas (cargar, eliminar, deshacer) quedan en el Historial a
  nombre de "Administrador (@admin)", así que no se pueden atribuir a una
  persona (pasó con el "Eliminar" de octubre de WhatsApp por rangos de
  ORLANT, ya restaurado). Propuesta: usuarios con nombre para quien carga
  datos. No se aplica sin pedirlo.
- **Teléfono en los monitoreos de Calidad** (Fase 151) — todos los
  monitoreos guardan el teléfono del cliente final. Desde la v1.42.3 solo lo
  reciben los roles internos. Falta decidir con Edwin si se deja de pedir,
  se enmascara o se borran los ya guardados (borrar es destructivo:
  inventario, dry-run y "OK borrar").
- **Una cuenta SUPERVISOR que nunca ingresó** (creada el 29/09/2026) —
  decidir si se suspende.
- **Llave de AWS de la instancia y sudo del usuario de deploy** (Fase 151,
  H-08). Estado al 30/11/2026, detalle en `docs/infraestructura.md` («Seguridad de la instancia (H-08)»):
  - el tope de login está en producción (#936);
  - **A, permisos mínimos: hecho**;
  - **B, rotar la llave: bloqueado** hasta mover la segunda llave («Llamdas Televentas») al usuario
    `televentas-grabaciones` (falta saber dónde está configurada);
  - **C, sudo: preparado sin aplicar** (`docs/h08-parte-c-sudo.md`);
  - `inco-cli-migracion`: sin uso, se puede desactivar (lo decide el usuario).
- **Denominador del FCR por confirmar con Camila** (Fase 147, Parte C) —
  hoy la tarjeta usa la base "total" (todas las encuestas del mes, pedido de
  Edwin: 3 de 45 = 6,7 % en septiembre). La otra opción es "respondieron"
  (solo quienes contestaron la pregunta 3: 3 de 4 = 75 %). Se cambia con
  `fcrBase` en la config del panel de Flujo de Llamadas, sin código.
- **IP que queda permitida en el puerto 22 de Lightsail, por confirmar**
  (sigue igual en la última corrida revisada, la verificación de
  restauración del 16/10: al abrir el puerto para el runner, esa IP también
  queda en la lista) —
  al terminar el respaldo manual del 15/10/2026, el workflow dejó el puerto
  22 abierto solo para una IP, que parece ser la que ya estaba permitida
  antes. Confirmar a quién pertenece y si debe seguir ahí.
- **Nombres de asesor para el cliente en Llamadas Únicas y de Salida** —
  decidido el 2026-10-14 (Fase 147, "OK nombres para cliente"): el cliente
  de **Mobilize** ve y filtra por asesor en las dos mitades (lista cerrada
  `CAMPANAS_ASESOR_VISIBLE_CLIENTE`). El cliente de otra campaña no ve
  nombres de salida. Si se quiere abrir a otra campaña, se agrega a esa
  lista con OK.
- **Skill en Llamadas de salida** (Fase 147) — esperando a Edwin: el
  archivo de salida no trae un skill real (SKILL_ID dice "LLAMADAS DE
  SALIDA CONECTADAS/NO CONECTADAS"), así que hoy el filtro es por Tipo.
  Para filtrar por skill hace falta que Edwin mande el archivo de salida
  con una columna de skill. **Pendiente pedírselo a Edwin.**
- **Visibilidad de nombres de asesor para CLIENTES_DASH** — Prioridad
  ALTA. Desde la Fase 122, Agendas y Efectividad de Agendamiento
  muestran el nombre real del asesor a cualquier rol con acceso a
  ORLANT, incluido CLIENTES_DASH. Desde la Fase 130, Calidad también (el
  panel "Promedio de calidad por asesor" hereda el mismo filtro de
  acceso por campaña que el resto del dashboard, sin permiso nuevo).
  Cómo se cierra: decides si la cuenta del cliente debe seguir viendo
  esos nombres o si hay que redactarlos para ese rol. Anotado
  2026-10-06 (Fase 124), actualizado 2026-10-07 (Fase 130).
- **Exports reales (Excel) de Tipificación, Efectividad de Agendamiento,
  Efectividad de Citas y Agendas: abrir el archivo en Excel/LibreOffice
  de verdad** — Prioridad MEDIA. Un parser de ZIP/XML independiente
  (Fase 125) ya confirmó 3 de los 4 exports (formato válido, cifras
  correctas, sin PII, fórmulas neutralizadas en el archivo) — falta
  Efectividad de Citas y Tipificación de WhatsApp, y el único paso que
  sigue siendo manual en cualquier caso: abrirlo en la aplicación real
  (el parser confirma el contenido, no reemplaza esa revisión).
- **Export a Excel del panel "Promedio de calidad por asesor"** —
  Prioridad BAJA. Queda fuera del botón "Exportar" a propósito (una
  superficie de privacidad nueva que nadie pidió todavía). Cambio chico
  si lo pides (`_gdExportarCalidad`, `dashboard-generic.js`).
- **Flujo Mensual**: ¿se retira del todo (código + pestaña oculta) o se
  deja esperando? Prioridad BAJA. Anotado Fase 115, sigue sin decidirse.
- **Tráfico de Llamadas sin `campaignAccess` en la carga** (solo
  `canLoadData` genérico) — hallazgo de severidad BAJA, re-confirmado en
  la Fase 124. Es la única de las 7 familias de carga masiva sin ese
  control puntual — decisión explícita ya documentada (un archivo de
  Tráfico trae varias skills que pueden resolver a campañas distintas).
  Arreglarlo exige rediseñar ese modelo — **no se toca sin tu OK
  explícito**. Riesgo real hoy: bajo (desde la Fase 134 en producción
  solo ORLANT y MOBILIZE tienen datos; Clínica Aurora (Fase 153) y
  Hospital La María (Fase 160) existen sin datos y solo los ve el
  administrador).
- **Limitador de la API para tráfico SIN sesión — sigue por IP, no por
  usuario** — Prioridad BAJA/MEDIA. La Fase 130 (Parte 7) separó el
  limitador en 2 cupos: quien ya inició sesión cuenta por usuario (sin
  compartir cupo con compañeros de oficina); quien todavía no inició
  sesión sigue contando por IP. Eso resolvió el caso real que disparó la
  fase (una revisión administrativa agotando el cupo de toda una
  oficina) pero deja un caso más chico abierto (varias personas
  iniciando sesión casi al mismo tiempo desde la misma IP). 3 opciones
  anotadas en `docs/historico/progress-fases.md` (Fase 130) para cuando
  quieras cerrar esto también — ninguna aplicada todavía.
- **Inventario y respaldo de la cuenta AWS vieja** (ver SSM / consola) +
  **Política 1 de IAM pendiente** (`s3:ListBucket`+`s3:GetObject`
  acotado, bloquea la prueba real de restauración de backups) — ambos
  necesitan credenciales de AWS que solo tú tienes a mano, sin empezar.
- **Dependencias mayores congeladas** (`better-sqlite3` 13, `dotenv`
  18) — no se tocan sin que lo pidas explícitamente.

- **Textos sin tilde que arma el JavaScript** (Fase 146) — Prioridad BAJA.
  Los textos fijos de `public/index.html` ya llevan tilde (v1.37.0). Quedan
  los que arman los archivos `public/js/*.js` (títulos de tablas, avisos,
  encabezados de exportación). Varios son **encabezados de plantillas y
  exportaciones de Excel que Edwin ya usa** ("Campana", "Categoria",
  "Periodo", "Metrica"…), así que no se tocan sin acordarlo con él.

- **Mobilize, Calidad de encuestas:** verificada en producción el 24/11. Falta revisar por qué hay 20 resueltas y 25 monitoreos
  de origen «encuesta». Para ver la hora de las encuestas ya cargadas, el supervisor vuelve a subir agosto, septiembre y
  octubre de Encuesta.

## 2. Esperando una respuesta de Edwin

- **AHT de WhatsApp de Aurora (julio a noviembre) y de Hospital La María (agosto)** (07/12/2026). En la plataforma está vacío en
  todos esos meses. Puede que Wolkvox no lo diera o que el lector de Excel de antes lo perdiera (se corrigió en la v1.333.1).
  - **Preguntar:** ¿el reporte de WhatsApp de esos meses trae el AHT? Si lo trae, que mande los archivos.
  - No se recarga nada sin OK del usuario.

- **Gestión humana y Sistemas** (hechos el 07/12, v1.332.0): falta que Sistemas y Edwin los usen y digan si están como los querían.

- **Plan de acción de ORLANT — preguntas para el lunes 23/11** (anotado el 21/11/2026) — Prioridad ALTA (entregas 27/11 y 30/11).
  - **B1, Total tráfico: «Citas asignadas» y «Efectividad de agendamiento»** (en producción desde v1.301.0, PR #902, mergeado el 30/11 con autorización del usuario; las preguntas siguen abiertas). Hoy: citas asignadas = filas de Agendamiento del mes (Línea General + 3P, la misma base de la Efectividad de Citas); efectividad = citas ÷ interacciones atendidas y realizadas (llamadas y WhatsApp contestados de entrada + todas las salidas, igual que «Total contestados»). Un mes sin agendas cargadas sale «—» y no entra al %. Confirmar:
    1. ¿«Citas asignadas» son las agendas del aplicativo (fecha de solicitud), o las citas por fecha de la cita?
    2. ¿La salida suma completa en el denominador (cada salida cuenta como «realizada»), o solo las conectadas?
    3. ¿Reemplaza a la «Efectividad de Citas» actual (agendas ÷ contestados de entrada) o conviven las dos? Hoy dan números distintos porque esta suma la salida.
    4. ¿Las tarjetas van solo en Total tráfico o también en la exportación y el reporte PDF?
  - **B2, asistencia de citas con corte mensual:** espera el archivo y la definición de Edwin. Preguntar: qué archivo trae la asistencia (¿el mismo de Inasistencia o uno nuevo?), qué es «corte mensual» (mes de la cita o de la solicitud) y la fórmula (asistidas ÷ citas del mes).
  - **B3, filtro Total / Línea General / 3P / Llamadas / WhatsApp en esas tarjetas:** lo que hay hoy:
    - **Citas:** traen General / 3P, pero no el canal (Agendamiento no dice si la cita salió de una llamada o de un WhatsApp).
    - **Salida:** viene repartida por línea y por canal.
    - **Entrada:** Tráfico de Llamadas y de WhatsApp vienen por skill o cola, sin línea.

    Preguntar:
    - ¿Cómo se sabe la línea de la entrada (¿qué skills o colas son 3P?)?
    - ¿Cómo se sabe el canal de una cita?
    - Si no se puede, ¿el filtro aplica solo donde exista el dato (por ejemplo, «Llamadas» y «WhatsApp» solo en el denominador)?
  - **Equidad (30/11):** pasar a SinCo el HTML de Equidad de Isa, con carga semanal de su Excel. Pedir:
    - el HTML y 1–2 semanas de su Excel (sin datos de pacientes, o se dejan fuera del repo como los demás);
    - quién lo carga y quién lo ve (¿el cliente de ORLANT también?);
    - si una semana reemplaza a la anterior o se acumula;
    - qué hace hoy el HTML (cálculos y gráficas) que deba quedar igual.

  Cómo se cierra: respuestas de Edwin, y entonces se ajusta B1 antes de mergear y se arman B2, B3 y Equidad.
- **Pedidos de Edwin del 23/11/2026 que solo se anotan** (pedido 8 de esa reunión). **Actualización del 30/11: los 3 están hechos.**
  - ~~**Plantilla de la base STA:**~~ **Hecho:** «Descargar plantilla» en Gestión STA › Cargar base (y otra para «Actualizar estado»). Texto original: un archivo de ejemplo para descargar desde Gestión STA, con las columnas
    que espera la carga. La única obligatoria hoy es `Numero Autorizacion` (`server/orlant-sta.js`, `cargar`);
    las que usan las gráficas son `Entidad`, `Servicio`, `Estado`, `Descripcion Cups`, `Fecha Ingreso Sta`,
    `Fecha Autorizacion` y `Fecha Expiracion`. Falta que Edwin confirme qué columnas lleva la plantilla y en
    qué orden, y si trae filas de ejemplo (inventadas, nunca reales).
  - ~~**Filtro «Servicio» en la asignación del STA:**~~ **Hecho:** está en «Agentes y asignación» (y se corrigió para que muestre solo los servicios de la entidad elegida, ver CHANGELOG). Texto original: al asignar casos, poder elegir solo los de uno o varios
    servicios (columna `Servicio` de la base). Falta que Edwin diga si se combina con los filtros que ya hay
    y si aplica también a «Devolver» y «Pasar».
  - ~~**Plataforma de Gestión humana y Sistemas:**~~ **Hecho:** llegó el HTML y se hizo por fases: Talento humano (GH1–GH8) e Inventario de sistemas (INV1–INV7). Texto original: Edwin va a mandar un HTML con la idea. Se espera el
    archivo; no se empieza nada hasta tenerlo. Cuando llegue: se revisa fuera del repo (puede traer datos
    reales) y se propone por fases, como se hizo con el Inventario.
  Cómo se cierra cada uno: respuesta de Edwin → fase propia con su PR.

- **Malla de turnos, fase 3: Portal Asesor ampliado** (17/11/2026). Falta que Edwin diga **qué indicadores**
  ve la asesora (por ejemplo llamadas y WhatsApp contestados, agendas, efectividad, calificación de Calidad)
  y **de qué campañas**. Los datos ya están cargados en la plataforma; la asesora se une a su nombre de
  agente por nombre exacto o por los alias que ya existen.

- **Módulo de Calidad: tres listas que crecen sin paginar** (Fase 338, 11/11) — Calidad › Monitoreos
  (ORLANT: 194 filas al 13/11 y creciendo con los monitoreos de noviembre), Calidad › Detalle por mes y «Resueltas» de Calidad de encuestas muestran
  todas las filas. En el dashboard, «Llamadas con fallas» ya va de a 10 con «Ver más / Ver menos»
  (v1.174.0). Preguntar a Edwin si quiere lo mismo en esas tres; por ahora no se cambian.

- **Nombres de otros skills de WhatsApp sin nombre** (Fase 275, 06/11) — en
  Aurora quedan «Skill 4166» y «Skill 4169» (2 y 1 chats); en ORLANT,
  «Skill 4070», «4308», «4323», «4345» y «4346» (ORLANT no se tocó a
  propósito). Si Edwin da sus nombres, se agregan a
  `TIPIFICACION_NOMBRES_SKILL_CLIENTE` (`public/js/tipificacion-logic.js`):
  solo cambia el texto, nunca los conteos.

- **Mobilize: el único monitoreo se calificó con la plantilla vieja** (Fase 274,
  corregido en la Fase 276, 06/11, solo lectura en producción) — la plantilla
  **principal y activa** es «Mobilize 2026 ajustada» (id 9, 14 ítems, 5
  críticos), **idéntica** a `plantilla-mobilize.json` en texto, orden, pesos y
  críticos; al calificar uno nuevo salen esos 14 ítems. El único monitoreo
  calificado (id 191, 05/11, 50 %) se hizo con la plantilla anterior
  «MOBILIZE» (id 8, 10 ítems, hoy inactiva), por eso Calidad › Ítems más
  afectados muestra 10 ítems para ese mes. No hay que importar nada. Cómo se
  cierra: Edwin decide si ese monitoreo se deja así o se vuelve a calificar con
  la plantilla nueva (borrarlo/editarlo es escritura en producción: con tu OK).
- **Archivos que faltan subir en Aurora y HLM** (Fases 272, 06/11) — todo va
  por Cargar Datos → cliente: (1) «Tipificación de Llamadas»: el CDR de
  llamadas de Wolkvox (HistCDR); (2) «Tipificación de WhatsApp»: el CDR de
  WhatsApp (HistChat); (3) «WhatsApp tiempos de respuesta»: Wolkvox > Reportes
  > Skills & Servicios > 10. Detalle de llamadas contestadas (colas WHATSAPP).
  Con (1) y (2) aparecen solas las pestañas Tipificación y «Llamadas y WhatsApp
  de salida»; con (3), el Nivel de servicio por rangos.

- **Datos de Aurora y Hospital La María para la entrega del 09/11** (Fase 267,
  revisión en solo lectura del 05/11) — Aurora solo tiene **octubre** (tráfico
  de llamadas y WhatsApp, Total tráfico y Agendas por usuaria); HLM solo
  **agosto** (tráfico; última carga 22/10). Sin Tipificación ni Salida en
  ninguno de los dos (pestañas ocultas), y Calidad sigue oculta hasta el primer
  monitoreo (las plantillas ya están). Falta: tráfico de sep/oct de HLM, los
  CDR (HistCDR/HistChat) de ambos si Edwin quiere Tipificación, y el logo de
  cada clínica si quiere verlo en el encabezado (hoy solo sale el de InConexion).

- **Calidad de Aurora y Hospital La María** (Fases 262–264, 05/11) — Prioridad
  ALTA (entrega 09/11). Las 3 plantillas están importadas en producción
  (Aurora principal; HLM: Sede Castilla principal y Sede 33 activa). Confirmar:
  (1) ¿cuál sede de HLM es la principal? (hoy Castilla); (2) los campos son los
  de ORLANT (asesor, fecha, ID llamada, teléfono, codificación, evaluador,
  observaciones): ¿quiere también "ID de agente" y "Motivo de afectación"
  como en su HTML?; (3) Sede 33: sus 3 críticos pesan 20, así que fallarlos
  cuesta lo mismo que un ítem normal (solo cambia la alerta): ¿así está bien?;
  (4) listas de codificación de Aurora y HLM (hoy texto libre); (5) quién
  califica: hay que crear los usuarios CALIDAD y ASESOR de esas campañas.

- **Aurora, Agendas por usuaria: confirmar la lectura** (Fase 259) — Prioridad
  MEDIA. (1) ¿"Agendas por usuario" son las confirmaciones (usuario_confirma,
  todas las filas; es lo principal hoy) o las citas creadas (usuario_regcita,
  799 de InConexion; hoy van aparte)? (2) "No contesta", ¿cuenta como agenda
  de la asesora o se separa? (hoy es columna aparte, dentro del total). (3) El
  mes, ¿por fecha de la cita (hoy) o por fecha de confirmación? (4) ¿El mismo
  reporte y mapeo aplican a Hospital La María? (5) Los 28 "Otro" son textos de
  motivo que no dicen el canal: ¿hay una lista cerrada de motivos?

- **Calidad de Mobilize, para probar** (Fases 252–256) — Prioridad ALTA.
  Cuando la plantilla esté importada: probar Calificar, Resumen, Detalle por
  mes, Diccionario y la pestaña Calidad del dashboard. Confirmar: (1) la de
  14 ítems ("2026 ajustada") es la oficial; (2) observaciones obligatorias
  como en su HTML; (3) ítem 2 en N/A automático cuando la llamada es de
  Entrada (hoy a mano); (4) ID de agente en todas las plantillas o solo SURA.
- **Enlace NPS → Calidad** (Fase 257) — las 5 preguntas del diseño: corte
  (0–6 o 0–4), todo detractor o un porcentaje, quién audita, plazo, y si
  entran las encuestas ya cargadas.

- **Mobilize, observaciones que Edwin pospuso** (reunión 03/11, "eso lo
  trabajamos luego") — Prioridad MEDIA. NPS, observaciones del asesor, cédula,
  nombre, celular, codificación y observaciones de calidad (área de calidad).
  Ojo: cédula, nombre y celular son datos personales; antes de construirlo,
  definir con él quién los ve y cómo. Cómo se cierra: cuando él lo retome.
- **Mobilize, Flujo de Llamadas: confirmar con Edwin** (Fase 227) — Prioridad
  BAJA. (1) Orden: resuelto en la Fase 248 (mismo orden que ORLANT, Eficacia
  y FCR al final). (2) ¿Se quedan las sub-pestañas Nivel de Servicio, Abandono y Eficacia? Hoy
  siguen con su gráfica. (3) ¿Quiere "Tasa de abandono" también como título
  en la sub-pestaña Abandono (hoy "% Abandono del periodo")? (4) "Acá la mitad
  es el nivel de servicio": se entendió como la tarjeta de Nivel de servicio
  en Flujo; confirmar.
- **Mobilize, Flujo de Llamadas "solo títulos": confirmar con Edwin** (Fase
  231, reunión 04/11) — Prioridad BAJA. Desde la v1.116.1 la fila de tarjetas
  del resumen muestra solo número y título; también se quitaron la variación
  contra el mes anterior ("▲ 2,1 % vs. sep") y la línea de meta, pero se dejó
  el color del borde del semaforo. ¿Las quiere de vuelta? Es una sola opción
  del panel (`resumenSoloTitulos` en el trafico_combo de MOBILIZE; con
  `false` vuelven todos los textos). El rótulo de mes parcial ("mes en curso")
  es de toda la fila y se dejó. Cómo se cierra: su respuesta.
- **Módulo de Calidad conectado a la plataforma** (reunión 04/11; Edwin dijo
  que se trabaja después y con calma) — Prioridad MEDIA. Diagnóstico, plan por
  fases (11 PRs pequeños) y preguntas en
  [`docs/calidad-plan-edwin-nov.md`](../calidad-plan-edwin-nov.md) (Fase 233,
  solo docs). Falta el HTML de prueba de Edwin (se guarda fuera del repo,
  sin copiar datos) y la plantilla de Mobilize (la manda Kelly). Nada se
  construye sin el OK del usuario. Lo primero que se puede hacer sin esperar
  a Edwin: filtros por campaña y rol en Admin › Usuarios, y el aviso al asesor
  cada pocos minutos.
  **Hecho sin esperar a Edwin (Fases 234–237, v1.117.0–v1.120.0)**: filtros
  por rol y campaña en Admin › Usuarios, aviso al asesor cada 3 min (y la
  pestaña Calidad cada 5 min), base para varias plantillas por cliente y
  acceso por plantilla (`plantilla_<id>`; sin ninguna marcada, todas las de
  sus campañas). **Falta de Edwin**: las plantillas reales (SURA, Aurora,
  HLM, ORLANT; Mobilize con Kelly), el diccionario, el resumen interactivo y
  quién ve la pestaña Calidad del cliente (permiso `ver_calidad`).
  **Actualización (Fase 245, 04/11)**: ya se revisó el HTML de Edwin (fuera
  del repo, sin copiar textos ni datos). El plan nuevo (PRs C1–C10, todo
  desde la página, sin subir plantillas en Excel) y 7 preguntas están en la
  sección "Actualización 04/11/2026" del plan. **Espera el OK del usuario
  antes de construir.**
  **Fase 247 (04/11)**: llegaron los 6 Excel de Edwin (fuera del repo). Ítems,
  pesos y críticos iguales al HTML; las diferencias son de campos (ID de
  agente, Motivo de afectación, Evaluador en Mobilize). Lo que falta que
  confirme Edwin (8 puntos) está al final de la sección "con los Excel de
  Edwin" del plan.
- **Aurora y Hospital La María, Tipificación** (Fase 245, 04/11) — Prioridad
  ALTA (se entregan el lunes 09/11). En producción las dos tienen **0
  registros** de Tipificación (llamadas y WhatsApp) en todo 2026; solo tienen
  Flujo (Aurora: octubre; HLM: agosto). La pestaña aparece sola en cuanto
  haya CDR cargado en su propio cliente (no hace falta código). Las 3 cargas
  de Tipificación del Historial de los últimos 3 días no quedaron en Aurora
  ni HLM. Cómo se cierra: Edwin carga el CDR de los dos en Cargar datos ›
  (Aurora / Hospital La María) › Tipificación, o manda los archivos y el
  usuario autoriza cargarlos por la interfaz.
- **Abandono, etiqueta y línea** (Fase 244) — Prioridad BAJA. En producción
  la línea morada del % pasa por encima de algunas etiquetas de barra
  (cantidad y %). Si molesta, se les pone fondo o se sube la etiqueta.
- **ORLANT, tasa de contacto de salida** (reunión 04/11) — Prioridad MEDIA.
  Edwin revisa de dónde sale. En Mobilize ya existe (Fase 226: conectadas ÷
  total de salida); en ORLANT "no conectada" = NO_CONTESTAN + BUZON. Cómo se
  cierra: su respuesta, y entonces se arma el pedido.
- **Encuestas de prueba en FCR / One & Done** (reunión 04/11) — Prioridad
  BAJA. Edwin dijo algo como "las pruebas de las encuestas no se cuentan":
  confirmar si hay encuestas de prueba que excluir y cómo se reconocen.
- **ORLANT, Tipificación sin filtro de mes propio: confirmar con Edwin** (Fase
  232, reunión 04/11) — Prioridad BAJA. Desde la v1.116.2 el mes sale solo del
  selector MESES del tablero y se perdió el rango por días (Desde/Hasta)
  dentro del mes. ¿Le sirve así? Si necesita los días, se puede devolver un
  Desde/Hasta en cada mitad. Cómo se cierra: su respuesta.
- **Mobilize, reunión del 03/11: cosas por confirmar** (Fase 226) — Prioridad
  MEDIA. (1) La "Tasa de contacto llamadas de salida" dice "Pendiente" en los
  meses sin el reporte de no conectadas: ¿le sirve así? (2) "Quitar todos los
  letreros que teníamos por ahí": no quedó claro cuáles; si son los avisos de
  texto bajo los títulos (p. ej. "Cuenta una sola vez cada teléfono por día…"),
  pedirle un pantallazo. Cómo se cierra: su respuesta en la próxima reunión.
- **INCO3 agenda más de lo que registra Wolkvox** (Fase 214, 29/10/2026) —
  Prioridad ALTA. Desde la v1.104.0 el ranking cuenta todo el CDR del asesor
  (ingreso + salida); aun así INCO3 queda muy por encima del 100 %: ago 1.337
  agendas para 1.133 contactos (118 %), sep 1.554 para 402 (387 %) y oct 1.192
  para 122 (977 %). También salen marcados INCO12 (ago 181 %, sep 115 %) e
  INCO13 (ago 152 %, oct 109 %). Pregunta para Edwin: ¿INCO3 agenda por canales
  que no pasan por Wolkvox (correo, portal, presencial) o ese usuario del
  aplicativo lo usa más de una persona? Hoy salen en el ranking con la marca
  "⚠ agenda más de lo que registra Wolkvox". Cómo se cierra: si es un usuario
  compartido, repartirlo en la Clasificación de usuarios (con fecha de cambio)
  o pasarlo a "OTROS"; si agenda por otro canal, dejar la marca.
- **Agentes de Wolkvox sin usuario de Agendamiento** (Fase 214) — Prioridad
  BAJA. Van aparte, en la nota del ranking, con "OTROS" (ago 8, sep 3, oct 4;
  son sobre todo agentes de sistema como "Asesor Apoyo" o "Routing Point").
  Cómo se cierra: si alguno es una persona que agenda, agregarla en la
  Clasificación de usuarios.
- **SURA — Televentas: con datos, faltan decisiones de Edwin** (Fases
  215–216, 30/10/2026). Las bases reales ya están en producción (v1.106.1),
  cargadas por la interfaz una sola vez: ventas de marzo a octubre, base
  inicial y estrategias de octubre, y las metas de producción de
  Odontológico de marzo a octubre. Las pólizas por mes cuadran exacto con el
  LEEME de Edwin (ver Números de control en `PROGRESS.md`). Los códigos
  (estado civil, ocupación, tipo de identificación) y la tabla de
  tipificaciones de su archivo de configuración son idénticos a los que ya
  trae la plataforma, así que no hubo que digitar nada en «Códigos». Solo lo
  ve el administrador (también desde Admin › Dashboards › "Abrir").
  Desde la Fase 218 la carga también se hace desde "Cargar Datos" y el
  cliente ve todas las pestañas menos «Cargar información» (pedido de Edwin,
  30/10; cerrado). **Edwin debe confirmar**:
  1. ~~**Alias de asesores**~~ — **Hecho** (Fase 374): Cargar Datos › SURA › «Alias de asesores».
  2. ~~**Usuario de Jairo (solo lectura)**~~ — **Hecho y verificado (Fase
     221, 03/11/2026)**. Creado por la interfaz (Gestión de Usuarios), rol
     **CLIENTES_DASH**; por decisión del usuario tiene acceso a **todos** los
     dashboards de cliente (ORLANT, MOBILIZE, CLINICA AURORA, HOSPITAL LA
     MARIA y SURA), no solo a SURA. La contraseña la puso quien lo creó y la
     plataforma le pide cambiarla al primer ingreso. Verificado con su sesión
     en producción (v1.112.0): SURA abre con 6 pestañas (Cumplimiento,
     Agentes, Tipificaciones, Detalle ventas, Estrategias y Bases, Fase 218),
     sin «Cargar información» ni botones de montar/reemplazar/eliminar/
     descargar; las escrituras a `/api/sura-televentas` responden 403; las
     pólizas por mes son las mismas del administrador. Detalle en
     `docs/historico/progress-fases.md` (Fase 221).
  3. **Botones de campaña en el celular**: salen apilados con anchos
     distintos, igual que en su HTML. ¿Los quiere del mismo ancho?
  4. **Producción de marzo a julio**: esas bases traen solo
     `total_valor_poliza` (sin la columna "anualizado" de agosto en
     adelante), y el tablero, igual que el HTML, la toma como valor mensual
     × 12. Confirmar que ese valor es mensual.
  5. **Ventas con fecha de otro mes**: algunas ventas tienen `fecha_venta`
     del mes siguiente (abril 1, junio 2, agosto 5, septiembre 3 filas); el
     tablero las cuenta en el mes de la base, igual que el HTML. Confirmar
     que así está bien.

- **Agendamiento ORLANT: 20 usuarios en la lista, no 19** (Fase 210) — la
  lista trae 21 registros y 20 usuarios distintos (INCO18 repetido por su
  cambio). Edwin habló de 19 usuarios fijos. Se cargó tal cual. Cómo se
  cierra: Edwin confirma si sobra alguno.
- **Agendamiento ORLANT: el "518" del pedido es INCO18** (Fase 210) — el
  único usuario con fecha de cambio (07/10/2026) en la lista es INCO18, y
  los nombres de la lista no se escriben exactamente igual que en el
  pedido. Cómo se cierra: Edwin confirma que es ese usuario.

- **¿Las skills Confirmaciones, Cancelaciones y Reprogramación y Atención
  Tutelas cuentan como "Llamadas ingresadas" de ORLANT?** (Fase 208,
  28/10/2026) — llegaron con el Flujo de octubre (26/10) y quedaron
  registradas a ORLANT; desde la recarga de agosto y septiembre de ese día
  suman en Tráfico de Llamadas: ago 10.411 (8.911 sin ellas), sep 10.480
  (9.043 sin ellas). Quedan como están hasta que Edwin responda. Cómo se
  cierra: si cuentan, nada que hacer; si no, quitarlas del mapeo de skills de
  ORLANT (Centro de cargas, con tu OK) y anotar las cifras en PROGRESS.md.
  Desde la Fase 212 también cambian la **Efectividad de Citas** de ORLANT
  (son parte de las llamadas contestadas del denominador).
- **Efectividad de Citas de ORLANT: octubre es parcial** (Fase 212,
  29/10/2026) — oct 67,17 % = 8.635 agendas ÷ (7.343 llamadas + 5.512
  WhatsApp contestados), con agendas y WhatsApp hasta el 24/10 y 20 días de
  Tráfico de Llamadas. Se recalcula sola al cargar el resto del mes (agendas,
  Flujo de llamadas y WhatsApp), sin tocar nada más. Cómo se cierra: llegan
  los archivos del mes completo y se anota la cifra final en PROGRESS.md.

- **Nivel de servicio de llamadas con varios meses: ¿promedio simple o
  ponderado?** (Fase 207, 28/10/2026) — desde la v1.94.0, la tarjeta "Nivel
  de servicio (20 s)" de Tráfico de Llamadas (ORLANT, y de cualquier
  campaña que la muestre) es el promedio simple de la columna
  SERVICE_LEVEL_20SEC de los días de los meses marcados en MESES (decisión
  del usuario: misma definición de siempre, Fase 163). La opción
  ponderada sería pesar cada día por sus llamadas ingresadas (Σ SL × llamadas
  ÷ Σ llamadas), más exacta cuando hay días con mucho y poco volumen; la de
  WhatsApp ya es ponderada por el total de WhatsApp. Cómo se cierra: la
  respuesta de Edwin; si elige la ponderada, una fase corta en
  `traficoServiceLevelPromedioPeriodo` (trafico-logic.js) con su prueba.

- **Eficacia de Mobilize: confirmar con Edwin y Kelly** (Fase 198,
  27/10/2026) — Prioridad MEDIA. En producción desde la v1.86.0: octubre
  47,2 % (42 de 89). Tres cosas por confirmar:
  - **Denominador**: hoy son todas las contestadas de ingreso (89, cada
    llamada cuenta). Con únicas por día sería 32 de 62 = 51,6 %.
  - **Otros_motivos (19 llamadas de ingreso en octubre)**: no está en la
    lista de códigos positivos de Kelly, así que baja la eficacia.
    Confirmar si se deja así o si entra en la lista (único lugar:
    `server/eficacia.js`).
  - **Base de calidad de Mobilize**: confirmar con ellos qué base de
    calidad se usa para Mobilize.
  Cómo se cierra: su respuesta; si cambia la regla, una fase con prueba y
  versión nueva.
- **Clasificar a los asesores de ORLANT en Línea General o Línea 3P**
  (Fase 186, 26/10/2026) — desde la v1.75.0, la salida de Tipificación se
  reparte por la clasificación del asesor; hasta que alguien la llene, toda
  la salida queda en "Sin clasificar". Edwin tiene el listado con Isa: se
  carga desde el Excel (nombre del asesor, línea) en "Clasificación de
  asesores" o se elige a mano. Desde la Fase 187 (OK de Edwin, una sola
  clasificación) también alimenta la pestaña de salida (v1.76.1): los
  asesores que tenían 3P en un mes y General en otro quedaron sin
  clasificar y hay que elegirles la línea.

- **Preguntas abiertas de la reunión del 23/10 (Tipificación con los CDR)**.
  Edwin ya respondió `out_pre`, "no conectada", registro o teléfono único y
  la tabla de detalle quitada (Fase 174, ver la bitácora). Quedan:
  - **Ruta del CDR en Wolkvox** (llamadas: HistCDR; WhatsApp: HistChat).
    Las plantillas dicen "[ruta pendiente de confirmar con Edwin]".
  - Confirmaciones (skill 4338) queda fuera del Nivel de Servicio por
    ahora: confirmar si se queda así.
- **Versión para el celular** (Fase 174, 23/10/2026) — a Edwin le pareció
  incómoda en su teléfono. Primer paso hecho en la Fase 175 (v1.72.0): el
  encabezado del tablero pasó de 354 a 151 px a 375 px, con los filtros
  plegados en un botón. Falta que Edwin lo pruebe en su teléfono y diga qué
  pantallas usa más en el celular (para seguir con esas).
- **Llamadas Únicas de Mobilize desde el CDR** (Fase 174) — hoy Edwin arma
  a mano el archivo de Únicas filtrando el CDR. El CDR ya trae lo necesario
  (ver "Reciclar bases" en `docs/plantillas/README.md`). Falta que Edwin
  confirme que da los mismos números que su archivo.
- **Llamadas Únicas de agosto de Mobilize: volver a cargar** (Fase 163).
  Desde la v1.62.0 las filas sin asesor cuentan como abandonadas; en la
  carga de agosto anterior se habían omitido. La hacen el usuario y Edwin
  por la interfaz, con el archivo de Edwin.
- **Primera carga de Clínica Aurora y Hospital La María** (Fase 160).
  Fase 163 (22/10): HLM ya tiene el Flujo de agosto (cargado por el
  usuario con Edwin, por la interfaz). Aurora sigue sin datos. Lo de abajo sigue abierto para lo que falta.
  Ambos tienen Tráfico de Llamadas y Tráfico de WhatsApp listos: las
  pestañas aparecen solas al cargar (probado de punta a punta en local).
  Falta de Edwin:
  - los nombres exactos de las skills de llamadas de cada cliente, tal
    como salen en Wolkvox (SKILL_NAME). Hay que asignarlas al cliente
    ANTES de cargar: desde el Centro, Flujo de Llamadas solo guarda las
    skills ya asignadas a ese cliente;
  - HLM: si se mide por sede (Sede 33 / Castilla) y qué skills van a cada
    una — hoy es un solo cliente sin sedes;
  - los archivos: el reporte nativo de la cola de Wolkvox (llamadas) y la
    plantilla de Flujo de WhatsApp llena;
  - quién ve cada cliente (permisos; hoy solo el administrador) y si hay
    que crear usuarios;
  - el modelo de Calidad de cada uno (mientras no esté, Calidad sigue
    oculta).

- **Metas que faltan para el semáforo y la línea de meta** (Fase 152).
  Sin meta, un indicador no lleva semáforo ni línea punteada. Hoy no
  tienen meta: FCR (One & Done) de Mobilize, Inasistencia, Efectividad de
  Citas, Efectividad de Agendamiento. Confirmar también el nivel de
  servicio de WhatsApp (el umbral sembrado `service_level` 80/65 hoy solo
  se usa en llamadas). Cómo se cierra: Edwin manda las metas y se cargan
  en la pantalla Umbrales (sin código). Anotado 16/10/2026.
- **Tarjetas de Tráfico: mes elegido o ventana de meses** (Fase 152, B8).
  Hoy las tarjetas suman la ventana de varios meses del filtro (ej. abril
  a septiembre); la variación contra el mes anterior solo aparece al
  filtrar un mes. Si Edwin prefiere que las tarjetas muestren siempre el
  mes elegido arriba (con su variación) y la gráfica conserve la ventana,
  es un PR aparte (cambia las cifras que muestran las tarjetas).
  Anotado 16/10/2026.
- **19 asesores del archivo real de Calidad sin usuario ASESOR en la
  plataforma** — Prioridad MEDIA. La carga masiva de Calidad guarda el
  nombre como texto libre, nunca requiere un usuario — no bloquea
  nada — pero esos 19 asesores no pueden ver su propia nota ("Mis
  Resultados") porque no tienen cuenta. Se crean (rol ASESOR, campaña
  ORLANT) cuando Edwin lo pida — no se crean solos.
- **Ordenamiento Médico, Recuperación de Cancelados, Flujo Mensual,
  Gestión STA** — Prioridad BAJA (pestañas ya construidas, ocultas
  esperando el archivo real). Ver `docs/inventario-bases-orlant.md`.
- **Pregunta a Edwin: efectividad de agendamiento > 100%** — Prioridad
  MEDIA. Varios asesores quedan por encima de 100% en los archivos
  reales de ago-sep/2026 (confirmado, no es error de carga; Chart.js
  autoescala el eje sin recortar nada). Pregunta de negocio: ¿agendan
  por fuera de las gestiones que se están contando?
- **Pregunta a Edwin: "hay que quitar esa letra"** — Prioridad BAJA.
  Mención suelta en la reunión del 2026-10-05, sin precisar a qué se
  refería.
- **Nivel de servicio de WhatsApp/Tráfico a 5 minutos, y AHT de
  WhatsApp** — Prioridad MEDIA. Ambos se retiraron de pantalla (el
  cálculo sigue en el código) porque el export real de Wolkvox no trae
  esas columnas — Edwin lo habla con el jefe/Wolkvox. Si algún día
  llegan, reactivarlos es solo un flag en `PUT /dashboards/config/
  ORLANT` (`mostrarAht`/`mostrarSL5min`), sin tocar código.
- **Nivel de servicio** (posible base aparte que mencionó Edwin) —
  Prioridad BAJA. Aclarar con él si se refiere a algo distinto de lo
  que ya existe (SL 20s en Tráfico).
- **Indicador de Llamadas y WhatsApp de salida — 3 preguntas sin
  responder** (pestaña ya construida y en producción, Fase 127/128):
  - **Denominador del %**: Edwin pidió un indicador simple con
    porcentaje "si aplica" pero nunca dijo contra qué base. Hoy la
    plataforma solo muestra lo que no requiere inventar un denominador
    (total del mes, variación contra el mes anterior, participación
    3P/General dentro del total del mismo mes).
  - **Qué significa "3P" en Salida**: se asume el mismo criterio que en
    el resto de la plataforma (Línea 3P vs. Línea General), nunca
    confirmado explícitamente para esta pestaña.
  - **Total acumulado del período** (mencionado por Edwin, a futuro —
    NO implementar todavía, sin alcance ni fecha definida).
- **Plantillas oficiales versionadas** (carpeta que Isabel pueda
  descargar/pegar/subir sin ayuda de InCo) — pedido explícito de Edwin:
  "eso lo vemos después de la entrega". Ver
  `docs/plantillas-inventario.md` para el inventario que esa fase va a
  necesitar — necesita reunión con Edwin e Isabel.
- **Logo de Mobilize: provisional, falta el original en alta
  resolución** — Prioridad BAJA (ya en producción, no bloquea nada). El
  que se usa hoy (688×124) se ve bien solo hasta ~150px de ancho.
  Cuando llegue el original de Edwin, se regenera igual que el logo de
  InConexion (Fase 132).
- **5 preguntas de la reunión del 2026-10-09 (Fase 138) sobre "Llamadas
  de ingreso únicas" de Mobilize** — Prioridad MEDIA (no bloquean el
  panel ya construido, con septiembre/2026 real cargado desde el
  2026-10-13; vive en su propia pestaña "Llamadas Únicas" desde la Fase
  139):
  - **Archivo real de llamadas ABANDONADAS de ingreso** — RESUELTO (Fase
    163): salen de Wolkvox, "Skill y servicios → 2. Detalle llamadas
    abandonadas", en la misma hoja que las contestadas; una fila sin
    asesor cuenta como abandonada.
  - **Filtro de skill y las abandonadas**: sin confirmar si el filtro de
    Skill del panel debe aplicar también a las llamadas abandonadas o
    solo a las contestadas.
  - **"Tipo de línea" en Mobilize**: Edwin mencionó este término en la
    reunión, sin precisar a qué se refiere ni si es un dato nuevo a
    cargar.
  - **"ATA" de Mobilize** — RESUELTO (2026-10-14, Fase 146): indicador
    distinto de AHT ("ASA y ATA" + "AHT" aparte, Fase 145) y, por decisión
    de Edwin, con datos pero 0 abandonos se muestra **0:00** (v1.37.1).
  - **Llamadas de salida de Mobilize (septiembre cargado el 2026-10-14,
    Fase 142)**: se cargó tal cual lo mandó Edwin (111 = 52 no conectadas
    + 59 conectadas). Faltan 3 respuestas de Edwin: ¿se excluyen las
    filas "PRUEBA" (3) y "TIMEOUTACW" (1)? (todas son conectadas; sin
    ellas quedaría 52 / 55 / 107 — se corrige recargando un Excel limpio,
    la carga reemplaza por rango de fechas) y qué es el "tipo de línea"
    (el archivo no lo trae). La pregunta de "51 contra 52 no conectadas
    únicas" ya no aplica: desde la Fase 171 cada fila cuenta (no se quitan
    repetidos), y agosto y septiembre esperan recarga (sección 1). El teléfono no se guarda (decisión del
    usuario, 13/10).
- **Resultado de la encuesta/"guanid" de Mobilize para el 15 de
  octubre** — probablemente resuelto (la pestaña Encuesta de Mobilize ya
  tiene septiembre, Fase 171); confirmar y quitar. Prioridad MEDIA, dependencia de otras personas (no de esta
  fase): lo están trabajando fuera de esta línea de trabajo y todavía no
  hay datos — riesgo de plazo que no depende del equipo de la
  plataforma.

- **Otro pendiente de ORLANT que mencionó Edwin ("otra cuenta distinta a la
  tarjeta")** — sin entender todavía; lo pregunta el usuario. No se tocó.

- **ORLANT — Tasa de contactabilidad de la salida** (Fase 219, 30/10/2026) —
  Edwin la dejó pendiente. En «Total tráfico» cada salida cuenta como
  contestada (opción A). Si la quiere, se puede mostrar aparte: llamadas de
  salida conectadas (sin buzón ni "no contestan", según el CDR de
  Tipificación) ÷ llamadas de salida. Cómo se cierra: Edwin dice si la quiere
  y en qué pestaña.

- **Clínica Aurora — regla de salida y líneas General / 3P** (Fase 220,
  30/10/2026). Aurora ya tiene la carga del CDR de Tipificación (llamadas y
  WhatsApp), la pestaña de salida y Total tráfico, pero **usa la regla de
  salida de ORLANT solo mientras Edwin confirma la suya** (en ORLANT: llamada
  con SKILL_NAME "-" o "LLAMADAS DE SALIDA" sin skill propio = salida; en
  WhatsApp, SKILL_ID 0 = salida). Está en un solo lugar:
  `SALIDA_POR_CLIENTE` en `server/tipificaciones.js`.
  **Edwin debe confirmar**: (1) si en el Wolkvox de Aurora la salida se marca
  igual que en ORLANT o cómo se marca; (2) si Aurora reparte la salida en
  **General y 3P** como ORLANT, y en ese caso clasificar a sus asesores en
  Tipificación › Clasificación de asesores (mientras no se clasifiquen, toda
  la salida queda en "Sin clasificar" y cuenta en el Total); si Aurora no
  tiene esas líneas, se apaga `clasificacionAsesores` en la misma tabla.
  **Fase 229 (03/11)**: Hospital La María quedó igual (misma regla
  provisional, mismas preguntas). **Fase 230 (04/11)**: Aurora también
  tiene WhatsApp por rangos de tiempo. Las preguntas para Edwin de los dos,
  en lenguaje simple, están en
  [`docs/preguntas-edwin-hlm-aurora.md`](../preguntas-edwin-hlm-aurora.md):
  cómo se marca la salida, General / 3P, SKILL_ID 0 de WhatsApp, sedes de
  HLM y qué meses cargar. Edwin quedó en revisar Aurora y HLM y avisar si
  ve errores.

## 3. Técnico, sin dueño (costo y riesgo ya estimado — nada se aplica sin pedirlo)

- **Revisión de deuda técnica, fallas y seguridad del 05/12/2026 — lo que no alcanzó, por prioridad.** Nada se aplica
  sin pedirlo. Ese día no hubo hallazgos en inyección SQL, XSS (el HTML dinámico pasa por `esc()`), rutas sin permiso,
  cookies, cabeceras, límite de tasa, adjuntos ni archivos sin usar. `npm audit`: 0 vulnerabilidades.
  2. **(media) Dependencias con versión nueva** (sin vulnerabilidades conocidas):
     - ~~`@aws-sdk/client-s3` y `@aws-sdk/client-ssm` 3.1156 → 3.1185~~ — **hecho en #1082 (v1.327.11)**. El arranque,
       que lee SSM, quedó verificado en producción. Falta:
       - ~~revisar en «Salud del servidor» que el respaldo haya subido a S3~~ — **hecho el 07/12**: el del 06/12
         subió bien (ver punto 7);
       - descargar un acta firmada con sesión.
     - ~~`playwright` 1.64.1 → 1.65.2~~ — **hecho en #1083**, con la imagen de `pantallas` fijada al digest de
       `v1.65.2-noble`. El tag `v1.64.1-noble` ya apuntaba a otro digest, porque Microsoft reconstruye las imágenes:
       por eso se fija por digest.
     - `better-sqlite3` 12 → 13 y `dotenv` 17 → 18 (mayores): leer antes sus notas de cambios. Riesgo alto.
  7. **(media) Después del cifrado del 05/12 (#1085–#1086).**
     - ~~Revisar el 06/12 en «Salud del servidor» que el respaldo de las 3:15 haya subido bien~~ — **revisado el
       07/12:** respaldo del 06/12 a las 03:15, 183,6 MB, servicio `success` y `BACKUP_S3=OK` (primera subida con
       `AES256`, desde 1.327.13).
     - ~~Ver en S3 el cifrado del objeto~~ — **hecho el 07/12:** los respaldos del 06 y del 07/12 están cifrados con
       `AES256` (verificado por el usuario en S3). **Falta:** leer uno con el SDK.
     - El admin maestro sigue con su hash de costo 10: vive en SSM y no se tocó. Para pasarlo a 12, generar uno nuevo
       con `node hash-password.js` y reemplazarlo en SSM. Lo hace el usuario.
     - Si algún día el ingreso pasa de 500 ms (log del servidor, «[contrasenas] bcrypt costo …»; desde la revisión S9
       del 14/12/2026 ya no sale en `/api/health`), bajar `COSTO_PRODUCCION` a 11 en
       `server/contrasenas.js` (y `COSTO` en `server/hash-password.js`). El re-hash funciona en los dos sentidos, así que nadie tiene que cambiar su contraseña.
     - No se hicieron, por pedido del usuario: la rotación del JWT, la regla del bucket que exige cifrado y el workflow
       con SSH.
  8. **(baja) Cifrado poscuántico del sitio:** ya está activo (X25519MLKEM768) y Caddy quedó fijo a versión y digest. Solo falta
     repetir la prueba de vez en cuando: `openssl s_client -groups X25519MLKEM768` con OpenSSL 3.5 o más nuevo.
  9. **(alta) Tablero nuevo de ORLANT (propuesta de Teleacción), llamadas de entrada: entrega del 09/12.** Revisado
     el 05/12 en solo lectura: sin crear nada, sin datos de prueba y sin gastar consultas de Wolkvox.
     - **Lo que la API ya trae al ORLANT real** (N15–N22 y OC1; desde agosto de 2026; una corrida a las 7:00 con el
       día anterior):
       - **Flujo (`skill_1`)** → `calidad_nivel_servicio_diario`, por día y skill, de CALL INBOUND ORLANT 3P, CALL
         INBOUND ORLANT GENERAL y REGIMEN ESPECIALES: recibidas, contestadas, abandonadas, NS 20 s (el % de Wolkvox) y
         espera (ASA). Agosto a noviembre completos; recibidas, contestadas y espera idénticas a lo manual (N21). Los
         festivos cuyo CDR rechaza Wolkvox (17/08, 12/10, 02/11 y 16/11) no tienen contestadas ni AHT.
       - **CDR (`cdr_1`)** → la tipificación de llamadas (`tipificaciones`, canal Llamadas) y el AHT del Flujo
         (promedio de `time_seg` de las contestadas, por día y skill). Ese AHT sale entre 3 y 6 % por debajo del
         manual. Teléfonos y datos del cliente se descartan.
       - **No conectadas (`cdr_5`):** sirven para la salida (contactabilidad), no para la entrada. Corren a diario;
         agosto a octubre se cargaron con «Ejecutar ahora». Noviembre está por confirmar en el Historial de Wolkvox,
         con sesión.
       - Además: ocupación por asesor (`agent_1`, OC1–OC6) y WhatsApp (`chat_1`, `skill_10`).
     - **El tablero nuevo** (N1–N2, solo para el administrador completo) ya lee esas tablas. Muestra recibidas, NS
       20 s, atención, abandono, TMO, ASA, participación por skill, tendencia por día, semana o mes, y tipificación.
     - **Lo que falta según el plan** (`docs/orlant/nuevo-dashboard/plan.md` y `ficha-formulas.md`):
       1. **Que el total cuadre con «Tráfico de llamadas».** El tablero suma todos los skills del Flujo, salvo los
          marcados «No cuenta» en el Mapa de skills. Desde E7–E8 (02/12), Tráfico de llamadas cuenta solo los 3
          skills: en agosto, 8.911 recibidas contra 10.411 con todos. Si el Mapa no marca los demás como «No
          cuenta», los dos totales no coinciden. Para cerrarlo, revisar el Mapa en producción (solo lectura, con
          sesión) o alinear el tablero con E7–E8 (cambio de código, con OK).
       2. **Línea General / 3P:** depende del Mapa de skills. Régimen especiales no tiene línea.
       3. **Tendencia por hora o por franja de 30 min:** ~~no hay de dónde sacarla. `skill_7` está prohibido para
          ORLANT; saldría de la hora de `cdr_1`, que hoy no se guarda.~~ — **corregido el 11/12** (diagnóstico del
          09/12, [`plan-orlant-entrantes-diagnostico.md`](../plan-orlant-entrantes-diagnostico.md) § 1): la hora de
          `cdr_1` sí se guarda (`tipificaciones.hora`, `HH:MM:SS`). Con ella salen las contestadas y el TMO por hora;
          recibidas, abandonadas y NS 20 s por hora necesitan otro reporte de Wolkvox (autorización nueva). `skill_7`
          sigue prohibido para ORLANT.
       4. **Metas y semáforos:** NS, abandono, TMO y ASA.
       5. **Quién lo ve el 09/12:** hoy solo el administrador completo. Abrirlo a Jairo (GERENCIA) necesita OK; el
          del 25/11 se canceló.
       6. **Talk, Hold y ACW:** `agent_1` no trae Hold, y el ACW solo se guarda sumado dentro de la ocupación.
     - **Plan de datos (07/12, solo lectura):** [`docs/plan-orlant-entrantes.md`](../plan-orlant-entrantes.md). Dice qué
       indicador sale de lo ya cargado, qué falta, qué reporte de Wolkvox lo trae, qué depende de cada pregunta y la
       estructura propuesta. **Hallazgos:**
       - el Mapa de skills no tiene ninguna línea guardada;
       - ~~el CDR de General trae entre 16 y 23 % menos contestadas que el Flujo~~ — **explicado el 07/12 (N24):** son
         las `internalcall*`, guardadas como «otro». La entrada es `inbound` + «otro», y con eso el CDR cuadra con el
         Flujo. Falta preguntarle a Edwin si las transferidas entre colas cuentan dos veces en el total;
       - ~~en noviembre, el AHT falta en 8 días~~ — **corregido el 07/12 (N24):** eran 6 días (los otros 2 son festivos
         sin contestadas), y ya está completo. Desde v1.327.14, el Flujo completa solo un día nuevo sin AHT;
       - las llamadas sin tipificación de ORLANT no se guardan.
     - **Preguntas para Edwin (lunes 07/12):**
       1. ¿Qué skills cuentan en el tablero nuevo? ¿Solo los 3 de Tráfico de llamadas (3P, General y Régimen
          especiales), como desde E7–E8, o también Confirmaciones, Cancelaciones y Reprogramación, Tutelas y los
          demás?
       2. ¿Régimen especiales es de la Línea General, de 3P o una línea aparte?
       3. NS 20 s: ¿vale el % de Wolkvox (sobre las recibidas) o hay que descontar los abandonos cortos? ¿De cuántos
          segundos? ¿Cuál es la meta (¿80/20?)?
       4. TMO: el de la API (CDR, solo conversación) sale entre 3 y 6 % por debajo del manual. ¿Cuál es el oficial?
          ¿Debe incluir Hold y ACW?
       5. Abandono: ¿todas las abandonadas o sin las cortas? ¿Cuál es la meta?
       6. ¿El 09/12 hace falta la tendencia por hora o por franja de 30 min? ~~Saldría del CDR, que hoy no se guarda
          por hora.~~ — **corregido el 11/12:** la hora del CDR sí se guarda (`tipificaciones.hora`). Da las
          contestadas y el TMO por hora; recibidas, abandonadas y NS por hora necesitan otro reporte de Wolkvox.
       7. Tipificación: ¿«Sin tipificación» va en el denominador? Hoy sí va.
       8. Número de asesores: ¿los que contestaron (CDR) o los que se conectaron (`agent_1`)?
       9. ¿Quién ve el tablero el 09/12: solo el administrador, Jairo (GERENCIA) o el cliente ORLANT?
       10. El 08/12 es festivo. Si Wolkvox lo rechaza, como el 12/10, el 02/11 y el 16/11, ¿ORLANT atiende ese día?
           ¿Se carga a mano?

- **Mapa de calor de Flujo por hora: el nivel solo por color** (Fase 345, 12/11/2026; el usuario
  pidió dejarlo pendiente, sin cambiar). Las celdas (Alto / Medio / Bajo, y el rojo de Abandonadas)
  se distinguen solo por el color; la leyenda de arriba explica los tramos. Para WCAG 1.4.1 haría
  falta un marcador o texto por celda (p. ej. ▲/●/▽ junto al número), lo que cambia el contenido de
  la tabla. Costo: bajo (`flujo-hora.js`, una prueba). Riesgo: la tabla se vuelve más ancha a 375 px.
- **Marrón de la paleta frente al semáforo con daltonismo** — decidido, sin cambio (Fase 345): con
  daltonismo rojo-verde, el marrón `#7A5C2E` / `#D9B27A` se parece al rojo y al verde del semáforo
  (ΔE 4–7). Se deja así porque el semáforo siempre lleva símbolo y texto.

- **Revisión de bugs del 07/11** (`docs/revision-bugs-2026-11-07.md`) — **HECHOS** el 07/11
  (Fases 287–293, v1.144.1–v1.144.7, PRs #710–#716): #5 privacidad de Calidad para el cliente,
  #11 fechas en la revisión de datos de pacientes, #12 «72,97 %», #13 «Ninguno» = Todos en
  Calidad, #14 SUPERVISOR sin «Puede cargar datos», #15 fechas en hora de Colombia y #10 SURA ›
  Agentes a 375 px. **Los decide Edwin el lunes 09/11** (no se tocaron): #1 qué pestañas ve el
  cliente de Aurora y HLM, #6 nombres en Errores, #8 salida de Mobilize y #9 monitoreo con la
  plantilla vieja. Siguen como datos o cuentas por cargar o crear con tu OK: #2 (HLM), #3
  (agendas de Aurora) y #4 (ASESOR/CALIDAD de Aurora y HLM).

- **Opcional (del hallazgo #7): `agendasOpciones` en una sola pasada** en vez de 6 `DISTINCT`
  — Prioridad BAJA. Con el precalentado ya no se nota al abrir; solo acortaría el precalentado
  y la primera consulta después de cada carga de datos. Espera tu OK.

- **ESLint** (hallazgo H5 de la revisión del 03/11) — decisión del usuario
  del 04/11: **esperar** (opción c). Todas las versiones de ESLint (también
  la 10) traen `minimatch` 10, con un aviso moderado desde el 27/10/2026;
  agregarlo dejaría `npm audit` con 4 avisos y la regla del repo pide 0.
  No va en `package.json` ni en `ci.yml`. Cómo se cierra: cuando ESLint
  publique una versión con `minimatch` 11 (o el aviso se corrija en la 10),
  se aplica la propuesta (`docs/propuesta-eslint.md`); los 2
  `no-redeclare` reales ya se corrigieron (Fase 239).

- **Auditoría de bugs y seguridad de v1.72.1 (24/10/2026) — puntos que
  quedan pendientes** (los puntos 1, 2, 3 y 5 se arreglaron en la Fase 177;
  el 4, el 6, el 9 y el refresco tras Deshacer / Eliminar, en la Fase 178).
  Ninguno es de gravedad alta; nada se aplica sin pedirlo:
  - **(7, baja) Sesión del administrador maestro sin versión**: no hay forma
    de cerrar a la vez todas sus sesiones abiertas; cada una vence a las 8 h
    o al cerrar sesión en ese equipo (`server/auth.js`, `getActor`). Cómo:
    una versión de token configurable para el maestro, o una duración más
    corta. Costo: bajo.
  - **(8, baja) CSP con `'unsafe-inline'` en scripts:** cerrado el 21/12/2026: sin manejadores en línea y con la CSP
    estricta obligatoria (S8, v1.387.0).

- **Revisión preventiva de la Fase 178 (26/10/2026) — hallazgos nuevos**.
  Nada se aplica sin pedirlo:
  - **(media) No hay forma de leer los logs de producción**: el workflow
    `verificar-logs-produccion.yml` (solo lectura, CloudWatch) falla con
    `AccessDenied`: el rol de deploy de la cuenta AWS actual no tiene
    `logs:FilterLogEvents`. Tampoco se sabe si el agente de CloudWatch
    sigue enviando logs tras el cambio de cuenta. Sin eso no se pueden
    buscar errores 500 ni avisos repetidos. Cómo: dar ese permiso de solo
    lectura a los 2 grupos de logs (IAM, necesita tu OK) o agregar a
    `salud-servidor.yml` un conteo de líneas 5xx de `docker logs` (solo
    números). Costo: bajo.
  - **(baja) Tope de login por usuario: dos efectos aceptados** (Fase 180).
    El administrador maestro ya no entra en el tope de 30 fallidos por hora
    (no se puede bloquear a propósito); a cambio, contra él solo queda el
    límite por IP + usuario (10 cada 15 min), así que un intento repartido
    entre muchas IP depende de que su contraseña sea larga y única. Las
    demás cuentas sí se pueden bloquear 1 hora a propósito. Si molesta:
    bajar la ventana o avisar por correo al bloquear. Costo: bajo.

- **Prueba mensual de restauración del respaldo** (anotado 26/10/2026, Fase 181; rehecha el 17/12/2026) — Prioridad MEDIA, recurrente.
  Procedimiento: `docs/restaurar-respaldo.md`.
  - El ensayo (`scripts/respaldos/ensayar-restauracion.js`) levanta la app completa con el respaldo. Probado el 17/12 con la base de
    demostración: todo bien.
  - ⛔ **Falta hacerlo con un respaldo real.** En el equipo no hay ninguno (las «Copias de seguridad» de Talento humano solo traen ese módulo).
    Lo tiene que bajar el usuario de S3; el del 16/12 a las 16:58 UTC permite comparar conteo por conteo.
  - Entre ensayos, `verificar-restore-backup-produccion.yml` sigue sirviendo para revisar la última copia local del servidor.

- **Mapa de calor por hora (fase futura)** — Tipificación guarda la hora
  de cada registro (`tipificaciones.hora`). Falta contar en producción,
  con sesión y solo conteos, cuántas filas tienen la hora llena por
  campaña y mes, la próxima vez que se entre a producción por otra cosa.
  Anotado 16/10/2026 (Fase 152, Paso 0).
- **El permiso "Cargar Datos" se puede dar a un usuario cliente
  (CLIENTES_DASH)** — hallazgo bajo de la auditoría de la Fase 148
  (`canLoadData`, `server/auth.js`: basta `perms.cargarDatos === true`,
  sin mirar el rol). Hoy ningún cliente lo tiene y solo lo asigna un
  administrador desde Gestión de Usuarios; con él, un cliente podría
  reemplazar datos de su propia campaña (siempre limitado por
  `campaignAccess`). Decidido en la Fase 149 (15/10/2026): no se cambia;
  queda anotado. Cómo se cierra, si se pide: que `canLoadData` (o la
  pantalla de permisos) excluya el rol CLIENTES_DASH. Costo: bajo.
  Anotado 2026-10-15.

- **Lección de la Fase 126 — "conteo de filas" no es lo mismo que
  "categorías distintas"**: un proxy liviano ("especialidades distintas
  por mes") subestimó por mucho el conteo real de filas antes de un
  borrado — el candado `filasEsperadas` del endpoint de borrado detectó
  la discrepancia solo y abortó sin borrar nada. Para una próxima fase
  que necesite "cuántas filas hay": usar el dry-run del endpoint de
  borrado (o un `COUNT(*)` equivalente), nunca un conteo de categorías
  distintas como proxy.
- **`scripts/produccion/revision-final.js` no cubre todavía ATA (voz y
  WhatsApp) ni el desglose mes a mes de Tipificación de WhatsApp ni de
  Tráfico** — confirmado al revisar el script a fondo en la Fase 125:
  solo arma totales agregados del período. No es un defecto de la
  plataforma (esos valores sí se confirmaron a mano, ver `PROGRESS.md`),
  es una brecha de cobertura del script. Costo: bajo-medio.
- **Límite de tamaño por carga** — tabla de bytes/fila medidos/estimados
  por ruta y un aviso del lado del cliente (si el payload estimado
  supera el 85% del límite de su ruta, avisa antes de enviar) ya viven
  en `docs/historico/progress-fases.md` (Fase 125). Regla práctica:
  subir un mes a la vez; si hay que subir varios meses juntos, partir el
  archivo por mes antes de cargar.
- **`npm test` local se vuelve inestable en algunas máquinas** —
  decenas de `ETIMEDOUT` en una corrida completa de supertest, sin
  imprimir el resumen final. No es un bug de esas pruebas (la misma
  suite corre en verde en CI, Node 24 desde la Fase 192, en cada PR) — es un límite de
  recursos de la máquina. **CI (Node 24) sigue siendo la referencia
  real**, como indica `CLAUDE.md` — no se investiga más a fondo.
- **Cobertura con Playwright real para las 9 bases, con archivos
  SINTÉTICOS con la forma exacta de los reales** — no construido, es en
  sí mismo un proyecto de varios días (un arnés nuevo por base). Costo
  estimado: alto (días). Riesgo de no tenerlo: medio — ya se demostró
  que un defecto puede pasar pruebas unitarias en verde y solo aparecer
  con el archivo real en la página real. Propuesta: empezar por las 2
  bases que ya mostraron defectos reales (Tipificación de WhatsApp,
  Agendas), no las 9 de una vez.
- **Fallas de red/500/carreras de la interfaz** (cerrar el modal a mitad
  de carga, token vencido a mitad de una carga, archivo corrupto) — no
  cubierto, mismo motivo de alcance (arnés Playwright grande con
  interceptación de red). Costo: medio-alto. Riesgo de no tenerlo:
  bajo-medio (las escrituras ya usan `db.transaction`, confirmado por
  código en las 9 bases). El doble clic en "Confirmar carga" sí está
  cubierto por construcción (`withButtonLoading()` deshabilita el botón
  de forma síncrona antes de cualquier `await`) — sin test automatizado
  que lo fije como regresión todavía.
- **Casos de borde del reemplazo por rango, matriz completa × 9 bases**
  (archivo de 1 solo día, skill nueva, cruce de mes, re-subida idéntica,
  fecha futura, atomicidad con falla inyectada) — cubierto parcialmente
  (las 7 bases principales, Fase 119), no se completó la matriz entera.
  Costo de completar lo que falta: medio.
- **XSS dinámico campo por campo — ejecutado parcialmente** (Fase 125,
  con Playwright real y payloads reales en Agendas, Efectividad de
  Agendamiento y Tipificación de Llamadas: 0 diálogos/elementos
  inyectados reales, fórmulas neutralizadas en el Excel exportado,
  releído con un parser independiente). Falta: campos de Agendas que no
  se renderizan en ninguna vista hoy, el campo SKILL de Tipificación, el
  canal WhatsApp, el nombre de archivo en Historial, Calidad, y el
  export a PDF. Costo de cerrar el resto: bajo (mismo patrón ya probado,
  `esc()`/`xlsxFilasSeguras`, sin ninguna ruta de renderizado distinta
  conocida para lo que falta).
- **Barrido de código muerto completo con `graphify`** (funciones/
  archivos sin referencias, estilos sin uso, endpoints sin cliente) —
  pedido desde hace varias fases, sigue sin alcanzar el tiempo.
- **Barrido visual completo** (claro/oscuro × 3 resoluciones × mes con/
  sin datos, todas las pestañas × todas las sub-pestañas, revisión
  humana una por una) — ya cubierto por chequeos automáticos (consola +
  canvas con píxeles, 0 hallazgos), pero no por ojo humano en cada
  combinación. Queda para después si se quiere ese nivel de detalle.

- **Corrección (Fase 146)**: el hallazgo "Tipificación oculta en el seed pero
  visible en producción" era un **error del diagnóstico**. El tablero destapa
  sola cada pestaña oculta que ya tiene datos (`dashboard-generic.js`,
  `_gdBootstrap`: Tipificación, Salida, Agendamiento, Inasistencia,
  Efectividad), así que `oculta: true` en el seed es lo correcto: sin datos
  no se muestra, con datos sí. No hay diferencia entre seed y producción y
  no se cambió nada.

## Decisiones de esta fase (sin pendiente — ya resueltas, quedan aquí solo como referencia)

- **Usuario nuevo con todos los clientes marcados** (Fase 221): resuelto en la
  Fase 222 (#631, v1.112.1) — las casillas nacen sin marcar, no se guarda sin
  al menos un cliente/campaña y nadie que no sea administrador completo da
  accesos que él mismo no tiene. Verificado en producción el 03/11.
- **Observaciones de Calidad** (`# Teléfono`/`ID-Llamada-Wpp` en
  `monitoreos`, contradice la regla de "nunca guardar # Teléfono"): tu
  decisión 2026-10-07 fue dejarlo así por ahora. Sin cambios.
- **F07 (agrupar las 4 acciones por fila de Usuarios)**: hecho en la
  Fase 137, Parte B — ver `docs/auditoria-ui-fase135.md`, tabla de
  estado final.
- **Fase 134 (borrado de 12 clientes sin datos reales)** y el **bug de
  Escape que cerraba el dashboard de ORLANT entero** (Fase 136/137):
  ambos resueltos — detalle completo en
  `docs/historico/progress-fases.md` y en la tabla de estado de
  `docs/auditoria-ui-fase135.md`.
- **Clínica Aurora / Hospital La María**: se borraron en la Fase 134
  (no tenían datos reales). Se volvieron a crear vacíos, con el OK del
  usuario: Aurora en la Fase 153 y HLM en la Fase 160 (un solo cliente,
  "HOSPITAL LA MARIA", sin sedes por ahora). Lo que falta para su primera
  carga está en la sección 2.
- **Llamadas Únicas de Mobilize, septiembre/2026: CARGADAS** (Fase 139,
  2026-10-13, "OK cargar"): 139 = 88 contestadas + 51 abandonadas, 25
  días con contestadas. El nombre de agente de las abandonadas se queda
  visible solo para roles internos (decisión del usuario, opción 1).
  Detalle en `docs/historico/progress-fases.md`.
- **Llamadas Únicas en su propia pestaña** (decisión del usuario,
  2026-10-13, supera el diseño del 2026-10-09 que lo ponía encima de Flujo
  de Llamadas): Mobilize → "Llamadas Únicas" es una pestaña aparte, y
  "Flujo de Llamadas" volvió a quedar como antes de la Fase 138 PR3. Son
  fuentes y criterios distintos (cola de Wolkvox vs. CDR deduplicado por
  día+teléfono), por eso no comparten pantalla; el panel lo aclara bajo
  su título. Cuando llegue el archivo de "Llamadas de salida", su panel
  va en esa misma pestaña (ingreso a la izquierda, salida a la derecha).
