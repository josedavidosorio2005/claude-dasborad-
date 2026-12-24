# Pendientes (al jueves 24/12/2026)

El único lugar con lo que falta. Rehecho el 23/12/2026 por pedido del usuario: salió todo lo que ya estaba hecho y el resto quedó en tablas
(qué es, de quién depende y qué se recomienda).

- **El detalle y la historia** de cada punto, hasta esta fecha, están en
  [`historico/pendientes-hasta-2026-12-23.md`](historico/pendientes-hasta-2026-12-23.md). Los documentos que citan «§ 2» o «§ 3, punto 9» se
  refieren a ese archivo.
- **Lo que se cierra** se quita de aquí y queda en `historico/progress-fases.md`.
- El repositorio es público: aquí no van nombres de personas ni cifras de clientes.

## 1. Lo que importa ahora

| # | Qué es | De quién depende | Qué se recomienda |
|---|---|---|---|
| 2 | **Clínica Aurora, tablero nuevo:** está completo y solo lo ve el administrador. ¿Se abre a otros roles? | Usuario | Usarlo unos días y después abrirlo. Antes faltan dos ajustes: ocultar al cliente los nombres de las asesoras, y qué ve el rol Calidad (`plan-aurora-nuevo.md`, sección 6). Edwin ya dijo que el cliente sí puede leer las observaciones de Errores |
| 5 | **Infondo:** ¿la codificación «PRUEBA» sale de la Tipificación, como ya salió en Aurora? | Edwin | Sí, quitarla al leer, sin borrar nada |
| 6 | **Hospital La María, tablero nuevo:** construido y solo lo ve el administrador. ¿Se abre a otros roles? | Usuario | No todavía: primero los puntos 7 y 8, y la sección 7 de `plan-hlm-nuevo.md` |
| 7 | **Hospital La María, WhatsApp:** ¿qué colas son de cada sede? | Edwin | Es lo que más falta: sin eso no hay WhatsApp en ninguna sede |
| 8 | **Hospital La María, salida:** llega sin sede y no se guarda | Edwin | Que diga cómo se sabe la sede (¿por asesor?) y si se separa en General y 3P |
| 9 | **Hospital La María, diciembre:** faltan del 1 al 6, el 8 y el 9 | Usuario | «Ejecutar ahora» por tandas, con OK escrito: son consultas a Wolkvox |
| 9b | **MOBILIZE, tablero nuevo:** la parte 1 de 3 está construida y solo la ve el administrador (`plan-mobilize-nuevo.md`) | Usuario | Mirarla y dar el OK a la parte 2: Llamadas únicas, Flujo por hora y Salida |
| 9c | **Cuentas de Sistemas que consultan los tableros:** ven las observaciones de los monitoreos de Calidad y las de «Errores» de Clínica Aurora, que son texto libre y pueden traer datos de un paciente | Usuario | Quitárselas, como ya se hace con la cuenta del cliente. Es un cambio chico |
| 10 | **Infondo y Bivett:** faltan las metas de abandono y de nivel de servicio, y los logos | Edwin | Pedirlas juntas; se escriben en la ficha de cada una |
| 11 | **Infondo y Bivett:** las llamadas de salida no se guardan, y en Bivett hubo llamadas un festivo | Edwin | Que diga si quiere la salida y si atienden festivos |
| 12 | **Molano:** está apagado. El 18/12, el día de la prueba, no hubo llamadas | Usuario y Edwin | El usuario elige un día con llamadas y da el OK a 2 consultas. Edwin dice para qué son las colas 4044 y 4371 |
| 13 | **Yepes, Sascha y Cartera:** sin empezar | Edwin y Jhojan | Esperar. Cartera no entra por ahora |
| 14 | **Inasistencia, 3P y Gestión correo de ORLANT:** hechos, sin datos | Supervisor de ORLANT | Montar la primera base y habilitar a las asesoras. Revisarla antes de avisar al cliente: lo ve apenas tenga datos |
| 14b | **ORLANT, «Ver gestiones» del cliente:** un nombre escrito a mano en la observación no se puede tapar | Supervisor de ORLANT | Pedir a las asesoras que no escriban nombres. Si aparece alguno, el administrador quita la casilla «El cliente puede abrir «Ver gestiones»» mientras se corrige |
| 14c | **STA de ORLANT, números sin los ceros de adelante:** la carga ya reconoce el mismo número con ceros o sin ellos (v1.424.0). La corrección de los que ya entraron está lista y no se ha aplicado | Usuario | Revisar la vista previa y aplicarla. Pasos en `plan-sta-numeros.md` |
| 14d | **STA de ORLANT:** hay casos que están dos veces, uno con los ceros y otro sin ellos | Edwin | Que diga cuál queda. No se unen ni se borran solos |
| 15 | **Malla del «Equipo Sistemas»:** empieza vacía | La persona encargada | Que arme el primer grupo |
| 16 | **Mallas de las campañas:** hay campañas sin malla y semanas sin grupos (la del 28/12, en todas las campañas al 18/12) | Los líderes | Recordárselo esta semana |
| 17 | **Talento humano:** volver a importar la base demográfica, para guardar cabeza de hogar y primer empleo | Usuario | Hacerlo desde Empleados › Importar Excel, marcando «Ya existen» |
| 18 | **Talento humano:** ¿«primer empleo formal» cuenta también a quien marcó solo «primer empleo»? | Jairo | Dejarlo como está (cuenta los dos) hasta que lo confirme |

## 2. Decisiones y respuestas que pueden esperar

| # | Qué es | De quién depende | Qué se recomienda |
|---|---|---|---|
| 1 | **Conteo de gestiones** (hecho, v1.415.0): 821 gestiones viejas de los Excel de septiembre a noviembre no están guardadas | Usuario | Dejarlo así. Para contarlas harían falta esos tres Excel |
| 19 | **Ticket #7:** que un supervisor corrija un monitoreo que ya guardó | Edwin | Sí, solo los que calificó, dejando en el Historial la nota de antes y la de después |
| 20 | **Ticket #6:** 10 minutos de baño al día | Edwin | Ponerlo como informativo en la Malla. Medirlo necesita otro reporte de Wolkvox |
| 21 | **Ticket #9:** coaching mensual por asesor | Edwin | Diseñarlo primero; es un módulo nuevo. Los borradores de respuesta de los cuatro están en la sección 5 |
| 21b | **Ticket #10** (ORLANT, 18/12, sin responder): un apartado de Calidad y Formación con lineamientos y procedimientos, para consultarlo al agendar | Edwin | Responder que se recibió. Es un módulo nuevo: definir antes quién sube el contenido y quién lo mantiene |
| 22 | **Chats que cierran al día siguiente** no entran en ningún día (ORLANT y Aurora) | Usuario | Repasar el día anterior en cada corrida. Son 2 consultas más al día y cambia cifras |
| 23 | **Monitoreo 1265 de HLM:** tiene un nombre en «ID/Llamada» y el cliente lo ve | Usuario | Corregirlo por la pantalla; es una escritura en producción |
| 24 | **SURA:** las versiones guardadas (30 días) no tienen pantalla para restaurar | Usuario | No hacerla por ahora; si hace falta una, se restaura con soporte |
| 25 | **SURA, diciembre:** «Ventas por día» y «Agentes» dan distinto cumplimiento (una cuenta por fecha y la otra por la base del mes) | Edwin | Que diga cuál manda. Contarle también que 13 contactos no tienen asesor y no salen en el cuadro |
| 26 | **MOBILIZE:** Eficacia y FCR no cambian con el filtro de línea | Edwin | Dejarlo así. El tablero nuevo ya lo dice en las tarjetas |
| 26b | **MOBILIZE, tablero de siempre:** al elegir meses salteados, el AHT, el ASA y el ATA «promedio del periodo» suman también el mes de en medio, y la hoja «Eficacia» de su Excel lo trae | Edwin | Que sumen solo los meses elegidos, como sus otras tarjetas y el tablero nuevo. Cambia cifras que ya ven: va con su tabla de antes y después |
| 27 | **Calidad:** la pestaña abre en la plantilla con más monitoreos, no en la nueva (Aurora y HLM Castilla) | Edwin | Abrir en la principal |
| 28 | **Calidad, aviso:** los monitoreos del formato viejo de Aurora y HLM no se deben volver a subir por Excel | Usuario, a Edwin | Avisarle: se calificarían con la plantilla nueva |
| 30 | **Aurora, WhatsApp de diciembre:** Wolkvox respondía 0 abandonados. El 21/12 se corrigieron los días sin llamadas | Usuario | Compararlo una vez con el reporte de Wolkvox |
| 31 | **ORLANT, IVR:** ¿la opción que nombra General y 3P cuenta como General? ¿«Total enrutadas» es todo lo que entró al IVR? | Jhojan | Dejarlo así hasta que responda |
| 32 | **ORLANT, IVR:** transferencias reales (`agent_13`), y contención y recontacto | Usuario; Jairo e Isabel | Seguir con la aproximación. El sondeo necesita OK escrito |
| 33 | **Infondo:** ¿el permiso en el firewall de Wolkvox es permanente? | Jhojan | Confirmarlo; si no lo es, un día deja de traer datos |
| 34 | **ORLANT, salida:** codificaciones sin clasificar (la mayor, TIMEOUTCHAT) | Edwin | Que diga cuáles son «contestada». «PRUEBA», afuera |
| 35 | **ORLANT, salida:** intentos por registro, y si «Codificaciones» debe ser una sola para todos (hoy se guarda en cada navegador) | Usuario y Edwin | Guardarla en el servidor. Los intentos, solo si Edwin los pide |
| 36 | **AHT de WhatsApp** vacío en Aurora (julio a noviembre) y HLM (agosto) | Edwin | Preguntar si su reporte lo trae. No recargar sin OK |
| 37 | **HLM, agosto «sin sede»:** ¿de qué sede es? | Edwin | Repartirlo y después apagar «Datos anteriores» |
| 38 | **ORLANT, Calidad:** 30 monitoreos de personas sin usuario de asesor | Usuario y Edwin | Si siguen en la campaña, crear el usuario y enlazarlos. Si no, dejarlo |
| 39 | **AWS:** la segunda llave de la instancia (H-08 B), el sudo del usuario de deploy (H-08 C), el usuario `inco-cli-migracion` y el permiso para leer los logs | Usuario | Empezar por la llave: falta saber dónde está configurada. Detalle en `infraestructura.md` |
| 40 | **Nombres de asesores** visibles para la cuenta cliente de ORLANT | Usuario | Dejarlo: Edwin ya aprobó los nombres reales en el tablero nuevo (10/12) |
| 41 | **Revisión visual** de otro tablero, como la de Aurora | Usuario | Esperar: si se aprueba el plan de HLM, el tablero de siempre pierde peso |
| 42 | **Correos y SMS** que se iban a definir para el 23/12 | Isabel | Preguntarle si sigue en pie |
| 43 | **Malla, fase 3:** qué indicadores ve la asesora en su portal | Edwin | Que elija tres o cuatro |
| 44 | **Malla en el celular:** ¿quien reportó el bloqueo es del equipo de Calidad? Ya está corregido | Usuario | Confirmarlo y cerrar |
| 44b | **Inventario Sistemas**, así lo hace el HTML de Edwin: (c) en el Panel, con «Todos», el clic en una sede, una operación, la RAM o «Dados de baja» abre solo Torres, aunque el número cuente también portátiles y lo demás; (d) el Excel del Panel trae todo aunque se elija un tipo; (e) las tarjetas de Administrables solo siguen al tipo. Ya se corrigieron el número de las actas eliminadas, la tarjeta «Agentes» y la RAM sin «GB» (v1.419.0) | Edwin | (c) Una ventana con cuántos hay de cada tipo, que lleve a cada lista ya filtrada. (d) y (e) Dejarlos |
| 44c | **Inventario Sistemas, soportes de los equipos** (v1.423.0): falta subir a mano las fichas que ya hay en papel | Sistemas | Empezar por una sola: es la primera subida real al almacén de archivos desde el Inventario. Si una ficha es de un equipo que ya no está, primero se registra |

## 3. Con fecha

| Cuándo | Qué | Quién |
|---|---|---|
| Cuando cierre diciembre | ORLANT, «Ejecutar ahora» de diciembre: `no_conectadas` (días 1 al 15) y `ocupacion_whatsapp` (días 1 al 10, 1 consulta) | Con OK del usuario |
| 01/01/2027 | Revisar que «Salud del servidor» diga S3 OK y que exista la primera copia mensual de enero | Sesión siguiente |
| Enero | Ensayar la restauración con un respaldo real (`restaurar-respaldo.md`); nunca se ha hecho con uno | El usuario lo baja de S3 |
| Antes del 12/07/2027 | Si tumban la Ley 2578, quitar ese festivo de la Malla y de Talento humano. Si queda en firme, pasarlo a la regla | Usuario |

## 4. Técnico, sin dueño

Nada de esto lo nota un usuario hoy. No se aplica sin pedirlo.

| # | Qué es | Costo | Qué se recomienda |
|---|---|---|---|
| 45 | SURA baja 3,4 MB de bases al abrir | Medio | Guardar en memoria lo ya leído: es lo más simple |
| 46 | ORLANT nuevo: achicar los datos que baja (unos 200 KB) | Medio | No, mientras abra en medio segundo |
| 47 | `scripts/produccion/revision-final.js` no revisa el ATA ni el mes a mes | Bajo | Hacerlo cuando se vuelva a usar |
| 48 | Pruebas con navegador de las cargas: archivos con la forma real, cortes de red y cierre a mitad | Alto | Empezar por Tipificación de WhatsApp y Agendas |
| 49 | Mapa de calor de Flujo por hora: el nivel se distingue solo por el color | Bajo | Agregar un signo por celda si alguien lo pide |
| 50 | ESLint: espera una versión sin avisos de seguridad | Bajo | Esperar (`propuesta-eslint.md`) |
| 51 | `dotenv` 18 y Node y Caddy fijados a mano | Bajo | Subirlos en un PR aparte, leyendo antes sus cambios |
| 52 | Sesión del administrador maestro: no hay forma de cerrar todas a la vez | Bajo | Hacerlo solo si se sospecha de una sesión |
| 53 | Código y estilos sin uso | Medio | Un barrido cuando se retire un tablero de siempre |
| 54 | Sin revisar a mano: el editor de permisos, el contenido de los PDF, el tema oscuro a 768 px en los tableros de siempre, y una gráfica que una vez salió montada en el portal de la asesora a 375 px | Bajo | Hacerlo en la próxima revisión visual |
| 55 | Administración › Usuarios: si dos administradores editan la misma cuenta a la vez, el segundo que guarda pisa los permisos que dio el primero | Medio | Que la pantalla mande los permisos que vio, y el servidor avise si ya cambiaron |
| 56 | SURA, Televentas: con internet lento, un archivo elegido apenas se abre da «XLSX is not defined». En la STA ya se corrigió (v1.424.0) | Bajo | Esperar la librería, igual que en la STA |

## 5. Borradores de respuesta de los tickets abiertos

Se envían cuando Edwin decida. «[nombre]» se cambia al pegarlo; el autor se ve en «Sugerencias / Tickets».

**Ticket #7: corregir un monitoreo guardado**

- **Preguntas para Edwin:** ¿edita solo quien calificó? ¿Hay plazo (por ejemplo, el mismo mes)? ¿Se le avisa al asesor? ¿Se
  guarda la versión anterior?
- **Borrador:** «Hola, [nombre], gracias por contarnos. Hoy, una vez guardado el monitoreo, desde tu usuario solo se puede
  cambiar la fecha; lo demás lo corrige el administrador o el rol Reportes. Vamos a revisar que puedas corregir los que tú
  calificaste, dejando registro de cada cambio. Mientras tanto, dinos cuáles son (asesor, fecha e ID de la llamada) y qué hay
  que corregir, y los revisamos.»

**Ticket #6: baño de 10 minutos al día**

- **Preguntas para Edwin:** ¿informativo o medido? ¿10 minutos para todos o por campaña? ¿Se descuentan de las horas del día?
- **Borrador:** «Hola, [nombre]. Seguimos con la revisión que te comentamos. Para dejarlo bien, ¿nos confirmas qué necesitas?
  Puede ser que en la Malla y en «Mi malla» aparezca «Baño: 10 minutos al día», como hoy salen las pausas y el almuerzo, o que
  la plataforma mida cuánto tiempo estuvo cada asesor en ese auxiliar. Con tu respuesta lo definimos.»

**Ticket #9: coaching mensual por asesor**

- **Preguntas para Edwin:** ¿formulario nuevo o subir el formato que ya usan? ¿Qué campos, y cómo se sigue cada compromiso?
  ¿Quién carga y quién ve? ¿El asesor confirma que lo leyó?
- **Borrador:** «Hola, [nombre], gracias por la sugerencia. Hoy SinCo no tiene un espacio para los coaching, y nos parece muy
  útil llevar el histórico de los compromisos de cada asesor. Vamos a definir cómo se cargarían, quién los vería y cómo sería el
  seguimiento mes a mes. Te contamos cuando tengamos la propuesta.»

**Ticket #10: apartado de Calidad y Formación (ORLANT)**

- **Qué hay hoy:** el «Diccionario» de Calidad (qué se evalúa y cuánto pesa), «Mis resultados» (los monitoreos de cada asesora) y la guía de uso de la plataforma. Nada que diga cómo agendar cada
  servicio o entidad.
- **Qué faltaría:** la pantalla de consulta por servicio y entidad, con buscador; un permiso para publicar y corregir; la fecha desde la que rige cada tema y su versión anterior; y el contenido, que lo
  entrega la operación, sin datos de pacientes. Opcional: que la asesora confirme que lo leyó.
- **Preguntas para Edwin:** ¿se hace? ¿Quién publica y quién revisa? ¿Solo ORLANT o todas las campañas? ¿Lo ve el cliente?
- **Borrador:** «Hola, [nombre], gracias por la sugerencia. Hoy SinCo no tiene un espacio para que los asesores consulten los lineamientos y procedimientos de cada servicio y entidad mientras agendan, y
  nos parece útil. Para armar bien la propuesta, cuéntanos: 1) qué es lo que más consultan hoy y dónde lo tienen (Word, PDF, Excel, chats); 2) quién lo mantendría al día y cada cuánto cambia;
  3) si nos puedes compartir un ejemplo, sin datos de pacientes. Con eso la definimos y te contamos.»

## 6. Preguntas viejas (noviembre) que siguen sin respuesta escrita

Pueden estar superadas por lo que se hizo después. **Recomendación:** pasarle la lista a Edwin una sola vez y cerrar lo que no responda.

| Cliente | Pregunta |
|---|---|
| ORLANT | ¿«Citas asignadas» son por fecha de solicitud o de la cita? ¿La salida suma completa en esa efectividad? ¿Reemplaza a la «Efectividad de Citas»? |
| ORLANT | Un usuario agenda mucho más de lo que registra Wolkvox (INCO3). ¿Agenda por otro canal o lo usa más de una persona? |
| ORLANT | ¿La lista de usuarios de Agendamiento es de 19 o de 20? |
| ORLANT | Asistencia de citas por mes: falta el archivo y la fórmula |
| ORLANT | Pestañas ocultas sin base: Ordenamiento Médico, Recuperación de Cancelados y Flujo Mensual. ¿Se retiran? (Ordenamiento 3P ya tiene su propio módulo) |
| MOBILIZE | ¿Con qué base se calcula el FCR? ¿«Otros_motivos» baja la eficacia? ¿Las salidas «Cliente_no_contesta» cuentan como conectadas? |
| MOBILIZE | Tablero nuevo: ¿las tarjetas solo con la cifra y el título, como pidió en noviembre, o también con la meta y la variación, como en Aurora? |
| MOBILIZE | Salida de agosto y septiembre: faltan filas; hay que volver a subir los archivos |
| MOBILIZE | Nivel del NPS que obliga a auditar la llamada, y los datos personales que pidió dejar para después |
| Aurora | Agendas por usuaria: ¿cuentan las confirmaciones o las citas creadas? ¿«No contesta» cuenta? |
| SURA | Producción de marzo a julio: ¿ese valor es mensual? ¿Las ventas con fecha de otro mes están bien en el mes de la base? |
| Todos | Metas que faltan: FCR, inasistencia y efectividad de citas y de agendamiento |
| Todos | Teléfono en los monitoreos de Calidad: ¿se sigue pidiendo? El cliente no lo ve |
| Todos | Cuenta de administrador compartida: ¿se crea un usuario con nombre para quien carga datos? |
