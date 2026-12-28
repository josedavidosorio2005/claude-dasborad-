# Plan: Clínica Aurora al estilo del ORLANT nuevo (piloto, 22/12/2026)

**Estado: el usuario dio el OK a la tabla (22/12/2026), sin agrupar por año. Parte 1 (las llamadas) construida en la v1.403.0; parte 2 (WhatsApp y salida), en la
v1.405.0; parte 3 (Agendas e Inasistencia), en la v1.407.0, y parte 4a (Total tráfico, Tipificación, Encuestas y Calidad), en la v1.408.0, y parte 4b (Errores, Gestión líneas internas y lo común), en la v1.409.0 (23/12/2026). Están todas las partes; sigue solo para el administrador. Desde la v1.431.0 está listo para abrirse a otros roles, sin abrir (sección 6).** La tabla está comprobada contra el código (v1.401.1) y contra producción (solo lectura y
solo conteos). Las cifras no van aquí porque el repositorio es público: las tiene el usuario.

**Pedido del usuario:** pasar el tablero de Clínica Aurora al estilo del ORLANT nuevo sin perder ninguna pestaña ni indicador, sobre el mismo
motor (`ON_CAMPANAS`), sin copiar código y con las reglas y metas de Aurora. Botón «Nuevo» solo para el administrador, validado en el
servidor. El tablero actual queda intacto. Una prueba automática compara las cifras de los dos; si algo no cuadra, se dice y no se ajusta a
la fuerza. Por partes, un PR por parte, sin consultas a Wolkvox, y sin seguir con otro tablero sin su OK.

## 1. Dónde queda cada cosa

«Qué se hace»:
- **Igual:** el motor ya lo tiene y da la misma cifra.
- **Se adapta:** el motor lo calcula distinto, o lo calcula y no lo muestra. Pasa a la regla de Aurora, solo para Aurora.
- **Se construye:** el motor no lo tiene. Usa los mismos cálculos y las mismas rutas del tablero actual; solo cambia el dibujo.

### Lo común a todas las pestañas

| Hoy | En el nuevo | Qué se hace |
|---|---|---|
| Logo, título, «Última actualización», tema, pantalla completa y botón de Wolkvox del administrador | Encabezado | Igual |
| Aviso de error con «Reintentar» | En cada sección | Igual |
| Aviso de sin datos, con el botón que lleva al mes que sí tiene | En cada sección | Se adapta: se agrega el botón |
| Ayudas «?» de las tarjetas (nivel de servicio y AHT) | En las mismas tarjetas | Se adapta: con el texto de Aurora |
| «Meses» en cada pestaña: uno, varios o salteados; abre en «Todos» | Un solo filtro arriba para todo (Año, Mes, Día, Desde, Hasta), que también deja marcar varios meses | Como el ORLANT nuevo: abre en el último mes, con «Todos» a un clic. Desde la v1.434.1 manda lo último que se elige: una fecha de otro mes abre el filtro de meses, y un mes quita el rango |
| Agrupar por día, mes o año | «Por día / Por mes» | Por año no se pone: solo hay datos de 2026. Se agrega si se pide. En el filtro «Año», «Todos» sale solo cuando haya datos de dos años (v1.434.1) |
| Semáforo de 3 colores: nivel de servicio 80/65, abandono 5/10, nota 90/70 | Las mismas metas, de la misma tabla (`umbrales_semaforo`) | Se adapta: el motor solo dice «Cumple» o «No cumple» |
| «Actualizar datos» | Encabezado | Se construye |
| Variación contra el mes anterior | En las mismas tarjetas | Se construye |
| Rótulo de mes parcial | Junto al periodo | Se construye |
| «Ver datos» de cada gráfica | En cada gráfica | Se construye |
| «Exportar» a Excel y PDF lo que se ve | Encabezado, con las mismas hojas y columnas de hoy | Se construye |

### Tráfico de Llamadas → Tráfico Inbound, canal Llamadas

| Hoy | En el nuevo | Qué se hace |
|---|---|---|
| Total de llamadas | Tarjeta «Llamadas recibidas» | Igual |
| Llamadas contestadas y Llamadas abandonadas | Una tarjeta cada una | Se adapta: hoy el motor solo las muestra al abrir un indicador |
| Nivel de servicio a 20 s: tarjeta y gráfica con su meta | Tarjeta y gráfica | Se adapta: promedio simple de los días, como hoy. El motor lo pondera por llamadas |
| Nivel de atención | Tarjeta | Igual, sin meta |
| Tasa de abandono: tarjeta y gráfica con su meta | Tarjeta y gráfica | Se adapta: 3 colores |
| Flujo de llamadas: total, contestadas y línea de nivel de atención | Gráfica principal | Se adapta: la línea será la de nivel de atención, no la de nivel de servicio |
| AHT y ASA | Tarjeta y gráfica de cada uno | Igual |
| ATA | Tarjeta y gráfica | Se adapta: el motor lo calcula y no lo muestra |
| Ver o comparar por skill | Filtro de línea y «Por línea / Total» | Se adapta: también en la gráfica principal |

### Tráfico de WhatsApp → Tráfico Inbound, canal WhatsApp

| Hoy | En el nuevo | Qué se hace |
|---|---|---|
| Total de WhatsApp | Tarjeta «Chats recibidos» | Igual |
| WhatsApp contestados y WhatsApp abandonados | Una tarjeta cada uno | Se adapta: hoy solo salen al abrir un indicador |
| Nivel de servicio a 20 s: tarjeta y gráfica, sin meta | Tarjeta y gráfica | Se adapta: el motor no lo muestra en WhatsApp |
| Nivel de atención | Tarjeta | Igual, sin meta |
| Tasa de abandono: tarjeta y gráfica con su meta | Tarjeta y gráfica | Se adapta: 3 colores |
| Flujo de WhatsApp: total, contestados y línea de nivel de atención | Gráfica principal | Se adapta: se agrega la línea |
| ASA | Tarjeta y gráfica | Se adapta: un día sin ASA queda vacío, sin rellenarlo con otra tabla |
| ATA | Tarjeta y gráfica | Se adapta: el motor lo calcula y no lo muestra |
| «% contestado en 0 a 3 minutos» y «Conversaciones contestadas» | Dos cifras, junto a las barras por rango | Se adapta: menos de 180 s, como hoy. El motor incluye los 180 exactos |
| Barras por rango: 0 a 3, 3 a 5, 5 a 8, 8 a 10 y 10 minutos en adelante | Gráfica | Se adapta: el motor solo tiene 3 rangos |
| Tablas por rango (con «Total del mes»), por cola y por mes | Las tres, debajo de esa gráfica | Se construye |
| Ver o comparar por cola | Filtro de línea y «Por línea / Total» | Se adapta: también en la gráfica principal |

### Total tráfico → sección nueva

| Hoy | En el nuevo | Qué se hace |
|---|---|---|
| Total ingresados, Total contestados y Nivel de atención total | Tres tarjetas | Se construye |
| Líneas de ingreso por mes: total, llamadas y WhatsApp (solo entrada) | Gráfica | Se construye |

### Llamadas y WhatsApp de salida → Tráfico Outbound

| Hoy | En el nuevo | Qué se hace |
|---|---|---|
| Llamadas de salida y WhatsApp de salida | Una tarjeta por canal | Se adapta: la regla de salida de Aurora. En llamadas, el motor usa la de ORLANT |
| Gráfica por mes de cada canal, con ▲ ▼ y su nota | Gráfica de cada canal | Se adapta: se agrega la variación |
| Tabla por mes con la fuente de cada cifra (CDR o archivo mensual) | Tabla | Se construye |

### Agendas → Agendas

La sección del motor lee la tabla de ORLANT, con 3P y General. La de Aurora es otra (`agendas_usuaria`).

| Hoy | En el nuevo | Qué se hace |
|---|---|---|
| Agendas por mes: una línea por base (asignadas y cumplidas, cancelaciones, inasistencias) y el total, por fecha de registro o de cita | Gráfica con los mismos botones | Se construye |
| Agendas por usuario que registra, por especialidad y por profesional, con «Ver más» | Gráfica con los mismos botones | Se construye |
| Filtros: fecha de registro, fecha de cita, entidad, usuario, especialidad, profesional, sede y base | Los mismos | Se construye |
| Nota de las bases que no traen fecha de registro | Debajo de la gráfica | Se construye |

### Tipificación → sección nueva

| Hoy | En el nuevo | Qué se hace |
|---|---|---|
| Total llamadas y Total WhatsApp | Dos tarjetas | Se construye |
| Torta de llamadas y torta de WhatsApp | Dos tortas | Se construye: «Motivos» del motor se parece, pero separa entrada y salida |
| Filtros de cada una: agente, skill o cola, entrada o salida | Los mismos | Se construye |

### Inasistencia → sección nueva

| Hoy | En el nuevo | Qué se hace |
|---|---|---|
| Inasistencia por mes y Promedio de los meses | Gráfica con la línea del promedio | Se construye: «No asistió» ÷ total de citas y promedio simple de los meses. El motor usa la fórmula de ORLANT |
| Inasistencia por especialidad de un mes | Gráfica | Se construye |
| Nota con la fórmula | Debajo de la gráfica | Se construye |

### Encuestas → sección nueva

| Hoy | En el nuevo | Qué se hace |
|---|---|---|
| Encuestas por mes y Promedio de los meses | Gráfica con la línea del promedio | Se construye |
| Encuestas por entidad | Gráfica | Se construye |
| Encuestas por día | Gráfica | Se construye |
| Nota: las encuestas sin entidad no se cuentan | Debajo de la gráfica | Se construye |

### Calidad → Calidad

| Hoy | En el nuevo | Qué se hace |
|---|---|---|
| Monitoreos calificados, Promedio general, Con fallos en ítems críticos y Asesores evaluados | Cuatro tarjetas | Igual |
| Calificación por asesor, calificación por mes y torta por clasificación | Tres gráficas | Igual |
| Resultado por asesor (con el promedio del equipo) e Ítems más afectados | Tabla y lista | Igual |
| Llamadas con fallas | Tabla | Se adapta: falta la columna «Observación» |
| Detalle del monitoreo, Detalle por mes, Resumen por asesor y Diccionario | Los mismos botones | Igual |
| Filtros: plantilla, mes y asesor | Los mismos | Igual |

### Errores → sección nueva

| Hoy | En el nuevo | Qué se hace |
|---|---|---|
| Flujo de errores por mes | Gráfica | Se construye |
| Plan de acción del mes, con autor y fecha | Tarjeta | Se construye |
| Errores por asesor: asesora, errores y observación | Tabla | Se construye |
| «Agregar errores» y «Plan de acción del mes» (escribir, editar y borrar) | Los mismos botones, que abren las ventanas de hoy | Se construye |
| «Mes del detalle» y los avisos de mes fuera de lo elegido y de mes sin errores | En la sección | Se construye |

### Botón «Gestión líneas internas» → sección nueva en el menú

| Hoy | En el nuevo | Qué se hace |
|---|---|---|
| Flujo WhatsApp de entrada: botones «Todas» y uno por área | Los mismos botones | Se construye |
| Total de WhatsApp, Contestadas, Abandonadas y Nivel de atención | Cuatro tarjetas | Se construye |
| Barras de las tres cantidades con la línea de nivel de atención, por área o por día | Gráfica | Se construye |
| Torta «CDR llamadas» con filtros de agente, skill y tipo | Torta | Se construye |
| Torta «WhatsApp» con filtros de agente y skill | Torta | Se construye |

## 2. Lo que el motor tiene y Aurora no

No se muestra, porque Aurora no lo tiene hoy y el dato no existe o está incompleto:
- **Sin dato:** Ocupación, ACW, No conectadas, TMO de WhatsApp, chats al mismo tiempo, Servicio Inbound (IVR), STA, Gestión correo y Equidad.
- **Dato incompleto:** Tasa de agenda, Citas agendadas, Talk, Motivos, Contactabilidad y Número de asesores. Por la API, la Tipificación de
  Aurora solo trae a los agentes de Inconexión, mientras que el flujo de llamadas trae toda la línea.
- Si se pide Tasa de agenda más adelante: los códigos de Aurora son `AGENDA_INCONEXION`, `_2` y `_3`, no los de ORLANT.

## 3. Lo que no cuadraba, y lo que respondió Edwin (23/12/2026)

Vale igual para el tablero de siempre y el nuevo, porque los dos leen la misma cuenta.

1. **Total tráfico contaba dos veces los mismos chats. Corregido:** Confirmaciones y Recordaciones cuentan **solo como salida** (`colasDeSalida`, `server/tipificaciones.js`).
   La pestaña «Tráfico de WhatsApp» conserva sus tres colas, con su detalle y su nivel de servicio; una nota en Total tráfico dice por qué ahí la entrada es menor.
2. **Nivel de servicio a 20 s de llamadas.** Hoy es el promedio simple de los días; un día con pocas llamadas pesa lo mismo que uno con muchas.
   El ORLANT nuevo lo pondera por llamadas y da otra cifra. **Edwin: para Aurora queda igual.**
3. **Nivel de servicio a 20 s de WhatsApp.** Desde diciembre sale vacío: con la API no se guarda, porque Edwin dijo que sale de otra base.
4. **La codificación «PRUEBA» salía en la Tipificación. Corregido:** ya no cuenta en la Tipificación ni en lo que sale de ella (la salida y Total tráfico). Es un filtro al
   leer (`sinCodificaciones`): las filas siguen en la base. Solo sale la que se llama exactamente así.

## 4. Cómo se construye

- **Ficha de Aurora** en las dos listas (`ON_CAMPANAS` y `CAMPANAS` de `server/tablero-campanas.js`), con un modo nuevo «solo administrador»:
  - el servidor responde 403 a los demás roles en todas sus rutas;
  - el botón «Nuevo» sale solo si el servidor lo dice (`GET /dashboard/clientes`), sin que el navegador mire el rol;
  - la tarjeta de Aurora sigue abriendo el tablero actual;
  - no entra de primera en el precalentado, que es para lo que ve el cliente.
- **Sin copiar código:** los cálculos salen de los mismos archivos del tablero actual (`*-logic.js`) y de sus mismas rutas. Lo que cambia por
  campaña se lee de la ficha. ORLANT, Infondo y Bivett siguen igual, y sus pruebas no se tocan.
- **Prueba automática:** una base inventada, los mismos meses en los dos tableros y cada indicador de la tabla comparado uno a uno.
- **Pruebas que fijan la lista de fichas** y hay que poner al día con la nueva: `tablero-por-campana-21dic` (la lista exacta y que ORLANT tenga
  todas las secciones). `version-nueva-10dic` prohíbe que el botón mire el rol: se respeta.

**Por partes, en el orden que pidió el usuario, un PR por parte:**
1. Llamadas, con la ficha, el acceso solo del administrador, el semáforo de 3 colores y la prueba que compara las cifras.
2. WhatsApp y salida.
3. Agendas e Inasistencia.
4. El resto: Total tráfico, Tipificación, Encuestas, Calidad, Errores, Gestión líneas internas y lo común (Exportar, «Ver datos», variación
   contra el mes anterior, mes parcial y «Actualizar datos»). Puede ir en dos PR.

## 5. Lo que falta (23/12/2026)

La parte 3 está hecha (v1.407.0, #1302): el usuario aprobó las capturas el 23/12 y dio el OK para la parte 4, en dos PR (4a y 4b).

| Qué falta | Parte | ¿Depende de Edwin? |
|---|---|---|
| Agendas: por mes (3 bases y total, por fecha de registro o de cita), el ranking por usuario, especialidad y profesional, y sus filtros | 3, hecha | No |
| Inasistencia: por mes con el promedio, y por especialidad | 3, hecha | No |
| Total tráfico: tres tarjetas y la gráfica por mes | 4a, hecha | Respondido: sin doble conteo (sección 3, punto 1) |
| Tipificación: dos tarjetas y dos tortas con sus filtros | 4a, hecha | Respondido: sin «PRUEBA» (sección 3, punto 4) |
| Encuestas: por mes, por entidad y por día | 4a, hecha | No |
| Calidad: la del motor, con la columna «Observación» | 4a, hecha | No |
| Errores: gráfica, plan de acción, tabla y los botones de escribir | 4b, hecha | No |
| Gestión líneas internas: tarjetas, barras y dos tortas | 4b, hecha | No |
| Lo común: Exportar, «Ver datos», variación contra el mes anterior, mes parcial, «Actualizar datos» y el botón que lleva al mes con datos | 4b, hecha | No |
| Abrirlo a los demás roles | Listo, sin abrir (24/12/2026) | No. Lo decide el usuario (sección 6) |

## 6. Abrirlo a la clínica y al equipo: listo, pero NO abierto (v1.431.0, 24/12/2026)

Pedido del usuario (24/12/2026): dejar listo lo que faltaba para abrirlo al cliente, sin abrirlo. **Sigue solo para el administrador** (`soloAdmin`): los demás roles
reciben 403. La regla es una sola: cada rol ve lo mismo que hoy ve en el tablero de siempre, ni más ni menos.

### Qué vería el cliente

Lo decide el servidor, no la pantalla. Donde no llegan los nombres, la pantalla tampoco deja un filtro, una columna o una hoja vacía.

| Sección | Qué vería (lo de hoy) | En el servidor |
|---|---|---|
| Tráfico Inbound y Outbound, Total tráfico | Todo: son cantidades | Sin nombres |
| Agendas | Todo, con el nombre de quien registra | Es la excepción de Aurora desde el 10/11 (Fase 317) |
| Tipificación | Todo, sin el filtro «Agente» | Ya no mandaba los agentes, y un agente escrito a mano en la dirección no filtra |
| Inasistencia y Encuestas | Todo | Sin nombres |
| Calidad | Tarjetas, nota por mes, clasificación, ítems más afectados, llamadas con fallas, detalle por mes y Diccionario. Nada por asesor | **Se arregló:** mandaba los nombres. Ahora van «Asesor 1, 2…», los mismos de su pestaña de siempre. Tampoco van el evaluador, la observación ni el teléfono |
| Errores | Los errores por mes, el plan de acción y las observaciones, con «Asesor 1, 2…». Sin los botones de escribir | Ya lo hacía. Edwin confirmó que sí lee las observaciones (23/12/2026) |
| Gestión líneas internas | Todo, sin el filtro «Agente» | Ya no mandaba los agentes |
| «Ver datos» y «Exportar» | Lo que se ve en la sección. En Calidad, sin la hoja ni la columna del asesor | Salen de lo que ya llegó |
| «Actualizar datos» y Wolkvox | No salen | Piden permiso de carga y administrador |

### Qué vería el rol Calidad

Una cuenta CALIDAD con Clínica Aurora marcada. Hoy abre el tablero de siempre completo, así que vería lo mismo en el nuevo.

| Sección | Qué vería | Estado |
|---|---|---|
| Tráfico Inbound y Outbound, Total tráfico, Inasistencia y Encuestas | Todo | Listo |
| Agendas, Tipificación y Gestión líneas internas | Todo, con los nombres y el filtro «Agente» | Listo |
| Calidad | **Todos** los monitoreos de la campaña, con asesor, evaluador y observación, aunque no los haya calificado | Listo. El motor le mostraba solo los suyos; en el tablero de siempre ve todos desde el 18/12/2026 |
| Errores | Consulta, con nombres y observaciones. No agrega, edita ni borra | Listo |
| «Exportar» | Lo que ve | Listo |
| «Actualizar datos» | Solo si tiene permiso de cargar | Listo |

Los demás roles (supervisor, Gerencia, Reportes y Sistemas) entrarían si hoy abren el tablero de siempre, con los datos que hoy reciben.

### Cómo se abre, cuando el usuario lo diga

1. Quitar `soloAdmin` de la ficha de Aurora en las dos listas (`server/tablero-campanas.js` y `ON_CAMPANAS`), solo en Aurora: Hospital La María usa la misma base de ficha.
2. Poner al día las pruebas que hoy exigen «solo el administrador».
3. No hay que tocar nada más: entran los mismos que abren su tablero de siempre (`puedeVer`), y la tarjeta sigue abriendo el de siempre, con el botón «Nuevo».

La prueba `aurora-apertura-cliente-24dic.test.js` abre la ficha solo dentro de la prueba y busca un nombre marcado en toda la respuesta de cada ruta que pide la pantalla.

### Lo que decide el usuario

| Pregunta | Se recomienda |
|---|---|
| ¿Cuándo se abre, y a todos de una vez? Hoy es todo o nada: al abrirlo entran la clínica y el equipo | Primero el equipo unos días y después la clínica. Es un cambio pequeño aparte |
| ¿El rol Calidad ve el tablero completo o solo la sección Calidad? | Completo, como hoy en el de siempre |
| ¿La tarjeta de Aurora sigue abriendo el de siempre, con el botón «Nuevo»? | Sí, como en ORLANT, hasta que la clínica se acostumbre |
| En el ORLANT nuevo, el rol Calidad ve solo lo que calificó; en su pestaña de siempre ve todo. ¿Se igualan? | Sí, pero aparte: aquí no se tocó ORLANT |
