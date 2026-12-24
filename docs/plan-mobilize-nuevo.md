# Plan: MOBILIZE al estilo del ORLANT nuevo (24/12/2026)

**Estado: aprobado por el usuario el 24/12/2026. Las tres partes están construidas (v1.420.0, v1.428.0 y v1.429.0): solo las ve el administrador. Falta decidir si se abre a otros roles (sección 7).**

Pedido del usuario (24/12/2026): el plan de MOBILIZE con el estilo del ORLANT nuevo, como los de [Clínica Aurora](plan-aurora-nuevo.md) y
[Hospital La María](plan-hlm-nuevo.md): qué indicadores hay hoy, cómo quedarían, en cuántos PR y qué depende de Edwin. Está comprobado contra
el código (v1.418.0) y contra producción (solo lectura y solo conteos). Las cifras no van aquí porque el repositorio es público.

## 1. En pocas palabras

- **La mitad ya está construida.** El tráfico de llamadas, la Calidad y lo común (Exportar, «Ver datos», variación, mes parcial, «Actualizar
  datos») ya existen en el motor desde Aurora, con las mismas cuentas del tablero de siempre.
- **Lo propio de MOBILIZE hay que construirlo:** Eficacia, Solución en primer contacto (One & Done), Llamadas únicas, Llamadas de salida,
  Flujo por hora y la Encuesta de satisfacción. Las cuentas y las rutas son las de hoy: solo cambia el dibujo.
- **Recomendación:** tres PR, solo para el administrador, como Aurora y Hospital La María. El tablero de siempre queda intacto.
- **Edwin debe decir qué es una llamada de salida «conectada»:** hoy dos pestañas dan distinto (sección 4, punto 1). No frena la construcción,
  pero sí abrirlo al cliente.

## 2. Qué hay hoy

| Pestaña | Qué muestra | Meses con datos (2026) | De dónde sale |
|---|---|---|---|
| Flujo de Llamadas | Ocho tarjetas, la gráfica principal y seis subpestañas: Nivel de Servicio, Abandono, ASA y ATA, AHT, One & Done y Eficacia | Julio a diciembre | Wolkvox, tres veces al día |
| Llamadas Únicas y de Salida | Dos mitades: ingreso sin repetir teléfono por día, y salida | Julio a diciembre | Wolkvox, tres veces al día |
| Flujo por hora | Tres tablas de hora por día del mes: ingresadas, contestadas y abandonadas | Julio a diciembre | Wolkvox, tres veces al día |
| Tipificación | Torta, tabla y tres tarjetas de salida. Aparece sola porque tiene datos | Julio a diciembre | Wolkvox, tres veces al día |
| Encuesta | Cuatro preguntas, NPS, comentarios y el botón «Monitoreo» | Desde el 19 de agosto | Wolkvox, tres veces al día |
| Calidad | Monitoreos, con una plantilla | Noviembre y diciembre | La plataforma |

Tiene dos líneas: SKILL SAC, casi todo, y Skill Key Account, con muy pocos días. No maneja WhatsApp. Julio tiene datos de 4 días y agosto de 14;
desde septiembre, de 18 a 25 días por mes.

## 3. Dónde queda cada cosa

- **Igual:** el motor ya lo hace para Aurora y sirve sin cambios.
- **Se adapta:** el motor lo hace distinto y pasa a la regla de MOBILIZE, solo para MOBILIZE.
- **Se construye:** el motor no lo tiene.

El menú queda así: Tráfico Inbound, Llamadas únicas, Tráfico Outbound, Flujo por hora, Tipificación, Encuesta y Calidad.

### Lo común

| Hoy | En el nuevo | Qué se hace |
|---|---|---|
| Logo, título, «Última actualización», tema, pantalla completa y botón de Wolkvox del administrador | Encabezado | Igual. El logo ya está en la plataforma |
| Botones de mes dentro de cada pestaña | Tráfico Inbound: Año, Mes, Día, Desde y Hasta. Las demás secciones, cada una con su filtro de mes | Igual que en Aurora. Se pueden juntar varios meses |
| Agrupar por día, mes o año | «Por día / Por mes» | El año se elige en su filtro |
| Semáforo de 3 colores con las metas de «Umbrales» | Las mismas metas, de la misma tabla | Igual |
| Exportar a Excel y PDF, «Ver datos», mes parcial, aviso sin datos y «Actualizar datos» | Los mismos botones | Igual. A Exportar se le suman las hojas de las secciones nuevas, con las columnas de hoy |

### Flujo de Llamadas → Tráfico Inbound

| Hoy | En el nuevo | Qué se hace |
|---|---|---|
| Llamadas ingresadas, contestadas y abandonadas | Tres tarjetas | Se adapta: el motor dice «recibidas»; en MOBILIZE seguiría «ingresadas» |
| Nivel de servicio 80 - 20: cifra y gráfica | Tarjeta que abre su gráfica | Igual: promedio simple, sin ponderar por llamadas, como hoy |
| Nivel de atención y Tasa de abandono, con su gráfica | Dos tarjetas que abren su gráfica | Igual |
| ASA, ATA y AHT, con su gráfica | Tres tarjetas que abren su gráfica | Igual |
| Gráfica principal: total, contestadas y línea de nivel de atención | Gráfica principal y, debajo, el detalle por día o por mes | Igual. La tabla de detalle es nueva para MOBILIZE |
| «Tipo de línea» y «Ver skills por separado» | Filtro de línea y «Por línea / Total» | Igual, con los nombres SAC y Key Account |
| Eficacia: tarjeta, barras por mes y nota con los códigos positivos | Tarjeta que abre sus barras por mes, con la misma nota | Se construye |
| Solución en primer contacto (One & Done): tarjeta, barras por mes, respuestas de la pregunta 3 y nota | Tarjeta que abre lo mismo | Se construye |

### Llamadas Únicas y de Salida → dos secciones

Son dos entradas del menú porque cuentan distinto: las únicas quitan los teléfonos repetidos del día y la salida cuenta cada llamada.

| Hoy | En el nuevo | Qué se hace |
|---|---|---|
| Total, contestadas y abandonadas únicas (una sola tarjeta si el mes no trae abandonadas) | Llamadas únicas: tres tarjetas | Se construye |
| Llamadas únicas de ingreso por mes | Gráfica | Se construye |
| Filtros de skill y asesor, y la nota de por qué no coincide con el Flujo | Los mismos | Se construye |
| Total, no conectadas, conectadas y tasa de contacto de salida | Tráfico Outbound: cuatro tarjetas | Se construye, con las cifras de hoy (sección 4, punto 1) |
| Llamadas de salida por mes | Gráfica | Se construye |
| Detalle por asesor y por día | Dos tablas | Se construye |
| Filtros de tipo y asesor, y el aviso «Pendiente» si falta la base de no conectadas | Los mismos | Se construye |

### Flujo por hora → sección nueva

| Hoy | En el nuevo | Qué se hace |
|---|---|---|
| Tres tablas (ingresadas, contestadas y abandonadas) de hora por día del mes, con totales y tres colores | Las tres, una debajo de la otra | Se construye. En el celular cada tabla se corre de lado, con la hora fija |
| Con varios meses, cada día suma ese día de todos los meses | La misma suma, con su nota | Se construye |

### Tipificación → Tipificación

| Hoy | En el nuevo | Qué se hace |
|---|---|---|
| Torta y tabla de mayor a menor, con cantidad y % | Torta y «Distribución», que ya trae las dos columnas | Se adapta: solo llamadas. El motor dibuja también WhatsApp |
| Tarjetas de salida: total, conectadas y no conectadas | Tres cifras arriba | Se construye, con las cifras de hoy (sección 4, punto 1) |
| Filtros de agente, skill y tipo (entrante o saliente) | Los mismos | Igual: el motor lo llama «Entrada o salida» y da lo mismo |

### Encuesta → sección nueva

| Hoy | En el nuevo | Qué se hace |
|---|---|---|
| Cuatro preguntas: barras con todas las respuestas posibles, cuántos respondieron y cuántos no | Cuatro gráficas | Se construye |
| «Cantidad / NPS» en la pregunta 1, con la fórmula | Los mismos botones | Se construye |
| Comentarios: fecha, skill, asesor, comentario e ID de la llamada | Tabla | Se construye |
| «Preguntas de la encuesta» | El mismo botón, que abre la ventana de hoy | Se construye |
| «Monitoreo» en cada pregunta; no lo ve el cliente | El mismo botón y la misma ventana, con el mismo permiso | Se construye |
| Filtros de skill y asesor | Los mismos | Se construye |

### Calidad → Calidad

| Hoy | En el nuevo | Qué se hace |
|---|---|---|
| Tarjetas, gráficas, tablas, filtros y detalle de los monitoreos | Lo mismo | Igual |
| Los monitoreos que nacen de una encuesta entran al promedio | Lo mismo | Igual. El supervisor debe decir si salen (`docs/calidad-encuestas-mobilize.md`) |

**Lo que el motor tiene y MOBILIZE no:** WhatsApp, Total tráfico, Agendas, Inasistencia, Errores, Gestión líneas internas, Ocupación, ACW, IVR, STA,
Gestión correo y Equidad. No se muestra, porque MOBILIZE no tiene esos datos.

## 4. Lo que hay que saber antes

1. **Las llamadas de salida conectadas dan distinto en dos pestañas.** En «Llamadas Únicas y de Salida», toda llamada de salida que está en el CDR
   cuenta como conectada, y las no conectadas salen de otro reporte de Wolkvox. En «Tipificación», de esas mismas llamadas del CDR se restan las que
   el asesor tipificó como «Cliente_no_contesta». De septiembre en adelante las dos cifras son distintas todos los meses. Es la pregunta que ya
   está pendiente con Edwin (`docs/pendientes.md`).
2. **Eficacia y Solución en primer contacto no cambian con el filtro de línea** (`docs/pendientes.md`, fila 26). En el nuevo quedan junto a las otras
   tarjetas, que sí cambian: hay que decirlo en ellas.
3. **La Eficacia se divide entre las contestadas del CDR,** que no son exactamente las contestadas del Flujo. En agosto y octubre la diferencia es
   mayor. La nota ya lo dice; la tarjeta nueva también lo diría.
4. **Solución en primer contacto sale de pocas encuestas en algunos meses:** solo cuentan las que empezaron a responder. Un cambio de una o dos
   encuestas mueve mucho el porcentaje.
5. **Julio no tiene llamadas de entrada en el CDR:** no hay Eficacia, y las únicas de ese mes son solo las abandonadas. Es así en el tablero de
   siempre.
6. **A la salida de agosto y septiembre le faltan filas** (`docs/pendientes.md`): el nuevo mostraría lo mismo que el de siempre.

## 5. Lo que hay que decidir

| # | Qué | Quién | Recomendación |
|---|---|---|---|
| 1 | ¿Qué es una salida conectada: toda la que está en el CDR, o solo la que no se tipificó como no contestada? | Edwin | La segunda, y la misma en las dos pestañas y en los dos tableros. Cambia cifras que ya ven, así que va con su tabla de antes y después |
| 2 | ¿Eficacia y Solución en primer contacto deben cambiar con la línea? | Edwin | No, y decirlo en la tarjeta: Key Account casi no tiene llamadas |
| 3 | ¿Solución en primer contacto se calcula sobre quienes empezaron la encuesta? | Edwin | Dejarlo como hoy y mostrar la fracción («3 de 5 encuestas») al abrir la tarjeta |
| 4 | En noviembre pidió las tarjetas de MOBILIZE solo con la cifra y el título. ¿En el nuevo también, o con la meta y la variación, como Aurora? | Edwin | Como Aurora: el diseño nuevo tiene espacio. Mientras no responda, solo la cifra y el título |
| 5 | ¿«Otros_motivos» baja la Eficacia? | Edwin | Dejarlo como hoy |
| 6 | ¿Solo para el administrador al principio, con el botón «Nuevo» en su tablero? | Usuario | ✅ Sí (24/12/2026) |
| 7 | ¿Únicas y Salida en dos secciones? | Usuario | Sí: cuentan distinto y así cada una tiene sus filtros |

Nada de esto frena la construcción: mientras Edwin responde, cada sección muestra lo mismo que su pestaña de hoy. Con la respuesta del punto 1 se
cambia la regla una sola vez, en el servidor, y vale para los dos tableros.

## 6. Cómo se construye

- **Una ficha de MOBILIZE** en las dos listas (`ON_CAMPANAS`, en `public/js/orlant-nuevo-logic.js`, y `CAMPANAS`, en `server/tablero-campanas.js`), con la
  ruta `/mobilize/nuevo` y los modos que ya existen: `basico`, `soloAdmin` y `comoSiempre`, sin `whatsapp`.
- **Las secciones propias** van en un archivo nuevo y se suman a las que ya hizo Aurora (`OA_TIPOS`), con su filtro de meses, sus avisos y su Exportar.
- **Sin copiar código:** los cálculos salen de los archivos de hoy (`llamadas-unicas-logic.js`, `flujo-hora-logic.js`, `encuesta-logic.js`, `eficacia.js` y
  `tipificacion-logic.js`) y de sus mismas rutas, con sus mismos permisos.
- **Solo el administrador,** validado en el servidor: 403 a los demás en las rutas del tablero nuevo.
- **Sin consultas a Wolkvox, sin migraciones y sin tocar SSM.** ORLANT, Aurora, Hospital La María, Infondo y Bivett no cambian.

**Por partes, un PR por parte:**

| Parte | Qué trae | Qué puede cambiar con la respuesta de Edwin |
|---|---|---|
| 1 ✅ v1.420.0 | La ficha, el acceso, el encabezado, Tráfico Inbound con Eficacia y Solución en primer contacto, Calidad y lo común | Los puntos 2 a 5 |
| 2 ✅ v1.428.0 | Llamadas únicas, Flujo por hora y Tráfico Outbound | Las conectadas, las no conectadas y la tasa de contacto (punto 1) |
| 3 ✅ v1.429.0 | Tipificación y Encuesta, con NPS, comentarios y «Monitoreo» | Nada: su regla de «conectada» es la recomendada |

**Cómo se comprueba cada parte:**
- una prueba automática compara cada cifra del nuevo con la del tablero de siempre, por mes y por línea, con datos inventados;
- la misma comparación con las filas de producción, de julio a diciembre, solo leyendo;
- claro y oscuro a 375, 768 y 1440, y capturas para el usuario antes de mergear, si las pide.

Si algo no cuadra, se dice; no se ajusta a la fuerza.

### Parte 1: qué salió al comparar (24/12/2026)

Se compararon los dos tableros con las filas de producción, solo leyendo: cada mes de julio a diciembre, «Todos», meses juntos y salteados, las dos líneas, rangos de
fechas, por día y por mes, y Calidad con sus filtros. **Todo da igual, salvo un caso:**

- **Al elegir meses salteados** (por ejemplo, octubre y diciembre, sin noviembre), el AHT, el ASA y el ATA «promedio del periodo» del tablero de siempre suman también el
  mes de en medio: usan todas las fechas entre Desde y Hasta. Sus demás tarjetas y sus gráficas suman solo los meses elegidos. La hoja «Eficacia» de su Excel también trae
  el mes de en medio.
- **El nuevo suma solo los meses elegidos.** No se cambió ninguna fórmula ni el tablero de siempre. Decidir si allá se corrige es de Edwin (`docs/pendientes.md`, fila 26b).

Mientras Edwin responde (sección 5, punto 4), las tarjetas van solo con la cifra y el título.

### Parte 2: qué salió al comparar (24/12/2026)

Una prueba corre el código de los dos tableros con los mismos datos inventados y compara tarjetas, gráficas, tablas y hojas de Exportar: cada mes, «Todos», meses juntos y salteados, y cada filtro
(skill, asesor y tipo). **Las cifras dan igual.** No se cambió ninguna fórmula ni el tablero de siempre. Se ven distintas dos cosas:

- **El detalle por asesor y por día de la salida.** En el tablero de siempre esas dos tablas no siguen los meses elegidos: solo siguen Desde y Hasta, y muestran todo lo cargado mientras las tarjetas de arriba
  muestran un mes. En el nuevo siguen los meses elegidos, como sus tarjetas. Con «Todos» son iguales, y con un mes dan lo mismo que el de siempre con ese mes puesto en Desde y Hasta.
- **Un mes que no se ha cargado.** En las únicas, el de siempre dice 0. El nuevo no ofrece ese mes y, si se pide, dice que no hay datos. Un mes cargado sin llamadas de ese skill o de ese asesor sí dice 0.

También hay que saber:

- **Los filtros Desde y Hasta de cada mitad no pasaron:** cada sección filtra por meses, como las demás del tablero nuevo.
- **Exportar trae los meses y los filtros elegidos,** como el resto del tablero nuevo. El Excel de únicas y salida de siempre trae todos los meses. En el de Flujo por hora, «Hora» va de primera columna: en el
  Excel y el PDF de siempre sale después del día 31 (los nombres de los días son números y el navegador los pone antes). El de siempre no se tocó.
- **Con «Todos» y un mes sin la base de no conectadas,** el total, las no conectadas y la tasa de contacto dicen «Pendiente», como hoy: no se suma a medias. El aviso dice qué mes falta.
- **«Conectada» sigue como en «Llamadas Únicas y de Salida»** (sección 4, punto 1). No se unificó con la de Tipificación.

### Parte 3: qué salió al comparar (24/12/2026)

La misma prueba, ahora con Tipificación y Encuesta: cada mes, «Todos», meses juntos y salteados, y cada filtro. También se compararon los dos tableros con lo que responde producción, solo leyendo: 40 combinaciones
de filtros en Tipificación y 33 en la Encuesta. **Todas las cifras dan igual.** No se cambió ninguna fórmula ni el tablero de siempre. Se ven distintas dos cosas, las dos en la Encuesta:

- **Un filtro sin ninguna encuesta.** El de siempre dibuja las cuatro preguntas en cero; el nuevo dice «No hay encuestas con estos filtros.».
- **Meses salteados con «Aplicar filtros».** El de siempre, al abrir, suma solo los elegidos; pero al pulsar ese botón suma también el mes de en medio, porque pierde la lista de meses. El nuevo suma siempre solo los
  elegidos. Es parecido al caso de la parte 1 y se decide con él (`docs/pendientes.md`, fila 26b).

También hay que saber:

- **«Conectada» no se unificó** (sección 4, punto 1). Tipificación usa la regla de su pestaña de hoy y Tráfico Outbound la suya, así que las dos secciones pueden mostrar cifras distintas. Una nota debajo de las tres
  tarjetas lo dice. Cuando se defina cuál va, se quita.
- **Las tres tarjetas de la salida no cambian con «Entrada o salida»,** como hoy. Sí cambian con el agente, el skill y los meses.
- **«Entrada o salida» manda el filtro «Tipo» de hoy** (Entrante, Saliente u Otro), no el que usa Aurora: en MOBILIZE las llamadas de tipo «Otro» no son de entrada.

## 7. Antes de abrirlo a otros roles

- **Nombres de los asesores:** el cliente de MOBILIZE ya los ve en su tablero de siempre. No hay que ocultar nada.
- **«Monitoreo» de la Encuesta:** el cliente no lo ve, tampoco en el nuevo. Es la misma ventana de hoy y no muestra el teléfono de quien llamó; el servidor
  se lo manda solo a Calidad, Supervisor, Reportes y el administrador.
- **Rol Calidad:** en el tablero de siempre ve todos los monitoreos; en el motor, solo los suyos (la misma tarea de Aurora y Hospital La María).
