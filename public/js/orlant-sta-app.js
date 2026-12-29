// orlant-sta-app.js — Fase STA: «Gestión STA» de ORLANT (HTML de Edwin dentro de la plataforma).
// GENERADO por scripts/orlant/generar-sta.js desde docs/orlant/sta/Gestion_STA.html: no editar a mano.
// Cambios respecto al HTML, y nada más:
//   - sin SheetJS embebido (usa js/vendor/xlsx-0.20.3.full.min.js de la plataforma);
//   - corre dentro de un Shadow DOM (ROOT);
//   - lo que guardaba IndexedDB va a la API /api/orlant/sta (objeto API, orlant-sta.js); la vista
//     (supervisor, asesor o cliente: solo «Gráficas», de solo lectura) la decide el servidor;
//   - sin agregar/renombrar/eliminar ni cambiar de agente (son los ASESOR de ORLANT), sin respaldo,
//     restaurar ni borrar todo; «Descargar» el Excel de cada carga;
//   - los manejadores llaman a STAapp.<función> (un solo nombre global), en data-on…="…" (los atiende js/acciones.js:
//     la CSP no deja correr código en atributos).
/* eslint-disable */
var STA_MARKUP = "<div class=\"sta-app\">\n<!-- ================= AGENTE ================= -->\n<section id=\"vAgente\" class=\"hidden\">\n  <header class=\"top\">\n    <div><div class=\"tit\">Visual de agente</div><div class=\"sub\" id=\"agNombreTop\"></div></div>\n    <div class=\"esp\"></div>\n    <button class=\"btn ghost sm\" data-onclick=\"STAapp.salir()\">Salir</button>\n  </header>\n  <div id=\"agElegir\" class=\"hidden\">\n    <main><div class=\"card\" style=\"max-width:460px;margin:40px auto\">\n      <h3>¿Quién eres?</h3>\n      <div id=\"agElegirLista\"></div>\n    </div></main>\n  </div>\n  <div id=\"agPanel\" class=\"hidden\">\n    <nav class=\"tabs\">\n      <button data-t=\"bandeja\" class=\"act\" data-onclick=\"STAapp.tabAgente('bandeja')\">Mi bandeja<span class=\"cnt\" id=\"cntBandeja\">0</span></button>\n      <button data-t=\"rellamadas\" data-onclick=\"STAapp.tabAgente('rellamadas')\">Volver a llamar<span class=\"cnt\" id=\"cntRell\">0</span></button>\n      <button data-t=\"gestionados\" data-onclick=\"STAapp.tabAgente('gestionados')\">Gestionados<span class=\"cnt\" id=\"cntGest\">0</span></button>\n    </nav>\n    <main>\n      <div id=\"tBandeja\">\n        <div class=\"fila\" style=\"margin-bottom:12px\">\n          <input class=\"inp\" id=\"agBuscar\" aria-label=\"Buscar en mi bandeja\" placeholder=\"Buscar por autorización, entidad, CUPS…\" style=\"width:340px\" data-oninput=\"STAapp.pintarBandeja()\">\n          <span class=\"muted\" id=\"agBuscarInfo\"></span>\n        </div>\n        <div id=\"agTabla\"></div>\n      </div>\n      <div id=\"tRellamadas\" class=\"hidden\"><div id=\"rellTabla\"></div></div>\n      <div id=\"tGestionados\" class=\"hidden\">\n        <div class=\"ag-gest\">\n          <div>\n            <div class=\"fila\" style=\"margin-bottom:10px\">\n              <input class=\"inp\" id=\"agGestBuscar\" aria-label=\"Buscar por número de autorización\" placeholder=\"Buscar por Numero Autorizacion\" style=\"width:300px\" data-oninput=\"STAapp.pintarGestionados()\">\n              <select class=\"inp\" id=\"agGestMes\" aria-label=\"Mes de las gestiones\" data-onchange=\"STAapp.pintarGestionados()\" style=\"width:auto\"></select>\n              <span class=\"muted\" id=\"agGestInfo\" style=\"font-size:13px\"></span>\n            </div>\n            <div id=\"agGestTabla\"></div>\n          </div>\n          <div id=\"agResumen\"></div>\n        </div>\n      </div>\n    </main>\n  </div>\n</section>\n\n<!-- ================= SUPERVISOR ================= -->\n<section id=\"vSupervisor\" class=\"hidden\">\n  <header class=\"top\">\n    <div><div class=\"tit\">Visual de supervisor</div><div class=\"sub\">Base, asignación y tipificaciones</div></div>\n    <div class=\"esp\"></div>\n    <button class=\"btn ghost sm\" data-onclick=\"STAapp.salir()\">Salir</button>\n  </header>\n  <nav class=\"tabs\">\n    <button data-t=\"base\" class=\"act\" data-onclick=\"STAapp.tabSup('base')\">Cargar base</button>\n    <button data-t=\"asignar\" data-onclick=\"STAapp.tabSup('asignar')\">Agentes y asignación</button>\n    <button data-t=\"graficas\" data-onclick=\"STAapp.tabSup('graficas')\">Gráficas</button>\n    <button data-t=\"gestionados\" data-onclick=\"STAapp.tabSup('gestionados')\">Gestionados</button>\n    <button data-t=\"tipis\" data-onclick=\"STAapp.tabSup('tipis')\">Tipificaciones</button>\n  </nav>\n  <main>\n    <!-- BASE -->\n    <div id=\"sBase\">\n      <div class=\"kpis\" id=\"kpisBase\"></div>\n      <div class=\"sta-cargas-dos\">\n      <div class=\"card sta-carga-base\">\n        <h3>Cargar base de datos</h3>\n        <p class=\"muted\" style=\"margin-top:0\">Puedes montar la base completa cada día. Los casos cuyo <b>Numero Autorizacion</b> ya exista no se vuelven a cargar. Si un caso estaba <b>retirado</b>, vuelve a la STA con los datos de esta carga y conserva su gestión.</p>\n        <div class=\"drop\" id=\"drop\" data-onclick=\"STAapp.abrirArchivo('archivo')\">\n          <b>Arrastra aquí el Excel</b> o haz clic para seleccionarlo<br><span class=\"muted\">.xlsx, .xls o .csv</span>\n        </div>\n        <div class=\"fila sta-plantilla\" style=\"margin-top:10px;align-items:center\"><span class=\"muted\" style=\"flex:1;min-width:200px\">¿Primera vez? Descarga la plantilla con las 8 columnas que pide la carga.</span><button class=\"btn sm\" type=\"button\" data-onclick=\"STAapp.descargarPlantilla()\">Descargar plantilla</button></div>\n        <input type=\"file\" id=\"archivo\" accept=\".xlsx,.xls,.csv\" class=\"hidden\">\n        <div id=\"cargaMsg\"></div>\n      </div>\n      <div class=\"card sta-act-estado\">\n        <h3>Actualizar estado</h3>\n        <p class=\"muted\" style=\"margin-top:0\">Excel con 2 columnas: <b>Numero Autorizacion</b> y <b>Estado</b>. Cambia el estado de los casos que ya están en la base; los que no existan se reportan y no se crean. Solo <b>En proceso</b> y <b>Sin contacto</b> se gestionan: con otro estado, el caso sale de asignados, pendientes y sin asignar.</p>\n        <div class=\"drop\" id=\"dropEst\" data-onclick=\"STAapp.abrirArchivo('archivoEst')\">\n          <b>Arrastra aquí el Excel</b> o haz clic para seleccionarlo<br><span class=\"muted\">.xlsx, .xls o .csv</span>\n        </div>\n        <div class=\"fila sta-plantilla\" style=\"margin-top:10px;align-items:center\"><span class=\"muted\" style=\"flex:1;min-width:200px\">Plantilla con las 2 columnas.</span><button class=\"btn sm\" type=\"button\" data-onclick=\"STAapp.descargarPlantillaEstado()\">Descargar plantilla</button></div>\n        <input type=\"file\" id=\"archivoEst\" accept=\".xlsx,.xls,.csv\" class=\"hidden\" aria-label=\"Archivo para actualizar estado\">\n        <div id=\"estadoMsg\"></div>\n      </div>\n      </div>\n      <div class=\"card sta-retirar hidden\" id=\"cardRetirar\">\n        <h3>Retirar autorizaciones</h3>\n        <p class=\"muted\" style=\"margin-top:0\">Excel con la columna <b>Numero Autorizacion</b>. Los casos retirados salen de toda la plataforma (disponibles, bandejas de las asesoras, Gestionados, gráficas, tablero del cliente y descargas). Si una carga nueva trae alguno, ese caso se reactiva. No se borra nada: «Devolver» los regresa tal como estaban. Primero se revisa sin cambiar nada; antes de retirar se hace un respaldo completo de la base.</p>\n        <div class=\"fila sta-retirar-opc\" style=\"align-items:flex-end;margin-bottom:10px\">\n          <label class=\"f\" style=\"flex:1;min-width:220px\">Motivo<input class=\"inp\" id=\"retMotivo\" maxlength=\"300\" placeholder=\"Por qué se retiran (queda en el registro)\"></label>\n          <label class=\"chk\" style=\"align-self:flex-end\"><input type=\"checkbox\" id=\"retConservar\" data-onchange=\"STAapp.cancelarRetiro(true)\"> Conservar los ya gestionados (con su codificación)</label>\n        </div>\n        <div class=\"drop\" id=\"dropRet\" data-onclick=\"STAapp.abrirArchivo('archivoRet')\">\n          <b>Arrastra aquí el Excel</b> o haz clic para seleccionarlo<br><span class=\"muted\">.xlsx, .xls o .csv · primero se revisa</span>\n        </div>\n        <input type=\"file\" id=\"archivoRet\" accept=\".xlsx,.xls,.csv\" class=\"hidden\" aria-label=\"Archivo con las autorizaciones a retirar\">\n        <div id=\"retMsg\" role=\"status\" aria-live=\"polite\"></div>\n        <div id=\"retLista\"></div>\n      </div>\n      <div class=\"card hidden\" id=\"cardCorregir\">\n        <h3>Corregir números de autorización</h3>\n        <p class=\"muted\" style=\"margin-top:0\">Para casos que entraron sin los ceros de adelante. Excel con una hoja llamada <b>Corregir</b>: en la columna A, el número guardado hoy; en la B, el número real, las dos como texto. Cambia solo el número: cada caso conserva sus gestiones, citas, asesora, fechas e historial. Si el número real ya es de otro caso, no se toca ninguno de los dos y se muestran aparte. Primero se revisa sin cambiar nada; antes de corregir se hace un respaldo completo de la base, y «Revertir» devuelve los números de antes.</p>\n        <label class=\"f\" style=\"margin-bottom:10px\">Motivo<input class=\"inp\" id=\"corMotivo\" maxlength=\"300\" placeholder=\"Por qué se corrigen (queda en el registro)\"></label>\n        <div class=\"drop\" id=\"dropCor\" data-onclick=\"STAapp.abrirArchivo('archivoCor')\">\n          <b>Arrastra aquí el Excel</b> o haz clic para seleccionarlo<br><span class=\"muted\">.xlsx o .xls, con la hoja «Corregir» · primero se revisa</span>\n        </div>\n        <input type=\"file\" id=\"archivoCor\" accept=\".xlsx,.xls\" class=\"hidden\" aria-label=\"Archivo con los números de autorización a corregir\">\n        <div id=\"corMsg\" role=\"status\" aria-live=\"polite\"></div>\n        <div id=\"corLista\"></div>\n        <h4 class=\"sta-sub\">Unir casos repetidos</h4>\n        <p class=\"muted\" style=\"margin:0 0 8px\">La misma autorización en dos casos, uno con los ceros de adelante y otro sin ellos. Se queda el que tiene los ceros, con las gestiones y las citas de los dos. El otro queda retirado con «Unido a …», y «Revertir» los deja como estaban.</p>\n        <div id=\"uniLista\"></div>\n        <div id=\"uniMsg\" role=\"status\" aria-live=\"polite\"></div>\n        <div id=\"uniHechas\"></div>\n        <h4 class=\"sta-sub\">Cambiar la entidad de un caso</h4>\n        <p class=\"muted\" style=\"margin:0 0 8px\">Para un caso que la base trajo con otra entidad. Cambia solo ese dato, y una carga no lo devuelve.</p>\n        <div class=\"fila sta-ent\">\n          <label class=\"f\">Número de autorización<input class=\"inp\" id=\"entNum\" maxlength=\"80\" autocomplete=\"off\"></label>\n          <label class=\"f\">Entidad correcta<select class=\"inp\" id=\"entSel\"></select></label>\n          <button type=\"button\" class=\"btn\" data-onclick=\"STAapp.revisarEntidad()\">Revisar</button>\n        </div>\n        <div id=\"entMsg\" role=\"status\" aria-live=\"polite\"></div>\n      </div>\n      <div class=\"card\">\n        <h3>Historial de cargas</h3>\n        <div class=\"fila sta-desc-bases\" style=\"align-items:flex-end;margin:0 0 12px\">\n          <label class=\"f\">Cargadas desde<input class=\"inp\" type=\"date\" id=\"dbDesde\"></label>\n          <label class=\"f\">Hasta<input class=\"inp\" type=\"date\" id=\"dbHasta\"></label>\n          <label class=\"f\">Servicio<select class=\"inp\" id=\"dbServ\"></select></label>\n          <button class=\"btn pri\" type=\"button\" style=\"align-self:flex-end\" data-onclick=\"STAapp.descargarBases()\">Descargar bases (Excel)</button>\n        </div>\n        <div id=\"histCargas\"></div>\n      </div>\n    </div>\n\n    <!-- ASIGNAR -->\n    <div id=\"sAsignar\" class=\"hidden\">\n      <div class=\"kpis\" id=\"kpisAsig\"></div>\n      <div class=\"asig\">\n        <div class=\"card\">\n          <h3>Agentes</h3>\n          <p class=\"muted\" style=\"margin-top:0;font-size:12px\">Los agentes son los usuarios ASESOR de ORLANT de la plataforma.</p>\n          <div class=\"ag-list\" id=\"agLista\"></div>\n        </div>\n        <div id=\"asigPanel\"></div>\n      </div>\n      <div class=\"card\" style=\"margin-top:16px\"><h3>Casos pendientes por agente</h3><p class=\"nota\" style=\"color:var(--muted);font-size:12px;margin:-6px 0 10px\">Da clic en un agente para ver su listado. Selecciona casos para devolverlos a disponibles o pasarlos a otro agente.</p><div id=\"pendTodos\"></div></div>\n    </div>\n\n    <!-- GRAFICAS -->\n    <div id=\"sGraficas\" class=\"hidden\">\n      <div class=\"card fila filtros-gr\">\n        <label class=\"f\">Agente<select class=\"inp\" id=\"grAg\" data-onchange=\"STAapp.pintarGraficas()\"></select></label>\n        <label class=\"f\">Entidad<select class=\"inp\" id=\"grEnt\" data-onchange=\"STAapp.pintarGraficas()\"></select></label>\n        <label class=\"f\">Servicio<select class=\"inp\" id=\"grServ\" data-onchange=\"STAapp.pintarGraficas()\"></select></label>\n        <label class=\"f\">Mes<select class=\"inp\" id=\"grMes\" aria-label=\"Mes de gestión\" data-onchange=\"STAapp.elegirMes('gr')\"></select></label>\n        <label class=\"f\">Gestión desde<input type=\"date\" class=\"inp\" id=\"grD\" data-onchange=\"STAapp.pintarGraficas()\"></label>\n        <label class=\"f\">hasta<input type=\"date\" class=\"inp\" id=\"grH\" data-onchange=\"STAapp.pintarGraficas()\"></label>\n        <button class=\"btn\" style=\"align-self:flex-end\" data-onclick=\"STAapp.limpiarGr()\">Limpiar</button>\n        <span style=\"flex:1\"></span>\n        <span class=\"muted\" style=\"align-self:flex-end;font-size:12px\" id=\"grEfInfo\"></span>\n      </div>\n      <div class=\"kpis\" id=\"grKpis\"></div>\n\n      <div class=\"sec-gest\">\n        <div class=\"sec-h\"><span class=\"pill\">Gestión</span><div><h2>Gestión de los asesores</h2><p>Lo que se está gestionando según los filtros de arriba</p></div></div>\n        <div class=\"card\"><h3>Agendas por asesor</h3><p class=\"nota\">Agendas de cada asesor</p><div id=\"grAgAs\"></div></div>\n        <div class=\"gr-grid\">\n          <div class=\"card\"><h3>Agendas por entidad</h3><p class=\"nota\">Agendas de las gestiones efectivas, por entidad</p><div id=\"grAgEnt\"></div></div>\n          <div class=\"card\"><h3>Agendas por servicio</h3><p class=\"nota\">Agendas de las gestiones efectivas, por servicio</p><div id=\"grAgServ\"></div></div>\n          <div class=\"card\"><h3>Codificación general</h3><p class=\"nota\">Distribución de todas las gestiones por tipificación</p><div id=\"grDona\"></div></div>\n          <div class=\"card\"><h3>Gestiones por entidad</h3><p class=\"nota\">Casos codificados por entidad</p><div id=\"grGeEnt\"></div></div>\n          <div class=\"card\"><h3>Gestiones por servicio</h3><p class=\"nota\">Casos codificados por servicio</p><div id=\"grGeServ\"></div></div>\n          <div class=\"card\"><h3>Efectividad por asesor</h3><p class=\"nota\">Citas brindadas ÷ casos gestionados por el asesor</p><div id=\"grEfec\"></div></div>\n          <div class=\"card ancho\"><h3>Gestiones por día</h3><p class=\"nota\">Casos codificados cada día hábil</p><div id=\"grDia\"></div><p class=\"nota sta-nota-dia\">Lo gestionado en fin de semana o festivo se suma al siguiente día hábil.</p></div>\n        </div>\n      </div>\n\n      <div class=\"gr-sec\">\n        <div class=\"sec-h\"><span class=\"pill base\">Base</span><div><h2>Análisis por campos de la base</h2><p class=\"nota\" id=\"univInfo\"></p></div></div>\n      </div>\n      <div class=\"gr-grid\">\n        <div class=\"card\"><h3>Por Entidad</h3><div id=\"grEnt2\"></div></div>\n        <div class=\"card\"><h3>Por Servicio</h3><div id=\"grServ2\"></div></div>\n        <div class=\"card\"><h3>Por Estado</h3><div id=\"grEst\"></div></div>\n        <div class=\"card\"><h3>Por Descripción CUPS</h3><p class=\"nota\">Las 10 con más casos</p><div id=\"grCups\"></div></div>\n      </div>\n    </div>\n\n    <!-- GESTIONADOS -->\n    <div id=\"sGestionados\" class=\"hidden\">\n      <div class=\"card fila\" style=\"padding:12px 16px\">\n        <label class=\"f\">Agente<select class=\"inp\" id=\"gsAg\" data-onchange=\"STAapp.pintarGestSup()\"></select></label>\n        <label class=\"f\">Codificación<select class=\"inp\" id=\"gsTi\" data-onchange=\"STAapp.pintarGestSup()\"></select></label>\n        <label class=\"f\">Mes<select class=\"inp\" id=\"gsMes\" aria-label=\"Mes de gestión\" data-onchange=\"STAapp.elegirMes('gs')\"></select></label>\n        <label class=\"f\">Desde<input type=\"date\" class=\"inp\" id=\"gsD\" data-onchange=\"STAapp.pintarGestSup()\"></label>\n        <label class=\"f\">Hasta<input type=\"date\" class=\"inp\" id=\"gsH\" data-onchange=\"STAapp.pintarGestSup()\"></label>\n        <span style=\"flex:1\"></span>\n        <button class=\"btn pri\" style=\"align-self:flex-end\" data-onclick=\"STAapp.exportarGestionados()\">Exportar a Excel</button>\n      </div>\n      <div class=\"card fila gs-regresar\" style=\"padding:12px 16px\">\n        <label class=\"f\">Regresar a disponibles por codificación<select class=\"inp\" id=\"gsRegTi\" data-onchange=\"STAapp.pintarRegTiBtn()\"></select></label>\n        <label class=\"f\">Servicio<select class=\"inp\" id=\"gsRegServ\" data-onchange=\"STAapp.cambiarRegServ()\"></select></label>\n        <div class=\"f\" style=\"min-width:200px\"><span id=\"gsRegCupsLbl\">Descripción CUPS</span><div class=\"ms\" id=\"ms_regCups\">\n          <button type=\"button\" class=\"inp ms-btn\" id=\"gsRegCupsBtn\" aria-labelledby=\"gsRegCupsLbl gsRegCupsVal\" data-onclick=\"STAapp.toggleRegCups()\"><span id=\"gsRegCupsVal\">Todas</span><span aria-hidden=\"true\">▾</span></button>\n          <div class=\"ms-pan hidden\" id=\"gsRegCupsPan\">\n            <input class=\"inp\" aria-label=\"Buscar descripción CUPS\" placeholder=\"Buscar…\" data-oninput=\"STAapp.filtrarRegCups(this.value)\">\n            <div class=\"ms-list\" id=\"gsRegCupsList\"></div>\n            <div class=\"ms-acc\"><span><a href=\"#\" data-onclick=\"STAapp.todoRegCups(true);return false\">Seleccionar todo</a> · <a href=\"#\" data-onclick=\"STAapp.todoRegCups(false);return false\">Quitar todo</a></span><a href=\"#\" data-onclick=\"STAapp.cerrarRegCups();return false\"><b>Listo</b></a></div>\n          </div></div></div>\n        <label class=\"f\">Gestión desde<input type=\"date\" class=\"inp\" id=\"gsRegD\" aria-label=\"Regresar: gestión desde\" data-onchange=\"STAapp.pintarRegTiOpciones()\"></label>\n        <label class=\"f\">hasta<input type=\"date\" class=\"inp\" id=\"gsRegH\" aria-label=\"Regresar: gestión hasta\" data-onchange=\"STAapp.pintarRegTiOpciones()\"></label>\n        <label class=\"f\">Asignar a (opcional)<select class=\"inp\" id=\"gsRegAse\" data-onchange=\"STAapp.pintarRegTiBtn()\"></select></label>\n        <button class=\"btn\" style=\"align-self:flex-end\" id=\"gsRegTiBtn\" data-onclick=\"STAapp.regresarPorTipi()\" disabled>Regresar a disponibles</button>\n        <span class=\"muted gs-reg-info\" id=\"gsRegInfo\" role=\"status\" aria-live=\"polite\" style=\"align-self:flex-end;font-size:13px\"></span>\n        <span style=\"flex:1\"></span>\n        <button class=\"btn\" style=\"align-self:flex-end\" id=\"gsRegSelBtn\" data-onclick=\"STAapp.regresarSel()\" disabled>Regresar marcados (0)</button>\n      </div>\n      <div class=\"gs-exp hidden\" id=\"gsRegExp\"></div>\n      <p class=\"muted\" style=\"margin:-4px 0 10px;font-size:12px\">Los casos vuelven a la bolsa libre para reasignarlos; su gestión queda en «Gestiones anteriores».</p>\n      <div class=\"card gs-buscar\" role=\"search\">\n        <label class=\"f\" for=\"gsQ\" id=\"gsQT\">Buscar un caso por N.º de autorización</label>\n        <div class=\"fila\"><input class=\"inp\" id=\"gsQ\" aria-labelledby=\"gsQT\" placeholder=\"Escribe o pega el número\" autocomplete=\"off\" aria-describedby=\"gsQAyuda\" data-oninput=\"STAapp.pintarGestSup()\"><button type=\"button\" class=\"btn sm hidden\" id=\"gsQx\" data-onclick=\"STAapp.limpiarBusqueda()\">Quitar búsqueda</button></div>\n        <p class=\"muted\" id=\"gsQAyuda\">Lo encuentra en cualquier bandeja (disponibles, pendientes, gestionados o fuera de gestión) y de cualquier fecha. No cambia lo que se exporta a Excel.</p>\n      </div>\n      <p class=\"muted\" id=\"gsInfo\" role=\"status\" aria-live=\"polite\" style=\"margin:0 0 10px\"></p>\n      <div id=\"gsTabla\"></div>\n      <div class=\"card sta-cambios\" style=\"margin-top:16px\">\n        <h3>Cambios de estado</h3>\n        <p class=\"muted\" style=\"margin-top:0;font-size:12px\">Lo que cambió «Actualizar estado» o la carga de la base, con quién lo hizo (no la asesora). Si buscas un caso arriba, aquí quedan solo sus cambios, de cualquier fecha.</p>\n        <div id=\"gsCambios\"></div>\n      </div>\n      <div class=\"card sta-cambios\" style=\"margin-top:16px\">\n        <h3>Movimientos entre asesoras</h3>\n        <p class=\"muted\" style=\"margin-top:0;font-size:12px\">De qué asesora salió cada caso, a cuál llegó, quién lo hizo y cuándo. Si buscas un caso arriba, aquí quedan todos sus movimientos, de cualquier fecha; si no, los de las fechas elegidas. <span id=\"gsMovDesde\"></span></p>\n        <div id=\"gsMov\"></div>\n      </div>\n    </div>\n\n    <!-- TIPIS -->\n    <div id=\"sTipis\" class=\"hidden\">\n      <div class=\"card\" style=\"max-width:620px\">\n        <h3>Tipificaciones para codificar</h3>\n        <p class=\"muted\" style=\"margin-top:0\">Estas son las opciones que verá el agente al codificar un caso. Marca como <b>efectiva</b> las que cuentan como agenda: al elegirlas, el agente debe escribir la cantidad de citas agendadas, y cuentan como agenda en las gráficas.</p>\n        <div class=\"fila\" style=\"margin-bottom:14px;flex-wrap:nowrap\">\n          <input class=\"inp\" id=\"nuevaTipi\" aria-label=\"Nueva tipificación\" placeholder=\"Nueva tipificación\" style=\"flex:1\" data-onkeydown=\"if(event.key==='Enter')STAapp.crearTipi()\">\n          <button class=\"btn pri\" data-onclick=\"STAapp.crearTipi()\">Agregar</button>\n        </div>\n        <div id=\"tipiLista\"></div>\n      </div>\n    </div>\n  </main>\n</section>\n\n<div id=\"modal\"></div>\n<div id=\"dlg\"></div>\n<div id=\"toast\"></div>\n<div id=\"tip\"></div>\n<div id=\"avisoRell\">📞 Tienes una llamada por devolver. Te la muestro al terminar esta gestión.</div>\n</div>";

function staCrearApp(ROOT, API, ABIERTO, CERRAR){
/* =====================================================================
   Almacenamiento (IndexedDB, un solo registro con todo el estado)
===================================================================== */
const CAMPOS = ['Fecha Ingreso Sta','Entidad','Numero Autorizacion','Estado','Descripcion Cups','Fecha Autorizacion','Fecha Expiracion','Servicio'];
const CAMPOS_FECHA = ['Fecha Ingreso Sta','Fecha Autorizacion','Fecha Expiracion'];
const TIPIS_BASE = ['Agendado','No contesta','Número errado','Rechaza','Volver a llamar','Ya agendado'];
let S = null;

function estadoVacio(){ return {agentes:[], tipis:TIPIS_BASE.slice(), efectivas:['Agendado'], casos:{}, cargas:[], columnas:CAMPOS.slice(), seq:1}; }

/* Fase STA: lo que guardaba IndexedDB vive en el servidor (API /api/orlant/sta, server/orlant-sta.js). */
let VISTA = null, YO = null;
// 09/12/2026 (lentitud): el supervisor guarda el rev de su última lectura y después pide solo lo que cambió (casos que
// cambiaron, borrados y los que entraron); el servidor manda todo cuando no puede. Una acción ya no vuelve a descargar
// todos los casos, y el orden y el contenido quedan iguales que con el estado completo.
let REV = null, EPOCA = null;
function normCaso(c){ c._agente = c._agente==null ? null : String(c._agente); c._cargaId = c._cargaId==null ? null : String(c._cargaId); return c; }
async function cargarEstado(){
  const desde = (REV!=null && EPOCA && S && S.casos && VISTA==='supervisor') ? REV : null;
  let r = await API.estado(desde, desde===null ? null : EPOCA);
  if(r.parcial && (desde===null || REV===null || r.vista!==VISTA || r.epoca!==EPOCA || r.desde>REV)) r = await API.estado(null); // sin base para mezclar: todo
  if(r.parcial && r.rev<REV) return; // llegó después de una lectura más nueva: no se aplica
  VISTA = r.vista;
  const cfg = r.config || {};
  const casos = r.parcial ? S.casos : {};
  S = { agentes:(r.agentes||[]).map(a=>({id:String(a.id),nombre:a.nombre,activo:a.activo!==false})), tipis:(cfg.tipis||[]).slice(), efectivas:(cfg.efectivas||[]).slice(),
        columnas:(cfg.columnas||CAMPOS).slice(), casos, cargas:(r.cargas||[]).map(c=>Object.assign({},c,{id:String(c.id)})).reverse(), seq:1, festivos:(r.parcial ? S.festivos : r.festivos)||[] };
  if(r.parcial){
    const mover = new Set(r.mover||[]);
    for(const n of (r.borrados||[])) delete casos[n];
    for(const c of (r.casos||[])){ normCaso(c); if(mover.has(c._id)) delete casos[c._id]; casos[c._id]=c; }
  } else for(const c of (r.casos||[])){ normCaso(c); casos[c._id]=c; }
  REV = r.rev==null ? null : r.rev; EPOCA = r.epoca || null;
  S.puedeRetirar = VISTA==='supervisor' && r.puedeRetirar===true; // 16/12/2026: «Retirar autorizaciones», solo el administrador
  if(VISTA==='asesor' && r.yo){ YO=r.yo; S.agentes=[{id:String(r.yo.id),nombre:r.yo.nombre,activo:true}]; agenteActual=String(r.yo.id); }
  // STA14: gestiones del histórico que cuentan a nombre de esta asesora (el caso puede estar disponible o con otra).
  S.histCuenta = VISTA==='asesor' ? (r.histCuenta||[]).map((h,i)=>({_id:'h'+i,_virtual:true,_estado:'gestionado',_agente:agenteActual,'Numero Autorizacion':h.numero,_tipi:h.tipi||'',_fg:h.fg,_citas:h.citas||0})) : [];
}
// Cada acción guarda con su propia llamada a la API; esto solo vuelve a pintar con lo del servidor.
async function accion(fn, msgError){ try{ return await fn(); }catch(e){ toast((msgError||'No se pudo guardar')+': '+e.message); return null; } }
// relee antes de cada acción para no pisar cambios de otra pestaña abierta en el mismo PC
async function refrescar(){ try{ await cargarEstado(); }catch(e){ toast('No se pudo leer Gestión STA: '+e.message); } }

/* =====================================================================
   Utilidades
===================================================================== */
const $ = id => ROOT.getElementById(id);
const esc = s => String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const jsArg = v => esc(JSON.stringify(String(v??'')));
const p2 = n => String(n).padStart(2,'0');
function isoLocal(d){ return `${d.getFullYear()}-${p2(d.getMonth()+1)}-${p2(d.getDate())} ${p2(d.getHours())}:${p2(d.getMinutes())}:${p2(d.getSeconds())}`; }
function ahora(){ return isoLocal(new Date()); }
function aFecha(v){
  if(v==null||v==='') return '';
  if(v instanceof Date && !isNaN(v)) return isoLocal(v);
  if(typeof v==='number'){ const d=XLSX.SSF.parse_date_code(v); if(d) return `${d.y}-${p2(d.m)}-${p2(d.d)} ${p2(d.H)}:${p2(d.M)}:${p2(Math.floor(d.S))}`; }
  const s=String(v).trim();
  let m=s.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})(?:\s+(\d{1,2}):(\d{2})(?::(\d{2}))?)?/);
  if(m) return `${m[3]}-${p2(m[2])}-${p2(m[1])} ${p2(m[4]||0)}:${p2(m[5]||0)}:${p2(m[6]||0)}`;
  m=s.match(/^(\d{4})-(\d{2})-(\d{2})(?:[T\s](\d{2}):(\d{2})(?::(\d{2}))?)?/);
  if(m) return `${m[1]}-${m[2]}-${m[3]} ${m[4]||'00'}:${m[5]||'00'}:${m[6]||'00'}`;
  return s;
}
function verFecha(s, conHora){
  if(!s) return '';
  const m=String(s).match(/^(\d{4})-(\d{2})-(\d{2})\s(\d{2}):(\d{2})/); if(!m) return esc(s);
  const f=`${m[3]}/${m[2]}/${m[1]}`;
  return (conHora && !(m[4]==='00'&&m[5]==='00')) ? `${f} ${m[4]}:${m[5]}` : f;
}
function verValor(c,v){ return CAMPOS_FECHA.includes(c) ? verFecha(v, c==='Fecha Ingreso Sta') : esc(v); }
function normClave(v){ return String(v??'').trim().replace(/\.0+$/,''); }
function sinCeros(k){ return /^\d+$/.test(k)?k.replace(/^0+(?=\d)/,''):k; } // 24/12/2026: la misma regla del servidor
function normHeader(h){ return String(h??'').normalize('NFD').replace(/[̀-ͯ]/g,'').trim().toLowerCase().replace(/\s+/g,' '); }
let tt; function toast(t){ const e=$('toast'); e.textContent=t; e.classList.add('on'); clearTimeout(tt); tt=setTimeout(()=>e.classList.remove('on'),3200); }
function nombreAgente(id){ const a=S.agentes.find(x=>x.id===id); return a?a.nombre:'—'; }
function cerrarModal(){ $('modal').innerHTML=''; if(agenteActual) setTimeout(revisarRellamadas,600); }
/* Ventanas propias (reemplazan confirm/prompt del navegador, que algunos entornos bloquean) */
function dialogo({titulo='Confirmar',mensaje='',ok='Aceptar',peligro=false,input=null,placeholder=''}){
  return new Promise(res=>{
    const box=$('dlg');
    box.innerHTML=`<div class="modal-bg" style="z-index:80"><div class="modal" style="width:min(440px,100%)">
      <header><h3>${esc(titulo)}</h3><button class="x" data-r="no">×</button></header>
      <div class="bd"><p style="margin:0 0 ${input!==null?'12px':'0'}">${mensaje}</p>${input!==null?`<input class="inp" id="dlgIn" aria-label="${esc(titulo)}" style="width:100%" placeholder="${esc(placeholder)}" value="${esc(input)}">`:''}</div>
      <footer><button class="btn" data-r="no">Cancelar</button><button class="btn ${peligro?'':'pri'}" data-r="si" ${peligro?'style="background:var(--red);color:#fff;border-color:var(--red)"':''}>${esc(ok)}</button></footer>
    </div></div>`;
    const fin=v=>{ box.innerHTML=''; document.removeEventListener('keydown',tec); res(v); };
    const valor=()=> input!==null ? $('dlgIn').value : true;
    const tec=e=>{ if(e.key==='Escape') fin(input!==null?null:false); if(e.key==='Enter') fin(valor()); };
    document.addEventListener('keydown',tec);
    box.querySelectorAll('[data-r]').forEach(b=>b.onclick=()=> fin(b.dataset.r==='si' ? valor() : (input!==null?null:false)));
    const f=$('dlgIn'); if(f){ f.focus(); f.select(); } else box.querySelector('[data-r=si]').focus();
  });
}
const confirmar=(mensaje,o={})=>dialogo({mensaje:esc(mensaje),...o});
const pedirTexto=(titulo,valor='',o={})=>dialogo({titulo,input:valor,...o});

/* =====================================================================
   Navegación
===================================================================== */
let agenteActual = null; const TITULO=document.title;
function mostrar(id){ ['vAgente','vSupervisor'].forEach(x=>$(x).classList.toggle('hidden',x!==id)); }
function salir(){ CERRAR(); }
async function iniciar(){ await cargarEstado(); ROOT.querySelector('.sta-app').classList.toggle('sta-cliente', VISTA==='cliente'); if(VISTA==='cliente'){ mostrar('vSupervisor'); tabSup('graficas'); } else if(VISTA==='supervisor'){ mostrar('vSupervisor'); tabSup('base'); } else { mostrar('vAgente'); abrirPanelAgente(); } }


/* =====================================================================
   VISUAL AGENTE
===================================================================== */


function abrirPanelAgente(){
  $('agElegir').classList.add('hidden'); $('agPanel').classList.remove('hidden');
  try{ if(window.Notification && Notification.permission==='default') Notification.requestPermission(); }catch(e){}
  $('agNombreTop').textContent = nombreAgente(agenteActual);
  tabAgente('bandeja'); setTimeout(revisarRellamadas,800);
}
function tabAgente(t){
  ROOT.querySelectorAll('#agPanel nav.tabs button').forEach(b=>b.classList.toggle('act',b.dataset.t===t));
  $('tBandeja').classList.toggle('hidden',t!=='bandeja'); $('tGestionados').classList.toggle('hidden',t!=='gestionados'); $('tRellamadas').classList.toggle('hidden',t!=='rellamadas');
  pintarBandeja(); pintarGestionados(); pintarRellamadas();
}
const OJO='<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true" focusable="false"><path d="M1.5 12S5.5 4.5 12 4.5 22.5 12 22.5 12 18.5 19.5 12 19.5 1.5 12 1.5 12z" fill="none" stroke="currentColor" stroke-width="2"/><circle cx="12" cy="12" r="3.2" fill="none" stroke="currentColor" stroke-width="2"/></svg>';
function tagTipi(t){ return `<span class="tag ${S.efectivas.includes(t)?'v':''}">${esc(t)}</span>`; }
function horaG(fg){ const h=String(fg||'').slice(11,19); return h==='00:00:00'?'':h; }
function botonOjo(c){ if(!c||!c._ng) return '';
  const id=String(c._id).replace(/#h\d+$/,''), n=c._ng;
  return `<button type="button" class="btn sm sta-ojo" title="Ver gestión" aria-label="Ver gestión del caso ${esc(c['Numero Autorizacion'])} (${n} ${n===1?'gestión':'gestiones'})" data-onclick="STAapp.verGestion(${jsArg(id)})">${OJO}<span>${n}</span></button>`; }
function ultimaCod(c){
  if(!c._ng||!c._ult) return '<span class="muted">—</span>';
  return `<span class="sta-ult">${tagTipi(c._ult.tipi)}<small class="muted nw">${verFecha(c._ult.fg)}</small>${botonOjo(c)}</span>`;
}
async function verGestion(id){
  const c=S.casos[id], num=c?c['Numero Autorizacion']:id;
  let r; try{ r=await API.gestiones(id); }catch(e){ toast('No se pudo leer el historial: '+e.message); return; }
  const g=(r&&r.gestiones)||[], cnt={};
  g.forEach(x=>{ cnt[x.tipi]=(cnt[x.tipi]||0)+1; });
  const resumen=Object.entries(cnt).sort((a,b)=>b[1]-a[1]||a[0].localeCompare(b[0],'es')).map(([t,n])=>`<span class="tag ${S.efectivas.includes(t)?'v':''}">${n} × ${esc(t)}</span>`).join(' ');
  $('modal').innerHTML=`<div class="modal-bg" data-onclick="if(event.target===this)STAapp.cerrarModal()"><div class="modal sta-historial" role="dialog" aria-modal="true" aria-label="Historial del caso ${esc(num)}">
    <header><h3>Historial del caso · ${esc(num)}</h3><button class="x" aria-label="Cerrar" data-onclick="STAapp.cerrarModal()">×</button></header>
    <div class="bd">${!g.length?'<p class="muted" style="margin:0">Este caso aún no tiene gestiones.</p>':`
      <p class="sta-hist-res"><b>${g.length}</b> ${g.length===1?'gestión':'gestiones'}: ${resumen}</p>
      <div class="tw"><table><thead><tr><th>#</th><th>Fecha</th><th>Hora</th><th>Asesora</th><th>Codificación</th><th>Citas</th><th>Observación</th></tr></thead><tbody>
      ${g.map((x,i)=>`<tr><td>${i+1}</td><td class="nw">${verFecha(x.fg)}</td><td class="nw">${horaG(x.fg)}</td><td>${x.asesora?esc(x.asesora):'<span class="muted">sin dato</span>'}</td><td>${tagTipi(x.tipi)}${x.origen==='historico'?' <small class="muted">(histórico)</small>':''}</td><td>${x.citas||''}</td><td>${esc(x.obs||'')}</td></tr>`).join('')}
      </tbody></table></div>`}</div>
    <footer><button class="btn" data-onclick="STAapp.cerrarModal()">Cerrar</button></footer>
  </div></div>`;
  const x=ROOT.querySelector('.sta-historial .x'); if(x) x.focus();
}
function misPendientes(){ return Object.values(S.casos).filter(c=>c._agente===agenteActual && c._estado==='pendiente')
  .sort((a,b)=>(a['Fecha Ingreso Sta']||'').localeCompare(b['Fecha Ingreso Sta']||'')); }
// 16/12/2026: lo que había al pintar la bandeja (casos pendientes y cuántos gestionados), para repintarla si cambia.
let bandejaPintada='';
function firmaBandeja(){ return misPendientes().map(c=>c._id).join('|')+'#'+Object.values(S.casos).filter(c=>c._estado==='gestionado').length; }
function repintarBandeja(){
  if(firmaBandeja()===bandejaPintada) return;
  const t=ROOT.querySelector('#agTabla .tw'), y=t?t.scrollTop:0, x=t?t.scrollLeft:0;
  pintarBandeja(); pintarGestionados();
  const n=ROOT.querySelector('#agTabla .tw'); if(n){ n.scrollTop=y; n.scrollLeft=x; }
}
function pintarBandeja(){
  bandejaPintada=firmaBandeja();
  const todos=misPendientes(); $('cntBandeja').textContent=todos.length;
  const q=($('agBuscar').value||'').toLowerCase().trim();
  const lista=q? todos.filter(c=>S.columnas.some(k=>String(c[k]??'').toLowerCase().includes(q))) : todos;
  $('agBuscarInfo').textContent = q? `${lista.length} de ${todos.length}` : '';
  if(!todos.length){ $('agTabla').innerHTML=`<div class="card vacio">No tienes casos pendientes en tu bandeja.</div>`; return; }
  $('agTabla').innerHTML = `<div class="tw"><table><thead><tr><th></th><th>Última codificación</th>${S.columnas.map(c=>`<th>${esc(c)}</th>`).join('')}<th>Asignado</th></tr></thead><tbody>
    ${lista.map(c=>`<tr><td><button class="btn pri sm" data-onclick="STAapp.abrirCodificar(${jsArg(c._id)})">Codificar</button></td><td>${ultimaCod(c)}</td>
      ${S.columnas.map(k=>`<td class="${CAMPOS_FECHA.includes(k)||k==='Numero Autorizacion'?'nw':''}">${verValor(k,c[k])}</td>`).join('')}
      <td class="nw">${verFecha(c._asignado,true)}</td></tr>`).join('')}
  </tbody></table></div>`;
}
function abrirCodificar(id){
  const c=S.casos[id]; if(!c) return;
  const prev=c._rell&&c._rell.estado==='pendiente' ? `<div class="msg warn" style="margin:0 0 14px">Rellamada programada para <b>${verFecha(c._rell.cuando,true)}</b>. Gestión anterior: <b>${esc(c._tipi)}</b> — ${esc(c._obs||'')}</div>` : '';
  $('modal').innerHTML = `<div class="modal-bg" data-onclick="if(event.target===this)STAapp.cerrarModal()"><div class="modal">
    <header><h3>Codificar caso · ${esc(c['Numero Autorizacion'])}</h3><button class="x" data-onclick="STAapp.cerrarModal()">×</button></header>
    <div class="bd">
      ${prev}<div class="datos">${S.columnas.map(k=>`<div><small>${esc(k)}</small>${verValor(k,c[k])||'<span class="muted">—</span>'}</div>`).join('')}</div>
      <div class="grid-f">
        <label class="f">Tipificación *<select class="inp" id="codTipi" data-onchange="STAapp.cambioTipi()"><option value="">Selecciona…</option>${S.tipis.map(t=>`<option>${esc(t)}</option>`).join('')}</select></label>
        <label class="f hidden" id="codCitasBox">Cantidad de citas agendadas *<input type="number" min="1" step="1" class="inp" id="codCitas" placeholder="Ej: 1"></label>
        <div class="f hidden" id="codRellBox">¿Cuándo debes volver a llamar? *<div class="rango"><input type="date" class="inp" id="codRellF" aria-label="Fecha para volver a llamar"><input type="time" class="inp" id="codRellH" aria-label="Hora para volver a llamar"></div></div>
      </div>
      <label class="f" style="margin-top:14px">Observación *<textarea class="inp" id="codObs" rows="3" placeholder="Describe lo que pasó en la llamada"></textarea></label>
      <p class="muted" style="font-size:12px;margin-bottom:0">La fecha y hora se registran automáticamente al guardar.</p>
    </div>
    <footer><button class="btn" data-onclick="STAapp.cerrarModal()">Cancelar</button><button class="btn ok" data-onclick="STAapp.guardarCodificacion(${jsArg(id)})">Guardar gestión</button></footer>
  </div></div>`;
}
function pideCitas(t){ return S.efectivas.includes(t); }
function esVolver(t){ return normHeader(t).includes('volver a llamar'); }
function cambioTipi(){ const t=$('codTipi').value, on=pideCitas(t), rl=esVolver(t);
  $('codCitasBox').classList.toggle('hidden',!on); if(on){ $('codCitas').focus(); } else $('codCitas').value='';
  $('codRellBox').classList.toggle('hidden',!rl);
  if(rl && !$('codRellF').value){ $('codRellF').value=ahora().slice(0,10); $('codRellH').focus(); } }
async function guardarCodificacion(id){
  const tipi=$('codTipi').value, obs=$('codObs').value.trim();
  if(!tipi) return toast('Selecciona una tipificación');
  let cuando='';
  if(esVolver(tipi)){ const f=$('codRellF').value, h=$('codRellH').value;
    if(!f||!h){ (f?$('codRellH'):$('codRellF')).focus(); return toast('Indica la fecha y la hora para volver a llamar'); }
    cuando=`${f} ${h}:00`; if(cuando<=ahora()){ $('codRellH').focus(); return toast('La hora para volver a llamar debe ser posterior a la hora actual'); } }
  if(!obs){ $('codObs').focus(); return toast('La observación es obligatoria'); }
  let citas=0;
  if(pideCitas(tipi)){ citas=Number($('codCitas').value);
    if(!Number.isInteger(citas)||citas<1){ $('codCitas').focus(); return toast('Escribe la cantidad de citas agendadas (mínimo 1)'); } }
  try{ await API.codificar(id,{tipi,obs,citas,cuando}); }
  catch(e){ if(e.status===409){ cerrarModal(); await refrescar(); pintarBandeja(); } return toast(e.status===409?'Este caso ya no está en tu bandeja':'No se pudo guardar: '+e.message); }
  await refrescar(); cerrarModal(); pintarBandeja(); pintarGestionados(); pintarRellamadas();
  toast(cuando?`Gestión registrada. Te avisaré el ${verFecha(cuando,true)} para volver a llamar`:'Gestión registrada');
}
/* ---------- Volver a llamar ---------- */
function misRell(){ return Object.values(S.casos).filter(c=>c._agente===agenteActual&&c._rell&&c._rell.estado==='pendiente').sort((a,b)=>a._rell.cuando.localeCompare(b._rell.cuando)); }
function pintarRellamadas(){
  if(!agenteActual) return;
  const l=misRell(), now=ahora(); $('cntRell').textContent=l.length;
  const venc=l.filter(c=>c._rell.cuando<=now).length;
  $('cntRell').style.background = venc?'var(--red)':''; $('cntRell').style.color = venc?'#fff':'';
  $('rellTabla').innerHTML = !l.length ? `<div class="card vacio">No tienes llamadas pendientes por devolver.</div>` :
    `<div class="tw"><table><thead><tr><th></th><th>Llamar el</th><th>Numero Autorizacion</th><th>Entidad</th><th>Descripcion Cups</th><th>Observación anterior</th></tr></thead><tbody>
    ${l.map(c=>{ const v=c._rell.cuando<=now; return `<tr><td><button class="btn ${v?'ok':'pri'} sm" data-onclick="STAapp.abrirCodificar(${jsArg(c._id)})">Gestionar</button></td>
      <td class="nw">${v?'<span class="tag" style="background:#fbe5e5;color:#8d2626">Ahora</span> ':''}${verFecha(c._rell.cuando,true)}</td><td class="nw">${esc(c['Numero Autorizacion'])}</td><td>${esc(c['Entidad'])}</td><td>${esc(c['Descripcion Cups'])}</td><td>${esc(c._obs)}</td></tr>`; }).join('')}
    </tbody></table></div>`;
}
let sonando=null;
function pitar(){ try{ const ctx=new (window.AudioContext||window.webkitAudioContext)(); [0,0.35,0.7].forEach(t=>{ const o=ctx.createOscillator(), g=ctx.createGain();
  o.frequency.value=880; g.gain.setValueAtTime(0.0001,ctx.currentTime+t); g.gain.exponentialRampToValueAtTime(0.3,ctx.currentTime+t+0.02); g.gain.exponentialRampToValueAtTime(0.0001,ctx.currentTime+t+0.25);
  o.connect(g); g.connect(ctx.destination); o.start(ctx.currentTime+t); o.stop(ctx.currentTime+t+0.3); }); }catch(e){} }
async function revisarRellamadas(){
  if(!ABIERTO() || !agenteActual || $('vAgente').classList.contains('hidden')) return;
  try{ await refrescar(); }catch(e){ return; }
  repintarBandeja(); // 16/12/2026
  pintarRellamadas();
  if($('dlg').innerHTML || ROOT.querySelector('#alertaRell')) return;
  const now=ahora(), c=misRell().find(x=>x._rell.cuando<=now && !x._rell.avisado);
  // si el asesor está codificando, no interrumpir: aviso discreto y la alerta sale al terminar
  const ocupado=!!$('modal').innerHTML;
  const aviso=$('avisoRell');
  if(!c || ocupado){ if(aviso) aviso.classList.toggle('on', !!c && ocupado); return; }
  if(aviso) aviso.classList.remove('on');
  pitar();
  try{ if(window.Notification && Notification.permission==='granted') new Notification('Debes volver a llamar',{body:`${c['Numero Autorizacion']} · ${c['Entidad']||''}\n${c._obs||''}`}); }catch(e){}
  let flip=false; clearInterval(sonando); sonando=setInterval(()=>{ document.title=(flip=!flip)?'📞 ¡Volver a llamar!':TITULO; },900);
  const box=document.createElement('div'); box.id='alertaRell';
  box.innerHTML=`<div class="modal-bg" style="z-index:85"><div class="modal" style="width:min(520px,100%);border-top:6px solid var(--red)">
    <header><h3>📞 Debes volver a llamar</h3></header>
    <div class="bd"><p style="margin-top:0">Programado para <b>${verFecha(c._rell.cuando,true)}</b></p>
      <div class="datos"><div><small>Numero Autorizacion</small>${esc(c['Numero Autorizacion'])}</div><div><small>Entidad</small>${esc(c['Entidad'])}</div>
      <div><small>Descripcion Cups</small>${esc(c['Descripcion Cups'])}</div><div><small>Servicio</small>${esc(c['Servicio'])}</div></div>
      <p style="margin:0"><small class="muted">Observación anterior</small><br>${esc(c._obs)}</p></div>
    <footer><button class="btn" data-a="pos">Recordar en 10 min</button><button class="btn ok" data-a="ya">Gestionar ahora</button></footer></div></div>`;
  ROOT.querySelector(".sta-app").appendChild(box);
  const cerrar=async(acc)=>{ box.remove(); clearInterval(sonando); document.title=TITULO;
    await accion(()=>API.rellamada(c._id, acc)); await refrescar(); pintarRellamadas(); if(acc==='ya'){ tabAgente('rellamadas'); abrirCodificar(c._id); } };
  box.querySelector('[data-a=pos]').onclick=()=>cerrar('pos'); box.querySelector('[data-a=ya]').onclick=()=>cerrar('ya');
}
setInterval(revisarRellamadas,20000);

let mesAgIni=false;
function llenarMesAg(lista){ const sel=$('agGestMes'); if(!sel) return ''; const v=mesAgIni?sel.value:mesActualSta(); mesAgIni=true;
  const ms=new Set([mesActualSta()]); lista.forEach(c=>{ const m=String(c._fg||'').slice(0,7); if(/^[0-9]{4}-[0-9]{2}$/.test(m)) ms.add(m); });
  sel.innerHTML=[...ms].sort().reverse().map(m=>`<option value="${m}">${NOMBRE_MES[Number(m.slice(5,7))-1]} ${m.slice(0,4)}</option>`).join('')+'<option value="">Todos los meses</option>';
  sel.value=v; return sel.value; }
function pintarGestionados(){
  const todosMeses=Object.values(S.casos).filter(c=>c._agente===agenteActual && c._estado==='gestionado').concat(S.histCuenta||[]).sort((a,b)=>b._fg.localeCompare(a._fg));
  const mesG=llenarMesAg(todosMeses), todos=mesG?todosMeses.filter(c=>String(c._fg||'').slice(0,7)===mesG):todosMeses;
  $('cntGest').textContent=todos.length;
  // resumen del asesor
  const citas=todos.reduce((t,c)=>t+(c._citas||0),0), ag=todos.filter(c=>S.efectivas.includes(c._tipi)).length;
  const hoy=ahora().slice(0,10), hoyL=todos.filter(c=>c._fg.startsWith(hoy));
  if(!todos.length) $('agResumen').innerHTML='';
  else{
    const cnt=agrupar(todos,c=>c._tipi,7);
    $('agResumen').innerHTML=`<div class="card"><h3>Mi efectividad</h3>
      <div class="mini-kpis">
        <div class="kpi dest"><small>Efectividad (citas ÷ gestiones)</small><b>${fmt(pct(citas,todos.length))} %</b></div>
        <div class="kpi"><small>Gestiones</small><b>${fmt(todos.length)}</b></div>
        <div class="kpi"><small>Agendas</small><b>${fmt(ag)}</b></div>
        <div class="kpi"><small>Citas dadas</small><b>${fmt(citas)}</b></div>
      </div>
      <p class="muted" style="margin:0;font-size:12px">Hoy: ${fmt(hoyL.length)} gestiones · ${fmt(hoyL.reduce((t,c)=>t+(c._citas||0),0))} citas · efectividad ${fmt(pct(hoyL.reduce((t,c)=>t+(c._citas||0),0),hoyL.length))} %</p></div>
      <div class="card"><h3>Mis codificaciones</h3>${donaSVG(cnt.map(([t,n])=>({nombre:t,n,color:t==='Otros'?OTRO:colTipi(t)})),todos.length,'gestiones')}</div>`;
  }
  // listado: últimas 50 o búsqueda por número de autorización
  if(!todosMeses.length||(!todos.length&&!($('agGestBuscar').value||'').trim())){ $('agGestTabla').innerHTML=`<div class="card vacio">${todosMeses.length?'No tienes gestiones en este mes.':'Aún no has codificado casos.'}</div>`; $('agGestInfo').textContent=''; return; }
  const q=($('agGestBuscar').value||'').trim().toLowerCase(), MAX=50;
  const encontrados=q? todosMeses.filter(c=>String(c['Numero Autorizacion']).toLowerCase().includes(q)) : todos;
  const l=encontrados.slice(0,MAX);
  $('agGestInfo').textContent = q ? `${fmt(encontrados.length)} resultado${encontrados.length===1?'':'s'}${encontrados.length>MAX?` (se muestran ${MAX})`:''}` : (todos.length>MAX?`Últimas ${MAX} de ${fmt(todos.length)}`:'');
  $('agGestTabla').innerHTML = l.length ? `<div class="tw"><table><thead><tr><th>Fecha</th><th>Hora</th><th>Numero Autorizacion</th></tr></thead><tbody>
    ${l.map(c=>`<tr><td class="nw">${verFecha(c._fg)}</td><td class="nw">${c._fg.slice(11,19)}</td><td>${esc(c['Numero Autorizacion'])}</td></tr>`).join('')}
  </tbody></table></div>` : `<div class="card vacio">No encontré gestiones con ese número.</div>`;
}

/* =====================================================================
   VISUAL SUPERVISOR
===================================================================== */
function tabSup(t){
  ROOT.querySelectorAll('#vSupervisor nav.tabs button').forEach(b=>b.classList.toggle('act',b.dataset.t===t));
  const m={base:'sBase',asignar:'sAsignar',graficas:'sGraficas',gestionados:'sGestionados',tipis:'sTipis'};
  Object.entries(m).forEach(([k,id])=>$(id).classList.toggle('hidden',k!==t));
  if(t==='base') pintarBase(); if(t==='asignar') pintarAsignar(); if(t==='tipis') pintarTipis();
  if(t==='graficas'){ llenarSelects(); pintarGraficas(); } if(t==='gestionados'){ llenarSelects(); pintarGestSup(); }
}

/* ---------- Base ---------- */
function pintarBase(){
  const v=Object.values(S.casos);
  const sinAsig=v.filter(c=>!c._agente&&c._estado==='pendiente').length, pend=v.filter(c=>c._agente&&c._estado==='pendiente').length, gest=v.filter(c=>c._estado==='gestionado').length, fuera=v.filter(c=>c._estado==='fuera').length;
  $('kpisBase').innerHTML = [['Total en base',v.length],['Sin asignar',sinAsig],['Asignados pendientes',pend],['Gestionados',gest],['Fuera de gestión',fuera]]
    .map(([a,b])=>`<div class="kpi"><small>${a}</small><b>${b.toLocaleString('es-CO')}</b></div>`).join('');
  pintarExtrasBase(); // Fase E5
  pintarRetirar(); // 16/12/2026
  pintarCorregir(); // 24/12/2026
  $('histCargas').innerHTML = S.cargas.length
    ? `<div class="tw" style="max-height:300px"><table><thead><tr><th>Fecha y hora</th><th>Archivo</th><th>Filas leídas</th><th>Cargados</th><th>Reactivados</th><th>No cargados (ya existían)</th><th>Estado actualizado</th><th>Sin número</th><th>Casos actuales</th><th></th></tr></thead><tbody>
      ${S.cargas.slice().reverse().map(c=>`<tr${c.eliminadaAt?' class="sta-fila-eliminada"':''}><td class="nw">${verFecha(c.fecha,true)}</td><td>${esc(c.archivo)}</td><td>${c.leidas}</td><td><span class="tag v">${c.nuevos}</span></td><td class="nw">${celdaReactivados(c)}</td><td><span class="tag a">${c.dup}</span></td><td>${c.actEst||0}</td><td>${c.sinNum||0}${c.redondeados?` <small class="muted">(y ${fmt(c.redondeados)} que Excel redondeó)</small>`:''}${c.aparte?` <small class="muted">(y ${fmt(c.aparte)} aparte)</small>`:''}</td><td>${casosDeCarga(c.id).length}${c.retirados?` <small class="muted">(${c.retirados} retirados)</small>`:''}</td><td class="nw">${c.eliminadaAt?`<span class="tag sta-eliminada">Eliminada</span> <span class="muted" style="font-size:12px">${verFecha(c.eliminadaAt,true)}${c.eliminadaPor?' · '+esc(c.eliminadaPor):''}</span>`:`${c.tieneArchivo?`<button class="btn sm" data-onclick="STAapp.descargarCarga('${c.id}')">Descargar</button> `:''}<button class="btn sm peligro" data-onclick="STAapp.pedirBorrarCarga('${c.id}')">Eliminar carga</button>`}</td></tr>`).join('')}
      </tbody></table></div>`
    : `<p class="muted">Todavía no se ha cargado ninguna base.</p>`;
}
async function leerArchivo(file){
  if(typeof asegurarXLSX==='function'){ try{ await asegurarXLSX(); }catch(e){ throw new Error('no se pudo cargar el lector de Excel. Revisa la conexión e inténtalo de nuevo.'); } }
  return new Promise((ok,ko)=>{ const r=new FileReader();
    r.onload=e=>{ try{ const wb=XLSX.read(new Uint8Array(e.target.result),{type:'array',cellDates:true});
      const ws=wb.Sheets[wb.SheetNames[0]]; ok(XLSX.utils.sheet_to_json(ws,{header:1,defval:'',raw:true})); }catch(err){ ko(err); } };
    r.onerror=()=>ko(r.error); r.readAsArrayBuffer(file); });
}
async function procesarCarga(file){
  const esta=cargaPendiente={}; // 28/12/2026: la que se está revisando; elegir otro archivo la reemplaza
  const box=$('cargaMsg'); box.innerHTML=`<div class="msg warn">Leyendo ${esc(file.name)}…</div>`;
  let filas; try{ filas=await leerArchivo(file); }catch(e){ if(cargaPendiente===esta) box.innerHTML=`<div class="msg err">No se pudo leer el archivo: ${esc(e.message)}</div>`; return; }
  if(cargaPendiente!==esta) return;
  if(!filas.length){ box.innerHTML=`<div class="msg err">El archivo está vacío.</div>`; return; }
  // ubicar encabezados (primera fila que contenga "Numero Autorizacion")
  let hi=filas.findIndex(r=>r.some(h=>normHeader(h)==='numero autorizacion'));
  if(hi<0){ box.innerHTML=`<div class="msg err">No encontré la columna <b>Numero Autorizacion</b> en el archivo.</div>`; return; }
  const enc=filas[hi];
  const mapa=[]; // [indice, nombreCampo]
  enc.forEach((h,i)=>{ const n=normHeader(h); if(!n) return;
    const est=CAMPOS.find(c=>normHeader(c)===n); mapa.push([i, est || String(h).trim()]); });
  const faltan=CAMPOS.filter(c=>!mapa.some(m=>m[1]===c));
  // Fase STA: filas leídas con las mismas reglas del HTML; la llave (Numero Autorizacion), los
  // repetidos y el cambio de Estado los aplica el servidor en una sola transacción.
  const objs=[];
  for(let r=hi+1;r<filas.length;r++){
    const fila=filas[r]; if(!fila || fila.every(v=>v===''||v==null)) continue;
    const o={}; mapa.forEach(([i,c])=>{ let v=fila[i]; if(CAMPOS_FECHA.includes(c)) v=aFecha(v); else if(v instanceof Date) v=isoLocal(v); else v=typeof v==='string'?v.trim():v; o[c]=v; });
    objs.push(o);
  }
  box.innerHTML=`<div class="msg warn">Revisando ${esc(file.name)}…</div>`;
  const cols=mapa.map(m=>m[1]);
  Object.assign(esta,{file,cols,objs,faltan,reactivar:true,sacar:true});
  await revisarPendiente();
}
// Revisa la carga que espera el sí. También al cambiar una casilla o si la base cambió: vale solo la última revisión.
async function revisarPendiente(aviso,foco){
  const esta=cargaPendiente, box=$('cargaMsg'); if(!esta||!esta.file) return;
  const {file,cols,objs,faltan}=esta, n=esta.n=(esta.n||0)+1; esta.firma='';
  const g=$('cgGuardar'); if(g) g.disabled=true;
  let V; try{ V=await API.revisarCarga(file, cols, objs, {reactivar:esta.reactivar,sacar:esta.sacar}); }catch(e){ if(cargaPendiente===esta&&esta.n===n) box.innerHTML=`<div class="msg err">No se pudo revisar: ${esc(e.message)}</div>`; return; }
  if(cargaPendiente!==esta||esta.n!==n) return; // mientras se revisaba, eligieron otro archivo u otra casilla
  esta.firma=V.firma;
  box.innerHTML=(aviso?`<div class="msg err">${esc(aviso)}</div>`:'')+resumenCarga(V,file.name)+(faltan.length?`<div class="msg err">Columnas que no se encontraron en el archivo: ${faltan.map(esc).join(', ')}</div>`:'')
    + (V.nuevos||V.dup||V.reactivados?`<div class="fila" style="margin-top:12px"><button class="btn pri" id="cgGuardar" data-onclick="STAapp.guardarCarga()">Guardar carga</button><button class="btn" data-onclick="STAapp.cancelarCarga()">Cancelar</button></div>`:'<div class="msg err">No hay nada para guardar.</div>');
  if(foco) $(foco).focus();
}
function elegirEnCarga(cual,on){ const p=cargaPendiente; if(!p||!p.file) return; p[cual]=!!on; return revisarPendiente('',cual==='sacar'?'cgSacar':'cgReactivar'); }
const diaMes=d=>String(d).slice(0,10).split('-').reverse().join('/');
const listaDe=l=>l.map(x=>`${esc(x.nombre)} <b>${fmt(x.n)}</b>`).join(' · ');
// Lo que se elige antes de guardar: los retirados que vuelven y los casos que salen de una bandeja. Marcado, lo de siempre.
function opcionesCarga(R){
  const r=R.retirados||{vienen:0}, b=R.bandejas||{salen:0}, uno=(n,a,z)=>n===1?a:z;
  return (r.vienen?`<label class="sta-op"><input type="checkbox" id="cgReactivar" ${r.reactiva?'checked':''} data-onchange="STAapp.elegirEnCarga('reactivar',this.checked)"><span><b>Reactivar ${fmt(r.vienen)} ${uno(r.vienen,'caso retirado','casos retirados')}</b> que ${uno(r.vienen,'viene','vienen')} en esta base.<small>Se ${uno(r.vienen,'retiró','retiraron')}: ${r.porDia.map(x=>`<b>${fmt(x.n)}</b> el ${diaMes(x.dia)}`).join(' · ')}.</small><small>${r.reactiva?`Quedan así: ${partesReactivados(R.reactivadosEn)}. Conservan la gestión que tenían.`:`No se ${uno(r.vienen,'reactiva: sigue retirado','reactivan: siguen retirados')} y esta carga no ${uno(r.vienen,'lo','los')} cambia.`}</small></span></label>`:'')
    + (b.salen?`<label class="sta-op"><input type="checkbox" id="cgSacar" ${b.saca?'checked':''} data-onchange="STAapp.elegirEnCarga('sacar',this.checked)"><span><b>Sacar de las bandejas ${fmt(b.salen)} ${uno(b.salen,'caso','casos')}</b> que ya no ${uno(b.salen,'está','están')} «En proceso» o «Sin contacto».<small>De: ${listaDe(b.porAsesora)}.</small><small>Su Estado nuevo: ${listaDe(Object.entries(b.porEstado).sort((x,y)=>y[1]-x[1]).map(([nombre,n])=>({nombre,n})))}.</small><small>${b.saca?'Quedan «Fuera de gestión».':`No ${uno(b.salen,'sale: queda','salen: quedan')} en su bandeja, con el Estado que ${uno(b.salen,'tiene','tienen')} hoy. La próxima carga lo vuelve a preguntar.`}</small></span></label>`:'');
}
// Lo que haría la carga, sin haber guardado nada: cuatro cuentas y, debajo, por qué se rechaza cada grupo de filas.
function resumenCarga(R,nombre){
  const ya=R.dup-R.repetidas, malas=[[R.sinNum,'sin Numero Autorizacion'],[R.redondeados,'con un número que Excel redondeó'],[R.aparte,'con un número que es el de más de un caso'],[R.repetidas,R.repetidas===1?'repetida en el mismo archivo':'repetidas en el mismo archivo']].filter(x=>x[0]);
  return `<div class="msg warn"><b>Revisa antes de guardar.</b> Todavía no se ha guardado nada de «${esc(nombre)}» (${fmt(R.leidas)} ${R.leidas===1?'fila':'filas'}).</div>
    <div class="kpis sta-rev" role="group" aria-label="Resumen de la carga">${[['Casos nuevos',R.nuevos],['Ya existen',ya],['Se reactivan',R.reactivados],['Se rechazan',malas.reduce((s,x)=>s+x[0],0)]].map(([a,b])=>`<div class="kpi"><small>${a}</small><b>${fmt(b)}</b></div>`).join('')}</div>`
    + (malas.length?`<div class="msg err">Filas que no entran: ${malas.map(([n,t])=>`<b>${fmt(n)}</b> ${t}`).join(' · ')}.</div>`:'')
    + (R.nuevosFuera?`<div class="msg warn"><b>${fmt(R.nuevosFuera)}</b> de los nuevos entran fuera de gestión, por su Estado.</div>`:'')
    + (ya?`<div class="msg ok">De los que ya existen, ${R.actEst?`<b>${fmt(R.actEst)}</b> ${R.actEst===1?'cambia':'cambian'} de Estado`:'ninguno cambia de Estado'}${R.salieron?` y <b>${fmt(R.salieron)}</b> ${R.salieron===1?'sale':'salen'} de la gestión`:''}${R.volvieron?` y <b>${fmt(R.volvieron)}</b> ${R.volvieron===1?'vuelve':'vuelven'} a quedar disponible${R.volvieron===1?'':'s'}`:''}. Se conservan sus gestiones y sus citas.</div>`:'')
    + opcionesCarga(R)
    + avisoNumeros(R,['carga','cargan']);
}
let cargaPendiente=null; // la carga revisada que espera el sí
let borrando=null; // la carga que se está por eliminar, con su revisión
function cancelarCarga(){ cargaPendiente=null; $('cargaMsg').innerHTML='<div class="msg warn">No se guardó nada.</div>'; }
async function guardarCarga(){
  const p=cargaPendiente; if(!p||!p.firma) return; cargaPendiente=null; // un doble clic no la guarda dos veces
  const {file,faltan}=p, box=$('cargaMsg');
  box.innerHTML=`<div class="msg warn">Guardando ${esc(file.name)} en la plataforma…</div>`;
  let R; try{ R=await API.cargar(file, p.cols, p.objs, p.firma, {reactivar:p.reactivar,sacar:p.sacar}); }catch(e){
    if(e.status===409&&!cargaPendiente&&/cambió desde la revisión/.test(e.message)){ cargaPendiente=p; return revisarPendiente('La base cambió mientras revisabas: no se guardó nada. Estas son las cifras de ahora.'); }
    box.innerHTML=`<div class="msg err">No se pudo guardar: ${esc(e.message)}</div>`; return; }
  await refrescar(); pintarBase();
  const nuevos=R.nuevos, dup=R.dup, actEst=R.actEst, sinNum=R.sinNum, cambios=R.cambios||{};
  box.innerHTML = `<div class="msg ok">${esc(R.mensaje)}.</div>`
    + (R.reactivados?`<div class="msg ok">Los reactivados quedaron así: ${partesReactivados(R.reactivadosEn)}. Conservan la gestión que tenían. Si no debían volver, usa «Revertir» en el historial de cargas.</div>`:'')
    + (dup?`<div class="msg warn">No se cargaron <b>${dup}</b> casos porque su Numero Autorizacion ya existe.</div>`:'')
    + (actEst?`<div class="msg ok">Se actualizó el <b>Estado</b> de <b>${actEst}</b> casos que ya existían:<br>${Object.entries(cambios).map(([k,n])=>`${esc(k)}: <b>${n}</b>`).join('<br>')}</div>`:'')
    + (sinNum?`<div class="msg warn"><b>${sinNum}</b> filas se omitieron porque no tienen Numero Autorizacion.</div>`:'')
    + avisoNumeros(R,['cargó','cargaron'])
    + (faltan.length?`<div class="msg err">Columnas que no se encontraron en el archivo: ${faltan.map(esc).join(', ')}</div>`:'');
}
function casosDeCarga(id){ return Object.values(S.casos).filter(c=>c._cargaId===id); }
// 22/12/2026 (pedido de Edwin): los casos retirados que una carga reactivó.
function partesReactivados(p){ return [['sin asignar',p.sinAsignar],['en la bandeja de su asesora',p.asignadoPendiente],['gestionados',p.gestionado],['fuera de gestión',p.fuera]]
  .filter(x=>x[1]).map(([t,n])=>`${t} <b>${fmt(n)}</b>`).join(' · '); }
function celdaReactivados(c){
  if(!c.reactivados) return '0';
  return `<span class="tag ${c.revertidos?'':'v'}">${fmt(c.reactivados)}</span>`
    + (c.porRevertir?` <button class="btn sm" type="button" aria-label="Revertir los reactivados de ${esc(c.archivo)}" data-onclick="STAapp.revertirReactivados('${c.id}')">Revertir</button>`:'')
    + (c.revertidos?`<div class="muted" style="font-size:12px;white-space:normal;width:180px">${c.revertidos===1?'Revertido':'Revertidos'}${c.revertidos<c.reactivados?' '+fmt(c.revertidos):''} · ${verFecha(c.revertidosAt,true)}${c.revertidosPor?' · '+esc(c.revertidosPor):''}</div>`:'');
}
async function revertirReactivados(id){
  const cg=S.cargas.find(c=>c.id===id); if(!cg) return;
  let R; try{ R=await API.revertirReactivados(id,true); }catch(e){ toast('No se pudo revisar: '+e.message); return; }
  if(!R.aRevertir){ await refrescar(); pintarBase(); toast(R.mensaje); return; }
  const uno=R.aRevertir===1;
  if(!await confirmar(`¿Volver a retirar ${uno?'el caso':`los ${fmt(R.aRevertir)} casos`} que reactivó «${cg.archivo}»? ${uno?'Queda como estaba':'Quedan como estaban'} antes de esa carga, con la gestión que ${uno?'tenía':'tenían'}. Los casos nuevos de la carga no cambian.`
    + (R.enBandeja?` Salen de la bandeja de su asesora: ${fmt(R.enBandeja)}.`:'')
    + (R.conGestionNueva?` Se quedan en la STA, porque ya tienen una gestión nueva: ${fmt(R.conGestionNueva)}.`:'')
    + (R.retiroDevuelto?` Se quedan en la STA, porque su retiro ya se devolvió: ${fmt(R.retiroDevuelto)}.`:'')
    + ` Casos en la STA: ${fmt(R.totalAntes)} → ${fmt(R.totalDespues)}.`,{titulo:'Revertir reactivados',ok:'Revertir',peligro:true})) return;
  const r=await accion(()=>API.revertirReactivados(id,false),'No se pudo revertir'); await refrescar(); pintarBase();
  if(r) $('cargaMsg').innerHTML=`<div class="msg ok">${esc(r.mensaje)}.</div>`;
}
async function pedirBorrarCarga(id){ if(!S.cargas.some(c=>c.id===id)) return; borrando={id,conservar:true}; await revisarBorrado(); }
// El servidor la elimina de prueba y la deshace: así dice exactamente de qué bandejas salen casos.
async function revisarBorrado(aviso){
  const b=borrando; if(!b) return; const n=b.n=(b.n||0)+1; b.firma='';
  let R; try{ R=await API.revisarEliminar(b.id,b.conservar); }catch(e){ if(borrando===b) cerrarBorrado(); toast('No se pudo revisar: '+e.message); return; }
  if(borrando!==b||b.n!==n) return;
  b.firma=R.firma; pintarBorrado(R,aviso);
}
function cerrarBorrado(){ borrando=null; cerrarModal(); }
function conservarAlBorrar(on){ if(!borrando) return; borrando.conservar=!!on; return revisarBorrado(); }
function siBorrar(on){ $('borrarSi').disabled=!on; }
function pintarBorrado(R,aviso){
  const cg=S.cargas.find(c=>c.id===borrando.id)||{}, p=R.porParte, en=R.bandejas.reduce((s,x)=>s+x.n,0), quienes=R.bandejas.length, casos=n=>`${fmt(n)} ${n===1?'caso':'casos'}`;
  const de=`de la bandeja de ${quienes===1?'una asesora':fmt(quienes)+' asesoras'}`, seVan=R.gestionadosDe.reduce((s,x)=>s+x.n,0);
  $('modal').innerHTML = `<div class="modal-bg" data-onclick="if(event.target===this)STAapp.cerrarBorrado()"><div class="modal sta-elim" role="dialog" aria-modal="true" aria-label="Eliminar carga" style="width:min(560px,100%)">
    <header><h3>Eliminar carga</h3><button class="x" aria-label="Cerrar" data-onclick="STAapp.cerrarBorrado()">×</button></header>
    <div class="bd">
      <p style="margin-top:0"><b>${esc(cg.archivo||'')}</b><br><span class="muted">Cargada el ${verFecha(cg.fecha,true)}</span></p>
      ${aviso?`<div class="msg err" style="margin:0 0 12px">${esc(aviso)}</div>`:''}
      <div class="kpis sta-rev" style="margin:0 0 12px">${[['Disponibles',p.sinAsignar],['En bandejas',p.asignadoPendiente],['Gestionados',p.gestionado],['Fuera de gestión',p.fuera]].map(([a,b])=>`<div class="kpi"><small>${a}</small><b>${fmt(b)}</b></div>`).join('')}</div>
      <div class="msg ${en?'err':'ok'}" style="margin:0 0 12px">${en?`<b>${en===1?'Sale':'Salen'} ${casos(en)} ${de}:</b> ${listaDe(R.bandejas)}.`:'Ningún caso de esta carga está en la bandeja de una asesora.'}</div>
      <p class="muted">Se borran de la base ${casos(R.eliminados)} de los que entraron con esta carga${R.conservados?` y se conservan ${fmt(R.conservados)} gestionados`:''}.${seVan?` También se borran gestionados: ${listaDe(R.gestionadosDe)}.`:''}</p>
      ${R.vuelvenARetirados||R.seQuedan?`<p class="muted">Los que esta carga reactivó no se borran: vuelven a quedar retirados <b>${fmt(R.vuelvenARetirados)}</b>${R.seQuedan?` y se quedan en la STA <b>${fmt(R.seQuedan)}</b>, porque ya tienen una gestión nueva o su retiro se devolvió`:''}.</p>`:''}
      ${p.gestionado?`<label class="sta-op"><input type="checkbox" id="conservarGes" ${borrando.conservar?'checked':''} data-onchange="STAapp.conservarAlBorrar(this.checked)"><span>Conservar los ${fmt(p.gestionado)} casos ya gestionados (con su codificación)</span></label>`:''}
      ${en?`<label class="sta-op"><input type="checkbox" id="borrarOk" data-onchange="STAapp.siBorrar(this.checked)"><span><b>Sí, sacar ${casos(en)} ${de}</b></span></label>`:''}
      <p class="muted" style="font-size:12px;margin-bottom:0">Después podrás volver a montar la base correcta; los números eliminados se cargarán como nuevos.</p>
    </div>
    <footer><button class="btn" data-onclick="STAapp.cerrarBorrado()">Cancelar</button><button class="btn peligro sta-borrar" id="borrarSi" ${en?'disabled':''} data-onclick="STAapp.borrarCarga()">${en?`Eliminar y sacar ${casos(en)} de bandejas`:'Eliminar'}</button></footer>
  </div></div>`;
}
async function borrarCarga(){
  const b=borrando; if(!b||!b.firma) return; const {firma}=b; b.firma=''; // un doble clic no la elimina dos veces
  let r; try{ r=await API.borrarCarga(b.id,b.conservar,firma); }catch(e){
    if(e.status===409&&borrando===b&&/cambiaron desde la revisión/.test(e.message)){ await refrescar(); if(S.cargas.some(c=>c.id===b.id&&!c.eliminadaAt)) return revisarBorrado(e.message); }
    if(borrando===b) cerrarBorrado(); toast('No se pudo eliminar: '+e.message); await refrescar(); pintarBase(); return; }
  cerrarBorrado(); await refrescar(); pintarBase();
  $('cargaMsg').innerHTML=`<div class="msg ok">Se eliminaron <b>${r.eliminados}</b> casos de la carga.${r.conservados?` Se conservaron <b>${r.conservados}</b> gestionados.`:''}${r.vuelvenARetirados?` Reactivados que volvieron a quedar retirados: <b>${r.vuelvenARetirados}</b>.`:''}${r.seQuedan?` Reactivados que se quedan en la STA: <b>${r.seQuedan}</b>.`:''}</div>`;
}
async function descargarCarga(id){
  const a=await API.archivoCarga(id); if(!a){ toast('No se pudo descargar el archivo'); return; }
  // 16/12/2026: sin los casos retirados. Se piden en el momento (la pantalla pudo abrirse antes del retiro) y se buscan por
  // número: una base acumulada trae también los que entraron con otra carga.
  let ret; try{ ret=await numerosRetirados(); }catch(e){ toast('No se pudo descargar el archivo: '+e.message); return; }
  let quitadas=null; // filas retiradas que traía el archivo (null = no se pudo leer)
  const sinExt=String(a.nombre).replace(/\.(xlsx|xlsm|xls|csv)$/i,'');
  try{
    const wb=XLSX.read(a.datos,{type:'array',cellDates:true}), hoja=wb.SheetNames[0];
    const todas=XLSX.utils.sheet_to_json(wb.Sheets[hoja],{header:1,defval:'',raw:true}), quedan=sinRetirados(todas,ret);
    quitadas=todas.length-quedan.length;
    const H=await historialPorCaso(); if(!H) throw new Error('sin historial');
    const filas=filasConHistorial(quedan,H);
    if(!filas) throw new Error('sin la columna Numero Autorizacion');
    wb.Sheets[hoja]=XLSX.utils.aoa_to_sheet(filas,{cellDates:true});
    XLSX.writeFile(wb,sinExt+' (con historial).xlsx');
  }catch(e){
    // Con casos retirados (o si no se sabe), nunca el original: los traería (16/12/2026).
    if(ret.size&&quitadas!==0){ toast('No se pudo preparar el archivo sin los casos retirados: '+e.message); return; }
    // Sin historial (archivo que no se pudo leer): se descarga el original, como antes.
    const u=URL.createObjectURL(new Blob([a.datos])), en=document.createElement('a'); en.href=u; en.download=a.nombre;
    document.body.appendChild(en); en.click(); en.remove(); setTimeout(()=>URL.revokeObjectURL(u),1000);
    toast('Se descargó el archivo original, sin el historial');
  }
}
function descargarPlantilla(){
  if(typeof XLSX==='undefined'){ toast('No se pudo preparar el archivo de Excel'); return; }
  const ws=XLSX.utils.aoa_to_sheet([CAMPOS.slice()]); ws['!cols']=CAMPOS.map(c=>({wch:Math.max(14,c.length+2)}));
  const wb=XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb,ws,'Base STA'); XLSX.writeFile(wb,'Plantilla_base_STA.xlsx');
}
// Pedido de Edwin (25/11): «Actualizar estado». Lee Numero Autorizacion y Estado; el resto lo hace el servidor.
async function procesarEstados(file){
  const box=$('estadoMsg'); box.innerHTML=`<div class="msg warn">Leyendo ${esc(file.name)}…</div>`;
  let filas; try{ filas=await leerArchivo(file); }catch(e){ box.innerHTML=`<div class="msg err">No se pudo leer el archivo: ${esc(e.message)}</div>`; return; }
  const hi=filas.findIndex(r=>r.some(h=>normHeader(h)==='numero autorizacion'));
  if(hi<0){ box.innerHTML='<div class="msg err">No encontré la columna <b>Numero Autorizacion</b> en el archivo.</div>'; return; }
  const iN=filas[hi].findIndex(h=>normHeader(h)==='numero autorizacion'), iE=filas[hi].findIndex(h=>normHeader(h)==='estado');
  if(iE<0){ box.innerHTML='<div class="msg err">No encontré la columna <b>Estado</b> en el archivo.</div>'; return; }
  const objs=[];
  for(let r=hi+1;r<filas.length;r++){ const f=filas[r]; if(!f || f.every(v=>v===''||v==null)) continue;
    const n=f[iN], e=f[iE]; objs.push({numero:typeof n==='number'?n:String(n??'').trim(), estado:String(e??'').trim()}); }
  if(!objs.length){ box.innerHTML='<div class="msg err">El archivo no tiene filas.</div>'; return; }
  box.innerHTML=`<div class="msg warn">Actualizando ${objs.length.toLocaleString('es-CO')} estados…</div>`;
  let R; try{ R=await API.estados(file.name, objs); }catch(e){ box.innerHTML=`<div class="msg err">No se pudo actualizar: ${esc(e.message)}</div>`; return; }
  await refrescar(); pintarBase();
  const cambios=Object.entries(R.cambios||{});
  box.innerHTML=`<div class="msg ok">${esc(R.mensaje)}.</div>`
    + (cambios.length?`<div class="msg ok" style="font-size:13px">${cambios.map(([k,n])=>`${esc(k)}: <b>${n}</b>`).join(' · ')}</div>`:'')
    + (R.sinNum||R.sinEstado||R.repetidos?`<div class="msg warn">${[R.sinNum?R.sinNum+' sin número':'',R.sinEstado?R.sinEstado+' sin estado':'',R.repetidos?R.repetidos+' repetidas en el archivo (cuenta la primera)':''].filter(Boolean).join(' · ')}.</div>`:'')
    + (R.noExisten?`<div class="msg err"><b>${R.noExisten.toLocaleString('es-CO')}</b> números de autorización no existen en la base y no se crearon:<br><span class="sta-no-existen">${R.noExistenLista.map(esc).join(', ')}${R.noExisten>R.noExistenLista.length?' …':''}</span></div>`:'')
    + avisoNumeros(R,['actualizó','actualizaron']);
}
function descargarPlantillaEstado(){
  if(typeof XLSX==='undefined'){ toast('No se pudo preparar el archivo de Excel'); return; }
  const ws=XLSX.utils.aoa_to_sheet([['Numero Autorizacion','Estado']]); ws['!cols']=[{wch:22},{wch:18}];
  const wb=XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb,ws,'Actualizar estado'); XLSX.writeFile(wb,'Plantilla_actualizar_estado_STA.xlsx');
}
let histPendiente=null;
async function revisarHistorico(file){
  const box=$('histMsg'); histPendiente=null; box.innerHTML=`<div class="msg warn">Leyendo ${esc(file.name)}…</div>`;
  let filas; try{ filas=await leerArchivo(file); }catch(e){ box.innerHTML=`<div class="msg err">No se pudo leer el archivo: ${esc(e.message)}</div>`; return; }
  const hi=filas.findIndex(r=>r.some(h=>normHeader(h)==='numero autorizacion'));
  if(hi<0){ box.innerHTML='<div class="msg err">No encontré la columna <b>Numero Autorizacion</b> en el archivo.</div>'; return; }
  const enc=filas[hi].map(normHeader), col=(...ns)=>enc.findIndex(h=>ns.includes(h));
  const iC=col('codificacion'), iO=col('observacion'), iF=col('fecha gestion','fecha'), iA=col('asesor');
  const faltan=[[iC,'CODIFICACION'],[iF,'FECHA GESTION'],[iA,'ASESOR']].filter(([i])=>i<0).map(([,n])=>n);
  if(faltan.length){ box.innerHTML=`<div class="msg err">Faltan columnas de la gestión: <b>${faltan.join(', ')}</b>.</div>`; return; }
  const base=CAMPOS.map(c=>[c,enc.indexOf(normHeader(c))]);
  const objs=[];
  for(let r=hi+1;r<filas.length;r++){ const f=filas[r]; if(!f || f.every(v=>v===''||v==null)) continue;
    const o={}; base.forEach(([c,i])=>{ let v=i<0?'':f[i]; if(CAMPOS_FECHA.includes(c)) v=aFecha(v); else if(v instanceof Date) v=isoLocal(v); else v=typeof v==='string'?v.trim():v; o[c]=v; });
    const fg=aFecha(f[iF]); o.fechaGestion=fg?String(fg).slice(0,10):''; o.codificacion=String(f[iC]??'').trim(); o.observacion=iO<0?'':(f[iO] instanceof Date?isoLocal(f[iO]).slice(0,10):String(f[iO]??'').trim()); o.asesor=String(f[iA]??'').trim();
    objs.push(o); }
  if(!objs.length){ box.innerHTML='<div class="msg err">El archivo no tiene filas.</div>'; return; }
  box.innerHTML=`<div class="msg warn">Revisando ${objs.length.toLocaleString('es-CO')} filas…</div>`;
  let R; try{ R=await API.historico(file.name, objs, true); }catch(e){ box.innerHTML=`<div class="msg err">No se pudo revisar: ${esc(e.message)}</div>`; return; }
  histPendiente={ nombre:file.name, objs };
  box.innerHTML=resumenHistorico(R)+(R.nuevos?`<div class="fila" style="margin-top:8px"><button type="button" class="btn pri" data-onclick="STAapp.confirmarHistorico()">Cargar ${R.nuevos.toLocaleString('es-CO')} casos</button><button type="button" class="btn" data-onclick="STAapp.cancelarHistorico()">Cancelar</button></div>`:'');
}
function resumenHistorico(R){
  const lista=(o)=>Object.entries(o||{}).sort((a,b)=>b[1]-a[1]).map(([k,n])=>`${esc(k)}: <b>${n}</b>`).join(' · ');
  return `<div class="msg ${R.dryRun?'warn':'ok'}">${esc(R.mensaje)}.</div>`
    + (Object.keys(R.porEstado||{}).length?`<div class="msg ok" style="font-size:13px">Por estado: ${lista(R.porEstado)}. Citas (Agenda InConexion = 1): <b>${R.citas}</b>.</div>`:'')
    + (R.sinAsesor?`<div class="msg err">Asesoras sin usuario en la plataforma (no entran): ${lista(R.asesoresSinUsuario)}</div>`:'')
    + (Object.keys(R.codificacionDesconocida||{}).length?`<div class="msg warn">Codificaciones que no están en la lista: ${lista(R.codificacionDesconocida)}</div>`:'')
    + (R.sinNum||R.sinFecha?`<div class="msg warn">${R.sinNum?R.sinNum+' sin número':''}${R.sinNum&&R.sinFecha?' · ':''}${R.sinFecha?R.sinFecha+' sin fecha de gestión':''}.</div>`:'')
    + avisoNumeros(R,['carga','cargan']);
}
async function confirmarHistorico(){
  if(!histPendiente) return; const box=$('histMsg'), p=histPendiente; histPendiente=null;
  box.innerHTML=`<div class="msg warn">Cargando ${esc(p.nombre)}…</div>`;
  let R; try{ R=await API.historico(p.nombre, p.objs, false); }catch(e){ box.innerHTML=`<div class="msg err">No se pudo cargar: ${esc(e.message)}</div>`; return; }
  await refrescar(); pintarBase(); box.innerHTML=resumenHistorico(R);
}
function cancelarHistorico(){ histPendiente=null; $('histMsg').innerHTML='<div class="msg warn">No se cargó nada.</div>'; }
// Fase E5: una fila de Excel por caso (las mismas columnas de «Exportar a Excel», más el archivo de su carga).
function filaExcelSTA(c){ const o={}; S.columnas.forEach(k=>o[k]=CAMPOS_FECHA.includes(k)?verFecha(c[k],k==='Fecha Ingreso Sta'):c[k]);
  o['Agente asignado']=c._agente?nombreAgente(c._agente):''; o['Fecha asignación']=verFecha(c._asignado,true);
  o['Estado gestión']=c._estado==='fuera'?'Fuera de gestión':!c._agente?'Sin asignar':(c._estado==='gestionado'?'Gestionado':'Pendiente');
  o['Tipificación']=c._tipi; o['Citas agendadas']=c._citas||''; o['Observación']=c._obs; o['Fecha gestión']=c._fg?verFecha(c._fg):''; o['Hora gestión']=c._fg?c._fg.slice(11,19):'';
  o['Fecha carga']=verFecha(c._carga,true); const cg=S.cargas.find(x=>x.id===c._cargaId); o['Archivo de carga']=cg?cg.archivo:''; return o; }
function nombreArchivoSTA(s){ return String(s).replace(/[^0-9A-Za-zÁÉÍÓÚÑáéíóúñ _.-]+/g,'-').slice(0,90)+'.xlsx'; }
function opcionesServicio(servs,sel){ return '<option value="">Todos los servicios</option>'+servs.map(x=>'<option value="'+esc(x)+'"'+(x===sel?' selected':'')+'>'+esc(x)+'</option>').join(''); }
function pintarExtrasBase(){
  const k=[...$('kpisBase').querySelectorAll('.kpi')].find(x=>(x.querySelector('small')||{}).textContent==='Sin asignar');
  if(k&&!k.querySelector('button')) k.insertAdjacentHTML('beforeend','<button class="btn sm" type="button" style="margin-top:8px" data-onclick="STAapp.verSinAsignar()">Ver listado</button>');
  const sel=$('dbServ'); if(!sel) return; const v=sel.value, servs=serviciosSTA(Object.values(S.casos));
  sel.innerHTML=opcionesServicio(servs,servs.includes(v)?v:'');
}
async function descargarBases(){
  await refrescar(); // 16/12/2026: con los casos de este momento
  const d=$('dbDesde').value, h=$('dbHasta').value, sv=$('dbServ').value;
  if(d&&h&&d>h) return toast('La fecha «Cargadas desde» no puede ser posterior a «Hasta»');
  const l=Object.values(S.casos).filter(c=>{ const f=String(c._carga||'').slice(0,10); return c._cargaId!=null&&(!d||f>=d)&&(!h||f<=h)&&(!sv||String(c['Servicio']||'').trim()===sv); });
  if(!l.length) return toast('No hay casos cargados con esos filtros');
  const ws=XLSX.utils.json_to_sheet(l.map(filaExcelSTA)), wb=XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb,ws,'Bases STA');
  XLSX.writeFile(wb,nombreArchivoSTA('Bases_STA_'+(d||'inicio')+'_a_'+(h||ahora().slice(0,10))+(sv?'_'+sv:'')));
  toast(l.length.toLocaleString('es-CO')+' casos descargados');
}
function sinAsignarLista(sinUlt){ // sinUlt: sin aplicar «Última codificación» (para armar sus opciones)
  const sv=($('saServ')||{}).value||''; return Object.values(S.casos).filter(c=>!c._agente&&c._estado==='pendiente'&&(!sv||String(c['Servicio']||'').trim()===sv)&&(sinUlt||pasaUltima(c,($('saUlt')||{}).value||''))); }
function verSinAsignar(){
  const servs=serviciosSTA(Object.values(S.casos).filter(c=>!c._agente&&c._estado==='pendiente'));
  $('modal').innerHTML='<div class="modal-bg" data-onclick="if(event.target===this)STAapp.cerrarModal()"><div class="modal" role="dialog" aria-modal="true" aria-labelledby="saTit" style="width:min(1000px,100%)">'
    +'<header><h3 id="saTit">Casos sin asignar (disponibles)</h3><button class="x" type="button" aria-label="Cerrar" data-onclick="STAapp.cerrarModal()">×</button></header>'
    +'<div class="bd"><div class="fila" style="align-items:flex-end;margin-bottom:10px">'
    +'<label class="f">Servicio<select class="inp" id="saServ" data-onchange="STAapp.pintarSinAsignar()">'+opcionesServicio(servs,'')+'</select></label>'
    +'<label class="f">Última codificación<select class="inp" id="saUlt" data-onchange="STAapp.pintarSinAsignar()"></select></label>'
    +'<span style="flex:1"></span><button class="btn pri" type="button" data-onclick="STAapp.exportarSinAsignar()">Exportar (Excel)</button></div>'
    +'<p class="muted" id="saInfo" style="margin:0 0 8px"></p><div id="saTabla"></div></div></div></div>';
  pintarSinAsignar();
  const s=$('saServ'); if(s) s.focus();
}
function pintarSinAsignar(){
  const su=$('saUlt'), v=su.value; su.innerHTML=opcionesUltima(sinAsignarLista(true),v);
  const l=sinAsignarLista(), max=200, vis=l.slice(0,max);
  $('saInfo').textContent=l.length.toLocaleString('es-CO')+' casos sin asignar'+(v?' '+textoUltima(v):'')+(l.length>max?' · se muestran los primeros '+max+'; «Exportar» descarga todos.':'');
  $('saTabla').innerHTML=l.length?'<div class="tw" style="max-height:420px"><table><thead><tr><th>Numero Autorizacion</th><th>Entidad</th><th>Servicio</th><th>Descripcion Cups</th><th>Estado</th><th>Última codificación</th><th>Fecha Ingreso Sta</th><th>Fecha Expiracion</th></tr></thead><tbody>'
    +vis.map(c=>'<tr><td class="nw">'+esc(c['Numero Autorizacion'])+'</td><td>'+esc(c['Entidad']||'')+'</td><td>'+esc(c['Servicio']||'')+'</td><td>'+esc(c['Descripcion Cups']||'')+'</td><td>'+esc(c['Estado']||'')+'</td><td>'+(c._ult?tagTipi(c._ult.tipi)+'<br><small class="muted nw">'+mesUltima(String(c._ult.fg).slice(0,7))+'</small>':'<span class="muted">Sin gestiones</span>')+'</td><td class="nw">'+verFecha(c['Fecha Ingreso Sta'],true)+'</td><td class="nw">'+verFecha(c['Fecha Expiracion'])+'</td></tr>').join('')
    +'</tbody></table></div>':'<div class="card vacio">No hay casos sin asignar con ese filtro.</div>';
}
async function exportarSinAsignar(){
  await refrescar(); if($('saTabla')) pintarSinAsignar(); // 16/12/2026
  const l=sinAsignarLista(), sv=($('saServ')||{}).value||''; if(!l.length) return toast('No hay casos para exportar');
  const ult=($('saUlt')||{}).value||'', filas=l.map(c=>Object.assign(filaExcelSTA(c),{'Última codificación':c._ult?c._ult.tipi:'', 'Mes última codificación':c._ult?mesUltima(String(c._ult.fg).slice(0,7)):''}));
  const ws=XLSX.utils.json_to_sheet(filas), wb=XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb,ws,'Sin asignar');
  XLSX.writeFile(wb,nombreArchivoSTA('Sin_asignar_STA_'+ahora().slice(0,10)+(sv?'_'+sv:'')+(ult?'_'+textoUltima(ult).replace('con última codificación ',''):'')));
}
// 16/12/2026 (pedido de Edwin): «Retirar autorizaciones», solo el administrador (S.puedeRetirar lo dice el servidor).
let retiroPendiente=null;
function pintarRetirar(){
  const card=$('cardRetirar'); if(!card) return;
  card.classList.toggle('hidden', !S.puedeRetirar);
  if(S.puedeRetirar) pintarRetiros();
}
async function pintarRetiros(){
  let r; try{ r=await API.retiros(); }catch(e){ $('retLista').innerHTML=`<div class="msg err">No se pudo leer la lista de retiros: ${esc(e.message)}</div>`; return; }
  const l=(r&&r.retiros)||[];
  $('retLista').innerHTML = l.length ? `<h4 style="margin:14px 0 6px">Retiros hechos</h4><div class="tw" style="max-height:260px"><table><thead><tr><th>Fecha y hora</th><th>Archivo</th><th>Motivo</th><th>Quién</th><th>Casos retirados</th><th></th></tr></thead><tbody>${l.map(x=>`<tr><td class="nw">${verFecha(x.fecha,true)}</td><td>${esc(x.archivo)}</td><td>${esc(x.motivo)}</td><td>${esc(x.por)}</td><td>${(x.devueltoAt?x.retirados:x.actuales).toLocaleString('es-CO')}${x.conservarGestionados?' <small class="muted">(gestionados conservados)</small>':''}${!x.devueltoAt&&x.reactivados?` <small class="muted">(${x.reactivados.toLocaleString('es-CO')} reactivado${x.reactivados===1?'':'s'} por una carga)</small>`:''}</td><td class="nw">${x.devueltoAt?`<span class="tag">Devuelto</span> <span class="muted" style="font-size:12px">${verFecha(x.devueltoAt,true)}${x.devueltoPor?' · '+esc(x.devueltoPor):''}</span>`:x.deUnion?'<span class="muted" style="font-size:12px">Se devuelve con «Revertir» la unión</span>':`<button class="btn sm" type="button" data-onclick="STAapp.devolverRetiro('${x.id}')">Devolver</button>`}</td></tr>`).join('')}</tbody></table></div>` : '';
}
function numerosDelExcel(filas){
  const hi=filas.findIndex(r=>(r||[]).some(h=>normHeader(h)==='numero autorizacion'));
  if(hi<0) return null;
  const iN=filas[hi].findIndex(h=>normHeader(h)==='numero autorizacion'), out=[];
  for(let r=hi+1;r<filas.length;r++){ const f=filas[r]; if(!f||f.every(v=>v===''||v==null)) continue; const n=f[iN]; out.push(typeof n==='number'?n:String(n??'').trim()); }
  return out;
}
async function procesarRetiro(file){
  const box=$('retMsg'); retiroPendiente=null; box.innerHTML=`<div class="msg warn">Leyendo ${esc(file.name)}…</div>`;
  let filas; try{ filas=await leerArchivo(file); }catch(e){ box.innerHTML=`<div class="msg err">No se pudo leer el archivo: ${esc(e.message)}</div>`; return; }
  const numeros=numerosDelExcel(filas);
  if(!numeros){ box.innerHTML='<div class="msg err">No encontré la columna <b>Numero Autorizacion</b> en el archivo.</div>'; return; }
  if(!numeros.length){ box.innerHTML='<div class="msg err">El archivo no tiene filas.</div>'; return; }
  const conservar=$('retConservar').checked;
  box.innerHTML=`<div class="msg warn">Revisando ${numeros.length.toLocaleString('es-CO')} números (no se cambia nada)…</div>`;
  let R; try{ R=await API.retirar(file.name, numeros, $('retMotivo').value, conservar, true); }catch(e){ box.innerHTML=`<div class="msg err">No se pudo revisar: ${esc(e.message)}</div>`; return; }
  retiroPendiente=R.aRetirar?{ nombre:file.name, numeros, conservar }:null;
  box.innerHTML=resumenRetiro(R)+(R.aRetirar?`<div class="fila" style="margin-top:8px"><button type="button" class="btn peligro" data-onclick="STAapp.confirmarRetiro()">Retirar ${R.aRetirar.toLocaleString('es-CO')} casos</button><button type="button" class="btn" data-onclick="STAapp.cancelarRetiro()">Cancelar</button></div>`:'');
}
function resumenRetiro(R){
  const n=v=>Number(v||0).toLocaleString('es-CO'), p=R.porParte||{};
  const lista=o=>Object.entries(o||{}).sort((a,b)=>b[1]-a[1]).map(([k,v])=>`${esc(k)}: <b>${n(v)}</b>`).join(' · ');
  return `<div class="msg ${R.dryRun?'warn':'ok'}">${esc(R.mensaje)}.</div>`
    + `<div class="kpis sta-retirar-kpis">${[['Sin asignar',p.sinAsignar],['Asignados pendientes',p.asignadoPendiente],['Gestionados',p.gestionado],['Fuera de gestión',p.fuera]].map(([a,b])=>`<div class="kpi"><small>${a}</small><b>${n(b)}</b></div>`).join('')}</div>`
    + (R.gestiones||R.citas?`<div class="msg warn" style="font-size:13px">${n(R.gestiones)} gestiones de su historial dejan de verse (no se borran) y ${n(R.citas)} citas salen de las gráficas.</div>`:'')
    + (R.rellamadasPendientes?`<div class="msg warn" style="font-size:13px">${n(R.rellamadasPendientes)} «volver a llamar» pendientes dejan de avisar.</div>`:'')
    + (Object.keys(R.porAsesora||{}).length?`<div class="msg warn" style="font-size:13px">Salen de la bandeja de: ${lista(R.porAsesora)}</div>`:'')
    + (Object.keys(R.porCarga||{}).length?`<div class="msg ok" style="font-size:13px">Por carga: ${lista(R.porCarga)}</div>`:'')
    + (R.noExisten?`<div class="msg err"><b>${n(R.noExisten)}</b> números no existen en la base:<br><span class="sta-no-existen">${(R.noExistenLista||[]).map(esc).join(', ')}${R.noExisten>(R.noExistenLista||[]).length?' …':''}</span></div>`:'')
    + (R.sinNum||R.repetidos?`<div class="msg warn">${[R.sinNum?n(R.sinNum)+' sin número':'',R.repetidos?n(R.repetidos)+' repetidos en el archivo (cuenta uno)':''].filter(Boolean).join(' · ')}.</div>`:'')
    + avisoNumeros(R,['retira','retiran']);
}
async function confirmarRetiro(){
  if(!retiroPendiente) return;
  const p=retiroPendiente, box=$('retMsg'), motivo=$('retMotivo').value.trim();
  if(p.conservar!==$('retConservar').checked){ cancelarRetiro(true); return; }
  if(!motivo){ toast('Escribe el motivo del retiro'); $('retMotivo').focus(); return; }
  if(!await confirmar('¿Retirar estos casos de la STA? Salen de toda la plataforma; si una carga nueva trae alguno, se reactiva. Antes se hace un respaldo completo de la base, y «Devolver» los regresa tal como estaban.',{titulo:'Retirar autorizaciones',ok:'Retirar',peligro:true})) return;
  retiroPendiente=null; box.innerHTML='<div class="msg warn">Haciendo el respaldo de la base y retirando…</div>';
  let R; try{ R=await API.retirar(p.nombre, p.numeros, motivo, p.conservar, false); }catch(e){ box.innerHTML=`<div class="msg err">No se pudo retirar: ${esc(e.message)}</div>`; return; }
  await refrescar(); pintarBase();
  box.innerHTML=resumenRetiro(R)+(R.respaldo?`<div class="msg ok" style="font-size:13px">Respaldo completo de la base antes del retiro: ${esc(R.respaldo)}</div>`:'');
}
function cancelarRetiro(cambio){
  if(cambio&&!retiroPendiente) return;
  retiroPendiente=null;
  $('retMsg').innerHTML=cambio?'<div class="msg warn">Cambiaste la opción de los gestionados: vuelve a cargar el archivo para revisarlo otra vez.</div>':'<div class="msg warn">No se retiró nada.</div>';
}
async function devolverRetiro(id){
  let R; try{ R=await API.devolverRetiro(id,true); }catch(e){ toast('No se pudo revisar el retiro: '+e.message); return; }
  if(!await confirmar(`¿Devolver ${R.aDevolver.toLocaleString('es-CO')} casos a la STA? Vuelven tal como estaban (asesora, gestión y estado). Casos en la STA: ${R.totalAntes.toLocaleString('es-CO')} → ${R.totalDespues.toLocaleString('es-CO')}.`,{titulo:'Devolver retiro',ok:'Devolver'})) return;
  const r=await accion(()=>API.devolverRetiro(id,false),'No se pudo devolver'); await refrescar(); pintarBase(); if(r) toast(r.mensaje);
}
// 24/12/2026 (pedido de Edwin): «Corregir números de autorización», solo el administrador (el mismo permiso que «Retirar autorizaciones»).
let correccionPendiente=null;
function pintarCorregir(){
  const card=$('cardCorregir'); if(!card) return;
  card.classList.toggle('hidden', !S.puedeRetirar);
  if(S.puedeRetirar){ pintarCorrecciones(); pintarUniones(); pintarEntidades(); } // 29/12/2026: + unir repetidos y la entidad
}
async function pintarCorrecciones(){
  let r; try{ r=await API.correcciones(); }catch(e){ $('corLista').innerHTML=`<div class="msg err">No se pudo leer la lista de correcciones: ${esc(e.message)}</div>`; return; }
  const l=(r&&r.correcciones)||[];
  $('corLista').innerHTML = l.length ? `<h4 style="margin:14px 0 6px">Correcciones hechas</h4><div class="tw" style="max-height:260px"><table><thead><tr><th>Fecha y hora</th><th>Archivo</th><th>Motivo</th><th>Quién</th><th>Números corregidos</th><th></th></tr></thead><tbody>${l.map(x=>`<tr><td class="nw">${verFecha(x.fecha,true)}</td><td>${esc(x.archivo)}</td><td>${esc(x.motivo)}</td><td>${esc(x.por)}</td><td>${fmt(x.corregidos)}</td><td class="nw">${x.revertidaAt?`<span class="tag">${x.revertidos<x.corregidos?'Revertidos '+fmt(x.revertidos):'Revertida'}</span> <span class="muted" style="font-size:12px">${verFecha(x.revertidaAt,true)}${x.revertidaPor?' · '+esc(x.revertidaPor):''}</span>`:`<button class="btn sm" type="button" data-onclick="STAapp.revertirCorreccion('${x.id}')">Revertir</button>`}</td></tr>`).join('')}</tbody></table></div>` : '';
}
// Solo la hoja «Corregir», por posición: columna A, el número guardado; columna B, el real. Las filas de arriba sin un número son títulos.
function leerPares(file){
  return new Promise((ok,ko)=>{ const r=new FileReader();
    r.onload=e=>{ try{ const wb=XLSX.read(new Uint8Array(e.target.result),{type:'array'}), hoja=wb.SheetNames.find(n=>normHeader(n)==='corregir');
      if(!hoja) throw new Error('no tiene una hoja llamada «Corregir»');
      const ws=wb.Sheets[hoja], R=XLSX.utils.decode_range(ws['!ref']||'A1'), pares=[], digitos=/^\d+$/;
      const texto=c=>!c||c.v==null?'':typeof c.v==='number'&&!Number.isSafeInteger(c.v)?String(c.w||c.v):String(c.v).trim();
      for(let f=R.s.r+1;f<=R.e.r+1;f++){ const antes=texto(ws['A'+f]), real=texto(ws['B'+f]);
        if((!antes&&!real)||(!pares.length&&!digitos.test(antes)&&!digitos.test(real))) continue;
        pares.push({fila:f,antes,real}); }
      ok(pares); }catch(err){ ko(err); } };
    r.onerror=()=>ko(r.error); r.readAsArrayBuffer(file); });
}
async function procesarCorreccion(file){
  const box=$('corMsg'); correccionPendiente=null; box.innerHTML=`<div class="msg warn">Leyendo ${esc(file.name)}…</div>`;
  if(typeof asegurarXLSX==='function'){ try{ await asegurarXLSX(); }catch(e){ box.innerHTML='<div class="msg err">No se pudo cargar el lector de Excel. Revisa la conexión e inténtalo de nuevo.</div>'; return; } } // carga al abrir la STA: puede que aún no haya terminado
  let pares; try{ pares=await leerPares(file); }catch(e){ box.innerHTML=`<div class="msg err">No se pudo leer el archivo: ${esc(e.message)}</div>`; return; }
  if(!pares.length){ box.innerHTML='<div class="msg err">La hoja «Corregir» no trae números.</div>'; return; }
  box.innerHTML=`<div class="msg warn">Revisando ${fmt(pares.length)} filas (no se cambia nada)…</div>`;
  let R; try{ R=await API.corregir(file.name, pares, $('corMotivo').value, true); }catch(e){ box.innerHTML=`<div class="msg err">No se pudo revisar: ${esc(e.message)}</div>`; return; }
  const puede=R.aCorregir>0&&!R.invalidos;
  correccionPendiente=puede?{ nombre:file.name, pares, firma:R.firma }:null;
  box.innerHTML=resumenCorreccion(R)+(puede?`<div class="fila" style="margin-top:8px"><button type="button" class="btn pri" data-onclick="STAapp.confirmarCorreccion()">Corregir ${fmt(R.aCorregir)} ${R.aCorregir===1?'número':'números'}</button><button type="button" class="btn" data-onclick="STAapp.cancelarCorreccion()">Cancelar</button></div>`:'');
}
function resumenCorreccion(R){
  const p=R.porParte||{}, DONDE={sinAsignar:'Sin asignar',asignadoPendiente:'Pendiente',gestionado:'Gestionado',fuera:'Fuera de gestión',retirado:'Retirado',eliminado:'Se eliminó con su carga'};
  const caso=(n,o)=>`<td class="nw"><b>${esc(n)}</b></td><td>${DONDE[o.parte]||''}${o.asesora?' · '+esc(o.asesora):''}</td><td>${esc(o.estado||'')}</td><td>${fmt(o.gestiones||0)}</td><td>${fmt(o.citas||0)}</td>`;
  const mas=(n,l)=>n>l.length?` … y ${fmt(n-l.length)} más`:'';
  return `<div class="msg ${R.dryRun?'warn':'ok'}">${esc(R.mensaje)}.</div>`
    + `<div class="kpis sta-retirar-kpis">${[[R.dryRun?'Se corrigen':'Corregidos',R.dryRun&&R.invalidos?0:R.aCorregir],['El número real ya existe',R.chocan],['No aparecen',R.noAparecen],['Filas rechazadas',R.invalidos]].map(([a,b])=>`<div class="kpi"><small>${a}</small><b>${fmt(b)}</b></div>`).join('')}</div>`
    + (R.invalidos?`<div class="msg err"><b>Con este archivo no se corrige nada.</b> Estas filas no son el mismo número sin los ceros de adelante; revisa que el archivo no tenga las filas corridas:<ul class="sta-cor-malas">${R.invalidosLista.slice(0,50).map(x=>`<li>${x.fila?'Fila '+fmt(x.fila)+': ':''}${esc(x.antes||'(vacío)')} → ${esc(x.real||'(vacío)')}, ${esc(x.motivo)}</li>`).join('')}</ul>${mas(R.invalidos,R.invalidosLista.slice(0,50))}</div>`:'')
    + (R.aCorregir?`<div class="msg ok" style="font-size:13px">Casos activos: <b>${fmt(R.activos)}</b> (sin asignar ${fmt(p.sinAsignar||0)}, pendientes ${fmt(p.asignadoPendiente||0)}, gestionados ${fmt(p.gestionado||0)}, fuera de gestión ${fmt(p.fuera||0)}) · retirados: <b>${fmt(R.retirados)}</b>. Conservan lo suyo: <b>${fmt(R.conGestiones)}</b> con gestiones (${fmt(R.gestiones)}), <b>${fmt(R.conCitas)}</b> con citas (${fmt(R.citas)}) y <b>${fmt(R.conAsesora)}</b> con asesora.</div>`:'')
    + (R.chocan?`<h4 style="margin:14px 0 6px">El número real ya existe: no se toca ninguno de los dos</h4><div class="tw" style="max-height:320px"><table><thead><tr><th>Número guardado</th><th>Dónde está</th><th>Estado</th><th>Gestiones</th><th>Citas</th><th>Número real</th><th>Dónde está</th><th>Estado</th><th>Gestiones</th><th>Citas</th></tr></thead><tbody>${R.chocanLista.map(x=>`<tr>${caso(x.antes,x.guardado)}${caso(x.real,x.otro)}</tr>`).join('')}</tbody></table></div>${mas(R.chocan,R.chocanLista)}`:'')
    + (R.noAparecen?`<div class="msg warn"><b>${fmt(R.noAparecen)}</b> ${R.noAparecen===1?'número no aparece':'números no aparecen'} en la base:<br><span class="sta-no-existen">${R.noAparecenLista.map(esc).join(', ')}${mas(R.noAparecen,R.noAparecenLista)}</span></div>`:'')
    + (R.yaReales||R.repetidos?`<div class="msg warn">${[R.yaReales?fmt(R.yaReales)+(R.yaReales===1?' ya tenía':' ya tenían')+' el número real':'',R.repetidos?fmt(R.repetidos)+(R.repetidos===1?' fila repetida':' filas repetidas')+' en el archivo (cuenta una)':''].filter(Boolean).join(' · ')}.</div>`:'');
}
async function confirmarCorreccion(){
  if(!correccionPendiente) return;
  const p=correccionPendiente, box=$('corMsg'), motivo=$('corMotivo').value.trim();
  if(!motivo){ toast('Escribe el motivo de la corrección'); $('corMotivo').focus(); return; }
  if(!await confirmar('¿Corregir estos números? Cambia solo el número de autorización; los casos conservan todo lo demás. Antes se hace un respaldo completo de la base, y «Revertir» devuelve los números de antes.',{titulo:'Corregir números de autorización',ok:'Corregir'})) return;
  correccionPendiente=null; box.innerHTML='<div class="msg warn">Haciendo el respaldo de la base y corrigiendo…</div>';
  let R; try{ R=await API.corregir(p.nombre, p.pares, motivo, false, p.firma); }catch(e){ box.innerHTML=`<div class="msg err">No se pudo corregir: ${esc(e.message)}</div>`; return; }
  await refrescar(); pintarBase();
  box.innerHTML=resumenCorreccion(R)+(R.respaldo?`<div class="msg ok" style="font-size:13px">Respaldo completo de la base antes de corregir: ${esc(R.respaldo)}</div>`:'');
}
function cancelarCorreccion(){ correccionPendiente=null; $('corMsg').innerHTML='<div class="msg warn">No se corrigió nada.</div>'; }
async function revertirCorreccion(id){
  let R; try{ R=await API.revertirCorreccion(id,true); }catch(e){ toast('No se pudo revisar la corrección: '+e.message); return; }
  if(!R.aRevertir){ toast('No hay ningún caso para devolver: ya no están en la base, o su número anterior ya es de otro caso.'); return; }
  if(!await confirmar(`¿Devolver ${fmt(R.aRevertir)} ${R.aRevertir===1?'caso':'casos'} al número que ${R.aRevertir===1?'tenía':'tenían'} antes? Conservan todo lo demás, también las gestiones hechas después de corregir.`
    + (R.chocan?` Se quedan con el número real, porque el anterior ya es de otro caso: ${fmt(R.chocan)}.`:'')
    + (R.yaNoEstan?` Ya no están en la base: ${fmt(R.yaNoEstan)}.`:''),{titulo:'Revertir corrección',ok:'Revertir',peligro:true})) return;
  const r=await accion(()=>API.revertirCorreccion(id,false),'No se pudo revertir'); await refrescar(); pintarBase(); if(r) toast(r.mensaje);
}
// 24/12/2026: lo que hay que saber de los números de un archivo. que: lo que no se hizo con los redondeados, para una fila y para varias.
function avisoNumeros(R,que){
  const lista=(l,n)=>`<br><span class="sta-no-existen">${l.map(esc).join(', ')}${n>l.length?' …':''}</span>`;
  const ent=Object.entries(R.comoNumeroEn||{}).sort((a,b)=>b[1]-a[1]).map(([k,n])=>`${esc(k)}: ${fmt(n)}`).join(', ');
  return (R.redondeados?`<div class="msg err"><b>${fmt(R.redondeados)}</b> ${R.redondeados===1?'fila no se '+que[0]:'filas no se '+que[1]}: el número de autorización tiene más de 15 cifras y Excel le cambió las últimas, así que no es el real. Pide el archivo con la columna Numero Autorizacion como texto:${lista(R.redondeadosLista,R.redondeados)}</div>`:'')
    + (R.aparte?`<div class="msg err"><b>${fmt(R.aparte)}</b> ${R.aparte===1?'número queda aparte: es el':'números quedan aparte: cada uno es el'} de más de un caso de la base, con los ceros de adelante y sin ellos, y no se sabe cuál es. No se cambió ninguno de esos casos. Avísale al administrador:${lista(R.aparteLista.map(([viene,casos])=>viene+' (casos '+casos.join(' y ')+')'),R.aparte)}</div>`:'')
    + (R.conCeros?`<div class="msg warn"><b>${fmt(R.conCeros)}</b> ${R.conCeros===1?'caso ya estaba guardado':'casos ya estaban guardados'} sin los ceros de adelante que trae este archivo. No se ${R.conCeros===1?'creó':'crearon'} otra vez. El administrador ${R.conCeros===1?'le':'les'} pone el número completo en «Corregir números de autorización»:${lista(R.conCerosLista.map(([viene,guardado])=>guardado+' → '+viene),R.conCeros)}</div>`:'')
    + (R.comoNumero?`<div class="msg warn"><b>${fmt(R.comoNumero)}</b> ${R.comoNumero===1?'fila trae':'filas traen'} el número de autorización como número y no como texto (${ent}). Excel les pudo quitar los ceros de adelante. Pide la base con la columna Numero Autorizacion como texto.</div>`:'');
}
// 29/12/2026 (decisión de Edwin): «Unir casos repetidos», solo el administrador.
let repetidas=[], unionPendiente=null, entidadPendiente=null;
async function pintarUniones(){
  let r; try{ r=await API.uniones(); }catch(e){ $('uniLista').innerHTML=`<div class="msg err">No se pudo leer la lista de casos repetidos: ${esc(e.message)}</div>`; return; }
  repetidas=(r&&r.repetidas)||[]; const l=(r&&r.uniones)||[];
  $('uniLista').innerHTML=repetidas.length?repetidas.map((p,i)=>tablaPareja(p,i)).join(''):'<p class="muted" style="margin:0">Hoy no hay casos repetidos.</p>';
  $('uniHechas').innerHTML=l.length?`<h4 style="margin:14px 0 6px">Uniones hechas</h4><div class="tw" style="max-height:260px"><table><thead><tr><th>Fecha y hora</th><th>Se unió</th><th>Se quedó</th><th>Gestiones que pasaron</th><th>Motivo</th><th>Quién</th><th></th></tr></thead><tbody>${l.map(x=>`<tr><td class="nw">${verFecha(x.fecha,true)}</td><td class="nw">${esc(x.seVa)}</td><td class="nw">${esc(x.queda)}</td><td>${fmt(x.gestiones)}</td><td>${esc(x.motivo)}</td><td>${esc(x.por)}</td><td class="nw">${x.revertidaAt?`<span class="tag">Revertida</span> <span class="muted" style="font-size:12px">${verFecha(x.revertidaAt,true)}${x.revertidaPor?' · '+esc(x.revertidaPor):''}</span>`:`<button class="btn sm" type="button" data-onclick="STAapp.revertirUnion('${x.id}')">Revertir</button>`}</td></tr>`).join('')}</tbody></table></div>`:'';
}
const DONDE_UNION={sinAsignar:'Sin asignar',asignadoPendiente:'Pendiente',gestionado:'Gestionado',fuera:'Fuera de gestión',retirado:'Retirado'};
function tablaPareja(p,i){
  const filas=[['Número',c=>`<b>${esc(c.numero)}</b>`],['Dónde está',c=>DONDE_UNION[c.parte]||''],['Estado',c=>esc(c.estado||'(vacío)')],['Asesora',c=>esc(c.asesora||'—')],['Gestiones',c=>fmt(c.gestiones)],['Citas',c=>fmt(c.citas)],
    ['Última gestión',c=>c.ultima?`${verFecha(c.ultima.fg,true)} · ${esc(c.ultima.tipi)}`:'—'],['Entró',c=>verFecha(c.carga)]];
  return `<div class="tw sta-uni"><table><thead><tr><td></td>${p.casos.map(c=>`<th scope="col">${c.numero===p.queda?'Se queda':c.numero===p.seVa?'Se une':'Repetido'}</th>`).join('')}</tr></thead><tbody>${filas.map(([t,f])=>`<tr><th scope="row">${t}</th>${p.casos.map(c=>`<td>${f(c)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`
    + (p.porQueNo?`<div class="msg warn" style="margin:6px 0 14px">${esc(p.porQueNo)}.</div>`:`<div class="fila" style="margin:6px 0 14px"><button type="button" class="btn" data-onclick="STAapp.revisarUnion(${i})">Revisar la unión</button></div>`);
}
async function revisarUnion(i){
  const p=repetidas[i], box=$('uniMsg'); if(!p) return;
  unionPendiente=null; box.innerHTML='<div class="msg warn">Revisando (no se cambia nada)…</div>';
  let R; try{ R=await API.unir(p.seVa,p.queda,'',true); }catch(e){ box.innerHTML=`<div class="msg err">No se pudo revisar: ${esc(e.message)}</div>`; return; }
  unionPendiente={ seVa:p.seVa, queda:p.queda, firma:R.firma };
  box.innerHTML=resumenUnion(R)+`<label class="f" style="margin:10px 0">Motivo<input class="inp" id="uniMotivo" maxlength="200" placeholder="Por qué se unen (queda en el registro)"></label><div class="fila"><button type="button" class="btn pri" data-onclick="STAapp.confirmarUnion()">Unir los dos casos</button><button type="button" class="btn" data-onclick="STAapp.cancelarUnion()">Cancelar</button></div>`;
}
function resumenUnion(R){
  const a=R.cifras.antes, d=R.cifras.despues, de=(x,y)=>x===y?fmt(x):`${fmt(x)} → ${fmt(y)}`, u=R.unido;
  return `<div class="msg ${R.dryRun?'warn':'ok'}">${esc(R.mensaje)}.${u.estadoDe==='seVa'&&R.seVa.estado!==R.queda.estado?` El Estado es el de ${esc(R.seVa.numero)}, que cambió después (${verFecha(R.seVa.estadoDesde,true)}).`:''}</div>`
    + (R.difieren.length?`<div class="msg warn">Estas columnas de la base no son iguales en los dos; quedan las de ${esc(R.queda.numero)}: ${R.difieren.map(x=>`${esc(x.columna)} («${esc(x.seVa||'vacía')}» y «${esc(x.queda||'vacía')}»)`).join(', ')}.</div>`:'')
    + `<h4 style="margin:14px 0 6px">${esc(u.numero)}: ${fmt(u.gestiones)} ${u.gestiones===1?'gestión':'gestiones'} · ${esc(u.asesora||'sin asesora')}</h4><div class="tw" style="max-height:320px"><table><thead><tr><th>Fecha y hora</th><th>Codificación</th><th>Asesora</th><th>Citas</th><th>Estaba en</th></tr></thead><tbody>${u.lista.map(g=>`<tr><td class="nw">${verFecha(g.fg,true)}</td><td>${esc(g.tipi)}</td><td>${esc(g.asesora||'sin dato')}</td><td>${fmt(g.citas)}</td><td class="nw">${esc(g.de==='seVa'?R.seVa.numero:R.queda.numero)}</td></tr>`).join('')}</tbody></table></div>`
    + `<h4 style="margin:14px 0 6px">Qué ${R.dryRun?'cambiaría':'cambió'} en las cifras</h4><div class="kpis sta-retirar-kpis sta-uni-cifras">${[['Casos',de(a.casos,d.casos)],['Gestionados',de(a.gestionados,d.gestionados)],['Gestiones guardadas',de(a.guardadas,d.guardadas)],['Citas en las gráficas',de(a.citas,d.citas)]].map(([t,v])=>`<div class="kpi"><small>${t}</small><b>${v}</b></div>`).join('')}</div>`
    + (R.cambian.length?`<div class="msg warn" style="font-size:13px">En las gráficas cada caso cuenta una gestión por mes, la última. Como ${R.dryRun?'serían':'son'} un solo caso: ${R.cambian.map(x=>`${mesTxt(x.mes)}, «${esc(x.tipi)}» de ${esc(x.asesora)}: ${fmt(x.antes)} → ${fmt(x.despues)}${x.citasAntes!==x.citasDespues?` (citas ${fmt(x.citasAntes)} → ${fmt(x.citasDespues)})`:''}`).join('; ')}.</div>`:'');
}
async function confirmarUnion(){
  const p=unionPendiente, box=$('uniMsg'); if(!p) return;
  const motivo=$('uniMotivo').value.trim(); if(!motivo){ toast('Escribe el motivo de la unión'); $('uniMotivo').focus(); return; }
  if(!await confirmar(`¿Unir ${p.seVa} a ${p.queda}? Antes se hace un respaldo completo de la base, y «Revertir» deja los dos casos como estaban.`,{titulo:'Unir casos repetidos',ok:'Unir'})) return;
  unionPendiente=null; box.innerHTML='<div class="msg warn">Haciendo el respaldo de la base y uniendo…</div>';
  let R; try{ R=await API.unir(p.seVa,p.queda,motivo,false,p.firma); }catch(e){ box.innerHTML=`<div class="msg err">No se pudo unir: ${esc(e.message)}</div>`; return; }
  await refrescar(); pintarBase();
  box.innerHTML=resumenUnion(R)+(R.respaldo?`<div class="msg ok" style="font-size:13px">Respaldo completo de la base antes de unir: ${esc(R.respaldo)}</div>`:'');
}
function cancelarUnion(){ unionPendiente=null; $('uniMsg').innerHTML='<div class="msg warn">No se unió nada.</div>'; }
async function revertirUnion(id){
  let R; try{ R=await API.revertirUnion(id,true); }catch(e){ toast('No se pudo revisar la unión: '+e.message); return; }
  if(!await confirmar(`¿Revertir esta unión? ${R.seVa.numero} vuelve a ser un caso aparte, con ${fmt(R.seVa.gestiones)} ${R.seVa.gestiones===1?'gestión':'gestiones'}. `
    + (R.queda.noEsta?`${R.queda.numero} ya no está en la base.`:`${R.queda.numero} queda con ${fmt(R.queda.gestiones)}.`+(R.nuevas?` Lo que se hizo después de unir se queda en él (${fmt(R.nuevas)}).`:'')),{titulo:'Revertir unión',ok:'Revertir',peligro:true})) return;
  const r=await accion(()=>API.revertirUnion(id,false),'No se pudo revertir'); await refrescar(); pintarBase(); if(r){ $('uniMsg').innerHTML=''; toast(r.mensaje); }
}
// La entidad correcta se elige entre las que ya están en la base, con cuántos casos tiene cada una: dos escrituras de la misma son dos.
function pintarEntidades(){
  const m=new Map(), s=$('entSel'), v=s.value; Object.values(S.casos).forEach(c=>{ const e=c['Entidad']; if(e) m.set(e,(m.get(e)||0)+1); });
  s.innerHTML='<option value="">Elige una</option>'+[...m].sort((a,b)=>a[0].localeCompare(b[0],'es')).map(([e,n])=>`<option value="${esc(e)}">${esc(e)} (${fmt(n)})</option>`).join(''); s.value=m.has(v)?v:'';
}
async function revisarEntidad(){
  const numero=$('entNum').value.trim(), entidad=$('entSel').value, box=$('entMsg'); entidadPendiente=null;
  if(!numero||!entidad){ toast(numero?'Elige la entidad correcta':'Escribe el número de autorización'); $(numero?'entSel':'entNum').focus(); return; }
  box.innerHTML='<div class="msg warn">Revisando (no se cambia nada)…</div>';
  let R; try{ R=await API.corregirEntidad(numero,entidad,'',true); }catch(e){ box.innerHTML=`<div class="msg err">No se pudo revisar: ${esc(e.message)}</div>`; return; }
  entidadPendiente={ numero:R.numero, entidad:R.despues, firma:R.firma };
  box.innerHTML=`<div class="msg warn">${esc(R.mensaje)}. Servicio: ${esc(R.servicio||'(vacío)')} · Estado: ${esc(R.caso.estado||'(vacío)')} · gestiones: ${fmt(R.caso.gestiones||0)}. No cambia nada más.</div><label class="f" style="margin:10px 0">Motivo<input class="inp" id="entMotivo" maxlength="300" placeholder="Por qué se cambia (queda en el registro)"></label><div class="fila"><button type="button" class="btn pri" data-onclick="STAapp.confirmarEntidad()">Cambiar la entidad</button><button type="button" class="btn" data-onclick="STAapp.cancelarEntidad()">Cancelar</button></div>`;
}
async function confirmarEntidad(){
  const p=entidadPendiente, box=$('entMsg'); if(!p) return;
  const motivo=$('entMotivo').value.trim(); if(!motivo){ toast('Escribe el motivo del cambio'); $('entMotivo').focus(); return; }
  if(!await confirmar(`¿Cambiar la entidad de ${p.numero} a «${p.entidad}»? Antes se hace un respaldo completo de la base.`,{titulo:'Cambiar la entidad',ok:'Cambiar'})) return;
  entidadPendiente=null; box.innerHTML='<div class="msg warn">Haciendo el respaldo de la base y cambiando la entidad…</div>';
  let R; try{ R=await API.corregirEntidad(p.numero,p.entidad,motivo,false,p.firma); }catch(e){ box.innerHTML=`<div class="msg err">No se pudo cambiar: ${esc(e.message)}</div>`; return; }
  await refrescar(); pintarBase(); $('entNum').value='';
  box.innerHTML=`<div class="msg ok">Listo: ${esc(R.mensaje)}. Respaldo: ${esc(R.respaldo||'')}</div>`;
}
function cancelarEntidad(){ entidadPendiente=null; $('entMsg').innerHTML='<div class="msg warn">No se cambió nada.</div>'; }
async function numerosRetirados(){ const r=await API.retiros(); return new Set(((r&&r.numeros)||[]).map(normClave)); }
// Quita del Excel original de una carga (hoja 1, como arreglos) las filas de los números retirados (un Set).
function sinRetirados(filas,ret){
  const hi=filas.findIndex(f=>(f||[]).some(h=>normHeader(h)==='numero autorizacion'));
  if(hi<0) throw new Error('sin la columna Numero Autorizacion');
  const iN=filas[hi].findIndex(h=>normHeader(h)==='numero autorizacion');
  const activos=new Map(Object.keys(S.casos).filter(k=>!ret.has(k)).map(k=>[sinCeros(k),k])), fuera=new Set([...ret].map(sinCeros).filter(k=>!activos.has(k)));
  const vienen=new Set(filas.map((f,i)=>i>hi&&f?normClave(f[iN]):''));
  return filas.filter((f,i)=>{ if(i<=hi||!f) return true; const k=normClave(f[iN]); return !fuera.has(sinCeros(k))&&!(ret.has(k)&&vienen.has(activos.get(sinCeros(k)))); });
}
async function exportarExcel(){
  await refrescar(); // 16/12/2026
  const v=Object.values(S.casos); if(!v.length) return toast('No hay datos para exportar');
  const filas=v.map(c=>{ const o={}; S.columnas.forEach(k=>o[k]=CAMPOS_FECHA.includes(k)?verFecha(c[k],k==='Fecha Ingreso Sta'):c[k]);
    o['Agente asignado']=c._agente?nombreAgente(c._agente):''; o['Fecha asignación']=verFecha(c._asignado,true);
    o['Estado gestión']=c._estado==='fuera'?'Fuera de gestión':!c._agente?'Sin asignar':(c._estado==='gestionado'?'Gestionado':'Pendiente');
    o['Tipificación']=c._tipi; o['Citas agendadas']=c._citas||''; o['Observación']=c._obs; o['Fecha gestión']=c._fg?verFecha(c._fg):''; o['Hora gestión']=c._fg?c._fg.slice(11,19):'';
    o['Fecha carga']=verFecha(c._carga,true); return o; });
  const ws=XLSX.utils.json_to_sheet(filas), wb=XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb,ws,'Base STA');
  XLSX.writeFile(wb,`Base_STA_gestiones_${ahora().slice(0,10)}.xlsx`);
}




/* ---------- Agentes y asignación ---------- */
let agSel=null;
const MS_CAMPO={ent:'Entidad',serv:'Servicio',cups:'Descripcion Cups'};
const F = {cant:'', ent:null, serv:null, cups:null, ult:'', ingD:'', ingH:'', autD:'', autH:'', expD:'', expH:''};
function contar(id){ let p=0,g=0; for(const c of Object.values(S.casos)) if(c._agente===id){ c._estado==='gestionado'?g++:p++; } return [p,g]; }
function pintarAsignar(){
  const activos=S.agentes.filter(a=>a.activo!==false);
  const v=Object.values(S.casos), libres=v.filter(c=>!c._agente&&c._estado==='pendiente').length, pendT=v.filter(c=>c._agente&&c._estado==='pendiente').length;
  $('kpisAsig').innerHTML=[['Órdenes libres (sin asignar)',libres,'var(--green)'],['Asignadas pendientes',pendT],['Gestionadas',v.filter(c=>c._estado==='gestionado').length],['Total en base',v.length]]
    .map(([a,b,col])=>`<div class="kpi" ${col?`style="border-left:4px solid ${col}"`:''}><small>${a}</small><b>${b.toLocaleString('es-CO')}</b></div>`).join('');
  $('agLista').innerHTML = activos.length ? activos.map(a=>{ const [p,g]=contar(a.id);
    return `<div class="ag ${agSel===a.id?'sel':''}" data-onclick="STAapp.selAgente('${a.id}')"><div><b>${esc(a.nombre)}</b><br><small>${p+g} asignados · ${p} pendientes · ${g} gestionados</small></div><span class="tag">${p}</span></div>`; }).join('')
    : `<p class="muted">No hay usuarios ASESOR activos de ORLANT.</p>`;
  pintarPanelAsig(); pintarPendTodos();
}
const abiertos=new Set(); const selPend={}; const cantPend={}; // agenteId -> Set(ids)
function togglePend(id){ abiertos.has(id)?abiertos.delete(id):abiertos.add(id); pintarPendTodos(); }
function pendDe(id){ return Object.values(S.casos).filter(c=>c._agente===id&&c._estado==='pendiente').sort((x,y)=>(x['Fecha Ingreso Sta']||'').localeCompare(y['Fecha Ingreso Sta']||'')); }
function selDe(id){ if(!selPend[id]) selPend[id]=new Set(); return selPend[id]; }
function pintarPendTodos(){
  const ags=S.agentes.filter(a=>a.activo!==false);
  if(!ags.length){ $('pendTodos').innerHTML='<p class="muted">No hay agentes.</p>'; return; }
  $('pendTodos').innerHTML=ags.map(a=>{
    const pend=pendDe(a.id), ab=abiertos.has(a.id), sel=selDe(a.id);
    [...sel].forEach(x=>{ if(!pend.some(c=>c._id===x)) sel.delete(x); }); // limpia selecciones viejas
    const otros=ags.filter(o=>o.id!==a.id);
    const todos=pend.length&&sel.size===pend.length;
    return `<div class="acc ${ab?'ab':''}" id="acc_${a.id}">
      <div class="acc-h" data-onclick="STAapp.togglePend('${a.id}')"><span class="flecha">${ab?'▾':'▸'}</span><b>${esc(a.nombre)}</b><span style="flex:1"></span><span class="tag ${pend.length?'a':''}">${pend.length} pendientes</span></div>
      ${!ab?'':`<div class="acc-b">${!pend.length?'<p class="muted" style="margin:6px 0">No tiene casos pendientes.</p>':`
        <div class="fila acc-bar">
          <span class="tag a" style="font-size:13px;padding:4px 10px"><b>${pend.length}</b> disponibles</span>
          <button class="btn sm" data-onclick="STAapp.selTodos('${a.id}',${!todos})">${todos?'Quitar selección':'Seleccionar todos'}</button>
          <label class="chk" style="color:var(--txt)">Cantidad
            <input type="number" min="1" max="${pend.length}" class="inp" id="cantP_${a.id}" style="width:90px;padding:5px 8px" placeholder="Ej: 10" value="${cantPend[a.id]||''}" data-oninput="STAapp.selCantidad('${a.id}',this.value)"></label>
          <span class="muted" id="selN_${a.id}">${sel.size} seleccionados</span>
          <span id="cantMsg_${a.id}" style="color:var(--red);font-size:12px"></span>
          <span style="flex:1"></span>
          <button class="btn sm peligro" data-onclick="STAapp.devolverSel('${a.id}')">Devolver a disponibles</button>
          <select class="inp" id="dest_${a.id}" aria-label="Pasar a otro agente" style="padding:5px 8px"><option value="">Pasar a…</option>${otros.map(o=>`<option value="${o.id}">${esc(o.nombre)}</option>`).join('')}</select>
          <button class="btn sm pri" data-onclick="STAapp.pasarSel('${a.id}')">Pasar</button>
        </div>
        <div class="tw" style="max-height:340px"><table><thead><tr><th style="width:34px"><input type="checkbox" aria-label="Seleccionar todos" ${todos?'checked':''} data-onclick="STAapp.selTodos('${a.id}',this.checked)" title="Seleccionar todos"></th><th>Numero Autorizacion</th><th>Última codificación</th><th>Entidad</th><th>Servicio</th><th>Descripcion Cups</th><th>Fecha Ingreso Sta</th><th>Asignado</th></tr></thead><tbody>
        ${pend.slice(0,500).map(c=>`<tr><td><input type="checkbox" aria-label="Seleccionar ${esc(c['Numero Autorizacion'])}" ${sel.has(c._id)?'checked':''} data-onchange="STAapp.selUno('${a.id}',${jsArg(c._id)},this.checked)"></td><td class="nw">${esc(c['Numero Autorizacion'])}</td><td>${ultimaCod(c)}</td><td>${esc(c['Entidad'])}</td><td>${esc(c['Servicio'])}</td><td>${esc(c['Descripcion Cups'])}</td><td class="nw">${verFecha(c['Fecha Ingreso Sta'],true)}</td><td class="nw">${verFecha(c._asignado,true)}</td></tr>`).join('')}
        </tbody></table></div>${pend.length>500?`<p class="muted">Mostrando 500 de ${pend.length} (Seleccionar todos toma los ${pend.length})</p>`:''}`}</div>`}
    </div>`; }).join('');
}
function selUno(ag,id,on){ const s=selDe(ag); cantPend[ag]=''; const ci=$('cantP_'+ag); if(ci) ci.value=''; const cm=$('cantMsg_'+ag); if(cm) cm.textContent=''; on?s.add(id):s.delete(id); const e=$('selN_'+ag); if(e) e.textContent=`${s.size} seleccionados`;
  const tot=pendDe(ag).length; const hdr=ROOT.querySelector(`#acc_${ag} thead input`); if(hdr) hdr.checked=s.size===tot; }
function selCantidad(ag,v){
  const n=parseInt(v)||0, pend=pendDe(ag), s=selDe(ag); cantPend[ag]=v; s.clear();
  pend.slice(0,Math.min(n,pend.length)).forEach(c=>s.add(c._id));
  // refrescar casillas sin repintar (para no perder el foco del campo)
  ROOT.querySelectorAll(`#acc_${ag} tbody input[type=checkbox]`).forEach((cb,i)=>{ cb.checked = pend[i] && s.has(pend[i]._id); });
  const hdr=ROOT.querySelector(`#acc_${ag} thead input`); if(hdr) hdr.checked = pend.length>0 && s.size===pend.length;
  $('selN_'+ag).textContent=`${s.size} seleccionados`;
  $('cantMsg_'+ag).textContent = n>pend.length ? `Solo hay ${pend.length} disponibles; se seleccionaron ${pend.length}.` : '';
}
function selTodos(ag,on){ const s=selDe(ag); s.clear(); cantPend[ag]=''; if(on) pendDe(ag).forEach(c=>s.add(c._id)); pintarPendTodos(); }
async function devolverSel(ag){
  const ids=[...selDe(ag)]; if(!ids.length) return toast('Selecciona al menos un caso');
  if(!await confirmar(`¿Devolver ${ids.length} casos de ${nombreAgente(ag)} a disponibles?`,{titulo:'Devolver casos',ok:'Devolver'})) return;
  const r = await accion(()=>API.devolver(ag, ids), 'No se pudo devolver');
  await refrescar(); selDe(ag).clear(); cantPend[ag]=''; if(r) toast(`${r.devueltos} casos devueltos a disponibles`); pintarAsignar();
}
async function pasarSel(ag){
  const ids=[...selDe(ag)]; if(!ids.length) return toast('Selecciona al menos un caso');
  const dest=$('dest_'+ag).value; if(!dest) return toast('Elige el agente al que vas a pasar los casos');
  if(!await confirmar(`¿Pasar ${ids.length} casos de ${nombreAgente(ag)} a ${nombreAgente(dest)}?`,{titulo:'Pasar casos',ok:'Pasar'})) return;
  const r = await accion(()=>API.pasar(ag, dest, ids), 'No se pudo pasar');
  await refrescar(); selDe(ag).clear(); cantPend[ag]=''; abiertos.add(dest); if(r) toast(`${r.pasados} casos pasados a ${nombreAgente(dest)}`); pintarAsignar();
}

function selAgente(id){ agSel=id; pintarAsignar(); }
function disponibles(){ return Object.values(S.casos).filter(c=>!c._agente&&c._estado==='pendiente'); }
// El filtro: '' = todas, 'sin' = sin gestiones, '|codificación' = de cualquier mes, 'AAAA-MM|codificación' = de ese mes.
function pasaUltima(c,v){ if(!v) return true; const u=c._ult; if(v==='sin') return !u; const i=v.indexOf('|'); return !!u&&u.tipi===v.slice(i+1)&&(!i||String(u.fg).slice(0,7)===v.slice(0,i)); }
function mesUltima(m){ return (NOMBRE_MES[Number(m.slice(5,7))-1]||'').toLowerCase()+' de '+m.slice(0,4); }
function textoUltima(v){ if(v==='sin') return 'sin gestiones'; const i=v.indexOf('|'); return 'con última codificación «'+v.slice(i+1)+'» '+(i?'de '+mesUltima(v.slice(0,i)):'de cualquier mes'); }
function opcionesUltima(l,sel){ // cada codificación con sus casos: todos los meses y mes por mes, del más nuevo al más viejo
  const m=new Map(); let sin=0;
  l.forEach(c=>{ const u=c._ult; if(!u){ sin++; return; } const k=String(u.fg).slice(0,7), x=m.get(u.tipi)||new Map(); x.set(k,(x.get(k)||0)+1); m.set(u.tipi,x); });
  if(sel&&sel!=='sin'){ const i=sel.indexOf('|'), t=sel.slice(i+1), x=m.get(t)||new Map(); if(i&&!x.has(sel.slice(0,i))) x.set(sel.slice(0,i),0); m.set(t,x); } // la elegida se queda, aunque ya no tenga casos
  const op=(v,t,n)=>`<option value="${esc(v)}" ${v===sel?'selected':''}>${esc(t)} (${fmt(n)})</option>`;
  return `<option value="">Todas</option>${op('sin','Sin gestiones',sin)}`
    +[...m].sort((a,b)=>a[0].localeCompare(b[0],'es')).map(([t,x])=>`<optgroup label="${esc(t)}">${op('|'+t,t+' · todos los meses',[...x.values()].reduce((a,b)=>a+b,0))}${[...x].sort((a,b)=>a[0]<b[0]?1:-1).map(([k,n])=>op(k+'|'+t,t+' · '+mesUltima(k),n)).join('')}</optgroup>`).join('');
}
function elegirUltima(v){ F.ult=v; pintarPanelAsig(); const s=$('fUlt'); if(s) s.focus(); }
function filtrar(sin){ // sin: filtro de lista que no se aplica (para armar sus propias opciones)
  return disponibles().filter(c=>{
    if(sin!=='ult' && F.ult && !pasaUltima(c,F.ult)) return false;
    if(sin!=='ent' && F.ent && !F.ent.has(c['Entidad']||'')) return false;
    if(sin!=='serv' && F.serv && !F.serv.has(c['Servicio']||'')) return false;
    if(sin!=='cups' && F.cups && !F.cups.has(c['Descripcion Cups']||'')) return false;
    const rng=(v,a,b)=>{ const s=(v||'').slice(0,10); if(a&&(!s||s<a)) return false; if(b&&(!s||s>b)) return false; return true; };
    return rng(c['Fecha Ingreso Sta'],F.ingD,F.ingH) && rng(c['Fecha Autorizacion'],F.autD,F.autH) && rng(c['Fecha Expiracion'],F.expD,F.expH);
  }).sort((a,b)=>(a['Fecha Ingreso Sta']||'').localeCompare(b['Fecha Ingreso Sta']||''));
}
function opciones(campo){ const m=new Map(), k=Object.keys(MS_CAMPO).find(x=>MS_CAMPO[x]===campo);
  filtrar(k).forEach(c=>{ const v=c[campo]||''; m.set(v,(m.get(v)||0)+1); });
  if(k && F[k]) F[k].forEach(v=>{ if(!m.has(v)) m.set(v,0); });
  return [...m.entries()].sort((a,b)=>String(a[0]).localeCompare(String(b[0]),'es')); }
function msHTML(key,titulo,campo){
  const set=F[key], ops=opciones(campo);
  const txt=msTexto(key);
  return `<div class="f">${titulo}<div class="ms" id="ms_${key}">
    <button type="button" class="inp ms-btn" data-onclick="STAapp.toggleMs('${key}')"><span>${esc(txt)}</span><span>▾</span></button>
    <div class="ms-pan hidden">
      <input class="inp" aria-label="Buscar opciones" placeholder="Buscar…" data-oninput="STAapp.filtrarMs('${key}',this.value)">
      <div class="ms-list">${ops.length?ops.map(([v,n])=>`<label data-v="${esc(String(v).toLowerCase())}"><input type="checkbox" value="${esc(v)}" ${!set||set.has(v)?'checked':''} data-onchange="STAapp.marcarMs('${key}',this)"> <span>${esc(v||'(vacío)')} <span class="muted">(${n})</span></span></label>`).join(''):'<p class="muted" style="padding:6px">Sin opciones</p>'}</div>
      <div class="ms-acc"><span><a data-onclick="STAapp.todoMs('${key}',true)">Seleccionar todo</a> · <a data-onclick="STAapp.todoMs('${key}',false)">Quitar todo</a></span><a data-onclick="STAapp.cerrarMs()"><b>Listo</b></a></div>
    </div></div></div>`;
}
function toggleMs(k){ ROOT.querySelectorAll('.ms-pan').forEach(p=>{ if(p.parentElement.id!=='ms_'+k) p.classList.add('hidden'); });
  const p=ROOT.querySelector(`#ms_${k} .ms-pan`); p.classList.toggle('hidden'); if(p.classList.contains('hidden')) pintarPanelAsig(); }
function filtrarMs(k,q){ q=q.toLowerCase(); ROOT.querySelectorAll(`#ms_${k} .ms-list label`).forEach(l=>l.style.display=l.dataset.v.includes(q)?'':'none'); }
// F[k] === null significa "todas marcadas" (incluye opciones nuevas que lleguen en otra carga)
function msTodos(k){ return opciones(MS_CAMPO[k]).map(o=>o[0]); }
function msNormalizar(k){ const t=msTodos(k); if(F[k] && F[k].size===t.length && t.every(v=>F[k].has(v))) F[k]=null; }
function msTexto(k){ const s=F[k]; if(!s) return 'Todos'; if(!s.size) return 'Ninguno';
  return s.size===1 ? ([...s][0]||'(vacío)') : `${s.size} de ${msTodos(k).length}`; }
function msRefrescarTexto(k){ ROOT.querySelector(`#ms_${k} .ms-btn span`).textContent=msTexto(k); actualizarConteo(); }
function marcarMs(k,el){ if(!F[k]) F[k]=new Set(msTodos(k)); el.checked?F[k].add(el.value):F[k].delete(el.value); msNormalizar(k); msRefrescarTexto(k); }
function limpiarMs(k){ F[k]=null; pintarPanelAsig(); }
function cerrarMs(){ ROOT.querySelectorAll('.ms-pan').forEach(p=>p.classList.add('hidden')); pintarPanelAsig(); }
function todoMs(k,on){ // aplica a las opciones visibles (respeta la búsqueda)
  if(!F[k]) F[k]=new Set(msTodos(k));
  ROOT.querySelectorAll(`#ms_${k} .ms-list label`).forEach(l=>{ if(l.style.display==='none') return; const cb=l.querySelector('input'); cb.checked=on; on?F[k].add(cb.value):F[k].delete(cb.value); });
  msNormalizar(k); msRefrescarTexto(k); }
ROOT.addEventListener('click',e=>{ if(!e.target.closest('.ms')){ let abierto=false; ROOT.querySelectorAll('.ms-pan').forEach(p=>{ if(!p.classList.contains('hidden')){abierto=true;p.classList.add('hidden');} }); if(abierto) pintarPanelAsig(); } });
function setF(k,v){ F[k]=v; actualizarConteo(); }
function actualizarConteo(){
  const n=filtrar().length; const el=$('dispN'); if(!el) return;
  el.textContent=n.toLocaleString('es-CO');
  const su=$('fUlt'); if(su) su.innerHTML=opcionesUltima(filtrar('ult'),F.ult);
  const c=parseInt(F.cant)||0, info=$('asigInfo');
  info.style.color = c>n ? 'var(--red)' : '';
  info.textContent = !c ? 'Indica la cantidad a asignar.'
    : !n ? 'No hay casos disponibles con estos filtros.'
    : c>n ? `Pediste ${c.toLocaleString('es-CO')} pero solo hay ${n.toLocaleString('es-CO')} disponibles con estos filtros.`
    : `Se asignarán ${c.toLocaleString('es-CO')} casos${F.ult?' '+textoUltima(F.ult):''} (los más antiguos por Fecha Ingreso Sta).`;
  $('btnAsig').disabled = !c || !n;
}
function limpiarFiltros(){ Object.assign(F,{cant:'',ingD:'',ingH:'',autD:'',autH:'',expD:'',expH:''}); F.ent=null; F.serv=null; F.cups=null; F.ult=''; pintarPanelAsig(); }
function pintarPanelAsig(){
  const box=$('asigPanel');
  const a=S.agentes.find(x=>x.id===agSel);
  if(!a){ box.innerHTML=`<div class="card vacio">Selecciona un agente para asignarle casos.</div>`; return; }
  const [p,g]=contar(a.id);
  const rango=(t,a1,a2)=>`<label class="f">${t}<div class="rango"><input type="date" class="inp" value="${F[a1]}" data-onchange="STAapp.setF('${a1}',this.value)"><span class="muted">a</span><input type="date" class="inp" value="${F[a2]}" data-onchange="STAapp.setF('${a2}',this.value)"></div></label>`;
  box.innerHTML = `
  <div class="card">
    <div class="fila" style="justify-content:space-between;margin-bottom:6px">
      <h3 style="margin:0">Asignar casos a ${esc(a.nombre)}</h3>
    </div>
    <div class="kpis" style="grid-template-columns:repeat(4,1fr);margin:10px 0 14px">
      <div class="kpi" style="border-left:4px solid var(--green)"><small>Órdenes libres</small><b>${Object.values(S.casos).filter(c=>!c._agente&&c._estado==='pendiente').length.toLocaleString('es-CO')}</b></div>
      <div class="kpi"><small>Total asignado a ${esc(a.nombre)}</small><b>${(p+g).toLocaleString('es-CO')}</b></div>
      <div class="kpi"><small>Pendientes en bandeja</small><b>${p.toLocaleString('es-CO')}</b></div>
      <div class="kpi"><small>Gestionados</small><b>${g.toLocaleString('es-CO')}</b></div>
    </div>
    <p class="muted" style="margin-top:0">Solo se asignan casos que aún no tienen agente.</p>
    <div class="grid-f">
      <label class="f">Cantidad de casos *<input type="number" min="1" class="inp" value="${F.cant}" data-oninput="STAapp.setF('cant',this.value)" placeholder="Ej: 50"></label>
      ${msHTML('ent','Entidad','Entidad')}
      ${msHTML('serv','Servicio','Servicio')}
      ${msHTML('cups','Descripción CUPS','Descripcion Cups')}
      <label class="f">Última codificación<select class="inp" id="fUlt" data-onchange="STAapp.elegirUltima(this.value)"></select></label>
      ${rango('Fecha Ingreso Sta','ingD','ingH')}
      ${rango('Fecha Autorización','autD','autH')}
      ${rango('Fecha Expiración','expD','expH')}
    </div>
    <div class="disp" style="margin-top:16px">
      <div><small class="muted">Disponibles con estos filtros</small><br><b id="dispN">0</b></div>
      <div style="flex:1" class="muted" id="asigInfo"></div>
      <button class="btn" data-onclick="STAapp.limpiarFiltros()">Limpiar filtros</button>
      <button class="btn ok" id="btnAsig" data-onclick="STAapp.asignar()">Asignar</button>
    </div>
  </div>`;
  actualizarConteo();
}
async function asignar(){
  const c=parseInt(F.cant)||0; if(!c) return toast('Indica la cantidad');
  await refrescar();
  const disp=filtrar(); if(!disp.length) return toast('No hay casos disponibles con esos filtros');
  if(c>disp.length) return avisoCantidad(c,disp.length);
  if(F.ult && !await confirmar(`Con estos filtros hay ${fmt(disp.length)} ${disp.length===1?'caso':'casos'} sin asignar ${textoUltima(F.ult)}. Se ${c===1?'asignará 1':'asignarán '+fmt(c)} a ${nombreAgente(agSel)}${c<disp.length?', empezando por los más antiguos':''}. ¿Continuar?`,{titulo:'Asignar casos',ok:'Asignar '+fmt(c)})) return;
  ejecutarAsignacion(disp.slice(0,c));
}
function avisoCantidad(pedidos,existen){
  $('modal').innerHTML=`<div class="modal-bg"><div class="modal" style="width:min(460px,100%)">
    <header><h3>No hay suficientes casos</h3><button class="x" data-onclick="STAapp.cerrarModal()">×</button></header>
    <div class="bd"><p style="margin-top:0">Pediste asignar <b>${pedidos.toLocaleString('es-CO')}</b> casos, pero con los filtros seleccionados solo existen <b>${existen.toLocaleString('es-CO')}</b> disponibles${F.ult?' '+esc(textoUltima(F.ult)):''}.</p>
      <p style="margin-bottom:0">¿Deseas asignar solo los <b>${existen.toLocaleString('es-CO')}</b> existentes a ${esc(nombreAgente(agSel))}?</p></div>
    <footer><button class="btn" data-onclick="STAapp.cerrarModal()">No, cambiar filtros</button><button class="btn ok" data-onclick="STAapp.aceptarExistentes(${existen})">Sí, asignar ${existen.toLocaleString('es-CO')}</button></footer>
  </div></div>`;
}
async function aceptarExistentes(n){
  cerrarModal(); F.cant=String(n); const inp=ROOT.querySelector('#asigPanel input[type=number]'); if(inp) inp.value=n;
  await refrescar(); const disp=filtrar(); ejecutarAsignacion(disp.slice(0,n));
}
async function ejecutarAsignacion(lista){
  if(!lista.length) return toast('No hay casos disponibles con esos filtros');
  const r = await accion(()=>API.asignar(agSel, lista.length, {entidad:F.ent?[...F.ent]:null,servicio:F.serv?[...F.serv]:null,cups:F.cups?[...F.cups]:null,ultima:F.ult||null,ingD:F.ingD,ingH:F.ingH,autD:F.autD,autH:F.autH,expD:F.expD,expH:F.expH}), 'No se pudo asignar');
  await refrescar(); if(r) toast(`${r.asignados} casos asignados a ${nombreAgente(agSel)}`); F.cant=''; pintarAsignar();
}
async function quitarPendientes(){
  if(!await confirmar('Los casos pendientes (sin codificar) de este agente volverán a quedar sin asignar. ¿Continuar?')) return;
  const ids=pendDe(agSel).map(c=>c._id);
  const r = ids.length ? await accion(()=>API.devolver(agSel, ids), 'No se pudo devolver') : {devueltos:0};
  await refrescar(); if(r) toast(`${r.devueltos} casos devueltos`); pintarAsignar();
}



/* ---------- Gráficas ---------- */
const PAL=['#2a78d6','#eb6834','#1baf7a','#eda100','#e87ba4','#008300','#6250d6','#e34948'];
const OTRO='#9aa5ab', C_EF='#2a78d6', C_NOEF='#a9c9ef';
const C_UNIV={'Gestionado':'#2a78d6','Pendiente':'#eda100','Sin asignar':'#c3ccd1','Fuera de gestión':'#7a6a8f'};
/* Paleta de la sección Gestión (verdes InConexion) */
const G_AG='#4f9a43', G_CIT='#9bd08c', G_LIN='#2e7d32';
function tipShow(e,h){ const t=$('tip'); t.innerHTML=h; t.classList.add('on'); const x=e.clientX+14, y=e.clientY+14;
  t.style.left=Math.min(x,innerWidth-t.offsetWidth-10)+'px'; t.style.top=Math.min(y,innerHeight-t.offsetHeight-10)+'px'; }
ROOT.addEventListener('mousemove',e=>{ const el=e.target.closest&&e.target.closest('[data-tip]'); if(el) tipShow(e,el.dataset.tip); else $('tip').classList.remove('on'); });
let rzT; addEventListener('resize',()=>{ clearTimeout(rzT); rzT=setTimeout(()=>{ if(!$('sGraficas').classList.contains('hidden')) pintarGraficas(); },200); });
const NOMBRE_MES=['Enero','Febrero','Marzo','Abril','Mayo','Junio','Julio','Agosto','Septiembre','Octubre','Noviembre','Diciembre'];
function mesActualSta(){ return ahora().slice(0,7); }
function rangoMes(m){ const [y,mm]=m.split('-').map(Number); const fin=new Date(y,mm,0).getDate(); return [m+'-01', m+'-'+p2(fin)]; }
function mesesConGestion(){ const s=new Set([mesActualSta()]); Object.values(S.casos).forEach(c=>{ if(c._fg) s.add(c._fg.slice(0,7)); (c._prev||[]).forEach(g=>{ if(g&&g.fg) s.add(String(g.fg).slice(0,7)); }); }); return [...s].filter(m=>/^[0-9]{4}-[0-9]{2}$/.test(m)).sort().reverse(); }
const mesIniciado={};
function llenarMeses(pref){ const sel=$(pref+'Mes'); if(!sel) return; const v=mesIniciado[pref]?sel.value:mesActualSta();
  sel.innerHTML=mesesConGestion().map(m=>`<option value="${m}">${NOMBRE_MES[Number(m.slice(5,7))-1]} ${m.slice(0,4)}</option>`).join('')+'<option value="">Todos los meses</option>';
  sel.value=v; if(!mesIniciado[pref]){ mesIniciado[pref]=true; ponerRango(pref, v); } }
function ponerRango(pref, m){ const r=m?rangoMes(m):['','']; $(pref+'D').value=r[0]; $(pref+'H').value=r[1]; }
function elegirMes(pref){ ponerRango(pref, $(pref+'Mes').value); if(pref==='gr') pintarGraficas(); else pintarGestSup(); }
function llenarSelects(){
  llenarMeses('gr'); llenarMeses('gs');
  const ags=S.agentes.map(a=>`<option value="${a.id}">${esc(a.nombre)}${a.activo===false?' (inactivo)':''}</option>`).join('');
  ['grAg','gsAg'].forEach(id=>{ const v=$(id).value; $(id).innerHTML=`<option value="">Todos</option>`+ags; $(id).value=v; });
  const tis=[...new Set([...S.tipis,...Object.values(S.casos).filter(c=>c._tipi).map(c=>c._tipi)])];
  const v=$('gsTi').value; $('gsTi').innerHTML=`<option value="">Todas</option>`+tis.map(t=>`<option>${esc(t)}</option>`).join(''); $('gsTi').value=v;
  [['grEnt','Entidad'],['grServ','Servicio']].forEach(([id,campo])=>{ const v=$(id).value;
    const ops=[...new Set(Object.values(S.casos).map(c=>c[campo]||''))].sort((a,b)=>a.localeCompare(b,'es'));
    $(id).innerHTML=`<option value="">Todas</option>`+ops.map(o=>`<option value="${esc(o)}">${esc(o||'(vacío)')}</option>`).join(''); $(id).value=v; });
}
function limpiarGr(){ ['grAg','grEnt','grServ','grD','grH','grMes'].forEach(id=>$(id).value=''); pintarGraficas(); }
function gestHistCuenta(){ const out=[]; for(const c of Object.values(S.casos)) (c._prev||[]).forEach((p,i)=>{ if(p&&p.cuenta&&p.fg) out.push(Object.assign({},c,{_id:c._id+'#h'+i,_virtual:true,_estado:'gestionado',_agente:p.agente==null?null:String(p.agente),_tipi:p.tipi||'',_obs:p.obs||'',_fg:p.fg,_citas:p.citas||0,_rell:null})); }); return out; }
function gestFiltradas(ag,d,h){ return Object.values(S.casos).filter(c=>c._estado==='gestionado').concat(gestHistCuenta()).filter(c=>(!ag||c._agente===ag) && (!d||c._fg.slice(0,10)>=d) && (!h||c._fg.slice(0,10)<=h)); }
function diasHabiles(a,b){ const out=[]; const d=new Date(a+'T00:00:00'), f=new Date(b+'T00:00:00');
  while(d<=f && out.length<400){ const w=d.getDay(); if(w!==0&&w!==6) out.push(`${d.getFullYear()}-${p2(d.getMonth()+1)}-${p2(d.getDate())}`); d.setDate(d.getDate()+1); } return out; }
const dm=s=>`${s.slice(8,10)}/${s.slice(5,7)}`;
const MESES=['Ene','Feb','Mar','Abr','May','Jun','Jul','Ago','Sep','Oct','Nov','Dic'];
const mesTxt=s=>`${MESES[+s.slice(5,7)-1]} ${s.slice(2,4)}`;
const pct=(a,b)=>b?Math.round(a*1000/b)/10:0;
const fmt=n=>Number(n).toLocaleString('es-CO');
function nice(m){ if(m<=5) return 5; const p=Math.pow(10,Math.floor(Math.log10(m))); for(const k of [1,2,2.5,5,10]) if(k*p>=m) return k*p; return 10*p; }
const anchoDe=id=>Math.max(280,($(id).clientWidth||600));
function corta(t,max){ t=String(t||'(vacío)'); return t.length>max? t.slice(0,max-1)+'…' : t; }
function leyenda(items){ return `<div class="leyenda">${items.map(i=>`<span><i style="background:${i.color}"></i>${esc(i.nombre)}</span>`).join('')}</div>`; }
const vacioG=t=>`<div class="vacio">${t||'Sin datos para estos filtros.'}</div>`;
function colTipi(t){ const i=S.tipis.indexOf(t); if(i>=0&&i<8) return PAL[i]; return OTRO; }

/* Barras horizontales apiladas. rows:[{label,vals:[],tip,etq}] series:[{nombre,color}] */
function hbarSVG(id,rows,series,{pct100=false,maxLabel=26,maxFijo=0}={}){
  const W=anchoDe(id), LB=Math.min(260,Math.max(110,W*0.3)), bh=20, gap=12, H=rows.length*(bh+gap)+4;
  const tot0=r=>r.vals.reduce((a,b)=>a+b,0);
  const R=Math.max(pct100?56:44, 16+7.2*Math.max(...rows.map(r=>String(r.etq!=null?r.etq:fmt(tot0(r))).length)));
  maxLabel=Math.min(maxLabel, Math.floor((LB-14)/6.9));
  const tot=r=>r.vals.reduce((a,b)=>a+b,0), max=pct100?1:(maxFijo||Math.max(1,...rows.map(tot))), iw=W-LB-R;
  let g='';
  rows.forEach((r,i)=>{ const y=i*(bh+gap)+2, t=tot(r); let x=LB;
    g+=`<text x="${LB-10}" y="${y+bh/2+4}" text-anchor="end" class="lbl">${esc(corta(r.label,maxLabel))}</text>`;
    g+=`<rect x="${LB}" y="${y}" width="${iw}" height="${bh}" rx="4" style="fill:var(--sta-carril,#f2f5f7)"/>`;
    const segs=r.vals.map((v,k)=>({v,k})).filter(s=>s.v>0);
    segs.forEach((s,j)=>{ const w=pct100? (t? s.v/t*iw:0) : s.v/max*iw; const ww=Math.max(w-(j<segs.length-1?2:0),1);
      const tip=`<b>${esc(r.label)}</b><br><span style="color:${series[s.k].color}">●</span> ${esc(series[s.k].nombre)}: <b>${fmt(s.v)}</b> (${pct(s.v,t)} %)`;
      g+=`<rect x="${x}" y="${y}" width="${ww}" height="${bh}" rx="${segs.length===1?4:2}" fill="${series[s.k].color}" data-tip="${esc(tip)}"/>`; x+=w; });
    const ex=pct100? W-R+8 : x+8;
    g+=`<text x="${ex}" y="${y+bh/2+4}" class="val">${r.etq!=null?r.etq:fmt(t)}</text>`;
    if(r.tip) g+=`<rect x="0" y="${y-4}" width="${LB}" height="${bh+8}" fill="transparent" data-tip="${esc(r.tip)}"/>`;
  });
  return `<svg class="ch" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">${g}</svg>`;
}
/* Dona */
function donaSVG(items,total,centro){
  const R=88,r=56,cx=100,cy=100; let a0=-Math.PI/2, segs='';
  items.forEach(it=>{ const a1=a0+it.n/total*Math.PI*2, tip=`<b>${esc(it.nombre)}</b><br>${fmt(it.n)} · ${pct(it.n,total)} %`;
    if(items.length===1) segs+=`<circle cx="${cx}" cy="${cy}" r="${(R+r)/2}" fill="none" stroke="${it.color}" stroke-width="${R-r}" data-tip="${esc(tip)}"/>`;
    else { const lg=a1-a0>Math.PI?1:0, P=(rad,a)=>`${cx+rad*Math.cos(a)},${cy+rad*Math.sin(a)}`;
      segs+=`<path d="M${P(R,a0)} A${R},${R} 0 ${lg} 1 ${P(R,a1)} L${P(r,a1)} A${r},${r} 0 ${lg} 0 ${P(r,a0)}Z" fill="${it.color}" style="stroke:var(--card)" stroke-width="2" data-tip="${esc(tip)}"/>`; }
    a0=a1; });
  segs+=etiquetasDona(items,total,cx,cy,(R+r)/2);
  return `<div class="dona"><svg width="200" height="200" viewBox="0 0 200 200">${segs}<text x="${cx}" y="${cy+2}" text-anchor="middle" style="font-size:26px;font-weight:700;fill:var(--sta-titulo,#003C50)">${fmt(total)}</text><text x="${cx}" y="${cy+20}" text-anchor="middle" style="font-size:12px;fill:var(--muted)">${centro}</text></svg>
    <div class="leyenda">${items.map(it=>`<div data-tip="${esc(`<b>${esc(it.nombre)}</b><br>${fmt(it.n)} · ${pct(it.n,total)} %`)}"><span><i style="background:${it.color}"></i>${esc(corta(it.nombre,34))}</span><span><b>${fmt(it.n)}</b> <span class="muted">${pct(it.n,total)} %</span></span></div>`).join('')}</div></div>`;
}
// Pedido de Edwin (26/11): el número sobre cada porción. Solo donde cabe (≥ 4 % de la dona); el resto sigue en la leyenda.
function etiquetasDona(items,total,cx,cy,rad){
  if(!total) return ''; let a0=-Math.PI/2, g='';
  items.forEach(it=>{ const a=it.n/total*Math.PI*2, md=a0+a/2; a0+=a;
    if(items.length>1&&it.n/total<0.04) return;
    const x=items.length===1?cx:cx+rad*Math.cos(md), y=items.length===1?cy-rad:cy+rad*Math.sin(md);
    g+=`<text x="${x.toFixed(1)}" y="${(y+4).toFixed(1)}" text-anchor="middle" class="val-dona" style="pointer-events:none">${fmt(it.n)}</text>`; });
  return g;
}
// Color de una codificación: las 8 primeras de la lista con su color de siempre; las demás, la paleta en orden (ya no «Otros»).
function colTipiN(t,k){ const i=S.tipis.indexOf(t); return i>=0&&i<8? PAL[i] : PAL[k%PAL.length]; }
// Barras por un campo de la base (Entidad, Servicio) de una lista de gestiones.
// conCitas (agendas): pedido de Edwin (27/11, Fase STA14): UN solo número por barra, el más alto entre casos agendados
// y citas (las citas, que suelen ser más), con la etiqueta «agendas»; el largo y el orden van por ese número.
function valAgendas(o){ return Math.max(o.n,o.citas); }
function filasCampoGest(lista,campo,conCitas){ const mp=new Map();
  lista.forEach(c=>{ const k=String(c[campo]||'').trim()||'(vacío)'; const o=mp.get(k)||{n:0,citas:0}; o.n++; o.citas+=(c._citas||0); mp.set(k,o); });
  const v=o=>conCitas?valAgendas(o):o.n;
  return [...mp.entries()].sort((x,y)=>v(y[1])-v(x[1])||x[0].localeCompare(y[0],'es')).map(([k,o])=>({label:k,vals:[v(o)],
    etq:conCitas?`${fmt(v(o))} agendas`:fmt(o.n),
    tip:`<b>${esc(k)}</b><br>${conCitas?`Agendas: <b>${fmt(v(o))}</b>`:`Gestiones: <b>${fmt(o.n)}</b>`}`})); }
function agrupar(lista,fn,max=7){ const m=new Map(); lista.forEach(c=>{ const k=fn(c)||'(vacío)'; m.set(k,(m.get(k)||0)+1); });
  let a=[...m.entries()].sort((x,y)=>y[1]-x[1]); if(a.length>max+1){ const r=a.slice(max).reduce((s,x)=>s+x[1],0); a=a.slice(0,max).concat([['Otros',r]]); } return a; }
/* Líneas */
// Fase E11 (Edwin, reunión 03/12/2026): cada día con su etiqueta. Si no caben derechas, se giran; si ni giradas caben
// (pantalla angosta), la gráfica se ensancha y la tarjeta se desliza de lado. Un valor null (día futuro) no se pinta:
// la línea se corta en hoy en vez de caer a 0.
const LINEA_PX_RECTA=40, LINEA_PX_GIRADA=18;
function lineaSVG(id,cats,series,{fmtX=dm,tipX=d=>`${dm(d)}/${d.slice(0,4)}`}={}){
  const L=44,R=30,T=16, Wc=anchoDe(id), n=cats.length;
  const giro= n>1 && (Wc-L-R)/(n-1) < LINEA_PX_RECTA;
  const W= giro? Math.max(Wc, L+R+(n-1)*LINEA_PX_GIRADA) : Wc;
  const B= giro? 58 : 30, H=220+T+B, iw=W-L-R, ih=H-T-B;
  const hay=v=>v!==null&&v!==undefined;
  const max=nice(Math.max(1,...series.flatMap(s=>s.vals.filter(hay))));
  const x=i=> L+(n<2? iw/2 : i*iw/(n-1)), y=v=> T+ih-v*ih/max;
  let g='';
  for(let k=0;k<=4;k++){ const v=max*k/4, yy=y(v); g+=`<line class="${k?'grid':'eje'}" x1="${L}" x2="${W-R}" y1="${yy}" y2="${yy}"/><text x="${L-8}" y="${yy+4}" text-anchor="end">${fmt(Math.round(v*10)/10)}</text>`; }
  cats.forEach((d,i)=>{ g+= giro
    ? `<text x="${x(i)}" y="${T+ih+14}" text-anchor="end" transform="rotate(-55 ${x(i)} ${T+ih+14})">${fmtX(d)}</text>`
    : `<text x="${x(i)}" y="${H-10}" text-anchor="middle">${fmtX(d)}</text>`; });
  series.forEach(s=>{ g+=`<polyline fill="none" stroke="${s.color}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round" points="${s.vals.map((v,i)=>hay(v)?x(i)+','+y(v):'').filter(Boolean).join(' ')}"/>`; });
  if(n<=45) series.forEach(s=>s.vals.forEach((v,i)=>{ if(hay(v)) g+=`<circle cx="${x(i)}" cy="${y(v)}" r="4" fill="${s.color}" style="stroke:var(--card)" stroke-width="2"/>`; }));
  const cw=n<2? iw : iw/(n-1);
  cats.forEach((d,i)=>{ if(!series.some(s=>hay(s.vals[i]))) return;
    const tip=`<b>${tipX(d)}</b><br>`+series.map(s=>`<span style="color:${s.color}">●</span> ${esc(s.nombre)}: <b>${fmt(s.vals[i])}</b>`).join('<br>');
    g+=`<rect x="${x(i)-cw/2}" y="${T}" width="${cw}" height="${ih}" fill="transparent" data-tip="${esc(tip)}"/>`; });
  if(cats.length<=45&&iw/Math.max(1,cats.length)>=26) series.forEach((s,k)=>s.vals.forEach((v,i)=>{ if(!hay(v)||(series.length>2&&!v)) return; g+=`<text x="${x(i)}" y="${k%2?y(v)+16:y(v)-8}" text-anchor="middle" class="val">${fmt(v)}</text>`; }));
  else if(series.length<=4&&n) series.forEach(s=>{ let i=s.vals.length-1; while(i>0&&!hay(s.vals[i])) i--; if(!hay(s.vals[i])) return; g+=`<text x="${x(i)+8}" y="${y(s.vals[i])-8}" class="val">${fmt(s.vals[i])}</text>`; });
  const svg=`<svg class="ch" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}"${W>Wc?' style="max-width:none"':''}>${g}</svg>`;
  return W>Wc? `<div class="sta-scroll-x" style="overflow-x:auto">${svg}</div>` : svg;
}
/* Columnas apiladas */
function colSVG(id,cats,series,{fmtX=mesTxt}={}){
  const W=anchoDe(id),H=240,L=44,R=12,T=18,B=30, iw=W-L-R, ih=H-T-B;
  const tots=cats.map((_,i)=>series.reduce((s,x)=>s+x.vals[i],0)), max=nice(Math.max(1,...tots));
  const bw=Math.min(46,iw/cats.length*0.62), y=v=>T+ih-v*ih/max;
  let g='';
  for(let k=0;k<=4;k++){ const v=max*k/4, yy=y(v); g+=`<line class="${k?'grid':'eje'}" x1="${L}" x2="${W-R}" y1="${yy}" y2="${yy}"/><text x="${L-8}" y="${yy+4}" text-anchor="end">${fmt(Math.round(v))}</text>`; }
  const paso=Math.max(1,Math.ceil(cats.length/Math.max(3,Math.floor(iw/56))));
  cats.forEach((c,i)=>{ const cx=L+iw*(i+.5)/cats.length; let base=0;
    const vis=series.map((s,k)=>({v:s.vals[i],k})).filter(z=>z.v>0);
    vis.forEach((z,j)=>{ const y0=y(base), y1=y(base+z.v), h=Math.max(y0-y1-(j<vis.length-1?2:0),1);
      const tip=`<b>${fmtX(c)}</b><br><span style="color:${series[z.k].color}">●</span> ${esc(series[z.k].nombre)}: <b>${fmt(z.v)}</b>${series.length>1?`<br>Total: ${fmt(tots[i])}`:''}`;
      g+=`<rect x="${cx-bw/2}" y="${y1}" width="${bw}" height="${h}" rx="${j===vis.length-1?4:1}" fill="${series[z.k].color}" data-tip="${esc(tip)}"/>`; base+=z.v; });
    if(tots[i]&&(cats.length<=14||iw/cats.length>=30)) g+=`<text x="${cx}" y="${y(tots[i])-6}" text-anchor="middle" class="val">${fmt(tots[i])}</text>`;
    if(i%paso===0) g+=`<text x="${cx}" y="${H-10}" text-anchor="middle">${fmtX(c)}</text>`; });
  return `<svg class="ch" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">${g}</svg>`;
}

function pintarGraficas(){
  const ag=$('grAg').value, ent=$('grEnt').value, serv=$('grServ').value, d=$('grD').value, h=$('grH').value;
  const pasaBase=c=>(!ent||(c['Entidad']||'')===ent)&&(!serv||(c['Servicio']||'')===serv);
  const gs=gestFiltradas(ag,d,h).filter(pasaBase), ef=new Set(S.efectivas);
  const esEf=c=>ef.has(c._tipi);
  $('grEfInfo').textContent = S.efectivas.length? `Efectivas: ${S.efectivas.join(', ')}` : 'No hay tipificaciones marcadas como efectivas';
  const todos=Object.values(S.casos).filter(pasaBase);
  const pend=todos.filter(c=>c._agente&&c._estado==='pendiente'&&(!ag||c._agente===ag)).length, nEf=gs.filter(esEf).length, citas=gs.reduce((t,c)=>t+(c._citas||0),0);
  $('grKpis').innerHTML=[['Gestionados',fmt(gs.length)],['Agendas',fmt(citas)],['Efectividad (citas ÷ gestiones)',fmt(pct(citas,gs.length))+' %'],['Pendientes en bandejas',fmt(pend)],['Sin asignar',fmt(todos.filter(c=>!c._agente&&c._estado==='pendiente').length)]]
    .map(([a,b])=>`<div class="kpi"><small>${a}</small><b>${b}</b></div>`).join('');

  // asesores a mostrar
  const porAg=new Map(); gs.forEach(c=>{ const o=porAg.get(c._agente)||{g:0,e:0,citas:0,t:{}}; o.g++; if(esEf(c)){o.e++; o.citas+=(c._citas||0);} o.t[c._tipi]=(o.t[c._tipi]||0)+1; porAg.set(c._agente,o); });
  const ases=S.agentes.filter(a=>(!ag||a.id===ag)&&(a.activo!==false||porAg.has(a.id)));
  const dat=id=>porAg.get(id)||{g:0,e:0,citas:0,t:{}};

  // 1. Agendas por asesor
  const asesAg=ases.filter(a=>{ const o=dat(a.id); return o.e>0||o.citas>0; }); // pedido de Edwin 25/11: solo con agendas o citas
  if(!asesAg.length) $('grAgAs').innerHTML=vacioG(ases.length?'Ninguna asesora tiene agendas con estos filtros.':'No hay asesores.');
  else { const rows=asesAg.map(a=>{ const o=dat(a.id), v=valAgendas({n:o.e,citas:o.citas}); return {label:a.nombre,vals:[v],etq:`${fmt(v)} agendas`,
      tip:`<b>${esc(a.nombre)}</b><br>Agendas: <b>${fmt(v)}</b><br>Gestionados: ${fmt(o.g)}<br>Efectividad: ${pct(o.citas,o.g)} %`}; }).sort((x,y)=>y.vals[0]-x.vals[0]||x.label.localeCompare(y.label,'es'));
    $('grAgAs').innerHTML=hbarSVG('grAgAs',rows,[{nombre:'Agendas',color:G_AG}]); }

  // Pedido de Edwin (26/11): agendas y gestiones por entidad y por servicio (mismos filtros de arriba).
  const agen=gs.filter(esEf);
  [['grAgEnt','Entidad'],['grAgServ','Servicio']].forEach(([id,campo])=>{ $(id).innerHTML= agen.length? hbarSVG(id,filasCampoGest(agen,campo,true),[{nombre:'Agendas',color:G_AG}],{maxLabel:30}) : vacioG('No hay agendas con estos filtros.'); });
  [['grGeEnt','Entidad'],['grGeServ','Servicio']].forEach(([id,campo])=>{ $(id).innerHTML= gs.length? hbarSVG(id,filasCampoGest(gs,campo,false),[{nombre:'Gestiones',color:G_LIN}],{maxLabel:30}) : vacioG(); });

  const asesCon=ases.filter(a=>dat(a.id).g>0);
  if(!gs.length){ ['grDona','grEfec','grDia'].forEach(id=>$(id).innerHTML=vacioG()); }
  else {
    // 3. Dona general
    const cnt=agrupar(gs,c=>c._tipi,Infinity); // pedido de Edwin (26/11): TODAS las codificaciones, sin «Otros»
    $('grDona').innerHTML=donaSVG(cnt.map(([t,n],k)=>({nombre:t,n,color:colTipiN(t,k)})),gs.length,'gestiones');
    // 4. Efectividad
    const rowsE=asesCon.map(a=>{ const o=dat(a.id), p=pct(o.citas,o.g); return {label:a.nombre,vals:[p],etq:`${p} %`,tip:`<b>${esc(a.nombre)}</b><br>${fmt(o.citas)} citas ÷ ${fmt(o.g)} gestionados<br>Efectividad: <b>${p} %</b>`}; }).sort((x,y)=>y.vals[0]-x.vals[0]);
    $('grEfec').innerHTML=hbarSVG('grEfec',rowsE,[{nombre:'Efectividad',color:'#2e7d32'}],{maxFijo:Math.max(100,...rowsE.map(r=>r.vals[0]))});
    // 5. Por día
    const fechas=gs.map(c=>c._fg.slice(0,10)).sort();
    const hoyD=ahora().slice(0,10); // Fase E11: los días después de hoy no se pintan en 0 (la línea se corta en hoy)
    const H=diasHabilesGrafica(fechas,{desde:d||fechas[0],hasta:h||fechas[fechas.length-1],tope:h&&h<hoyD?h:hoyD,festivos:S.festivos}), dias=H.dias;
    const serD=[{nombre:'Gestiones',color:G_LIN,vals:dias.map(x=>x>hoyD? null : fechas.filter(f=>H.de[f]===x).length)}];
    $('grDia').innerHTML=lineaSVG('grDia',dias,serD);
  }

  // ---- Por campos de la base
  const U = todos; // toda la base (solo aplican los filtros de Entidad y Servicio)
  const est=c=> c._estado==='gestionado'?'Gestionado':c._estado==='fuera'?'Fuera de gestión':(c._agente?'Pendiente':'Sin asignar');
  const SER = ['Gestionado','Pendiente','Sin asignar','Fuera de gestión'].map(n=>({nombre:n,color:C_UNIV[n]}));
  const parte = c=>['Gestionado','Pendiente','Sin asignar','Fuera de gestión'].indexOf(est(c));
  $('univInfo').textContent = `Composición de toda la base: ${fmt(U.length)} casos${ent||serv?' (filtrada por Entidad/Servicio)':''}. Las barras se dividen en gestionado, pendiente, sin asignar y fuera de gestión (Estado distinto de «En proceso» o «Sin contacto»).`;
  const ids=['grEnt2','grServ2','grEst','grCups'];
  if(!U.length){ ids.forEach(id=>$(id).innerHTML=vacioG()); return; }
  const filasPor=(campo,max)=>{ const m=new Map(); U.forEach(c=>{ const k=c[campo]||'(vacío)'; if(!m.has(k)) m.set(k,SER.map(()=>0)); m.get(k)[parte(c)]++; });
    let a=[...m.entries()].sort((x,y)=>y[1].reduce((s,v)=>s+v,0)-x[1].reduce((s,v)=>s+v,0));
    if(max && a.length>max) a=a.slice(0,max);
    return a.map(([k,v])=>{ const t=v.reduce((s,x)=>s+x,0); return {label:k,vals:v,tip:`<b>${esc(k)}</b><br>Total: ${fmt(t)}<br>`+SER.map((s,i)=>v[i]?`<span style="color:${s.color}">●</span> ${s.nombre}: ${fmt(v[i])} (${pct(v[i],t)} %)`:'').filter(Boolean).join('<br>')}; }); };
  $('grEnt2').innerHTML=hbarSVG('grEnt2',filasPor('Entidad',15),SER,{maxLabel:22})+leyenda(SER);
  const servG=agrupar(U,c=>(c['Servicio']||'').trim(),7);
  $('grServ2').innerHTML=donaSVG(servG.map(([t,n],i)=>({nombre:t,n,color:t==='Otros'?OTRO:PAL[i%8]})),U.length,'casos');
  const estG=agrupar(U,c=>(c['Estado']||'').trim(),7);
  $('grEst').innerHTML=donaSVG(estG.map(([t,n],i)=>({nombre:t,n,color:t==='Otros'?OTRO:PAL[i%8]})),U.length,'casos');
  $('grCups').innerHTML=hbarSVG('grCups',filasPor('Descripcion Cups',10),SER,{maxLabel:30})+leyenda(SER);
}

/* ---------- Gestionados (supervisor) ---------- */
function cambiosEstado(){
  const q=$('gsQ').value.trim().toLowerCase(), d=$('gsD').value, h=$('gsH').value, out=[];
  Object.values(S.casos).forEach(c=>(c._hist||[]).forEach(x=>{ if(!x||!x.fecha||!(x.origen==='actualizar'||x.origen==='carga')) return;
    const f=String(x.fecha).slice(0,10); if(q?!String(c['Numero Autorizacion']).toLowerCase().includes(q):(d&&f<d)||(h&&f>h)) return;
    out.push({c,x}); }));
  return out.sort((a,b)=>String(b.x.fecha).localeCompare(String(a.x.fecha)));
}
function pintarCambios(){
  const l=cambiosEstado(), max=50, box=$('gsCambios'); if(!box) return;
  if(!l.length){ box.innerHTML='<p class="muted" style="margin:0">No hay cambios de estado con estos filtros.</p>'; return; }
  box.innerHTML=`<div class="tw"><table><thead><tr><th>Fecha</th><th>Hora</th><th>Numero Autorizacion</th><th>Cambio</th><th>Efecto</th><th>Hecho por</th><th>Cómo</th></tr></thead><tbody>
    ${l.slice(0,max).map(({c,x})=>`<tr><td class="nw">${verFecha(x.fecha)}</td><td class="nw">${String(x.fecha).slice(11,19)}</td><td class="nw">${esc(c['Numero Autorizacion'])}</td><td>${esc(x.de||'(vacío)')} → ${esc(x.a||'')}</td><td>${x.sale?'Salió de la gestión'+(x.agente?' (era de '+esc(nombreAgente(String(x.agente)))+')':''):x.vuelve?'Volvió a disponibles':'—'}</td><td>${esc(x.por||'—')}</td><td>${x.origen==='actualizar'?'Actualizar estado':'Carga de la base'}</td></tr>`).join('')}
  </tbody></table></div>${l.length>max?`<p class="muted" style="margin:8px 0 0;font-size:12px">Se muestran los ${max} más recientes de ${l.length.toLocaleString('es-CO')}. Usa el buscador o las fechas para acotar.</p>`:''}`;
}
// Se leen aparte de la base, al dejar de escribir en el buscador. Vale solo la última respuesta.
let movPide=0, movEspera=0, movPag=1;
function pedirMovimientos(){ movPag=1; clearTimeout(movEspera); movEspera=setTimeout(leerMovimientos,300); }
function pagMovimientos(d){ movPag+=d; return leerMovimientos(); }
async function leerMovimientos(){
  const box=$('gsMov'), yo=++movPide, q=$('gsQ').value.trim(); if(!box) return;
  let R; try{ R=await API.movimientos(q?{buscar:q,pagina:movPag}:{desde:$('gsD').value,hasta:$('gsH').value,pagina:movPag}); }
  catch(e){ if(yo===movPide) box.innerHTML=`<p class="muted" style="margin:0">No se pudieron leer los movimientos: ${esc(e.message)}</p>`; return; }
  if(yo!==movPide) return;
  $('gsMovDesde').textContent=R.desde?`Se registran desde el ${diaMes(R.desde)}.`:'Se registran desde que se instaló esta versión.';
  if(!R.total){ box.innerHTML=`<p class="muted" style="margin:0">${q?'Ese caso no tiene movimientos registrados.':'No hay movimientos con estas fechas.'}</p>`; return; }
  const pags=Math.ceil(R.total/R.porPagina), quien=(t,es)=>es?`<b>${esc(t)}</b>`:`<span class="muted">${esc(t)}</span>`;
  box.innerHTML=`<div class="tw"><table><thead><tr><th>Fecha</th><th>Hora</th><th>Numero Autorizacion</th><th>Salió de</th><th>Llegó a</th><th>Cómo</th><th>Hecho por</th></tr></thead><tbody>
    ${R.filas.map(x=>`<tr><td class="nw">${verFecha(x.fecha)}</td><td class="nw">${x.fecha.slice(11,19)}</td><td class="nw">${esc(x.numero)}</td><td>${quien(x.de,x.deAsesora)}${x.gestionado?' <span class="muted">(gestionado)</span>':''}</td><td>${quien(x.a,x.aAsesora)}</td><td>${esc(x.motivo)}${x.detalle?`<br><small class="muted">${esc(x.detalle)}</small>`:''}</td><td>${esc(x.por||'Sin dato')}</td></tr>`).join('')}
  </tbody></table></div><div class="fila" style="margin-top:8px"><span class="muted" style="font-size:12px">${fmt(R.total)} ${R.total===1?'movimiento':'movimientos'}${pags>1?` · página ${fmt(R.pagina)} de ${fmt(pags)}`:''}</span>${pags>1?`<button class="btn sm" type="button" ${R.pagina>1?'':'disabled'} data-onclick="STAapp.pagMovimientos(-1)">Más nuevos</button><button class="btn sm" type="button" ${R.pagina<pags?'':'disabled'} data-onclick="STAapp.pagMovimientos(1)">Más viejos</button>`:''}</div>`;
}
function gestSupLista(){
  const ti=$('gsTi').value;
  return gestFiltradas($('gsAg').value,$('gsD').value,$('gsH').value).filter(c=>!ti||c._tipi===ti).sort((a,b)=>b._fg.localeCompare(a._fg));
}
function pintarGestSup(){
  pintarCambios(); pedirMovimientos();
  const l=gestSupLista(), tot=Object.values(S.casos).filter(c=>c._estado==='gestionado').length+gestHistCuenta().length;
  const max=20;
  const tis=[...new Set([...S.tipis,...Object.values(S.casos).filter(c=>c._estado==='gestionado'&&c._tipi).map(c=>c._tipi)])];
  const vs=$('gsRegServ').value, servs=serviciosSTA(Object.values(S.casos).filter(c=>c._estado==='gestionado')); // Fase E5: por servicio
  $('gsRegServ').innerHTML='<option value="">Todos los servicios</option>'+servs.map(x=>`<option value="${esc(x)}">${esc(x)}</option>`).join(''); $('gsRegServ').value=servs.includes(vs)?vs:'';
  // Fase E13 (usuario, 03/12/2026): asesor opcional, solo los ASESOR ACTIVOS de ORLANT.
  const va=$('gsRegAse').value, act=S.agentes.filter(a=>a.activo!==false);
  $('gsRegAse').innerHTML='<option value="">Nadie: quedan disponibles</option>'+act.map(a=>`<option value="${esc(a.id)}">${esc(a.nombre)}</option>`).join(''); $('gsRegAse').value=act.some(a=>a.id===va)?va:'';
  pintarRegTiOpciones(tis);
  const vivos=new Set(l.map(c=>c._id)); [...selGest].forEach(id=>{ if(!vivos.has(id)) selGest.delete(id); });
  pintarRegSelBtn(); // Fase E13: «Asignar marcados a <asesor>» si se eligió uno
  if(pintarBuscados(max)) return;
  $('gsInfo').innerHTML = `${l.length.toLocaleString('es-CO')} gestiones${l.length!==tot?` (de ${tot.toLocaleString('es-CO')} en total)`:''}`
    + (l.length>max?` · Se muestran las últimas ${max}. Para ver todas usa <b>Exportar a Excel</b>.`:'');
  if(!l.length){ $('gsTabla').innerHTML='<div class="card vacio">No hay gestiones para mostrar.</div>'; return; }
  const vis=l.slice(0,max), marcables=vis.filter(c=>!c._virtual), todos=marcables.length>0&&marcables.every(c=>selGest.has(c._id));
  $('gsTabla').innerHTML=`<div class="tw"><table><thead><tr><th><input type="checkbox" aria-label="Marcar todos los mostrados" ${todos?'checked':''} data-onchange="STAapp.marcarGestTodos(this.checked)"></th><th>Fecha</th><th>Hora</th><th>Numero Autorizacion</th><th>Servicio</th><th>Codificación</th><th>Citas</th><th>Agente</th><th>Ver gestión</th></tr></thead><tbody>
    ${vis.map(c=>`<tr><td><input type="checkbox" aria-label="Marcar ${esc(c['Numero Autorizacion'])}" ${selGest.has(c._id)?'checked':''}${c._virtual?' disabled title="Gestión anterior de este caso: solo se puede regresar la actual"':''} data-onchange="STAapp.marcarGest(${jsArg(c._id)},this.checked)"></td><td class="nw">${verFecha(c._fg)}</td><td class="nw">${c._fg.slice(11,19)==='00:00:00'?'':c._fg.slice(11,19)}</td><td class="nw">${esc(c['Numero Autorizacion'])}</td><td>${esc(c['Servicio']||'')}</td><td><span class="tag ${S.efectivas.includes(c._tipi)?'v':''}">${esc(c._tipi)}</span></td><td>${c._citas||''}</td><td>${esc(nombreAgente(c._agente))}</td><td>${botonOjo(c)}</td></tr>`).join('')}
  </tbody></table></div>${l.length>max?`<div class="fila" style="margin-top:10px"><span class="muted">Mostrando las últimas ${max} de ${l.length.toLocaleString('es-CO')}.</span><button class="btn pri sm" data-onclick="STAapp.exportarGestionados()">Descargar todas (Excel)</button></div>`:''}`;
}
// Pedido de Edwin (23/12/2026): con algo escrito en el buscador, la lista muestra los casos con ese número en CUALQUIER bandeja y
// de cualquier fecha (primero el número exacto), dónde está cada uno y el botón para regresarlo a disponibles.
function buscadosSup(){
  const q=$('gsQ').value.trim().toLowerCase(); if(!q) return null;
  const parecido=c=>{ const n=String(c['Numero Autorizacion']).toLowerCase(); return n===q?3:n.startsWith(q)?2:n.includes(q)?1:0; };
  return Object.values(S.casos).map(c=>[parecido(c),c]).filter(x=>x[0]).sort((a,b)=>b[0]-a[0]).map(x=>x[1]);
}
function bandejaDe(c){
  const de=c._agente?' · '+nombreAgente(c._agente):'';
  if(c._estado==='gestionado') return (c._rell&&c._rell.estado==='pendiente'?'Volver a llamar':'Gestionado')+de;
  return c._estado==='fuera'?'Fuera de gestión':c._agente?'Pendiente'+de:'Disponible';
}
function pintarBuscados(max){
  const l=buscadosSup(); $('gsQx').classList.toggle('hidden',!l); if(!l) return false;
  const q=$('gsQ').value.trim(), n=l.length;
  $('gsInfo').textContent=n?`${n.toLocaleString('es-CO')} ${n===1?'caso':'casos'} con «${q}» en todas las bandejas${n>max?`. Se muestran ${max}: escribe más números para acotar`:''}`:'';
  if(!n){ $('gsTabla').innerHTML='<div class="card vacio">No hay ningún caso con ese número. Revisa que esté bien escrito; los casos retirados no aparecen.</div>'; return true; }
  $('gsTabla').innerHTML=`<div class="tw"><table><thead><tr><th>Numero Autorizacion</th><th>Dónde está</th><th>Regresar</th><th>Última codificación</th><th>Servicio</th><th>Descripcion Cups</th><th>Estado</th></tr></thead><tbody>
    ${l.slice(0,max).map(c=>`<tr><td class="nw"><b>${esc(c['Numero Autorizacion'])}</b></td><td><span class="tag">${esc(bandejaDe(c))}</span></td>
      <td>${c._estado==='gestionado'||(c._estado==='pendiente'&&c._agente)?`<button type="button" class="btn sm nw" aria-label="Regresar a disponibles el caso ${esc(c['Numero Autorizacion'])}" data-onclick="STAapp.regresarUno(${jsArg(c._id)})">Regresar a disponibles</button>`:`<span class="muted">${c._estado==='fuera'?'No se gestiona con ese estado':'Ya está disponible'}</span>`}</td>
      <td>${ultimaCod(c)}</td><td>${esc(c['Servicio']||'')}</td><td>${esc(c['Descripcion Cups']||'')}</td><td>${esc(c['Estado']||'')}</td></tr>`).join('')}
  </tbody></table></div>`;
  return true;
}
function limpiarBusqueda(){ $('gsQ').value=''; pintarGestSup(); $('gsQ').focus(); }
// Lo mismo que «Regresar marcados» (gestionado) o «Devolver a disponibles» (pendiente de una asesora), para ese caso.
async function regresarUno(id){
  const c=S.casos[id]; if(!c) return;
  const num=c['Numero Autorizacion'], pend=c._estado==='pendiente', fuera=!pend&&!gestionableSTA(c);
  const msg=pend?`El caso ${num} está pendiente en la bandeja de ${nombreAgente(c._agente)}. ¿Devolverlo a disponibles?`
    :fuera?`El caso ${num} tiene el estado «${c['Estado']}»: al regresarlo queda «Fuera de gestión», no en disponibles. Su gestión queda en «Gestiones anteriores». ¿Continuar?`
    :`¿Regresar a disponibles el caso ${num}? Vuelve a la bolsa libre para reasignarlo; su gestión queda en «Gestiones anteriores».`;
  if(!await confirmar(msg,{titulo:'Regresar a disponibles',ok:'Regresar'})) return;
  const r=await accion(()=>pend?API.devolver(c._agente,[c._id]):API.regresar({numeros:[c._id]}),'No se pudo regresar');
  await refrescar(); pintarGestSup();
  if(r) toast(!(pend?r.devueltos:r.regresados)?'Ese caso ya había cambiado: mira dónde está ahora':fuera?`El caso ${num} quedó «Fuera de gestión»`:`El caso ${num} ya está en disponibles`);
}
const selGest=new Set();
// Fase STA16 (pedido de Edwin, 30/11): el botón dice qué codificación y cuántos casos regresa, y se actualiza al cambiarla.
// Fase E5 (Edwin, 02/12/2026): servicios de una lista de casos (columna Servicio de la base), ordenados.
function serviciosSTA(lista){ return [...new Set(lista.map(c=>String(c['Servicio']||'').trim()).filter(Boolean))].sort((a,b)=>a.localeCompare(b,'es')); }
// Fase E5: gestionados con esa codificación y, si se eligió, de ese servicio.
// Fase E12 (Edwin, reunión 03/12/2026): y, si se eligió, solo los gestionados en un rango de FECHA DE GESTIÓN (cada lado
// opcional), para no regresar —y volver a llamar— a los que se gestionaron ayer.
function rangoRegresar(){ return {d:($('gsRegD')||{}).value||'', h:($('gsRegH')||{}).value||''}; }
function enRangoRegresar(c,rg){ if(!rg.d&&!rg.h) return true; const f=String(c._fg||'').slice(0,10); return !!f&&(!rg.d||f>=rg.d)&&(!rg.h||f<=rg.h); }
function rangoRegresarTxt(rg){ const f=x=>x.slice(8,10)+'/'+x.slice(5,7)+'/'+x.slice(0,4);
  return rg.d&&rg.h? `gestionados del ${f(rg.d)} al ${f(rg.h)}` : rg.d? `gestionados desde el ${f(rg.d)}` : rg.h? `gestionados hasta el ${f(rg.h)}` : ''; }
// Fase E13 (usuario, 03/12/2026): y, si se eligieron, solo unas «Descripcion Cups» (regCups: null = todas).
function gestParaRegresar(t){ return gestRegresarBase(t,false); }
// t === null: cualquier codificación (para armar las opciones de CUPS); sinCups: sin aplicar el filtro de CUPS.
function gestRegresarBase(t,sinCups){ const sv=($('gsRegServ')||{}).value||'', rg=rangoRegresar();
  return Object.values(S.casos).filter(c=>c._estado==='gestionado'&&(t===null||c._tipi===t)&&(!sv||String(c['Servicio']||'').trim()===sv)&&enRangoRegresar(c,rg)&&(sinCups||!regCups||regCups.has(cupsSTA(c)))); }
function cupsSTA(c){ return String(c['Descripcion Cups']||'').trim(); }
// Fase E13: como el servidor (esGestionable): sin estado, «En proceso» o «Sin contacto» vuelven a la bolsa (o al asesor);
// con otro estado el caso queda «Fuera de gestión» y no se asigna a nadie.
function gestionableSTA(c){ const n=String(c['Estado']==null?'':c['Estado']).normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim().toLowerCase().replace(/\s+/g,' '); return !n||n==='en proceso'||n==='sin contacto'; }
// Fase E13: asesor opcional (solo ASESOR activos de ORLANT); sin asesor, a disponibles como siempre.
function asesorRegresar(){ const id=($('gsRegAse')||{}).value||''; if(!id) return null; const a=S.agentes.find(x=>x.id===id&&x.activo!==false); return a?{id:a.id,nombre:a.nombre}:null; }
// Fase E13: «Descripción CUPS» con selección múltiple; sus opciones salen de los gestionados del servicio elegido (y de la
// codificación y las fechas), con su cantidad. Mismo aspecto que los filtros de «Asignar».
var regCups=null;
function opcionesRegCups(){ const m=new Map(); gestRegresarBase(($('gsRegTi')||{}).value||null,true).forEach(c=>{ const v=cupsSTA(c); m.set(v,(m.get(v)||0)+1); });
  if(regCups) regCups.forEach(v=>{ if(!m.has(v)) m.set(v,0); });
  return [...m.entries()].sort((a,b)=>String(a[0]).localeCompare(String(b[0]),'es')); }
function regCupsTexto(){ if(!regCups) return 'Todas'; if(!regCups.size) return 'Ninguna'; return regCups.size===1?([...regCups][0]||'(vacío)'):`${regCups.size} de ${opcionesRegCups().length}`; }
function pintarRegCupsLista(){ const l=$('gsRegCupsList'); if(!l) return; const ops=opcionesRegCups();
  l.innerHTML=ops.length?ops.map(([v,n])=>`<label data-v="${esc(String(v).toLowerCase())}"><input type="checkbox" value="${esc(v)}" ${!regCups||regCups.has(v)?'checked':''} data-onchange="STAapp.marcarRegCups(this)"> <span>${esc(v||'(vacío)')} <span class="muted">(${n.toLocaleString('es-CO')})</span></span></label>`).join(''):'<p class="muted" style="padding:6px">Sin opciones</p>'; }
function toggleRegCups(){ const p=$('gsRegCupsPan'); if(!p) return; if(p.classList.contains('hidden')){ pintarRegCupsLista(); const q=p.querySelector('input'); if(q) q.value=''; } p.classList.toggle('hidden'); }
function cerrarRegCups(){ const p=$('gsRegCupsPan'); if(p) p.classList.add('hidden'); }
function filtrarRegCups(q){ q=String(q||'').toLowerCase(); ROOT.querySelectorAll('#gsRegCupsList label').forEach(l=>l.style.display=l.dataset.v.includes(q)?'':'none'); }
function regCupsNormalizar(){ const t=opcionesRegCups().map(o=>o[0]); if(regCups&&regCups.size===t.length&&t.every(v=>regCups.has(v))) regCups=null; }
function marcarRegCups(el){ if(!regCups) regCups=new Set(opcionesRegCups().map(o=>o[0])); if(el.checked) regCups.add(el.value); else regCups.delete(el.value); regCupsNormalizar(); pintarRegTiOpciones(); }
function todoRegCups(on){ if(!regCups) regCups=new Set(opcionesRegCups().map(o=>o[0]));
  ROOT.querySelectorAll('#gsRegCupsList label').forEach(l=>{ if(l.style.display==='none') return; const cb=l.querySelector('input'); cb.checked=on; if(on) regCups.add(cb.value); else regCups.delete(cb.value); });
  regCupsNormalizar(); pintarRegTiOpciones(); }
// Fase E13: la lista de CUPS depende del servicio; al cambiarlo vuelve a «Todas».
function cambiarRegServ(){ regCups=null; pintarRegTiOpciones(); }
// Fase E13: el conteo antes de confirmar: «Se regresan N a disponibles» o «Se asignan N a <asesor>», con los filtros.
function textoRegresar(t,l,a){
  const sv=($('gsRegServ')||{}).value||'', rt=rangoRegresarTxt(rangoRegresar()), nf=x=>x.toLocaleString('es-CO');
  const tot=Object.values(S.casos).filter(c=>c._estado==='gestionado'&&c._tipi===t).length;
  const fuera=l.filter(c=>!gestionableSTA(c)).length, n=l.length-fuera;
  const det=`de ${nf(tot)} casos «${t}»${sv?` del servicio «${sv}»`:''}${regCups?`, ${regCups.size===1?'1 descripción CUPS':nf(regCups.size)+' descripciones CUPS'}`:''}${rt?', '+rt:''}`;
  return (a?`Se asignan ${nf(n)} a ${a.nombre}`:`Se regresan ${nf(n)} a disponibles`)+` (${det})`+(fuera?`; ${nf(fuera)} ${fuera===1?'queda':'quedan'} «Fuera de gestión» por su estado`:'')+'.';
}
function resultadoRegresar(r){ return r.agente!==undefined? `${r.asignados} casos asignados a ${r.agente}`+(r.regresados>r.asignados?` (${r.regresados-r.asignados} fuera de gestión)`:'') : `${r.regresados} casos regresados a disponibles`; }
function pintarRegSelBtn(){ const bs=$('gsRegSelBtn'); if(!bs) return; const a=asesorRegresar(); bs.disabled=!selGest.size; bs.textContent=`${a?'Asignar marcados a '+a.nombre:'Regresar marcados'} (${selGest.size.toLocaleString('es-CO')})`; }
// Fase E12: las cantidades del selector siguen al servicio y a las fechas elegidas.
function pintarRegTiOpciones(tis){
  tis=tis||[...new Set([...S.tipis,...Object.values(S.casos).filter(c=>c._estado==='gestionado'&&c._tipi).map(c=>c._tipi)])];
  const vr=$('gsRegTi').value; $('gsRegTi').innerHTML='<option value="">Elige la codificación</option>'+tis.map(t=>{ const n=gestParaRegresar(t).length; return `<option value="${esc(t)}">${esc(t)} (${n.toLocaleString('es-CO')})</option>`; }).join(''); $('gsRegTi').value=vr; pintarRegTiBtn();
}
function pintarRegTiBtn(){
  const b=$('gsRegTiBtn'); if(!b) return;
  const rg=rangoRegresar(), mal=!!(rg.d&&rg.h&&rg.d>rg.h), a=asesorRegresar(); // Fase E13: + asesor opcional
  const t=$('gsRegTi').value, sv=($('gsRegServ')||{}).value||'', l=t&&!mal?gestParaRegresar(t):[], n=l.length;
  const accionTxt=a?'Asignar a '+a.nombre:'Regresar a disponibles';
  b.textContent=t?`${accionTxt} (${t}${sv?' · '+sv:''} · ${n.toLocaleString('es-CO')})`:accionTxt;
  b.disabled=!t||!n;
  const cv=$('gsRegCupsVal'); if(cv) cv.textContent=regCupsTexto(); // Fase E13
  pintarRegSelBtn();
  // Fase E12 + E13: antes de confirmar, cuántos se regresan (o se asignan al asesor elegido) y con qué filtros.
  explicarRegresar(mal?'':t);
  const info=$('gsRegInfo'); if(!info) return;
  info.textContent= mal? 'La fecha «desde» es posterior a «hasta».' : !t? '' : textoRegresar(t,l,a);
}
// El número de «Regresar por codificación» cuenta los casos que HOY siguen en Gestionados con ella. Las demás gestiones con esos filtros ya no
// están ahí: se devolvieron (la gestión guarda qué día y quién) o el caso se volvió a gestionar.
function cuentaRegresar(t){
  const sv=($('gsRegServ')||{}).value||'', rg=rangoRegresar(), dias=new Map(), r={total:0,siguen:0,devueltas:0,otras:0};
  Object.values(S.casos).forEach(c=>{
    if((sv&&String(c['Servicio']||'').trim()!==sv)||(regCups&&!regCups.has(cupsSTA(c)))) return;
    if(c._estado==='gestionado'&&c._tipi===t&&enRangoRegresar(c,rg)){ r.total++; r.siguen++; }
    (c._prev||[]).forEach(p=>{ if(!p||p.tipi!==t||!p.fg||!enRangoRegresar({_fg:p.fg},rg)) return; r.total++;
      if(!p.regresado){ r.otras++; return; }
      r.devueltas++; const k=String(p.regresado).slice(0,10)+'|'+(p.por||'Sin dato'); dias.set(k,(dias.get(k)||0)+1); });
  });
  r.dias=[...dias].sort().map(([k,n])=>({dia:k.slice(0,10),por:k.slice(11),n}));
  return r;
}
function dondeEstan(t){
  const sv=($('gsRegServ')||{}).value||'', rg=rangoRegresar(), r={total:0,aqui:0,bandeja:0,libres:0,fuera:0,otra:0,repetidos:0};
  Object.values(S.casos).forEach(c=>{
    if((sv&&String(c['Servicio']||'').trim()!==sv)||(regCups&&!regCups.has(cupsSTA(c)))) return;
    let n=0;
    if(c._estado==='gestionado'&&c._tipi===t&&enRangoRegresar(c,rg)){ n++; r.aqui++; }
    (c._prev||[]).forEach(p=>{ if(!p||!p.cuenta||!p.fg||p.tipi!==t||!enRangoRegresar({_fg:p.fg},rg)) return;
      n++; r[c._estado==='gestionado'?'otra':c._estado==='fuera'?'fuera':c._agente?'bandeja':'libres']++; });
    r.total+=n; if(n>1) r.repetidos++;
  });
  return r;
}
function explicarRegresar(t){
  const box=$('gsRegExp'); if(!box) return; box.classList.toggle('hidden',!t); if(!t){ box.innerHTML=''; return; }
  const r=cuentaRegresar(t), rt=rangoRegresarTxt(rangoRegresar()).replace('gestionados ',''), v=(n,a,z)=>`<b>${fmt(n)}</b> ${n===1?a:z}`;
  const partes=[v(r.siguen,'sigue ahí','siguen ahí')].concat(r.devueltas?[v(r.devueltas,'se devolvió','se devolvieron')]:[],r.otras?[v(r.otras,'es de un caso que se volvió a gestionar o venía en el Excel histórico','son de casos que se volvieron a gestionar o venían en el Excel histórico')]:[]);
  const h=dondeEstan(t), li=(n,x)=>`<li><b>${fmt(n)}</b> ${x}</li>`;
  box.innerHTML=(h.total?`<b>Dónde están hoy:</b> la torta de codificaciones cuenta ${v(h.total,'caso','casos')} «${esc(t)}» con estas fechas.
    <ul class="gs-hoy">${li(h.aqui,h.aqui===1?'sigue aquí, en Gestionados':'siguen aquí, en Gestionados')}${li(h.bandeja,'en bandejas de asesoras, pendientes')}${li(h.libres,h.libres===1?'disponible, sin asignar':'disponibles, sin asignar')}${li(h.fuera,'fuera de gestión, por su Estado')}${h.otra?li(h.otra,'en Gestionados, con otra gestión de un mes posterior'):''}</ul>`
    +(h.repetidos?`<small>${v(h.repetidos,'caso cuenta','casos cuentan')} en más de un mes, igual que en la torta.</small>`:'')+(h.libres?'<small>Para asignar los disponibles: «Agentes y asignación», filtro «Última codificación».</small>':''):'')
    + `<div${h.total?' class="gs-antes"':''}><b>Qué cuenta «${esc(t)}»:</b> los casos que hoy siguen en Gestionados con esa codificación, por la fecha de esa última gestión. `
    + `${rt?rt.charAt(0).toUpperCase()+rt.slice(1):'En todas las fechas'} hubo ${v(r.total,'gestión','gestiones')}: ${partes.length>1?partes.slice(0,-1).join(', ')+' y '+partes[partes.length-1]:partes[0]}.`
    + (r.dias.length?`<br><b>Quién las devolvió:</b> ${r.dias.map(x=>`${diaMes(x.dia)}, ${esc(x.por)}: <b>${fmt(x.n)}</b>`).join(' · ')}.`:'')
    + '<br><small>No incluye los casos retirados ni los de una carga eliminada.</small></div>';
}
function marcarGest(id,on){ if(on) selGest.add(id); else selGest.delete(id); pintarGestSup(); }
function marcarGestTodos(on){ gestSupLista().slice(0,20).filter(c=>!c._virtual).forEach(c=>{ if(on) selGest.add(c._id); else selGest.delete(c._id); }); pintarGestSup(); }
async function regresarPorTipi(){
  const t=$('gsRegTi').value; if(!t) return toast('Elige la codificación');
  const sv=($('gsRegServ')||{}).value||'', rg=rangoRegresar(), rt=rangoRegresarTxt(rg), a=asesorRegresar();
  if(rg.d&&rg.h&&rg.d>rg.h) return toast('La fecha «desde» es posterior a «hasta»');
  const l=gestParaRegresar(t); if(!l.length) return toast(sv||rt||regCups?'No hay gestionados con esa codificación y esos filtros':'No hay gestionados con esa codificación');
  // Fase E12: + fechas; Fase E13: + Descripción CUPS y asesor opcional
  const cuerpo=Object.assign({tipi:t},sv?{servicio:sv}:{},rg.d?{desde:rg.d}:{},rg.h?{hasta:rg.h}:{},regCups?{cups:[...regCups]}:{},a?{agenteId:a.id}:{});
  if(!await confirmar(textoRegresar(t,l,a)+(a?' Quedan pendientes en su bandeja; su gestión queda en «Gestiones anteriores».':' Vuelven a la bolsa libre para reasignarlos; su gestión queda en «Gestiones anteriores».'),{titulo:a?'Asignar a '+a.nombre:'Regresar a disponibles',ok:a?'Asignar':'Regresar'})) return;
  const r=await accion(()=>API.regresar(cuerpo),'No se pudo regresar');
  await refrescar(); selGest.clear(); pintarGestSup(); if(r) toast(resultadoRegresar(r));
}
async function regresarSel(){
  const ids=[...selGest]; if(!ids.length) return toast('Marca al menos un caso');
  const a=asesorRegresar(); // Fase E13: el asesor elegido también vale para los marcados
  if(!await confirmar(a?`¿Asignar a ${a.nombre} los ${ids.length} casos marcados? Quedan pendientes en su bandeja; su gestión queda en «Gestiones anteriores».`:`¿Regresar a disponibles los ${ids.length} casos marcados? Vuelven a la bolsa libre para reasignarlos; su gestión queda en «Gestiones anteriores».`,{titulo:a?'Asignar a '+a.nombre:'Regresar a disponibles',ok:a?'Asignar':'Regresar'})) return;
  const r=await accion(()=>API.regresar(a?{numeros:ids,agenteId:a.id}:{numeros:ids}),'No se pudo regresar');
  await refrescar(); selGest.clear(); pintarGestSup(); if(r) toast(resultadoRegresar(r));
}
async function historialPorCaso(){
  let r; try{ r=await API.gestionesTodas(); }catch(e){ toast('No se pudo leer el historial de gestiones: '+e.message); return null; }
  const m=new Map(); ((r&&r.gestiones)||[]).forEach(g=>{ const k=normClave(g.numero); if(!m.has(k)) m.set(k,[]); m.get(k).push(g); });
  m.corregidos=new Map((r&&r.corregidos)||[]); // 24/12/2026: número que tenía → número real
  return m;
}
function colsHistorial(max){ const h=['Total gestiones']; for(let i=1;i<=max;i++) h.push(`Gestión ${i} · Fecha`,`Gestión ${i} · Codificación`,`Gestión ${i} · Asesora`,`Gestión ${i} · Hora`); return h; }
function celdasHistorial(gs,max){ const out=[gs.length]; for(let i=0;i<max;i++){ const g=gs[i]; out.push(g?verFecha(g.fg):'', g?g.tipi:'', g?(g.asesora||'sin dato'):'', g?horaG(g.fg):''); } return out; }
function maxHistorial(hist){ return hist.reduce((m,x)=>Math.max(m,x.length),10); } // Pedido de Edwin (01/12/2026): la trazabilidad llega a 10 gestiones (más si un caso tiene más)
function hojaConHistorial(objs,hist){
  const max=maxHistorial(hist), cols=colsHistorial(max), base=objs.length?Object.keys(objs[0]):[];
  const filas=objs.map((o,i)=>{ const c=celdasHistorial(hist[i]||[],max), r=Object.assign({},o); cols.forEach((k,j)=>{ r[k]=c[j]; }); return r; });
  return XLSX.utils.json_to_sheet(filas,{header:base.concat(cols)});
}
// Filas del Excel original (hoja 1, como arreglos) con el historial al final de cada fila con número de autorización.
function filasConHistorial(filas,H){
  const hi=filas.findIndex(r=>(r||[]).some(h=>normHeader(h)==='numero autorizacion'));
  if(hi<0) return null;
  const iN=filas[hi].findIndex(h=>normHeader(h)==='numero autorizacion'), ancho=filas[hi].length;
  const vacia=f=>!f||f.every(v=>v===''||v==null);
  // 24/12/2026: el caso de cada fila es el corregido, el que tiene ese número o el que solo se diferencia en los ceros de adelante.
  const completo=new Map(); for(const k of [...Object.keys(S.casos),...H.keys()]) if(k.length>(completo.get(sinCeros(k))||'').length) completo.set(sinCeros(k),k);
  const casoDe=k=>(H.corregidos&&H.corregidos.get(k))||(S.casos[k]||H.has(k)?k:completo.get(sinCeros(k))||k);
  const hist=filas.map((f,r)=>r>hi&&!vacia(f)?(H.get(casoDe(normClave(f[iN])))||[]):[]);
  const max=maxHistorial(hist);
  return filas.map((f,r)=>{ const g=(f||[]).slice(); if(r<hi||(r>hi&&vacia(f))) return g; while(g.length<ancho) g.push('');
    if(r>hi){ const k=normClave(f[iN]), c=casoDe(k); if(c.length>k.length) g[iN]=c; }
    return r===hi ? g.concat(colsHistorial(max)) : g.concat(celdasHistorial(hist[r],max)); });
}
async function exportarGestionados(){
  await refrescar(); // 16/12/2026
  const l=gestSupLista(); if(!l.length) return toast('No hay gestiones para exportar');
  const H=await historialPorCaso(); if(!H) return;
  const ws=hojaConHistorial(l.map(c=>({'Fecha':verFecha(c._fg),'Hora':c._fg.slice(11,19),'Numero Autorizacion':c['Numero Autorizacion'],'Codificación':c._tipi,'Citas agendadas':c._citas||'','Observación':c._obs||'','Volver a llamar':c._rell&&c._rell.estado==='pendiente'?verFecha(c._rell.cuando,true):'','Gestiones anteriores':(c._prev||[]).map(p=>`${verFecha(p.fg,true)} ${p.tipi}: ${p.obs||''}`).join(' | '),'Agente':nombreAgente(c._agente)})), l.map(c=>H.get(normClave(c['Numero Autorizacion']))||[]));
  const wb=XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb,ws,'Gestionados'); XLSX.writeFile(wb,`Gestionados_STA_${ahora().slice(0,10)}.xlsx`);
}

/* ---------- Tipificaciones ---------- */
function pintarTipis(){
  $('tipiLista').innerHTML = S.tipis.length? S.tipis.map((t,i)=>`<div class="tipi-row"><span>${esc(t)}</span><div class="fila">
    <label class="chk"><input type="checkbox" ${S.efectivas.includes(t)?'checked':''} data-onchange="STAapp.marcarEfectiva(${i},this.checked)"> Efectiva</label>
    <button class="btn sm" ${i===0?'disabled':''} data-onclick="STAapp.moverTipi(${i},-1)">↑</button><button class="btn sm" ${i===S.tipis.length-1?'disabled':''} data-onclick="STAapp.moverTipi(${i},1)">↓</button>
    <button class="btn sm peligro" data-onclick="STAapp.borrarTipi(${i})">Quitar</button></div></div>`).join('') : `<p class="muted">No hay tipificaciones. Agrega al menos una.</p>`;
}
async function marcarEfectiva(i,on){ const t=S.tipis[i], T=S.tipis.slice(), E=S.efectivas.filter(x=>x!==t); if(on) E.push(t);
  if(await (async()=>{ const c=await accion(()=>API.tipis(T,E)); await refrescar(); pintarTipis(); return c; })()) toast(on?`"${t}" cuenta como efectiva`:`"${t}" ya no cuenta como efectiva`); }
async function crearTipi(){ const t=$('nuevaTipi').value.trim(); if(!t) return;
  if(S.tipis.some(x=>x.toLowerCase()===t.toLowerCase())) return toast('Ya existe'); const T=S.tipis.concat([t]), E=S.efectivas.slice();
  if(await (async()=>{ const c=await accion(()=>API.tipis(T,E)); await refrescar(); pintarTipis(); return c; })()) $('nuevaTipi').value=''; }
async function moverTipi(i,d){ const T=S.tipis.slice(), E=S.efectivas.slice(); [T[i],T[i+d]]=[T[i+d],T[i]]; const c=await accion(()=>API.tipis(T,E)); await refrescar(); pintarTipis(); return c; }
async function borrarTipi(i){ const t=S.tipis[i];
  if(!await confirmar(`¿Quitar "${t}"? Las gestiones ya registradas la conservan.`,{titulo:'Quitar tipificación',ok:'Quitar',peligro:true})) return;
  const T=S.tipis.filter(x=>x!==t), E=S.efectivas.filter(x=>x!==t); if(await (async()=>{ const c=await accion(()=>API.tipis(T,E)); await refrescar(); pintarTipis(); return c; })()) toast(`"${t}" quitada`); }

/* =====================================================================
   Eventos de carga
===================================================================== */
const drop=$('drop');
['dragenter','dragover'].forEach(e=>drop.addEventListener(e,ev=>{ev.preventDefault();drop.classList.add('on');}));
['dragleave','drop'].forEach(e=>drop.addEventListener(e,ev=>{ev.preventDefault();drop.classList.remove('on');}));
drop.addEventListener('drop',ev=>{ const f=ev.dataTransfer.files[0]; if(f) procesarCarga(f); });
$('archivo').addEventListener('change',e=>{ const f=e.target.files[0]; if(f) procesarCarga(f); e.target.value=''; });
// Pedido de Edwin (01/12/2026): sin el botón «Cargar histórico» (la ruta del servidor no cambia).
const dropEst=$('dropEst');
['dragenter','dragover'].forEach(e=>dropEst.addEventListener(e,ev=>{ev.preventDefault();dropEst.classList.add('on');}));
['dragleave','drop'].forEach(e=>dropEst.addEventListener(e,ev=>{ev.preventDefault();dropEst.classList.remove('on');}));
dropEst.addEventListener('drop',ev=>{ const f=ev.dataTransfer.files[0]; if(f) procesarEstados(f); });
$('archivoEst').addEventListener('change',e=>{ const f=e.target.files[0]; if(f) procesarEstados(f); e.target.value=''; });
const dropRet=$('dropRet'); // 16/12/2026: retirar autorizaciones
['dragenter','dragover'].forEach(e=>dropRet.addEventListener(e,ev=>{ev.preventDefault();dropRet.classList.add('on');}));
['dragleave','drop'].forEach(e=>dropRet.addEventListener(e,ev=>{ev.preventDefault();dropRet.classList.remove('on');}));
dropRet.addEventListener('drop',ev=>{ const f=ev.dataTransfer.files[0]; if(f) procesarRetiro(f); });
$('archivoRet').addEventListener('change',e=>{ const f=e.target.files[0]; if(f) procesarRetiro(f); e.target.value=''; });
const dropCor=$('dropCor'); // 24/12/2026: corregir números de autorización
['dragenter','dragover'].forEach(e=>dropCor.addEventListener(e,ev=>{ev.preventDefault();dropCor.classList.add('on');}));
['dragleave','drop'].forEach(e=>dropCor.addEventListener(e,ev=>{ev.preventDefault();dropCor.classList.remove('on');}));
dropCor.addEventListener('drop',ev=>{ const f=ev.dataTransfer.files[0]; if(f) procesarCorreccion(f); });
$('archivoCor').addEventListener('change',e=>{ const f=e.target.files[0]; if(f) procesarCorreccion(f); e.target.value=''; });

function abrirArchivo(id){ $(id).click(); } // S8: abre el selector de archivo de una zona de carga

var STAapp = { estadoVacio, normCaso, cargarEstado, accion, refrescar, isoLocal, ahora, aFecha, verFecha, verValor, normClave, sinCeros, normHeader, nombreAgente, cerrarModal, dialogo, mostrar, salir, iniciar, abrirPanelAgente, tabAgente, tagTipi, horaG, botonOjo, ultimaCod, verGestion, misPendientes, firmaBandeja, repintarBandeja, pintarBandeja, abrirCodificar, pideCitas, esVolver, cambioTipi, guardarCodificacion, misRell, pintarRellamadas, pitar, revisarRellamadas, llenarMesAg, pintarGestionados, tabSup, pintarBase, leerArchivo, procesarCarga, revisarPendiente, elegirEnCarga, opcionesCarga, resumenCarga, cancelarCarga, guardarCarga, casosDeCarga, partesReactivados, celdaReactivados, revertirReactivados, pedirBorrarCarga, revisarBorrado, cerrarBorrado, conservarAlBorrar, siBorrar, pintarBorrado, borrarCarga, descargarCarga, descargarPlantilla, procesarEstados, descargarPlantillaEstado, revisarHistorico, resumenHistorico, confirmarHistorico, cancelarHistorico, filaExcelSTA, nombreArchivoSTA, opcionesServicio, pintarExtrasBase, descargarBases, sinAsignarLista, verSinAsignar, pintarSinAsignar, exportarSinAsignar, pintarRetirar, pintarRetiros, numerosDelExcel, procesarRetiro, resumenRetiro, confirmarRetiro, cancelarRetiro, devolverRetiro, pintarCorregir, pintarCorrecciones, leerPares, procesarCorreccion, resumenCorreccion, confirmarCorreccion, cancelarCorreccion, revertirCorreccion, avisoNumeros, pintarUniones, tablaPareja, revisarUnion, resumenUnion, confirmarUnion, cancelarUnion, revertirUnion, pintarEntidades, revisarEntidad, confirmarEntidad, cancelarEntidad, numerosRetirados, sinRetirados, exportarExcel, contar, pintarAsignar, togglePend, pendDe, selDe, pintarPendTodos, selUno, selCantidad, selTodos, devolverSel, pasarSel, selAgente, disponibles, pasaUltima, mesUltima, textoUltima, opcionesUltima, elegirUltima, filtrar, opciones, msHTML, toggleMs, filtrarMs, msTodos, msNormalizar, msTexto, msRefrescarTexto, marcarMs, limpiarMs, cerrarMs, todoMs, setF, actualizarConteo, limpiarFiltros, pintarPanelAsig, asignar, avisoCantidad, aceptarExistentes, ejecutarAsignacion, quitarPendientes, tipShow, mesActualSta, rangoMes, mesesConGestion, llenarMeses, ponerRango, elegirMes, llenarSelects, limpiarGr, gestHistCuenta, gestFiltradas, diasHabiles, nice, corta, leyenda, colTipi, hbarSVG, donaSVG, etiquetasDona, colTipiN, valAgendas, filasCampoGest, agrupar, lineaSVG, colSVG, pintarGraficas, cambiosEstado, pintarCambios, pedirMovimientos, pagMovimientos, leerMovimientos, gestSupLista, pintarGestSup, buscadosSup, bandejaDe, pintarBuscados, limpiarBusqueda, regresarUno, serviciosSTA, rangoRegresar, enRangoRegresar, rangoRegresarTxt, gestParaRegresar, gestRegresarBase, cupsSTA, gestionableSTA, asesorRegresar, opcionesRegCups, regCupsTexto, pintarRegCupsLista, toggleRegCups, cerrarRegCups, filtrarRegCups, regCupsNormalizar, marcarRegCups, todoRegCups, cambiarRegServ, textoRegresar, resultadoRegresar, pintarRegSelBtn, pintarRegTiOpciones, pintarRegTiBtn, cuentaRegresar, dondeEstan, explicarRegresar, marcarGest, marcarGestTodos, regresarPorTipi, regresarSel, historialPorCaso, colsHistorial, celdasHistorial, maxHistorial, hojaConHistorial, filasConHistorial, exportarGestionados, pintarTipis, marcarEfectiva, crearTipi, moverTipi, borrarTipi, abrirArchivo, $: $ };
if (typeof window !== 'undefined') window.STAapp = STAapp;
return { iniciar: iniciar, refrescar: refrescar, vista: function(){ return VISTA; }, activar: function(){ if (typeof window !== 'undefined') window.STAapp = STAapp; }, silenciar: function(){ clearInterval(sonando); document.title=TITULO; } };
}

if (typeof module !== 'undefined' && module.exports) module.exports = { STA_MARKUP: STA_MARKUP, staCrearApp: staCrearApp };
