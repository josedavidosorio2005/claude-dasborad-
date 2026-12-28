# Plan: Infondo y Clínica Bivett al estilo del ORLANT nuevo (24/12/2026)

**Estado (28/12/2026, v1.437.0):** construidos también, del PR 1, Exportar, «Ver datos», la variación contra el mes anterior y el aviso de mes parcial, para
quienes ya abren el tablero; y la codificación «PRUEBA» sale de la Tipificación (Edwin, 28/12). Del PR 1 quedan sin hacer, porque no se han pedido, el botón que
lleva al último mes con datos, el nivel de atención, el ATA, la «Observación» de Calidad y «Actualizar datos».

**Antes, el mismo día (v1.433.0):** construidas la Tipificación (PR 2) y la salida, que ya se guarda y sale ahí como una tarjeta aparte, no en una sección
Tráfico Outbound (parte del PR 4). «Detalle por día» pasó a ser una tarjeta más. Lo pidió Edwin en la reunión del 28/12 y se abrió a quienes ya
abren el tablero; Gerencia no ve la Tipificación, como Calidad. Lo demás sigue como plan y espera el OK del usuario. Lo de abajo está escrito como se veía
el 24/12.

Pedido del usuario (24/12/2026): pasar Infondo y Clínica Bivett al estilo del ORLANT nuevo, como [Clínica Aurora](plan-aurora-nuevo.md),
[Hospital La María](plan-hlm-nuevo.md) y [MOBILIZE](plan-mobilize-nuevo.md): qué indicadores hay hoy, qué se reutiliza del motor, cuántos PR y qué
depende de Edwin. Está comprobado contra el código (v1.423.0), sin mirar producción. Las cifras no van aquí porque el repositorio es público.

## 1. En pocas palabras

- **Las dos ya usan el motor del ORLANT nuevo** desde el 21/12 (v1.393.0), en su versión básica: llamadas de entrada y Calidad. No hay que
  mudarlas, hay que completarlas.
- **Les falta lo que ya tienen las otras campañas:** Tipificación, Exportar, «Ver datos», la variación contra el mes anterior, el aviso de mes parcial
  y dos tarjetas (nivel de atención y ATA). Casi todo está construido.
- **La Tipificación ya se guarda desde julio y hoy no se ve en ningún tablero.** Mostrarla no necesita ninguna consulta nueva a Wolkvox.
- **Recomendación:** tres PR, con las dos campañas en cada uno. Los dos primeros, solo para el administrador; el tercero los abre. Hay otros tres
  opcionales: la salida y el indicador propio de cada campaña, si Edwin los pide, y la carga a mano de las llamadas, si el usuario la quiere.
- **Edwin frena la apertura, no la construcción:** faltan sus metas y los logos.

## 2. Qué hay hoy

Las dos campañas son iguales por dentro: una sola línea de llamadas («LINEA DE ENTRADA») y sus monitoreos de Calidad.

### Quién abre qué

| Tablero | Quién lo abre | Qué trae |
|---|---|---|
| **El nuevo, básico.** Se abre directo desde la tarjeta | El administrador, Gerencia, el supervisor de la campaña y la cuenta de Sistemas que la tenga marcada | Tráfico Inbound y Calidad. Gerencia ve Calidad solo con la campaña marcada |
| **El de siempre** | Calidad, Reportes o un cliente, si se les marca la campaña | Solo la pestaña Calidad, que aparece cuando hay monitoreos |

Quien abre el nuevo ya no llega al de siempre desde la tarjeta: por eso hoy no tiene Exportar ni la columna «Observación».

### Pestaña por pestaña

Vale para las dos campañas.

| Dónde | Qué muestra | De dónde sale | Desde cuándo |
|---|---|---|---|
| Nuevo, Tráfico Inbound | Siete tarjetas: recibidas, contestadas, abandonadas, % de abandono, nivel de servicio (20 s), ASA y TMO. Cada una abre su gráfica por día o por mes; debajo va la tabla | Wolkvox, todos los días a las 7:00 con el día anterior: `skill_1` y, para el TMO, `cdr_1` | Infondo, julio de 2026. Bivett, 30 de julio de 2026, su primera llamada |
| Nuevo, Calidad | Tarjetas, gráficas, tablas, filtros y detalle de los monitoreos | La plataforma: el archivo cargado el 27/11/2026 y lo que se califica desde entonces | El mes del primer monitoreo no está en el código; se mira al construir |
| De siempre, Calidad | Lo mismo, y además Exportar y la columna «Observación» | Los mismos monitoreos | Igual |

### Lo que se guarda y no se ve

| Dato | De dónde sale | Desde cuándo |
|---|---|---|
| Cómo tipificó el asesor cada llamada de entrada, con su día, hora y duración | `cdr_1` | Lo mismo que las llamadas |
| Espera de quien colgó (ATA) y nivel de servicio a 10 y a 30 s | `skill_1`, si Wolkvox los trae | Lo mismo |

### Lo que no se guarda

| Dato | Por qué |
|---|---|
| Llamadas de salida | Llegaban en la misma descarga de `cdr_1` y se descartaban. **Desde el 28/12 se guardan** |
| WhatsApp | La revisión del 21/12 no mostró colas en ninguna de las dos |
| No conectadas, ocupación, ACW e IVR | No se piden a Wolkvox. Cada uno necesita autorización escrita |
| Citas e inasistencia (Bivett) | No salen de Wolkvox: harían falta en un archivo |
| Skill 4398 «PRUEBA» (Bivett) | Es de pruebas y queda fuera |

### Tres cosas que conviene saber

1. **No hay carga a mano de las llamadas.** En el Centro de cargas, Infondo y Bivett solo tienen Calidad. Si Wolkvox falla un día, ese día queda sin
   datos hasta que se vuelva a pedir (sección 7, pregunta 6 del usuario).
2. **El permiso de Infondo en el firewall de Wolkvox** está sin confirmar como permanente (`docs/pendientes.md`, fila 33). Lo confirma Sistemas.
3. **Julio de Bivett son dos días.** La variación de agosto contra julio no dice nada útil; desde septiembre, sí.

## 3. Qué se reutiliza del motor

- **Ya está:** Infondo y Bivett lo usan hoy.
- **Se adapta:** está hecho para otra campaña y necesita un ajuste.
- **Se construye:** no existe.

| Parte del ORLANT nuevo | Archivo y función | Cómo está | Qué falta | Tamaño |
|---|---|---|---|---|
| Encabezado, menú, filtros de fecha, claro y oscuro, celular | `orlant-nuevo.js`: `onPintarCabecera`, `onPintarMenu`, `onFiltrosHtml` | Ya está | El logo de cada una | Chico |
| Tráfico Inbound | `orlant-nuevo.js`: `_onKpisBasico`, `onGraficaHtml`, `onTablaBasicaHtml`. Las cuentas, en `orlant-nuevo-logic.js`: `onAgregar` | Ya está | Dos tarjetas: nivel de atención y ATA. El dato ya llega al navegador | Chico |
| Metas y colores | `orlant-nuevo-logic.js`: `onEstadoMeta` y `metas` de la ficha | Ya está | Los valores de Edwin | Chico |
| Exportar, «Ver datos», variación, mes parcial, «Actualizar datos» y el botón que lleva al mes con datos | `orlant-nuevo-comun.js`: `ocExportar`, `ocPonerVerDatos`, `ocInbound`, `ocActualizar`, `ocSinDatosHtml` | Se adapta | Hoy van atados a las cuentas y las metas «de siempre» (`ocHay`). Hay que separarlos (sección 5) | Mediano |
| Tipificación | `orlant-nuevo-mobilize-encuesta.js`: `omTipllamHtml` (PR #1325), con la torta de `orlant-nuevo-aurora-mas.js`: `oaTipHtml` | Se adapta | Quitar las tres tarjetas de salida, porque aquí no hay salida | Mediano |
| Calidad | `orlant-nuevo.js`: `onCalidadHtml`. En el servidor, `datosCalidad` | Ya está | La columna «Observación» (`_onCalHayObs`) y Exportar | Chico |
| Tráfico Outbound | `orlant-nuevo-siempre.js`: `onSalMesHtml`, por mes | Se adapta | El dato: hoy no se guarda | Mediano, si Edwin la pide |
| Tasa de agenda (Bivett) | `orlant-nuevo-logic.js`: `onAgendasCdr` | Se adapta | Los códigos de Bivett. Sale de la Tipificación guardada | Chico, si Edwin los da |
| Eficacia (Infondo) | `server/eficacia.js`: `eficaciaPorDia`, con la tarjeta de MOBILIZE | Se adapta | Los códigos de Infondo. Sale de la Tipificación guardada | Chico, si Edwin los da |
| Agendas e Inasistencia (Bivett) | `orlant-nuevo-aurora.js`: `oaAgendasHtml`, `oaInasistenciaHtml` | La vista se adapta; lo demás se construye | La base de citas y su lector | Grande, solo si Edwin la pide |

**Lo que el motor tiene y ellas no:** WhatsApp, Total tráfico, Ocupación, ACW, No conectadas, Servicio Inbound (IVR), STA, Gestión correo, Equidad,
Encuestas, Errores y Gestión líneas internas. No se muestra, porque esos datos no existen.

## 4. Las cuentas: cuál se usa

El tablero de siempre de Infondo y Bivett no tiene llamadas, así que ahí no hay nada que comparar. La diferencia está dentro del motor, que tiene dos
formas de calcular: la de ORLANT, que ellas usan hoy, y la «de siempre», de Aurora, Hospital La María y MOBILIZE.

| Qué | Infondo y Bivett hoy | Aurora, Hospital La María y MOBILIZE | Cómo quedaría |
|---|---|---|---|
| Nivel de servicio (20 s) | Ponderado: un día con más llamadas pesa más | Promedio simple: todos los días pesan igual | Ponderado, como hoy |
| ASA y TMO | Ponderados por las contestadas | Igual | Como hoy |
| ATA | No se muestra | Ponderado por las abandonadas; sin abandonos, 0 | Ponderado; sin abandonos, «—», porque nadie colgó |
| Un día sin la cifra de abandonadas | Se calcula: recibidas menos contestadas | La cantidad queda sin dato | Como hoy |
| Metas | «Meta sin definir», sin color | Las de la pantalla «Umbrales» | Las que dé Edwin para cada una, en su ficha |
| Colores | Ninguno; con meta serían dos: cumple y no cumple | Tres: cumple, cerca y no cumple | Tres, si Edwin da el límite de «cerca» |
| Línea de la gráfica principal | Nivel de servicio | Nivel de atención | Nivel de servicio, como hoy |
| Varios meses, juntos o salteados | Solo cuentan los días de los meses elegidos | Igual. El tablero de siempre de MOBILIZE sí mete el mes de en medio en AHT, ASA y ATA | Como hoy |

- **Lo que más importa es la primera fila.** Con los mismos datos, las dos formas dan un nivel de servicio distinto. Gerencia y los supervisores ya
  ven el ponderado: cambiarlo les movería cifras que conocen.
- **El total de la Tipificación puede no dar igual a las contestadas,** porque sale de otro reporte (`cdr_1`). Se compara mes a mes al construir. Si no
  cuadra, se dice; no se ajusta.
- **Sacar «PRUEBA» de la Tipificación de Infondo no la saca de las recibidas, de las contestadas ni del TMO:** las dos primeras llegan
  ya sumadas de Wolkvox, y el TMO cuenta todas las contestadas del día.

## 5. Cómo se construye

**Tres PR, y otros tres opcionales.** Cada uno trae las dos campañas: comparten la misma ficha, así que separarlas sería hacer el trabajo dos veces.

| PR | Qué trae | Riesgo | Quién lo ve | Depende de |
|---|---|---|---|---|
| **1. Lo común** | Exportar, «Ver datos», variación, mes parcial, ir al mes con datos, nivel de atención, ATA y la «Observación» de Calidad. «Actualizar datos», solo en Calidad | Medio: toca archivos que usan Aurora, Hospital La María y MOBILIZE | Administrador | El OK del usuario, y que entren antes #1321 y #1325 |
| **2. Tipificación** | Torta, «Distribución» y filtro de asesor, solo de entrada. Infondo, sin «PRUEBA» | Bajo: usa rutas que ya existen | Administrador | El PR 1 |
| **3. Apertura** | Metas, logos y todo lo anterior para los demás roles, con los cuidados de la sección 6 | Medio: cambia lo que ve cada persona | Los roles que diga el usuario | Edwin (metas y logos) y el usuario |
| 4. Salida, si la piden | Tráfico Outbound por mes | Alto: cambia lo que se guarda de Wolkvox | Administrador | Edwin (la regla) y autorización escrita |
| 5. Indicador propio, si dan los códigos | Eficacia en Infondo y Tasa de agenda en Bivett | Bajo: sale de lo guardado | Administrador | Edwin (los códigos) |
| 6. Carga a mano, si la quieren | El Flujo y la Tipificación en el Centro de cargas, por si Wolkvox falla | Bajo: los lectores ya existen | Quien puede cargar datos | El usuario |

**Cómo se hace el PR 1.** Hoy una sola opción de la ficha (`comoSiempre`) enciende tres cosas a la vez: lo común, las cuentas y las metas generales. Si
se la ponemos a Infondo y Bivett, les cambia el nivel de servicio y les aparece una meta que Edwin no dio. Por eso se separa en dos: `comun`, para
los botones y avisos, y `comoSiempre`, para las cuentas y las metas. Ellas llevan solo la primera.

**Cómo queda «solo para el administrador» en un tablero que ya está abierto.** La ficha lleva dos niveles: lo de hoy, para todos, y lo que está en
prueba. El servidor dice quién ve lo segundo (`GET /dashboard/clientes`, como en los pilotos) y el navegador no mira el rol. Gerencia y los supervisores siguen
viendo lo mismo de hoy. Abrirlo es pasar esas líneas al primer nivel.

**Pruebas de cada PR:**
- la prueba de hoy (`tablero-basico-21dic`) sigue pasando igual para quien no es administrador;
- ORLANT, Aurora, las dos sedes y MOBILIZE dan el mismo HTML antes y después;
- cada cifra contra la base, por mes, con meses juntos y salteados, con datos inventados, y después con las filas de producción, solo leyendo;
- cada rol, uno por uno, en cada ruta;
- claro y oscuro a 375, 768 y 1440, y capturas para el usuario antes de fusionar.

**Vuelta atrás:** los PR 1, 2, 3 y 5 se revierten sin dejar datos ni configuración. El 6 lleva una migración pequeña
(los módulos de carga). El 4 deja filas de salida guardadas.

## 6. Privacidad: qué ve hoy cada rol

| Rol | Llamadas | Calidad | Qué hay que cuidar |
|---|---|---|---|
| Administrador | Sí | Sí, todo | — |
| Gerencia | Sí, por su rol | No, salvo que tenga la campaña marcada | La Tipificación trae un filtro con nombres de asesores: va con la misma regla de Calidad |
| Supervisor de la campaña | Sí | Sí, todos los monitoreos | Exportar saca los nombres de su equipo, que ya ve |
| Sistemas, con la campaña marcada | Sí | Sí | Las observaciones son texto libre: el PR #1320 se las quita. El PR 1 de este plan debe respetarlo |
| Calidad y Reportes, con la campaña marcada | No | Sí, en el tablero de siempre | En el motor, Calidad ve solo lo que calificó; en el de siempre, todo |
| Cliente, con la campaña marcada | No | Sí, en el de siempre, sin evaluador ni observaciones | Los nombres de los asesores |
| Los demás | No | No | — |

**Antes de darle el tablero a un cliente de Infondo o Bivett:**
- ocultar los nombres en el servidor. Lo hace un ajuste de la campaña (`asesorOcultoCliente`), que las dos tienen desde la v1.432.1;
- que el motor lo respete en Calidad, Tipificación y Exportar. Es la misma tarea de Aurora ([sección 6 de su plan](plan-aurora-nuevo.md)); aquí se reutiliza.

Bivett es una clínica: de sus llamadas no se guarda el teléfono, la identificación ni los comentarios del paciente, que se descartan en memoria. Nada de
este plan lo cambia.

## 7. Lo que hay que decidir

### Edwin

| # | Pregunta | ¿Frena algo? | Recomendación |
|---|---|---|---|
| 1 | ¿Cuáles son las metas de abandono y de nivel de servicio de cada una, y desde qué valor es «cerca»? | El PR 3 | Pedirlas juntas. No copiar las de ORLANT |
| 2 | Los dos logos | El PR 3 | Mientras tanto, el nombre de la campaña |
| 3 | ¿El nivel de servicio pesa más los días con más llamadas, o todos los días igual? | No | Dejarlo ponderado, como se ve hoy y como ORLANT |
| 4 | Infondo: ¿la codificación «PRUEBA» sale de la Tipificación? | No | Sí, al leer, sin borrar nada, como en Aurora |
| 5 | ¿Quieren ver las llamadas de salida? ¿Todas las de cada operación son de esa campaña, y qué codificaciones cuentan como contestada? | El PR 4 | Empezar por Infondo. Conviene responder pronto: lo que hoy no se guarda solo se recupera con consultas nuevas |
| 6 | Infondo: ¿qué codificaciones son un buen resultado? Bivett: ¿cuáles cuentan como cita agendada? | El PR 5 | Mandarle la lista de las que ya hay, para que marque |
| 7 | Bivett: ¿atienden domingos y festivos? | No | Mostrar los días tal como llegan |
| 8 | Bivett: ¿llevan agendas e inasistencia, y en qué archivo? | No | No incluirlas hasta ver el archivo |

### El usuario

| # | Pregunta | Recomendación |
|---|---|---|
| 1 | ¿OK a los PR 1 y 2, solo para el administrador? | Sí, después de que entren los de MOBILIZE (#1321 y #1325), porque tocan los mismos archivos. El PR 3 se decide aparte, cuando Edwin dé las metas |
| 2 | ¿Quién lo ve al abrirlo? | Gerencia, los supervisores y Sistemas, que ya abren el básico. Después, Calidad y Reportes. El cliente, de último |
| 3 | ¿El rol Calidad ve todos los monitoreos o solo los suyos? | Todos los de su campaña, como en el tablero de siempre. La misma respuesta para Aurora y Hospital La María |
| 4 | ¿Gerencia ve la Tipificación? | No al principio. Si la pide, sin nombres de asesores |
| 5 | ¿Autoriza por escrito guardar la salida? | Solo cuando Edwin dé la regla. Día a día no suma consultas, porque ya llega en `cdr_1`. Los meses anteriores sí: van aparte, con el número de consultas antes |
| 6 | ¿Se agrega la carga a mano de llamadas y de Tipificación, por si Wolkvox falla? | Sí, en el PR 6: los lectores ya existen y solo hay que activar los dos módulos en cada campaña |

## 8. Lo que no se haría

- **Ninguna consulta nueva a Wolkvox:** ni WhatsApp, ni no conectadas, ni ocupación, ni IVR, y nunca `skill_7`. Cualquiera necesita autorización escrita.
- **Nada de copiar código** ni un tablero aparte para cada una: es la misma ficha del motor.
- **No heredar metas** de ORLANT ni las generales de «Umbrales».
- **No mostrar en 0 lo que no se tiene.** Una sección sin dato no aparece.
- **No cambiar lo que hoy ven** Gerencia, los supervisores y Sistemas hasta que el usuario lo abra.
- **No tocar el tablero de siempre,** ni borrar o recargar datos.
- **No incluir los consultorios.** Cuando se enciendan, entran con esta misma ficha.
