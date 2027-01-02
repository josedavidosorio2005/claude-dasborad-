# PROGRESS — InConexion® Platform

Fuente de verdad del avance. Desde la Fase 112, este archivo es un
**resumen corto, que se actualiza en el sitio** (no aditivo) — el detalle
narrativo de cada fase, fase por fase, vive en
[`docs/historico/progress-fases.md`](docs/historico/progress-fases.md)
(aditivo, nunca se reescribe — ver `CLAUDE.md` → "Bitácora").

## Estado actual

- **Versión**: `1.454.0` (ver `server/package.json`, expuesta en
  `/api/health` y en el menú de usuario de cada página).
- **Inventario Sistemas, firmar las actas en SinCo (v1.454.0, 31/12; pedido del usuario):** punto 68 de pendientes. `server/firmas.js` (tabla `firmas_pedidos`) es una pieza aparte: el pedido, la persona, la huella y el PDF, sin saber de actas; lo del Inventario va en `server/inv-firmas.js` y se registra ahí.
  Firma solo la cuenta que Sistemas confirmó (`inv_enlaces`); para las demás el pedido no existe. Se guarda copia de lo que se firma: si el acta cambia, el pedido ya no sirve. La hoja sale de un solo archivo (`inventario-acta.js`), en la pantalla y en el servidor. Lo dibujado viaja como trazos, queda solo en el PDF
  y no se guarda en el navegador. Pantallas: `public/js/firmas.js` (la persona) e `inventario-firma.js` (Sistemas); el código QR, `public/js/qr.js`, sin nada de afuera. Una firmada en SinCo no se edita (`revisarFirmadas`). Pruebas: `firmas-30dic`, `firmas-firmar-31dic` y `firmas-pantalla-31dic`.
- **Usuarios, dos administradores a la vez (v1.453.3, 02/01; pedido del usuario, punto 55):** cada cuenta sale de `GET /users` con su `version` (`server/cuentas-version.js`): cuándo la cambió un administrador por última vez y una huella de lo que se ve de
  ella. Editar, cambiar permisos, suspender y eliminar exigen devolverla: si ya no es la misma, 409 con quién, cuándo y la cuenta actual; si no llega (página de antes), 428. Con contraseña nueva se vuelve a mirar después de cifrarla. Lo que hace la propia
  persona (entrar, cambiar su clave) no cuenta. Migración `users_cambiada_v1`: agrega `cambiada_at` y `cambiada_por`, vacías. En la ventana, `muMostrarChoque` y `muCargarActual` (`users.js`); los interruptores de Permisos van en fila (`persistPerms`). Al abrir una
  cuenta se pide como está (`GET /users?id=`). Prueba: `usuarios-dos-administradores-2ene.test.js`; las demás usan `conVersion` (`tests/helpers.js`).
- **MOBILIZE, el mes que apenas empieza (v1.453.2, 31/12; pedido del usuario):** MOBILIZE pide el mes entero. Si el Flujo del mes en curso llegó bien, en cero y sin nada guardado (`aunSinDatos`, `wolkvox-auto.js`), un 404 de Wolkvox a los demás reportes de ESE mes en ESA corrida cuenta como «sin registros»
  (`mesSinDatos`, `_pedir` en `wolkvox-modulos.js`). Clave, conexión, límite, otro error, el mes cerrado o un mes con llamadas siguen saliendo como falla. Cargar datos dice «enero de 2027 todavía no tiene datos», en todas las campañas (`centroAlDia`). Prueba: `mobilize-mes-que-empieza-31dic.test.js`.
- **«Recargar ahora» conserva la sesión (v1.453.1, 31/12; pedido del usuario):** la sesión sigue solo en la memoria de la página. Antes de recargar, la página pide un pase (`POST /auth/pase`, `server/pase-recarga.js`): un número al azar, de un solo uso y de 30 segundos, que cruza en `sessionStorage`. La nueva lo borra y lo cambia por el mismo token
  (`POST /auth/retomar`, `tokenDeLaSesion`), con su misma hora de vencimiento. `requireActor` revisa lo de siempre (cerrada, vencida, suspendida, contraseña cambiada), y rol y permisos se leen en ese momento. Sin conexión no recarga; desde «Ver como» vuelve antes a la cuenta del administrador. F5, otra pestaña o volver a abrir la que
  se cerró piden la contraseña, a propósito: hay equipos compartidos. Página: `public/js/sesion-pase.js`. Pruebas: `sesion-recargar-31dic.test.js` y `sesion-recargar-pantalla-31dic.test.js` (esta impide guardar la sesión en el navegador).
- **Soporte, tablero y fallas (v1.453.0, 31/12; pedido del usuario):** `GET /tickets/soporte/tablero` (solo SISTEMAS y el administrador; los demás, 403) devuelve conteos por mes y falla de los últimos 12 meses, en hora de Colombia (`tablero`, en `server/tickets-soporte.js`): ni textos ni nombres. Cada pedido cuenta en el mes en que se hizo; resuelto es
  Resuelto o Cerrado. El dibujo es `soporteTableroHtml` (`tickets-soporte-logic.js`). Fallas nuevas: Office o su licencia, Contraseña y Correo; «Correo o claves» ya no se ofrece, pero se sigue recibiendo y viendo (`SOPORTE_PROBLEMAS_ANTES`). Sistemas puede corregir la falla (movimiento `PROBLEMA`; a la persona no le suena) y la bandeja se
  filtra por ella. Sin tablas ni migración. Prueba: `tickets-soporte-tablero-31dic.test.js`.
- **Inventario, Torre sin «Serial de la pantalla» (v1.452.1, 31/12; pedido del usuario):** sale del formulario de Torre, de «Editar formulario» y de la plantilla; en los «Todo en uno» se queda. El campo sigue definido con `antes:1` (`PANTALLA_ANTES`, en el generador): no se pide,
  pero se reconoce al importar un Excel de antes y se ve donde alguna torre ya lo tenga (`conDato`: ficha, impresa, buscador, acta y Excel). No se borró ningún dato y no hay migración. La regla del equipo completo no cambió. Prueba: `inventario-torre-sin-pantalla-31dic.test.js`.
- **Inventario Sistemas, qué usuario es de cada persona (v1.452.0, 30/12; decisión del usuario):** primera parte de la firma de actas (punto 68 de pendientes). `server/inv-enlace.js`, tabla `inv_enlaces`: una persona, una cuenta, confirmado por SISTEMAS o el administrador; nunca sale del nombre y nadie confirma ni quita la suya. Se guarda con la huella del documento de la persona y del nombre de la cuenta: si uno cambia, deja de valer hasta confirmarlo otra vez. `personaDe` lo resuelve siempre el servidor. Pantalla: «Usuarios de SinCo» en «Agentes» y la ficha (`inventario-enlace.js`, a mano). Prueba: `inventario-enlace-30dic.test.js`.
- **Soporte a Sistemas, en Tickets (v1.451.0, 30/12; pedido del usuario):** pestaña «Soporte» de «Sugerencias / Tickets». Un pedido es una fila de `tickets` más lo suyo en `tickets_soporte` (`server/tickets-soporte.js`); sus comentarios van en `tickets_respuestas`. Lo pide cualquier empleado
  (`EMPLEADOS`, lista cerrada: un rol nuevo no entra solo; el cliente recibe 403), también a nombre de un compañero, y lo atienden SISTEMAS y el administrador. La prioridad la calcula `prioridadDe` en el servidor; cambiarla pide motivo. Todo queda en `tickets_soporte_eventos`, de donde salen el historial y los
  avisos. La foto (`tickets-soporte-foto.js`) va al S3 privado de las actas, en `actas/soporte/`; el cupo se aparta antes de subir (v1.451.1). El equipo que falló (`equiposDe`) sale con el enlace cuenta–persona que confirma Sistemas (`personaDe`, `server/inv-enlace.js`), nunca por el nombre; sin él la pregunta no aparece. Consultas: ninguna nueva al entrar; después, cada 2 minutos a quien atiende y cada 5 a quien tenga un pedido abierto.
  Los tickets de siempre no cambian (`SIN_SOPORTE`). Pruebas: `tickets-soporte-30dic.test.js` y `tickets-soporte-pantalla-30dic.test.js`.
- **Cerrar sesión recarga la página (v1.450.4, 30/12; pedido del usuario):** `doLogout` termina en `_salirPaginaNueva` (`public/js/session.js`), el único lugar que asegura que quien entra después la encuentre como recién abierta, también en los módulos que vengan. Espera lo que se
  estaba guardando (`_apiGuardando`), cierra la sesión en el servidor y recarga; sin conexión, reintenta y no recarga. En `api.js`, cada petición es de la sesión que la hizo: `apiSesionNueva()` (al salir y en «Ver como») corta las lecturas y descarta lo que llegue tarde. El botón de ingreso viene
  apagado en `index.html` y se prende al terminar de cargar. Un módulo nuevo no necesita su propia limpieza para el cierre de sesión; para «Ver como», sí (`_verComoLimpiarPantalla`). Prueba: `cierre-sesion-30dic.test.js`.
- **STA, unir casos repetidos y la entidad de un caso (v1.443.0, 29/12; decisión de Edwin):** `server/orlant-sta-unir.js` une dos casos activos y gestionados con el mismo número sin contar los ceros. Se queda el que los tiene, con las gestiones de los dos; el otro queda retirado y guardado en `sta_uniones` con cómo estaba, para «Revertir».
  Mientras sigan unidos, para las cargas el número del que se fue es el del que se quedó (`_buscador`, `numeroVigente`). `corregirEntidad` cambia solo la entidad de un caso, por una que ya esté en la base. Pantalla: `generar-sta.js`, 8v. Sin migración de datos. Prueba: `sta-unir-repetidas-29dic.test.js`.
- **ORLANT, julio de Vestibular y Tinnitus (v1.442.1, 29/12; OK del usuario a 24 consultas):** `POST /wolkvox/recuperar-cola` con `cola: 'julio'`, por pasos (`recuperarJulio`): «prueba» pide solo el 16/07 y lo guarda si se parece a la Tipificación; «resto» pide los demás días con chats de los códigos 4346 y 4345, y un `skill_10`. Lista cerrada (`RECUPERAR_COLA`).
- **ORLANT, «Particulares 3P» y los «LIBRE» de julio (v1.442.0, 29/12; decisión de Edwin):** `server/orlant-colas.js` pone el nombre de la cola al guardar: «PACIENTES PARTICULARES» (4324) es `WHATSAPP PARTICULARES 3P`, y «LIBRE» con 4346 y 4345, solo en julio de 2026, es Vestibular y Tinnitus. Lo ya guardado, con la migración `orlant29dic_colas_particulares_v1`. Botón rápido de WhatsApp en la ficha (`gruposWa`). `POST /wolkvox/recuperar-cola` pide una sola vez los días del 23 al 28/12 (7 consultas, lista cerrada).
- **STA, «Última codificación» (v1.441.0, 29/12; pedido de Edwin):** la explicación de «Regresar por codificación» dice dónde está hoy cada caso que cuenta la torta (`dondeEstan`), y «Agentes y asignación» y «Ver listado» filtran por la última codificación, de cualquier mes (`pasaUltima` en la página, `_pasaUltima` en `server/orlant-sta.js`). Todo desde el generador (`generar-sta.js`, 8u). Sin migración.
- **Colas nuevas de Wolkvox (v1.440.0, 29/12; pedido del usuario):** la carga dejaba por fuera las colas que ningún tablero muestra y solo decía cuántas filas eran. Ahora `server/wolkvox-colas-nuevas.js` anota su código, nombre, día y cantidad con las mismas descargas
  (`skill_1`, `cdr_1`, `chat_1`) y Cargar datos avisa al administrador (`centro-colas.js`, `/wolkvox/colas-nuevas`). Una cola es su código y su nombre. Qué muestra cada tablero lo dice `reconocedor`: si se agrega una cola a un tablero, el aviso se va solo. Hospital La María
  queda por fuera (en pausa). Prueba: `colas-nuevas-29dic.test.js`.
- **Cambio de año (v1.439.3, 29/12; revisión pedida por el usuario):** con la fecha simulada del 31/12 al 4/1 fallaban dos pantallas. ORLANT nuevo › Agendas usa el Año de Tráfico Inbound: si ese año no tiene agendas, va el último que sí (`_onAgdAnio`).
  Cargar datos: en enero el mes anterior es de otro año, y lo dice el servidor (`estado.diciembre`; la pastilla sale de `centroPildora`). Prueba: `cambio-de-anio-29dic.test.js`.
- **STA, movimientos entre asesoras y tres avisos (v1.439.0; pedido del usuario, 28/12):** `sta_movimientos` (`server/orlant-sta-movimientos.js`, solo de agregar) la llenan dos disparadores sobre `sta_casos`: cualquier ruta que cambie la asesora de un caso, lo retire o lo borre
  deja de quién salió, a quién llegó, el motivo, quién y cuándo. Se lee en Gestionados (`POST /orlant/sta/movimientos`) y el Historial dice cuántos fueron de quién a quién. Eliminar una carga exige la firma de su revisión (`POST …/cargas/:id/revisar-eliminar`). La carga acepta `reactivar` y `sacar`
  (de entrada, las dos): con `false` esos casos quedan tal cual. «Regresar por codificación» explica su número. Prueba: `sta-movimientos-28dic.test.js`.
- **Cargar datos, qué tan al día está cada módulo (v1.438.0, 28/12; pedido de Edwin):** «Última carga» era la fecha de la última fila guardada, y un domingo o un festivo sin llamadas la dejaba atrás aunque la consulta hubiera salido bien. Ahora cada carga trae
  `estado` (`server/centro-cargas-estado.js`): se carga sola (según sus corridas programadas de las últimas 72 horas) o a mano, la última consulta, si falló o no se hizo, hasta qué día hay datos y qué días quedaron sin traer. Hasta qué día pidió sale de `planDe` (v1.438.1), nunca de una regla aparte. No cambia ninguna carga. Prueba: `centro-cargas-al-dia-28dic.test.js`.
- **Aurora nuevo, textos del Tráfico Outbound (v1.439.2, 29/12; pedido del usuario):** las tarjetas dicen qué cuentan y el WhatsApp de salida trae sus partes (código 0, 4062 y 4063; `salidaPartes` en la ficha, `partesWhatsappSalida` en `server/salida-cdr.js`),
  repartidas con la misma regla del total. Las gráficas no comparan el mes en curso. Hospital La María usa la misma pantalla y no cambia. Prueba: `aurora-outbound-textos-29dic.test.js`.
- **MOBILIZE nuevo, Tipificación (v1.439.1, 29/12; pedido del usuario):** igual que en Aurora, «Entrada o salida» va de primero y la lista de skills la sigue. Ese filtro manda el tipo guardado (`tipoInteraccion`), no la regla de salida: por eso
  `/calidad/tipificacion/opciones` trae aquí `skillsPorTipo`, sacado de esa misma columna. Prueba: `mobilize-tipificacion-sentido-29dic.test.js`.
- **Aurora nuevo, Tipificación (v1.437.1, 28/12; pedido de Edwin):** «Entrada o salida» va de primero y la lista de skills sigue al sentido elegido (`sentidoPrimero` en la ficha). De qué sentido es cada skill lo dice `/calidad/tipificacion/opciones`
  (`skillsPorSentido`) con la misma regla del filtro. Hospital La María usa el mismo componente y no cambió. Prueba: `aurora-tipificacion-sentido-28dic.test.js`.
- **Permisos, ocho ajustes (v1.432.1, 28/12; OK del usuario):** cada rol conserva lo que usa. Prueba: `permisos-28dic.test.js`, una por ajuste y otra con lo que cada rol sigue leyendo y guardando.
  - **Números tapados:** GERENCIA y AUX_ADMIN reciben los textos libres de Calidad, de la Encuesta y de «Errores» con los documentos, los teléfonos y los correos como «•••» (`sinNumeros`, `server/privacidad-cliente.js`). De un
    ID se tapa solo lo que parece teléfono o cédula (`taparNumeroEnId`, `server/datos-paciente.js`). Se tapa al responder: lo guardado no cambia. Una ruta nueva que devuelva esos textos debe pasar por ahí.
  - **El ID de una llamada, según quién lo lee (v1.432.2, 28/12):** SISTEMAS, sin el celular ni la cédula; GERENCIA y AUX_ADMIN, además sin el correo (Sascha lo usa como ID); la asesora, el cliente y los demás, completo (`idPara`,
    `server/privacidad-cliente.js`). Prueba: `permisos-id-llamada-28dic.test.js`.
  - **Usuarios:** la contraseña, también en `PUT /users/:id`, pide `cambiarPassword` y deja el evento `PASSWORD` en el Historial, sin el valor. La campaña de un asesor la asigna quien la tiene entre las suyas; el auxiliar sin
    campañas marcadas, cualquiera, como siempre. `GET /users` le da a la cuenta de un cliente solo su fila.
  - **Nombres de asesores:** cada campaña dice en su registro (`parametros`) si su cliente los ve (`asesorVisibleCliente`) o no (`asesorOcultoCliente`); la prueba falla si una campaña nueva no lo dice. También vale en
    `/calidad/agendas/*` y en `/calidad/efectividad-agendamiento/*`. La pestaña Agendas de Clínica Aurora sigue con su excepción (Fase 317).
  - **Guardar:** el nivel de servicio mensual y el mapa de skills piden acceso a todas las campañas que tocan. Los indicadores de Gerencia piden «cargar datos» y el módulo Gerencia, como la pantalla.
- **STA, Inasistencia y Ordenamiento 3P, revisar antes de guardar (v1.426.0, 28/12):** `POST …/cargas` con `dryRun: true` hace la misma carga y la deshace (`transaccionRevisable`, `server/orlant-sta.js`) y devuelve `firma`; guardar exige esa firma y,
  si la base cambió, responde 409. El mismo número con ceros o sin ellos es el mismo caso en las tres; si es el de más de un caso, queda `aparte`. Prueba: `sta-carga-segura-28dic.test.js` (`carga-revisada.js` sube una base en las demás).
- **Calidad, carga masiva con las reglas de edición (v1.425.0, 28/12):** en `POST /monitoreos/bulk`, una fila que coincide con un monitoreo guardado pasa por `puedeEditarMonitoreo` y por el tope del mes (`calidad_ediciones`), igual
  que `PUT /monitoreos/:id`. Lo que no se puede se omite con su motivo (`sinPermiso`, `sinCupo`, `avisos`). Lo que cambia queda como `MONITOREO_EDIT`. Prueba: `calidad-carga-masiva-reglas-28dic.test.js`.
- **«STA y gestiones proactivas» de ORLANT (v1.412.0, 23/12; pedido de Edwin):** una sola ventana (`sta-overlay`, `public/js/orlant-inaord.js`) con cuatro pestañas: STA, Inasistencia,
  Ordenamiento 3P y Gestión correo. Las que ve cada quien las dice `GET /orlant/gestion/acceso` (`{ rol, sta, modulos, correo }`). La base de la STA se lee al entrar a su pestaña
  (la de la asesora, siempre). `openOrlantCorreo()` y `openOrlantGestion(mod)` abren su pestaña. En el ORLANT nuevo es una sola sección, `proactivas`, con las mismas pestañas
  (`onPestanas`, `onPestanaAbierta`). Prueba: `proactivas-ventana-23dic.test.js`.
- **Cuentas SISTEMAS, tableros de clientes solo para consultar (v1.422.0, 24/12; pedido del usuario):** «Acceso a clientes» (`cliente_<C>`) sale también para ese rol en Usuarios › Editar (`eligeClientes`,
  `public/js/users.js`) y como columnas en Permisos (`permsConClientes`, `roles-perms.js`). Es de cada cuenta: el rol no da ninguno. Con el cliente marcado abre también Infondo y Bivett (`puedeVer`,
  `server/routes/orlant-nuevo.js`); los pilotos siguen siendo solo del administrador. Cargar, editar y borrar lo decide el servidor: sin `cargarDatos`, todo da 403. Su casilla del formulario, que no se veía en ningún rol, ya se ve (`syncSupervisa`). Prueba: `permisos-sistemas-clientes-24dic.test.js`.
  - **Sin los textos libres (v1.427.0, 24/12):** a ese rol el servidor no le manda las observaciones ni los demás textos de un monitoreo (la lista del cliente, `monitoreoSinTextos`), ni la observación y el plan de
    acción de «Errores» (`erroresSinTextos`). Lo decide `sinTextosLibres`, en `server/privacidad-cliente.js`. La prueba recorre todas las rutas GET: una nueva que devuelva esos textos falla ahí.
    Prueba: `sistemas-sin-observaciones-24dic.test.js`.
- **STA de ORLANT, corregir números de autorización (v1.421.0, 24/12; pedido de Edwin):** tarjeta en «Cargar base», solo para el administrador completo (`server/orlant-sta-corregir.js`, `/orlant/sta/correcciones`, tablas
  `sta_correcciones` y `sta_correcciones_casos`). Cambia solo el número, en el caso y en sus gestiones; revisa antes, separa los que chocan con otro caso y se puede revertir. `STA.numeroVigente` traduce un número viejo al
  real. **No se ha aplicado.** Prueba: `sta-corregir-numero-24dic.test.js`.
- **STA de ORLANT, el mismo número con o sin los ceros de adelante (v1.424.0, 24/12; decisión del usuario):** es el mismo caso en las cuatro lecturas de un archivo (carga, estados, histórico y retiros). Busca el número igual y, si
  no hay, el que solo se diferencia en los ceros (`_buscador` y `sinCeros`, `server/orlant-sta.js`; solo puros dígitos). Un activo va antes que un retirado. Actualiza el caso sin cambiarle el número. Rechaza el que Excel redondeó (`redondeado`: más de 15 cifras
  como número) y dice cuántos vinieron como número. La pantalla manda el número como está en el Excel. Ver `docs/plan-sta-numeros.md`. Prueba: `sta-carga-numeros-24dic.test.js`.
- **«Gestionados» de STA, Inasistencia y 3P (v1.413.0, 23/12):** el buscador va solo, encima de la lista (`gsQ`, `pintarBuscados`), en cualquier bandeja y fecha, con «Regresar a disponibles» (`regresarUno`,
  las mismas rutas de siempre). Lo que se exporta depende solo de los filtros. Todo sale de los generadores. Prueba: `buscador-gestiones-23dic.test.js`.
- **«Ver gestiones» del ORLANT nuevo (v1.414.0, 23/12; aprobado para el cliente por escrito):** STA, Inasistencia y 3P usan la misma ventana (`onGesAbrir`, `public/js/orlant-nuevo-sta.js`) y las mismas reglas
  (`server/orlant-ver-gestiones.js`). El servidor arma lo que recibe cada quien (`vistaGestiones`): `equipo`, todo; `gerencia`, con los números tapados (`taparNumeros`, «•••»); `cliente`, solo número, fecha,
  servicio, codificación y observación tapada. Interruptor del cliente: `PUT /orlant/sta/ver-gestiones-cliente` (administrador completo; `app_config.orlantVerGestionesCliente`), con su casilla arriba de
  cada pestaña. Prueba: `ver-gestiones-cliente-23dic.test.js`.
- **Inasistencia, Ordenamiento 3P y Gestión correo de ORLANT (v1.396.0 a v1.399.0, 22/12; pedido de Edwin):** Inasistencia y 3P son el HTML de Edwin dentro de la plataforma
  (`scripts/orlant/generar-inaord.js`; el HTML vive fuera del repo) y hablan con `/api/orlant/gestion` (`server/orlant-inaord.js`, tablas `inaord_*`).
  El supervisor y el administrador cargan, asignan y configuran; la asesora entra solo si la habilitan, y ve lo suyo; el cliente recibe 403 en la
  gestión. **Hecho:** los dos, sin datos y cada uno con su base (`MODULOS`). La STA no cambia.
  **Gestión correo** (`public/js/orlant-correo.js`, `/api/orlant/correo`, `server/orlant-correo.js`, tablas `correo_*`) sale del
  mismo HTML (`scripts/orlant/generar-correo.js`): la asesora activada registra correos y ve los suyos; el supervisor arma los campos y ve todo.
  **Vista del cliente (v1.399.0), solo totales:** `/api/orlant/totales` (`server/routes/orlant-totales.js`) y `public/js/orlant-totales.js`. Inasistencia y 3P son
  subpestañas de la STA en el tablero de siempre, cuando tienen datos; en el ORLANT nuevo son pestañas, con Gestión correo.
- **ORLANT nuevo, los módulos (v1.406.0, 23/12; pedido del usuario):** `sta`, `ina`, `ord` y `correo` (`ON_MODULOS`, `onModuloHtml`) salen por permiso, no por datos: sin base dicen
  «Aún no hay base cargada». Quien gestiona (`gestor` en `/orlant/totales/hay`) tiene
  «Ir a …» y el detalle por asesor (`?equipo=1`, `?asesor=`, `/orlant/totales/correo/gestiones`; `server/orlant-inaord-equipo.js`); al cliente y a Gerencia, 403. Íconos: `lucide.svg?v=2`,
  y `img/iconos/` se revalida siempre.
- **STA, Inasistencia y Ordenamiento 3P, días hábiles y detalle (v1.401.0, 22/12; pedido de Edwin y Jairo):** las gráficas por día van de lunes a viernes sin festivos
  (`public/js/orlant-dias-habiles.js`, con los festivos de la Malla), también en Gestión STA y en la pestaña de siempre, que usan la misma pieza; el eje de la efectividad
  llega a 100 %. En el ORLANT nuevo, cada servicio de una codificación tiene «Ver gestiones» (`POST /api/orlant/sta/casos-codificacion`; quién y qué ve, en la
  v1.414.0) y «Descripción CUPS». Pruebas: `orlant-dias-habiles-22dic` y `orlant-sta-detalle-22dic`.
- **STA, Inasistencia y 3P, qué gestiones cuentan (v1.415.0, 23/12; regla definitiva de Edwin):** por caso y mes calendario, UNA: la última de ese mes, igual en el
  mes en curso y en los cerrados. Un caso regresado sigue contando con ella (en las bandejas sale disponible) hasta que otra del mismo mes la reemplace. Se calcula al leer (`server/orlant-gestiones-mes.js`), sin escribir nada, y es la misma
  cuenta en los dos tableros, los totales del cliente, las asesoras y «Ver gestiones». Prueba: `orlant-gestiones-mes-22dic.test.js`.
- **Festivo de la Virgen de Chiquinquirá (v1.401.1, 22/12; pedido del usuario):** 13/07/2026 y 12/07/2027, en una lista aparte (`MALLA_FESTIVOS_DEMANDADOS`,
  `public/js/malla-logic.js`) porque la Ley 2578 de 2026 está demandada. Se quita desde la Malla › «Festivos». Prueba: `malla-festivo-chiquinquira-22dic.test.js`.
  También en las vacaciones de Talento humano (v1.401.2), que tiene su propio calendario: `scripts/gestion-humana/th-festivo-chiquinquira.js`, y una prueba que compara los dos.
- **Piloto de Clínica Aurora al estilo del ORLANT nuevo (v1.403.0, 22/12; OK del usuario a la tabla):** la parte 1, las llamadas. Plan y partes en
  [`docs/plan-aurora-nuevo.md`](docs/plan-aurora-nuevo.md). Es el mismo motor con una ficha más (`ON_CAMPANAS` y `server/tablero-campanas.js`, ruta `/api/aurora/nuevo`):
  - `soloAdmin`: solo el administrador completo; a los demás, 403. El botón «Nuevo» sale según `piloto` de `GET /dashboard/clientes`. La tarjeta abre el tablero de siempre, que no cambia.
  - `comoSiempre`: usa las fórmulas de `trafico-logic.js` y las metas de «Umbrales», con sus tres colores. No usa las de ORLANT.
  - `aurora-nuevo-llamadas-22dic.test.js` compara los dos tableros, cifra por cifra.
  - **Parte 2 (v1.405.0, 23/12): WhatsApp y la salida por mes.** `/datos` suma `wpp`, `wrg` (cuántas conversaciones por día, cola y rango) y `salm` (la salida por mes, con `salidaCombinadaPorMes`).
    Los rangos y la salida se dibujan en `public/js/orlant-nuevo-siempre.js`. Prueba que compara: `aurora-nuevo-whatsapp-salida-23dic.test.js`.
  - **Parte 3 (v1.407.0, 23/12): Agendas e Inasistencia** (`agbases`, `inaesp`; `ON_PROPIAS` y `public/js/orlant-nuevo-aurora.js`). Leen las mismas rutas del tablero de siempre y usan sus mismas
    cuentas (`agendas-usuaria-logic.js`, `aurora-bases-logic.js`), sin cambios en el servidor. Prueba que compara las dos pantallas: `aurora-nuevo-agendas-inasistencia-23dic.test.js`.
  - **Parte 4a (v1.408.0, 23/12): Total tráfico, Tipificación, Encuestas y Calidad** (`ttrafico`, `tipif`, `encuestas` en `public/js/orlant-nuevo-aurora-mas.js`; Calidad es la del motor).
    Mismas rutas y cuentas de siempre; cada sección se suma a `OA_TIPOS`. La Tipificación pide las cifras ya sumadas (`/totales`), un canal por vez. Calidad ya responde en `/aurora/nuevo/calidad`,
    solo al administrador, y la columna «Observación» sale solo en las fichas `comoSiempre`. Prueba que compara las dos pantallas: `aurora-nuevo-parte4a-23dic.test.js`.
  - **Parte 4b (v1.409.0, 23/12): Errores, Gestión líneas internas y lo común.** `errores` y `lineasint` están en `public/js/orlant-nuevo-aurora-gestion.js`; las ventanas de Errores son las de
    `errores.js`. Lo común (variación, mes parcial, «Ver datos», «Exportar», «Actualizar datos» y el botón al mes con datos) está en `public/js/orlant-nuevo-comun.js`, solo para las fichas
    `comoSiempre`. Una sección nueva suma su hoja a `OC_HOJAS` y su base a `OC_MODULOS`. Prueba: `aurora-nuevo-parte4b-23dic.test.js`.
  - **Lista para abrirse, sin abrir (v1.431.0, 24/12; pedido del usuario):** `soloAdmin` sigue en `true`. Al quitarlo entran los mismos que abren su tablero de siempre (`puedeVer` con `comoSiempre`). En
    `/aurora/nuevo/calidad`, el cliente recibe «Asesor N» y `asesores: false` (la pantalla no dibuja nada por asesor), y el rol CALIDAD ve toda la campaña, como en `GET /monitoreos`
    (`_calVeAsesores` y `_calSoloPropios`, `server/orlant-nuevo.js`). Qué ve cada uno y qué falta decidir: plan, § 6. Prueba: `aurora-apertura-cliente-24dic.test.js`.
- **Clínica Aurora, qué cuenta (v1.417.0, 23/12; respuestas de Edwin):** en `SALIDA_POR_CLIENTE` (`server/tipificaciones.js`) y solo para Aurora. `colasDeSalida`: Confirmaciones y Recordaciones cuentan solo
  como salida; Total tráfico no las suma como entrada, y «Tráfico de WhatsApp» conserva sus tres colas. `sinCodificaciones`: «PRUEBA» no cuenta en la Tipificación, la salida ni Total tráfico. Son filtros al
  leer, sin borrar nada, y valen en los dos tableros. El nivel de servicio queda como estaba. Prueba: `aurora-respuestas-edwin-23dic.test.js`.
- **Piloto de Hospital La María al estilo del ORLANT nuevo (v1.411.0, 23/12; OK del usuario al plan):** una ficha por sede en el mismo motor (`/hlm-castilla/nuevo` y `/hlm-sede33/nuevo`; el padre no
  lleva). Solo el administrador; el tablero de siempre no cambia. Plan: [`docs/plan-hlm-nuevo.md`](docs/plan-hlm-nuevo.md).
  - Secciones: llamadas, Total tráfico, Tipificación, Calidad y lo común de Aurora. Calidad por sede con la regla de siempre (`server/calidad-sedes.js`), en el servidor.
  - `pendiente` en la ficha: WhatsApp y salida dicen qué falta definir (Edwin), sin ninguna cifra. Con datos, se ven solos.
  - `hlm-nuevo-23dic.test.js` dibuja los dos tableros con los mismos datos y compara sus cifras.
- **Piloto de MOBILIZE al estilo del ORLANT nuevo, completo (tres partes: v1.420.0, v1.429.0 y v1.430.0, 24/12; OK del usuario al plan):** Tráfico Inbound, con Eficacia y Solución en primer contacto, Llamadas
  únicas, Tráfico Outbound, Flujo por hora, Tipificación, Encuesta y Calidad. Solo el administrador (`/mobilize/nuevo`, 403 a los demás); el tablero de siempre no cambia. Plan, comparación y lo que falta: [`docs/plan-mobilize-nuevo.md`](docs/plan-mobilize-nuevo.md).
- **Piloto de MOBILIZE al estilo del ORLANT nuevo, partes 1 y 2 de 3 (v1.420.0 y v1.429.0, 24/12; OK del usuario al plan):** Tráfico Inbound, con Eficacia y Solución en primer contacto, Llamadas únicas, Tráfico
  Outbound, Flujo por hora y Calidad. Solo el administrador (`/mobilize/nuevo`, 403 a los demás); el tablero de siempre no cambia. Plan, comparación y lo que falta: [`docs/plan-mobilize-nuevo.md`](docs/plan-mobilize-nuevo.md).
  - Lo suyo está en `public/js/orlant-nuevo-mobilize.js`. `/datos` trae además `ef` y `fcr`: los mismos conteos de siempre, por día (`eficaciaPorDia`, `encuestasFcrPorDia`).
  - Dos opciones nuevas de la ficha: `textos` (sus palabras, como «ingresadas») y `soloTitulos` (tarjetas solo con la cifra y el título, pedido de Edwin de noviembre).
  - La parte 2 está en `public/js/orlant-nuevo-mobilize-mas.js` (`unicas`, `salidas` y `horas` en `OA_TIPOS`), con las rutas, los permisos y las cuentas de siempre: ninguna ruta nueva. Lo que depende de los filtros se
    pide al pintar, y un mes ya pedido no se vuelve a pedir. «Conectada» queda como en «Llamadas Únicas y de Salida» hasta que responda Edwin.
  - La parte 3 está en `public/js/orlant-nuevo-mobilize-encuesta.js` (`tipllam` y `encuesta`), también sin rutas nuevas. «Entrada o salida» manda `tipoInteraccion`, el filtro «Tipo» de hoy. «Preguntas de la encuesta» y
    «Monitoreo» son las ventanas de siempre (`encuesta.js` y `encuesta-monitoreo.js`), con los filtros que se ven. Las tarjetas de la salida y las hojas de la encuesta salen de las mismas funciones que usa el de siempre.
  - `mobilize-nuevo-24dic.test.js`, `-parte-b-24dic` y `-parte-c-24dic` corren el código de los dos tableros con los mismos datos y comparan cada cifra (`tests/helpers/mobilize-comparar.js` y `mobilize-comparar-c.js`).
- **Revisión visual de tableros (v1.400.0, 22/12):** los 11 fallos de Clínica Aurora, corregidos en la pieza común de los tableros de siempre, con el mes de arriba igual al
  de adentro y «N más ›» en las pestañas del teléfono (`docs/revision-visual-tableros.md`). No se ha revisado otro tablero.
- **STA, retirados que vuelven con una carga (v1.395.0, 22/12; pedido de Edwin):** la carga reactiva las autorizaciones retiradas que trae, con su gestión
  y su asesora, y «Revertir» las deja como estaban (tabla `sta_reactivaciones`). Prueba: `sta-reactivar-retirados-22dic.test.js`.
- **ORLANT nuevo, pedidos de Edwin del 21/12 (v1.383.0 a 1.386.0):** Servicio Inbound con seis tarjetas y su gráfica, uso del
  menú en % y todo con los filtros (`ON_SI`, `onSiSerie`; el IVR guarda OK y colgadas por opción desde la corrida del 22/12);
  Agendas con filtro por mes; Equidad con «Total» (`scripts/orlant/eq-total.js`); STA con el diseño del tablero y los servicios
  de cada codificación (`orlant-nuevo-sta.js`, `orlant-nuevo-sta-logic.js`; Gestión STA no cambia).
- **SGSI S8, segunda etapa (v1.382.0 a 1.382.2 y 1.385.1, 21/12):** la plataforma y las apps de Edwin sin manejadores en línea
  (`public/js/acciones.js`, `data-on…=`). Todo Shadow DOM nuevo llama a `Acciones.escuchar(raíz)` (lo exige `sgsi-s8-acciones-21dic.test.js`).
- **CSP estricta OBLIGATORIA (v1.387.0, 21/12, OK del usuario):** el navegador bloquea todo manejador en línea. Se revierte sin
  tocar código con `CSP_ESTRICTA=0` en SSM o `PUT /api/seguridad/csp-modo` (`server/csp-modo.js`; pasos en `docs/infraestructura.md`).
- **Infondo y Clínica Bivett por API (v1.388.0 a v1.391.0, 21/12), ENCENDIDAS por el usuario:** `flujo,cdr` a las 7:00 con el día anterior, por
  el camino de HLM (`infondo_real`, skill 4157; `bivett_real`, skill 4343). Cargadas de julio al 20/12 (Bivett desde el 30/07, su primera
  llamada). Yepes y Sascha: solo plan (`docs/plan-campanas-api.md`). CARTERA no entra por ahora.
- **Tablero básico de Infondo y Clínica Bivett (v1.393.0, 21/12; pedido escrito del usuario):** ficha con `basico: true` en `ON_CAMPANAS` y
  `server/tablero-campanas.js`. Llamadas de entrada con los indicadores de HLM, por día y por mes, y Calidad; sin salida ni WhatsApp; metas
  «sin definir». Se abre desde la tarjeta (`TABLEROS_DIRECTOS`). Lo ven el administrador, GERENCIA por su rol y quien supervisa la campaña
  (`puedeVer`, `server/routes/orlant-nuevo.js`). Prueba: `tablero-basico-21dic.test.js`.
- **Infondo y Clínica Bivett, Tipificación y salida (v1.433.0, 28/12; reunión con Edwin):** «Detalle por día» es la octava tarjeta (`detalleTarjeta`) y la sección `tipcdr` (`orlant-nuevo-basico.js`) trae la torta con dos tarjetas,
  Entrada y Salida, y filtro de skill; Gerencia no la ve. De la misma `cdr_1` se guarda la salida (`sedeHlm.salida`), que llega sin skill; «PRUEBA» sigue fuera. Julio a noviembre se vuelve a pedir una vez, con `modulo: cdr`
  (`RECARGA_SALIDA`). Prueba: `infondo-bivett-tipificacion-28dic.test.js`.
- **Notificaciones: campana y sonido (v1.448.0, 30/12; pedido del usuario):** `notificaciones.js` pone la campana en las cuatro barras y toca `audio/aviso.wav` (propio, 19 KB, lo hace `scripts/sonido/generar-aviso.js`). Las reglas
  están en `notificaciones-logic.js`. Usa las consultas de siempre: `/tickets/contador` y `/monitoreos/mios/nuevos` traen también `ultimo`, el número de la más nueva sin ver. No hay consultas nuevas ni cambios en la CSP. Las pestañas del
  mismo usuario comparten en `localStorage` lo último que sonó. Otra fuente, como el chat interno, se conecta con `notifRegistrar` y `notifRecibir`, sin tocar ese archivo. Prueba: `notificaciones-sonido-29dic.test.js`.
- **Infondo, su logo (v1.445.0, 29/12; pedido del usuario):** en la ficha de `orlant-nuevo-logic.js`, con `img/clientes/infondo-logo.png` y su `@2x`, sin el fondo azul con que llegó. Bivett sigue con su nombre. Prueba: `infondo-logo-29dic.test.js`.
- **Infondo y Clínica Bivett, lo común (v1.437.0, 28/12; pedido del usuario y de Edwin):** Exportar, «Ver datos», variación contra el mes anterior y mes parcial, con `orlant-nuevo-comun.js`. En la ficha es `comun`, aparte de `comoSiempre`: no
  les cambia las cuentas, no les pone metas y no les da «Actualizar datos». La codificación «PRUEBA» sale de la Tipificación al leer (`sinCodificaciones`, `server/tipificaciones.js`); en la base sigue. Por eso la entrada de la Tipificación tiene
  unas pocas llamadas menos que las contestadas del Tráfico. Prueba: `infondo-bivett-comun-28dic.test.js`.
- **Chats que se abren un día y se cierran otro (v1.436.0, 28/12; OK del usuario):** `chat_1` llega por el día del cierre y la Tipificación cuenta por el de apertura. En ORLANT y Aurora reales (`sumarCierres`), la corrida suma esos
  chats a su día (`server/chats-cierre.js`, columna `tipificaciones.cierre`), sin consultas nuevas y sin borrar nada. No toca un día cargado a mano ni los meses manuales. Prueba: `chats-cierre-dia-siguiente-28dic.test.js`.
  **Diciembre y el 30/11 de ORLANT, recuperados el 29/12** (1 consulta por campaña): ningún chat perdido ni repetido.
- **Consultorio Dr. Julián Molano (v1.394.0, 21/12):** destino `molano_real` listo y **apagado** (`flujo,cdr`, solo la skill 4054). Red y «Probar» hechos. Sus dos colas
  de WhatsApp (4044 y 4371) quedan fuera. La prueba del 18/12 salió bien, pero ese día no hubo llamadas: falta probar un día que sí tenga (OK del usuario).
  Prueba: `molano-carga-21dic.test.js`.
- **Tablero del ORLANT nuevo por ficha de campaña (v1.388.1, 21/12):** `ON_CAMPANAS` (`public/js/orlant-nuevo-logic.js`) y
  `server/tablero-campanas.js`; ORLANT se ve igual.
- **WhatsApp de los días sin llamadas (v1.389.0, 21/12):** ORLANT y Aurora perdían los chats de `skill_1` cuando el día no traía llamadas
  (domingos y festivos). Corregido; diciembre recuperado (ORLANT +75 chats, abandono 1,85 %; Aurora +36 chats, 25 abandonados). El encabezado dice «Consultado: … sin datos nuevos».
- **Escaneo de la imagen de Docker en la CI (#1267, 21/12):** solo avisa. Las 18 altas del sistema base quedaron en 0 con el #1273 (v1.391.1).
- **SGSI D12 (v1.381.1, 21/12):** better-sqlite3 13, con su binario dentro del paquete.
- **Botón «Wolkvox» en el ORLANT real (v1.381.0, 21/12; pendiente #2, OK del usuario):** solo el administrador completo; estado,
  «Diagnóstico de red» y «Probar» sin `skill_7` (`SIN_SKILL7` en `server/routes/wolkvox.js`, también HLM); «Ejecutar ahora»
  oculto en ORLANT (`wvEjecutarVisible`). Prueba: `wolkvox-boton-orlant-21dic.test.js`.
- **Encuesta de MOBILIZE sin la cuenta «Pruebas» (v1.380.4, 21/12; pendiente #4):** filtro al leer (`clausulaSinPruebas`,
  `server/encuestas.js`, y Calidad de encuestas), sin borrar filas. Prueba: `encuesta-sin-pruebas-21dic.test.js`.
- **IVR del ORLANT real (v1.391.3, 21/12; definición de Jhojan):** abandono = `hungup` ÷ llamadas al IVR sin PULSE; no cuentan como abandono
  «Conocer sede» ni la opción de WhatsApp de 3P. Enrutamiento = con `dn_transfer` ÷ llamadas al IVR, sin esas dos opciones (`onSiFilas`,
  `server/wolkvox-ivr.js`). Diciembre (1 al 20): abandono 7,0 % y enrutamiento 74,0 %.
- **«ID / Llamada» de Calidad sin letras (v1.380.3, 19/12; pendiente #8, decisión del usuario: todas menos SASCHA FITNESS):**
  `server/calidad-id-llamada.js`; al crear, al editar solo si el ID cambia, y en la carga masiva (todo o nada, `filasIdConLetras`,
  sin repetir el valor). El monitoreo 1265 de HLM no se corrigió (se decide aparte). Prueba: `calidad-id-llamada-sin-letras-19dic.test.js`.
- **Carga masiva de Calidad con la regla del formulario (v1.380.2, 19/12; pendiente #3 de la auditoría):** con una plantilla
  `completoObligatorio`, un monitoreo con ítems sin calificar rechaza toda la carga (400, nada guardado) con la fila del Excel
  (`filaExcel`) y el ítem (`filasSinCalificar`, `server/routes/calidad.js`). Prueba: `calidad-masiva-sin-calificar-19dic.test.js`.
- **Respaldos en S3 (v1.373.0, 17/12; decisión del usuario):** diarios 90 días y uno mensual 24 meses. `scripts/backup.js` sube el del día
  1 también a `db-backups-mensual/`. El permiso y la regla ya están en AWS (los puso el usuario el 17/12). Falta ver la
  copia del 01/01/2027: `docs/pendientes.md`.
- **Talento humano: Indicadores de impacto desde las fichas (v1.374.0, 18/12; pedido del usuario):** hijos de la ficha; cabeza de hogar y
  primer empleo (`impCabeza`, `impPrimer`) se guardan al importar la base demográfica; el formulario 🌱 queda para el régimen de origen y,
  si se llena, manda. Cada indicador sobre quien tiene el dato. Reemplazos en `scripts/gestion-humana/th-indicadores-impacto.js`.
  Falta: reimportar la base en producción (lo hace el usuario) y que Jairo confirme la regla del primer empleo (`docs/pendientes.md`).
  Prueba: `th-indicadores-impacto-18dic.test.js`.
- **Talento humano: importar empleados desde Excel (v1.372.0, 17/12; pedido del usuario):** botón en Empleados con vista previa
  obligatoria; nada se guarda antes de confirmar y una ficha existente solo cambia si se marca. Usa las reglas de la ficha
  (`validate`) y las listas de Administrativo. Código en `scripts/gestion-humana/th-importar-empleados.app.js`, que inserta el
  generador en lugar de la `importX` del HTML de Edwin (guardaba sin preguntar y ningún botón la llamaba).
  Prueba: `th-importar-empleados-17dic.test.js`.
- **«Mis resultados» muestra el motivo y la causa (v1.369.0, 16/12; ticket #8, aprobado por Edwin para todas las campañas):**
  tarjeta «Por qué se afectó tu nota» en «Ver detalle» (`mrMotivos`, `public/js/mis-resultados.js`): ítems afectados, motivo
  escrito y causa. El asesor recibe una lista cerrada de campos (`CAMPOS_PARA_ASESOR` y `EXTRAS_PARA_ASESOR`,
  `server/privacidad-asesor.js`); la del cliente no cambió. `mis-resultados-motivo-causa-16dic.test.js` recorre todas las
  rutas GET como cliente y como asesor.
- **SURA: editar un monitoreo revisa los mismos textos que crearlo (v1.368.1, 16/12; pedido del usuario):** causa, estrategia,
  motivo escrito y tipificación del sistema pasaban sin revisar al editar. Una sola lista para crear y editar
  (`EXTRAS_REVISADOS`, `server/routes/calidad.js`); al editar solo cuenta el texto que cambia (`textoSiCambia`).
- **Costos de ausentismo busca en los empleados (v1.368.0, 16/12; pedido de Edwin):** «Registrar evento» de Talento humano
  sugiere y encuentra a los empleados por nombre o cédula (sin tildes ni puntos) y llena nombre, cédula y cargo de la ficha;
  área y tipo de trabajador, del último evento de esa persona (decisión del usuario: la ficha no los tiene). Antes solo
  buscaba en los eventos (`AUS`), nunca en los empleados (`DB`). Reemplazos en `scripts/gestion-humana/th-ausentismo-empleados.js`,
  que aplica el generador; el HTML de Edwin no estaba en este equipo y el archivo generado recibió esos mismos reemplazos.
  Prueba: `th-ausentismo-empleados-16dic.test.js` (el formulario generado en una VM con un DOM de mentira).
- **SURA, Televentas con internet lento (v1.450.3, 30/12; pedido del usuario, punto 56):** `cargar()` va por etapas. Primero `GET …/ventas-livianas` (las ventas de todos los meses sin la lista de clientes ni su identificación, unos 90 KB), con lo que ya sirven Cumplimiento, Agentes y Tipificaciones; las bases completas se arman aparte y reemplazan lo que se ve solo cuando están todas.
  El tablero ya no pide SheetJS al abrir (`API.excel` lo espera quien lo usa) y el código que reemplaza la cédula pasó de 18 a 10 letras: era dos tercios de la descarga. `_stvInsistir` y `_stvAviso` (`sura-televentas.js`) dan «Reintentar»; la hoja de estilos (`_stvHoja`) es parte de la carga y, mientras no se haya visto nada, cada intento arma el tablero de cero; `cargaRepetida` no guarda dos veces lo mismo; la ruta de SURA tiene 290 s para recibir el Excel. Lo del tablero va en el generador. Prueba: `sura-internet-lento-30dic.test.js`.
  «Mis resultados» (todas las campañas) dibuja en `#mr-cuerpo` solo cuando ya llegó y avisa en `#mr-aviso`. Cerrar sesión no recarga la página: `mrAlSalir()` y `stvAlSalir()` (desde `doLogout` y «Ver como») dejan el portal y el tablero como recién abiertos, y una respuesta pedida con otra cuenta se descarta (`yo !== currentUser`). Lo nuevo que pida datos en esas pantallas lleva la misma revisión.
- **Inventario, cada formulario se nombra solo a sí mismo (v1.450.2, 30/12; pedido del usuario):** el de «Torres» se titulaba «Torre / todo en uno» (así se pidió el 28/12), pero el todo en uno tiene su propio tipo. Torre dice «Torre»; el tipo que se llama «Todo en uno» (`INV_EQUIPOS.esTodoEnUno`, por su nombre) dice «Todo en uno» y «Serial del todo en uno». El rango de códigos, la regla del equipo completo y la ayuda del Excel siguen hablando de los dos. La llave del serial no cambia y «Serial de la torre» queda como otro nombre de esa columna. Lo aplica el generador (`TODO_EN_UNO`). Prueba: `inventario-torre-30dic.test.js`.
- **Inventario, los nombres completos en el PDF del acta (v1.450.1, 30/12; pedido del usuario):** el cuadro «Datos del agente» (`block`, en `pdfActa`) dibujaba solo el primer renglón. Un dato que no cabe en uno va en dos de 8,5 puntos en la misma fila; la fila solo crece con tres o más. Con datos cortos el PDF es idéntico. Lo aplica el generador (`DATOS_APP`). Prueba: `inventario-nombres-pdf-30dic.test.js`.
- **Inventario, «Cambiar» un elemento (v1.450.0, 30/12; pedido del usuario):** `openCambio` y `doCambio` (`inventario-gh.js`) ya existían en el HTML de Edwin sin un botón que los llamara. Ahora salen en la ficha y en «Asignados»: por otro libre de la misma categoría, con motivo, en un solo guardado y con UNA acta de cambio. Lo aplica el generador (`CAMBIO_APP`, `CAMBIO_GH`, `CSS_CAMBIO`). Prueba: `inventario-cambio-30dic.test.js`.
- **Inventario Sistemas, «Una sola acta con todo» (v1.449.0, 30/12; pedido de Sistemas):** un acta de entrega con todo lo asignado hoy. Al generarla anota qué actas de entrega pendientes cubre por completo (`cubre`); al subirla firmada quedan firmadas con el mismo archivo
  (`firmada.con` y `firmada.nota`). Un acta cerrada con otra no borra el archivo al anularse; si se quita la firma de la única, o se anula, vuelven a pendientes. El PDF lista las que reúne (`enPdf`) y lleva las firmas con su texto (`hasta`); el de las demás actas no cambia. Todo está en `inventario-acta-unica.js`, a mano; el generador solo pone dónde se usa (`UNICA_APP`, `UNICA_GH`). Prueba: `inventario-acta-unica-29dic.test.js`.
- **Inventario Sistemas, «Descargar el acta al guardar» (v1.447.0, 29/12; pedido de Sistemas):** casilla en las ventanas de entregar, recibir, recibir todo y cambiar. Sin marcar, el acta se crea igual (número del servidor, «Por firmar») y no sale el PDF.
  Lo último que eligió cada cuenta queda en el servidor (`inv_preferencias`, `PUT /inv/preferencias`; llega en `GET /inv/estado` como `descargarActa`). La casilla está en `inventario-codigos.js` (`INV_COD.casilla`), a mano; el generador solo pone dónde se usa (`DESCARGA_GH`).
  «Generar acta manual», «Completar acta» y «PDF» descargan siempre. Prueba: `inventario-acta-descarga-29dic.test.js`.
- **Inventario Sistemas, equipos completos (v1.444.0, 29/12; pedido de Sistemas):** la tarjeta «Equipos asignados» cuenta personas con el equipo completo y abre la vista del mismo nombre (`CUR='equipos'`): quiénes lo tienen completo
  y qué les falta a los demás. La regla está solo en `REGLA`, en `public/gestion-humana/inventario-equipos.js` (a mano, se carga antes de la app); el generador solo pone dónde se llama (`EQUIPOS_APP`). El menú y la lista «Asignados» siguen
  contando elementos. Solo lee. Prueba: `inventario-equipos-completos-29dic.test.js`.
- **Inventario Sistemas, el código lo pone el servidor (v1.410.0, 23/12; pedido del usuario):** consecutivo y por rangos (`public/gestion-humana/inventario-rangos.js`, la misma tabla para
  el navegador y el servidor). `server/inv-codigos.js` lo asigna dentro de la transacción del guardado; `inv_codigos.codigo` es la llave y nunca se borra. Un activo nuevo llega con una marca
  («Por asignar (id)») que el servidor cambia por el definitivo. Un código fuera de rango, repetido o cambiado a mano: 422, y no se guarda nada.
  - Entre los equipos administrables, el rango sale del tipo de cada uno: switch, router y access point, en 50001 (con telefonía e impresoras); los demás, en 70001 (decisión del usuario, 23/12).
  - Los activos de antes conservan su código (`inv_codigos_previos`, migración `inv23dic_codigos_existentes_v1`). Los que no son de su rango dicen «Código anterior a los rangos» y no se renumeran nunca, ni
    al cambiarles el tipo. Su número, y el de los eliminados antes (historial y copias), queda apartado: no se le da a otro.
  - Pantalla: `inventario-codigos.js` (a mano) y los reemplazos `CODIGOS` del generador. Excel con vista previa y carga reversible (`inv_cargas`). Un tipo propio lleva su rango en `tipos[].rango`.
  - Rutas: `GET /inv/codigos`, `POST /inv/codigos/revisar`, `POST /inv/cargas/:id/revertir`, con los permisos de siempre. Prueba: `inventario-codigos-23dic.test.js`.
- **Inventario Sistemas, código por propietario y varios a una persona (v1.416.0, 23/12; pedido de Jhojan):** lo de arriba vale para lo de InConexion. Un alquilado (`esAlquilado`: cualquier otro
  propietario) lleva el código del proveedor, escrito a mano y obligatorio: `inv_codigos_proveedor`, único por `clave` (sin mayúsculas ni espacios de más) contra todo el inventario.
  - Al cambiar de propietario cambia el código. El que puso el sistema no le sirve a un alquilado; el que escribió una persona, sí. Nada se renumera solo: `porCorregir` (en `GET /inv/codigos`) dice qué
    alquilados tienen uno del sistema o ninguno. Una copia restaurada (`copia: true`) deja cada código como venía.
  - Entregas: varios por persona, también del mismo tipo (`VARIOS` del generador). El servidor las vuelve a mirar (`revisarEntregas`, `server/inv-estado.js`), menos en cargas y copias.
  - Migración `inv23dic_codigos_proveedor_v1`: solo anota. Prueba: `inventario-propietario-23dic.test.js`.
- **Inventario Sistemas, revisión a fondo (v1.418.0, 24/12; pedido del usuario):** unos 30 arreglos. Los del código de Edwin son pares [antes, después] del generador (`REVISION_APP`, `REVISION_GH`; los estilos,
  `CSS_REVISION`), aplicados igual a lo que se sirve: si Edwin manda otro HTML, vuelven solos.
  - El número de un acta nueva es una marca («Por asignar (id)»), como los códigos: lo pone `numerarActas` (`server/inv-estado.js`) al guardar, en la misma transacción. El PDF sale después (`INV_COD.numeradas`).
  - Una copia restaurada o una carga revertida devuelve también los códigos que ya estaban repetidos (`asignar(…, vuelven)`, `server/inv-codigos.js`). Para lo nuevo, la regla sigue igual.
  - Prueba: `inventario-revision-23dic.test.js`, una por arreglo.
- **Inventario Sistemas, actas y campañas (v1.419.0, 24/12; pedido del usuario):**
  - **El número de un acta eliminada no se reutiliza nunca:** `inv_actas_mayor` guarda el mayor de cada año y no baja (`numerarActas`, `server/inv-estado.js`). La migración `inv24dic_actas_mayor_v1` anota los que ya se
    usaron (actas, historial, respaldos y cargas) y no cambia ninguna. Una copia o una carga revertida trae las suyas con su número, que también cuenta.
  - **Las campañas del Inventario** (`DB.lists.operaciones`) son solo de ese módulo: no son las de SinCo. Sistemas las edita en «Ajustes y datos», «Departamentos / operaciones». «Flamingo» y «Practicantes» entraron por
    la migración `inv24dic_operaciones_flamingo_practicantes_v1`, que agrega solo las que falten. **Al entregar, la campaña es la «Operación» de la persona en Talento humano**, que es otra lista.
- **Inventario Sistemas, soportes de los equipos (v1.423.0, 24/12; pedido de Jhojan):** `server/inv-soportes.js` (tabla `inv_soportes`, aparte de `inv_estado`: copias, cargas y Excel no la tocan) y
  `public/gestion-humana/inventario-soportes.js` (a mano, se carga al final). El archivo va al S3 privado de las actas, en `actas/inventario/soportes/`. Rutas: `GET/POST /inv/soportes` y `GET/DELETE /inv/soportes/:id`,
  con los permisos de siempre. Cada soporte es del equipo con su identificador o, si ya no existe, del que hoy tiene su código. Prueba: `inventario-soportes-24dic.test.js`.
- **Inventario Sistemas, «Torre / Todo en uno» en un solo registro (v1.435.0, 28/12; pedido de Bryan):** en «Torres» y en los tipos propios de ese rango, un equipo lleva también el serial de la pantalla
  (`serialpan`). Todo opcional, también el serial de la torre. Sin teclado, mouse ni sistema operativo (v1.436.1, corrección de Bryan): si un equipo alcanzó a guardarlos (`SIN_USO`), no se borran, pero no se muestran ni se buscan. Los cambios al HTML van en el generador; el aviso de serial repetido, en
  `inventario-codigos.js`. Migración `inv28dic_serial_torre_opcional_v1`: solo quita lo obligatorio del serial en esos tipos. Prueba: `inventario-todo-en-uno-28dic.test.js`.
- **Inventario Sistemas, teclado y lector de pantalla (v1.428.0, 24/12):** `public/gestion-humana/inventario-teclado.js`, a mano y de último. Mira lo que se pinta (`MutationObserver`) y le pone el foco a filas, tarjetas y
  ventanas; no toca el código de Edwin ni lo que hace cada clic. Una vista o ventana nueva lo hereda sola. Prueba: `inventario-revision-soportes-24dic.test.js`, con `server/tests/inventario-pantalla.js`.
- **Inventario Sistemas, «Ubicación» con 3 campos opcionales (v1.367.0, 16/12; pedido de Edwin):** «Motivo / novedad»,
  «Fecha de retiro» y «Adicionales» (llaves `motivo`, `fecharet`, `adicionales`, que solo están en los grupos «Ubicación»)
  ya no se exigen al guardar ni llevan asterisco; Sede, Departamento y lo demás siguen obligatorios, como en el HTML de
  Edwin. Lo hace el generador (`UBICACION_OPCIONAL`, `scripts/gestion-humana/generar-inventario.js`); el HTML de Edwin no
  estaba en este equipo y el archivo generado recibió exactamente esos reemplazos. Prueba:
  `inventario-ubicacion-opcional-16dic.test.js` (esquemas reales del archivo generado y `reqCheck`).
- **Calidad acepta la cédula o el teléfono del paciente en los textos libres, menos en SURA (v1.366.0, 16/12; pedido del
  usuario, SURA por decisión de Edwin):** las observaciones, el motivo, la causa, la estrategia y la tipificación sistema ya
  no se revisan en ninguna campaña salvo SURA (crear, editar, carga masiva y Calidad de encuestas). SURA sigue con la
  revisión de siempre (`CAMPANAS_CON_REVISION_PACIENTE`, `server/routes/calidad.js`). Ese texto solo vive en `monitoreos`:
  nunca llega a la cuenta de cliente, ni al Historial, ni a los logs. Los campos de la plantilla salen al cliente por una
  lista cerrada (`EXTRAS_PARA_CLIENTE`, `server/privacidad-cliente.js`); antes le llegaba «Tipificación sistema».
  `calidad-observaciones-documento-16dic.test.js` recorre todas las rutas GET como cliente. `datos-paciente.js` queda para
  SURA y el «Plan de acción» de Errores.
- **Malla de turnos, «Equipo Sistemas» (v1.404.0, 23/12; pedido del usuario):** va por cuenta, no por el rol. `mallaEquipoSistemas` (es del equipo: ve su turno en «Mi malla», `M.miMalla`)
  y `mallaAdminSistemas` (arma esa malla y ninguna otra), con sus casillas en «Editar usuario». La migración `malla22dic_equipo_sistemas_v1` marca las cuentas 43 y 44 (equipo) y 45
  (administra). Prueba: `malla-equipo-sistemas-22dic.test.js`.
- **Malla de turnos, una cuenta limitada a «Equipo Calidad» (v1.365.0, 16/12; pedido del usuario):** permiso
  `mallaSoloCalidad` de la cuenta, no del rol (casilla en «Editar usuario», solo para ADMIN). Solo quita acceso: ninguna
  campaña, ni festivos ni tipos de excepción. La migración `malla16dic_solo_calidad_cuenta_v1` se la pone a la cuenta id 40.
  Las rutas deciden con `M.puedeLeer`, `M.puedeEditar` y `M.administra` (`server/malla.js`), nunca con `isFullAdmin`.
- **Retirar autorizaciones de Gestión STA (v1.364.0, 16/12; pedido de Edwin):** tarjeta en «Cargar base», solo para el
  administrador completo. Marca reversible (`sta_casos.retiroId` → `sta_retiros`): no se borra nada, el caso sale de todas las
  lecturas y Excel, no se gestiona, no vuelve a entrar con una carga y «Devolver» lo deja igual. «Revisar» no escribe; antes
  de retirar se hace un respaldo completo en `data/antes-de-retirar-sta/`. `sta-retirar-autorizaciones.test.js` falla si una
  consulta nueva de `sta_casos` no excluye los retirados. **Hecho en producción el 16/12 a las 12:07:** las 2.834 de Edwin,
  12.779 → 9.945 (retiro 1; se puede devolver completo).
- **Aviso de versión nueva abajo (v1.363.3, 16/12; pedido del usuario):** arriba tapaba la X de la Malla. En producción
  medía 66 px en escritorio y 127 px a 375 px. Ahora va fijo abajo:
  - `version-nueva.js` deja su alto real en `--version-nueva-alto`, con la clase `version-nueva-visible` en `<html>`, y lo
    vuelve a medir con `ResizeObserver`;
  - `version-nueva.css` hace que cada capa fija de pantalla completa termine encima del aviso: el `bottom` de los overlays,
    el alto de las ventanas de 100dvh, el alto máximo de los diálogos centrados, el menú del celular, el toast, la franja
    de «Ver como» y el final de la página;
  - las apps con Shadow DOM (STA, Equidad y Televentas) reciben un `<style>` después de su hoja generada.

  Sin aviso no cambia nada. `aviso-version-abajo-16dic.test.js` falla si una capa nueva queda por fuera. Revisión local en
  escritorio y a 375 px: 0 controles tapados.
- **Malla verificada en producción (16/12, 9:21, solo lectura):** #1193 y #1194 desplegados (1.363.1 y 1.363.2). Scroll, X,
  panel del día y «Mi malla» con el rol Calidad funcionan. Las 3 fallas de scroll táctil eran falsas: el gesto sintético
  de CDP no desplaza contenedores internos con emulación de celular, y con toques reales sí baja. Detalle en la bitácora.
- **MOBILIZE y HLM con los botones de mes de ORLANT y Aurora (v1.363.0, 15/12):** `GD_CLIENTES_MESES_POR_PESTANA` suma
  MOBILIZE y las tres campañas de Hospital La María (la madre y sus dos sedes): sin el MESES del encabezado, cada pestaña con
  su fila de meses (Fase E2); Calidad sin botones.
- **ORLANT nuevo, «Por día / Por mes» en Tráfico Inbound (v1.362.0, 15/12):** el selector de Outbound sale en el flujo, en la
  gráfica de cada indicador, en Talk (antes un interruptor), en chats al mismo tiempo y en No conectadas; uno solo para toda la
  pestaña (`_on.mes`). Por mes, cada cifra sale de todas las filas del mes con la fórmula del día (`onSerieMetrica`, `porMes`).
- **Calidad, carga por Excel (v1.361.2, 15/12):** avisa los ítems de la plantilla que el archivo no trae y reconoce
  encabezados con salto de línea. Plantillas nuevas de Aurora (versión 2: 14 ítems, 6 críticos) y HLM Castilla (versión 2:
  15 ítems, 5 críticos) importadas el 15/12; los 230 monitoreos de antes siguen con su nota y su plantilla.
- **ORLANT nuevo, revisión de Outbound y No conectadas (v1.361.1, 15/12):** en producción, llamadas manuales, chats de salida y
  no conectadas son iguales al ORLANT de siempre, mes a mes (julio a diciembre). Desde el 15/12, no conectadas de noviembre
  completas (2.296, igual que el HTML) y de agosto a noviembre con timbre y resultado («Ejecutar ahora» en 2 tandas por mes).
  Los chats cuentan el día en que se abrieron y salen del TMO con 24 h o más de apertura a cierre (regla del HTML).
- **ORLANT nuevo, «No conectadas» (v1.361.0, 15/12):** `llamadas_no_conectadas` guarda también `resultado` (RESULT) y
  `timbreSeg` (RING_TIME), solo de ORLANT (migración aditiva `orlant15dic_no_conectadas_detalle_v1`). Salen de la misma
  consulta diaria `cdr_5`: sin consultas nuevas. Tarjeta en Inbound › Llamadas y en Outbound › Llamadas. Los días de antes
  no tienen timbre ni resultado (`NULL`, «—»). El destino «pruebas» no cuenta en ORLANT.
- **ORLANT nuevo, «Tráfico Outbound» (v1.360.0, 15/12; HTML de Edwin del 15/12):** llamadas y chats de salida en el
  campo `salida` de `/api/orlant/nuevo/datos` (misma caché y mismos permisos; sin migración ni consultas nuevas).
  Cálculos en `public/js/orlant-nuevo-salida-logic.js` y pantalla en `orlant-nuevo-salida.js`. Campaña = llamada
  `outbound_ma` con SKILL_ID propio. Comparado con su HTML (sus datos, en local): tarjetas iguales. Afuera: intentos por
  registro (no se guardan teléfonos) y lo que el HTML marca pendiente. Domingos y festivos se muestran (decisión del 10/12).
- **ORLANT nuevo justo después de un deploy (v1.359.3, 15/12; pedido del usuario):** el hilo aparte del precalentado
  arma primero el ORLANT nuevo y lo entrega apenas lo tiene, en un mensaje aparte de la misma lectura; empieza a los
  500 ms del arranque (antes, a los 3 s), o antes si alguien abre el tablero. Si la caché está vacía, la ruta espera
  lo que trae el hilo en vez de armarlo en el hilo principal (el 15/12 la primera apertura tardó 8,2 s y frenaba a
  todos). Si el hilo no lo va a traer (falla, se traba 30 s o los datos cambiaron), lo arma como antes. En local, con
  datos inventados: la ruta esperó 1,9 s y el hilo principal se atrasó como mucho 14 ms (armarlo ahí tomaba 2,1 s con
  todo frenado). **Medido en producción justo después del deploy (11:00):** el servidor atiende a los demás mientras
  tanto (sonda de `/api/health` en 109 ms), pero la primera apertura tardó 10,0 s (meta < 2 s, no cumplida). Justo
  después de un deploy, armarlo tarda 8 a 10 s en cualquier hilo (lo más probable: la base se lee del disco). Desde
  los 30 s, 465 a 489 ms. **Resuelto en la v1.371.2 (17/12):** el servidor guarda la respuesta
  en disco y la carga al arrancar (`server/orlant-nuevo-disco.js`). Medido justo después de un deploy: la primera apertura
  tardó 0,7 s. Si el deploy cambia el código de ese tablero o trae una migración, esa vez se arma como antes (~10 s).
- **ORLANT nuevo más rápido (v1.359.2, 15/12; plan del 14/12):** `GET /api/orlant/nuevo/datos` (1,2 a 6,6 s en
  producción el 14/12) sale de la caché de opciones, ya en texto, igual byte a byte y con `private, no-store`. Se vacía
  con cualquier cambio de datos y el precalentado la deja lista en el hilo aparte. Agendas en una sola pasada y, en el
  navegador, menú completo y esqueleto apenas llega cada respuesta. En producción (15/12, 9:51, en caliente): los datos
  en 120 a 420 ms (espera del servidor ~110 ms, de eso ~80 de red) y el tablero listo en 443 a 512 ms; lo que queda es
  bajar 204 KB tras un rato quieto (~290 ms). Justo después de un deploy, la primera apertura (en los primeros
  segundos) tardó 8,2 s: la caché está vacía hasta que termina el precalentado; desde los 30 s, 437 a 463 ms. Opciones
  para bajar más y para el arranque: `docs/historico/pendientes-hasta-2026-12-23.md` (15/12).
- **Gestión STA con lectura parcial (#1112, v1.334.5, 09/12):** después de cada acción, el supervisor pide solo los
  casos que cambiaron (`GET /estado?desde=<rev>&epoca=<época>`), no los ~7,1 MB de todos los casos. En local, con 7.000
  casos inventados: sin cambios, de 7,29 MB · 237 ms a 0,00 MB · 12 ms; después de asignar 200, a 0,21 MB · 20 ms.
  Mergeado a las 9:52 con `--match-head-commit` y desplegado (1.334.5 en `/api/health`). **Medido en producción a las
  10:57** (Brave, solo lectura): la lectura completa pesa 8,3 MB de JSON (378 KB por la red, 423 ms de servidor) y la
  parcial, 7,9 KB (2 KB, ~90 ms); volver a abrir, ~160 ms.
- **ORLANT nuevo, F1 (#1125, v1.343.0, 10/12; pedido del usuario):** botón «Nuevo» en el tablero de ORLANT (mismos roles,
  también el cliente; ve el nombre real de los asesores desde v1.347.0). Abre el HTML de Edwin (`Plataforma_Llamadas_Orlant.html`, fuera del repo) con
  nuestro diseño: Tráfico inbound de llamadas con sus 9 tarjetas, gráfica, tabla y «Ver más» (motivos, ACW, talk).
  Solo datos reales (`GET /api/orlant/nuevo/datos`, solo lectura). El ACW y las llamadas de `agent_1` se guardan desde
  el 10/12 (sin consultas nuevas; ⛔ el histórico, unas 105 consultas, no se hace). Siguen F2 (WhatsApp), F3 (Agendas
  e Inasistencia) y F4 (Calidad).
- **ORLANT nuevo, F2 (#1126, v1.344.0, 10/12):** canal WhatsApp («Llamadas / WhatsApp» arriba, cada canal con sus colas): 9
  tarjetas, flujo, tiempo de respuesta (0–3, 3–5 y más de 5 min), tabla con Excel y «Ver más» (motivos de atención y
  chats abiertos al mismo tiempo, `GET /api/orlant/nuevo/simultaneos`). Sin consultas nuevas ni datos nuevos guardados:
  TMO y chats al mismo tiempo cruzan el tramo de cada chat de la ocupación de WhatsApp con su tipificación (mismo asesor
  y cierre, ±1 s; la pantalla dice cuántos cruzan). Siguen F3 (Agendas e Inasistencia) y F4 (Calidad).
- **ORLANT nuevo, F3 (#1127, v1.345.0, 10/12):** sección «Agendas» (botones de línea y año; citas, promedio por día y asesores;
  agendas por día o mes y por asesor; especialidad, entidad y sede) e Inasistencia y Citas asistidas en «Ver más» de
  llamadas. Inasistencia como el HTML: (I + P) ÷ (T + I + P), sin canceladas (la pestaña de siempre las cuenta en el
  total y no cambia). La base de inasistencia es mensual y sin línea: todas las líneas y el mes completo. La línea de
  cada agenda es la del archivo (TIPO DE LINEA), sin Administrativo ni «Particular». Sigue F4 (Calidad).
- **ORLANT nuevo, F4 (#1128, v1.346.0, 10/12):** sección «Calidad»: la pestaña Calidad de ORLANT (los monitoreos de la
  plataforma, `GET /api/orlant/nuevo/calidad`, solo lectura) con nuestro diseño y los mismos cálculos
  (`calidad-equipo-logic.js`): filtros de plantilla, mes y asesor; 4 tarjetas; gráficas por asesor, por mes y por
  clasificación; resultado por asesor, ítems más afectados y llamadas con fallas; y las ventanas Detalle por mes, Resumen
  por asesor, Diccionario y el monitoreo completo. El cliente no recibe el evaluador, las observaciones ni `extras` salvo
  el tipo de llamada (ni motivo escrito por el equipo, ni ID de agente, ni teléfono); el rol CALIDAD ve solo lo suyo.
  Cierra el plan F1–F4.
- **ORLANT nuevo, nombres reales para el cliente (#1129, v1.347.0, 10/12; cambio del usuario):** la cuenta de cliente ve el
  nombre real de los asesores en todas las secciones (llamadas, WhatsApp, agendas, ocupación y Calidad), ya no «Asesor
  N»: `datos`, `simultaneos` y `calidad` responden lo mismo que al administrador, salvo lo que Calidad le sigue ocultando.
  El ORLANT de siempre no cambia (sigue con sus seudónimos donde los tenía).
- **Equidad `/hay` sin 403 para el cliente (v1.347.1, 10/12):** quien abre el tablero de ORLANT sin acceso a Equidad
  (la cuenta cliente con la opción apagada) recibe `{ hay: false }` en vez de un 403 en la consola; sin acceso a ORLANT,
  403 como antes. `/estado` no cambia.
- **ORLANT nuevo, revisión final (v1.350.0, 11/12):** auditoría en producción (datos reales, código de la rama inyectado
  solo en un navegador, solo GET) con diciembre, noviembre y «Todos los meses» a 11 anchos (1920 a 320 px), sin hallazgos
  al cerrar: gráficas a la medida de su tarjeta, números sin encimarse, filtros y ventanas sin deslizar de lado. WhatsApp
  junta los dos nombres de cada cola, completa el ASA con `whatsapp_tiempos` y enlaza cada chat con su cola por la hora
  de apertura (`abre`, de la misma descarga de `chat_1`, guardada desde la corrida de las 7:00 del 12/12).
- **HLM, prueba de un día (v1.342.0, 09/12; decisión del usuario):** «Ejecutar ahora» con `dia` corre sin `ACTIVO=1`,
  solo si `WOLKVOX_HLM_PRUEBA_DIA` en SSM trae ese día. El programador sigue apagado.
- **Botón «Nuevo» y aviso de versión nueva (#1132, v1.347.4, 10/12; urgente, Edwin no veía «Nuevo»):** el botón no dependía
  de ningún rol (solo de que el tablero sea ORLANT) y el servidor ya versiona los .js (`?v=` del deploy, index.html sin
  caché). La causa: una pestaña abierta desde antes del deploy de la v1.343.0 sigue con el JS viejo, y el botón solo se
  pintaba al terminar de cargar los datos. Ahora se pinta al abrir el tablero y `version-nueva.js` compara
  `window.__BUILD_ID__` con `/api/health` (al abrir un tablero, cada 5 min y al volver a la pestaña): si cambió, aviso
  fijo con «Recargar ahora» (no recarga solo: la sesión vive en memoria).
- **ORLANT nuevo, Calidad como el HTML de Edwin (v1.349.0, 10/12; pedido del usuario):** la sección Calidad **se queda**,
  al final del menú, aunque el HTML de Edwin no la tenga. Sus 3 gráficas pasaron de Chart.js a las SVG de su HTML
  (`orlant-nuevo-svg.js`): por mes, por asesor (de mayor a menor) y la torta por clasificación. Mismos datos y cálculos.
- **ORLANT nuevo como el HTML de Edwin (v1.348.0, 10/12; revisión visual de Edwin, pedido del usuario):** las gráficas
  son SVG con la geometría de su archivo (`public/js/orlant-nuevo-svg.js`: viewBox de 1400 de ancho, sus escalas y
  rótulos) en vez de Chart.js, y cada vista tiene su orden y sus tarjetas (filtros con LIMPIAR, botones de línea, 9
  tarjetas + «+ Ver más», la ventana «Más indicadores», cifras arriba de cada vista, torta y «Distribución», barras de
  inasistencia, Agendas en una tarjeta). La gráfica «infinita» era «Mes: Todos» con 110 días: ahora abre en el último mes
  con datos (Agendas, «Por mes» si el año trae más de 62 días), el tamaño es fijo y, con más de 31 días, sin número por
  punto y con las fechas espaciadas. Fuera: «Detalle por día» + Excel, el aviso de las 7:00 y las notas de más. Quedan
  el logo y la paleta (`--serie-N`, semáforo solo con texto). Datos y fórmulas sin cambios; el ORLANT viejo no cambia.
- **ORLANT nuevo, desplegables (v1.347.6, 10/12; revisión en producción, OK del usuario):** Línea, Mes, Meses y Asesor
  de Calidad se cierran al cerrar el tablero, al cambiar de sección y al tocar fuera (`onCerrarDesplegables`).
- **ORLANT nuevo, Agendas con la traducción de la pestaña (#1133, v1.347.5, 10/12; revisión en producción, OK del usuario):**
  `agd` y `agx` salen de `AGENDAS_FUENTE` (`server/agendas.js`): asesor del usuario, línea del código de entidad y sede
  con su nombre. Antes, con la base cruda, «1 asesor» y todo 3P. Fórmulas del nuevo (decisión del usuario, 10/12): NS
  20 s ponderado por recibidas e inasistencia sin canceladas, como el HTML de Edwin; el ORLANT de siempre no cambia.
- **HLM, forma del ASA en «Probar» (#1124, v1.347.2, 10/12):** «Probar» de `skill_1` devuelve `formasTiempos` (la
  forma de `asa` y `ata` por skill, dígitos como «9», sin valores) para saber por qué el ASA de Castilla del 07/12 llegó
  vacío. «Probar» hecho el 10/12 (1 consulta): el `asa` de Castilla (4032) llega como «9,999.99» (coma de miles).
- **HLM, ASA con coma de miles (v1.347.3, 10/12):** `aSegundos` (`server/wolkvox-auto.js`) lee «1,234.56» (solo grupos
  de 3 dígitos; una coma decimal sigue sin leerse). Sirve para todas las operaciones. El 07/12 de Castilla sigue con la
  espera vacía hasta que se vuelva a consultar (prueba de un día o la corrida de las 7:00 con `ACTIVO=1`).
- **Calidad: «Canal auditado» (#1122, v1.341.0, 09/12; pedido de Edwin):** obligatorio en todas las plantillas (Llamada,
  WhatsApp o Correo), en una columna nueva `canalAuditado`. Los monitoreos de antes quedan «Sin dato», sin tocarlos.
  Hay columna y filtro en el Historial de Monitoreos.
- **HLM real por API, APAGADO (#1121, v1.340.0, 09/12; pedido del usuario):** destinos `hlm_castilla` (4032) y `hlm_sede33`
  (4316), operación `HLM`, 7:00 con el día anterior, desde diciembre, nunca `skill_7`. Las colas de WhatsApp están
  vacías y la salida queda fuera (Edwin). SSM ya creado por el usuario con `ACTIVO=0`. Plan:
  `docs/plan-hlm-real-api.md`. ⛔ El primer «Ejecutar ahora» y `ACTIVO=1` necesitan OK del usuario.
- **Logo de InConexion en todos los módulos (#1120, v1.339.0, 09/12; OK del usuario):** los 9 que faltaban (Calidad,
  Centro de cargas, Gestión STA, Tablero nuevo, Equidad, Gerencia, Supervisión individual, Malla y Mi malla, Tickets),
  arriba del título. El HTML de Edwin de Gestión STA no se tocó: el logo va en la cabecera de SinCo.
- **Inventario de sistemas con el logo (#1119, v1.338.0, 09/12; pedido de Edwin):** logo oficial y título «Inventario
  Sistemas» arriba, siempre visibles, y logo en el menú lateral. Sin la barra blanca de arriba ni el texto del Panel
  general. Regla nueva de Edwin: todos los módulos llevan el logo; los que faltan están en `docs/historico/pendientes-hasta-2026-12-23.md`.
- **Talento humano con el logo y sin la barra de arriba (#1118, v1.337.0, 09/12; pedido de Edwin):** logo oficial de
  InConexion y Quicksand en el menú, sin el encabezado repetido del Panel ni la barra blanca con «×» (la salida es
  «⌂ Menú principal»). Sale del generador (`scripts/gestion-humana/generar-talento-humano.js`).
- **Malla de turnos del equipo de Calidad (#1117, v1.336.0, 09/12; pedido de Edwin):** «Equipo Calidad» aparece al final
  de las campañas de la malla, solo para el administrador. Sus integrantes son los usuarios activos con rol CALIDAD.
  Cada persona de Calidad ve su turno en «Mi malla» (botón en su módulo y tarjeta de inicio). Las mallas de las
  campañas no cambian. ⛔ No se creó ninguna persona ni turno en producción: los carga Edwin.
- **Aviso «No se pudo cargar, intenta de nuevo» con Reintentar (#1116, v1.335.1, 09/12; OK del usuario):** cuando
  la API falla, 13 paneles del tablero (tráfico, Total tráfico, Agendas, Ranking, Efectividad de citas, Inasistencia,
  Tipificación, Salida, Llamadas únicas y de salida) ya no dicen «Sin datos» ni guardan el fallo como vacío. El «Sin
  datos» real no cambia. No cambia datos ni números.
- **Las metas de Calidad se ponen solas (#1115, v1.335.0, 09/12; decisión de Edwin):** meta de NOTA por asesor, 85 %
  por campaña (en el código: no se escribió ninguna meta en producción). Cumple quien tiene su nota promedio del mes
  igual o por encima de su meta. Un administrador la cambia en Admin › Metas Calidad › «Meta de nota», por campaña o
  a mano para un asesor (esa gana). «Cumplimiento individual» (Calidad › Reportes) deja de salir vacío. El cronograma
  de evaluadores no cambia y sale solo si alguien lo programó.
- **Código de la réplica «MOBILIZE PRUEBAS API» quitado (#1114, v1.334.6, 09/12; Edwin lo autorizó):** salieron sus
  migraciones (crear, retirar y borrar), el inventario y su ruta, el respaldo de Eficacia por `replicaDe` y
  `puntualidad.guardarResumen`. **No se borró ninguna tabla ni dato**; el MOBILIZE real sigue igual (00:05, 7:00 y
  13:00). En producción, la réplica ya no tenía fila ni datos (inventario de solo lectura, 10:58). Desplegado a las
  11:12 (1.334.6); falta ver la corrida de las 13:00 del MOBILIZE real en el Historial. ⛔ Quedan sin uso en SSM
  `WOLKVOX_AUTO_ACTIVO`, `WOLKVOX_AUTO_MODULOS` y `WOLKVOX_LOGIN_ACTIVO` (borrarlos lo decide el usuario).
- **Revisión del miércoles 09/12/2026** (detalle en `docs/historico/pendientes-hasta-2026-12-23.md`, sección del 09/12):
  - **Corridas de las 7:00:** el 08/12 (consulta el 07/12) todo bien. El 09/12 (consulta el 08/12, festivo) dio 404 en
    `cdr_5` y `skill_10` de ORLANT y en `skill_10` de Aurora. No se perdió nada: el 08/12 no tuvo nada contestado.
    Desde la v1.334.3 (#1109) ese caso queda «ok» con una nota, no como error.
  - **Precalentado en un hilo aparte (#1108, v1.334.2):** en producción. La apertura fría de ORLANT bajó de 3.535 ms a
    unos 1.000 ms y la de Aurora, de 1.645 ms a unos 1.000 ms. Falta ver la línea «[precalentar] hilo aparte» en el
    registro (CloudShell, lo hace el usuario).
  - **SURA abre más rápido (#1110, v1.334.4):** en fría, de 2.453 ms a 2.064 ms; en tibia, de 1.488 ms a 1.129 ms. Lo
    que queda son sus 3,4 MB de bases (propuestas en `docs/historico/pendientes-hasta-2026-12-23.md`).
  - **Meses de Excel de antes del #1102:** revisados en solo lectura, sin daño.
- **Siguen abiertos desde el cierre del sábado 05/12:**
  - ~~**Respaldo cifrado del 06/12**~~ — **revisado el 07/12:** «Salud del servidor» del 06/12 dice respaldo de las
    03:15, 183,6 MB, servicio `success` y subida a S3 OK (primera con AES256, desde 1.327.13). Que el objeto quedó
    cifrado y que el SDK lo lee solo se puede ver en S3 (sin `aws` en este equipo y sin la Política 1 de IAM).
  - **Tablero nuevo de ORLANT, llamadas de entrada (entrega del 09/12):** hacerle a Edwin las 10 preguntas de
    `docs/historico/pendientes-hasta-2026-12-23.md` § 3, punto 9. Antes, revisar con sesión el Mapa de skills: el total del tablero no cuadra con
    Tráfico de llamadas si los otros skills no están en «No cuenta».
  - **Necesitan el OK del usuario** (nada se hace sin él):
    - rotar el `JWT_SECRET` (cierra todas las sesiones) y la clave IAM;
    - pasar el hash del admin maestro a costo 12: generarlo con `node hash-password.js` y reemplazarlo en SSM.
- **Marca**: logo/isotipo en `public/img/marca/` (originales de diseño
  fuera del repo, nunca commiteados), favicon en `public/favicon*`,
  tipografía Quicksand autoalojada en `public/fonts/`, tokens de color
  oficiales al inicio de `public/css/styles.css` (`--c-brand`,
  `--c-brand-blue`, `--c-brand-green`, `--c-brand-gray-*`) — Fase 132.
  El nombre se escribe siempre "InConexion®" (sin tilde, con ®) — Fase
  132 (cierre), 4 pruebas nuevas en
  `server/tests/fase132-07-marca-registrada.test.js` que fallan si
  vuelve a aparecer "InConexión" o el nombre sin ® en `index.html`.
  Logo de Mobilize (provisional, ver `docs/historico/pendientes-hasta-2026-12-23.md`) en el
  encabezado de su propio dashboard, nunca en los demás clientes —
  Fase 132 (Parte 8), `public/img/clientes/mobilize-logo.png` + `@2x`,
  prueba en `server/tests/fase132-08-logo-mobilize.test.js`. Verificado
  en producción real (login de administrador, Playwright visible):
  logo visible solo en MOBILIZE, 0 errores de consola. Logo de ORLANT
  (Fase 218, `public/img/clientes/orlant-logo.png` + `@2x`): desde el
  original de Edwin, sin la línea pequeña de texto, 28 px en escritorio y
  22 px en el celular; el alto de cada cliente sale del registro
  (`logo.alto`/`altoMovil`) y el espacio del logo es fijo (sin salto de
  pestañas) — ver `docs/marca.md`.
- **Sistema de diseño / accesibilidad WCAG 2.1 AA** (Fase 133, ampliado
  en la Fase 136 con tokens/especificación de movimiento y componentes
  base): [`docs/sistema-de-diseno.md`](docs/sistema-de-diseno.md) —
  tokens de color/tipografía/foco/objetivos táctiles, regla del semáforo
  vs. paleta categórica, cómo agregar un color nuevo sin romper el
  contraste, duraciones/easings/interruptor `data-motion="off"` y los
  6 modales unificados.
- **Producción**: `https://sinco.inconexion.com.co` (único dominio
  desde la Fase 139, 13/10/2026).
- **Wolkvox al día (cierre del 01/12/2026, v1.314.0):**
  - **ORLANT real entregado con la API** (decisión de Edwin, N15–N22): una corrida al día a las **7:00** con el día
    anterior completo; desde agosto de 2026 todos los módulos (Flujo y Tráfico de WhatsApp de `skill_1`, nivel de
    WhatsApp de `skill_10`, Tipificación de `cdr_1` y `chat_1`); noviembre completo (3P 3.729 = Wolkvox). Los festivos
    que Wolkvox rechaza (02/11, 16/11, 12/10) se saltan y se cargan a mano si hacen falta.
  - **Réplica «CLINICA AURORA PRUEBAS API» completa** (AU16, #1021): nivel de WhatsApp desde `skill_10` idéntico a la
    real ago–nov, festivos saltados por día, la API solo reemplaza sus skills; horario 00:05, 7:00 y 13:00. WhatsApp de
    salida en 0 hasta que Edwin defina las colas. La Aurora real no se toca.
  - **Calidad** (CAL1, #1022): la sesión se renueva con el monitoreo abierto, borrador local y nuevo inicio de sesión
    encima al guardar con la sesión vencida.
- **ORLANT y Aurora, tarde del 02/12/2026 (v1.317.1–1.319.0):** Tráfico de llamadas y Total tráfico de ORLANT solo
  con 3P, General y Régimen especiales (E7–E8); **ocupación de llamadas** desde Wolkvox `agent_1` (OC1–OC4): módulo
  `ocupacion` encendido en SSM (corre a las 7:00 con el día anterior), pestaña Ocupación con gráfica por línea y por
  asesor, fórmula de Wolkvox Σ(entrante + saliente + ACW) ÷ Σ(conectado − aux) validada contra noviembre (20 asesores),
  sin «Pruebas» ni dos usuarios que no son asesores de ORLANT; réplica de Aurora con WhatsApp de salida (código 0) y Tráfico de
  WhatsApp desde `skill_1` (AU17).
- **Deuda técnica, fallas y seguridad (sábado 05/12/2026, v1.327.6–1.327.9, #1075–#1079):** sin funciones nuevas ni
  datos de prueba, sin tocar SSM, bases ni Wolkvox. Diagnóstico de solo lectura, luego un lote por PR.
  - **#1075 (1.327.6):** la API responde `Cache-Control: no-store` (también 401, 404 y 429).
  - **#1076 (1.327.7):** el reloj de la consulta automática ya no puede tumbar el servidor (una lectura de la base
    estaba fuera del `try`), y el AHT del Historial de ORLANT cuenta días reales.
  - **#1077 (1.327.8):** pruebas sin esperas reales (`test (24)` de unos 6 min a entre 3 min 20 s y 5 min), más
    `express-rate-limit` 8.7.5 y `supertest` 7.3.2.
  - **#1078 (solo pruebas):** «hoy» con la hora de Colombia en 30 pruebas; con el reloj a las 21:00 fallaban 68 de 182.
  - **#1079 (1.327.9):** el historial de Inventario filtra por el día de Colombia (antes, un movimiento después de las
    19:00 quedaba en el día siguiente).
  - Pantallas a 1440 y 375 px iguales a `main` en cada lote (solo cambia la etiqueta de versión). Lo que no alcanzó:
    `docs/historico/pendientes-hasta-2026-12-23.md` § 3.
  - **Parte 2 (mismo día, v1.327.10–1.327.11, #1081–#1083):**
    - **#1081 (1.327.10), errores no capturados**, con la decisión del usuario: un rechazo se anota con detalle y el
      servidor sigue; una excepción se anota y el proceso sale con código 1 para que Docker lo reinicie. La política
      de reinicio (`restart: unless-stopped`) se confirmó en la configuración, no en vivo.
    - **#1082 (1.327.11):** `@aws-sdk` 3.1185, probado contra servidores falsos locales. El arranque con SSM quedó
      verificado en producción.
    - **#1083 (solo pruebas):** `playwright` 1.65.2, con la imagen del job `pantallas` fijada al digest de
      `v1.65.2-noble`.
  - **Parte 3, cifrado (mismo día, v1.327.12–1.327.13, #1085–#1086):**
    - **#1085 (1.327.12):** el respaldo diario de la base se sube a S3 con `ServerSideEncryption: AES256`, como las
      actas. La primera subida cifrada es la de las 3:15 del 06/12.
    - **#1086 (1.327.13):** bcrypt con costo 12 (`server/contrasenas.js`). Cada hash viejo (10) se re-hashea solo en
      el siguiente ingreso correcto, sin pedir contraseña nueva ni cerrar sesiones. Los intentos fallidos tardan lo
      mismo aunque la cuenta tenga el hash viejo (Fase 72, N1). Contraseñas de 72 bytes como máximo, con aviso al
      crearlas o cambiarlas.
    - Medido en producción (`/api/health` → `bcrypt`): 346 ms por hash con costo 12. Con unos 70 ms de red, el
      ingreso queda en unos 420 ms, por debajo de 500 ms, así que se quedó en 12.
- **Fase N24 (07/12/2026, OK del usuario): ORLANT, CDR de General y AHT de noviembre (v1.327.14):**
  - **CDR de General, confirmado (solo lectura):** las contestadas que «faltaban» (16–23 % bajo el Flujo) son las
    `internalcall*` de Wolkvox, que el lector guarda como «otro». Con ellas, el CDR cuadra con el Flujo: 0,6 % o menos
    al mes y ±4 llamadas al día. Las pantallas de hoy ya las cuentan como entrada; el tablero de entrantes debe contar
    `inbound` + «otro».
  - **AHT de noviembre:** faltaban 6 días (24–28 y 30/11, 17 filas). Los otros 2 (02 y 16/11) son festivos sin
    contestadas. La causa: el `cdr` del 01/12 corrió antes que el Flujo de esos días. Se corrigió con «Ejecutar ahora»
    de `cdr` del 24 al 30/11 (7 consultas, sin 403).
    - TMO de noviembre: 3P 3:20 → 3:24, General 4:30 → 4:21, Régimen 4:41 → 4:41.
  - **Código:** si el Flujo crea un día sin AHT y el CDR ya está guardado, calcula el AHT con ese CDR y lo anota en el
    Historial. Es solo para el ORLANT real; Aurora no, porque su Tipificación guardada solo tiene sus agentes.
  - Detalle en `docs/historico/progress-fases.md` y en `docs/plan-orlant-entrantes.md` (§ 2.1, § 2.2 y § 6).
- **Gestión humana y Sistemas desde cero, tal cual el HTML de Edwin (07/12/2026, terminado):** plan en
  [`docs/plan-gh-sistemas-desde-cero.md`](docs/plan-gh-sistemas-desde-cero.md).
  - **Respuestas de Edwin (07/12):** «tal cual» en TODO, también en las reglas (el HTML manda sobre las decisiones 16,
    18, 19 y 20; solo se agrega una confirmación antes de «Restaurar» y de «Reemplazar todo»); no hay datos reales; sin
    inmuebles por ahora; la referencia de lo dañado es el error del retiro.
  - **Fases:** P1 (v1.328.0), P2 (v1.329.0), P3 y P6 (v1.330.0), P4 (v1.331.0) y P5 (v1.332.0): todas hechas.
  - **P1:** `scripts/gestion-humana/generar-inventario.js` saca el Inventario de su HTML, sin sus datos reales.
  - **P2:** guarda en el servidor (`inv_estado`, por secciones con versión) y las actas firmadas en S3 privado.
  - **P3 y P6:** el vínculo va por el servidor (`server/inv-vinculo.js`), con lo mínimo y en solo lectura. El aviso del
    retiro ya dice qué equipos tiene la persona. Talento humano, regenerado, sale idéntico.
  - **P4:** «Inventario de sistemas» abre el de Edwin, vacío, para el administrador completo y SISTEMAS.
  - **P5:** el inventario de antes y el de inmuebles se retiraron: `/activos/*` responde 410. Sus 9 tablas y los PDF de S3
    quedan como respaldo.
  - El HTML que mandó es el mismo del 23/11, byte a byte.
  - **Estaba roto (lo arregló P3):** al registrar un retiro, Talento humano siempre decía «sin elementos pendientes en
    Sistemas», porque buscaba el Inventario en el navegador. Además, los agentes no salían solos de Gestión humana.
  - **P0 hecho el 07/12, en solo lectura:** no hay datos reales. Talento humano tiene 0 empleados; el Inventario tiene
    solo lo de prueba, más 1 torre libre con solo el código. Copias `.json` fuera del repo.
- **Revisión del lunes 07/12/2026, solo lectura (v1.327.13, sin PRs abiertos):**
  - **Corridas de las 7:00 del 06 y 07/12 (Historial de Wolkvox), todas «ok» y sin 403:** ORLANT real 6 consultas y
    Aurora real 4 (con las líneas internas dentro), cada día con el día anterior.
    - 06/12 (día 05/12): ORLANT Flujo 3 filas, WhatsApp 66 recibidos, 105 llamadas, 3 no conectadas, 62 contestadas
      de WhatsApp, 59 filas de tipificación de WhatsApp y ocupación de 4 asesores; Aurora con líneas internas (1 Flujo
      WhatsApp, 1 llamada, 9 WhatsApp).
    - 07/12 (día 06/12, **domingo**): Wolkvox sin llamadas en ORLANT ni en Aurora (el mes sin cambios, como cualquier
      domingo); solo la ocupación de 8 asesores en ORLANT y algo de líneas internas en Aurora.
  - **Réplicas apagadas:** «ORLANT PRUEBAS API» sin ninguna corrida (`ultimaCorrida` vacía; su panel ve encendido el
    interruptor que comparte con el real); la réplica de Aurora responde 404 (retirada). MOBILIZE real normal a las
    00:05 y 7:00 (22 consultas el 07/12).
  - **Respaldo del 06/12:** ver arriba («Para el lunes 07/12»).
  - **PR #1088:** ya estaba mergeado el 05/12 a las 11:36, con CI en verde.
  - Navegador: Brave (`executablePath`); el Chromium de Playwright 1.65.2 no está descargado en este equipo y no se
    instala (pedido del usuario).
- **Revisión del sábado 05/12/2026, solo lectura (v1.327.5; la del 04/12 quedó sin hacer, sin sesión):**
  - **Corrida de las 7:00 con el 04/12 (Historial de Wolkvox), todo bien y sin 403:** ORLANT real 6 consultas
    (`skill_1`, `cdr_1`, `cdr_5`, `skill_10`, `chat_1`, `agent_1`) y Aurora real 4 (`skill_1`, `cdr_1`, `skill_10`,
    `chat_1`), con las líneas internas dentro de esas 4. El uso del día de cada token es el mismo (6 y 4): **las réplicas
    no corrieron** (ninguna fila de «PRUEBAS API» el 05/12; el panel de la réplica de Aurora sigue en 404). MOBILIZE
    real: 9 a las 00:05 y 9 a las 7:00.
  - **Tableros a 1440 px** (Brave, solo GET; el script bloqueaba cualquier escritura y no hubo ninguna): ORLANT,
    Aurora (con «Gestión líneas internas»), Mobilize, SURA y Calidad de las 4 campañas, 60 pestañas. 0 errores de
    consola y 0 respuestas 4xx/5xx, salvo el 404 esperado de la réplica retirada. Única gráfica vacía: «Cumplimiento
    individual» de Calidad › Reportes, porque no hay metas configuradas (ya anotado el 04/12). «Gestión de la base
    STA» (SVG, aparte, tras #1070): 12 gráficas, todas con datos, en 0,5 s.
  - **Aurora real, líneas internas del 04/12:** 32 registros en 7 de las 16 líneas (14 llamadas, todas de salida, y 18
    WhatsApp); Flujo WhatsApp de entrada 13 recibidos. La tabla por línea se le dio al usuario en el chat (no va al repo).
  - **Hallazgos menores:** el Historial del ORLANT real decía «3 días» en el AHT del CDR cuando era 1 día con 3 skills
    (contaba pares día-skill); se arregló el mismo día en #1076 (1.327.7). El script de revisión del 04/12 bloqueaba el `POST /api/auth/login`; se
    corrigió fuera del repo.
- **Lentitud, parte 2 (04/12/2026, v1.327.2–1.327.5, #1070–#1073):** sin funciones nuevas ni cambios de datos.
  - **#1070:** Equidad y STA deciden si se muestra su pestaña con `/hay` (sí o no), sin descargar sus datos.
  - **#1071:** la primera pestaña del tablero (Tráfico de Llamadas) se dibuja apenas llegan sus datos; al final, mismas
    pestañas, meses y pestaña elegida que antes.
  - **#1072:** SheetJS (952 KB) se carga solo al subir o exportar un archivo (`js/xlsx-perezoso.js`, misma huella).
  - **#1073 (1.327.5):** el dibujo temprano espera también «Última actualización»; sin eso, la barra de pestañas bajaba
    4 px (lo detectó el job `pantallas` de CI).
  - **ORLANT en producción** (Brave, solo lectura, primera apertura): primera pestaña de 4.346 a 228 ms, todas las
    peticiones de 4.514 a 785 ms, 116 a 69 KB, sin los 930 KB de SheetJS. Detalle en el histórico.
- **04/12/2026 (v1.324.0–1.325.0), plan del usuario:**
  - **Aurora real con la API (Fase AUR1, #1059, 1.324.0):**
    - Revisada antes del merge. Se arregló que las rutas de Wolkvox no reconocían «CLINICA AURORA»: estado,
      «Ejecutar ahora» y la lista de agentes daban 404.
    - Ahora tiene panel y su propia lista de agentes de Inconexión, solo para el administrador.
    - Prueba nueva con la conexión ENCENDIDA (Wolkvox falso): solo desde diciembre, después del ORLANT real, una
      consulta a la vez, nunca `skill_7`.
    - Lista propia guardada con OK del usuario: 6 agentes, los mismos que elige la réplica. En noviembre, la
      Tipificación manual de la real trae solo esos 6.
    - **Encendida el 04/12:** los 2 parámetros de SSM ya existían desde el 03/12 (SecureString, creados por el usuario,
      `WOLKVOX_AURORA_REAL_MODULOS=flujo,cdr,whatsapp,whatsapp_nivel`). El 04/12 el usuario puso
      `WOLKVOX_AURORA_REAL_ACTIVO=1`. Primera corrida automática: 05/12 a las 7:00, con el 04/12.
  - **SURA › Tipificaciones en el celular (#1060, 1.324.1):** a 375 px, nombres completos y barras visibles. Antes
    salían con «…» y las barras medían 0 px. Hecho por el generador.
  - **Primera corrida de la real** («Ejecutar ahora», 01–03/12, 6 consultas, sin 403):
    - Flujo, Tráfico y nivel de WhatsApp, Tipificación de llamadas (865) y de WhatsApp (665) y salida de llamadas (718):
      iguales a la réplica.
    - Única diferencia: el WhatsApp de salida del Total tráfico (réplica 188, real 507), por la regla de cada campaña
      (real: código 0 + colas 4062/4063; réplica: solo código 0). Pendiente de Edwin.
    - Réplica apagada en SSM por el usuario y retirada el mismo 04/12 (ver abajo).
  - **SURA a 375 px verificado en producción:** 38 barras, 0 nombres cortados.
  - **Calidad de ORLANT (sin código, con OK del usuario, por las rutas de la plataforma):** los 16 monitoreos «Sin
    asesor» de septiembre ya tienen su asesor (cruce con el CDR de septiembre por el ID de llamada) y una asesora nueva
    pasó a Línea 3P en la Clasificación de asesores. «Cumplimiento individual» sale vacío porque no hay metas
    configuradas (no es un error).
  - **Historial de WhatsApp de Aurora (#1063, 1.324.2):** ya no dice «-N de otros agentes fuera» (real y réplica). La
    cuenta se hace sobre los mismos chats de la Tipificación (entrada + salida de la AU17). Solo el texto; los datos no
    cambian. Prueba nueva con Wolkvox falso.
  - **Réplica «CLINICA AURORA PRUEBAS API» retirada (1.325.0):** oculta para todos los roles con un solo valor (`activo
    = 0` en su fila del registro, migración `ret04dic_retirar_replica_aurora_v1`). Sale de tarjetas, menú, «Cargar
    datos», Centro de cargas, permisos, Malla y Tickets; su tablero no se abre y su panel de Wolkvox da 404. No se borró
    nada y la Aurora real no cambia (ni su corrida de las 7:00).
- **Tarde del 04/12/2026 (v1.325.1–1.327.1), pedidos de Edwin para la Aurora real (reunión 04/12) y lentitud:**
  - **Tipificación de WhatsApp de la Aurora real** solo con las 3 colas del Tráfico de WhatsApp (Confirmaciones,
    Recordaciones 3 días y WhatsApp) más la salida, igual que ORLANT (#1065, 1.325.1). Verificado en producción.
  - **«Gestión líneas internas» con la API, sin consultas nuevas y desde diciembre:**
    - Flujo WhatsApp de entrada desde `skill_1`: las 5 skills «AREA», un registro por día y área (#1066, 1.326.0).
    - CDR llamadas y CDR WhatsApp desde `cdr_1` y `chat_1`: solo las líneas de la lista, guardada en la base (#1067,
      1.327.0).
    - Encendido el 04/12: `lineas_internas` en `WOLKVOX_AURORA_REAL_MODULOS`, puesto por el usuario en SSM.
    - La lista de 16 líneas se guardó por la pantalla, con autorización escrita del usuario.
  - **Del 1 al 3/12 con «Ejecutar ahora»** (5 consultas, con OK del usuario):
    - Flujo de las áreas: 23 recibidos, igual a lo que trajo `skill_1`.
    - CDR llamadas: 143 registros de 6 líneas, todos de salida.
    - CDR WhatsApp: 82 registros de 8 líneas.
    - 0 nombres fuera de la lista.
    - El 4/12 llega con la corrida del 05/12 a las 7:00.
  - **Lentitud (#1068, 1.327.1), puntos 1, 4 y 7 del informe:**
    - STA ya no vacía la caché de los tableros.
    - Los JS/CSS versionados quedan en caché hasta la próxima versión.
    - Total tráfico entra a la caché.
    - ORLANT medido antes y después (detalle en `docs/historico/progress-fases.md`). El punto 2 (STA) queda pendiente.
- **Cierre del 03/12/2026 (v1.322.2–1.323.0):**
  - **Revisión técnica**, 4 PRs apilados, mergeados uno a uno con CI verde y `--match-head-commit`, cada uno
    verificado en `/api/health`:
    - #1052, 1.322.2: Efectividad de Citas con las 3 skills de Tráfico de llamadas;
    - #1053, 1.322.3: el respaldo de la ocupación guarda el tiempo ocupado y la base;
    - #1054, 1.322.4: Equidad profesionales completa en el celular;
    - #1055, 1.322.5: sin nombres de personas reales en pruebas y bitácora; la guía dice «Área de sistemas».
  - **Gestión STA (E13, #1056, 1.323.0):** «Regresar a disponibles» con «Descripción CUPS» (selección múltiple, según
    el servicio) y asesor opcional (solo activos de ORLANT). Sin asesor, a disponibles; con asesor, se le asignan de
    una vez. El conteo dice «Se regresan N a disponibles» o «Se asignan N a …».
  - **E13 verificado en producción** (solo lectura, 17:04): funciona. Hallazgo para Edwin: «Regresar» de codificaciones ya
    resueltas manda casi todo a «Fuera de gestión» por el estado de la base («Bajar autorizacion STA» 41 de 1.159 a
    disponibles; «Sin agenda disponible» 326 de 326). Detalle en `docs/historico/progress-fases.md`.
  - **Aurora real con la API:** Edwin lo aprobó; el plan para el 04/12 está en
    [`docs/plan-aurora-real-api.md`](docs/plan-aurora-real-api.md). Hoy no se tocó SSM ni producción.
- **Tarde del 03/12/2026 (v1.320.4–1.322.1), pedidos de Edwin (reunión 03/12):** Ocupación de ORLANT aprobada y sin
  la nota de la fórmula (E9, #1046); Tipificación de WhatsApp de ORLANT solo con colas de WhatsApp: `chat_1` traía unos
  pocos chats con colas de llamadas, ahora filtrados al leer, sin tocar la base (E10, #1047); Gestión STA: «Gestiones por
  día» con todos los días seguidos, cada uno con su etiqueta y la línea cortada en hoy (E11, #1048), y «Regresar a
  disponibles» con rango de fecha de gestión y conteo antes de confirmar (E12, #1049); en el celular la gráfica se desliza de lado (E11b, #1050). Revisión técnica: el candado
  programador ↔ «Ejecutar ahora» ya existía, ahora con prueba (#1045); `cdr_1` de la réplica de Aurora completo a las
  13:00 (el corte de las 7:00 fue puntual); la diferencia de ocupación de una asesora en noviembre (23,6 contra 22,88)
  viene del informe mensual de Wolkvox (≈2 h 12 min más de conexión sin llamadas que los informes diarios), no del cálculo.
- **Mañana del 03/12/2026 (v1.320.0–1.320.1):** pestaña Ocupación de ORLANT según Edwin (OC6, #1040, revierte la
  parte por línea de OC4): ocupación general por mes, línea con los asesores en el eje X y su % encima, solo el filtro de
  meses; OC6b (#1041): línea recta y desplazamiento horizontal en el celular. Ocupación de octubre y noviembre recargada
  con la fórmula exacta (61 consultas, sin 403, con respaldo): ago 32,2 · sep 29,2 · oct 28,5 · nov 30,8 %; noviembre
  por asesor contra Wolkvox: 19 de 20 a ≤ 0,05 pts, 1 a 0,72. Réplica de Aurora (#1034): WhatsApp de salida visible
  (nov 1.023, dic 120) y Tráfico de WhatsApp igual a la real el 30/11.
  Lista de excluidos de la ocupación en SSM (`OCUPACION_EXCLUIDOS`, #1039, v1.320.2, parámetro creado por el usuario);
  la cuenta de respaldo «_falla» de Wolkvox se suma a la del mismo asesor (#1043, v1.320.3).
  **Pendientes de Edwin:** «Régimen especiales» en Clasificación de asesores, 2 asesores sin línea, los 2 usuarios
  excluidos tienen línea asignada, WHATSAPP del 01/12 en la réplica (57 contra
  52 que vio Edwin) y las colas de salida de la Aurora real (4062/4063).
- **Cambios de Edwin en ORLANT (reunión 02/12/2026, v1.315.0–1.317.0):** Tipificación sin el filtro de Línea (E1);
  filtro de meses dentro de cada pestaña (E2); WhatsApp de salida de vuelta, por el SKILL_ID 0 (E4); STA con
  «Descargar bases», listado de «Sin asignar» y regreso por servicio (E5). Pendiente de Edwin: volver a montar las
  bases manuales de Flujo de ago–nov que traen CONFIRMACIONES, CANCELACIONES Y REPROGRAMACION y ATENCION TUTELAS (E3),
  clasificar la asesora «sin clasificar» del 01/12 y definir la ocupación (`agent_8`) con Jairo (E6).
- **Clientes**: **ORLANT** y **MOBILIZE** tienen datos reales.
  **Hospital La María** (Fase 160) tiene el Flujo de agosto (Fase 163)
  y desde la Fase 354 se divide en **Sede Castilla** y **Sede 33** (dos campañas hijas,
  `HOSPITAL LA MARIA - CASTILLA` / `- SEDE 33`; lo de agosto queda «Sin sede»; desde la Fase 354b, mientras las sedes estén vacías, quien ve HLM lo abre como «Datos anteriores», en solo lectura; desde la Fase 355, «Exportar PDF» del mes en cada sede y en «Datos anteriores» para ADMIN, REPORTES y cliente); **Clínica Aurora** (Fase 153) tiene
  Tráfico de Llamadas y de WhatsApp cargados y, desde la Fase 220, las mismas
  pestañas que ORLANT para la salida: Tráfico de Llamadas, Tráfico de
  WhatsApp y Total tráfico visibles; Tipificación y Llamadas y WhatsApp de
  salida aparecen solas cuando se cargue su CDR (regla de salida de ORLANT,
  provisional, en `SALIDA_POR_CLIENTE`). Desde la Fase 229, **Hospital La
  María** tiene lo mismo (Tipificación, salida, Total tráfico y WhatsApp por
  rangos de tiempo, con la regla de ORLANT provisional) y desde la Fase 230
  Aurora también tiene WhatsApp por rangos; desde la Fase 272, sin tiempos por
  rango ven el aviso de qué subir (igual que ORLANT), ya no la gráfica mensual. Lo que Edwin debe confirmar está en
  [`docs/preguntas-edwin-hlm-aurora.md`](docs/preguntas-edwin-hlm-aurora.md). **SURA** (Fase 215) tiene su tablero propio "Televentas" (el
  HTML de Edwin dentro de la plataforma: `public/js/sura-televentas*.js`,
  rutas `/api/sura-televentas`, tablas `sura_*`) con datos reales desde la
  Fase 216 (ventas de marzo a octubre, base inicial y estrategias de
  octubre, metas de Odontológico); también sale en Admin › Dashboards con
  el botón "Abrir". Además del administrador, desde la Fase 221 hay un
  usuario de cliente (Jairo, rol CLIENTES_DASH) con acceso a todos los
  dashboards de cliente por decisión del usuario; lo que falta está en
  [`docs/pendientes.md`](docs/pendientes.md) (sección 2). Los otros 12
  clientes de antes se borraron en la Fase 134 y no existen.
- **Televentas de SURA (Fase 215)**: el cliente ve todas las pestañas
  menos "Cargar información" (Cumplimiento, Agentes, Tipificaciones,
  Detalle ventas, Estrategias y Bases, Fase 218; lista
  `PESTANAS_CLIENTE` de `server/sura-televentas.js`); toda escritura es
  del administrador (403 al resto). Desde la Fase 242 "Cargar información"
  tampoco sale en el tablero del administrador: esa carga vive solo en
  "Cargar Datos" (Centro de cargas) al elegir SURA (Fase 218: la misma app,
  `stvMontarCarga`). El
  cliente recibe las cédulas seudonimizadas (HMAC). El tablero se regenera
  desde el HTML de Edwin con `scripts/sura/generar-televentas.js` (sin las
  constantes SEED: prueba guardiana en `fase215-sura-televentas`).
  Verificado con la sesión real de un usuario de cliente en producción
  (Fase 221, v1.112.0): 6 pestañas, sin botones de escritura, escrituras
  con 403, mismas pólizas por mes que el administrador.
- **Meses con datos**: ORLANT tiene datos oficiales desde **agosto de
  2026** (más julio de Tipificación de WhatsApp, real); los meses de prueba
  se borraron en la Fase 126 (`POST /api/admin/borrado-rango`, dry-run +
  conteo exacto). Octubre llega por partes: ya están WhatsApp por rangos
  de ORLANT (1–22/10) y, de Mobilize, Tipificación, Llamadas de salida y el
  Resumen de calidad; faltan los CDR de octubre de ORLANT.
- **Pestañas**: ORLANT, 9 con datos reales (Tráfico de Llamadas, Tráfico de
  WhatsApp, Llamadas y WhatsApp de salida, Total tráfico (Fase 219: sale de
  las 3 anteriores, cada salida cuenta como contestada), Agendamiento,
  Inasistencia, Efectividad de Citas, Tipificación, Calidad) + 4 ocultas esperando
  archivo. MOBILIZE, 6 (Flujo de Llamadas, Llamadas Únicas y de Salida, Flujo por hora,
  Tipificación, Encuesta, Calidad con el Resumen por asesor). Qué base
  alimenta cada una:
  [`docs/inventario-bases-orlant.md`](docs/inventario-bases-orlant.md).
- **Reglas de conteo de la salida en Tipificación** (Fase 174, confirmadas
  por Edwin el 23/10; **ORLANT cambia en la Fase 183**, pedido del 26/10):
  - **ORLANT (Fase 183)**: llamada de salida = SKILL_NAME "-", con
    cualquier TYPE_INTERACTION (agosto: 6.560). Las `out_pre` con skill
    propio (4070 CANCELACIONES Y REPROGRAMACION) cuentan en su skill. Se
    aplica al leer (`server/tipificaciones.js`, `salidaPorGuion`): el
    lector las sigue guardando como antes y no hay que recargar nada.
  - **Mobilize**: llamada de salida = TYPE_INTERACTION `outbound_ma` **o**
    `out_pre`; un SKILL "-" es salida solo con esos dos tipos (Fase 177).
  - "No conectada" es por cliente (`parametros.salidaNoConectada` del
    registro de clientes): ORLANT = `NO_CONTESTAN` + `BUZON`
    (DESCRIPTION_COD_ACT, separadas en la tipificación); MOBILIZE =
    `Cliente_no_contesta`; sin parámetro, el de Mobilize.
  - **WhatsApp (HistChat, Fase 185)**: el día de cada chat sale de
    `DATE_CLOSE` (Wolkvox arma el archivo por fecha de cierre); `DATE` solo
    si la fila no trae cierre.
  - En ORLANT la salida se cuenta **por registro** (cada fila del CDR). El
    teléfono único se usa solo en Llamadas Únicas de Mobilize.
  - **Flujo de Llamadas de Mobilize (Fase 227, pedido de Edwin del 03/11;
    orden de la Fase 248)**: el resumen va como ORLANT — Llamadas ingresadas,
    contestadas, abandonadas, Nivel de servicio (20 s), Nivel de atención,
    Tasa de abandono — y al final Eficacia y FCR (opciones del panel
    `resumenOrden` y `eficaciaEnResumen`, solo Mobilize; migraciones
    `dashboards_config_mobilize_resumen_tarjetas_v1` y
    `dashboards_config_mobilize_resumen_orden_v2`). Mismos números de sus
    sub-pestañas, que se quedan. Tráfico de WhatsApp (todos los clientes)
    usa el mismo orden desde la Fase 248.
  - **Llamadas Únicas y de Salida de Mobilize (Fase 226, pedido de Edwin del
    03/11)**: sin las tablas "De dónde sale cada mes" (cada mitad: tarjetas y
    gráfica; la fuente sigue en Exportar) y tarjeta "Tasa de contacto llamadas
    de salida" = conectadas ÷ total (suma de los meses de MESES; "Pendiente"
    si falta el reporte de no conectadas).
  - **Llamadas Únicas de Mobilize (Fase 191)**: contestadas = filas de
    ingreso del CDR de Tipificación (skill distinto de "-") con
    `unicaDia = 1` (primera del día para ese teléfono, marcada en el
    navegador; el teléfono no se guarda); abandonadas = base
    `llamadas_abandonadas` ("Detalle de llamadas abandonadas" de Wolkvox,
    única por día y ANI). Un mes sin CDR marcado o sin abandonadas usa la
    carga vieja (`llamadas_unicas`); desde la Fase 194, un mes sin el reporte
    de abandonadas muestra 0. Salida conectada = TODAS las filas "-" del CDR
    (Fase 194: ni la prueba ni el duplicado exacto las quitan); no conectadas =
    filas del reporte "5. Detalle de las llamadas para las no conectadas"
    (`llamadas_no_conectadas`, sin quitar repetidas); sin ese reporte, null
    ("Pendiente"). El Centro de este módulo solo lleva Abandonadas y No
    conectadas (las cargas viejas quedan `retirada`, sus datos no se borran).
  - En los meses con CDR, la pestaña "Llamadas y WhatsApp de salida" de
    ORLANT sale del CDR y se reparte en 3P/General por la línea de cada
    asesor en ese mes (Fase 170); sin línea asignada = "Sin asignar".
  - **Tipificación de ORLANT (Fase 186)**: la salida de llamadas y de
    WhatsApp se reparte en Salida General / Salida 3P por la clasificación
    del asesor, **por cliente y sin mes** (tabla `asesor_clasificacion`,
    botón "Clasificación de asesores", solo el administrador); sin
    clasificar = "Sin clasificar", que suma a la salida. Independiente de la
    línea por mes de la Fase 170.
  - **Una sola clasificación (Fase 187, OK de Edwin)**: con
    `parametros.salidaUsaClasificacion = true` en el registro del cliente,
    la pestaña de salida usa la clasificación por cliente en todos los meses
    y la línea mes a mes (`asesor_linea`) deja de usarse sin borrarse.
    **Activo en ORLANT desde la v1.76.1** (migración
    `fase187_salida_una_clasificacion_v1`: copia los asesores con una sola
    línea en todos sus meses, sin pisar a los ya clasificados).
- **Revisión de bugs del 03/11 (Fases 222–225, v1.112.1–v1.114.1)**:
  usuario nuevo sin clientes ni campañas marcados y sin poder dar accesos que
  uno no tiene (`accesosSinEscalar`); base inicial de SURA con lista blanca
  de 10 columnas; fechas en texto DD/MM y "hoy"/mes actual en hora de
  Colombia; el tablero de SURA no ejecuta HTML de los datos; Gestión Humana
  con los últimos 60 meses; caché de Agendas e Inasistencia que sí se limpia
  al cargar. ESLint queda como propuesta sin aplicar
  ([`docs/propuesta-eslint.md`](docs/propuesta-eslint.md)).
- **Calidad de Mobilize (Fases 252–256, v1.126.0–v1.130.0, 05/11)**: el
  módulo de Calidad ya trae lo del HTML de Edwin: campos por plantilla y
  monitoreo completo obligatorio (servidor); **Calidad** en el menú del
  administrador; **Calidad › Plantillas** (solo admin) para importar el
  archivo JSON de una plantilla, con validación, vista previa y versiones (la
  vieja queda inactiva con sus monitoreos; el permiso `plantilla_<familia>`
  vale para todas); formulario **Calificar** como el HTML (SI/NO/N/A, Ver
  criterio, nota en vivo, motivo automático, Sugerir observación, aviso
  "Faltan ítems por calificar"); el rol CALIDAD entra directo a Calificar y ve
  **solo lo que califica**; Resumen por asesor, **Detalle por mes** y
  **Diccionario**; en el dashboard de Mobilize › Calidad, el bloque
  "Resultado de los monitoreos" (no aparece hasta que haya monitoreos) y, en
  "Mis resultados" del asesor, calificación por mes e ítems a reforzar.
  ORLANT y la plantilla genérica siguen con el formulario de siempre. **La
  plantilla de Mobilize no está en el repo** (es público); se importó en
  pantalla el 05/11 (14 ítems, principal; la genérica quedó inactiva). El enlace con la
  Encuesta NPS está solo diseñado (`docs/calidad-plan-edwin-nov.md`).
- **Agendas por usuaria de Clínica Aurora (Fase 259, v1.131.0, 05/11)**:
  carga del reporte de citas de la clínica (se lee y se agrega en el
  navegador; al servidor solo llegan conteos, `agendas_usuaria`), pestaña
  "Agendas por usuaria" (oculta hasta el primer mes cargado) y Admin ›
  "Usuarios del sistema → asesora" (alias por cliente, resueltos al mostrar).
  Octubre cargado y los 5 alias registrados en producción (05/11).
- **Infraestructura**: estado vigente (cuenta AWS, recursos, pipeline,
  respaldos) en [`docs/infraestructura.md`](docs/infraestructura.md), con los
  límites de memoria desde los que hay que actuar (29/12). Pasar a 2 GB no es
  urgente: [`docs/servidor-2gb.md`](docs/servidor-2gb.md).
- **Pendientes**: un solo lugar, [`docs/pendientes.md`](docs/pendientes.md),
  en tres grupos: lo que espera a Edwin, lo que espera a otra persona y lo
  que ya se puede hacer (ordenado de nuevo el 28/12/2026).
- **Mapa de la documentación**: [`docs/README.md`](docs/README.md).

### Números de control

Últimos valores verificados en producción (por la API y en pantalla, con
sesión). El detalle de cada verificación está en
[`docs/historico/progress-fases.md`](docs/historico/progress-fases.md),
en la fase indicada. La cuenta CLIENTES_DASH no se ha vuelto a verificar
desde la Fase 130 (ver `docs/historico/pendientes-hasta-2026-12-23.md`, sección 1).

| Indicador | Valor | Fase |
|---|---|---|
| Gestión STA de ORLANT, tras el histórico (25/11) | 6.770 casos: 5.425 gestionados (sep 4.009 · oct 1.132 · nov 284), 1.102 disponibles y 243 asignados; 1.102 gestiones del histórico de disponibles que cuentan (nov 345 · oct 367 · sep 390) | STA12 / STA13 |
| MESES en ORLANT (v1.94.0, Ago+Sep suman) | Tráfico de Llamadas 20.891 / 19.638 / 1.253 · WhatsApp 15.358 · Agendas 24.186, 40,52 % · Inasistencia 7,03 % · Efectividad de Citas 72,12 % (ago 70,57 % · sep 73,54 %; fórmula anterior, ver la fila de la Fase 212) · Tipificación 34.661 llamadas / 25.319 WhatsApp; verificado en producción | 207 |
| Tipificación de Llamadas (ORLANT) | Ago 14.940 · Sep 19.721 (recargado del CDR, mismas filas) | 116 / 174 |
| Llamadas de salida en Tipificación (ORLANT, sep) | 10.791 = 5.687 conectadas + 5.104 no conectadas (regla anterior) | 174 / 177 |
| Llamadas de salida, regla de la Fase 183 (ORLANT) | Ago 6.560 (cifra de Edwin) · Sep 10.404 (filas con skill "-" del CDR del 23/10); falta verlas en producción con sesión | 183 |
| Tipificación de WhatsApp (ORLANT) | Ago 12.101 (3.381 de salida) · Sep 13.218 (4.013 de salida), por fecha de cierre (recarga del 26/10) | 185 / 208 |
| Tráfico de Llamadas (ORLANT) | Ago 10.411/9.374/1.037 · Sep 10.480/10.264/216: incluye Confirmaciones, Cancelaciones y Reprogramación y Atención Tutelas (recarga del 26/10). Sin ellas, Ago 8.911/7.961/950 · Sep 9.043/8.883/160. Falta que Edwin confirme si cuentan | 115 / 208 |
| Tráfico de WhatsApp (ORLANT) | Ago 7.390/7.370/20, SL20 36,05 % · Sep 7.968/7.953/15, SL20 39,88 % | 116 |
| WhatsApp por rangos (ORLANT, oct, 1–22/10) | 5.196 conversaciones; 0 a 3 min 57,6 % | 165 / 166 |
| Agendas (ORLANT) | Desde el 29/10 los 3 meses en base cruda (recargados por la interfaz: ver Fase 213): Ago 11.039 · Sep 13.088 · Oct 8.635 (01–24/10) = General 5.142 + 3P 3.493. Antes (formato anterior): Ago 11.040 · Sep 13.146 | 126 / 210 / 213 |
| Agendas de octubre por sede (ORLANT, todas / General / 3P, v1.98.0) | Principal 5.425 / 2.779 / 2.646 · 34 (Audífonos) 2.118 / 1.997 / 121 · Poblado 548 / 24 / 524 · Rionegro 477 / 342 / 135 · Llanogrande 67 / 0 / 67 · suma 8.635; verificado en producción | 212 |
| Inasistencia (ORLANT) | Ago 11.189/786/48, 7,45 % · Sep 12.194/749/61 · período 7,03 % | 130 |
| Calidad (ORLANT) | Sep: 95 monitoreos, promedio 94,79 % · Oct (carga del 29/10): 58 monitoreos, 20 asesores, promedio del equipo 96,72 % (54 sobresaliente, 4 no crítico, 0 crítico), 12 asesores por encima y 8 por debajo; verificado en producción · Sep+Oct juntos: 153 monitoreos, promedio 95,52 (referencia fija, no cambia), 21 asesores y ningún «Sin asesor» desde el 04/12 (los 16 de septiembre se corrigieron con el CDR) · Nov (en curso, monitoreos normales que registra un supervisor desde la interfaz, desde el 12/11 21:35): 41 al 13/11 · total al 13/11: 194 monitoreos, promedio 95,38 (crece mientras se califique noviembre) | 130 / 213 / 348 / 04/12 |
| Ranking de asesores (ORLANT, desde la v1.104.0: agendas ÷ TODO el CDR de Tipificación del asesor, ingreso + salida, llamadas + WhatsApp) | Equipo: Ago 42,60 % (11.039 ÷ 25.914) · Sep 41,40 % (13.088 ÷ 31.614) · Oct 41,80 % (8.631 ÷ 20.650); control INCO3 ago = 505 llamadas + 628 WhatsApp = 1.133 (205 de ingreso + 928 de salida), cifra de Edwin. Marcados "⚠ agenda más de lo que registra Wolkvox" (>100 %): Ago 3 · Sep 2 · Oct 2. Aparte: OTROS (oct 4 agendas) y agentes de Wolkvox sin usuario de Agendamiento (Ago 8 · Sep 3 · Oct 4). Filtro de agendas oct: 3P 3.492 · General 5.139 (v1.103.0). Verificado en producción. Antes, solo ingreso (v1.101.0): Ago 64,56 % · Sep 70,66 % · Oct 66,24 %; archivo EFECTIVIDAD_AGENDAMIENTO: Ago 41,17 % · Sep 40,00 % | 122 / 213 / 214 |
| Efectividad de Citas (ORLANT, fórmula nueva desde la v1.99.0: agendas ÷ (llamadas contestadas + WhatsApp contestados)) | Con las agendas recargadas el 29/10: Ago 65,93 % (11.039 ÷ 9.374 + 7.370) · Sep 71,84 % (13.088 ÷ 10.264 + 7.953) · Oct 67,17 % (8.635 ÷ 7.343 + 5.512, mes parcial: datos hasta el 24/10) · MESES Ago+Sep 69,01 % · 3 meses 68,52 %; verificado en producción (v1.100.0). Con las agendas anteriores: Sep 72,16 %, Ago+Sep 69,18 %. Antes (archivo CITAS_ATENDIDAS): Ago 70,57 % · Sep 73,54 % · período 72,12 % | 126 / 212 |
| Llamadas y WhatsApp de salida (ORLANT) | Ago (archivo): llamadas 6.560, WhatsApp 3.381 · Sep (CDR): llamadas 10.791, WhatsApp 4.013 | 127 / 177 / 208 |
| Tipificación de Mobilize (llamadas) | Ago 81 · Sep 170 (salida 67 = 52 + 15) · Oct 134 (CDR recargado el 28/10) | 173 / 208 |
| Llamadas de salida de Mobilize | Oct 85 = 45 conectadas + 40 no conectadas | 171 |
| Llamadas Únicas de Mobilize (contestadas del CDR desde la recarga del 28/10) | Ago 50 = 48 + 2 · Sep 87 (sin base de abandonadas) · Oct 64 = 62 + 2 · Todos 201 | 191 / 208 |
| Llamadas Únicas y de Salida de Mobilize (v1.82.0) | Oct: únicas 64 = 62 contestadas (CDR) + 2 abandonadas · salida 86 = 45 conectadas (todas las filas "-") + 41 no conectadas (reporte 5) · Ago/Sep: conectadas 28 / 67 (las cifras de Edwin, desde la recarga del CDR del 28/10), no conectadas 53 / 90 | 191 / 194 / 208 |
| Resumen de calidad de Mobilize | Ago 2 asesores, 11 monitoreos, 98 %, 0 críticos · Sep 3, 34, 97,35 %, 2 · Oct 3, 27, 97,22 %, 2 (el octubre anterior, 34 / 97,35 %, era septiembre) | 202 |
| Encuesta de Mobilize (base completa de Wolkvox) | Ago 21 · Sep 45 · Oct 82 encuestas; comentarios con ID 1 / 2 / 4; P3 "Sí" 5 / 3 / 19 | 193 |
| Tarjetas de Mobilize con MESES = Todos (v1.91.0, suman todos los meses) | Flujo 277/272/5, 98,2 % · FCR 69,2 % (27/39) · Únicas 201 · Salida 324 · Tipificación salida 140 · Calidad 97,4 % / 72 / 4; verificado en producción (Únicas, Salida y Tipificación cambiaron con la recarga del CDR del 28/10; en la Fase 203 eran 208 / 320 / 136) | 203 / 208 |
| One & Done / FCR de Mobilize (base: contestaron la pregunta 1, v1.88.0) | Ago 5/6 = 83,3 % · Sep 3/5 = 60 % · Oct 19/28 = 67,9 % (antes, sobre el total: 23,8 % · 6,7 % · 23,2 %); verificado en producción | 200 |
| NPS de la Encuesta de Mobilize | Oct 21,4 (28 contestaron la pregunta 1; promotores 57,1 %, detractores 35,7 %) | 195 |
| Flujo por hora de Mobilize | Oct: ingresadas 106, contestadas 104, abandonadas 2 (10 tramos x 31 días); Ago+Sep 171 / 168 / 3; Todos 277 / 272 / 5 (= tarjetas de Flujo de Llamadas) | 196, 209 |
| Resumen de Flujo de Llamadas de Mobilize (v1.114.0: con Nivel de servicio, Tasa de abandono y Eficacia) | Todos: 277 / 272 · NS 95,91 % · abandono 1,8 % · Eficacia 49,4 % (121/245) · 5 · 98,2 % · FCR 69,2 %. Oct: 106 / 104 · 96,92 % · 1,9 % · 47,2 % · 2 · 98,1 % · 67,9 %. Sep+Oct: 210 / 208 · 98,69 % · 1 % · 50,5 % · 2 · 99,1 % · 66,7 %. Iguales a las sub-pestañas; verificado en producción | 227 |
| Tasa de contacto de salida de Mobilize (v1.113.0, Todos) | 140 conectadas ÷ 324 = 43,2 %; verificado en producción | 226 |
| Eficacia de Mobilize (sub-pestaña propia desde la v1.87.0) | Oct 47,2 % = 42 de 89 contestadas de ingreso con código positivo (Agendamiento de mantenimientos 31 + Link de pagos 11); verificado en producción | 198 / 199 |
| Total tráfico (ORLANT, v1.110.0: entrada de Tráfico de Llamadas y de WhatsApp + llamadas y WhatsApp de salida; cada salida cuenta como contestada) | Ago 27.742 ingresados / 26.685 contestados (96,2 %) · Sep 32.865 / 32.634 (99,3 %) · Oct 20.671 / 20.542 (99,4 %) · Ago–Oct 81.278 / 79.861 (98,3 %). La salida cuadra con su pestaña y los contestados de entrada con Efectividad de Citas. Tipificación, filtro "Entrada o salida" (todos los meses): llamadas 24.354 + 21.988 = 46.342, WhatsApp 24.298 + 10.057 = 34.355. Verificado en producción | 219 |
| Total tráfico (Clínica Aurora, v1.112.0, todavía sin CDR: solo entrada) | 2.456 ingresados (Tráfico de Llamadas 875 + Tráfico de WhatsApp 1.581) / 2.408 contestados (850 + 1.558) = 98 %. Verificado en producción | 220 |
| SURA — Televentas: pólizas por mes (tarjetas de "Cargar información" = LEEME de Edwin) | Mar 22 · Abr 109 · May 109 · Jun 291 · Jul 315 · Ago 304 · Sep 423 · Oct 335 (filas con venta: 22 · 109 · 109 · 285 · 310 · 300 · 414 · 329; octubre se recargó el 30/10 — antes 316 / 310). Base inicial y estrategias de octubre: 31.000 registros cada una; base inicial de noviembre: 30.000; metas de Odontológico mar–oct. Verificado en producción (v1.106.1; v1.112.0 con la sesión del cliente) | 216, 221 |

## Índice de fases

Título de cada fase (detalle completo en
[`docs/historico/progress-fases.md`](docs/historico/progress-fases.md),
mismo orden):

- Fase 0 — Auditoría de punto de partida
- Fase 1 — Backend Calidad y Metas
- Fase 2 — Sistema de dashboards configurables, nivel profesional
- Fase 3 — Dashboards de cliente restantes
- Fase 4 — Inventario y Gerencia
- Fase 5 — Seguridad y estabilidad
- Fase 6 — Infraestructura y despliegue en AWS
- Fase 7 — Verificación final integral
- Fase 8 — Reporte final
- Fase 8.1 — Auditoría post-cierre: XSS almacenado (2026-09-10)
- Fase 9 — Despliegue real en AWS (2026-09-10)
- Fase 10 — Feedback de Edwin (rama `feature/feedback-edwin-2026-09-10`)
- Fase 11 — Cierre: Gestión Humana + pasada de calidad + merge a producción (2026-09-10)
- Fase 12 — Apps de escritorio y Android (rama `feature/apps-desktop-android`, 2026-09-10)
- Fase 13 — Cierre total: producción sirviendo la versión nueva (2026-09-10)
- Fase 14 — Layout responsivo en celular: navbar + sidebar (rama `fix/responsive-navbar-sidebar-movil-2026-09-11`, 2026-09-11)
- Fase 15 — Logo del navbar ilegible por contraste (rama `fix/logo-navbar-contraste-2026-09-11`, 2026-09-11)
- Fase 16 — Datos de demostración para todos los dashboards + PRs #9/#10 (2026-09-14)
- Fase 17 — Cierre de dos cabos sueltos de la Fase 16: credenciales de demo y aviso de datos ficticios (2026-09-14)
- Fase 18 — Trafico de llamadas: carga real de Volvox, mapeo de skills y grafica con filtros (2026-09-14)
- Fase 19 — Semáforo de color configurable + carga masiva de Cartera (2026-09-15)
- Fase 20 — Cierre del módulo "Flujo de Llamadas" contra el pedido de Edwin (2026-09-15)
- Fase 21 — Ajustes finos de "Flujo de Llamadas" tras la llamada real con Edwin (2026-09-15)
- Fase 22 — Plantilla oficial de Tráfico publicada como descarga (2026-09-15)
- Fase 23 — QA de la plantilla oficial de Tráfico en producción (PRs #27-30, 2026-09-15)
- Fase 24 — Plantilla consolidada de carga (PRs #31-37, 2026-09-15)
- Fase 25 — Diagnóstico de solo lectura para producción (PRs #38-39, 2026-09-15)
- Fase 26 — Fix: la cascada de borrado de dashboards ya no borra los Excel cargados (PRs #40-43, 2026-09-16)
- Fase 27 — Botón "Previsualizar" + filtros y colores estables en gráficas (PRs #44-46, 2026-09-16)
- Fase 28 — Auditoría de solo lectura de las 3 campañas prioritarias (PR #47, 2026-09-16)
- Fase 29 — Auditoría general de la plataforma ("Radiografía InConexion®") + 4 mejoras técnicas (2026-09-17)
- Fase 30 — Cierre del resto de la lista de auditoría (deps mayores) + fix de `main` roto + auditoría del flujo de carga (PRs #55-57, 2026-09-17)
- Fase 31 — Fix: una hoja renombrada en la plantilla consolidada ya no se pierde en silencio (2026-09-17)
- Fase 32 — Pantalla de mapeo manual de skill de Wolkvox → campaña (2026-09-17)
- Fase 33 — Dashboard de ORLANT con las 16 gráficas del PDF de InCo (PRs #64-65, 2026-09-18)
- Fase 34 — Fix: Tipificación duplicaba categorías en el pie + datos de prueba dejados visibles a propósito (PR #70, 2026-09-18)
- Fase 35 — Tema oscuro/claro para toda la plataforma (PR #72, 2026-09-18)
- Fase 36 — Trafico real de ORLANT (agosto 2026) + retiro de los datos de prueba de la Fase 34 (2026-09-18)
- Fase 37 — Cronograma y Metas de Monitoreo reorganizado en sub-pestañas (PR #76, 2026-09-18)
- Fase 38 — Gráficas de ASA/ATA, Wait Time y Niveles de Servicio 10s/30s en Tráfico (PR #78, 2026-09-18)
- Fase 39 — Llamadas 3P/General y Nivel de Atención de ORLANT se calculan solos desde Tráfico (PR #80, 2026-09-18)
- Fase 40 — "Una gráfica por pestaña": Tráfico/Wolkvox y el dashboard normal de ORLANT reorganizados en sub-pestañas (2026-09-21)
- Fase 40b — Menú de ORLANT reducido a "Calidad" y "Tráfico de Llamadas" — TEMPORAL (2026-09-21)
- Fase 41 — Escaneo completo: tema oscuro/claro, bugs cosméticos conocidos y QA funcional general (2026-09-21)
- Fase 42 — Extiende el escaneo de tema/QA a las 8 campañas restantes + cierra los colores tenues pendientes (2026-09-21)
- Fase 42-bis — Limpieza de la rama sin usar de la Fase 36 (2026-09-21)
- Fase 45 — Ajustes de Tráfico de Llamadas + valores numéricos visibles en las gráficas (2026-09-21)
- Fase 46 — Menú lateral desplegable (2026-09-21)
- Fase 47 — Auditoría de cumplimiento vs. la reunión con Edwin (21/09) (2026-09-21)
- Fase 48 — Revisión de seguridad y de bugs de las Fases 45-47, integradas (2026-09-21)
- Fase 49 — Verificación física completa, por rol de usuario, con navegador real (2026-09-21)
- Fase 50 — Módulo de Tráfico de WhatsApp: plantilla real, carga, dashboard (2026-09-21)
- Fase 51 — Verificación final del módulo de Trafico de WhatsApp: código + base de datos + navegador (2026-09-22)
- Fase 52 — Fix real: la carga de WhatsApp por el modal "Cargar Datos de Dashboards" no reconocía el archivo (2026-09-22)
- Fase 53 — Subida manual guiada del archivo real de WhatsApp por la web (2026-09-22)
- Fase 54 — KPIs de WhatsApp desconectados en la franja global de ORLANT (2026-09-22)
- Fase 55 — Verificación final consolidada del módulo de Tráfico de WhatsApp (2026-09-22)
- Fase 56 — Carga real de Trafico de WhatsApp en producción (en curso, 2026-09-22)
- Fase 57 — Color por cola en las gráficas de Tráfico de WhatsApp (2026-09-22)
- Fase 58 — Unificación de ramas a main + auditoría completa de código, base de datos y verificación web (2026-09-22)
- Fase 59 — Confirmación de la Fase 58 + arreglo de los 2 hallazgos pendientes (2026-09-22)
- Fase 60 — Filtro "Skill" de Trafico de Llamadas: de listbox multi-select a desplegable (2026-09-22)
- Fase 61 — Investigación: qué de lo hecho para ORLANT se puede extender al resto de clientes (2026-09-23)
- Fase 63 — Unificación del tipo de pestañas/gráficas de ORLANT (Calidad, Tráfico de Llamadas, Tráfico de WhatsApp) en el resto de plantillas (2026-09-23)
- Fase 64 — Unificación de ramas, confirmación de producción, y auditoría completa (código + BD + navegador) (2026-09-23)
- Fase 65 — Resuelve los 3 hallazgos de la Fase 64 (dropdown Skill + AHT Promedio real) + revisión independiente con subagentes (2026-09-23)
- Fase 66 — Plantilla unificada de Tráfico para ORLANT (Llamadas + WhatsApp en un solo archivo) (2026-09-23)
- Fase 67 — Por qué producción seguía sirviendo la plantilla vieja de ORLANT, y prueba real de punta a punta en producción (2026-09-23)
- Fase 68 — Ajustes pedidos por Edwin en la revisión del 23/09 (vista mensual, quitar franja de KPIs de ORLANT, solo SL20, quitar Wait Time, y Tráfico de WhatsApp igual a Tráfico de Llamadas) (2026-09-24)
- Fase 70 — Inventario de ORLANT, causa del 403, y retiro de las apps móvil/escritorio (2026-09-24)
- Fase 71 — Prepara la hoja "resumen" de ORLANT antes de la base de Edwin + revisión de Calidad (2026-09-24)
- Fase 72 — Auditoría de seguridad y fallos (2026-09-24)
- Fase 73 — Limpieza de ramas (2026-09-24, sin PR de código)
- Fase 75 — Arregla lo que encontró la Fase 74 + pendientes chicos sin bloqueo (2026-09-25)
- Fase 76 — Cierra los 4 detalles que dejó la Fase 75 (2026-09-25, automática)
- Fase 78 — Agendas de ORLANT: citas asignadas por especialidad (2026-09-25, automática)
- Fase 77 — Reunión con Edwin (25/09): fixes de Tráfico + Tipificación de ORLANT (2026-09-25, automática)
- Fase 79 — La carga de Agendas/Tipificación falló en producción: causa real, arreglo y carga de los datos reales (2026-09-28, automática)
- Fase 80 — Carga real de Agendas/Tipificación en producción + cierre de pendientes (2026-09-28, automática)
- Fase 81 — Auditoría de seguridad y QA de toda la plataforma: inyección SQL + permisos + no-regresión (2026-09-28, automática)
- Fase 82 — Cierra el hueco de POST /dashboard/cargas que la Fase 81 dejó pendiente de decisión (2026-09-28, automática)
- Fase 83 — Cada usuario ve SOLO los módulos/pestañas/botones a los que tiene permiso (esconder, no mostrar en gris) (2026-09-28, automática)
- Fase 84 — Plantilla de Excel de ORLANT al día: una hoja por cada tipo de dato que ya se puede cargar (2026-09-28, automática)
- Fase 85 — "Exportar" del dashboard genérico no exportaba nada en ninguna pestaña (2026-09-28, automática)
- Fase 86 — 3 ajustes de la Fase 85: nada de commits directos a `main`, frenar fechas futuras al cargar, y que el selector "MES" mueva todas las pestañas (2026-09-28, automática)
- Fase 87 — Notas del jefe (nivel de servicio en Resumen, WhatsApp a 5 min, tipografía unificada) + 2 revisiones pendientes de la Fase 86 (2026-09-29, automática)
- Fase 88 — barrido de bugs después de las Fases 75-87, más revisión de exposición pública del repo (2026-09-29, automática)
- Fase 90 — WhatsApp con los DOS niveles de servicio (20 s y 5 min) + arreglar el selector de MES y las fechas (2026-09-30, automática)
- Fase 91 — encontrar por qué en producción el selector de MES solo mostraba Ago-26 (2026-09-30, automática)
- Fase 92 — poner a funcionar el dominio nuevo `https://informa.inconexion.com.co` (2026-09-29, automática)
- Fase 93 — quitar duckdns por completo: todo desde informa.inconexion.com.co (2026-09-29, automática)
- Fase 94 — Agendamiento como lo pidió Edwin + orden de pestañas + aviso de WhatsApp más claro + análisis de brecha de Calidad (2026-09-29, automática)
- Fase 95 — Calidad: lo que Edwin ya decidió (fecha/evaluador automáticos, codificación en lista, alerta al asesor) + versión 1.0 con CHANGELOG + limpieza del repo público (2026-09-30, automática)
- Fase 96 — activar la seguridad de GitHub que estaba apagada + CI sin Node 18/20 y con límite de tiempo (2026-09-30, automática)
- Fase 98 — Inasistencia de ORLANT: base real, pestaña con filtro por mes y por especialidad, y carga en producción (2026-09-30, URGENTE, automática)
- Fase 97 (continuación) — PAUSADA la parte de AWS; hecho lo que no depende de credenciales (2026-09-30)
- Fase 97 (continuación 2) — revisión del log de `verificar-logs-produccion` y corrección de los 2 workflows (2026-09-30)
- Fase 97 (continuación 3) — borradas las 40 corridas viejas de GitHub Actions con datos de producción (2026-09-30, autorizado explícitamente)
- Fase 99 — las opciones de los desplegables se veían en blanco (texto blanco sobre fondo blanco) (2026-09-30)
- Fase 100 — revisión final de ORLANT antes de entregar: 2 arreglos reales encontrados en producción (2026-09-30)
- Fase 101 — Inasistencia: la vista principal pasa a ser "Por mes" (total de todas las especialidades juntas) (2026-09-30)
- Fase 100 (continuación) — Tema B: guía de uso (2026-09-30)
- Fase 100 (continuación) — Tema C: monitor automático de producción (2026-09-30)
- Fase 100 (cierre) — lo que ve un usuario sin admin, confirmación de la plantilla, y verificación en vivo del monitor (2026-09-30)
- Fase 102 — escaneo completo de seguridad y bugs (2026-10-01)
- Fase 103 — dashboards de cliente a pantalla completa (2026-10-01)
- Fase 104 — ranking de agendamiento por asesor (2026-10-01)
- Fase 105 — #gd-modal no cubría el viewport exacto (2026-10-01)
- Fase 106 — Inasistencia solo en porcentaje, por mes (2026-10-01)
- Fase 108 — Inasistencia con la base nueva: por mes, filtros de sede/especialidad/entidad, resumen de todos los meses, barra por especialidad (2026-10-01)
- Fase 109 — Auditoría de las 3 escaladas de la Fase 102, Inasistencia en línea y acciones de workflows fijadas a SHA (2026-10-01)
- Fase 110 (URGENTE) — usuarios de ejemplo con contraseña pública seguían activos en producción (2026-10-02)
- Fase 111 — 2 bases nuevas de ORLANT: el ranking pasa a ser EFECTIVIDAD de agendamiento + Efectividad de citas atendidas (2026-10-02)
- Fase 112 — revisión general de toda la plataforma + reorganización completa del repo (2026-10-02)
- Fase 113 — registro de inicios de sesión + "Cambiar mi contraseña" + revisión diaria de la salud del servidor (2026-10-02)
- Fase 114 (URGENTE) — respaldos automáticos vueltos a activar (nunca se habían instalado en la instancia nueva) + alerta alta de Dependabot (SheetJS) resuelta (2026-10-02)
- Fase 115 — Tráfico de Llamadas de agosto y septiembre 2026, con la línea REGIMEN ESPECIALES (faltaba desde la Fase 67): lector al día (hoja "Hoja1", WAIT_TIME/AHT con fecha boxeada) y carga real en producción (2026-10-04)
- Fase 116 — Tráfico de WhatsApp (formato diario real de Wolkvox) y Tipificación (export completo HistCDR) de agosto y septiembre 2026, sin duplicados; fix real de un residuo huérfano por un defecto del reemplazo por rango de la Fase 115 (2026-10-04)
- Fase 117 — Revisión final integral (seguridad + bugs) antes de entregar ORLANT: 2 arreglos reales (orden del Historial, inyección de fórmulas en la plantilla de Calidad), resto de la plataforma verificado sin hallazgos nuevos (2026-10-05)
- Fase 118 — Cierra con evidencia lo que la Fase 117 dejó sin demostrar: matriz de acceso de las 113 rutas EJECUTADA (51 pruebas, reconfirma las 3 escaladas críticas de la Fase 102), privacidad del HistCDR completo EJECUTADA con valores centinela, verificación en producción con sesión real, 1 test flaky corregido; barrido visual/código muerto/XSS dinámico/zonas horarias quedan pendientes (2026-10-05)
- Fase 119 — Deja ORLANT lista para entregarla al cliente: recorrido en producción con la cuenta REAL del cliente (CLIENTES_DASH) confirmado por JWT, cargar un mes nuevo nunca daña los ya cargados (26 pruebas EJECUTADAS, las 7 bases), matriz de acceso de las 7 familias de carga masiva EJECUTADA (1 hallazgo real de bajo riesgo documentado: Tráfico de Llamadas sin campaignAccess por diseño), zonas horarias EJECUTADAS con procesos reales TZ=UTC/TZ=America-Bogota, guía de uso + checklist de aceptación + procedimiento de carga mensual al día; barrido visual/código muerto/XSS dinámico/fallas de UI siguen pendientes (2026-10-05)
- Fase 120 — Verificación dato por dato de los 3 archivos reales que envió InCo (Llamadas 150 filas, WhatsApp 258 filas, Tipificación 34.661) contra producción, recorriendo TODAS las sub-pestañas (no solo la que abre por defecto, el hueco real que dejaba pasar un AHT de WhatsApp en blanco sin que nadie lo notara); se quitó el AHT de WhatsApp (Wolkvox nunca lo entrega) con migración idempotente + reactivación sin tocar código; 2do hallazgo real: el ATA de Llamadas Y de WhatsApp se promediaba ponderado por el total en vez de por los abandonos reales (corregido, con el efecto numérico documentado); la revisión automática de cada PR ahora también confirma que un aviso de "sin datos" quede visible de verdad, no solo que el canvas esté escondido (2026-10-05)
- Fase 122 — Carga real de ORLANT de agosto-septiembre/2026 (Tipificación de WhatsApp, Agendas, Efectividad de Agendamiento) + pedidos de la reunión con Edwin (alias de nombre de asesor, nombre completo del mes); 3 hallazgos reales encontrados y corregidos al cargar los archivos reales (límite de tamaño de Agendas, el navegador sin responder con archivos grandes de 1 sola hoja, y un defecto que bloqueaba SIEMPRE el reconocimiento de Tipificación de WhatsApp) (2026-10-06)
- Fase 123 — Re-carga de TIPIFICACIONES.xlsx para consolidar el alias "_falla" (pendiente de la Fase 122) + identificación de otros 4 archivos reales de Descargas que ya coincidían con lo cargado (se dejaron sin tocar, decisión del usuario) (2026-10-06)
- Fase 124 — Revisión de errores y bugs probando la página real en producción (lo que la Fase 122 dejó sin cubrir: tema oscuro, 1920×1080, móvil, efecto real del alias, mes parcial de julio) + 1 vulnerabilidad crítica de npm audit corregida + 1 función muerta borrada + reorganización completa de la documentación (`docs/pendientes.md` en 5 secciones, `docs/README.md`, `docs/plantillas-inventario.md` nuevos) (2026-10-06)
- Fase 125 — Cierre de lo que la Fase 124 dejó sin hacer: corrección del margen de tamaño de carga (era por archivo, no acumulado) + aviso de carga demasiado grande antes de enviar + guía de uso y checklist de Edwin al día + XSS/exports/eje secundario del combo probados de verdad con Playwright contra la página real, no solo lectura de código (2026-10-06)
- Fase 126 — Pedido de Edwin: borrado de todos los meses de prueba de producción (Inasistencia Ene-Jul/2026, Efectividad de Citas Ene-Mar/2026, Agendas Abril/2025), con un endpoint nuevo de solo administrador (dry-run + conteo exacto obligatorio) construido para la ocasión; retiro del aviso de Nivel de Servicio a 5 minutos de WhatsApp y redacción simplificada del aviso de mes incompleto en Inasistencia; propuesta (sin programar) de un indicador de llamadas de salida (2026-10-06)
- Fase 127 — Indicador de Llamadas y WhatsApp de SALIDA (archivo mensual de Edwin): nueva pestaña "Salida" (tabla propia `salida_mensual`, confirmación explícita del año del mes antes de guardar, nunca en silencio); hallazgo real con Playwright contra un archivo sintético de la forma exacta del real (encabezado en la fila 3, 2 filas vacías antes) -- un archivo válido no se reconocía porque el buscador de encabezados por rango acotado solo miraba el primer renglón del rango usado de la hoja, corregido y cubierto con pruebas; carga real en producción sujeta a parada obligatoria y al "OK cargar" explícito del usuario (2026-10-06)
- Fase 128 — 4 pedidos de la reunión de validación con Edwin del 2026-10-06: Parte 1, pestaña "Salida" renombrada a "Llamadas y WhatsApp de salida" y reubicada junto a Tráfico de WhatsApp (migración idempotente nueva, reposición incondicional por el mismo criterio que `orden_pestanas_v2` -- hallazgo real: gatearla al label viejo habría dejado mal ubicada cualquier instalación nueva); Parte 2, corrección por construcción del hallazgo de privacidad de `revision-final.js` (`veredictoSubvista` ya nunca devuelve texto crudo del DOM, solo conteos/veredicto de lista fija -- cierra la clase completa del problema, no solo el caso de "Ranking de asesores"), con prueba automática nueva que confirma con un nombre ficticio que no se filtra; mismo criterio aplicado al resto de `scripts/produccion/`; Parte 3, nueva base `monitoreos` en el borrado por rango (mismo endpoint auditado de la Fase 126) para retirar los 37 monitoreos de prueba de Calidad confirmados por Edwin, con respaldo manual confirmado antes del cambio; Parte 4, housekeeping (30 ramas locales ya mergeadas, lockfile al día, `.gitignore` de la configuración local de Codex); verificación real en producción EJECUTADA (2026-10-07): `revision-final.js` corrido con sesión real del usuario (0 nombres, 0 discrepancias, Salida confirmada), y los 37 monitoreos de prueba de Calidad borrados de verdad tras el "sí" explícito del usuario sobre el conteo exacto (37, 2026-09) — Calidad de ORLANT queda en 0, "Sin datos" visible, 0 errores (2026-10-06/07)
- Fase 129 — Recarga de Inasistencia de ORLANT: incidente real de escritura accidental en producción (dry-run con `page.exposeFunction` -- corregido por construcción con `dry-run-seguro.js`), auditoría completa de privacidad del incidente (nunca llegó al repo/PR/CI), y hallazgo real nuevo (v1.15.1): una celda de fecha con formato Excel llegaba como objeto `Date` por un efecto secundario de `cellNF:true`, bloqueando en silencio cualquier re-carga del archivo completo -- corregido; Inasistencia restaurada al umbral de privacidad original (Ago-26 352 filas/54 entidades/11.189/786/7,45 %, ene-jul vueltos a borrar, septiembre intacto) (2026-10-07)
- Fase 130 — Calidad real de septiembre/2026 (95 monitoreos) + pedidos de la reunión con Edwin del 2026-10-07 (Inasistencia acepta "FECHA CITA"/normaliza SEDE 34, quita el aviso "incompleto", nueva gráfica de nombre+% promedio por asesor en Calidad) + 2 hallazgos reales corrigiendo la carga masiva de Calidad (filas de plantilla sin diligenciar, observaciones hasta 500 caracteres) + Parte 7: el limitador de tasa de la API ya no bloquea a toda una oficina por el error de una sola persona (ahora cuenta por usuario autenticado, no por IP); verificación final completa en producción (ADMIN y CLIENTES_DASH) EJECUTADA, con 2 traspiés reales documentados (límite de tasa agotado por corridas repetidas, autocompletado del navegador) antes de confirmarla en verde (2026-10-07)
- Fase 131 — Cliente Mobilize: pestañas "Flujo de Llamadas" y "Tipificación" reusando el motor de ORLANT, "Última actualización" visible en cada dashboard (naranja Mobilize/verde de marca el resto), carga real de septiembre/2026 verificada en producción (2026-10-08)
- Fase 132 — Marca InConexion®: logo real, favicon, teal oficial de marca (`#004150`) y tipografía Quicksand autoalojada; cambio puramente visual, 2 hallazgos de contraste pre-existentes documentados sin corregir (fuera de alcance, pertenecen a la Fase 121) (2026-10-08)
- Fase 134 — Solo ORLANT y MOBILIZE quedan en producción: borrado de los otros 12 clientes (0 filas de datos reales, solo plantilla vacía), migración idempotente `fase134_borrar_clientes_v1`; **incidente de proceso real** (cierre retroactivo en la Fase 137): el PR se mergeó y desplegó sin el dry-run ni el "OK borrar" planeados — verificación posterior reportó 0 pérdida de datos; regla nueva en `CLAUDE.md` a partir de esto (2026-10-08)
- Fase 135 — Auditoría completa de UI/UX y movimiento (solo auditoría, sin tocar producto ni producción): decisión de librería de movimiento con números reales (`motion` vendorizado, 22 KB gzip), inventario de consistencia contado con `grep`, 13 hallazgos con evidencia (bug de responsive en pestañas de ORLANT a 412px, CLS 0.81 al abrir un dashboard, Chart.js sin config de animación propia, 5 sistemas de modal sin transición compartida), línea base de rendimiento medida y plan de 8 PRs para la Fase 136 (2026-10-08)
- Fase 136 — Mejoras visuales y movimiento: ejecuta el plan de 8 PRs de la auditoría de la Fase 135 (F01 pestañas móviles, F02 CLS, tokens, base de movimiento sin vendorizar `motion` -- 49 KB gzip real, más del doble de lo estimado --, componentes base, F03 transición de pestañas + Chart.js, F09 microinteracciones, F08+F11 toast de login + pantalla completa, y F04 modales unificados con Escape, el PR de mayor riesgo, aprobado con "OK modales" tras 2 condiciones de progressive enhancement/reabrir-durante-salida); PR 9 (scroll) descartado sin candidato real; verificación de cierre en producción confirmó MOBILIZE/tema oscuro/modales/F01 en vivo, con 1 hallazgo sin resolver (inestabilidad real, no reproducible en local, al cambiar de pestaña en ORLANT -- documentado, no es regresión de esta fase) (2026-10-09)
- Fase 141 — Reunión con Edwin del 13/10: "Flujo de Llamadas"/"Flujo de WhatsApp" y Tipificación lado a lado (Parte A); corrección de Llamadas Únicas de septiembre (Parte B); mitad "Llamadas de salida" en la pestaña Llamadas Únicas de Mobilize (Parte C) (2026-10-13)
- Fase 142 — Carga real de Llamadas de salida de Mobilize (septiembre), rechazo de "NO CONTESTADAS" en Llamadas Únicas, y Nivel de Servicio de WhatsApp de ORLANT por rangos de minutos (2026-10-14)
- Fase 144 — Bloque A de UI/accesibilidad publicado: A1–A3 uno por uno (v1.34.1–1.34.3) y A4–A8 + A3b juntos en v1.34.4 por el 429 del registro de imágenes (2026-10-14)
- Fase 145 — Ajustes de Mobilize para la entrega: "ASA y ATA" + "AHT", "Llamadas Únicas y de Salida", sin aviso amarillo falso, % legibles en las tortas; verificado en producción (v1.35.0, 2026-10-14)
- Fase 146 — Auditoría de seguridad y bugs (0 críticos, 0 altos) + README y documentación al día (v1.36.1, 2026-10-14)
- Fase 147 — Reunión con Edwin del 14/10: meses con nombre, "Última actualización" en naranja, Calidad al final en Mobilize, Asesor para el cliente de Mobilize y filtro Tipo en salida (Parte A, v1.38.0); pestaña "Encuesta" de Mobilize con carga desde Cargar Datos (Parte B, v1.39.0; carga real hecha el 15/10: 45 encuestas de septiembre); tarjeta "Solución en primer contacto (FCR)" en Flujo de Llamadas (Parte C, v1.40.0); sub-pestaña "One & Done" (Parte D, v1.41.0) (2026-10-15)
- Fase 148 — Auditoría de solo lectura de `120ba7d..main` (#430–#433, #403): 0 críticos, 0 altos, 1 medio y 3 bajos, sin PR (2026-10-15)
- Fase 149 — Arreglos de la auditoría 148 (nombres de asesor en Llamadas Únicas por regla del servidor, límite de 8 MB para la Encuesta, Excel de la Encuesta sin exportación insegura), revisión del #434, barra de pestañas fija bajo el encabezado del tablero (v1.41.1, 2026-10-15)
- Fase 150 — Pendientes de la 149: "Última actualización" cuenta también Encuesta, Llamadas Únicas, Salida y WhatsApp por rangos; One & Done con meses en letras, error de red visible y su propio título al exportar; límite de 8 MB en Llamadas Únicas y WhatsApp por rangos; Excel de WhatsApp por rangos sin exportación insegura (v1.41.2, 2026-10-15)
- Fase 151 — Auditoría de seguridad completa (informe privado, fuera del repo) y arreglos: gestión de usuarios con límites sobre la cuenta destino y los permisos de gestión, lista de usuarios acotada por rol, cierre de sesión que invalida la sesión, cambio obligatorio de contraseñas asignadas, deploy solo desde main de este repo, Tráfico con control de campaña, protección de la rama main, verificación de restauración del respaldo local y ajustes menores; dato de contacto de los monitoreos de Calidad solo para roles internos (v1.41.3 → v1.42.3, 2026-10-16)
- Fase 152 — Mejora gráfica: tarjetas KPI ejecutivas y mes en curso parcial (B8+B3), colores de marca y líneas de meta en las gráficas (B1), "Ver datos" y fracción "3 de 45" en los tooltips (B9), móvil y tableta con filtros plegables, limpieza de estilos y coma decimal (B4), iconos SVG de Lucide (F10) (v1.43.0 → v1.47.1, 2026-10-16)
- Fase 153 (pasos 1–3, en curso) — Plantillas de cliente: registro de clientes en la base, listas por módulo desde el registro, catálogo de módulos y generador de layout con prueba de "foto" de ORLANT y MOBILIZE; propuesta en `docs/plantillas-cliente.md` (de #450, ya en main); pasos 4–6 esperan a Edwin (v1.47.2 → v1.47.4, 2026-10-16)
- Fase 156 — Bugs de la prueba de la carga de agosto de Mobilize: WAIT_TIME/AHT en los tres formatos (B2) y aviso de reemplazo del Flujo que cuenta solo los días del archivo (B1); B3 cerrado sin cambio (decisión de la Fase 116) y B4 era del script de prueba (v1.57.4 → v1.57.5, 2026-10-20)
- Fase 158 — Rendimiento: caché en memoria de las opciones de filtro de los dashboards (rutas `/opciones`), que se vacía con cualquier escritura en la base; mismos números (foto sin diferencias) (v1.59.1, 2026-10-21)
- Fase 159 — Flujo de Llamadas acepta el reporte nativo de la cola de Wolkvox (`HistQueue`), plantilla con sus 13 encabezados y pantalla de subida con cliente y mes fijos desde el Centro (v1.57.6 → v1.57.8, 2026-10-20)
- Fase 161 — Rendimiento antes de la carga con Edwin: la caché de opciones se vacía solo cuando cambian datos (triggers + `datos_version`), índices para las consultas de datos más lentas y caché de respuestas de datos por usuario; foto por rol sin diferencias (v1.59.2 → v1.59.4, 2026-10-21)
- Fase 160 — Tareas de Edwin para la primera carga: ASA y ATA en dos gráficas, ejemplos de la plantilla de WhatsApp, Aurora y HLM con Tráfico de WhatsApp en 2 hojas, Hospital La María creado (sin datos, solo admin), deploy que se salta si su commit ya no es la cabeza de main (v1.58.0 → v1.59.0, 2026-10-21)
- Fase 162 — Tope total de memoria (64 MB, `CACHE_DATOS_MAX_MB`) en la caché de respuestas de datos, que saca las entradas más viejas; `CLAUDE.md` corregido: Clínica Aurora y Hospital La María sí existen (v1.59.5, 2026-10-21)
- Fase 163 — Pedidos de Edwin del 21/10: la skill es por cliente y el Centro de cargas define el cliente; Llamadas de Salida con su plantilla (TIPO); Llamadas Únicas sin asesor = abandonada; nivel de servicio = promedio simple de SERVICE_LEVEL_20SEC; cada gráfica en su cuadro y un color por sección. Cargado por la interfaz: Flujo de agosto de HLM y Salida de agosto de Mobilize (v1.60.0 → v1.64.0, 2026-10-22)
- Fase 164 (lote 1) — Auditoría de diseño (solo lectura, base sintética) y primer lote: "Cerrar" visible en el teléfono y logo sin aplastar, torta de Tipificación sin colores repetidos y con coma decimal, Calidad por asesor con todos los nombres y un solo color; límite del job `pantallas` de CI de 5 a 15 minutos; revisado en producción a 375 px (v1.64.1 → v1.64.3, 2026-10-22)
- Fase 164 (lote 2) — Tablas con scroll enfocables con el teclado, títulos de gráfica como h3, áreas táctiles de 44 px en el teléfono, barras por especialidad en un solo color y tortas sin colores repetidos, porcentajes de las tortas sin montarse, emojis por iconos Lucide (los del inicio en blanco); actualización de seguridad de una dependencia; límite del job `pantallas` de CI de 15 a 20 minutos (v1.64.4 → v1.64.10, 2026-10-22/23)
- Fase 165 — WhatsApp por rangos de tiempo: lee el export de Wolkvox tal cual (ANSWER_TIME como texto, con apóstrofo o hh:mm:ss), avisos agrupados, cortes <180/<300/<480/<600, tablas por cola y por mes; títulos de salida más grandes; job `pantallas` en la imagen de Playwright por digest (#519); carga real de octubre de ORLANT: 5.196 conversaciones del 1 al 22/10 (v1.65.0, 2026-10-23)
- Fase 166 — Nivel de Servicio de WhatsApp visible aunque falte el Flujo del mes; incidente sin pérdida: octubre de ORLANT eliminado con "Eliminar" desde la cuenta compartida @admin y restaurado con Deshacer (5.196) (v1.65.1, 2026-10-23)
- Fase 167 — Filtro MESES: varios meses sueltos lado a lado en las gráficas y tablas por mes (las tarjetas siguen el MES); Escape ya no cierra el tablero; verificado en producción con septiembre y octubre (v1.66.0, 2026-10-23)
- Fase 168 — Tipificación con los 2 CDR de Wolkvox: HistChat de WhatsApp por SKILL_ID con mapa de skills por cliente (editable por un admin, semilla ORLANT; 0 = salida; desconocidos se ignoran con un aviso), "-" de llamadas = Llamadas de salida, ORLANT con Llamadas y WhatsApp lado a lado sin tabla de detalle; probado en local con los CDR reales de septiembre; recarga en producción de los 2 CDR de septiembre: WhatsApp 13.048 → 13.118 (3.997 de salida), llamadas 19.721 → 19.721 con 10.399 de salida (antes 0) (v1.67.0, 2026-10-23)
- Fase 169 — "Llamadas de salida" sale una sola vez en el filtro de skill de Tipificación de llamadas (LINEA DE SALIDA de meses anteriores + LLAMADAS DE SALIDA), sin tocar datos (v1.67.1, 2026-10-23)
- Fase 170 — Llamadas y WhatsApp de salida de ORLANT calculados con los CDR en los meses que los tienen, repartidos en 3P/General por la línea de cada asesor por mes (editor solo administrador; sin línea = "Sin asignar"); el resto de meses sigue con el archivo mensual (v1.68.0, 2026-10-23)
- Fase 171 — Pedidos de Edwin para Mobilize: "-" de salida = Llamadas de salida en Tipificación; llamadas de salida sin quitar repetidos ni filas sin agente (octubre: 85 = 45 + 40), sin el aviso de mes incompleto; Encuesta sigue el MES; cerrar sesión deja el tablero sin filtros; conectadas/no conectadas en azul/magenta; recarga en producción de la salida de octubre de Mobilize: 54 → 85 (45 conectadas, 40 no conectadas) (v1.69.0, 2026-10-23)
- Fase 172 — Calidad de Mobilize: carga "Calidad: resumen por asesor" con la plantilla de Edwin (valores calculados de fórmulas, aviso único si hay celdas en error, mes elegido al subir, clasificación y alerta recalculadas), panel al inicio de Calidad con promedio ponderado, monitoreos y fallos, tablas por asesor y por mes con semáforo, exportable; plantilla oficial con instrucciones (v1.70.0, 2026-10-23)
- Fase 173 — Tipificación de septiembre de Mobilize revisada en producción (sí está: 167 llamadas, cargada el 23/10 hacia las 2:13 p. m., después de agosto y octubre); el Centro de cargas mostraba la hora de carga 5 h tarde en producción (servidor en UTC), corregido (v1.70.1, 2026-10-23)
- Fase 174 — ORLANT: out_pre cuenta como llamada de salida (no como entrada de CANCELACIONES), "no conectada" por cliente (ORLANT NO_CONTESTAN + BUZON, Mobilize Cliente_no_contesta), salida por registro escrita como regla, plantillas de CDR con las 20/32 columnas de Wolkvox; septiembre local: 10.791 de salida, 5.104 no conectadas (v1.71.0, 2026-10-24)
- Fase 175 — Tablero en el celular: encabezado compacto hasta 768 px (354 → 151 px a 375 px), filtros plegados en el botón "Filtros: <mes>", Actualizar/Exportar solo con icono; escritorio idéntico píxel a píxel; sin desbordes en ORLANT y Mobilize a 375/768 px, claro y oscuro (v1.72.0, 2026-10-24)
- Fase 176 — Tablero en el celular (ajuste): a 375 px "Última actualización" en corto ("Act. 24/10 08:30") y el subtítulo sin " — CLIENTE", cada uno en una línea; encabezado de 166–180 a ~151 px en ORLANT y Mobilize; escritorio y tablet idénticos píxel a píxel (v1.72.1, 2026-10-24)
- Fase 177 — Arreglos de la auditoría de bugs y seguridad de v1.72.1: "-" del CDR es salida solo con `outbound_ma`/`out_pre` (septiembre de ORLANT sin cambios, 10.791), meses 01–12, puntaje en fracción del Resumen de calidad, caches de Tipificación y Salida tras cargar; el resto, a `docs/pendientes.md` (v1.72.2, 2026-10-24)
- Fase 178 — Arreglos preventivos: Deshacer / Eliminar del Centro de cargas (y la carga) vuelven a armar el tablero abierto con el mismo MES, MESES y pestaña; los meses que solo tienen Resumen de calidad, Encuesta, WhatsApp por rangos o Llamadas de salida entran en el MES y en MESES; `GET /umbrales` filtrado por los clientes de cada usuario; segundo límite de login solo por usuario (30 fallidos por hora) con "LOGIN_BLOQUEADO" en el Historial; pruebas de casos de borde de las Fases 165–177; revisión preventiva (respaldo, certificado, disco, Node; logs sin permiso de lectura) y guía de uso al día con las Fases 165–178 (v1.72.3, 2026-10-26)
- Fase 179 — Resumen de calidad: las filas TOTAL / PROMEDIO (y variantes) al final de la plantilla se omiten con aviso en vez de contarse como asesor (v1.72.4, 2026-10-26)
- Fase 180 — El admin maestro queda fuera del tope de 30 logins fallidos por hora (no se puede bloquear a propósito); sigue con el límite por IP + usuario (v1.72.5, 2026-10-26)
- Fase 181 — Mantenimiento: express 5.3.0 y @aws-sdk 3.1156 (sin tocar better-sqlite3 ni dotenv; playwright espera OK porque toca CI); pendientes nuevos: paso a Node 24 antes del 30/04/2027 y prueba mensual de restauración del respaldo (v1.72.6, 2026-10-26)
- Fase 182 — Mantenimiento: playwright 1.64.1 con la imagen del job `pantallas` de CI fijada al digest de v1.64.1-noble (con OK del usuario), express-rate-limit 8.7.1 y supertest 7.3.1 (v1.72.7, 2026-10-26)
- Fase 183 — Tipificación de ORLANT con las reglas de Edwin del 26/10: salida = skill "-" (todas, agosto 6.560), Cancelaciones y reprogramación en su skill, tarjeta Total llamadas, gráfica de salida sin 3P/General, Skill <ID> en WhatsApp, colores en Agendamiento (v1.72.8, 2026-10-26)
- Fase 184 — Encuesta de Mobilize: ID de la llamada (CONN_ID del archivo) en la lista de comentarios y en el Excel, sin teléfono y sin cruce con el CDR; vacío si el archivo no lo trae; arreglo de la Fase 178: los meses que solo tienen Encuesta a veces no entraban en el MES (v1.73.0, 2026-10-26)
- Fase 185 — Tipificación de WhatsApp de ORLANT por fecha de cierre (DATE_CLOSE): octubre cuadra con el archivo y cargar un mes ya no borra el último día del anterior; tarjeta Total WhatsApp; resumen de filas omitidas en la vista previa (v1.74.0, 2026-10-26)
- Fase 186 — Tipificación de ORLANT: Salida General / Salida 3P / Sin clasificar por la clasificación del asesor (por cliente), filtro "Línea de salida" en las 2 vistas, ventana "Clasificación de asesores" (solo administrador) con carga desde Excel (v1.75.0, 2026-10-26)
- Fase 187 — Una sola clasificación de asesores: la pestaña de salida puede usar la clasificación por cliente (apagado hasta la migración) e inventario de solo lectura de las líneas guardadas mes a mes (v1.76.0); activada en ORLANT con la migración (v1.76.1, 2026-10-26)
- Fase 188 — Pestaña de salida de ORLANT: botones Total / Línea General / Línea 3P para tarjetas, barras y tabla (Total incluye Sin clasificar) y "Línea de cada asesor" arriba (v1.77.0, 2026-10-26)
- Fase 189 — Los botones Total / Línea General / Línea 3P pasan a la cabecera de cada gráfica (llamadas y WhatsApp), cada grupo independiente; en el celular, debajo del título (v1.78.0, 2026-10-26)
- Fase 190 — Tipificación de ORLANT: salen las tortas "Llamadas de salida por línea" y "WhatsApp de salida por línea" (la salida por línea se ve con los botones de la pestaña de salida) (v1.79.0, 2026-10-27)
- Fase 191 — Llamadas Únicas de Mobilize desde las bases de Wolkvox: contestadas del CDR (marca de única por día y teléfono), abandonadas del reporte "Detalle de llamadas abandonadas" (base nueva), salida conectada del CDR y no conectadas pendientes; tabla de fuente por mes (v1.80.0, 2026-10-27)
- Fase 192 — Paso a Node.js 24: imagen node:24-bookworm, CI con Node 24, imágenes de pre-descarga de ci.yml y deploy.yml, engines >=24 (v1.80.1, 2026-10-27)
- Fase 193 — Encuesta de Mobilize con la base completa de Wolkvox (HistIVR de 25 columnas, tal cual): plantilla = el export completo, vista previa con columnas usadas e ID de llamada (v1.81.0, 2026-10-27)
- Fase 194 — Salida de Mobilize: todas las filas "-" del CDR cuentan (prueba y repetidas incluidas), base nueva "No conectadas" (reporte 5 de Wolkvox, cada fila cuenta), Centro de Llamadas Únicas solo con Abandonadas y No conectadas, abandonadas sin reporte = 0 (v1.82.0, 2026-10-27)
- Fase 195 — Encuesta de Mobilize: botón "NPS" en la pregunta 1 (% sobre las que contestaron y NPS = promotores − detractores) (v1.83.0, 2026-10-27)
- Fase 196 — Mobilize: pestaña "Flujo por hora" (mapas de calor hora x día de ingresadas, contestadas y abandonadas, con totales) y base nueva del reporte por hora de Wolkvox (v1.84.0, 2026-10-27)
- Fase 197 — Mobilize: NPS con "%" en las barras también en el celular y resumen "NPS = % promotores − % detractores"; Flujo por hora con el título "Día del mes" (v1.85.0, 2026-10-27)
- Fase 198 — Mobilize: indicador "Eficacia" al lado del One & Done (contestadas de ingreso con código positivo ÷ contestadas de ingreso; lista de Kelly en server/eficacia.js) (v1.86.0, 2026-10-27)
- Fase 199 — Mobilize: la Eficacia pasa a su propia sub-pestaña "Eficacia", a la derecha de "One & Done" (que vuelve a como estaba); migración para la configuración de producción (v1.87.0, 2026-10-27)
- Fase 200 — Mobilize: One & Done y la tarjeta FCR sobre las encuestas que contestaron la pregunta 1 (las que empezaron), no el total; migración de `fcrBase` en producción (v1.88.0, 2026-10-27)
- Fase 201 — Todos los clientes: sin filtro "MES" en el encabezado; solo "MESES", y las tarjetas siguen el último mes marcado (v1.89.0, 2026-10-27)
- Fase 202 — Mobilize, Calidad: la carga del resumen por asesor recibe el archivo con una hoja por mes (cada hoja a su mes); torta con el % de monitoreos y barras con el Prom. puntaje por asesor (v1.90.0, 2026-10-27)
- Fase 203 — Las tarjetas obedecen solo a MESES: Todos = suma de todos los meses cargados, un mes = ese mes, varios = la suma de esos meses (porcentajes con totales sumados); subtítulo con los meses; en todo Mobilize y en Tráfico de Llamadas y Tipificación de ORLANT (v1.91.0, 2026-10-28)
- Fase 204 — Mobilize, Flujo de Llamadas: el total se llama "Llamadas ingresadas" (tarjeta, leyenda, tooltip, Ver datos y Excel); solo texto; ORLANT sin cambios (v1.91.1, 2026-10-28)
- Fase 205 — Tipificación (Mobilize y ORLANT): "Ver datos", tabla y Excel con todas las tipificaciones (sin "Otras"); la torta muestra las que caben según el ancho (20 / 14 / 10) y el tooltip de "Otras" dice cuáles entran ahí (v1.92.0, 2026-10-28)
- Fase 206 — Tipificación: tope de 15 porciones a 1440 px (Mobilize muestra sus 15 de octubre) y colores extra para tortas de más de 12; ORLANT, Tráfico de Llamadas: "Llamadas ingresadas" (v1.93.0, 2026-10-28)
- Fase 207 — La regla de MESES en todas las campañas (ORLANT completo, Aurora, HLM y las nuevas), en el código común: Todos = todos los meses, 1 mes = ese mes, varios = suma; % de totales sumados; una tarjeta ponderada en Efectividad de Citas e Inasistencia; comparación solo con un mes; prueba guardiana (v1.94.0, 2026-10-28)
- Fase 208 — Calidad de Mobilize sin el aviso de "no hay monitoreos" cuando hay resumen cargado; números de control al día con el historial de cargas (v1.94.1, 2026-10-28)
- Fase 209 — Mobilize: Flujo por hora en una sola tabla por métrica que suma los meses de MESES (título con los meses), Abandonadas en escala roja y día 1 visible en el celular (v1.95.0, 2026-10-28)
- Fase 210 — ORLANT: Agendamiento con la base cruda del aplicativo, Clasificación de usuarios (con fecha de cambio) y de líneas (código → 3P/General), octubre cargado (v1.96.0, 2026-10-28)
- Fase 211 — Logo de InConexion en la barra de todos los tableros (isotipo en el celular) y alias de asesor al consultar Agendamiento; ORLANT: INCO20 → OTROS y LINCO3 unificado en ago/sep (v1.97.0, 2026-10-28)
- Fase 212 — ORLANT: sede con nombre en Agendamiento (códigos y nombres de ago/sep unificados), filtro "Tipo de línea" resaltado, logo de InConexion más grande arriba a la derecha (v1.98.0) y Efectividad de Citas = agendas ÷ (llamadas + WhatsApp contestados) (v1.99.0, 2026-10-29)
- Fase 213 — ORLANT: Cargar Datos sin salida ni citas atendidas (sin borrar), tarjeta Total de agendas, Efectividad de Citas con barras y línea, Inasistencia sin "Base baja", Ranking de asesores por contestadas, Calidad con el promedio del equipo por asesor y Calidad de octubre cargada (v1.99.1–v1.102.0, 2026-10-29)
- Fase 214 — ORLANT: Ranking de asesores con todo el CDR (ingreso + salida), marca de más del 100 % sin deformar la escala, agentes sin usuario aparte y filtro Todos / 3P / General; Total de agendas junto a "Aplicar filtros"; leyendas y ejes claros en tema oscuro (v1.103.0–v1.104.1, 2026-10-29)
- Fase 215 — Cliente SURA con el tablero "Televentas": el HTML de Edwin dentro de la plataforma (Shadow DOM, mismos cálculos), bases por cliente/tipo/mes en SQLite con el Excel original, metas/códigos/asesores en el servidor, cliente con 5 pestañas y cédulas seudonimizadas, escritura solo del administrador (v1.105.0, 2026-10-29)
- Fase 216 — SURA: primera carga real por la interfaz (ventas mar–oct, base inicial y estrategias de octubre, metas), SURA en Admin › Dashboards con botón "Abrir" y arreglo del desborde con las bases montadas (v1.106.0–v1.106.1, 2026-10-30)
- Fase 217 — SURA: logo de InConexion e iconos de campaña (🦷 💙) con la misma altura visible (~18 px), alineados; el logo también se ve en el celular y la tableta (v1.107.0, 2026-10-30)
- Fase 218 — SURA: «Cargar información» también en Cargar Datos (misma app), el cliente ve todas las pestañas menos Cargar información, tooltips pequeños y siempre dentro de la pantalla; ORLANT: logo nuevo desde el original de Edwin, 28/22 px, sin salto de pestañas (v1.108.0–v1.109.1, 2026-10-30)
- Fase 219 — ORLANT: salida sin el aviso de asesores sin línea, Ranking sin párrafo largo y con nota corta, Tipificación con filtro "Entrada o salida" (misma regla de las tarjetas) y "Línea (General / 3P)", y pestaña nueva «Total tráfico» (v1.109.2–v1.110.0, 2026-10-30)
- Fase 220 — Clínica Aurora como ORLANT: Tráfico de Llamadas y de WhatsApp visibles, carga del CDR de Tipificación (llamadas y WhatsApp), Llamadas y WhatsApp de salida y Total tráfico; regla de salida en un solo lugar (SALIDA_POR_CLIENTE, Aurora provisional) y pruebas guardianas de que ORLANT y Mobilize no cambian (v1.111.0–v1.112.0, 2026-10-30)
- Fase 221 — SURA: usuario de cliente de Jairo (CLIENTES_DASH, acceso a todos los dashboards de cliente por decisión del usuario) creado por la interfaz y vista de cliente verificada en producción con su sesión: 6 pestañas, escrituras con 403, mismas cifras que el administrador (solo docs, v1.112.0, 2026-11-03)
- Fase 222 — Revisión de bugs del 03/11 (solo lectura) y arreglos: usuario nuevo sin clientes ni campañas marcados y regla `accesosSinEscalar` (#631), base inicial de SURA con lista blanca de columnas (#632) (v1.112.1–v1.112.2, 2026-11-03)
- Fase 223 — Fechas en texto DD/MM sin corrimiento de hora (`gdFechaTextoAIso`) y "hoy"/mes actual en hora de Colombia en navegador y servidor (v1.112.3, 2026-11-03)
- Fase 224 — SURA: el tablero Televentas no ejecuta HTML que venga en los datos (un solo `esc`, `stvLimpiarTexto`, generador al día) (v1.112.4, 2026-11-03)
- Fase 225 — Gestión Humana con los últimos 60 meses, caché de Agendas e Inasistencia que sí se limpia al cargar, Node 24 en el README y propuesta de ESLint sin aplicar (v1.114.1, 2026-11-03)
- Fase 226 — Mobilize: Llamadas Únicas y de Salida sin tablas "De dónde sale cada mes" y con la tarjeta "Tasa de contacto llamadas de salida" (v1.113.0, 2026-11-03)
- Fase 227 — Mobilize: Nivel de servicio, Tasa de abandono y Eficacia en el resumen de Flujo de Llamadas (`resumenOrden`, `eficaciaEnResumen`, migración idempotente; ORLANT igual) (v1.114.0, 2026-11-03)
- Fase 229 — Hospital La María como ORLANT: carga del CDR de Tipificación (llamadas y WhatsApp), Llamadas y WhatsApp de salida, Total tráfico y WhatsApp por rangos de tiempo; regla de salida de ORLANT provisional; sin tiempos por rango se ve la gráfica mensual con una nota (v1.115.0, 2026-11-03)
- Fase 230 — Clínica Aurora con WhatsApp por rangos de tiempo (migración `fase230_aurora_whatsapp_tiempos_v1`) y preguntas abiertas para Edwin en `docs/preguntas-edwin-hlm-aurora.md` (v1.116.0, 2026-11-04)
- Fase 231 — Mobilize: la fila de tarjetas de Flujo de Llamadas solo con número y título (sin "?", líneas de detalle, variación ni meta; con el color del semáforo), FCR como "Solución en primer contacto" (`resumenSoloTitulos`, migración idempotente; ORLANT, Aurora y HLM iguales) (v1.116.1, 2026-11-04)
- Fase 232 — ORLANT, Tipificación: sin la fila de filtros de arriba (Mes, Desde/Hasta, Línea, Aplicar) ni su nota; el mes sale de MESES (meses no seguidos se suman por tramos, sin el mes del medio); la Línea (General / 3P) en cada mitad; sin los títulos "Salida de llamadas/WhatsApp: N"; Mobilize igual (v1.116.2, 2026-11-04)
- Fase 233 — Calidad conectada a la plataforma: solo diagnóstico y plan (`docs/calidad-plan-edwin-nov.md`: brecha, roles, permiso por plantilla, plantillas, pestaña Calidad, aviso al asesor, usuarios por campaña y rol, 11 PRs y preguntas para Edwin) y cierre de la tanda del 04/11 (solo docs, v1.116.2, 2026-11-04)
- Fase 234 — Admin › Usuarios con filtros por rol y por campaña/cliente, buscador sin tildes y conteo (v1.117.0, 2026-11-04)
- Fase 235 — Mobilize: las 8 tarjetas del resumen de Flujo de Llamadas en una fila desde 1024 px (v1.118.0, 2026-11-04)
- Fase 236 — Calidad: aviso al asesor cada 3 min y pestaña Calidad cada 5 min, solo GET y con la pestaña visible (v1.119.0, 2026-11-04)
- Fase 237 — Calidad: base para varias plantillas por cliente (`nombre`, `principal`, `monitoreos.plantillaId`) y acceso por plantilla (`plantilla_<id>`), migración no destructiva (v1.120.0, 2026-11-04)
- Fase 238 — ESLint: en espera por decisión del usuario (aviso de `minimatch` en todas las versiones de ESLint); sin cambios
- Fase 239 — Alias de asesor en la carga masiva de Calidad, sin las vistas asa/asaaht, sin `var` repetidos y sondeo de Calidad con el administrador maestro (v1.120.1, 2026-11-04)
- Fase 240 — Cierre: CI solo en push a `main` y en pull_request (OK del usuario), pendientes y bitácora (solo docs/CI, 2026-11-04)
- Fase 241 — Cargar datos: la sección de SURA ya no se queda al cambiar de cliente, tampoco si se cambia mientras carga (v1.120.2, 2026-11-04)
- Fase 242 — SURA sin la pestaña «Cargar información» en el tablero, también para el administrador; abre en Cumplimiento (v1.121.0, 2026-11-04)
- Fase 243 — ORLANT sin «Efectividad de Agendamiento» en Cargar datos, sin borrar datos; el Ranking de Asesores no cambia (v1.121.1, 2026-11-04)
- Fase 244 — Abandono de Tráfico de Llamadas y WhatsApp: cantidad y % en cada barra, todos los clientes (v1.121.2, 2026-11-04)
- Fase 245 — Cierre: Aurora y HLM sin Tipificación cargada en producción (diagnóstico en solo lectura), plan de Calidad con el HTML de Edwin (`docs/calidad-plan-edwin-nov.md`, solo plan) y bitácora (solo docs, 2026-11-04)
- Fase 246 — Tráfico de Llamadas › Flujo de Llamadas: Nivel de servicio (20 s) antes de Nivel de atención en ORLANT, Aurora y HLM; Mobilize y WhatsApp sin cambios (v1.122.0, 2026-11-04)
- Fase 247 — Plan de Calidad con los 6 Excel de Edwin: plantillas, diferencias con el HTML, motores, resumen por asesor y preguntas (solo docs, 2026-11-04)
- Fase 248 — Mismo orden de tarjetas que ORLANT en Mobilize › Flujo de Llamadas (Eficacia y FCR al final) y en Tráfico de WhatsApp de todos los clientes (v1.122.1, 2026-11-04)
- Fase 249 — Encabezado de los dashboards sin la línea «Informe …» (v1.123.0, 2026-11-04)
- Fase 250 — Flujo de WhatsApp por día (granularidad «Día») (v1.124.0, 2026-11-04)
- Fase 251 — Mobilize: NPS más limpio y Cargar datos sin la Calidad vieja ni Tipificación de WhatsApp (v1.125.0, 2026-11-04)
- Fase 252 — Calidad B1: campos por plantilla (lista cerrada), monitoreo completo obligatorio, Calidad edita lo suyo en plantillas nuevas, columnas `origen`/`encuestaId` (v1.126.0, 2026-11-05)
- Fase 253 — Calidad B2: Calidad en el menú del administrador, importador de plantillas con vista previa, versiones por familia y descripción de cada rol en Usuarios (v1.127.0, 2026-11-05)
- Fase 254 — Calidad B3: formulario Calificar como el HTML de Edwin; CALIDAD entra directo y ve solo lo suyo (v1.128.0, 2026-11-05)
- Fase 255 — Calidad B4: Resumen por asesor, Detalle por mes y Diccionario; asesor escrito con sugerencias (v1.129.0, 2026-11-05)
- Fase 256 — Calidad B5: «Resultado de los monitoreos» en Mobilize › Calidad y «Mis resultados» con calificación por mes e ítems a reforzar (v1.130.0, 2026-11-05)
- Fase 257 — Diseño del enlace Encuesta NPS → Calidad (solo docs, 2026-11-05)
- Fase 258 — Cierre de Calidad de Mobilize: bitácora, pendientes y tabla resumen de las Fases 249–257 (solo docs, 2026-11-05)
- Fase 310 — Cargas: el módulo debe ser de la campaña (400 si no); login sin distinguir mayúsculas en el usuario (v1.154.2, 2026-11-10)
- Fase 311 — Aurora: pestaña «Gestión líneas internas» (flujo, CDR y WhatsApp del Wolkvox interno), aparte y al final (v1.155.0, 2026-11-10)
- Fase 312 — Aurora › Gestión líneas internas: skill 0 de WhatsApp = «WhatsApp de salida» (v1.155.1, 2026-11-10)
- Fase 313 — Aurora: skills 4166/4169 con nombre (Área Programación / Área Patología) en Tipificación, desde el mapa único LI_SKILLS (v1.155.2, 2026-11-10)
- Fase 314 — Aurora › Gestión líneas internas: nivel de atención, cantidades siempre visibles, tortas lado a lado y botón aparte (v1.156.0, 2026-11-10)
- Fase 315 — Revisión del 10/11: líneas internas sin agentes para el cliente, cachés frescas, base equivocada (v1.156.1, 2026-11-10)
- Fase 316 — Calidad › Plantillas: editar solo las descripciones de una plantilla (para el Diccionario de ORLANT) (v1.157.0, 2026-11-10)
- Fase 317 — Aurora › Agendas: el cliente ve los nombres reales (opción por módulo asesorVisibleClienteModulos) (v1.157.1, 2026-11-10)
- Fase 318 — Calidad › Calificar de ORLANT con el formulario común (el de Mobilize), sin tocar plantilla ni cálculo (v1.158.0, 2026-11-10)
- Fase 319 — Arreglos menores: tarjetas de Calidad y del flujo de líneas internas en el celular; aviso claro de meses al cargar líneas internas (v1.158.1, 2026-11-10)
- Fase 320 — Aurora (Edwin): flujo de líneas internas = WhatsApp; Inasistencia y Encuestas por mes en línea con botones de vista (v1.159.0, 2026-11-10)
- Fase 321 — SURA con módulo de Calidad (asesores ASESOR y «Mis resultados»); falta importar su plantilla (v1.160.0, 2026-11-10)
- Fase 322 — Calidad: motor «descuento» (SURA), opciones por ítem, campos nuevos con cédula enmascarada (v1.161.0, 2026-11-10)
- Fase 323 — Resumen por asesor de SURA (en 0 %, mejor, peor) y Mis resultados; plantilla «Televentas SURA» importada en producción (v1.162.0, 2026-11-10)
- Fase 324 — Calidad › Plantillas: «Reemplazar» una plantilla sin monitoreos (misma id); Diccionario de SURA como la matriz (v1.163.0, 2026-11-10)
- Fase 325 — Diccionario de SURA: número y % sin salto de línea en «Impacto en la nota» (v1.163.1, 2026-11-10)
- Fase 326 — Televentas SURA: «Ventas por mes» en vez de «Agendas (ventas) por mes» (v1.163.2, 2026-11-10)
- Fase 327 — Televentas SURA: encabezado «📅 Ventas por mes» en vez de «📅 Agendas» (v1.163.3, 2026-11-10)
- Fase 328 — Calificar SURA: ítems con varias opciones apilados (botones en cuadrícula) y número y % juntos (v1.164.0, 2026-11-10)
- Fase 329 — Calidad: el rol CALIDAD ve todos los monitoreos de su campaña, no solo los suyos (v1.164.1, 2026-11-10)
- Fase 330 — Plan de integración con la API de Wolkvox (solo documento, 2026-11-10)
- Fase 331 — Mobilize: «Calidad de encuestas» (llamadas con la encuesta mal calificada → monitoreo con bloqueo), origen en Monitoreos y botón «Monitoreo» en la Encuesta; sin teléfono (v1.165.0–v1.168.0, 2026-11-11)
- Fase 332 — ORLANT › Calidad solo con «Resultado de los monitoreos» (los 3 paneles de antes ocultos por configuración), ▲/▼ del equipo en el bloque nuevo, sin textos cortados; 32 monitoreos con «Invalid Date» pendientes de corregir (v1.169.0, 2026-11-11)
- Fase 333 — ORLANT: «Invalid Date» se ve «Sin asesor» (al final, sin ▲/▼, fuera de «Asesores evaluados»); 16 corregidos (solo el asesor) con el Excel de octubre, 16 de septiembre quedan «Sin asesor» (v1.170.0, 2026-11-11)
- Fase 334 — Módulo de Calidad: CALIDAD y SUPERVISOR ven solo lo que calificaron (reemplaza la Fase 329); tarjeta con el total de la campaña y «Hechos por mí» (v1.171.0, 2026-11-11)
- Fase 335 — Televentas SURA: pestaña «Calidad» (Resultado de los monitoreos, plantilla de descuento), agregada desde el marco sin tocar la app de Edwin (v1.172.0, 2026-11-11)
- Fase 336 — Calidad de encuestas: el ID de la llamada se ve y se copia sin el apóstrofo de Wolkvox (el dato guardado no cambia) (v1.173.1, 2026-11-11)
- Fase 337 — Calidad: «Fecha del monitoreo» editable al calificar (sin futuras) y «Cambiar fecha» de un monitoreo guardado sin tocar la nota, con historial (v1.173.0, 2026-11-11)
- Fase 338 — Dashboard › Calidad: «Llamadas con fallas» de a 10 con «Ver más / Ver menos»; monitoreos de encuesta verificados como normales; eliminar sigue solo admin y Reportes (v1.174.0, 2026-11-11)
- Fase 339 — Mobilize: la carga manual «Calidad: resumen por asesor» oculta por configuración (sin borrar datos) (v1.174.1, 2026-11-11)
- Fase 340 — Calidad: un solo formulario «Calificar» para todos los roles (el viejo se quitó); sin plantilla habilitada, aviso claro; sin teléfono (v1.174.2, 2026-11-11)
- Fase 341 — Dashboards: «Ver datos» siempre debajo de la gráfica y su leyenda, a la derecha (torta de Calidad y banda de colores corregidas) (v1.174.3, 2026-11-11)
- Fase 342 — Calidad: la plantilla principal de cada campaña queda habilitada sola para quien la supervisa o la califica, aunque tenga otras marcadas (v1.175.0, 2026-11-11)
- Fase 343 — Calidad: vuelve el teléfono a «Calificar» (al lado del ID) y se guarda; solo lo ven quienes califican, nunca el cliente ni el asesor (v1.175.1, 2026-11-11)
- Fase 344 — Mobilize: el teléfono (ANI) de la Encuesta se guarda y sale en «Calidad de encuestas» solo a quienes califican; recarga segura (v1.176.0, 2026-11-12)
- Fase W1 — réplica oculta «MOBILIZE PRUEBAS API» (solo el administrador, sin API), creada en producción con el OK del usuario (v1.177.0, 2026-11-12)
- Fase 345 — paleta 3 «Segura para daltonismo» en toda la plataforma, en un solo archivo (public/css/paleta.css) (v1.178.0, 2026-11-12)
- Fase 345 (PR 2) — Televentas SURA con la paleta, aplicada desde afuera sin tocar el HTML del supervisor (v1.179.0, 2026-11-12)
- Fase 346 — Calidad de encuestas: el monitoreo cuenta en el mes de la calificación y todas las listas de Calidad muestran «Llamada del DD/MM» (sin cambiar datos guardados) (v1.180.0, 2026-11-12)
- Fase 347 — Aurora › Errores: la observación de un error ya acepta cédulas y números de documento (el plan de acción sigue revisado) (v1.180.1, 2026-11-12)
- Fase 347 (parte 2) — Aurora › Errores: «Agregar errores» muestra una sola vez a cada asesora (el código pegado al final del nombre del usuario ya no la duplica) (v1.180.2, 2026-11-12)
- Fase 347 (parte 3) — Aurora › Errores: borrar un error queda solo para el administrador y Reportes (el supervisor registra y edita; Reportes ve «Errores del mes» con Borrar) (v1.180.3, 2026-11-12)
- Fase 348 (C1) — listas del Módulo de Calidad (Monitoreos, Detalle por mes, Calidad de encuestas) de a 10 filas, con opción de 20 y paginación (v1.181.0, 2026-11-12)
- Fase 348 (C2) — buscador en esas listas por ID, asesor, fecha y teléfono (el teléfono solo para quien califica; el servidor nunca lo manda a los demás) (v1.182.0, 2026-11-12)
- Fase 348 (C3) — la columna de acciones (Editar, Cambiar fecha, Eliminar, Calificar) siempre a la vista, fija a la derecha (v1.182.1, 2026-11-12)
- Fase 348 (C4) — al cambiar de campaña en Calidad, página, búsqueda, filtros y scroll vuelven al inicio (el mes se queda) (v1.182.2, 2026-11-12)
- Fase 348 (C5) — listas de Calidad en pantalla completa (Esc sale sin cerrar el módulo) (v1.183.0, 2026-11-12)
- Fase 348 (D) — ventana de Calidad del dashboard con X arriba a la derecha, clic afuera y Esc (v1.183.1, 2026-11-12)
- Fase 348 (F) — Televentas SURA: «Quitar todos / Agregar todos» en Mes y Resultado de validación, desde afuera (v1.184.0, 2026-11-12)
- Fase 348 (E) — tema claro: tarjetas, KPIs y gráficas con sombra suave y aro (el oscuro y la paleta sin cambio) (v1.185.0, 2026-11-12)
- Fase W2 — Wolkvox: cliente de la API en el servidor (tiempo máximo, tope diario, fechas del mismo mes, sin secretos en logs) y botón «Probar conexión» solo para el administrador en la réplica oculta (v1.186.0, 2026-11-13)
- Fase 348 (G) — Mobilize: menú lateral plegable a la izquierda, como el de Televentas, desde 901 px; en el celular y la tableta, las pestañas de siempre (v1.187.0, 2026-11-13)
- Fase W2 (diagnóstico) — «Probar conexión» dice, solo con sí/no, si encontró el token, si encontró el servidor y si el servidor tiene formato válido; quita espacios al principio y al final (v1.187.1, 2026-11-13)
- Fase 349 — el menú lateral plegable de Mobilize, también en Clínica Aurora y Hospital La María (ícono propio en cada pestaña; ORLANT y SURA sin cambio) (v1.188.0, 2026-11-13)
- Fase 350 — ORLANT con el mismo menú lateral plegable (excepción al congelamiento aprobada por el usuario, solo navegación: mismas pestañas, orden, cifras y permisos) (v1.189.0, 2026-11-13)
- Fase 351 — con el menú lateral, la torta de Tipificación (y las gráficas de «Gestión líneas internas») se ve igual que antes: mismas porciones y leyenda al lado, con el menú abierto o plegado (v1.189.1, 2026-11-13)
- Fase 352 (A) — Calidad › Calificar: Observaciones, Estrategia, Motivo de afectación y Causa hasta 2.000 caracteres (antes 500/200/300/300), casilla alta con contador; en todas las plantillas (v1.190.0, 2026-11-13)
- Fase 352 (B) — Calidad: «Ver observación» en las listas (ventana con X, clic afuera y Escape) y X arriba en las 4 ventanas de Calidad que no la tenían (v1.191.0, 2026-11-13)
- Fase 352 (D) — Aurora › Errores: «Plan de acción del mes» aparte de «Agregar errores» (sin asesora); borrar el plan, solo administrador y Reportes; los planes guardados no cambian (v1.192.0, 2026-11-13)
- Fase 352 (C) — Portal del supervisor › Calidad: un recuadro por campaña (meta y avance) que abre directo su Calidad, con clic, Enter o Espacio; sin «Abrir Módulo de Calidad» (v1.193.0, 2026-11-13)
- Fase 352 (cierre) — A, B, D y C en producción (v1.193.0); verificación de solo lectura: 61 bien, 0 escrituras; ORLANT sep+oct 153 / 95,52 (solo docs, 2026-11-13)
- Fase 353 — Calidad: «Enlazar monitoreos a usuario» (solo admin, sugerencia sin enlace automático, Historial y deshacer); el Excel y el calificar enlazan por id el nombre exacto y la vista previa avisa del que no coincide; migración de exactos (v1.194.0, 2026-11-13)
- Fase 353b — nombres «exactos» sin distinguir mayúsculas con tilde/Ñ ni espacios especiales (nombre_clave en SQLite) en Excel, calificar y portal; texto de la herramienta corregido; migración v2 de exactos (v1.194.1, 2026-11-13)
- Fase 353 (cierre) — los 8 monitoreos del reporte de Edwin enlazados por la herramienta (única escritura autorizada); ORLANT 164 con id / 30 sin id; sep+oct 153 / 95,52 (solo docs, 2026-11-13)
- Fase 354 — Hospital La María por sede: pantalla para elegir «Sede Castilla» / «Sede 33», cada sede su campaña hija con sus pestañas, cargas y permisos; lo de antes queda «Sin sede» (solo admin) (v1.195.0, 2026-11-13)
- Fase 354b — HLM: tercer botón «Datos anteriores (agosto, sin separar por sede)», solo lectura, para quien ve HLM mientras las sedes estén vacías; opción `datosAnteriores` para apagarlo (v1.196.0, 2026-11-13)
- Fase 354 (cierre) — #810 y #811 en producción (v1.196.0); la verificación en Brave del botón y de agosto (12.087 / 14.202) queda para el lunes 16/11 (solo docs, 2026-11-13)
- Verificación 17/11 — HLM en producción (solo lectura, 0 escrituras): «Datos anteriores» 12.087 llamadas / 14.202 chats, sedes vacías, «Cambiar sede» bien; #814 y #815 aclaran que los parámetros SSM de Wolkvox aún no existen (solo docs, 2026-11-17)
- Fase 355 — HLM: «Exportar PDF» del mes (logo, campaña y sede, indicadores y gráficas de llamadas, WhatsApp y total; «Tipificación: sin datos cargados») en cada sede y en «Datos anteriores», para ADMIN, REPORTES y cliente (v1.197.0, 2026-11-17)
- Fase 355b — el logo del PDF va embebido (PNG en base64, como las gráficas): en producción la ventana del PDF no lo cargaba desde su URL (v1.197.1, 2026-11-17)
- Fase W2 (17/11) — parámetros SSM de Wolkvox creados por el usuario; `/wolkvox/estado` dice «Sí», pero la única «Probar conexión» falló por conexión (probable IP del servidor no autorizada en Wolkvox) (solo docs, 2026-11-17)
- Fase 356 — «Sugerencias / Tickets»: cualquier usuario envía (Sugerencia, Problema o Pregunta; campaña o «General»; hasta 2.000 caracteres, sin adjuntos) y ve solo los suyos con su hilo; ADMIN y REPORTES ven todos, cambian el estado y responden, con contador de «Nuevo»; solo ADMIN borra (v1.198.0, 2026-11-17)
- Fase W3 — Wolkvox: código de causa en los errores de red y botón «Diagnóstico de red» (solo admin, réplica): DNS, TCP 443 y TLS por IPv4/IPv6 más un control, sin token ni consultas (v1.199.0, 2026-11-17)
- Fase W3 (resultado) — diagnóstico en producción: DNS ok, TCP 443 IPv4 sin respuesta en 5 s, internet ok → bloqueo de red del lado de Wolkvox hacia la IP estática del servidor (ver SSM / consola); mensaje enviado a soporte de Wolkvox (solo docs, 2026-11-17)
- Fase 357 (A) — rol «Sistemas» sin módulos (menú de tarjetas vacío; luego el inventario de sistemas); el cambio de usuarios reales se hace aparte, con OK (v1.200.0, 2026-11-17)
- Fase 357 (A, producción) — 2 cuentas ADMIN → SISTEMAS con solo Inventario; 1 cuenta SUPERVISOR → ADMIN, con respaldo de sus permisos de supervisor en la bitácora (solo docs, 2026-11-17)
- Fase 357 (D) — «Ver como este usuario»: solo ADMIN, nunca otro ADMIN, token de solo lectura de 30 min (el servidor rechaza todo lo que no sea GET), inicio y fin en el Historial (v1.201.0, 2026-11-17)
- Fase 357 (B) — menú único de tarjetas para los internos (ADMIN, SUPERVISOR, GERENCIA, REPORTES, CALIDAD) con «Administración» (ADMIN y Auxiliar Admin) y «Mi portal» (SUPERVISOR); «Inicio» en el panel y el portal (v1.202.0, 2026-11-17)
- Fase 357 (C) — pestaña «Vistos» en Calidad (ADMIN, REPORTES y SUPERVISOR de la campaña): última apertura de la Calidad de cada asesora, monitoreos sin ver y semáforo verde/amarillo/rojo/gris (v1.203.0, 2026-11-17)
- Fase 358 — «Malla de turnos»: grupos por campaña y semana con horario por día, asignación de asesoras, copiar semana (reemplazar con confirmación) y «Mi malla» en el Portal Asesor (v1.204.0, 2026-11-17)
- Fase 359 — Televentas (SURA): selector «Año» en el encabezado (por defecto el más reciente con datos), sin mezclar meses de años distintos; «Cargar información» del año elegido (v1.205.0, 2026-11-17)
- Fase 360 — generador de Televentas al día: los arreglos que solo estaban a mano en el tablero publicado («Descargar» según permiso, 2 ajustes de estilo) pasan al generador; regenerado = publicado byte a byte, con prueba (solo script y pruebas, 2026-11-17)
- Pendientes al 17/11 — docs/pendientes.md con el estado del día: Fases 355–360 hechas; Malla fases 2 y 3 esperando a Edwin; Wolkvox esperando a su soporte; corrección de un nombre de usuario (id 57) hecha con OK (solo docs, 2026-11-17)
- Fase 361 — Calidad: recuadro «Sin plantilla de Calidad» en el portal del supervisor; una sola clave de nombre (mayúsculas con tilde, espacios dobles) en «propios» del servidor y en resúmenes/listas/gráficas del navegador; barra de KPIs a 375 px ya resuelta en la Fase 319 (v1.205.1, 2026-11-17)
- Fase 362 — al cerrar sesión y al entrar/salir de «ver como» se cierra toda ventana abierta (antes la de Calidad quedaba abierta para la persona siguiente) (v1.205.2, 2026-11-17)
- Fase B1 (Plan B de Wolkvox) — ingesta del agente de la oficina: POST con clave propia, solo réplica «MOBILIZE PRUEBAS API» y solo Flujo, apagado sin huella en SSM (v1.206.0, 2026-11-17)
- Fase A1 (Plan A de Wolkvox) — consulta automática desde el servidor: `skill_1` día por día a las 7:00 y 13:00 (Colombia), solo réplica «MOBILIZE PRUEBAS API» y solo Flujo; APAGADA hasta `WOLKVOX_AUTO_ACTIVO=1` en SSM; probada solo con Wolkvox simulado (v1.207.0, 2026-11-18)
- Fase A2 — «Probar» de Wolkvox con `skill_1` del día completo (antes `cdr_1` de una hora, 404 en producción), sin encabezado `Accept`, con nombres de skill y el code/msg de Wolkvox en los errores; la consulta automática toma un 404 «sin registros» como día vacío (v1.207.1, 2026-11-18)
- Fase A3 — «Ejecutar ahora» de la consulta automática de Wolkvox (solo ADMIN, solo la réplica): exige el interruptor en SSM, tope de consultas por corrida, una vez cada 10 min, candado común con la programada, Historial con quién la pidió (v1.208.0, 2026-11-18)
- Fase A4 — primera corrida real de la consulta automática (réplica, nov 1–17) comparada con el Flujo manual de MOBILIZE: SKILL SAC 8/8 días iguales; ajustes: se descartan filas con 0 llamadas y se guardan NS 10 s y 30 s sin mostrarlos (v1.208.1, 2026-11-18)
- Fase A5 — «Probar» de Wolkvox con lista cerrada de reportes (skill_1, skill_4, agent_1, agent_7, chat_1, cdr_1), solo columnas y filas; catálogo de reportes de la API en `docs/plan-api-wolkvox.md` 10.4 (v1.209.0, 2026-11-18)
- Fase 363 — Malla fase 2: puntualidad con `agent_7` de Wolkvox (primer login, tolerancia cero, «Sin ingreso», excepciones por día o rango, enlace agente↔asesora, salida anticipada aparte); solo la réplica, apagada (`WOLKVOX_LOGIN_ACTIVO`) (v1.210.0, 2026-11-18)
- Fase A6 — «Probar» con rango «mes» y `skill_7`/`cdr_5` en la lista; autorización escrita para llenar la réplica con la API (solo la réplica, nunca MOBILIZE real) en `CLAUDE.md` y plan 10.5 (v1.210.1, 2026-11-18)
- Fase A7 — llenar la réplica, paso 1: `skill_7` → Flujo por hora + AHT y espera del Flujo diario (módulo `flujo_hora`, apagado salvo `WOLKVOX_AUTO_MODULOS`); «Ejecutar ahora» por módulo (v1.211.0, 2026-11-18)
- Fase A8 — llenar la réplica, paso 2: `cdr_1` → Tipificación (Llamadas), y de ahí Eficacia, únicas contestadas y conectadas de salida (módulo `cdr`, apagado); datos sensibles fuera antes de guardar (v1.212.0, 2026-11-18)
- Fase A9 — Wolkvox: `cdr_1` en una consulta por mes y nueva franja a las 00:05 (Colombia) que cierra el día anterior; solo la réplica (v1.213.0, 2026-11-18)
- Fase 364 — pedidos de Edwin (B): menú de tarjetas en 3–4 columnas en escritorio; «Sugerencias / Tickets» como tarjeta (fuera del menú de cuenta) con tipos editables por ADMIN; ventanas de módulo a pantalla completa que solo cierran con «Cerrar» (v1.214.0, 2026-11-18)
- Fase 365 — bug de Edwin (C): Calidad no reconocía los formularios tras salir una asesora y entrar otro usuario; se reinician las plantillas al salir, al entrar y con «Ver como» (v1.214.1, 2026-11-18)
- Fase 366 — Malla D1: selector «Ir al mes» con las semanas del mes (también futuras) para crear grupos en cualquier semana (v1.215.0, 2026-11-18)
- Fase 367 — Malla D2: «Horarios» en el Centro de cargas (réplica y SURA): reporte de Login/Logout de Wolkvox por archivo, mismo lector y cálculo que `agent_7`, enlace automático por nombre exacto y lista de los que no coinciden (v1.216.0, 2026-11-18)
- Fase 368 — Malla D3: en «Mi malla» la asesora ve cada día en verde «Puntual» o en rojo «Llegaste tarde» (solo lo suyo; SURA por archivo) (v1.217.0, 2026-11-18)
- Fase 369 — Inventario de sistemas E1 (ADMIN y SISTEMAS): elementos por código con estado, cambio de estado con motivo, historial, panel y listas; el Inventario anterior queda solo para ADMIN (v1.218.0, 2026-11-18)
- Fase 370 — Inventario de sistemas E2: agentes, asignación por elemento («En uso»), devolver y cambiar elemento con motivo; columna y búsqueda por agente (v1.219.0, 2026-11-18)
- Fase 371 — Inventario de sistemas E3: actas de entrega y devolución (número, copia fija, imprimir/PDF); firmada a S3 privado, apagada hasta crear `ACTAS_S3_BUCKET` (guía en `docs/actas-firmadas-s3.md`) (v1.220.0, 2026-11-18)
- Fase A10 — réplica: Eficacia con los códigos de MOBILIZE (`replicaDe`); reportes candidatos en «Probar» (skill_9, cdr_2, cdr_3, chat_13, diagram_1, ivr_1, diagram_5) (v1.221.0, 2026-11-18)
- Fase A11 — réplica: módulo «encuesta» (diagram_4 = HistIVR) sin teléfono, documento, cliente, comentario ni CONN_ID; apagado (v1.222.0, 2026-11-18)
- Fase 372 — Inventario de sistemas E4: formularios editables por tipo (agregar, ocultar y ordenar campos; tipos nuevos; desactivar sin elementos vigentes), «Motivos frecuentes» y texto del acta editable (cada acta guarda su copia) (v1.223.0, 2026-11-19)
- Fase A12 — réplica: el módulo cdr anota en el Historial solo conteos de cdr_1 (por tipo de interacción, sin asesor, sin tipificación, skill «-») para diagnosticar la salida sin gastar consultas (v1.223.1, 2026-11-19)
- Fase 373 — Malla: sin «Esta semana», color por grupo, novedades por asesora (las ve en «Mi malla», historial de la semana) y horario especial de una asesora (pesa en la puntualidad) (v1.224.0, 2026-11-19)
- Fase 374 — SURA: «Alias de asesores» en Cargar Datos (solo ADMIN), normalizados como el tablero, sin cadenas; Historial `SURA_ALIAS_ASESOR` con lo que cambió; las bases no se tocan (v1.225.0, 2026-11-19)
- Fase 375 — SURA: «📅 Ventas por día» en Agentes (recuadro aparte: mes, asesor por día, gráfico; fecha_venta), por el generador (v1.226.0, 2026-11-19)
- Fase 376 — Inventario I1 (diseño de Edwin): menú lateral con el ciclo, vistas Libres/Asignados/En reparación/Malos, «Inventario de inmuebles» (mismo motor, vacío), precarga de sedes y operaciones (v1.227.0, 2026-11-19)
- Fase 377 — Inventario I2 (diseño de Edwin): velocidad, tipo de disco, precio y renta mensual; rendimiento por RAM (bajo/medio/alto/sin dato) en lista, detalle y Panel; filtros de propietario, rendimiento, sin sede/operación, datos pendientes y seriales repetidos (v1.228.0, 2026-11-19)
- Fase 378 — Inventario I3 (diseño de Edwin): asignar (a un agente nuevo con nombre y cédula), reasignar, cambiar y quitar desde el elemento; cambio de estado de un asignado con devolución; técnico en reparación (v1.229.0, 2026-11-19)
- Fase 379 — Inventario I4 (diseño de Edwin): actas automáticas por cada movimiento (7 tipos), vista «Actas» con por firmar/atrasadas/firmadas/anuladas, anular sin borrar (v1.230.0, 2026-11-19)
- Fase 380 — Inventario I5 (diseño de Edwin): equipos administrables con vista propia, subtipos del diseño, código automático por subtipo, ubicación/precio/renta y aviso de IP repetida (v1.231.0, 2026-11-19)
- Fase 381 — Inventario I6 (diseño de Edwin): historial general con filtros, Excel/PDF de cada vista e importación desde Excel con revisión previa (v1.232.0, 2026-11-19)
- Fase A13 — réplica: cdr_1 sí trae la salida (93 filas: outbound_ma 47, inbound 46) pero el lector la omite; diagnóstico de skill vacío y forma de la fecha en el Historial (v1.232.1, 2026-11-19)
- Fase A14 — réplica: la salida de cdr_1 llega sin skill (47 de 47); se completa con «-» y entra como Llamadas de salida (v1.232.2, 2026-11-19)
- Fase A15 — réplica: módulo no_conectadas (cdr_5 → Llamadas de salida, no conectadas; solo fecha y asesor), apagado hasta el OK (v1.233.0, 2026-11-19)
- Fase A16 — réplica: llamada de cdr_1 sin tipificación entra como «Sin tipificación» (Eficacia y únicas 04/11 = real); comparación tarjeta por tarjeta 01–12/11 (v1.233.1, 2026-11-19)
- Fase A17 — réplica: no_conectadas y cdr ejecutados; salida 01–12/11 = real (71 / 38 / 33 / 53,5 %), Eficacia y únicas del 04/11 = real; WhatsApp no aplica; propuesta skill_2 (solo docs, 2026-11-19)
- Fase A18 — réplica: «Probar» con skill_2 y filas por día; skill_2 existe (200, mes completo), 14/11 = Flujo, 01–12/11 = manual (v1.233.2, 2026-11-19)
- Fase A19 — réplica: módulo abandonadas (skill_2 → únicas abandonadas, sin teléfono), apagado (v1.234.0, 2026-11-19)
- Fase A20 — réplica: «Ejecutar ahora» con mes pasado y «todos» (v1.235.0, 2026-11-19)
- Fase A21 — réplica: julio–octubre con la API (143 consultas) = real en todas las pestañas salvo el reparto de Tipificación y 1 salida de octubre; SURA sin malla de noviembre (solo docs, 2026-11-19)
- Fase A22 — réplica: sin tipificación y TIMEOUTACW = Otros_motivos; 404 de skill_2 = sin registros; la salida de más de octubre es del 26/10 (v1.235.1, 2026-11-19)
- Fase A23 — plan para pasar Wolkvox al MOBILIZE real (§10.19); franjas del 20/11 de la réplica ok; SURA sin malla de noviembre (solo docs, 2026-11-20)
- Fase A24 — MOBILIZE real con la API: lista cerrada de destinos, corte desde 2026-12, interruptor WOLKVOX_REAL_ACTIVO apagado; autorización en CLAUDE.md (v1.236.0, 2026-11-20)
- Fase A25 — comparación réplica / MOBILIZE real del 20/11: 01–12/11 igual en todas las pestañas (AHT ±1 s); el real solo hasta el 12/11; MOBILIZE sin alias (solo docs, 2026-11-20)
- Fase A26 — cuenta de pruebas de Wolkvox fuera de Tipificación, salida y Encuesta por API (réplica y real); las dos asesoras con nombres distintos tienen las mismas llamadas; SURA semana 16/11: 8/7/3 (v1.236.1, 2026-11-20)
- Fase A27 — réplica: julio y octubre reejecutados sin la cuenta de pruebas (octubre = real salvo 1 encuesta del archivo manual); agent_id de la cuenta en PRUEBA_IDS (v1.236.2, 2026-11-20)
- Fase 383 — Inventario: opción A de las actas de prueba hecha (Panel cuadra) y retiro del Inventario anterior, que no tenía datos (410, tablas intactas) (v1.237.0, 2026-11-20)
- Fase A28 — MOBILIZE real encendido en SSM por el usuario (WOLKVOX_REAL_ACTIVO=1 y 5 módulos); nada antes del 2/12 00:05, que pide solo el 1/12; noviembre intacto (solo docs, 2026-11-20)
- Fase A29 — MOBILIZE real con la API desde noviembre (corte 2026-11; octubre y anteriores intactos); primera franja 21/11 00:05 (v1.237.1, 2026-11-20)
- Fase A30 — Hueco de julio de 2026 del MOBILIZE real llenado con la API (34 consultas, igual a la réplica; agosto–noviembre intactos); nov/2025–jun/2026 Wolkvox los rechaza (v1.238.0, 2026-11-20)
- Fase STA (parte 1) — «Gestión STA» de ORLANT, servidor: tablas sta_*, rutas /api/orlant/sta/*, permisos por rol y Tickets fuera para el cliente de ORLANT; interfaz en la parte 2 (v1.239.0, 2026-11-20)
- Fase STA (parte 2) — «Gestión STA» en la plataforma (supervisor, asesor) y gráficas para el cliente de ORLANT en su Dashboard; base real cargada el 21/11: 1.322 casos nuevos (v1.239.0, 2026-11-21)
- Fase B1 — ORLANT, plan de acción «mejoras»: «Citas asignadas» y «Efectividad de agendamiento» (citas ÷ interacciones atendidas y realizadas) en Total tráfico (v1.301.0; hecha el 2026-11-21, mergeada el 2026-11-30 con autorización del usuario, PR #902)
- Fase INV7 — Inventario en celular y tableta: los botones flotantes con su propia franja abajo, ya no tapan controles (v1.301.1, 2026-11-30)
- H-08 — Estado de A (hecho), B (bloqueado) y C (preparado en `docs/h08-parte-c-sudo.md`, sin aplicar) (solo docs, 2026-11-30)
- Fase AU6 — Réplica de Aurora: un 404 de cdr_1 en un tramo sin llamadas en el Flujo cuenta como «sin registros» (v1.301.2, 2026-11-30)
- Fase AU7 — Réplica de Aurora: AHT y espera de llamadas con skill_7 (una consulta al mes, AU7-autorización) (v1.302.0, 2026-11-30)
- Fase AU8 — «Probar» describe una respuesta de Wolkvox que no es JSON (tipo, tamaño, inicio oculto) (v1.302.1, 2026-11-30)
- Fase AU9 — Réplica de Aurora: skill_7 un día por consulta (ampliación de la AU7-autorización) (v1.302.2, 2026-11-30)
- Fase STA16 — Gestión STA: «Regresar a disponibles (codificación · n)» en vez de «Regresar todos» (v1.303.0, 2026-11-30)
- Fase STA17 — Gestión STA: historial de gestiones en `sta_gestiones` (solo de agregar) con migración y asesora en «volver a llamar» (v1.304.0, 2026-11-30)
- Fase STA18 — Gestión STA: «Última codificación» y el ojo «Ver gestión» (bandeja de la asesora, pendientes por agente y Gestionados) (v1.305.0, 2026-11-30)
- Fase STA19 — Gestión STA: historial al final de cada fila en el Excel de Gestionados y en «Descargar» (v1.306.0, 2026-11-30)
- Fase AU10 — Réplica de Aurora: skill_7 con 2 s entre días y hasta 3 reintentos por día que no es JSON; si sigue, «sin dato skill_7» y el mes se guarda con los demás (v1.306.1, 2026-11-30)
- Fase AU11 — Réplica de Aurora: espera = ASA de skill_1 sin decimales (como la real, 114/114 días), skill_7 solo AHT y a 5 s; diagnóstico del AHT con cdr_1 sin guardar (v1.307.0, 2026-11-30)
- Fase AU12 — Réplica de Aurora: AHT desde el detalle de llamadas (cdr_1, promedio de time_seg de entrada contestadas, sin constantes); skill_7 fuera de la carga automática; título «calculado desde el detalle de llamadas» (v1.308.0, 2026-11-30)
- Fase AU13 — Réplica de Aurora: «Llamadas y WhatsApp de salida» y «Total tráfico» con los datos de la API; WhatsApp de salida en 0, «pendiente definición de colas» (v1.309.0, 2026-11-30)
- Fase AU14 — Réplica de Aurora: Agendas, Inasistencia y Encuestas leyendo (solo lectura) la Aurora real (v1.310.0, 2026-11-30)
- Fase EQ5 — Equidad profesionales: la pestaña muestra la vista (último mes cargado) en vez del botón (v1.311.1, 2026-12-01)
- Fase STA20 — Gestión STA: sin «Cargar histórico»; la trazabilidad de la descarga llega a 10 gestiones (v1.311.2, 2026-12-01)
- Fase N16 — ORLANT real: la API solo reemplaza las filas de sus skills (Cancelaciones, Tutelas y otras colas intactas) (v1.311.3, 2026-12-01)
- Fase N17 — ORLANT real: `cdr_1` de un día por consulta (7 días pasó los 30 s) (v1.311.4, 2026-12-01)
- Fase N18 — ORLANT real: un 404 de `cdr_1` en un día con 0 llamadas de las skills de Edwin cuenta como «sin registros» (v1.311.5, 2026-12-01)
- Fase N19 — ORLANT real: la API desde agosto de 2026, todos los módulos (antes noviembre) (v1.311.6, 2026-12-01)
- Fase N20 — ORLANT real: el CDR de un día con 404 «Validate dates entered» se salta y conserva lo manual (v1.311.7, 2026-12-01)
- Fase N21 — ORLANT real ago–oct y CDR de noviembre con la API (se quedan; llamadas idénticas a lo manual); réplica de Aurora, AHT jun–oct desde cdr_1; arreglo del Historial en el script de Aurora (solo scripts y docs, 2026-12-01)
- Fase N22 — ORLANT real: una corrida al día a las 7:00 con el día anterior completo (antes cada 2 h); Probar con ID de skill; noviembre completo (24–30 faltaban) (v1.312.0, 2026-12-01)
- Fase AU16 — Réplica de Aurora: Nivel de servicio de WhatsApp desde skill_10, festivos del CDR saltados por día y la API solo reemplaza sus skills (v1.313.0, 2026-12-01)
- Fases E1–E6 — ORLANT: Tipificación sin Línea, meses por pestaña, WhatsApp de salida (SKILL_ID 0), STA con descargas y servicio; skills y ocupación revisadas en solo lectura (v1.315.0–1.317.0, 2026-12-02)
- Fases E7–E8, OC1–OC4 y AU17 — ORLANT: Tráfico y Total tráfico con 3 skills; ocupación de llamadas (agent_1, fórmula de Wolkvox, gráficas por línea y asesor); réplica de Aurora: WhatsApp de salida y Tráfico desde skill_1 (v1.317.1–1.319.0, 2026-12-02)
- Fases E9–E12 — ORLANT: Ocupación sin nota, Tipificación de WhatsApp solo con colas de WhatsApp; Gestión STA: gestiones por día con todos los días y regresar por fecha de gestión; revisión técnica (candado, cdr_1 de Aurora, ocupación) (v1.320.4–1.322.1, 2026-12-03)
- Revisión 03/12 — Efectividad de Citas con 3 skills, respaldo de ocupación con tiempo ocupado y base, Equidad en el celular, sin nombres reales y «Área de sistemas» en la guía (#1052–#1055, v1.322.2–1.322.5, 2026-12-03)
- Fase E13 — Gestión STA: «Regresar a disponibles» con Descripción CUPS (múltiple, según servicio) y asesor opcional (solo activos); conteo «Se regresan N a disponibles» / «Se asignan N a …» (#1056, v1.323.0, 2026-12-03)
- Plan Aurora real — conectar la Clínica Aurora real a la API como la réplica: SSM, noviembre, costo en consultas, meses por pestaña (solo plan, docs/plan-aurora-real-api.md, 2026-12-03)
- Fase AUR1 — Aurora real con la API de Wolkvox (como su réplica, desde diciembre, 7:00 con el día anterior), panel y lista propia de agentes de Inconexión para el administrador (#1059, v1.324.0, 2026-12-04)
- Revisión 03/12 (arreglo) — SURA › Tipificaciones en el celular: nombres completos y barras visibles (#1060, v1.324.1, 2026-12-04)
- Revisión 04/12 (arreglo) — Historial de WhatsApp de Aurora (real y réplica) sin «-N de otros agentes fuera»: la cuenta incluye los chats de salida (#1063, v1.324.2, 2026-12-04)
- Retiro 04/12 — réplica «CLINICA AURORA PRUEBAS API» oculta para todos con activo = 0 en el registro, sin borrar nada; la Aurora real es la única (v1.325.0, 2026-12-04)
- Edwin 04/12 (1) — Tipificación de WhatsApp de la Aurora real solo con las 3 colas del Tráfico de WhatsApp, más la salida (#1065, v1.325.1, 2026-12-04)
- Edwin 04/12 (2) — Gestión líneas internas › Flujo WhatsApp de entrada desde la API: skills «AREA» de skill_1, sin consultas nuevas, desde diciembre (#1066, v1.326.0, 2026-12-04)
- Edwin 04/12 (3) — Gestión líneas internas › CDR llamadas y CDR WhatsApp desde la API: cdr_1 y chat_1 ya descargados, lista de líneas en la base (#1067, v1.327.0, 2026-12-04)
- Lentitud 04/12 — STA no vacía la caché, JS/CSS versionados con caché larga y Total tráfico en caché; ORLANT medido antes y después (#1068, v1.327.1, 2026-12-04)
- 04/12 — Calidad de ORLANT: los 16 «Sin asesor» de septiembre corregidos con el CDR (ruta de la Fase 333) y una asesora a Línea 3P; «Cumplimiento individual» vacío por falta de metas (sin código, 2026-12-04)
- Lentitud 04/12 (parte 2) — Equidad y STA con `/hay`, primera pestaña antes y SheetJS solo al subir o exportar; arreglo del salto de pestañas (#1070–#1073, v1.327.2–1.327.5, 2026-12-04)
- Revisión 05/12 — sábado, solo lectura: corrida de las 7:00 de ORLANT y Aurora real con el 04/12 (6 y 4 consultas, réplicas sin correr), tableros a 1440 px y líneas internas de Aurora del 04/12 (solo docs, 2026-12-05)
- Deuda técnica 05/12 — API sin caché del navegador, reloj de Wolkvox sin caídas y AHT con días reales, pruebas sin esperas y con la hora de Colombia, express-rate-limit 8.7.5 e historial de Inventario por día de Colombia (#1075–#1079, v1.327.6–1.327.9, 2026-12-05)
- Revisión y cierre 05/12 — TLS poscuántico (sí: X25519MLKEM768, Caddy 2.11.9), preguntas a Edwin del tablero nuevo de ORLANT de entrada y lista para el lunes 07/12 (#1088, solo docs, 2026-12-05)
- Plan 07/12 — ORLANT, tablero de llamadas de entrada (Teleacción): datos reales en la base, qué falta, reportes de Wolkvox, qué depende de cada pregunta a Edwin y estructura propuesta (`docs/plan-orlant-entrantes.md`, solo docs, 2026-12-07)
- Revisión 07/12 — lunes, solo lectura: corridas de las 7:00 del 06 y 07/12 de ORLANT y Aurora real (6 y 4 consultas, domingo sin llamadas, réplicas sin correr) y primer respaldo cifrado en S3 del 06/12 (solo docs, 2026-12-07)
- ORLANT, Flujo de WhatsApp — tarjeta «Promedio ocupación WhatsApp» después de «Tasa de abandono», con los filtros de fecha (v1.334.0, 2026-12-07)
- Lentitud 07/12 — «Última actualización» en la caché de datos y umbrales pedidos una sola vez al abrir un tablero; medido en local antes y después (v1.334.1, 2026-12-07)
- Rendimiento 07/12 en producción — medición de solo lectura (5 más lentas) e índices para «Última actualización» descartados: ganarían ~2–3 ms (solo docs, 2026-12-07)
- Primera apertura lenta de ORLANT y Aurora — precalentado de la caché de opciones en un hilo aparte, después del arranque y de cada cambio de datos (v1.334.2, 2026-12-07)
- Revisión 09/12 — miércoles: corridas de las 7:00 del 08/12 (bien) y del 09/12 (festivo: 404 de `cdr_5` y `skill_10` sin nada que perder); #1108 mergeado y apertura fría de ORLANT 3.535 → ~1.000 ms (v1.334.2, 2026-12-09)
- Wolkvox en festivos — el 404 de `cdr_5` y `skill_10` de un día sin nada contestado ya no es error (#1109, v1.334.3, 2026-12-09)
- SURA Televentas abre más rápido — un solo dibujo al abrir, un solo formateador de números y el filtro de campaña leído una vez, por el generador (#1110, v1.334.4, 2026-12-09)
- Gestión STA — el supervisor pide solo los casos que cambiaron (tabla `sta_cambios` con disparadores, `rev` y `epoca`), no los ~7 MB en cada acción (#1112, v1.334.5, 2026-12-09)
- Réplica de MOBILIZE — se quitó su código (migraciones W1, W9 y W10, inventario y su ruta, Eficacia por `replicaDe`, login por `agent_7`) sin borrar tablas ni datos; medición de Gestión STA y ORLANT en producción a las 10:57 (#1114, v1.334.6, 2026-12-09)
- Calidad — las metas se ponen solas: meta de nota por asesor, 85 % por campaña (en el código), editable por el administrador en Admin › Metas Calidad › «Meta de nota»; «Cumplimiento individual» por asesor (#1115, v1.335.0, 2026-12-09)
- Tablero — aviso «No se pudo cargar, intenta de nuevo» con Reintentar cuando la API falla, distinto del «Sin datos» real; también en la exportación (#1116, v1.335.1, 2026-12-09)
- Malla — «Equipo Calidad»: el administrador arma la malla de las personas con rol CALIDAD y cada una ve su turno en «Mi malla» (#1117, v1.336.0, 2026-12-09)
- Talento humano — logo de InConexion en el menú, sin el encabezado repetido ni la barra de arriba con «×» (#1118, v1.337.0, 2026-12-09)
- Inventario de sistemas — logo de InConexion y título «Inventario Sistemas» arriba, sin la barra ni el texto del Panel; módulos sin logo anotados (#1119, v1.338.0, 2026-12-09)
- Logo de InConexion en los 9 módulos que faltaban, sin cambiar funciones ni datos (#1120, v1.339.0, 2026-12-09)
- HLM real por API, apagado: las dos sedes listas como la Aurora real (#1121, v1.340.0, 2026-12-09)
- Calidad: «Canal auditado» obligatorio en todas las plantillas, con columna y filtro; los de antes «Sin dato» (#1122, v1.341.0, 2026-12-09)
- HLM: prueba de un día con «Ejecutar ahora», sin encender, con candado en SSM (#1123, v1.342.0, 2026-12-09)
- ORLANT nuevo, F1: botón «Nuevo» y Tráfico inbound de llamadas del HTML de Edwin con nuestro diseño; ACW de agent_1 desde el 10/12 (#1125, v1.343.0, 2026-12-10)
- ORLANT nuevo, F2: canal WhatsApp (tarjetas, tiempo de respuesta, TMO, motivos y chats abiertos al mismo tiempo) sin consultas nuevas a Wolkvox (#1126, v1.344.0, 2026-12-10)
- ORLANT nuevo, F3: sección Agendas, e Inasistencia y Citas asistidas en «Ver más» con la fórmula del HTML de Edwin (#1127, v1.345.0, 2026-12-10)
- ORLANT nuevo, F4: sección Calidad (la pestaña Calidad de ORLANT con nuestro diseño), con «Asesor N» para el cliente (#1128, v1.346.0, 2026-12-10)
- ORLANT nuevo: el cliente ve el nombre real de los asesores en todas las secciones; Calidad le sigue ocultando evaluador, observaciones, motivo, ID de agente y teléfono (#1129, v1.347.0, 2026-12-10)
- ORLANT: Equidad `/hay` responde «no» a la cuenta cliente en vez de un 403 en la consola (v1.347.1, 2026-12-10)
- Wolkvox: «Probar» muestra la forma del ASA y del ATA, sin valores (#1124, v1.347.2; preparado el 09/12 como v1.342.1, 2026-12-10)
- Wolkvox: el ASA y el ATA con coma de miles («1,234.56») ya se leen; era el ASA vacío de HLM Castilla (v1.347.3, 2026-12-10)
- ORLANT: el botón «Nuevo» se pinta al abrir el tablero y una pestaña de un deploy viejo recibe un aviso fijo para recargar (#1132, v1.347.4, 2026-12-10)
- ORLANT nuevo: Agendas con la traducción de asesor, línea y sede de la pestaña Agendas (todos los asesores y la serie General) (#1133, v1.347.5, 2026-12-10)
- ORLANT nuevo: los desplegables se cierran al cerrar el tablero, al cambiar de sección y al tocar fuera (v1.347.6, 2026-12-10)
- ORLANT nuevo: la sección Calidad se queda al final, con las gráficas SVG del HTML de Edwin (v1.349.0, 2026-12-10)
- ORLANT nuevo, revisión final: de 1920 a 320 px sin hallazgos; WhatsApp con todas sus colas, ASA completo y chats enlazados por su hora de apertura (v1.350.0, 2026-12-11)
- Calidad: «Canal auditado» opcional en el formulario (sin elegir, «Sin dato»; también al editar) (v1.350.1, 2026-12-11)
- Docs: sin el ID de la cuenta AWS ni la IP del servidor en `docs/infraestructura.md` («ver SSM / consola»; repo público) (2026-12-11)
- Docs: sin el ID de la cuenta AWS ni la IP del servidor en otros 6 documentos («ver SSM / consola»; repo público) (2026-12-11)
- Docs: sin la IP del servidor en `PROGRESS.md`, el plan del ORLANT nuevo y `docs/plan-api-wolkvox.md` («ver SSM / consola») (2026-12-11)
- ORLANT nuevo: encabezado como el del tablero de siempre (logos, nombre y «Última actualización» en azul corporativo) (v1.351.0, 2026-12-11)
- ORLANT nuevo: sección «STA» (el dashboard STA del cliente, la misma app) (v1.352.0, 2026-12-11)
- ORLANT de siempre: se oculta «Gestión de la base STA» (pasó al ORLANT nuevo; nada se borra) (v1.352.1, 2026-12-11)
- Malla de turnos: barra de fechas simple (Campaña, ‹ semana ›, Hoy y una fecha; acciones aparte) (v1.353.0, 2026-12-11)
- STA en el celular: los desplegables «Agente» y «Entidad» ya no se salen de la pantalla (auditoría del ORLANT nuevo) (v1.353.1, 2026-12-11)
- ORLANT nuevo: las colas de WhatsApp dicen «WhatsApp» (no «Whatsapp»), solo en lo que se muestra (v1.353.2, 2026-12-11)
- Malla de turnos: calendario semanal (grupos o personas por día, panel para editar, «Desc.» en celular, «¿Cómo funciona?») (v1.354.0, 2026-12-11)
- Docs 09/12 llevados a main — diagnóstico por indicador del tablero de entrantes de ORLANT y preguntas para Edwin (con nota: son anteriores al ORLANT nuevo); `pendientes.md`: la hora del CDR sí se guarda (solo docs, 2026-12-11)
- Seguridad S3 — «Equidad profesionales» de ORLANT: GERENCIA solo con acceso a ORLANT (v1.354.1, 2026-12-14)
- Seguridad S2 — gestión de usuarios delegada: solo roles delegados (`role_<ROL>`) y permisos propios; GESTION_HUMANA, SISTEMAS y REPORTES solo el admin (v1.354.2, 2026-12-14)
- Seguridad S4 — Centro de cargas: «Eliminar mes» y «Deshacer» en el padre con sedes (Hospital La María), solo el admin (v1.354.3, 2026-12-14)
- Seguridad S5 — tope absoluto de sesión (`SESION_MAX_HORAS`, 12 h desde el login) y tokens del admin maestro ligados a su contraseña (v1.354.4, 2026-12-14)
- Seguridad S6 — tope global de intentos fallidos del admin maestro (20/h desde IP nuevas; sus IP de confianza siguen entrando) (v1.354.5, 2026-12-14)
- Seguridad S7 — los intentos de otros ya no bloquean al dueño: el tope por usuario no aplica desde sus IP de confianza (por red, IPv6 /56) (v1.354.6, 2026-12-14)
- B1 — programador de Wolkvox: un destino que falla con un error que no es de Wolkvox ya no cancela los siguientes (Historial) (v1.354.7, 2026-12-14)
- B2 — programador de Wolkvox: corrida o módulo caído queda en «error» con Historial; al arrancar se cierran las corridas huérfanas (v1.354.8, 2026-12-14)
- B3 — programador de Wolkvox: la franja que llega con un «Ejecutar ahora» en curso corre al liberarse (mismo día) o queda «saltada» en el Historial (v1.354.9, 2026-12-14)
- B4, B5 y B6 — rutas de Wolkvox: aviso «El módulo X está apagado», sin espera de 10 min si no se consultó nada, tope del día con la hora de cada consulta y «Probar»/diagnósticos con el candado (v1.354.10, 2026-12-14)
- S10 y D13 — Gestión de base solo con las cargas de los clientes con acceso (sin la metadata de los demás) e `integrity` (SRI sha384) en las librerías de js/vendor/ de index, Inventario y Talento humano (v1.354.11, 2026-12-14)
- D1 y D2 — los 15 pasos SSH de 9 workflows con `.github/actions/ssh-servidor` (el ssh del runner, sin descargar binarios, con la llave del servidor verificada contra el secreto nuevo `DEPLOY_SSH_HOST_KEY`) en vez de appleboy/ssh-action (solo workflows, sin versión de la app; secreto creado y #1162 mergeado con OK escrito del usuario; deploy y «Salud del servidor» en verde con el SSH nuevo, 2026-12-14)
- D3 — `verificar-logs-produccion.yml` valida `horas_atras` (entero de 1 a 9999) antes de autenticarse en AWS; la aritmética de bash ya no recibe el texto libre (solo workflows, sin versión de la app, 2026-12-14)
- D7 — ninguna IP en los logs públicos de los workflows: el 22 se abre y cierra con `.github/actions/puerto-22` (estado en un archivo del runner, respuestas de AWS a /dev/null, máscaras y comprobación al cerrar) y `dominio-produccion` (revisar) da conteos en vez de los logs crudos de Caddy (solo workflows, sin versión de la app, 2026-12-14)
- D8 — `monitor-produccion` y `salud-servidor`: los datos de afuera (la versión de /api/health, lo que manda el servidor) entran a `github-script` y a los `run:` por `env:`, validados y limpios, nunca con `${{ }}` dentro del JS (solo workflows, sin versión de la app, 2026-12-14)
- D9 — permisos por job: `salud-servidor` en dos jobs (el que entra al servidor con el rol de AWS, sin issues; el del aviso solo con `issues: write`; sin veredicto cuenta como problema) y en `deploy` el job `vigente` sin el rol de AWS (solo workflows, sin versión de la app, 2026-12-14)
- D11 y D17 (parches) — tar-fs 2.1.6 por override (salto de enlaces simbólicos al descomprimir el binario de better-sqlite3), AWS SDK 3.1189, express-rate-limit 8.7.6 y helmet 8.3.1; `npm audit` 0 (v1.354.12, 2026-12-14)
- D4, D5, D6 y D16 — Docker: Caddy y las bases de Node fijadas a versión y digest; límites (app 640 MB y 1 GB con swap, Caddy 256 MB) y endurecimiento en `deploy/docker-compose.override.yml`, que el deploy copia sin tocar el compose de la instancia (respaldo, validación y vuelta al anterior); imagen sin npm ni curl y código de solo lectura (v1.354.13, 2026-12-14)
- ORLANT de siempre: vuelve «Gestión de la base STA» (`STA_PESTANA_EN_TABLERO_VIEJO = true`), sin quitarla del ORLANT nuevo; pedido de Edwin del 14/12 (v1.355.0, 2026-12-14)
- ORLANT nuevo: sección «Equidad profesionales» (la misma app de la pestaña de siempre, con `/orlant/equidad/hay` y sus permisos), sin quitarla del ORLANT de siempre; pedido de Edwin del 14/12 (v1.356.0, 2026-12-14)
- ORLANT nuevo: sin el nombre «ORLANT» junto al logo (el `h2` queda `sr-only` para el nombre accesible de la ventana); pedido de Edwin del 14/12 (v1.357.0, 2026-12-14)
- ORLANT nuevo: menú lateral plegable como el de los otros tableros (botón «/» Menú, preferencia `gd-menu-plegado`, desde 901 px); pedido de Edwin del 14/12 (v1.358.0, 2026-12-14)
- Backfill de julio de 2026 con la API (ORLANT y Aurora reales): lista cerrada solo para «Ejecutar ahora», solo pestañas vacías (v1.359.0, 2026-12-14)
- S9 — `/api/health` sin la medida de bcrypt (queda en el log del servidor); `ok`, `buildId` y `version` sin cambios (v1.359.1, 2026-12-14)
- D15 — acciones de GitHub a su versión actual (Node 24), fijadas por SHA: checkout v7.0.1, setup-node v7.2.0, upload-artifact v7.0.2, github-script v9.0.0, configure-aws-credentials v6.3.2, login-action v4.8.0, ecr-login v2.2.1 (sin cambio de la app, 2026-12-14)
- ORLANT nuevo más rápido — `/orlant/nuevo/datos` en la caché de opciones (texto, se vacía con cualquier cambio de datos, precalentado en el hilo aparte), Agendas en una sola pasada, ocupación con disparadores desde el arranque y menú completo y esqueleto apenas llega cada respuesta (v1.359.2, 2026-12-15)
- ORLANT nuevo con caché, medido en producción en caliente: datos en 120–420 ms (antes 1,2 a 6,6 s), tablero listo en 443–512 ms; lo que queda es la red (solo docs, 2026-12-15)
- ORLANT nuevo medido justo después de un deploy: primera apertura en los primeros segundos, 8,2 s (caché vacía hasta que termina el precalentado); desde los 30 s, 437–463 ms (solo docs, 2026-12-15)
- ORLANT nuevo justo después de un deploy — el hilo aparte entrega primero el ORLANT nuevo (mensaje aparte, a los 500 ms del arranque o al abrirlo) y la ruta lo espera en vez de armarlo en el hilo principal (v1.359.3, 2026-12-15)
- ORLANT nuevo 1.359.3 medido justo después del deploy: el servidor ya no se frena (sonda en 109 ms), pero la primera apertura tardó 10,0 s (meta < 2 s, no cumplida; armarlo tras un deploy tarda 8–10 s en cualquier hilo) (solo docs, 2026-12-15)
- ORLANT nuevo: «Tráfico Outbound» (llamadas y chats de salida) del HTML de Edwin del 15/12 (v1.360.0).
- ORLANT nuevo: «No conectadas» con el tiempo invertido (v1.361.0).
- ORLANT nuevo: Outbound y No conectadas revisados contra el ORLANT de siempre (cero diferencias de julio a diciembre) y el HTML, con ajustes: aviso de días sin cargar, % de canceladas sobre las que tienen resultado y chats por día de apertura (v1.361.1).
- Calidad: la carga por Excel avisa los ítems de la plantilla que el archivo no trae y lee encabezados con salto de línea (v1.361.2).
- ORLANT nuevo: «Por día / Por mes» en las gráficas en el tiempo de Tráfico Inbound, como en Outbound (v1.362.0).
- MOBILIZE y Hospital La María: los botones de mes de ORLANT y Aurora dentro de cada pestaña, en lugar del MESES de arriba (v1.363.0).
- Malla de turnos en el celular: la X del módulo queda fija arriba al hacer scroll (v1.363.1).
- «Mi malla» de Calidad ya no se bloquea al abrirla desde Calidad, y arreglos de la revisión completa de la Malla (v1.363.2).
- Malla de turnos verificada en producción tras #1193 y #1194: scroll, X, panel del día y «Mi malla» con el rol Calidad (16/12).
- El aviso de versión nueva va abajo de la pantalla, con su espacio reservado en todos los módulos (v1.363.3).
- El selector de rol de «Crear / Editar usuario» trae GESTION_HUMANA (antes «Rol invalido» al editar una cuenta de ese rol) (v1.363.4).
- Gestión STA: «Retirar autorizaciones» con una marca reversible, solo el administrador (v1.364.0).
- Malla de turnos: una cuenta (id 40) limitada a «Equipo Calidad», por usuario y no por rol (v1.365.0).
- Retiro de las 2.834 autorizaciones de la STA en producción y revisión de la Malla de ORLANT (v1.365.1).
- Calidad: la cédula o el teléfono del paciente ya se pueden escribir en las observaciones, menos en SURA; el cliente nunca los recibe (v1.366.0).
- Inventario Sistemas: «Motivo / novedad», «Fecha de retiro» y «Adicionales» de «Ubicación» ya no son obligatorios (v1.367.0).
- Talento humano: «Registrar evento» de Costos de ausentismo busca en los empleados por nombre o cédula (v1.368.0).
- Calidad en SURA: al editar se revisan los mismos textos que al crear (cédula o teléfono del paciente) (v1.368.1).
- Ticket #8 — Mis resultados: el asesor ve el motivo de afectación (automático y escrito) y la causa, en todas las campañas (v1.369.0).
- Calidad: Exportar (Excel y PDF) trae lo que se ve en el panel de monitoreos, en lista cerrada; antes salía vacío en MOBILIZE, Aurora y HLM (v1.370.1).
- SURA Televentas (Edwin): Cumplimiento por ventas (pólizas) y «Contactos, aptos y efectividad por asesor» con dos efectividades (v1.370.0).
- La prueba de la espera del puerto SSH ya no depende del reloj (frenó el deploy del #1204); ticket #8 respondido y resuelto (sin cambio de versión, 16/12).
- Producción, 15/12 (tarde): #1188 desplegado, respaldo, plantillas de Calidad de Aurora y HLM Castilla importadas (notas viejas intactas) y consultas de ORLANT por API: no conectadas de agosto a noviembre con timbre y resultado (noviembre completo) y tiempos de WhatsApp de agosto a noviembre (solo docs).
- SSH de los workflows: `ssh-servidor` espera hasta 60 s a que el puerto 22 acepte conexión y hace hasta 2 intentos de conexión (cortes por tiempo justo después de abrir el firewall); sin cambio de versión (2026-12-14)
- ORLANT nuevo como el HTML de Edwin: gráficas SVG con su forma, ejes y escalas; abre en el último mes; sin tablas ni avisos de más (v1.348.0, 2026-12-10)
- Cierre 09/12 — meses de Excel de antes del #1102 revisados en solo lectura (sin daño), mediciones en producción antes y después y lo que pesa SURA (solo docs, 2026-12-09)
- Deuda técnica (07/12) — lectores de Excel: un solo lector de tiempos y porcentajes para Llamadas y WhatsApp, y con filas en blanco ya no se toma la celda de otra fila (Tráfico, Agendas y Tipificación) (v1.333.1, 2026-12-07)
- ORLANT, ocupación de WhatsApp — tiempo con al menos un chat abierto ÷ disponible, de la descarga diaria de `chat_1`: botón «Ocupación» en WhatsApp y línea «Total ocupación» en Total tráfico (v1.333.0, 2026-12-07)
- Fase P5 (GH y Sistemas desde cero) — se retiran el inventario anterior (Fases 369 a INV7) y el de inmuebles: `/activos/*` responde 410; tablas y PDF de S3 intactos (v1.332.0, 2026-12-07)
- Fase P4 (GH y Sistemas desde cero) — recuento en producción (nada real) y «Inventario de sistemas» abre el de Edwin, vacío, para el administrador y SISTEMAS (v1.331.0, 2026-12-07)
- Fases P3 y P6 (GH y Sistemas desde cero) — el vínculo entre Talento humano y el Inventario nuevo, por el servidor y con lo mínimo: se arregla el aviso del retiro («sin elementos pendientes en Sistemas»); Talento humano regenerado sale idéntico (v1.330.0, 2026-12-07)
- Fase P2 (GH y Sistemas desde cero) — el Inventario nuevo guarda en el servidor, por secciones con versión: 2 personas a la vez sin pisarse, copia antes de un cambio grande y actas firmadas en S3 privado (v1.329.0, 2026-12-07)
- Fase P1 (GH y Sistemas desde cero) — el Inventario de Edwin generado de su HTML, sin sus datos reales: «Inventario (nuevo)», solo el administrador, vacío y sin guardar; respuestas de Edwin en el plan (v1.328.0, 2026-12-07)
- Fase N24 — ORLANT: el CDR de General cuadra con el Flujo si se cuenta «otro» (`internalcall*`), el AHT del 24 al 30/11 completo con «Ejecutar ahora» de `cdr`, y el Flujo calcula el AHT de un día nuevo con el CDR ya guardado (v1.327.14, 2026-12-07)
- Plan 07/12 — Gestión humana y Sistemas desde cero, tal cual el HTML de Edwin: análisis del HTML (el mismo del 23/11), comparación con SinCo (el aviso de equipos al retirar está roto), fases P0–P6 sin perder datos, decisiones viejas y preguntas para Edwin (`docs/plan-gh-sistemas-desde-cero.md`, solo docs, 2026-12-07)
- Plan 07/12, P0 — Gestión humana y Sistemas: conteo en solo lectura (sin datos reales: 0 empleados, Inventario solo de prueba), copias `.json` fuera del repo y decisiones vigentes 16, 18, 19 y 20 frente al HTML (solo docs, 2026-12-07)
- Cifrado 05/12 — respaldo de la base cifrado en S3 (AES256) y bcrypt costo 12 con re-hash al iniciar sesión, mismo tiempo al fallar y tope de 72 bytes; 346 ms medidos en producción (#1085–#1086, v1.327.12–1.327.13, 2026-12-05)
- Deuda técnica 05/12, parte 2 — errores no capturados (un rechazo se anota y el servidor sigue; una excepción sale con 1 y Docker lo reinicia), @aws-sdk 3.1185 y playwright 1.65.2 con la imagen de pantallas fijada por digest (#1081–#1083, v1.327.10–1.327.11, 2026-12-05)
- Fase CAL1 — Calidad: sesión renovada con el formulario abierto, borrador local del monitoreo e inicio de sesión encima al guardar con la sesión vencida (v1.314.0, 2026-12-01)
- Fase N12/N15 — Wolkvox directo al ORLANT real (decisión de Edwin, 01/12): cada 2 horas, día por día, sin skill_7, 5 s entre consultas, para al primer 403; Flujo y Tráfico de WhatsApp de skill_1, nivel de servicio de WhatsApp de skill_10, Tipificación de cdr_1 y chat_1 (v1.311.0, 2026-12-01)
- Fase N1 — ORLANT, tablero nuevo con las cargas manuales, solo ADMIN (v1.242.0, 2026-11-21; arreglos de la revisión y producción el 23/11, PR #904)
- Fase STA (parte 3) — Pendientes de la prueba local (devolver/pasar/quitar, filtros, búsqueda e histórico, aviso con gestión abierta, 768 px) y tema oscuro con contraste AA; guion para Edwin (v1.240.0, 2026-11-21)
- Fase A31 — Primeras franjas del MOBILIZE real con la API (21/11 00:05 y 7:00): noviembre real = réplica día por día, respaldo del manual guardado (8/25/67/35/33), julio y octubre intactos; corrección de horas de la A28 y sondeo nov/2025–jun/2026 (solo docs, 2026-11-21)
- Fase A32 — MOBILIZE: «mes consultado» de no conectadas (0, no «Pendiente») y julio de 2026 del real en el hueco (v1.239.1, 2026-11-21)
- Fase N5 — ORLANT y Wolkvox: motor por operación (MOBILIZE igual), réplica oculta «ORLANT PRUEBAS API» apagada y «Diagnóstico de red» sin token; en producción, diagnóstico y «Probar» de wv0034 en Sí (v1.243.0, 2026-11-23, PR #905)
- Fase N6 — ORLANT: consulta automática de la réplica «ORLANT PRUEBAS API» (apagada; Flujo, Flujo por hora, Tipificación y No conectadas) y «Mapa de skills» editable; en producción el 23/11, PR #908 (v1.244.0, 2026-11-23)
- Fase STA (parte 4) — ORLANT: la pestaña STA del cliente muestra la misma visual de «Gráficas» del panel de Gestión STA, de solo lectura, con casos recortados (pedido de Edwin 23/11) (v1.245.0, 2026-11-23)
- Fase STA (parte 5) — Gestión STA: «Regresar a disponibles» en Gestionados, por codificación o marcados, con la gestión en «Gestiones anteriores» (pedido de Edwin 23/11) (v1.246.0, 2026-11-23)
- Fase STA (parte 6) — Gestión STA: una base eliminada queda en el historial de cargas como «Eliminada» (fecha y quién), sin su archivo (pedido de Edwin 23/11) (v1.247.0, 2026-11-23)
- Fase SURA (23/11) — Televentas: «Ver por: Mes / Día» en Cumplimiento › Ventas por mes, por fecha de venta (pedido de Edwin 23/11) (v1.248.0, 2026-11-23)
- Fase TK (23/11) — Tickets: «Ruta de ingreso» y 1 adjunto (imagen o PDF, hasta 3 MB) (pedido 7 de Edwin 23/11) (v1.249.0, 2026-11-23)
- Fase CAL (23/11) — Calidad, portal de la asesora: «Sin ver» en rojo y «Te faltan N por ver» (pedido de Edwin 23/11) (v1.250.0, 2026-11-23)
- Fase B3 (canal) — ORLANT, Total tráfico: botones Total / Llamadas / WhatsApp (plan de acción ORLANT; la parte General / 3P espera a Edwin) (v1.251.0, 2026-11-23)
- Fase GH1 — «Talento humano»: la app de Gestión humana de Edwin dentro de SinCo, sin datos de prueba, de prueba solo para ADMIN (plan en `docs/gestion-humana/plan.md`) (v1.252.0, 2026-11-23)
- Fase GH2 — «Talento humano» guarda en el servidor (`/api/gh/estado`, versión por sección, bitácora sin contenido); rol GESTION_HUMANA preparado tras `GH_ROL_ACTIVO=1` (apagado) (v1.253.0, 2026-11-23)
- Fase GH3 — «Talento humano»: soportes adjuntos a S3 privado (`/api/gh/archivos`, tipo por contenido, bitácora sin nombre); apagado sin `GH_SOPORTES_S3_BUCKET` (v1.254.0, 2026-11-23)
- Fase GH4 — Inventario de sistemas: «Novedades de Gestión Humana» (retirados, ausentes hoy y próximos 7 días con elementos asignados; solo lectura y lo mínimo, `/api/activos/novedades-gh`) (v1.255.0, 2026-11-23)
- Ticket #3 SURA — Calidad, «Calificar»: «ID de agente» se llena solo al elegir el asesor (enlace con Wolkvox o último monitoreo; editable; aviso si no hay dato) (v1.256.0, 2026-11-23)
- Fase STA7 — Gestión STA: filtros de la asignación (Entidad, Servicio, CUPS) en cascada; «Servicio» ya no ofrece servicios que no corresponden (v1.256.1, 2026-11-23)
- Fase STA8 — Gestión STA de ORLANT: «Descargar plantilla» en la carga (Excel vacío con las 8 columnas) (v1.257.0, 2026-11-23)
- Fase GH5 — Inventario de sistemas: «Panel general», «Registrar ingreso», listas, «Inventario» por tipo, Actas con pestañas y Ajustes en tarjetas como el diseño de Edwin; lista de diferencias en `docs/gestion-humana/inventario-diferencias.md` (v1.258.0, 2026-11-23)
- Fase GH6 — Talento humano: salario y sede obligatorios en la ficha; gráficas sin fallar con registros viejos (v1.258.1, 2026-11-23)
- Fase GH7 — Retiro de la Gestión humana anterior (personal por campaña): rutas 410, tablero 404, tabla y rol conservados (v1.259.0, 2026-11-23)
- Fase GH8 — Limpieza: sale el HTML oculto y el JS de la Gestión humana anterior (sin cambio visible; tabla conservada) (v1.259.1, 2026-11-24)
- Fase M1 — Malla, «casos especiales» (pedido 6 de Edwin): A tipos de excepción editables, B festivos de Colombia, C horario especial que se repite (v1.260.0, 2026-11-24)
- Fase A33 — MOBILIZE real: la Encuesta de la API guarda el CONN_ID (solo el ID de la llamada); Calidad de encuestas enlaza por el ID limpio (v1.260.1, 2026-11-24)
- Pedido a de Edwin (24/11) — SURA «Ventas por día» sin porcentajes con «Ver por = Día» (v1.260.2, 2026-11-24)
- Pedido b de Edwin (24/11) — Malla del supervisor compacta; en Puntualidad, la novedad en vez de «Sin ingreso» (v1.261.0, 2026-11-24)
- Fase H-08 (L-03) — Tope de intentos de login en producción: `LOGIN_RATE_LIMIT_MAX` ≤ 10 y `LOGIN_RATE_LIMIT_USUARIO_MAX` ≤ 30, con aviso al arrancar (v1.261.1, 2026-11-24)
- Pedido de Edwin (24/11) — Encuesta de Mobilize: monitorear si falla cualquier pregunta (solo prueba, sin cambio de versión)
- Pedido de Edwin (24/11, 11 a. m.) — Malla: «Novedades» y «Horario especial» en ámbar; Talento humano sin el aviso del encabezado (v1.262.0, 2026-11-24)
- Pedido de Edwin (24/11, 11 a. m.) — Malla: pausas activas, almuerzo y horas por día y semana (v1.263.0, 2026-11-24)
- Auditoría de diseño y bugs del 24/11 — 6 arreglos: contraste AA, 44 px en el celular, meses en hora de Colombia (v1.263.1, 2026-11-24)
- B6 y C2 (24/11) — Borradores de la política de retención de datos y de la ficha de fórmulas del tablero nuevo de ORLANT (solo docs)
- Fase N2 — ORLANT, tablero nuevo: llamadas de entrada con el flujo y el CDR (v1.264.0, 2026-11-24)
- Auditoría del 24/11 — Novedad sin fecha de fin y franja de demostración (v1.264.1, 2026-11-24)
- Fase N3 — ORLANT, WhatsApp por API (`chat_1`) en la réplica, apagado (v1.265.0, 2026-11-24)
- Cierre del 24/11 — Estado al final del día: producción 1.265.0 (solo docs)
- Pedido de Edwin (24/11, 3:30 p. m.) — Malla: asesoras justo debajo del horario (2-3 columnas) y «Novedades y horarios especiales» como botón ámbar, PR #948 (v1.266.0, 2026-11-24)
- Equidad profesionales de ORLANT con el diseño de Edwin — pestaña debajo de «Gestión STA» (Pólizas / Medicina prepagada / Particulares), carga por «Cargar bases» y lista de entidades; la cuenta cliente aún no la ve, PR #937 (v1.267.0, 2026-11-24)
- Auditoría del 24/11 — Los bajos que quedaban: 44 px en el celular en Talento humano, la malla y el «Ver» del Portal Asesor, PR #949 (v1.267.1, 2026-11-24)
- `.gitignore` — La revisión de bugs local del 03/11 y los originales de Equidad de Edwin quedan fuera de git, PR #951 (solo `.gitignore`, 2026-11-24)
- Arranque del 25/11 — Lectura de la corrida de Wolkvox de las 00:05 (6/6 módulos bien, réplica = real), #950 al día con main y pendientes al día (solo docs, 2026-11-25)
- «Ver como» en el celular: barra de 2 líneas pegada abajo (178 → 58 px a 375 px) y una sola fila en tablet, PR #952 (v1.267.2, 2026-11-25)
- Prueba de punta a punta de la corrida de Wolkvox del 01/12 a las 00:05 (cambio de mes): noviembre completo en la réplica y el real, nada de diciembre (solo pruebas, 2026-11-25)
- Accesibilidad: tabla del Historial con teclado, tarjeta «Sugerencias / Tickets» y fuera `openInventario()`, PR #955 (v1.267.3, 2026-11-25)
- Historial ligero: no se descarga al entrar; las 1.000 más recientes (la más nueva arriba) con el total y filtros por tipo y fecha en el servidor, PR #956 (v1.267.4, 2026-11-25)
- Equidad profesionales con el estilo de la plataforma (pedido de Edwin), PR #957 (v1.268.0, 2026-11-25)
- Equidad profesionales visible para la cuenta cliente de ORLANT (OK de Edwin), PR #950, opción activada y verificada en producción (v1.269.0, 2026-11-25)
- Gestión STA de ORLANT (pedidos de Edwin del 25/11): «Actualizar estado» (Numero Autorizacion + Estado), solo «En proceso» y «Sin contacto» se gestionan («Fuera de gestión» para el resto) y «Agendas por asesor» solo con agendas o citas (v1.270.0, 2026-11-25)
- Usuarios de Gerencia: «Acceso a clientes», sin Calidad forzada y sin el STA operativo (usuario de Jairo, pedido de Edwin) (v1.271.0, 2026-11-25)
- Inventario: la cédula del agente nuevo trae el nombre desde Talento humano (búsqueda exacta, solo ADMIN y SISTEMAS, con límite propio, sin la cédula en logs ni Historial) (v1.272.0, 2026-11-25)
- Equidad profesionales por mes: carga por base y mes (cuadrícula del Centro de cargas), filtro «Mes» en el dashboard (último mes por defecto) y migración de lo ya cargado a su mes (v1.273.0, 2026-11-26)
- Gestión STA: «Cambios de estado» con quién lo hizo, filtro «Mes» (mes actual por defecto) y «Cargar histórico (con gestión)» con revisión previa (v1.274.0, 2026-11-26)
- Gestión STA: en el histórico, la gestión de un caso «En proceso» o «Sin contacto» con codificación cuenta (gráficas, Gestionados, productividad) y el caso queda disponible (v1.275.0, 2026-11-25)
- Gestión STA: «Cargar histórico» acepta archivos grandes (hasta 8 MB, como la carga de la base); septiembre daba «Cuerpo demasiado grande» (v1.275.1, 2026-11-25)
- Cierre del 25/11 en la tarde — histórico del STA cargado en producción (6.770 casos), #959–#965 en producción y pendientes al día (solo docs, 2026-11-25)
- Gestión STA: «Gestionados» y «Mi efectividad» de la asesora suman sus gestiones del histórico que cuentan (v1.276.0, 2026-11-25)
- Fase STA14 — Gestión STA (pedido de Edwin, 27/11): agendas por entidad y por servicio con un solo número («N agendas», el de las citas), recuadros sin «Agendas (efectivas)» ni «Fuera de gestión» («Citas agendadas» → «Agendas») y sin las gráficas por fecha de ingreso, autorización y expiración (v1.286.0, 2026-11-27)
- Fase STA15 — Gestión STA (pedido de Edwin, 27/11): «Agendas por asesor» con un solo número («N agendas», el de las citas) y «Gestiones por día» solo con la línea de gestiones (v1.287.0, 2026-11-27)
- Fase M3 — Malla de la asesora («Mi malla»): Horario | Pausa 1 | Almuerzo | Pausa 2 en columnas; en el celular, una pausa por línea (v1.288.0, 2026-11-27)
- Fase EQ6 — Centro de cargas de ORLANT: cuadrito «Equidad profesionales» al lado del de Calidad; la sección de Equidad sale solo al abrirlo (v1.291.0, 2026-11-27, #986)
- Fase INV1 — Inventario de sistemas con la apariencia del HTML de Edwin: siempre oscuro (solo su ventana), panel sin dados de baja, menú plegable con pasos, contadores y usuario, «Volver», botones laterales «Menú»/«Inicio» y botón flotante «Inventario» (v1.292.0, 2026-11-27, #982)
- Fase INV2 — Inventario: todos los campos obligatorios al registrar y editar (precio para los propios, renta para los de un proveedor) y «Se asigna a agentes» por tipo en «Nueva tecnología» (v1.293.0, 2026-11-27, #984)
- Fase INV4 — Inventario (parte 4, HTML de Edwin): actas «Por completar» → «Por firmar» → «Firmada»; completar (fecha, quién entrega o recibe por Sistemas, técnico, observaciones) y generar el PDF (v1.294.0, 2026-11-27, #988)
- Fase INV6 — Inventario (parte 6, HTML de Edwin): copia de seguridad en .json (solo descargar) y estados que se pueden renombrar (sin agregar ni quitar) (v1.295.0, 2026-11-27, #989)
- Fase INV5 — Inventario (parte 5, HTML de Edwin, completa): hojas imprimibles: ficha de cada elemento y «Agentes y equipos asignados» (Excel y PDF); sin armado de equipos ni componentes por decisión de Edwin (27/11: cada elemento por separado, sin «equipo de mesa») (v1.296.0, 2026-11-27, #990)
- Fase INV3 — Inventario (parte 3, HTML de Edwin): agentes desde las personas activas de Gestión humana, estado de Gestión humana de cada agente, a un retirado no se le entrega nada y entrega de varios elementos con una sola acta (v1.297.0, 2026-11-27)
- Fase W10 — Borrar la réplica oculta «MOBILIZE PRUEBAS API» (migración destructiva con respaldo, todo o nada y control del MOBILIZE real); panel de Wolkvox de MOBILIZE pasa al real (v1.298.0, 2026-11-27, PR #978, «OK borrar» del usuario; en producción 27/11: réplica borrada, MOBILIZE real igual)
- Fase CM1 — Calidad › Carga masiva: elegir la plantilla con la que se califica el archivo (campañas con varias, como las dos sedes de Hospital La María); «Confirmación de datos» en la Sede 33 (v1.299.0, 2026-11-27)
- Fase CM2 — Calidad: 6 campañas nuevas de Edwin (Clínica Bivett, los 2 consultorios, Infondo, Sascha Fitness, Cartera; ocultas, solo administrador), la carga masiva lee sus encabezados y la «Codificación», canal «Correo» (v1.300.0, 2026-11-27); en producción: 6 plantillas, 11 cuentas y 303 monitoreos cargados; codificación de HLM completada
- Fase 309 — Revisión de seguridad: el cliente ya no recibe el nombre de los líderes en `GET /metas`; resto en `docs/revision-seguridad-2026-11-09.md` (v1.154.1, 2026-11-10)
- Fase 308 — Revisión antes de la reunión con clientes y pendientes del supervisor (solo docs, 2026-11-10)
- Fase 307 — Calidad para que los líderes evalúen: ORLANT conserva su Calidad y suma «Resultado de los monitoreos» al final; Aurora ya lo tenía (se muestra con el primer monitoreo) (v1.154.0, 2026-11-10)
- Fase 306 — Aurora: pestañas «Inasistencia» (% por especialidad) y «Encuestas» (por entidad y por fecha), cada una con su carga; Errores siempre de última (v1.153.0, 2026-11-10; el pedido la llamó «Fase 303»)
- Fase 305 — Filtros por campaña (ya no se cruzan), nombres completos en Agendas, Errores al final en Aurora, botones resaltados en Mobilize (v1.152.0, 2026-11-10)
- Fase 304 — Aurora › Agendas: base bajo los filtros, botones resaltados, gráfica 2 de línea de mayor a menor, cada gráfica con sus botones, paleta azul (v1.151.0, 2026-11-10)
- Fase 303 — «Agendas (3 bases)» también en Cargar datos y Centro de cargas (antes «Agendas por usuaria») (v1.150.1, 2026-11-10)
- Fase 302 — «Agendas» de Aurora con las 3 bases reales: filtros, botones de base y 2 gráficas (línea por mes, ranking top 10) (v1.150.0, 2026-11-10)
- Fase 301 — Agendas por usuaria de Aurora lista para 3 bases: lectura por nombre de encabezado (mapa con sinónimos), unión con la base de origen, errores por archivo (v1.149.0, 2026-11-10)
- Fase 300 — Total tráfico tercera en Aurora/HLM; ORLANT con la misma gráfica de líneas y Total tráfico tercera (v1.148.0, 2026-11-10)
- Fase 299 — El SUPERVISOR carga los datos de sus campañas (por rol + acceso), también SURA: bases, metas y códigos (v1.147.0, 2026-11-09)
- Fase 298 — Tipificación: «Skill N (nombre pendiente)» para los skills sin nombre (Aurora 4166/4169) (v1.146.1, 2026-11-09)
- Fase 297 — Aurora y HLM: Total tráfico y salida en líneas (variación mes a mes) y nuevo orden de pestañas, pedido del supervisor (v1.146.0, 2026-11-09)
- Fase 296 — «Información pendiente» para el cliente en vez de la instrucción interna; meses de tráfico que faltan (HLM sep/oct) (v1.145.0, 2026-11-09)
- Fase 295 — Contraseña temporal retirada de la bitácora + prueba que impide repetirlo; rotarla desde Usuarios (solo docs + prueba, 2026-11-09)
- Fase 294 — Caché de opciones precalentada al arrancar: ORLANT abre en 0,8 s tras el deploy (antes 4,2 s) (v1.144.8, 2026-11-07)
- Fase 293 — SURA › Agentes sin desplazamiento lateral a 375 px (v1.144.7, 2026-11-07)
- Fase 292 — Fechas de creación en hora de Colombia: Usuarios, Historial y Errores, sin cambiar lo guardado (v1.144.6, 2026-11-07)
- Fase 291 — Al guardar un SUPERVISOR se apaga «Puede cargar datos» general (v1.144.5, 2026-11-07)
- Fase 290 — Calidad: «Ninguno» en el filtro Mes = Todos (v1.144.4, 2026-11-07)
- Fase 289 — Porcentajes de Tipificación en formato colombiano (v1.144.3, 2026-11-07)
- Fase 288 — Las fechas no se rechazan como dato de paciente; el aviso dice qué número (v1.144.2, 2026-11-07)
- Fase 287 — Privacidad de Calidad para la cuenta del cliente; Aurora y HLM sin nombres de asesor (v1.144.1, 2026-11-07)
- Revisión de bugs del 07/11 antes de la entrega de Aurora y HLM (`docs/revision-bugs-2026-11-07.md`, solo docs, 2026-11-07)
- Fase 286 — Clínica Aurora › Errores: un solo «Guardar» (error y plan de acción juntos), «Errores del mes» en sub-pestaña con scroll y la pestaña que se actualiza sola (v1.144.0, 2026-11-07)
- Fase 285 — Logo de Clínica Aurora en su encabezado (blanco, sin la línea de abajo); migración de las 2 cuentas SUPERVISOR al perfil nuevo (v1.143.0, 2026-11-06)
- Fase 284 — Clínica Aurora: pestaña «Errores» (errores de agendamiento por mes, plan de acción y errores por asesora; la registran el supervisor y el administrador) (v1.142.0, 2026-11-06)
- Fase 283 — Perfil propio del SUPERVISOR: «Clientes que supervisa», carga de bases y tableros solo de sus clientes; simulación de la migración de las 2 cuentas (v1.141.0, 2026-11-06)
- Fase 282 — «Nuevo dashboard» sin SURA ni clientes con tablero propio (v1.140.4, 2026-11-06)
- Fase 281 — SURA listo (no «Próximamente») en el Portal Supervisor, con la misma regla en todos los portales; nombre completo de la cuenta de Edwin (v1.140.3, 2026-11-06)
- Fase 280 — Usuarios: aviso exacto al crear un usuario (regla de 3 a 32 sin cambio) y docs/usuarios.md con la regla de Edwin para usuarios de cliente (v1.140.2, 2026-11-06)
- Fase 279 — Mobilize › Calidad › Diccionario como el del HTML de Edwin, con la plantilla principal de 14 ítems (v1.140.1, 2026-11-06)
- Fase 278 — Aurora › Llamadas y WhatsApp de salida solo con el total; WhatsApp de salida con 0, 4062 y 4063 (v1.140.0, 2026-11-06)
- Fase 277 — Aurora › Tipificación sin filtro Línea ni tarjetas General / 3P (v1.139.0, 2026-11-06)
- Fase 276 — Mobilize › Flujo por hora sin el lienzo vacío (lista única de paneles propios) y revisión de las plantillas de Mobilize (v1.138.1, 2026-11-06)
- Fase 275 — Aurora: nombres de los skills de WhatsApp (4019, 4062, 4063) en el filtro Cola de Tipificación, solo el texto (v1.138.0, 2026-11-06)
- Fase 274 — Calidad de Mobilize, Aurora y HLM como «Resultados del equipo» del HTML de Edwin (v1.137.0, 2026-11-06)
- Fase 273 — SURA sin el destello de «Cargar información» al abrir; indicador «Cargando el tablero…» en SURA y en los tableros de cliente (v1.136.2, 2026-11-06)
- Fase 272 — WhatsApp › Nivel de servicio de Aurora y HLM igual que ORLANT (sin la gráfica mensual tipo llamadas) y bitácora de la tanda del 06/11 (v1.136.1, 2026-11-06)
- Fase 271 — Botones «Marcar todo» / «Ninguno» en MESES, Agendas por usuaria y el formulario de usuario (v1.136.0, 2026-11-06)
- Fase 270 — Calificar: el Asesor se elige de la lista de usuarios ASESOR de la campaña (v1.135.0, 2026-11-05)
- Fase 269 — Calidad de Mobilize, Aurora y HLM solo con «Resultado de los monitoreos» (v1.134.0, 2026-11-05)
- Fase 268 — Ejes con punto de miles y Agendas por usuaria con un solo mes en barras (v1.133.2, 2026-11-05)
- Fase 267 — Revisión de Aurora y HLM antes de la entrega (solo lectura) y Tipificación más rápida: un pedido por mitad, solo meses al abrir (v1.133.1, 2026-11-05)
- Fase 266 — Recarga autorizada de OCTUBRE.xls en Aurora con la forma de la Fase 265 y bitácora (solo docs, 2026-11-05)
- Fase 265 — Aurora › Agendas por usuaria con 3 vistas (por mes, por especialidad, por asesor) y filtros por fecha de solicitud y fecha de cita (v1.133.0, 2026-11-05)
- Fase 264 — Plantillas de Calidad de Aurora y HLM importadas en producción (escrituras autorizadas) y bitácora (solo docs, 2026-11-05)
- Fase 263 — Gráfica de Abandono: la línea del % en su propia franja, sin montarse sobre las etiquetas de las barras (v1.132.1, 2026-11-05)
- Fase 262 — Calidad de Aurora y HLM: pestaña Calidad que se destapa con monitoreos, «Resultado de los monitoreos» y asesores de esas campañas (v1.132.0, 2026-11-05)
- Fase 260 — Agendas por usuaria: fechas del .xls real como fecha de Excel (Date) en la carga (v1.131.1, 2026-11-05)
- Fase 259 — Clínica Aurora: «Agendas por usuaria» desde el reporte de citas de la clínica (agregado en el navegador, sin datos de pacientes) y Admin › «Usuarios del sistema → asesora» (v1.131.0, 2026-11-05)
- SURA Televentas: el fondo de los cuadros cubre toda la pantalla; pendientes de HLM al día (v1.370.2, 2026-12-17).
- Hospital La María: la pestaña Calidad también en cada sede, filtrada por la plantilla, sin mover datos (v1.371.0, 2026-12-17).
- Talento humano: «Fichas incompletas» revisa lo mismo que exige la ficha para guardar, y dice qué falta (v1.371.1, 2026-12-17).
- ORLANT: la primera apertura después de un deploy carga del disco el tablero ya armado (v1.371.2, 2026-12-17).
- ORLANT 1.371.2 medido justo después de un deploy: primera apertura de 10,0 s a 0,7 s, meta de 2 s cumplida (solo docs, 2026-12-17).
- Talento humano: «Importar Excel» en Empleados, con vista previa (nuevos, ya existen, rechazados) y sin tocar una ficha que no se marque (v1.372.0, 2026-12-17).
- Respaldos: copia mensual (día 1) en `db-backups-mensual/` y retención de 90 días / 24 meses; el permiso y la regla los pone el usuario (v1.373.0, 2026-12-17).
- SGSI, hallazgos bajos S8 (primera etapa: CSP sin `<script>` en línea ajenos) y D12 (better-sqlite3 compilado en la imagen) (v1.373.1, 2026-12-17).
- Ensayo de restauración del respaldo (`scripts/respaldos/`) y procedimiento de emergencia `docs/restaurar-respaldo.md` (sin cambios en la app, 2026-12-17).
- SGSI, hallazgos bajos D10 (retirados 2 workflows de un solo uso) y D14 (Dependabot semanal y `npm audit` en los PR) (sin cambios en la app, 2026-12-17).
- Auditoría del 17/12, Usuarios: «Cambiar contraseña» abre vacío y el menú de la fila se abre hacia arriba si no cabe (v1.373.2, 2026-12-17).
- Auditoría del 17/12, SURA: una meta rechazada no bloquea las demás, y un Excel sin registros no reemplaza un mes con datos (v1.373.3, 2026-12-17).
- Auditoría del 17/12, Aurora real: la corrida de las 7:00 ya no borra la Tipificación de WhatsApp del día anterior al que carga; falta volver a traer diciembre (con OK del usuario) (v1.373.4, 2026-12-17).
- Auditoría del 17/12: Escape cierra las listas de la pestaña Calidad; los datos de `skill_1` del WhatsApp de Aurora se guardan día por día, sin borrar el resto del mes (v1.373.5, 2026-12-17).
- Aurora real: `tipificacion_whatsapp`, «Ejecutar ahora» que solo trae la Tipificación de WhatsApp (1 consulta), para recuperar diciembre con el OK del usuario (v1.373.6, 2026-12-17).
- Talento humano: Indicadores de impacto desde las fichas y la base demográfica; 🌱 solo para lo que falta (v1.374.0, 2026-12-18).
- Gestión STA, asesor: filtro por mes en «Gestionados», abre en el mes actual (v1.375.0, 2026-12-18).
- Auditoría de funcionamiento, cierre: tiempos mm:ss sin «1:60» y lo pendiente de las 5 áreas en `docs/pendientes.md` (v1.375.1, 2026-12-18).
- Calidad (ticket #7): quien calificó edita solo los suyos, hasta 10 al mes, con contador y antes → después en el Historial (v1.376.0, 2026-12-18).
- Inicio: sin la tarjeta «ORLANT · Tablero nuevo», reversible (v1.376.1, 2026-12-18).
- Malla: meta de la semana menos 7,5 h por festivo, total solo con lo programado y festivo trabajado = 7,5 h sin almuerzo (v1.377.0, 2026-12-18).
- Calidad: supervisor (Supervisa) y Calidad (sus campañas) ven todos los monitoreos, solo lectura; resumen por mes y evaluador (v1.378.0, 2026-12-18).
- Aurora › Errores: el cliente ve «Asesor N» e «InConexión», sin nombres (auditoría #1, v1.378.1, 2026-12-18).
- Aurora › Errores: la asesora tiene que ser de la lista del formulario (auditoría #12, v1.378.2, 2026-12-18).
- Réplica retirada de Aurora: sus rutas de datos quedan cerradas también para el administrador (auditoría #11, v1.378.3, 2026-12-18).
- ORLANT nuevo › «Servicio Inbound»: aproximados por tipificación; contención y recontacto «Pendiente»; recontacto en 24 h calculado solo con conteos (v1.379.0, 2026-12-18).
- ORLANT nuevo › «Servicio Inbound» con la definición de Jhojan: IVR desde diagram_1 (solo conteos), contención y recontacto «No aplica», mal enrutadas «No disponible»; recontacto apagado (v1.380.0, 2026-12-18).
- ORLANT nuevo › «Servicio Inbound»: redacción de la nota de la tasa de transferencia (v1.380.1, 2026-12-18).
- MOBILIZE › Encuesta: sin la cuenta «Pruebas», filtrada al leer, sin borrar filas (auditoría #4, v1.380.4, 2026-12-21).
- ORLANT real: botón «Wolkvox» para el administrador, sin «Ejecutar ahora» ni skill_7 (auditoría #2, v1.381.0, 2026-12-21).
- IVR del ORLANT real: backfill de diciembre (20 consultas de diagram_1); abandono en IVR en 0 % por un valor de `result` sin reconocer, pendiente de Jhojan (solo docs, 2026-12-21).
- SGSI D12 y S8 segunda etapa: better-sqlite3 13; CSP estricta en modo informe y sin manejadores en línea (v1.381.1 a v1.382.2, 2026-12-21).
- ORLANT, Equidad profesionales: botón «Total» (v1.383.0, 2026-12-21).
- ORLANT nuevo › Agendas: filtro por mes (v1.384.0, 2026-12-21).
- ORLANT nuevo › Servicio Inbound con gráficas, uso del menú en % y filtros (v1.385.0, 2026-12-21).
- Acciones: change y submit dentro de un Shadow DOM (v1.385.1, 2026-12-21).
- ORLANT nuevo › STA con el diseño del tablero y desglose por servicio (v1.386.0, 2026-12-21).
- SGSI S8: CSP estricta obligatoria, con interruptor de reversión (v1.387.0, 2026-12-21).
- SGSI: S9, D10, D12, D14 y D15 comprobados; plan de las campañas nuevas por API (solo docs, 2026-12-21).
- Infondo y Clínica Bivett: panel de Wolkvox, y carga por API apagada (v1.388.0 y v1.390.0, 2026-12-21).
- Tablero del ORLANT nuevo por ficha de campaña (v1.388.1, 2026-12-21).
- WhatsApp de los días sin llamadas en ORLANT y Aurora, con diciembre recuperado; «Consultado: … sin datos nuevos» (v1.389.0, 2026-12-21).
- Infondo y Clínica Bivett encendidas, con histórico desde julio (v1.391.0, 2026-12-21).
- Docker: base de Node reconstruida, 18 altas a 0 (v1.391.1, 2026-12-21).
- ORLANT nuevo: abandono en IVR y enrutamiento con la definición de Jhojan (v1.391.2, 2026-12-21).
- CI: escaneo de la imagen de Docker, solo avisa (sin cambios en la app, 2026-12-21).
- ORLANT nuevo: PULSE fuera del abandono en IVR y WhatsApp de 3P fuera del enrutamiento (v1.391.3, 2026-12-21).
- Consultorio Dr. Julián Molano: panel de Wolkvox, sin destino (v1.392.0, 2026-12-21).
- Infondo y Clínica Bivett: tablero básico de llamadas de entrada, por día y por mes (v1.393.0, 2026-12-21).
- Consultorio Dr. Julián Molano: primera conexión y destino por API, apagado (v1.394.0, 2026-12-21).
- STA: el mensaje de la carga dice cuándo y con qué archivo se retiraron los que no entran (v1.394.1, 2026-12-21).
- STA: una carga reactiva las autorizaciones retiradas que trae, y se puede revertir (v1.395.0, 2026-12-22).
- ORLANT: Inasistencia, en la ventana «STA, Inasistencia y Ordenamiento 3P» (v1.396.0, 2026-12-22).
- ORLANT: Ordenamiento 3P, en la misma ventana (v1.397.0, 2026-12-22).
- ORLANT: Gestión correo, registro de correos por asesora con campos configurables (v1.398.0, 2026-12-22).
- ORLANT: lo que ve el cliente de Inasistencia, Ordenamiento 3P y Gestión correo, solo totales (v1.399.0, 2026-12-22).
- Tableros de siempre: los 11 fallos de la revisión visual y dos mejoras en el teléfono (v1.400.0, 2026-12-22).
- STA, Inasistencia y 3P: gráficas por día hábil, tope de 100 %, «Ver gestiones» y «Descripción CUPS» (v1.401.0, 2026-12-22).
- Malla: el festivo de la Virgen de Chiquinquirá, 13/07/2026 y 12/07/2027 (v1.401.1, 2026-12-22).
- Talento humano: ese mismo festivo en las vacaciones (v1.401.2, 2026-12-22).
- Clínica Aurora: las llamadas al estilo del ORLANT nuevo, en piloto y solo para el administrador (v1.403.0, 2026-12-22).
- ORLANT nuevo › STA: los botones de cada servicio, en su misma línea (v1.403.1, 2026-12-22).
- Malla de turnos: «Equipo Sistemas», por cuenta y no por rol (v1.404.0, 2026-12-23).
- Clínica Aurora: WhatsApp y la salida al estilo del ORLANT nuevo, en piloto y solo para el administrador (v1.405.0, 2026-12-23).
- ORLANT nuevo: STA, Inasistencia, Ordenamiento 3P y Gestión correo, cada uno en su entrada del menú (v1.406.0, 2026-12-23).
- Clínica Aurora: Agendas e Inasistencia al estilo del ORLANT nuevo, en piloto y solo para el administrador (v1.407.0, 2026-12-23).
- Clínica Aurora: Total tráfico, Tipificación, Encuestas y Calidad al estilo del ORLANT nuevo, en piloto y solo para el administrador (v1.408.0, 2026-12-23).
- Clínica Aurora: Errores, Gestión líneas internas, Exportar y «Ver datos» al estilo del ORLANT nuevo, en piloto y solo para el administrador (v1.409.0, 2026-12-23).
- Textos de pantalla con sus tildes; pendientes rehechos en tablas; plan de Hospital La María al estilo del ORLANT nuevo (v1.409.1, 2026-12-23).
- Inventario Sistemas: el código lo pone el servidor, por rangos, con carga masiva de Excel (v1.410.0, 2026-12-23).
- Hospital La María al estilo del ORLANT nuevo: un tablero por sede, en piloto y solo para el administrador; WhatsApp y salida, pendientes de definir (v1.411.0, 2026-12-23).
- ORLANT: «STA y gestiones proactivas», un solo módulo y una sola entrada del ORLANT nuevo con cuatro pestañas; Gestión correo es la cuarta (v1.412.0, 2026-12-23).
- ORLANT: el buscador de casos de «Gestionados» va solo y busca en todas las bandejas; Inasistencia y 3P quedan con lo mismo que la STA (v1.413.0, 2026-12-23).
- ORLANT nuevo: «Ver gestiones» con el N.º de autorización, también para el cliente (cinco datos y un interruptor), y en Inasistencia y 3P (v1.414.0, 2026-12-23).
- STA, Inasistencia y 3P: una gestión por caso y mes, la última (v1.415.0, 2026-12-23).
- Inventario Sistemas: el código depende del propietario (el alquilado lleva el del proveedor) y varios elementos a una persona en una sola acta (v1.416.0, 2026-12-23).
- Clínica Aurora: Confirmaciones y Recordaciones cuentan solo como salida, y «PRUEBA» sale de la Tipificación, en los dos tableros (v1.417.0, 2026-12-23).
- Inventario Sistemas, revisión a fondo: unos 30 arreglos en buscador, filtros, Panel, Excel, actas, copias y celular (v1.418.0, 2026-12-24).
- Inventario Sistemas: el número de un acta eliminada no se reutiliza, campañas «Flamingo» y «Practicantes», y la tarjeta «Agentes» y la RAM corregidas (v1.419.0, 2026-12-24).
- MOBILIZE nuevo, parte 1 de 3: llamadas, Eficacia, Solución en primer contacto y Calidad, en piloto y solo para el administrador (v1.420.0, 2026-12-24).
- STA de ORLANT: corregir números de autorización que entraron sin los ceros de adelante; construido, sin aplicar (v1.421.0, 2026-12-24).
- Una cuenta de Sistemas ve los tableros de los clientes que se le marquen, solo para consultar (v1.422.0, 2026-12-24).
- Inventario Sistemas: soportes de cada equipo, la ficha de entrega o de devolución y otros archivos (v1.423.0, 2026-12-24).
- Hospital La María nuevo: revisión completa contra su tablero de siempre; los controles de Inbound, Outbound y Calidad, de 44 px en el celular y la tableta, y el foco del teclado al abrir un indicador (v1.432.0, 2026-12-24).
- Clínica Aurora nuevo: listo para abrirse a la clínica, sin nombres de asesores, y con lo que vería el rol Calidad; sigue solo para el administrador (v1.431.0, 2026-12-24).
- MOBILIZE nuevo, parte 2 de 3: Llamadas únicas, Tráfico Outbound y Flujo por hora, en piloto y solo para el administrador (v1.429.0, 2026-12-24).
- MOBILIZE nuevo, parte 3 de 3: Tipificación y Encuesta, en piloto y solo para el administrador (v1.430.0, 2026-12-24).
- Inventario Sistemas: revisión de los soportes, y se puede usar con el teclado y con lector de pantalla (v1.428.0, 2026-12-24).
- Las cuentas de Sistemas no reciben las observaciones de Calidad ni las de «Errores» de Clínica Aurora (v1.427.0, 2026-12-24).
- STA de ORLANT: la carga reconoce el mismo número con o sin los ceros de adelante y rechaza el que Excel redondeó (v1.424.0, 2026-12-24).
- Administración › Usuarios: abrir una cuenta REPORTES ya no le quita «cargar datos» a la siguiente que se edite (v1.423.1, 2026-12-24).
- Calidad: la carga masiva cumple las mismas reglas que editar un monitoreo, y dice qué filas no guardó (v1.425.0, 2026-12-28).
- STA, Inasistencia y Ordenamiento 3P: resumen antes de guardar una base, sin casos repetidos (v1.426.0, 2026-12-28).
- Permisos: ocho ajustes; Gerencia y Auxiliar administrativo leen los textos con los números tapados, y la contraseña en «Editar usuario» pide su permiso (v1.432.1, 2026-12-28).
- El ID de una llamada, según quién lo lee: sin el celular ni la cédula para Sistemas, y sin el correo de Sascha para Gerencia y Auxiliar administrativo (v1.432.2, 2026-12-28).
- Pendientes en tres grupos (Edwin, otra persona y lo que ya se puede hacer) y los tableros nuevos comparados con los de siempre en producción (solo documentos, 2026-12-28).
- Mantenimiento: AWS SDK 3.1194 (#1330) y la acción de AWS de los flujos, 6.3.3 (#1329) (v1.432.3, 2026-12-28).
- La prueba de versiones mínimas acepta una más nueva de la misma mayor, para que los PR de Dependabot no salgan en rojo (62) (sin cambios en la app, 2026-12-28).
- Ensayo de restauración dentro de AWS, sin bajar el respaldo a un computador, y los chats que cierran al día siguiente, medidos (22) (solo guion de ensayo y documentos, 2026-12-28).
- Infondo y Clínica Bivett: «Detalle por día» como tarjeta, Tipificación con la entrada y la salida por separado, y la salida ya se guarda; Hospital La María nuevo, en pausa (v1.433.0, 2026-12-28).
- ORLANT nuevo, Servicio Inbound: el uso del menú, por línea y por opción, son dos tarjetas que se abren al pulsarlas (v1.434.0, 2026-12-28).
- ORLANT y Clínica Aurora: los chats que se abren un día y se cierran otro se suman a su día (22) (v1.436.0, 2026-12-28).
- ORLANT y Clínica Aurora: los chats de diciembre y del 30/11, recuperados (22) (solo datos y documentos, 2026-12-29).
- Inventario Sistemas: el teclado, el mouse y el sistema operativo salen de «Torre / Todo en uno» (v1.436.1, 2026-12-28).
- Infondo y Clínica Bivett: Exportar, «Ver datos», variación, mes parcial y sin la codificación «PRUEBA» (v1.437.0, 2026-12-28).
- Clínica Aurora nuevo: revisión de todos los filtros; manda lo último que se elige, «Todos» en Año, la salida con los meses elegidos y las metas al abrir (v1.434.1, 2026-12-28).
- Inventario Sistemas: «Torre / Todo en uno» en un solo registro y aviso de serial repetido (v1.435.0, 2026-12-28).
- Tableros nuevos de ORLANT, MOBILIZE, Infondo y Clínica Bivett: «Desde» y «Hasta» ya no se cruzan con el mes elegido (v1.435.1, 2026-12-28).
- Clínica Aurora nuevo, Tipificación: «Entrada o salida» va de primero y la lista de skills la sigue (v1.437.1, 2026-12-28).
- Cargar datos: cada módulo dice si se carga solo o a mano, hasta qué día hay datos y si la última consulta falló; sin hablar de un día que no se ha preguntado (v1.438.0 y v1.438.1, 2026-12-28 y 29).
- STA: movimientos entre asesoras, revisar antes de eliminar una carga, elegir al subir una base y qué cuenta «No contesta» (v1.439.0, 2026-12-29).
- MOBILIZE nuevo, Tipificación: «Entrada o salida» va de primero y la lista de skills la sigue (v1.439.1, 2026-12-29).
- Clínica Aurora nuevo: los textos del Tráfico Outbound dicen qué cuenta cada cifra (v1.439.2, 2026-12-29).
- Cambio de año: Agendas de ORLANT y el estado de Cargar datos en enero (v1.439.3, 2026-12-29).
- Cargar datos avisa de las colas nuevas de Wolkvox que ningún tablero muestra (v1.440.0, 2026-12-29).
- STA: dónde están hoy los casos de cada codificación y filtro «Última codificación» (v1.441.0, 2026-12-29).
- ORLANT: la cola «Particulares 3P» y los «LIBRE» de julio como Vestibular y Tinnitus (v1.442.0, 2026-12-29).
- ORLANT: traer de Wolkvox el Tráfico y el Nivel de servicio de julio de Vestibular y Tinnitus (v1.442.1, 2026-12-29).
- STA: unir los casos repetidos y cambiar la entidad de un caso (v1.443.0, 2026-12-29).
- Inventario Sistemas: la tarjeta «Equipos asignados» cuenta equipos completos (v1.444.0, 2026-12-29).
- Infondo: su logo en el tablero (v1.445.0, 2026-12-29).
- Inventario Sistemas: elegir si el acta se descarga al entregar o recibir (v1.447.0, 2026-12-29).
- Notificaciones: campana y sonido (v1.448.0, 2026-12-30).
- Inventario Sistemas: una sola acta con todo lo de una persona (v1.449.0, 2026-12-30).
- Inventario Sistemas: «Cambiar» un elemento en un solo paso, con una sola acta (v1.450.0, 2026-12-30).
- Inventario Sistemas: los nombres largos salen completos en el PDF del acta (v1.450.1, 2026-12-30).
- Inventario Sistemas: Torre dice solo «Torre» y Todo en uno, solo «Todo en uno» (v1.450.2, 2026-12-30).
- SURA: Televentas con internet lento se usa casi de inmediato, con «Reintentar» si se corta (v1.450.3, 2026-12-30).
- Al cerrar sesión la página queda como recién abierta, en todos los módulos (v1.450.4, 2026-12-30).
- Tickets: pedir soporte a Sistemas, con prioridad automática, bandeja, foto y a nombre de un compañero (v1.451.0, 2026-12-30).
- Soporte: el cupo de la foto se aparta antes de subirla (v1.451.1, 2026-12-31).
- Inventario Sistemas: Sistemas confirma qué usuario de SinCo es de cada persona (v1.452.0, 2026-12-31).
- Inventario Sistemas: el formulario de Torre ya no pide el serial de la pantalla; lo guardado y los Excel de antes se conservan (v1.452.1, 2026-12-31).
- Tickets, Soporte: tablero de Sistemas por mes y por falla, y fallas más exactas (v1.453.0, 2026-12-31).
- «Recargar ahora» conserva la sesión, con su misma hora de vencimiento (v1.453.1, 2026-12-31).
- MOBILIZE: un mes que empieza sin llamadas ya no sale como falla en Cargar datos (v1.453.2, 2026-12-31).
- Inventario Sistemas: firmar las actas dentro de SinCo, con código QR (v1.454.0, 2026-12-31).
