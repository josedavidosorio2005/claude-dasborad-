// orlant-inaord-app.js — «Inasistencia» y «Ordenamiento 3P» de ORLANT (el HTML de Edwin dentro de la plataforma).
// GENERADO por scripts/orlant/generar-inaord.js: no editar a mano. Las reglas, los textos y las gráficas son los del HTML; lo que
// guardaba el navegador va a /api/orlant/gestion (objeto API, orlant-inaord.js) y la vista (supervisor o asesora) la decide el
// servidor. Corre dentro de un Shadow DOM (ROOT) con los estilos de css/orlant-gestion-app.css. Los manejadores van en
// data-on…="IOapp.<función>(…)" (js/acciones.js): IOapp es la pantalla que se está usando.
/* eslint-disable */
var INAORD_MARKUP = "<div class=\"ina-app\">\n<div class=\"vacio\" id=\"inaCargando\" role=\"status\">Cargando…</div>\n<section id=\"vAgente\" class=\"hidden\">\n  <div id=\"agPanel\">\n    <nav class=\"tabs\" aria-label=\"Mis casos\">\n      <button data-t=\"bandeja\" class=\"act\" data-onclick=\"IOapp.tabAgente('bandeja')\">Mi bandeja<span class=\"cnt\" id=\"cntBandeja\">0</span></button>\n      <button data-t=\"rellamadas\" data-onclick=\"IOapp.tabAgente('rellamadas')\">Volver a llamar<span class=\"cnt\" id=\"cntRell\">0</span></button>\n      <button data-t=\"gestionados\" data-onclick=\"IOapp.tabAgente('gestionados')\">Gestionados<span class=\"cnt\" id=\"cntGest\">0</span></button>\n    </nav>\n    <div class=\"main\">\n      <div id=\"tBandeja\">\n        <div class=\"fila\" style=\"margin-bottom:12px\">\n          <input class=\"inp buscar\" id=\"agBuscar\" data-ph=\"buscarBandeja\" aria-label=\"Buscar en mi bandeja\" data-oninput=\"IOapp.pintarBandeja()\">\n          <span class=\"muted\" id=\"agBuscarInfo\"></span>\n        </div>\n        <div id=\"agTabla\"></div>\n      </div>\n      <div id=\"tRellamadas\" class=\"hidden\"><div id=\"rellTabla\"></div></div>\n      <div id=\"tGestionados\" class=\"hidden\">\n        <div class=\"card fila filtros-gr\" style=\"padding:12px 16px\"><div class=\"f\" style=\"min-width:260px\">Mes<div id=\"agMesBox\"></div></div></div>\n        <div class=\"ag-gest\">\n          <div>\n            <div class=\"fila\" style=\"margin-bottom:10px\">\n              <input class=\"inp buscar\" id=\"agGestBuscar\" placeholder=\"Buscar por documento\" aria-label=\"Buscar por documento\" data-oninput=\"IOapp.pintarGestionados()\">\n              <span class=\"muted\" id=\"agGestInfo\" style=\"font-size:13px\"></span>\n            </div>\n            <div id=\"agGestTabla\"></div>\n          </div>\n          <div id=\"agResumen\"></div>\n        </div>\n      </div>\n    </div>\n  </div>\n</section>\n<section id=\"vSupervisor\" class=\"hidden\">\n  <nav class=\"tabs\" aria-label=\"Secciones del supervisor\">\n    <button data-t=\"asignar\" class=\"act\" data-onclick=\"IOapp.tabSup('asignar')\">Agentes y asignación</button>\n    <button data-t=\"graficas\" data-onclick=\"IOapp.tabSup('graficas')\">Gráficas</button>\n    <button data-t=\"gestionados\" data-onclick=\"IOapp.tabSup('gestionados')\">Gestionados</button>\n    <button data-t=\"tipis\" data-onclick=\"IOapp.tabSup('tipis')\">Tipificaciones</button>\n  </nav>\n  <div class=\"main\">\n        <div id=\"sBase\" class=\"hidden\">\n      <div class=\"fila\" style=\"margin-bottom:14px\"><button class=\"btn\" data-onclick=\"IOapp.tabSup('asignar')\"><svg class=\"ico\" aria-hidden=\"true\" focusable=\"false\"><use href=\"img/iconos/lucide.svg?v=2#i-arrow-left\"></use></svg> Volver a Agentes y asignación</button><h2 class=\"tit-sec\">Cargar base</h2></div>\n      <div class=\"kpis\" id=\"kpisBase\"></div>\n      <div class=\"card\">\n        <h3>Cargar base de datos</h3>\n        <p class=\"muted\" style=\"margin-top:0\" data-t=\"ayudaCarga\"></p>\n        <button type=\"button\" class=\"drop\" id=\"drop\" data-onclick=\"IOapp.abrirArchivo('archivo')\">\n          <b>Arrastra aquí el Excel</b> o haz clic para seleccionarlo<br><span class=\"muted\">.xlsx, .xls o .csv</span>\n        </button>\n        <input type=\"file\" aria-label=\"Archivo de la base\" id=\"archivo\" accept=\".xlsx,.xls,.csv\" class=\"hidden\">\n        <div id=\"cargaMsg\" role=\"status\"></div>\n      </div>\n      <div class=\"card\">\n        <h3>Historial de cargas</h3>\n        <div id=\"histCargas\"></div>\n      </div>\n    </div>\n        <div id=\"sAsignar\">\n      <div class=\"fila\" style=\"justify-content:space-between;margin-bottom:14px\">\n        <div class=\"muted\" style=\"font-size:13px\" id=\"ultimaCarga\"></div>\n        <button class=\"btn pri\" data-onclick=\"IOapp.tabSup('base')\"><svg class=\"ico\" aria-hidden=\"true\" focusable=\"false\"><use href=\"img/iconos/lucide.svg?v=2#i-upload\"></use></svg> Cargar base</button>\n      </div>\n      <div class=\"kpis\" id=\"kpisAsig\"></div>\n      <div class=\"asig\">\n        <div class=\"card\">\n          <h3>Agentes</h3>\n          <div class=\"fila\" style=\"margin-bottom:12px;flex-wrap:nowrap\">\n            <select class=\"inp\" id=\"nuevoAgente\" aria-label=\"Persona que vas a habilitar\" style=\"flex:1\"></select>\n            <button class=\"btn pri\" data-onclick=\"IOapp.crearAgente()\">Habilitar</button>\n          </div>\n          <p class=\"nota\">Solo entran las personas que habilites aquí.</p>\n          <div class=\"ag-list\" id=\"agLista\"></div>\n        </div>\n        <div id=\"asigPanel\"></div>\n      </div>\n      <div class=\"card\" style=\"margin-top:16px\"><h3>Casos pendientes por agente</h3><p class=\"nota\">Da clic en un agente para ver su listado. Selecciona casos para devolverlos a disponibles o pasarlos a otro agente.</p><div id=\"pendTodos\"></div></div>\n    </div>\n        <div id=\"sGraficas\" class=\"hidden\">\n      <div class=\"card fila filtros-gr\">\n        <div class=\"f\" style=\"min-width:230px\">Mes<div id=\"grMesBox\"></div></div>\n        <label class=\"f\">Agente<select class=\"inp\" id=\"grAg\" data-onchange=\"IOapp.pintarGraficas()\"></select></label>\n        <label class=\"f\">Entidad<select class=\"inp\" id=\"grEnt\" data-onchange=\"IOapp.pintarGraficas()\"></select></label>\n        <label class=\"f\">Especialidad<select class=\"inp\" id=\"grServ\" data-onchange=\"IOapp.pintarGraficas()\"></select></label>\n        <label class=\"f\">Gestión desde<input type=\"date\" class=\"inp\" id=\"grD\" data-onchange=\"IOapp.grFechaCambio()\"></label>\n        <label class=\"f\">hasta<input type=\"date\" class=\"inp\" id=\"grH\" data-onchange=\"IOapp.grFechaCambio()\"></label>\n        <button class=\"btn\" style=\"align-self:flex-end\" data-onclick=\"IOapp.limpiarGr()\">Limpiar</button>\n        <span style=\"flex:1\"></span>\n        <span class=\"muted\" style=\"align-self:flex-end;font-size:12px\" id=\"grEfInfo\"></span>\n      </div>\n      <div class=\"kpis\" id=\"grKpis\"></div>\n      <div class=\"kpis hidden\" id=\"grKpis2\"></div>\n      <button class=\"vermas\" id=\"grVerMas\" aria-expanded=\"false\" aria-controls=\"grKpis2\" data-onclick=\"IOapp.grVerMas()\"><span class=\"mas\" aria-hidden=\"true\">+</span> Ver más</button>\n      <div class=\"sec-gest\">\n        <div class=\"sec-h\"><span class=\"pill\">Gestión</span><div><h2>Gestión de los asesores</h2><p id=\"grPeriodoTxt\">Lo que se está gestionando según los filtros de arriba</p></div></div>\n        <div class=\"card\"><h3>Agendas por asesor</h3><p class=\"nota\">Cantidad de citas agendadas por cada asesor</p><div id=\"grAgAs\"></div></div>\n        <div class=\"card\"><h3 data-t=\"grAgExT\"></h3><p class=\"nota\" data-t=\"grAgExN\"></p><div id=\"grAgEx\"></div></div>\n        <div class=\"gr-grid\">\n          <div class=\"card\"><h3>Codificación general</h3><p class=\"nota\">Distribución de todas las gestiones por tipificación</p><div id=\"grDona\"></div></div>\n          <div class=\"card\"><h3>Efectividad por asesor</h3><p class=\"nota\" data-t=\"grEfecN\"></p><div id=\"grEfec\"></div></div>\n          <div class=\"card ancho\"><div class=\"gr-tit\"><h3 id=\"grDiaT\">Gestiones por día</h3><div class=\"seg\" id=\"grDiaSeg\"><button class=\"act\" data-g=\"d\" aria-pressed=\"true\" data-onclick=\"IOapp.grGran('d')\">Por día</button><button data-g=\"m\" aria-pressed=\"false\" data-onclick=\"IOapp.grGran('m')\">Por mes</button></div></div><p class=\"nota\" data-t=\"grDiaN\"></p><div id=\"grDia\"></div><p class=\"nota nota-dia\" id=\"grDiaP\">Lo gestionado en fin de semana o festivo se suma al siguiente día hábil.</p></div>\n        </div>\n      </div>\n      <div class=\"gr-sec\">\n        <div class=\"sec-h\"><span class=\"pill base\">Base</span><div><h2>Análisis por campos de la base</h2><p class=\"nota\" id=\"univInfo\"></p></div></div>\n      </div>\n      <div class=\"gr-grid\">\n        <div class=\"card\"><h3>Por Entidad</h3><div id=\"grEnt2\"></div></div>\n        <div class=\"card\"><h3>Por Especialidad</h3><div id=\"grServ2\"></div></div>\n        <div class=\"card\"><h3>Por Sede</h3><div id=\"grEst\"></div></div>\n        <div class=\"card\"><h3 data-t=\"grReinT\"></h3><p class=\"nota\" data-t=\"grReinN\"></p><div id=\"grRein\"></div></div>\n        <div class=\"card\"><h3 data-t=\"grExT\"></h3><p class=\"nota\" data-t=\"top10\"></p><div id=\"grCups\"></div></div>\n        <div class=\"card\"><h3>Por Médico</h3><p class=\"nota\" data-t=\"top10\"></p><div id=\"grMed\"></div></div>\n        <div class=\"card ancho\"><h3 data-t=\"grFecT\"></h3><p class=\"nota\" data-t=\"grFecN\"></p><div id=\"grIng\"></div></div>\n        <div class=\"card ancho\"><h3 data-t=\"grAutT\"></h3><p class=\"nota\" data-t=\"grAutN\"></p><div id=\"grAut\"></div></div>\n      </div>\n    </div>\n        <div id=\"sGestionados\" class=\"hidden\">\n      <div class=\"fila\" style=\"margin-bottom:12px\">\n        <label class=\"chk\">Mes<select class=\"inp\" id=\"gsMes\" aria-label=\"Mes de gestión\" data-onchange=\"IOapp.elegirGsMes()\"></select></label>\n        <button class=\"vermas corto\" id=\"btnGsFil\" aria-expanded=\"false\" aria-controls=\"gsFiltros\" data-onclick=\"IOapp.toggleGsFiltros()\"><span class=\"mas\" aria-hidden=\"true\">+</span> Filtrar y exportar</button>\n        <span class=\"muted\" id=\"gsFilAct\" style=\"font-size:13px\"></span>\n      </div>\n      <div class=\"card fila hidden\" id=\"gsFiltros\" style=\"padding:12px 16px\">\n        <label class=\"f\">Agente<select class=\"inp\" id=\"gsAg\" data-onchange=\"IOapp.pintarGestSup()\"></select></label>\n        <label class=\"f\">Codificación<select class=\"inp\" id=\"gsTi\" data-onchange=\"IOapp.pintarGestSup()\"></select></label>\n        <label class=\"f\">Desde<input type=\"date\" class=\"inp\" id=\"gsD\" data-onchange=\"IOapp.pintarGestSup()\"></label>\n        <label class=\"f\">Hasta<input type=\"date\" class=\"inp\" id=\"gsH\" data-onchange=\"IOapp.pintarGestSup()\"></label>\n        <span style=\"flex:1\"></span>\n        <button class=\"btn pri\" style=\"align-self:flex-end\" data-onclick=\"IOapp.exportarGestionados()\">Exportar a Excel</button>\n      </div>\n      <div class=\"card rg-card\">\n        <h3>Regresar a disponibles</h3>\n        <p class=\"nota\">Las gestiones que regreses vuelven a quedar por gestionar (sin asignar o en la bandeja del agente que elijas). Su codificación anterior se conserva en la trazabilidad del paciente.</p>\n        <div class=\"fila\" style=\"align-items:flex-end\">\n          <label class=\"f\">Regresar a disponibles por codificación<select class=\"inp\" id=\"rgTi\" data-onchange=\"IOapp.cambiarRgTi()\"></select></label>\n          <div class=\"f\" style=\"min-width:230px\">Especialidad<div id=\"rgEspBox\"></div></div>\n          <div class=\"f\" style=\"min-width:300px\"><span data-t=\"Ex\"></span><div id=\"rgExBox\"></div></div>\n          <label class=\"f\">Gestión desde<input type=\"date\" class=\"inp\" id=\"rgD\" data-onchange=\"IOapp.actualizarRg()\"></label>\n          <label class=\"f\">hasta<input type=\"date\" class=\"inp\" id=\"rgH\" data-onchange=\"IOapp.actualizarRg()\"></label>\n          <label class=\"f\">Asignar a (opcional)<select class=\"inp\" id=\"rgAg\"></select></label>\n        </div>\n        <div class=\"fila\" style=\"margin-top:12px\">\n          <button class=\"btn peligro\" id=\"btnRg\" data-onclick=\"IOapp.regresarFiltro()\" disabled>Regresar a disponibles</button>\n          <span class=\"muted\" id=\"rgInfo\" style=\"font-size:13px\"></span>\n          <span style=\"flex:1\"></span>\n          <button class=\"btn\" id=\"btnRgSel\" data-onclick=\"IOapp.regresarMarcados()\" disabled>Regresar marcados (0)</button>\n        </div>\n      </div>\n      <div class=\"card gs-buscar\" role=\"search\">\n        <label for=\"gsQ\" id=\"gsQT\">Buscar un caso</label>\n        <div class=\"fila\"><input class=\"inp buscar\" id=\"gsQ\" aria-labelledby=\"gsQT\" placeholder=\"Documento, paciente o N.º de registro\" autocomplete=\"off\" aria-describedby=\"gsQAyuda\" data-oninput=\"IOapp.pintarGestSup()\"><button type=\"button\" class=\"btn sm hidden\" id=\"gsQx\" data-onclick=\"IOapp.limpiarBusqueda()\">Quitar búsqueda</button></div>\n        <p class=\"nota\" id=\"gsQAyuda\">Lo encuentra en cualquier bandeja (sin asignar, pendientes, por volver a llamar o gestionados) y de cualquier fecha. No cambia lo que se exporta a Excel.</p>\n      </div>\n      <p class=\"muted\" id=\"gsInfo\" role=\"status\" style=\"margin:0 0 10px\"></p>\n      <div id=\"gsTabla\"></div>\n    </div>\n        <div id=\"sTipis\" class=\"hidden\">\n      <div class=\"card\" style=\"max-width:620px\">\n        <h3>Tipificaciones para codificar</h3>\n        <p class=\"muted\" style=\"margin-top:0\">Estas son las opciones que verá el agente al codificar un caso. Marca como <b>efectiva</b> las que cuentan como agenda: al elegirlas, el agente debe escribir la cantidad de agendas (citas) agendadas, y cuentan como agenda en las gráficas.</p>\n        <div class=\"fila\" style=\"margin-bottom:14px;flex-wrap:nowrap\">\n          <input class=\"inp\" id=\"nuevaTipi\" placeholder=\"Nueva tipificación\" aria-label=\"Nueva tipificación\" maxlength=\"80\" style=\"flex:1\" data-onkeydown=\"if(event.key==='Enter')IOapp.crearTipi()\">\n          <button class=\"btn pri\" data-onclick=\"IOapp.crearTipi()\">Agregar</button>\n        </div>\n        <div id=\"tipiLista\"></div>\n      </div>\n    </div>\n  </div>\n</section>\n<div id=\"modal\"></div>\n<div id=\"dlg\"></div>\n<div id=\"toast\" role=\"status\"></div>\n<div id=\"tip\" aria-hidden=\"true\"></div>\n<div id=\"avisoRell\" role=\"status\">Tienes una llamada por devolver. Te la muestro al terminar esta gestión.</div>\n</div>";

function inaordCrearApp(ROOT, API, MODULO, ABIERTO){
const TX_COMUN={top10:'Los 10 con más registros'};
const MODULOS={
 ina:{ id:'ina', nombre:'Inasistencia', titulo:'Gestión de Inasistencias', archivo:'Inasistencia', tel:true, fechaSol:true,
  claveHeader:'pacide',
  CAMPOS:['CODIGO_SEDE','CODIGO_EXAMEN','NOMBRE_EXAMEN','PACTID','PACIDE','NOMBRE_PACIENTE','APELLIDO1','APELLIDO2','SEXO','FIJO','CELULAR','CORREO','FECHA_NACIMIENTO','DIRECCION','NACIONALIDAD','COD_MUNICIPIO','CITDUR','CITESP','ESPNOM','CITMED','MEDNOM','CITTIP','CITUSU','FECHA_SOL','HORA_SOL','FECHA_CITA','HORA_CITA','CITTIR','CODIGO_ENTIDAD','NOMBRE_ENTIDAD','CITEST'],
  COLMAP:{},
  FECHAS:['FECHA_NACIMIENTO','FECHA_SOL','FECHA_CITA'],
  // Campos que NO se muestran porque su contenido no corresponde a su nombre (HORA_* solo traen la fecha sin hora; CITDUR trae una fecha, no una duración)
  OCULTOS:['HORA_SOL','HORA_CITA','CITDUR'],
  LBL:{CODIGO_SEDE:'Sede',CODIGO_EXAMEN:'Código examen',NOMBRE_EXAMEN:'Examen',PACTID:'Tipo documento',PACIDE:'Documento',SEXO:'Sexo',FIJO:'Teléfono fijo',CELULAR:'Celular',CORREO:'Correo',
    FECHA_NACIMIENTO:'Fecha de nacimiento',DIRECCION:'Dirección',NACIONALIDAD:'Nacionalidad',COD_MUNICIPIO:'Código municipio',CITESP:'Código especialidad',ESPNOM:'Especialidad',CITMED:'Código médico',MEDNOM:'Médico',
    FECHA_SOL:'Fecha solicitud',FECHA_CITA:'Fecha de la cita',CODIGO_ENTIDAD:'Código entidad',NOMBRE_ENTIDAD:'Entidad'},
  DATOS_PAC:['PACTID','PACIDE','SEXO','FECHA_NACIMIENTO','CELULAR','FIJO','CORREO','DIRECCION','COD_MUNICIPIO','NACIONALIDAD'],
  DATOS_CITA:['FECHA_CITA','FECHA_SOL','CODIGO_EXAMEN','NOMBRE_EXAMEN','ESPNOM','MEDNOM','NOMBRE_ENTIDAD','CODIGO_ENTIDAD','CODIGO_SEDE','CITTIP','CITTIR','CITEST','CITUSU'],
  T:{caso:'inasistencia',casos:'inasistencias',Caso:'Inasistencia',Casos:'Inasistencias',ga:'a',ex:'examen',Ex:'Examen',exs:'exámenes',losExs:'los exámenes',unEx:'un examen',todosEx:'Todos los exámenes',
    mismoEx:'Mismo examen',otroEx:'Otro examen',delMismo:'del mismo examen',deOtro:'de otro examen',fechaCita:'Fecha de la cita',citaDel:'Cita del',citaDelMin:'cita del',laCitaDel:'la cita del',
    bloqueCita:'Cita a la que no asistió',veces:'veces en inasistencia',primera:'Primera vez en inasistencia: no hay otros registros de esta cédula.',otrosDelPac:'Otras inasistencias de este paciente',
    yaGestOtra:'Ya gestionaste otra inasistencia de esta cédula',estaMisma:'esta misma inasistencia',identico:'mismo documento, fecha de cita y examen',masAntiguas:'las citas más antiguas',
    buscarBandeja:'Buscar por documento, paciente, examen, entidad…',
    ayudaCarga:'Sube la base de inasistencias. Si un paciente (PACIDE) ya estaba en una base anterior, entra normal y al asesor le aparece su histórico. Solo se omite un registro idéntico (mismo documento, fecha de cita y examen).',
    grAgExT:'Agendas por examen',grAgExN:'Cantidad de citas agendadas según el examen de la inasistencia gestionada',grEfecN:'Agendas ÷ inasistencias gestionadas por el asesor',grDiaN:'Inasistencias codificadas y agendas de cada día hábil',
    grReinT:'Pacientes reincidentes',grReinN:'Pacientes según cuántas inasistencias tienen en la base',grExT:'Por Examen',top10:'Los 10 con más inasistencias',
    grFecT:'Por Fecha de cita',grFecN:'Inasistencias según el día de la cita a la que no asistió el paciente',grAutT:'Por Fecha de solicitud',grAutN:'Inasistencias por mes en que se solicitó la cita'} },
 ord:{ id:'ord', nombre:'Ordenamiento 3P', titulo:'Gestión de Ordenamiento 3P', archivo:'Ordenamiento3P', tel:false, fechaSol:false,
  claveHeader:'id_paciente',
  CAMPOS:['FECHA_DE_ORDENAMIENTO','COD_ESPECIALIDAD','NOM_ESPECIALIDAD','TIPO_ORLDEN','COD_ORDEN','NOM_ORDEN','COD_FIRMA_MEDICO','NOM_MEDICO','APELLIDO1','APELLIDO2','COD_CIE10_DIAGNOSTICO','NOM_DIAGNOSTICO','SEDE_DE_ORDENT','COD_RESPONSABLE','NOM_RESPONSABLE','TIPO_ID_PACIENTE','ID_PACIENTE','NOMBRE_PACIENTE','APELLIDO_1','APELLIDO_2'],
  // encabezado de la base → campo interno (APELLIDO1/2 son del MÉDICO; APELLIDO_1/_2 son del PACIENTE)
  COLMAP:{'fecha_de_ordenamiento':'FECHA_CITA','cod_especialidad':'CITESP','nom_especialidad':'ESPNOM','tipo_orlden':'CITTIP','cod_orden':'CODIGO_EXAMEN','nom_orden':'NOMBRE_EXAMEN',
    'cod_firma_medico':'CITMED','nom_medico':'MED_NOMBRE','apellido1':'MED_APELLIDO1','apellido2':'MED_APELLIDO2','cod_cie10_diagnostico':'DX_COD','nom_diagnostico':'DX_NOM','sede_de_ordent':'CODIGO_SEDE',
    'cod_responsable':'CODIGO_ENTIDAD','nom_responsable':'NOMBRE_ENTIDAD','tipo_id_paciente':'PACTID','id_paciente':'PACIDE','nombre_paciente':'NOMBRE_PACIENTE','apellido_1':'APELLIDO1','apellido_2':'APELLIDO2'},
  post:o=>{ o.MEDNOM=[o.MED_NOMBRE,o.MED_APELLIDO1,o.MED_APELLIDO2].filter(x=>x!=null&&String(x).trim()!=='').join(' '); },
  FECHAS:['FECHA_CITA'], OCULTOS:['MED_NOMBRE','MED_APELLIDO1','MED_APELLIDO2'],
  LBL:{FECHA_CITA:'Fecha de ordenamiento',CITESP:'Código especialidad',ESPNOM:'Especialidad',CITTIP:'TIPO_ORLDEN',CODIGO_EXAMEN:'Código orden',NOMBRE_EXAMEN:'Orden',CITMED:'Código firma médico',MEDNOM:'Médico',
    DX_COD:'Código CIE10',DX_NOM:'Diagnóstico',CODIGO_SEDE:'Sede',CODIGO_ENTIDAD:'Código responsable',NOMBRE_ENTIDAD:'Entidad (responsable)',PACTID:'Tipo documento',PACIDE:'Documento (ID_PACIENTE)',
    NOMBRE_PACIENTE:'Nombre',APELLIDO1:'Primer apellido',APELLIDO2:'Segundo apellido'},
  DATOS_PAC:['PACTID','PACIDE','NOMBRE_PACIENTE','APELLIDO1','APELLIDO2'],
  DATOS_CITA:['FECHA_CITA','CODIGO_EXAMEN','NOMBRE_EXAMEN','CITTIP','CITESP','ESPNOM','CITMED','MEDNOM','DX_COD','DX_NOM','CODIGO_SEDE','CODIGO_ENTIDAD','NOMBRE_ENTIDAD'],
  T:{caso:'orden',casos:'órdenes',Caso:'Orden',Casos:'Órdenes',ga:'a',ex:'orden',Ex:'Orden',exs:'órdenes',losExs:'las órdenes',unEx:'una orden',todosEx:'Todas las órdenes',
    mismoEx:'Misma orden',otroEx:'Otra orden',delMismo:'de la misma orden',deOtro:'de otra orden',fechaCita:'Fecha de ordenamiento',citaDel:'Ordenada el',citaDelMin:'orden del',laCitaDel:'la orden del',
    bloqueCita:'Orden a gestionar',veces:'órdenes registradas',primera:'Primera orden registrada para esta cédula.',otrosDelPac:'Otras órdenes de este paciente',
    yaGestOtra:'Ya gestionaste otra orden de esta cédula',estaMisma:'esta misma orden',identico:'mismo documento, fecha de ordenamiento y código de orden',masAntiguas:'las órdenes más antiguas',
    buscarBandeja:'Buscar por documento, paciente, orden, entidad…',
    ayudaCarga:'Sube la base de Ordenamiento 3P. Si un paciente (ID_PACIENTE) ya estaba en una base anterior, entra normal y al asesor le aparece su histórico. Solo se omite un registro idéntico (mismo documento, fecha de ordenamiento y código de orden).',
    grAgExT:'Agendas por orden',grAgExN:'Cantidad de citas agendadas según la orden gestionada',grEfecN:'Agendas ÷ órdenes gestionadas por el asesor',grDiaN:'Órdenes codificadas y agendas de cada día hábil',
    grReinT:'Pacientes con varias órdenes',grReinN:'Pacientes según cuántas órdenes tienen en la base',grExT:'Por Orden',top10:'Los 10 con más órdenes',
    grFecT:'Por Fecha de ordenamiento',grFecN:'Órdenes según el día en que se ordenaron',grAutT:'Por Diagnóstico',grAutN:'Los 10 diagnósticos con más órdenes'} }
};
const MOD=MODULOS[MODULO], T=MOD.T, CAMPOS_FECHA=MOD.FECHAS, OCULTOS=MOD.OCULTOS, LBL=MOD.LBL, DATOS_PAC=MOD.DATOS_PAC, DATOS_CITA=MOD.DATOS_CITA;
const lbl = k => LBL[k]||k;
const paciente = c => [c.NOMBRE_PACIENTE,c.APELLIDO1,c.APELLIDO2].filter(x=>x!=null&&String(x).trim()!=='').join(' ');
const docDe = c => normClave(c.PACIDE);
/* Plataforma: lo que guardaba IndexedDB vive en el servidor (/api/orlant/gestion, server/orlant-inaord.js). Cada acción llama a
   su ruta y después relee; el servidor manda solo lo que cambió desde la última lectura (REV y EPOCA). */
let S = { agentes:[], candidatas:[], tipis:[], efectivas:[], casos:{}, cargas:[], festivos:[], histCuenta:[] };
let VISTA=null, REV=null, EPOCA=null, FIRMA='', DESFASE=0;
let supTab='asignar', codFg='', guardando=false, focoAntes=null, gsMesListo=false;
let cargaPendiente=null; // la carga revisada que espera el sí

/* ---------- Utilidades ---------- */
const $ = id => ROOT.getElementById(id);
const esc = s => String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const p2 = n => String(n).padStart(2,'0');
function isoLocal(d){ return `${d.getFullYear()}-${p2(d.getMonth()+1)}-${p2(d.getDate())} ${p2(d.getHours())}:${p2(d.getMinutes())}:${p2(d.getSeconds())}`; }
function ahora(){ return isoLocal(new Date(Date.now()+DESFASE)); }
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
function verValor(c,v){ return CAMPOS_FECHA.includes(c) ? verFecha(v) : (c==='CODIGO_SEDE'&&v!==''&&v!=null ? 'Sede '+esc(v) : esc(v)); }
function normClave(v){ return String(v??'').trim().replace(/\.0+$/,''); }
function normHeader(h){ return String(h??'').normalize('NFD').replace(/[̀-ͯ]/g,'').trim().toLowerCase().replace(/\s+/g,' '); }
let tt; function toast(t){ const e=$('toast'); e.textContent=t; e.classList.add('on'); clearTimeout(tt); tt=setTimeout(()=>e.classList.remove('on'),3200); }
function nombreAgente(id){ const a=S.agentes.find(x=>x.id===id); return a?a.nombre:'—'; }
function cerrarModal(){ pintarModal(''); if(agenteActual) setTimeout(revisarRellamadas,600); }
/* Ventanas propias (reemplazan confirm/prompt del navegador, que algunos entornos bloquean) */
// Confirmación propia: nada se acepta con Enter si el foco no está en el botón de aceptar.
function dialogo({titulo='Confirmar',mensaje='',ok='Aceptar',peligro=false}){
  return new Promise(res=>{
    const box=$('dlg'), antes=ROOT.activeElement;
    box.innerHTML=`<div class="modal-bg dialogo"><div class="modal" role="alertdialog" aria-modal="true" aria-labelledby="dlgT" aria-describedby="dlgM" tabindex="-1">
      <header><h3 id="dlgT">${esc(titulo)}</h3><button class="x" data-r="no" aria-label="Cerrar">×</button></header>
      <div class="bd"><p id="dlgM">${mensaje}</p></div>
      <footer><button class="btn" data-r="no">Cancelar</button><button class="btn ${peligro?'rojo':'pri'}" data-r="si">${esc(ok)}</button></footer></div></div>`;
    const fin=v=>{ box.innerHTML=''; if(antes && antes.isConnected) antes.focus(); res(v); };
    box.querySelectorAll('[data-r]').forEach(b=>{ b.onclick=()=>fin(b.dataset.r==='si'); });
    box.querySelector('[data-r=si]').focus();
  });
}
const confirmar=(mensaje,o={})=>dialogo({mensaje:esc(mensaje),...o});

/* ---------- Navegación ---------- */
let agenteActual=null; const TITULO=API.titulo;

/* ---------- VISUAL AGENTE ---------- */
function abrirPanelAgente(){
  try{ if(window.Notification && Notification.permission==='default') Notification.requestPermission(); }catch(e){}
  coMFReset('ag'); coMFPintar('ag');
  tabAgente('bandeja'); setTimeout(revisarRellamadas,800);
}
function tabAgente(t){
  marcarPestana('#agPanel nav.tabs button',t);
  $('tBandeja').classList.toggle('hidden',t!=='bandeja'); $('tGestionados').classList.toggle('hidden',t!=='gestionados'); $('tRellamadas').classList.toggle('hidden',t!=='rellamadas');
  pintarBandeja(); pintarGestionados(); pintarRellamadas();
}
/* Filtro de mes de «Gestionados»: arranca en el mes actual; se pueden marcar otros meses o todos (sel = null). */
const CO_MF={}, CO_MF_BOX={ag:'agMesBox'};
function coMF(k){ return CO_MF[k]||(CO_MF[k]={sel:new Set([ahora().slice(0,7)]),abierto:false}); }
function coMFReset(k){ CO_MF[k]={sel:new Set([ahora().slice(0,7)]),abierto:false}; }
function coMFOpciones(k){ const act=ahora().slice(0,7), m=new Map([[act,0]]);
  misGestiones().forEach(c=>{ const x=c._fg.slice(0,7); m.set(x,(m.get(x)||0)+1); });
  return [...m.entries()].sort((a,b)=>b[0].localeCompare(a[0])); }
function coMFTexto(k,largo){ const s=coMF(k).sel, act=ahora().slice(0,7); if(!s) return 'Todos los meses'; if(!s.size) return 'Ningún mes';
  if(s.size===1){ const m=[...s][0]; return mesLargo(m)+(!largo&&m===act?' (mes actual)':''); }
  return largo?[...s].sort().map(mesLargo).join(', '):`${s.size} meses`; }
function coMFCorto(k){ const s=coMF(k).sel; return !s?'todos los meses':!s.size?'ningún mes':s.size===1?mesLargo([...s][0]):`${s.size} meses`; }
function coMFPintar(k){ const f=coMF(k), ops=coMFOpciones(k), act=ahora().slice(0,7);
  $(CO_MF_BOX[k]).innerHTML=`<div class="ms coms" data-k="${k}"><button type="button" class="inp ms-btn" data-onclick="IOapp.coMFToggle('${k}')"><span>${esc(coMFTexto(k))}</span><span aria-hidden="true">▾</span></button>
    <div class="ms-pan ${f.abierto?'':'hidden'}" style="min-width:330px"><div class="ms-list">${ops.map(([m,n])=>`<label><input type="checkbox" value="${m}" ${!f.sel||f.sel.has(m)?'checked':''} data-onchange="IOapp.coMFMarcar('${k}',this)"> <span>${mesLargo(m)}${m===act?' <b>(mes actual)</b>':''} <span class="muted">(${fmt(n)} ${n===1?'gestión':'gestiones'})</span></span></label>`).join('')}</div>
    <div class="ms-acc"><span><button type="button" class="enl" data-onclick="IOapp.coMFSolo('${k}')">Solo mes actual</button> · <button type="button" class="enl" data-onclick="IOapp.coMFTodos('${k}')">Todos los meses</button></span><button type="button" class="enl listo" data-onclick="IOapp.coMFCerrar('${k}')">Listo</button></div></div></div>`; }
function coMFToggle(k){ const f=coMF(k); f.abierto=!f.abierto; coMFPintar(k); }
function coMFCerrar(k){ coMF(k).abierto=false; coMFPintar(k); }
function coMFSolo(k){ coMF(k).sel=new Set([ahora().slice(0,7)]); coMFPintar(k); pintarGestionados(); }
function coMFTodos(k){ coMF(k).sel=null; coMFPintar(k); pintarGestionados(); }
function coMFMarcar(k,el){ const f=coMF(k); if(!f.sel) f.sel=new Set(coMFOpciones(k).map(x=>x[0])); el.checked?f.sel.add(el.value):f.sel.delete(el.value);
  ROOT.querySelector(`#${CO_MF_BOX[k]} .ms-btn span`).textContent=coMFTexto(k); pintarGestionados(); }
function coFinMes(m){ const [y,mm]=m.split('-').map(Number); return `${m}-${p2(new Date(y,mm,0).getDate())}`; }
function coDiasPeriodo(l,sel){ const hoy=ahora().slice(0,10); let ini,fin;
  if(sel){ if(!sel.size) return []; const ms=[...sel].sort(); ini=ms[0]+'-01'; fin=coFinMes(ms[ms.length-1]); }
  else { const f=l.map(r=>r.fecha.slice(0,10)).sort(); if(!f.length) return []; ini=f[0]; fin=hoy; }
  if(fin>hoy) fin=hoy; if(ini>fin) return [];
  let dias=diasHabiles(ini,fin); l.forEach(r=>{ const d=r.fecha.slice(0,10); if(d>=ini&&d<=fin&&!dias.includes(d)) dias.push(d); }); dias.sort();
  if(sel) dias=dias.filter(d=>sel.has(d.slice(0,7))); return dias; }
ROOT.addEventListener('click',e=>{ const box=e.target.closest('.coms');
  Object.keys(CO_MF).forEach(k=>{ const f=CO_MF[k]; if(f.abierto&&(!box||box.dataset.k!==k)){ f.abierto=false; coMFPintar(k); } }); });
/* Histórico: otros registros del mismo documento en cualquier carga */
let IDX_DOC=null, IDX_N=-1;
function indiceDocs(){ const v=Object.values(S.casos); if(IDX_DOC&&IDX_N===v.length&&IDX_DOC._s===S) return IDX_DOC;
  const m=new Map(); v.forEach(c=>{ const d=docDe(c); if(!d) return; if(!m.has(d)) m.set(d,[]); m.get(d).push(c); }); m._s=S; IDX_DOC=m; IDX_N=v.length; return m; }
function historial(c){ return (indiceDocs().get(docDe(c))||[]).filter(x=>x._id!==c._id).sort((a,b)=>(b.FECHA_CITA||'').localeCompare(a.FECHA_CITA||'')); }
const porCodificar = x => x._estado==='pendiente' || (x._rell && x._rell.estado==='pendiente');
/* Seguimiento de codificación de una inasistencia: gestiones anteriores (_prev) + la actual */
function seguimiento(x){ const l=(x._prev||[]).map(p=>({fg:p.fg,tipi:p.tipi,obs:p.obs,citas:p.citas,ag:p.ag||x._agente,rell:p.rell}));
  if(x._estado==='gestionado') l.push({fg:x._fg,tipi:x._tipi,obs:x._obs,citas:x._citas,ag:x._agente,rell:x._rell&&x._rell.estado==='pendiente'?x._rell.cuando:''});
  (x._regresado||[]).forEach(r=>l.push({fg:r.fecha,tipi:'Regresada a disponibles',obs:r.a?'Asignada a '+nombreAgente(r.a):'Quedó sin asignar',citas:0,ag:null,reg:true}));
  return l.sort((a,b)=>(a.fg||'').localeCompare(b.fg||'')); }
function historialHTML(c,enLlamada){ const h=historial(c).filter(x=>!enLlamada.includes(x._id));
  if(!h.length) return `<div class="hist ok">${T.primera}</div>`;
  const mismo=x=>normClave(x.CODIGO_EXAMEN)===normClave(c.CODIGO_EXAMEN);
  const nMismo=h.filter(mismo).length, total=h.length+1;
  const cargaTxt=x=>{ const cg=S.cargas.find(k=>k.id===x._cargaId); return cg?verFecha(cg.fecha):verFecha(x._carga); };
  return `<div class="hist"><b>Trazabilidad del paciente: ${total} ${T.veces}</b> <span class="muted">(incluida esta) · ${nMismo} ${T.delMismo} · ${h.length-nMismo} ${T.deOtro}</span>
    <div class="traz">${h.map(x=>{ const seg=seguimiento(x); return `<div class="traz-it${mismo(x)?' mismo':''}">
      <div class="traz-h"><b>${T.citaDel} ${verFecha(x.FECHA_CITA)}</b> · ${esc(x.CODIGO_EXAMEN)} · ${esc(x.NOMBRE_EXAMEN)} ${mismo(x)?`<span class="tag mismo-t">${T.mismoEx}</span>`:`<span class="tag">${T.otroEx}</span>`}
        <span class="muted traz-c">Cargada el ${cargaTxt(x)}</span></div>
      ${seg.length ? `<ol class="tl">${seg.map(g=>`<li><span class="tl-f">${verFecha(g.fg,true)}</span> · <b>${esc(g.tipi)}</b>${g.citas?` · ${g.citas} agenda${g.citas>1?'s':''}`:''}${g.reg?'':' · '+esc(nombreAgente(g.ag))}${g.rell?` · rellamada ${verFecha(g.rell,true)}`:''}<br><span class="tl-o">${esc(g.obs||'')}</span></li>`).join('')}</ol>`
        : `<div class="tl-o" style="margin-top:4px">Sin gestiones todavía · ${x._agente?'pendiente en la bandeja de '+esc(nombreAgente(x._agente)):'sin asignar'}</div>`}
    </div>`; }).join('')}</div></div>`; }
function badgeHist(c){ const n=historial(c).length; return n?`<span class="tag a" title="${T.otrosDelPac}"><svg class="ico" aria-hidden="true" focusable="false"><use href="img/iconos/lucide.svg?v=2#i-history"></use></svg><span class="sr">${T.otrosDelPac}: </span>${n}</span>`:''; }
// una inasistencia está "por completar" si otra de la misma cédula ya fue gestionada
function porCompletar(c){ return historial(c).some(o=>o._estado==='gestionado'&&o._agente===agenteActual); }
function misPendientes(){ return Object.values(S.casos).filter(c=>c._agente===agenteActual && c._estado==='pendiente')
  .map(c=>[c,porCompletar(c)?0:1]).sort((a,b)=>a[1]-b[1]||(a[0].FECHA_CITA||'').localeCompare(b[0].FECHA_CITA||'')).map(x=>x[0]); }
function pintarBandeja(){
  const todos=misPendientes(); $('cntBandeja').textContent=todos.length;
  const q=($('agBuscar').value||'').toLowerCase().trim();
  const busc=c=>[c.PACIDE,paciente(c),c.NOMBRE_EXAMEN,c.ESPNOM,c.MEDNOM,c.NOMBRE_ENTIDAD,c.CELULAR,c.FIJO].join(' ').toLowerCase();
  const lista=q? todos.filter(c=>busc(c).includes(q)) : todos;
  $('agBuscarInfo').textContent = q? `${lista.length} de ${todos.length}` : '';
  if(!todos.length){ $('agTabla').innerHTML=`<div class="card vacio">No tienes pacientes pendientes en tu bandeja.</div>`; return; }
  $('agTabla').innerHTML = `<div class="tw"><table><thead><tr><th><span class="sr">Codificar</span></th><th>Historial</th><th>Paciente</th><th>Documento</th>${MOD.tel?'<th>Celular</th><th>Teléfono fijo</th>':''}<th>${T.fechaCita}</th><th>${T.Ex}</th><th>Especialidad</th><th>Médico</th><th>Entidad</th><th>Asignado</th></tr></thead><tbody>
    ${lista.map(c=>{ const comp=porCompletar(c); return `<tr${comp?' class="completar"':''}><td><button class="btn ${comp?'ok':'pri'} sm" data-onclick="IOapp.abrirCodificar('${esc(c._id)}')">Codificar</button></td>
      <td>${comp?`<span class="tag mismo-t" title="${T.yaGestOtra}">Completar</span> `:''}${badgeHist(c)}</td><td>${esc(paciente(c))}</td><td class="nw">${esc(c.PACTID)} ${esc(c.PACIDE)}</td>${MOD.tel?`<td class="nw">${esc(c.CELULAR)}</td><td class="nw">${esc(c.FIJO)}</td>`:''}
      <td class="nw">${verFecha(c.FECHA_CITA)}</td><td>${esc(c.NOMBRE_EXAMEN)}</td><td>${esc(c.ESPNOM)}</td><td>${esc(c.MEDNOM)}</td><td>${esc(c.NOMBRE_ENTIDAD)}</td>
      <td class="nw">${verFecha(c._asignado,true)}</td></tr>`; }).join('')}
  </tbody></table></div>`;
}
/* Registros del mismo documento que siguen por gestionar (la indicada primero) */
function pendientesDoc(c){ return [c,...historial(c).filter(porCodificar)].filter(porCodificar).sort((a,b)=>a===c?-1:b===c?1:(a.FECHA_CITA||'').localeCompare(b.FECHA_CITA||'')); }
function etiquetaDueno(x){ return x._agente&&x._agente!==agenteActual?'<span class="tag a">Asignada a '+esc(nombreAgente(x._agente))+'</span>':(x._agente?'':'<span class="tag">Sin asignar</span>'); }
/* Paso 1: si la cédula tiene varias inasistencias por gestionar, elegir cuál primero */
function abrirCodificar(id){
  const c=S.casos[id]; if(!c) return;
  const lista=pendientesDoc(c);
  if(lista.length<2) return abrirCodificarUna(id);
  pintarModal(`<div class="modal-bg" data-onclick="if(event.target===this)IOapp.cerrarModal()"><div class="modal" role="dialog" aria-modal="true" aria-labelledby="modalT" tabindex="-1" style="width:min(680px,100%)">
    <header><h3 id="modalT">${esc(paciente(c))} · ${esc(c.PACTID)} ${esc(c.PACIDE)}</h3><button class="x" aria-label="Cerrar" data-onclick="IOapp.cerrarModal()">×</button></header>
    <div class="bd">
      <div class="hist" style="margin-bottom:12px"><b>Esta cédula tiene ${lista.length} ${T.casos} diferentes por gestionar.</b><br>Elige cuál deseas gestionar primero; al guardarla te mostraré la siguiente.</div>
      <div class="tw" style="max-height:none"><table><thead><tr><th><span class="sr">Gestionar</span></th><th>${T.fechaCita}</th><th>Código</th><th>${T.Ex}</th><th><span class="sr">Asignación</span></th></tr></thead><tbody>
      ${lista.map(x=>`<tr><td><button class="btn pri sm" data-onclick="IOapp.abrirCodificarUna('${esc(x._id)}')">Gestionar</button></td><td class="nw">${verFecha(x.FECHA_CITA)}</td><td class="nw">${esc(x.CODIGO_EXAMEN)}</td><td>${esc(x.NOMBRE_EXAMEN)}</td>
        <td>${etiquetaDueno(x)}${x._rell&&x._rell.estado==='pendiente'?' <span class="tag">Rellamada</span>':''}</td></tr>`).join('')}
      </tbody></table></div>
    </div>
    <footer><button class="btn" data-onclick="IOapp.cerrarModal()">Cancelar</button></footer>
  </div></div>`);
}
/* Aviso: gestiones anteriores de esta cédula hechas por otros asesores */
function otroAsesorHTML(c){
  const items=[c,...historial(c)].flatMap(x=>seguimiento(x).filter(g=>!g.reg&&g.ag&&g.ag!==agenteActual).map(g=>({...g,x})));
  if(!items.length) return '';
  const ult=items.sort((a,b)=>(b.fg||'').localeCompare(a.fg||''))[0];
  const nombres=[...new Set(items.map(g=>nombreAgente(g.ag)))];
  return `<div class="msg warn" style="margin:0 0 14px"><b>Este paciente ya fue gestionado antes por otro asesor:</b> ${nombres.map(esc).join(', ')}.<br>
    Última gestión: <b>${esc(ult.tipi)}</b> por ${esc(nombreAgente(ult.ag))} el ${verFecha(ult.fg,true)} (${ult.x===c?T.estaMisma:T.citaDelMin+' '+verFecha(ult.x.FECHA_CITA)+' · '+esc(ult.x.NOMBRE_EXAMEN)}). Revisa la trazabilidad abajo.</div>`; }
/* Paso 2: codificar una inasistencia */
function abrirCodificarUna(id){
  const c=S.casos[id]; if(!c) return;
  codFg=c._fg||'';
  const lista=pendientesDoc(c), otras=lista.length-1;
  const prev=c._rell&&c._rell.estado==='pendiente' ? `<div class="msg warn" style="margin:0 0 14px">Rellamada programada para <b>${verFecha(c._rell.cuando,true)}</b>. Gestión anterior: <b>${esc(c._tipi)}</b> — ${esc(c._obs||'')}</div>` : '';
  pintarModal(`<div class="modal-bg" data-onclick="if(event.target===this)IOapp.cerrarModal()"><div class="modal" role="dialog" aria-modal="true" aria-labelledby="modalT" tabindex="-1">
    <header><h3 id="modalT">Codificar · ${esc(paciente(c))}</h3><button class="x" aria-label="Cerrar" data-onclick="IOapp.cerrarModal()">×</button></header>
    <div class="bd">
      ${otras?`<div class="msg ok" style="margin:0 0 14px">Gestionando ${T.laCitaDel} <b>${verFecha(c.FECHA_CITA)}</b> (${esc(c.NOMBRE_EXAMEN)}). Esta cédula tiene <b>${otras}</b> ${otras>1?T.casos:T.caso} más por gestionar; te ${otras>1?'las':'la'} muestro al guardar.</div>`:''}
      ${otroAsesorHTML(c)}${prev}${(c._regresado||[]).length?`<div class="hist"><b>Est${T.ga} ${T.caso} ya había sido gestionad${T.ga} y fue regresad${T.ga} a disponibles</b>
        <ol class="tl">${seguimiento(c).map(g=>`<li><span class="tl-f">${verFecha(g.fg,true)}</span> · <b>${esc(g.tipi)}</b>${g.citas?` · ${g.citas} agenda${g.citas>1?'s':''}`:''}${g.reg?'':' · '+esc(nombreAgente(g.ag))}<br><span class="tl-o">${esc(g.obs||'')}</span></li>`).join('')}</ol></div>`:''}${historialHTML(c,[])}
      <h4 class="sub-h">Paciente</h4>
      <div class="datos">${DATOS_PAC.map(k=>`<div><small>${esc(lbl(k))}</small>${verValor(k,c[k])||'<span class="muted">—</span>'}</div>`).join('')}</div>
      <h4 class="sub-h">${T.bloqueCita} ${etiquetaDueno(c)}</h4>
      <div class="datos">${DATOS_CITA.map(k=>`<div><small>${esc(lbl(k))}</small>${verValor(k,c[k])||'<span class="muted">—</span>'}</div>`).join('')}</div>
      <div class="grid-f">
        <label class="f">Tipificación *<select class="inp" id="codTipi" data-onchange="IOapp.cambioTipi()"><option value="">Selecciona…</option>${S.tipis.map(t=>`<option>${esc(t)}</option>`).join('')}</select></label>
        <label class="f hidden" id="codCitasBox">Cantidad de agendas (citas) *<input type="number" min="1" step="1" class="inp" id="codCitas" placeholder="Ej: 2"></label>
        <div class="f hidden" id="codRellBox">¿Cuándo debes volver a llamar? *<div class="rango"><input type="date" class="inp" id="codRellF" aria-label="Fecha para volver a llamar"><input type="time" class="inp" id="codRellH" aria-label="Hora para volver a llamar"></div></div>
      </div>
      <label class="f" style="margin-top:14px">Observación *<textarea class="inp" id="codObs" rows="3" maxlength="2000" placeholder="Describe lo que pasó en la llamada"></textarea></label>
      <p class="muted" style="font-size:12px;margin-bottom:0">La fecha y hora se registran automáticamente al guardar.</p>
    </div>
    <footer><button class="btn" data-onclick="IOapp.cerrarModal()">Cancelar</button><button class="btn ok" data-onclick="IOapp.guardarCodificacion('${esc(id)}')">Guardar gestión</button></footer>
  </div></div>`);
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
  let agendas=0;
  if(pideCitas(tipi)){ agendas=Number($('codCitas').value);
    if(!Number.isInteger(agendas)||agendas<1){ $('codCitas').focus(); return toast('Escribe la cantidad de agendas (mínimo 1)'); } }
  if(guardando) return;
  guardando=true;
  const r=await accion(()=>API.codificar(id,{tipi,obs,citas:agendas,cuando,fg:codFg}),'No se guardó');
  guardando=false;
  await refrescar(); const x=S.casos[id];
  if(!r){ // la codificó otra persona o ya no está en la bandeja: se cierra; si falló la conexión, lo escrito se queda
    if(!x || !porCodificar(x) || (x._fg||'')!==codFg) cerrarModal();
    repintarAgente(); return;
  }
  cerrarModal(); repintarAgente();
  const txt='Gestión registrada'+(agendas?` · ${agendas} agenda${agendas>1?'s':''}`:'');
  toast(cuando?`${txt}. Te avisaré el ${verFecha(cuando,true)} para volver a llamar`:txt);
  // siguiente registro de la misma cédula
  const resto=x?historial(x).filter(porCodificar):[];
  if(resto.length) setTimeout(()=>{ if(resto.length===1) abrirCodificarUna(resto[0]._id); else abrirCodificar(resto[0]._id); },350);
}
/* ---------- Volver a llamar ---------- */
function misRell(){ return Object.values(S.casos).filter(c=>c._agente===agenteActual&&c._rell&&c._rell.estado==='pendiente').sort((a,b)=>a._rell.cuando.localeCompare(b._rell.cuando)); }
function pintarRellamadas(){
  if(!agenteActual) return;
  const l=misRell(), now=ahora(); $('cntRell').textContent=l.length;
  const venc=l.filter(c=>c._rell.cuando<=now).length;
  $('cntRell').classList.toggle('venc',venc>0);
  $('rellTabla').innerHTML = !l.length ? `<div class="card vacio">No tienes llamadas pendientes por devolver.</div>` :
    `<div class="tw"><table><thead><tr><th><span class="sr">Gestionar</span></th><th>Llamar el</th><th>Paciente</th><th>Documento</th>${MOD.tel?'<th>Celular</th>':''}<th>${T.Ex}</th><th>Observación anterior</th></tr></thead><tbody>
    ${l.map(c=>{ const v=c._rell.cuando<=now; return `<tr><td><button class="btn ${v?'ok':'pri'} sm" data-onclick="IOapp.abrirCodificar('${esc(c._id)}')">Gestionar</button></td>
      <td class="nw">${v?'<span class="tag r">Ahora</span> ':''}${verFecha(c._rell.cuando,true)}</td><td>${esc(paciente(c))}</td><td class="nw">${esc(c.PACIDE)}</td>${MOD.tel?`<td class="nw">${esc(c.CELULAR)}</td>`:''}<td>${esc(c.NOMBRE_EXAMEN)}</td><td>${esc(c._obs)}</td></tr>`; }).join('')}
    </tbody></table></div>`;
}
let sonando=null;
function pitar(){ try{ const ctx=new (window.AudioContext||window.webkitAudioContext)(); [0,0.35,0.7].forEach(t=>{ const o=ctx.createOscillator(), g=ctx.createGain();
  o.frequency.value=880; g.gain.setValueAtTime(0.0001,ctx.currentTime+t); g.gain.exponentialRampToValueAtTime(0.3,ctx.currentTime+t+0.02); g.gain.exponentialRampToValueAtTime(0.0001,ctx.currentTime+t+0.25);
  o.connect(g); g.connect(ctx.destination); o.start(ctx.currentTime+t); o.stop(ctx.currentTime+t+0.3); }); }catch(e){} }
// La alerta se guarda en el servidor. El aviso del sistema operativo no lleva datos del paciente (queda en el equipo).
async function revisarRellamadas(){
  if(!ABIERTO() || !agenteActual){ $('avisoRell').classList.remove('on'); return; }
  let cambio; try{ cambio=await cargarEstado(); }catch(e){ if(e.status===403) API.sinAcceso(); return; }
  if(cambio) repintarAgente(); else pintarRellamadas();
  if($('dlg').innerHTML || ROOT.querySelector('#alertaRell')) return;
  const now=ahora(), c=misRell().find(x=>x._rell.cuando<=now && !x._rell.avisado);
  // si la asesora está codificando, no interrumpir: aviso discreto y la alerta sale al terminar
  const ocupado=!!$('modal').innerHTML, aviso=$('avisoRell');
  aviso.classList.toggle('on', !!c && ocupado);
  if(!c || ocupado) return;
  pitar();
  try{ if(window.Notification && Notification.permission==='granted') new Notification('Debes volver a llamar',{body:`${MOD.nombre} · programada para el ${verFecha(c._rell.cuando,true)}`}); }catch(e){}
  let flip=false; clearInterval(sonando); sonando=setInterval(()=>{ document.title=(flip=!flip)?'📞 ¡Volver a llamar!':TITULO; },900);
  const box=document.createElement('div'); box.id='alertaRell';
  box.innerHTML=`<div class="modal-bg alerta"><div class="modal" role="alertdialog" aria-modal="true" aria-labelledby="rellT" style="width:min(520px,100%)">
    <header><h3 id="rellT">Debes volver a llamar</h3></header>
    <div class="bd"><p style="margin-top:0">Programado para <b>${verFecha(c._rell.cuando,true)}</b></p>
      <div class="datos"><div><small>Paciente</small>${esc(paciente(c))}</div><div><small>Documento</small>${esc(c.PACIDE)}</div>
      ${MOD.tel?`<div><small>Celular</small>${esc(c.CELULAR)||'—'}</div><div><small>Teléfono fijo</small>${esc(c.FIJO)||'—'}</div>`:''}
      <div><small>${T.Ex}</small>${esc(c.NOMBRE_EXAMEN)}</div><div><small>Entidad</small>${esc(c.NOMBRE_ENTIDAD)}</div></div>
      <p style="margin:0"><small class="muted">Observación anterior</small><br>${esc(c._obs)}</p></div>
    <footer><button class="btn" data-a="pos">Recordar en 10 min</button><button class="btn ok" data-a="ya">Gestionar ahora</button></footer></div></div>`;
  ROOT.querySelector('.ina-app').appendChild(box);
  const cerrar=async acc=>{ box.remove(); clearInterval(sonando); document.title=TITULO;
    await accion(()=>API.rellamada(c._id,acc),'No se guardó'); await refrescar(); repintarAgente();
    if(acc==='ya' && S.casos[c._id]){ tabAgente('rellamadas'); abrirCodificar(c._id); } };
  box.querySelector('[data-a=pos]').onclick=()=>cerrar('pos'); box.querySelector('[data-a=ya]').onclick=()=>cerrar('ya');
  box.querySelector('[data-a=ya]').focus();
}
const reloj=setInterval(revisarRellamadas,20000);
ROOT.addEventListener('keydown',tecla);
ROOT.addEventListener('click',ubicarListas);

function pintarGestionados(){
  const todos=misGestiones().sort((a,b)=>b._fg.localeCompare(a._fg));
  $('cntGest').textContent=todos.length;
  // periodo elegido en el filtro de mes (por defecto, el mes actual)
  const sel=coMF('ag').sel, per=coMFCorto('ag'), perC=per.charAt(0).toUpperCase()+per.slice(1);
  const mes=todos.filter(c=>!sel||sel.has(c._fg.slice(0,7))), citas=mes.reduce((t,c)=>t+(c._citas||0),0);
  const hoy=ahora().slice(0,10), hoyL=todos.filter(c=>c._fg.startsWith(hoy)), citasHoy=hoyL.reduce((t,c)=>t+(c._citas||0),0);
  const dias=coDiasPeriodo(mes.map(c=>({fecha:c._fg})),sel), prom=dias.length?Math.round(mes.length/dias.length*10)/10:0;
  const H=diasGrafica(mes,dias,'',sel), porDia=new Map(); mes.forEach(c=>{ const d=H.de[c._fg.slice(0,10)], o=porDia.get(d)||{g:0,a:0}; o.g++; o.a+=(c._citas||0); porDia.set(d,o); });
  const cnt=agrupar(mes,c=>c._tipi,7);
  $('agResumen').innerHTML=`<div class="card"><h3>Mi gestión · ${esc(perC)}</h3>
      <div class="mini-kpis">${kpiH('Gestiones',fmt(mes.length),esc(perC))}${kpiH('Agendas',fmt(citas),esc(perC))}${kpiH('Efectividad',fmt(pct(citas,mes.length))+' %','Agendas ÷ gestiones','vd')}</div>
      <p class="muted" style="margin:0;font-size:12px">Promedio: ${fmt(prom)} gestiones por día hábil · Hoy: ${fmt(hoyL.length)} gestiones, ${fmt(citasHoy)} agendas, efectividad ${fmt(pct(citasHoy,hoyL.length))} %</p></div>
    <div class="card"><h3>Mi gestión por día</h3><p class="nota">${esc(perC)} · días hábiles</p><div id="agLinea"></div><p class="nota nota-dia">Lo gestionado en fin de semana o festivo se suma al siguiente día hábil.</p></div>
    <div class="card"><h3>Mis codificaciones</h3>${mes.length?donaSVG(cnt.map(([t,n])=>({nombre:t,n,color:t==='Otros'?OTRO:colTipi(t)})),mes.length,'gestiones'):vacioG(`No tienes gestiones en ${esc(per)}.`)}</div>`;
  const serD=[{nombre:'Gestiones',color:G_LIN,vals:H.dias.map(d=>(porDia.get(d)||{g:0}).g)},{nombre:'Agendas',color:G_AG,vals:H.dias.map(d=>(porDia.get(d)||{a:0}).a)}];
  $('agLinea').innerHTML = H.dias.length ? lineaSVG('agLinea',H.dias,serD,{tipX:x=>verFecha(x+' 00:00')+(x===hoy?' · hoy (en curso)':'')})+leyenda(serD)
    : vacioG(sel&&!sel.size?'Elige al menos un mes.':`No tienes gestiones en ${esc(per)}.`);
  // listado del periodo: últimas 50 o búsqueda por documento
  if(!todos.length){ $('agGestTabla').innerHTML=`<div class="card vacio">Aún no has codificado casos.</div>`; $('agGestInfo').textContent=''; return; }
  const q=($('agGestBuscar').value||'').trim().toLowerCase(), MAX=50;
  const encontrados=q? mes.filter(c=>String(c.PACIDE).toLowerCase().includes(q)) : mes;
  const l=encontrados.slice(0,MAX);
  $('agGestInfo').textContent = q ? `${fmt(encontrados.length)} resultado${encontrados.length===1?'':'s'} en ${per}${encontrados.length>MAX?` (se muestran ${MAX})`:''}`
    : `${fmt(mes.length)} ${mes.length===1?'gestión':'gestiones'} en ${per}${mes.length>MAX?` · se muestran las últimas ${MAX}`:''}`;
  let vacio=`No tienes gestiones en ${esc(per)}.`;
  if(q){ const otros=todos.filter(c=>String(c.PACIDE).toLowerCase().includes(q)).length;
    vacio = otros ? `Ese documento no está en ${esc(per)}, pero tienes ${fmt(otros)} ${otros===1?'gestión':'gestiones'} de él en otros meses. Elige "Todos los meses" en el filtro de Mes para ${otros===1?'verla':'verlas'}.` : 'No encontré gestiones con ese documento.'; }
  $('agGestTabla').innerHTML = l.length ? `<div class="tw"><table><thead><tr><th>Fecha</th><th>Hora</th><th>Documento</th><th>Paciente</th></tr></thead><tbody>
    ${l.map(c=>`<tr><td class="nw">${verFecha(c._fg)}</td><td class="nw">${c._fg.slice(11,19)}</td><td class="nw">${esc(c.PACIDE||'—')}</td><td>${c.PACIDE?esc(paciente(c)):'<span class="muted">Ya no está en tus registros</span>'}</td></tr>`).join('')}
  </tbody></table></div>` : `<div class="card vacio">${vacio}</div>`;
}
// la gráfica del agente se ajusta al ancho de la ventana
let rzAg; addEventListener('resize',()=>{ clearTimeout(rzAg); rzAg=setTimeout(()=>{ if(ABIERTO()&&agenteActual&&!$('tGestionados').classList.contains('hidden')) pintarGestionados(); },220); });

/* ---------- VISUAL SUPERVISOR ---------- */
function tabSup(t,recienLeido){
  supTab=t;
  const tn = t==='base' ? 'asignar' : t;  // "Cargar base" se abre desde Agentes y asignación
  marcarPestana('#vSupervisor nav.tabs button',tn);
  const m={base:'sBase',asignar:'sAsignar',graficas:'sGraficas',gestionados:'sGestionados',tipis:'sTipis'};
  Object.entries(m).forEach(([k,id])=>$(id).classList.toggle('hidden',k!==t));
  pintarSup(t);
  if(!recienLeido) ponerAlDia();
}

/* ---------- Base ---------- */
function pintarBase(){
  const v=Object.values(S.casos);
  const sinAsig=v.filter(c=>!c._agente).length, pend=v.filter(c=>c._agente&&c._estado==='pendiente').length, gest=v.filter(c=>c._estado==='gestionado').length;
  $('kpisBase').innerHTML = [['Total en base',v.length],['Sin asignar',sinAsig],['Asignados pendientes',pend],['Gestionados',gest]]
    .map(([a,b])=>`<div class="kpi"><small>${a}</small><b>${b.toLocaleString('es-CO')}</b></div>`).join('');
  $('histCargas').innerHTML = S.cargas.length
    ? `<div class="tw" style="max-height:300px"><table class="t-ajusta"><thead><tr><th>Fecha y hora</th><th>Archivo</th><th>Filas leídas</th><th>Cargados</th><th>No cargados (idénticos)</th><th>Con historial</th><th>Sin documento</th><th>Casos actuales</th><th><span class="sr">Acciones</span></th></tr></thead><tbody>
      ${S.cargas.slice().reverse().map(c=>`<tr><td class="nw">${verFecha(c.fecha,true)}</td><td style="overflow-wrap:anywhere;min-width:150px">${esc(c.archivo)}</td><td>${c.leidas}</td><td><span class="tag v">${c.nuevos}</span></td><td><span class="tag a">${c.dup}</span></td><td>${c.conHist||0}</td><td>${c.sinNum||0}</td><td>${casosDeCarga(c.id).length}</td><td>${c.eliminadaAt?`<span class="tag r">Eliminada</span> <small class="muted">${verFecha(c.eliminadaAt,true)} · ${esc(c.eliminadaPor)}</small>`:`<button class="btn sm peligro" data-onclick="IOapp.pedirBorrarCarga('${c.id}')">Eliminar carga</button>`}</td></tr>`).join('')}
      </tbody></table></div>`
    : `<p class="muted">Todavía no se ha cargado ninguna base.</p>`;
}
async function leerArchivo(file){
  await API.excel();
  return new Promise((ok,ko)=>{ const r=new FileReader();
    r.onload=e=>{ try{ const wb=XLSX.read(new Uint8Array(e.target.result),{type:'array',cellDates:true});
      const ws=wb.Sheets[wb.SheetNames[0]]; ok(XLSX.utils.sheet_to_json(ws,{header:1,defval:'',raw:true})); }catch(err){ ko(err); } };
    r.onerror=()=>ko(r.error); r.readAsArrayBuffer(file); });
}
async function procesarCarga(file){
  const esta=cargaPendiente={}; // la que se está revisando; elegir otro archivo la reemplaza
  const box=$('cargaMsg'), decir=(tono,h)=>{ box.innerHTML=`<div class="msg ${tono}">${h}</div>`; };
  decir('warn',`Leyendo ${esc(file.name)}…`);
  let filas; try{ filas=await leerArchivo(file); }catch(e){ if(cargaPendiente===esta) decir('err',`No se pudo leer el archivo: ${esc(e.message)}`); return; }
  if(cargaPendiente!==esta) return;
  if(!filas.length) return decir('err','El archivo está vacío.');
  // ubicar encabezados (primera fila que contenga la columna del documento)
  const hi=filas.findIndex(r=>r.some(h=>normHeader(h)===MOD.claveHeader));
  if(hi<0) return decir('err',`No encontré la columna <b>${MOD.claveHeader.toUpperCase()}</b> (documento del paciente) en el archivo. Revisa que sea la base de ${esc(MOD.nombre)}.`);
  const enc=filas[hi], mapa=[]; // [indice, campo interno]
  enc.forEach((h,i)=>{ const n=normHeader(h), c=n && (MOD.COLMAP[n] || MOD.CAMPOS.find(x=>normHeader(x)===n)); if(c) mapa.push([i,c]); });
  const faltan=MOD.CAMPOS.filter(c=>!enc.some(h=>normHeader(h)===normHeader(c)));
  // Las filas se leen con las reglas del HTML; el duplicado lo aplica el servidor, en una sola transacción.
  const objs=[];
  for(let r=hi+1;r<filas.length;r++){
    const fila=filas[r]; if(!fila || fila.every(v=>v===''||v==null)) continue;
    const o={}; mapa.forEach(([i,c])=>{ let v=fila[i];
      if(CAMPOS_FECHA.includes(c)) v=aFecha(v);
      else if(v instanceof Date) v=isoLocal(v);
      else if(typeof v==='number') v=normClave(v); // documentos y teléfonos como texto
      else v=String(v??'').trim();
      o[c]=v; });
    if(MOD.post) MOD.post(o);
    objs.push(o);
  }
  if(!objs.length) return decir('err','El archivo no tiene filas debajo de los encabezados.');
  const cols=[...new Set([...mapa.map(m=>m[1]),...(MOD.post?['MEDNOM']:[])])].filter(c=>!OCULTOS.includes(c));
  decir('warn',`Revisando ${fmt(objs.length)} filas de ${esc(file.name)}…`);
  // 28/12/2026 (pedido del usuario): el servidor hace la misma carga sin guardarla; se muestra qué pasaría y solo «Guardar carga» la guarda.
  const datos=objs.map(o=>cols.map(c=>o[c]??''));
  let V; try{ V=await API.revisarCarga(file.name,cols,datos); }catch(e){ if(cargaPendiente===esta) decir('err',`No se pudo revisar: ${esc(e.message)}`); return; }
  if(cargaPendiente!==esta) return; // mientras se revisaba, eligieron otro archivo
  Object.assign(esta,{nombre:file.name,cols,datos,faltan,firma:V.firma});
  box.innerHTML=resumenCarga(V,file.name)+avisoFaltan(faltan)
    + (V.nuevos||V.dup?`<div class="fila rev-bot"><button class="btn pri" data-onclick="IOapp.guardarCarga()">Guardar carga</button><button class="btn" data-onclick="IOapp.cancelarCarga()">Cancelar</button></div>`:'<div class="msg err">No hay nada para guardar.</div>');
}
function casosDeCarga(id){ return Object.values(S.casos).filter(c=>c._cargaId===id); }
function pedirBorrarCarga(id){
  const cg=S.cargas.find(c=>c.id===id); if(!cg) return;
  const l=casosDeCarga(id);
  const sin=l.filter(c=>!c._agente).length, pen=l.filter(c=>c._agente&&c._estado==='pendiente').length, ges=l.filter(c=>c._estado==='gestionado').length;
  pintarModal(`<div class="modal-bg" data-onclick="if(event.target===this)IOapp.cerrarModal()"><div class="modal" role="dialog" aria-modal="true" aria-labelledby="modalT" tabindex="-1" style="width:min(520px,100%)">
    <header><h3 id="modalT">Eliminar carga</h3><button class="x" aria-label="Cerrar" data-onclick="IOapp.cerrarModal()">×</button></header>
    <div class="bd">
      <p style="margin-top:0"><b>${esc(cg.archivo)}</b><br><span class="muted">Cargada el ${verFecha(cg.fecha,true)}</span></p>
      <div class="kpis k3">
        <div class="kpi"><small>Sin asignar</small><b>${sin}</b></div>
        <div class="kpi"><small>Asignados pendientes</small><b>${pen}</b></div>
        <div class="kpi"><small>Gestionados</small><b>${ges}</b></div>
      </div>
      <p class="muted">Se eliminarán de la base los casos que entraron con esta carga, incluidos los que están en la bandeja de los agentes.</p>
      ${ges?`<label class="chk"><input type="checkbox" id="conservarGes" checked> <span>Conservar los ${ges} casos ya gestionados (con su codificación)</span></label>`:''}
      <p class="muted" style="font-size:12px;margin-bottom:0">Después podrás volver a montar la base correcta; los registros eliminados se cargarán como nuevos.</p>
    </div>
    <footer><button class="btn" data-onclick="IOapp.cerrarModal()">Cancelar</button><button class="btn rojo" data-onclick="IOapp.borrarCarga('${id}')">Eliminar</button></footer>
  </div></div>`);
}
async function borrarCarga(id){
  const conservar = $('conservarGes') ? $('conservarGes').checked : false;
  const r = await accion(()=>API.borrarCarga(id,conservar),'No se pudo eliminar');
  cerrarModal(); await refrescar(); pintarBase();
  if(r) $('cargaMsg').innerHTML=`<div class="msg ok">Se eliminaron <b>${fmt(r.eliminados)}</b> registros de la carga.${r.conservados?` Se conservaron <b>${fmt(r.conservados)}</b> gestionados.`:''}</div>`;
}
/* ---------- Agentes y asignación ---------- */
let agSel=null;
const MS_CAMPO={ent:'NOMBRE_ENTIDAD',esp:'ESPNOM',exa:'NOMBRE_EXAMEN',med:'MEDNOM',sede:'CODIGO_SEDE'};
const F = {cant:'', ent:null, esp:null, exa:null, med:null, sede:null, citD:'', citH:'', solD:'', solH:''};
function contar(id){ let p=0,g=0; for(const c of Object.values(S.casos)) if(c._agente===id){ c._estado==='gestionado'?g++:p++; } return [p,g]; }
function pintarAsignar(){
  const activos=S.agentes.filter(a=>a.activo!==false), na=$('nuevoAgente').value;
  $('nuevoAgente').innerHTML=`<option value="">${S.candidatas.length?'Elige a la persona…':'Ya están todas habilitadas'}</option>`+S.candidatas.map(a=>`<option value="${a.id}">${esc(a.nombre)}</option>`).join('');
  $('nuevoAgente').value=na; if(!$('nuevoAgente').value) $('nuevoAgente').value='';
  const uc=S.cargas.filter(c=>!c.eliminadaAt).pop(); $('ultimaCarga').innerHTML = uc ? `Última carga: <b>${esc(uc.archivo)}</b> · ${verFecha(uc.fecha,true)} · ${fmt(uc.nuevos)} registros nuevos` : 'Todavía no se ha cargado ninguna base.';
  const v=Object.values(S.casos), libres=v.filter(c=>!c._agente).length, pendT=v.filter(c=>c._agente&&c._estado==='pendiente').length;
  $('kpisAsig').innerHTML=[['Pacientes libres (sin asignar)',libres,true],['Asignadas pendientes',pendT],['Gestionadas',v.filter(c=>c._estado==='gestionado').length],['Total en base',v.length]]
    .map(([a,b,col])=>kpiH(a,b.toLocaleString('es-CO'),'',col?'vd':'')).join('');
  $('agLista').innerHTML = activos.length ? activos.map(a=>{ const [p,g]=contar(a.id);
    return `<button type="button" class="ag ${agSel===a.id?'sel':''}" aria-pressed="${agSel===a.id}" data-onclick="IOapp.selAgente('${a.id}')"><span><b>${esc(a.nombre)}</b><small>${p+g} asignados · ${p} pendientes · ${g} gestionados</small></span><span class="tag" aria-hidden="true">${p}</span></button>`; }).join('')
    : `<p class="muted">Todavía no hay nadie habilitado.</p>`;
  pintarPanelAsig(); pintarPendTodos();
}
const abiertos=new Set(); const selPend={}; const cantPend={}; // agenteId -> Set(ids)
function togglePend(id){ abiertos.has(id)?abiertos.delete(id):abiertos.add(id); pintarPendTodos(); }
function pendDe(id){ return Object.values(S.casos).filter(c=>c._agente===id&&c._estado==='pendiente').sort((x,y)=>(x.FECHA_CITA||'').localeCompare(y.FECHA_CITA||'')); }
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
      <button type="button" class="acc-h" aria-expanded="${ab}" data-onclick="IOapp.togglePend('${a.id}')"><span class="flecha" aria-hidden="true">${ab?'▾':'▸'}</span><b>${esc(a.nombre)}</b><span style="flex:1"></span><span class="tag ${pend.length?'a':''}">${pend.length} pendientes</span></button>
      ${!ab?'':`<div class="acc-b">${!pend.length?'<p class="muted" style="margin:6px 0">No tiene casos pendientes.</p>':`
        <div class="fila acc-bar">
          <span class="tag a"><b>${pend.length}</b> pendientes</span>
          <button class="btn sm" data-onclick="IOapp.selTodos('${a.id}',${!todos})">${todos?'Quitar selección':'Seleccionar todos'}</button>
          <label class="chk">Cantidad
            <input type="number" min="1" max="${pend.length}" class="inp" id="cantP_${a.id}" style="width:96px" placeholder="Ej: 10" value="${cantPend[a.id]||''}" data-oninput="IOapp.selCantidad('${a.id}',this.value)"></label>
          <span class="muted" id="selN_${a.id}">${sel.size} seleccionados</span>
          <span class="alerta-txt" id="cantMsg_${a.id}" role="status"></span>
          <span style="flex:1"></span>
          <button class="btn sm peligro" data-onclick="IOapp.devolverSel('${a.id}')">Devolver a disponibles</button>
          <select class="inp" id="dest_${a.id}" aria-label="Pasar los seleccionados a"><option value="">Pasar a…</option>${otros.map(o=>`<option value="${o.id}">${esc(o.nombre)}</option>`).join('')}</select>
          <button class="btn sm pri" data-onclick="IOapp.pasarSel('${a.id}')">Pasar</button>
        </div>
        <div class="tw" style="max-height:340px"><table><thead><tr><th style="width:34px"><input type="checkbox" ${todos?'checked':''} data-onclick="IOapp.selTodos('${a.id}',this.checked)" aria-label="Seleccionar todos"></th><th>Documento</th><th>Paciente</th><th>Entidad</th><th>${T.Ex}</th><th>${T.fechaCita}</th><th>Asignado</th></tr></thead><tbody>
        ${pend.slice(0,500).map(c=>`<tr><td><input type="checkbox" ${sel.has(c._id)?'checked':''} aria-label="Seleccionar ${esc(c.PACIDE)}" data-onchange="IOapp.selUno('${a.id}','${esc(c._id)}',this.checked)"></td><td class="nw">${esc(c.PACIDE)}</td><td>${esc(paciente(c))}</td><td>${esc(c.NOMBRE_ENTIDAD)}</td><td>${esc(c.NOMBRE_EXAMEN)}</td><td class="nw">${verFecha(c.FECHA_CITA)}</td><td class="nw">${verFecha(c._asignado,true)}</td></tr>`).join('')}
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
  const r=await accion(()=>API.devolver(ag,ids),'No se pudo devolver');
  await refrescar(); selDe(ag).clear(); cantPend[ag]=''; if(r) toast(`${r.devueltos} casos devueltos a disponibles`); pintarAsignar();
}
async function pasarSel(ag){
  const ids=[...selDe(ag)]; if(!ids.length) return toast('Selecciona al menos un caso');
  const dest=$('dest_'+ag).value; if(!dest) return toast('Elige el agente al que vas a pasar los casos');
  if(!await confirmar(`¿Pasar ${ids.length} casos de ${nombreAgente(ag)} a ${nombreAgente(dest)}?`,{titulo:'Pasar casos',ok:'Pasar'})) return;
  const r=await accion(()=>API.pasar(ag,dest,ids),'No se pudo pasar');
  await refrescar(); selDe(ag).clear(); cantPend[ag]=''; if(r){ abiertos.add(dest); toast(`${r.pasados} casos pasados a ${nombreAgente(dest)}`); } pintarAsignar();
}
// Los agentes son las usuarias ASESOR de ORLANT: el supervisor las habilita aquí, no las crea.
async function crearAgente(){
  const id=$('nuevoAgente').value; if(!id) return toast('Elige a la persona que vas a habilitar');
  const r=await accion(()=>API.habilitar(id),'No se pudo habilitar');
  await refrescar(); if(r){ agSel=String(r.id); toast(`${r.nombre} ya puede entrar a ${MOD.nombre}`); } pintarAsignar();
}
function selAgente(id){ agSel=id; pintarAsignar(); }
function disponibles(){ return Object.values(S.casos).filter(c=>!c._agente); }
function filtrar(){
  const d=x=>x?x:null;
  return disponibles().filter(c=>{
    for(const k of Object.keys(MS_CAMPO)) if(F[k] && !F[k].has(String(c[MS_CAMPO[k]]??''))) return false;
    const rng=(v,a,b)=>{ const s=(v||'').slice(0,10); if(a&&(!s||s<a)) return false; if(b&&(!s||s>b)) return false; return true; };
    return rng(c.FECHA_CITA,F.citD,F.citH) && rng(c.FECHA_SOL,F.solD,F.solH);
  }).sort((a,b)=>(a.FECHA_CITA||'').localeCompare(b.FECHA_CITA||''));
}
function opciones(campo){ const m=new Map(); disponibles().forEach(c=>{ const v=String(c[campo]??''); m.set(v,(m.get(v)||0)+1); });
  return [...m.entries()].sort((a,b)=>String(a[0]).localeCompare(String(b[0]),'es')); }
function msHTML(key,titulo,campo){
  const set=F[key], ops=opciones(campo);
  const txt=msTexto(key);
  return `<div class="f">${titulo}<div class="ms" id="ms_${key}">
    <button type="button" class="inp ms-btn" data-onclick="IOapp.toggleMs('${key}')"><span>${esc(txt)}</span><span aria-hidden="true">▾</span></button>
    <div class="ms-pan hidden">
      <input class="inp" placeholder="Buscar…" aria-label="Buscar en la lista" data-oninput="IOapp.filtrarMs('${key}',this.value)">
      <div class="ms-list">${ops.length?ops.map(([v,n])=>`<label data-v="${esc(String(v).toLowerCase())}"><input type="checkbox" value="${esc(v)}" ${!set||set.has(v)?'checked':''} data-onchange="IOapp.marcarMs('${key}',this)"> <span>${esc(v===''?'(vacío)':(campo==='CODIGO_SEDE'?'Sede '+v:v))} <span class="muted">(${n})</span></span></label>`).join(''):'<p class="muted" style="padding:6px">Sin opciones</p>'}</div>
      <div class="ms-acc"><span><button type="button" class="enl" data-onclick="IOapp.todoMs('${key}',true)">Seleccionar todo</button> · <button type="button" class="enl" data-onclick="IOapp.todoMs('${key}',false)">Quitar todo</button></span><button type="button" class="enl listo" data-onclick="IOapp.cerrarMs()">Listo</button></div>
    </div></div></div>`;
}
function toggleMs(k){ ROOT.querySelectorAll('#asigPanel .ms-pan').forEach(p=>{ if(p.parentElement.id!=='ms_'+k) p.classList.add('hidden'); });
  const p=ROOT.querySelector(`#ms_${k} .ms-pan`); p.classList.toggle('hidden'); if(p.classList.contains('hidden')) pintarPanelAsig(); }
function filtrarMs(k,q){ q=q.toLowerCase(); ROOT.querySelectorAll(`#ms_${k} .ms-list label`).forEach(l=>l.style.display=l.dataset.v.includes(q)?'':'none'); }
// F[k] === null significa "todas marcadas" (incluye opciones nuevas que lleguen en otra carga)
function msTodos(k){ return opciones(MS_CAMPO[k]).map(o=>o[0]); }
function msNormalizar(k){ if(F[k] && F[k].size===msTodos(k).length) F[k]=null; }
function msTexto(k){ const s=F[k]; if(!s) return 'Todos'; if(!s.size) return 'Ninguno';
  return s.size===1 ? ([...s][0]||'(vacío)') : `${s.size} de ${msTodos(k).length}`; }
function msRefrescarTexto(k){ ROOT.querySelector(`#ms_${k} .ms-btn span`).textContent=msTexto(k); actualizarConteo(); }
function marcarMs(k,el){ if(!F[k]) F[k]=new Set(msTodos(k)); el.checked?F[k].add(el.value):F[k].delete(el.value); msNormalizar(k); msRefrescarTexto(k); }
function cerrarMs(){ ROOT.querySelectorAll('.ms-pan').forEach(p=>p.classList.add('hidden')); pintarPanelAsig(); }
function todoMs(k,on){ // aplica a las opciones visibles (respeta la búsqueda)
  if(!F[k]) F[k]=new Set(msTodos(k));
  ROOT.querySelectorAll(`#ms_${k} .ms-list label`).forEach(l=>{ if(l.style.display==='none') return; const cb=l.querySelector('input'); cb.checked=on; on?F[k].add(cb.value):F[k].delete(cb.value); });
  msNormalizar(k); msRefrescarTexto(k); }
ROOT.addEventListener('click',e=>{ if(!e.target.closest('.ms')){ let abierto=false; ROOT.querySelectorAll('#asigPanel .ms-pan').forEach(p=>{ if(!p.classList.contains('hidden')){abierto=true;p.classList.add('hidden');} }); if(abierto) pintarPanelAsig(); } });
function setF(k,v){ F[k]=v; actualizarConteo(); }
function actualizarConteo(){
  const n=filtrar().length; const el=$('dispN'); if(!el) return;
  el.textContent=n.toLocaleString('es-CO');
  const c=parseInt(F.cant)||0, info=$('asigInfo');
  info.classList.toggle('alerta-txt',c>n);
  info.textContent = !c ? 'Indica la cantidad a asignar.'
    : !n ? 'No hay casos disponibles con estos filtros.'
    : c>n ? `Pediste ${c.toLocaleString('es-CO')} pero solo hay ${n.toLocaleString('es-CO')} disponibles con estos filtros.`
    : `Se asignarán ${c.toLocaleString('es-CO')} pacientes (primero ${T.masAntiguas}).`;
  $('btnAsig').disabled = !c || !n;
}
function limpiarFiltros(){ Object.assign(F,{cant:'',citD:'',citH:'',solD:'',solH:''}); Object.keys(MS_CAMPO).forEach(k=>F[k]=null); pintarPanelAsig(); }
function pintarPanelAsig(){
  const box=$('asigPanel');
  const a=S.agentes.find(x=>x.id===agSel);
  if(!a){ box.innerHTML=`<div class="card vacio">Selecciona un agente para asignarle casos.</div>`; return; }
  const [p,g]=contar(a.id);
  const rango=(t,a1,a2)=>`<div class="f">${t}<div class="rango"><input type="date" class="inp" aria-label="${t}, desde" value="${F[a1]}" data-onchange="IOapp.setF('${a1}',this.value)"><span class="muted">a</span><input type="date" class="inp" aria-label="${t}, hasta" value="${F[a2]}" data-onchange="IOapp.setF('${a2}',this.value)"></div></div>`;
  box.innerHTML = `
  <div class="card">
    <div class="fila" style="justify-content:space-between;margin-bottom:6px">
      <h3 style="margin:0">Asignar casos a ${esc(a.nombre)}</h3>
      <div class="fila"><button class="btn sm peligro" data-onclick="IOapp.eliminarAgente()">Quitar acceso</button></div>
    </div>
    <div class="kpis k4">
      <div class="kpi t-vd"><small>Pacientes libres</small><b>${Object.values(S.casos).filter(c=>!c._agente).length.toLocaleString('es-CO')}</b></div>
      <div class="kpi"><small>Total asignado a ${esc(a.nombre)}</small><b>${(p+g).toLocaleString('es-CO')}</b></div>
      <div class="kpi"><small>Pendientes en bandeja</small><b>${p.toLocaleString('es-CO')}</b></div>
      <div class="kpi"><small>Gestionados</small><b>${g.toLocaleString('es-CO')}</b></div>
    </div>
    <p class="muted" style="margin-top:0">Solo se asignan casos que aún no tienen agente.</p>
    <div class="grid-f">
      <label class="f">Cantidad de casos *<input type="number" min="1" class="inp" value="${F.cant}" data-oninput="IOapp.setF('cant',this.value)" placeholder="Ej: 50"></label>
      ${msHTML('ent','Entidad','NOMBRE_ENTIDAD')}
      ${msHTML('esp','Especialidad','ESPNOM')}
      ${msHTML('exa',T.Ex,'NOMBRE_EXAMEN')}
      ${msHTML('med','Médico','MEDNOM')}
      ${msHTML('sede','Sede','CODIGO_SEDE')}
      ${rango(T.fechaCita,'citD','citH')}
      ${MOD.fechaSol?rango('Fecha de solicitud','solD','solH'):''}
    </div>
    <div class="disp" style="margin-top:16px">
      <div><small class="muted">Disponibles con estos filtros</small><br><b id="dispN">0</b></div>
      <div style="flex:1" class="muted" id="asigInfo"></div>
      <button class="btn" data-onclick="IOapp.limpiarFiltros()">Limpiar filtros</button>
      <button class="btn ok" id="btnAsig" data-onclick="IOapp.asignar()">Asignar</button>
    </div>
  </div>`;
  actualizarConteo();
}
async function asignar(){
  const c=parseInt(F.cant)||0; if(!c) return toast('Indica la cantidad');
  await refrescar();
  const disp=filtrar(); if(!disp.length) return toast('No hay casos disponibles con esos filtros');
  if(c>disp.length) return avisoCantidad(c,disp.length);
  ejecutarAsignacion(disp.slice(0,c));
}
function avisoCantidad(pedidos,existen){
  pintarModal(`<div class="modal-bg"><div class="modal" role="dialog" aria-modal="true" aria-labelledby="modalT" tabindex="-1" style="width:min(460px,100%)">
    <header><h3 id="modalT">No hay suficientes casos</h3><button class="x" aria-label="Cerrar" data-onclick="IOapp.cerrarModal()">×</button></header>
    <div class="bd"><p style="margin-top:0">Pediste asignar <b>${pedidos.toLocaleString('es-CO')}</b> casos, pero con los filtros seleccionados solo existen <b>${existen.toLocaleString('es-CO')}</b> disponibles.</p>
      <p style="margin-bottom:0">¿Deseas asignar solo los <b>${existen.toLocaleString('es-CO')}</b> existentes a ${esc(nombreAgente(agSel))}?</p></div>
    <footer><button class="btn" data-onclick="IOapp.cerrarModal()">No, cambiar filtros</button><button class="btn ok" data-onclick="IOapp.aceptarExistentes(${existen})">Sí, asignar ${existen.toLocaleString('es-CO')}</button></footer>
  </div></div>`);
}
async function aceptarExistentes(n){
  cerrarModal(); F.cant=String(n); const inp=ROOT.querySelector('#asigPanel input[type=number]'); if(inp) inp.value=n;
  await refrescar(); const disp=filtrar(); ejecutarAsignacion(disp.slice(0,n));
}
// El servidor vuelve a buscar los más antiguos con los mismos filtros: si otra persona asignó al tiempo, no se repiten.
async function ejecutarAsignacion(lista){
  if(!lista.length) return toast('No hay casos disponibles con esos filtros');
  const r=await accion(()=>API.asignar(agSel,lista.length,filtrosApi()),'No se pudo asignar');
  await refrescar();
  if(r){ F.cant=''; toast(`${r.asignados} casos asignados a ${nombreAgente(agSel)}`+(r.asignados<r.pedidos?` de ${r.pedidos} pedidos: otra persona asignó al mismo tiempo`:'')); }
  pintarAsignar();
}
async function eliminarAgente(){
  const [p,g]=contar(agSel);
  const msg=`${nombreAgente(agSel)} dejará de entrar a ${MOD.nombre}.`+(p?` Sus ${fmt(p)} pendientes vuelven a quedar sin asignar.`:'')+(g?` Sus ${fmt(g)} gestiones se conservan.`:'')+' ¿Continuar?';
  if(!await confirmar(msg,{titulo:'Quitar de '+MOD.nombre,ok:'Quitar',peligro:true})) return;
  const r=await accion(()=>API.quitar(agSel),'No se pudo quitar');
  await refrescar(); if(r){ agSel=null; toast('Quedó sin acceso a '+MOD.nombre); } pintarAsignar();
}

/* ---------- Gráficas ---------- */
/* Las 8 primeras series de la plataforma (paleta.css, medidas para daltonismo); lo demás, en gris. */
const PAL=[1,2,3,4,5,6,7,8].map(n=>'var(--serie-'+n+')');
const OTRO='var(--g-otros)', C_SUP='var(--c-surface)';
const C_UNIV={'Gestionado':PAL[0],'Pendiente':PAL[4],'Sin asignar':OTRO};
const G_AG=PAL[3], G_LIN=PAL[0]; // agendas y gestiones
/* barra con el extremo de datos redondeado: a la derecha (horizontal) o arriba (columna) */
function barraH(x,y,w,h,r){ r=Math.max(0,Math.min(r,w,h/2)); return `M${x},${y}H${x+w-r}A${r},${r} 0 0 1 ${x+w},${y+r}V${y+h-r}A${r},${r} 0 0 1 ${x+w-r},${y+h}H${x}Z`; }
function barraV(x,y,w,h,r){ r=Math.max(0,Math.min(r,h,w/2)); return `M${x},${y+h}V${y+r}A${r},${r} 0 0 1 ${x+r},${y}H${x+w-r}A${r},${r} 0 0 1 ${x+w},${y+r}V${y+h}Z`; }
/* tarjeta KPI: valor grande, etiqueta, subetiqueta de color y tono (vd verde, am ámbar, rd coral) */
function kpiH(lbl,val,sub,tono){ return `<div class="kpi${tono?' t-'+tono:''}"><small>${lbl}</small><b>${val}</b>${sub?`<em>${sub}</em>`:''}</div>`; }
function tipShow(e,h){ const t=$('tip'); t.innerHTML=h; t.classList.add('on'); const x=e.clientX+14, y=e.clientY+14;
  t.style.left=Math.min(x,innerWidth-t.offsetWidth-10)+'px'; t.style.top=Math.min(y,innerHeight-t.offsetHeight-10)+'px'; }
ROOT.addEventListener('mousemove',e=>{ const el=e.target.closest&&e.target.closest('[data-tip]'); if(el) tipShow(e,el.dataset.tip); else $('tip').classList.remove('on'); });
let rzT; addEventListener('resize',()=>{ clearTimeout(rzT); rzT=setTimeout(()=>{ if(ABIERTO()&&VISTA==='supervisor'&&!$('sGraficas').classList.contains('hidden')) pintarGraficas(); },200); });
function llenarSelects(){
  const ags=S.agentes.map(a=>`<option value="${a.id}">${esc(a.nombre)}${a.activo===false?' (inactivo)':''}</option>`).join('');
  ['grAg','gsAg'].forEach(id=>{ const v=$(id).value; $(id).innerHTML=`<option value="">Todos</option>`+ags; $(id).value=v; });
  const tis=[...new Set([...S.tipis,...Object.values(S.casos).filter(c=>c._tipi).map(c=>c._tipi)])];
  const v=$('gsTi').value; $('gsTi').innerHTML=`<option value="">Todas</option>`+tis.map(t=>`<option>${esc(t)}</option>`).join(''); $('gsTi').value=v;
  [['grEnt','NOMBRE_ENTIDAD'],['grServ','ESPNOM']].forEach(([id,campo])=>{ const v=$(id).value;
    const ops=[...new Set(Object.values(S.casos).map(c=>c[campo]||''))].sort((a,b)=>a.localeCompare(b,'es'));
    $(id).innerHTML=`<option value="">Todas</option>`+ops.map(o=>`<option value="${esc(o)}">${esc(o||'(vacío)')}</option>`).join(''); $(id).value=v; });
}
function limpiarGr(){ ['grAg','grEnt','grServ','grD','grH'].forEach(id=>$(id).value=''); GR_MESES=new Set([ahora().slice(0,7)]); grMesAbierto=false; pintarGrMes(); pintarGraficas(); }
/* ---------- Filtro de Mes (por fecha de gestión). Por defecto: mes actual. GR_MESES null = todos los meses ---------- */
let GR_MESES=null, grMesIni=false, grMesAbierto=false, GR_GRAN='d';
function grVerMas(){ const k=$('grKpis2'), abrir=k.classList.contains('hidden'); k.classList.toggle('hidden',!abrir);
  $('grVerMas').innerHTML=abrir?'<span class="mas" aria-hidden="true">−</span> Ver menos':'<span class="mas" aria-hidden="true">+</span> Ver más'; $('grVerMas').setAttribute('aria-expanded',String(abrir)); }
function grGran(g){ GR_GRAN=g; ROOT.querySelectorAll('#grDiaSeg button').forEach(b=>{ b.classList.toggle('act',b.dataset.g===g); b.setAttribute('aria-pressed',String(b.dataset.g===g)); }); pintarGraficas(); }
// días hábiles del periodo de Gráficas (meses elegidos o rango de fechas, hasta hoy) + días que tengan gestiones
function diasPeriodoGr(gs,d,h){ const hoy=ahora().slice(0,10), f=gs.map(c=>c._fg.slice(0,10)).sort(); let ini,fin;
  if(d||h){ ini=d||f[0]; fin=h||hoy; }
  else if(GR_MESES){ if(!GR_MESES.size) return []; const ms=[...GR_MESES].sort(); ini=ms[0]+'-01'; fin=coFinMes(ms[ms.length-1]); }
  else { if(!f.length) return []; ini=f[0]; fin=hoy; }
  if(!ini) return []; if(fin>hoy) fin=hoy; if(ini>fin) return [];
  let dias=diasHabiles(ini,fin); f.forEach(x=>{ if(x>=ini&&x<=fin&&!dias.includes(x)) dias.push(x); }); dias.sort();
  if(GR_MESES&&!(d||h)) dias=dias.filter(x=>GR_MESES.has(x.slice(0,7))); return dias; }
const MESES_L=['Enero','Febrero','Marzo','Abril','Mayo','Junio','Julio','Agosto','Septiembre','Octubre','Noviembre','Diciembre'];
const mesLargo=m=>`${MESES_L[+m.slice(5,7)-1]} ${m.slice(0,4)}`;
function grMesesOpciones(){ const act=ahora().slice(0,7), m=new Map([[act,0]]);
  gestionesCuentan().forEach(c=>{ const k=c._fg.slice(0,7); m.set(k,(m.get(k)||0)+1); });
  return [...m.entries()].sort((a,b)=>b[0].localeCompare(a[0])); }
function grMesIniciar(){ if(!grMesIni){ grMesIni=true; GR_MESES=new Set([ahora().slice(0,7)]); } }
function grMesTexto(conActual=true){ const act=ahora().slice(0,7);
  if(!GR_MESES) return 'Todos los meses'; if(!GR_MESES.size) return 'Ningún mes';
  if(GR_MESES.size===1){ const m=[...GR_MESES][0]; return mesLargo(m)+(conActual&&m===act?' (mes actual)':''); }
  return conActual ? `${GR_MESES.size} meses` : [...GR_MESES].sort().map(mesLargo).join(', '); }
function pintarGrMes(){ if(!$('grMesBox')) return; const ops=grMesesOpciones(), act=ahora().slice(0,7);
  $('grMesBox').innerHTML=`<div class="ms grms"><button type="button" class="inp ms-btn" data-onclick="IOapp.grMesToggle()"><span>${esc(grMesTexto())}</span><span aria-hidden="true">▾</span></button>
    <div class="ms-pan ${grMesAbierto?'':'hidden'}"><div class="ms-list">${ops.map(([m,n])=>`<label><input type="checkbox" value="${m}" ${!GR_MESES||GR_MESES.has(m)?'checked':''} data-onchange="IOapp.grMesMarcar(this)"> <span>${mesLargo(m)}${m===act?' <b>(mes actual)</b>':''} <span class="muted">(${fmt(n)} ${n===1?'gestión':'gestiones'})</span></span></label>`).join('')}</div>
    <div class="ms-acc"><span><button type="button" class="enl" data-onclick="IOapp.grMesSolo('${act}')">Solo mes actual</button> · <button type="button" class="enl" data-onclick="IOapp.grMesTodos()">Todos los meses</button></span><button type="button" class="enl listo" data-onclick="IOapp.grMesCerrar()">Listo</button></div></div></div>`; }
function grMesToggle(){ grMesAbierto=!grMesAbierto; pintarGrMes(); }
function grMesCerrar(){ grMesAbierto=false; pintarGrMes(); }
function grMesMarcar(el){ const ops=grMesesOpciones().map(x=>x[0]); if(!GR_MESES) GR_MESES=new Set(ops);
  el.checked?GR_MESES.add(el.value):GR_MESES.delete(el.value);
  $('grD').value=''; $('grH').value='';   // elegir meses reemplaza el rango de fechas
  ROOT.querySelector('#grMesBox .ms-btn span').textContent=grMesTexto(); pintarGraficas(); }
function grMesSolo(m){ GR_MESES=new Set([m]); $('grD').value=''; $('grH').value=''; pintarGrMes(); pintarGraficas(); }
function grMesTodos(){ GR_MESES=null; pintarGrMes(); pintarGraficas(); }
// si se escribe un rango de fechas, ese rango manda y el mes pasa a "Todos los meses"
function grFechaCambio(){ if($('grD').value||$('grH').value){ GR_MESES=null; pintarGrMes(); } pintarGraficas(); }
ROOT.addEventListener('click',e=>{ if(grMesAbierto && !e.target.closest('.grms')){ grMesAbierto=false; pintarGrMes(); } });
function gestFiltradas(ag,d,h){ return gestionesCuentan().filter(c=>(!ag||c._agente===ag) && (!d||c._fg.slice(0,10)>=d) && (!h||c._fg.slice(0,10)<=h)); }
function diasHabiles(a,b){ const out=[]; const d=new Date(a+'T00:00:00'), f=new Date(b+'T00:00:00');
  while(d<=f && out.length<800){ const w=d.getDay(), k=`${d.getFullYear()}-${p2(d.getMonth()+1)}-${p2(d.getDate())}`; if(w!==0&&w!==6&&!S.festivos.includes(k)) out.push(k); d.setDate(d.getDate()+1); } return out; }
const dm=s=>`${s.slice(8,10)}/${s.slice(5,7)}`;
const MESES=['Ene','Feb','Mar','Abr','May','Jun','Jul','Ago','Sep','Oct','Nov','Dic'];
const mesTxt=s=>`${MESES[+s.slice(5,7)-1]} ${s.slice(2,4)}`;
const pct=(a,b)=>b?Math.round(a*1000/b)/10:0;
const fmt=n=>Number(n).toLocaleString('es-CO');
function escala(m){ m=Math.max(1,m); const raw=m/4, mag=Math.pow(10,Math.floor(Math.log10(raw)));
  let paso=[1,2,5,10].map(k=>k*mag).find(v=>v>=raw); if(paso<1) paso=1; const max=Math.ceil(m/paso)*paso;
  const marcas=[]; for(let v=0; v<=max+1e-9; v+=paso) marcas.push(Math.round(v*100)/100); return {max,marcas}; }
const anchoDe=id=>Math.max(280,($(id).clientWidth||600));
function corta(t,max){ t=String(t||'(vacío)'); return t.length>max? t.slice(0,max-1)+'…' : t; }
function leyenda(items){ return `<div class="leyenda">${items.map(i=>`<span><i style="background:${i.color}"></i>${esc(i.nombre)}</span>`).join('')}</div>`; }
const vacioG=t=>`<div class="vacio">${t||'Sin datos para estos filtros.'}</div>`;
function colTipi(t){ const i=S.tipis.indexOf(t); if(i>=0&&i<8) return PAL[i]; return OTRO; }

/* Barras horizontales apiladas. rows:[{label,vals:[],tip,etq}] series:[{nombre,color}] */
function hbarSVG(id,rows,series,{pct100=false,maxLabel=26,maxFijo=0,lbMax=260}={}){
  const W=anchoDe(id), LB=Math.min(lbMax,Math.max(110,W*0.3)), bh=20, gap=12, H=rows.length*(bh+gap)+4;
  const tot0=r=>r.vals.reduce((a,b)=>a+b,0);
  const R=Math.max(pct100?56:44, 16+7.2*Math.max(...rows.map(r=>String(r.etq!=null?r.etq:fmt(tot0(r))).length)));
  maxLabel=Math.min(maxLabel, Math.floor((LB-14)/6.9));
  const tot=r=>r.vals.reduce((a,b)=>a+b,0), max=pct100?1:(maxFijo||Math.max(1,...rows.map(tot))), iw=W-LB-R;
  let g='';
  rows.forEach((r,i)=>{ const y=i*(bh+gap)+2, t=tot(r); let x=LB;
    g+=`<text x="${LB-10}" y="${y+bh/2+4}" text-anchor="end" class="lbl">${esc(corta(r.label,maxLabel))}</text>`;
    g+=`<rect x="${LB}" y="${y}" width="${iw}" height="${bh}" rx="4" fill="var(--g-carril)"/>`;
    const segs=r.vals.map((v,k)=>({v,k})).filter(s=>s.v>0);
    segs.forEach((s,j)=>{ const w=pct100? (t? s.v/t*iw:0) : s.v/max*iw; const ult=j===segs.length-1, ww=Math.max(w-(ult?0:2),1);
      const tip=`<b>${esc(r.label)}</b><br><span style="color:${series[s.k].color}">●</span> ${esc(series[s.k].nombre)}: <b>${fmt(s.v)}</b> (${fmt(pct(s.v,t))} %)`;
      const d=ult?barraH(x,y,ww,bh,4):`M${x},${y}h${ww}v${bh}h${-ww}Z`;
      g+=`<path d="${d}" fill="${series[s.k].color}" data-tip="${esc(tip)}"/>`; x+=w; });
    const ex=pct100? W-R+8 : x+8;
    g+=`<text x="${ex}" y="${y+bh/2+4}" class="val">${r.etq!=null?r.etq:fmt(t)}</text>`;
    if(r.tip) g+=`<rect x="0" y="${y-4}" width="${LB}" height="${bh+8}" fill="transparent" data-tip="${esc(r.tip)}"/>`;
  });
  return `<svg class="ch" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">${g}</svg>`;
}
/* Dona */
function donaSVG(items,total,centro,clic=false){
  const dk=it=> clic&&it.nombre!=='Otros' ? ` data-k="${esc(it.nombre)}" style="cursor:pointer"` : '';
  const R=88,r=56,cx=100,cy=100; let a0=-Math.PI/2, segs='';
  items.forEach(it=>{ const a1=a0+it.n/total*Math.PI*2, tip=`<b>${esc(it.nombre)}</b><br>${fmt(it.n)} · ${fmt(pct(it.n,total))} %`;
    if(items.length===1) segs+=`<circle cx="${cx}" cy="${cy}" r="${(R+r)/2}" fill="none" stroke="${it.color}" stroke-width="${R-r}" data-tip="${esc(tip+(clic?'<br><i>Clic para ver '+T.losExs+'</i>':''))}"${dk(it)}/>`;
    else { const lg=a1-a0>Math.PI?1:0, P=(rad,a)=>`${cx+rad*Math.cos(a)},${cy+rad*Math.sin(a)}`;
      segs+=`<path d="M${P(R,a0)} A${R},${R} 0 ${lg} 1 ${P(R,a1)} L${P(r,a1)} A${r},${r} 0 ${lg} 0 ${P(r,a0)}Z" fill="${it.color}" stroke="${C_SUP}" stroke-width="2" data-tip="${esc(tip+(clic?'<br><i>Clic para ver '+T.losExs+'</i>':''))}"${dk(it)}/>`; }
    a0=a1; });
  return `<div class="dona"><svg width="200" height="200" viewBox="0 0 200 200">${segs}<text x="${cx}" y="${cy+2}" text-anchor="middle" class="dona-n">${fmt(total)}</text><text x="${cx}" y="${cy+20}" text-anchor="middle" class="dona-t">${centro}</text></svg>
    <div class="leyenda">${items.map(it=>`<${clic&&it.nombre!=='Otros'?'button type="button"':'div'} data-tip="${esc(`<b>${esc(it.nombre)}</b><br>${fmt(it.n)} · ${fmt(pct(it.n,total))} %`+(clic?'<br><i>Clic para ver '+T.losExs+'</i>':''))}"${dk(it)}><span><i style="background:${it.color}"></i>${esc(corta(it.nombre,34))}</span><span><b>${fmt(it.n)}</b> <span class="muted">${fmt(pct(it.n,total))} %</span></span></${clic&&it.nombre!=='Otros'?'button':'div'}>`).join('')}</div></div>`;
}
function agrupar(lista,fn,max=7){ const m=new Map(); lista.forEach(c=>{ const k=fn(c)||'(vacío)'; m.set(k,(m.get(k)||0)+1); });
  let a=[...m.entries()].sort((x,y)=>y[1]-x[1]); if(a.length>max+1){ const r=a.slice(max).reduce((s,x)=>s+x[1],0); a=a.slice(0,max).concat([['Otros',r]]); } return a; }
/* Líneas */
function lineaSVG(id,cats,series,{fmtX=dm,tipX=d=>`${dm(d)}/${d.slice(0,4)}`,ref=null}={}){
  const W=anchoDe(id),H=250,L=44,R=30,T=16,B=30, iw=W-L-R, ih=H-T-B;
  const esc_=escala(Math.max(1,...series.flatMap(s=>s.vals),ref&&ref.v||0)), max=esc_.max;
  const x=i=> L+(cats.length<2? iw/2 : i*iw/(cats.length-1)), y=v=> T+ih-v*ih/max;
  let g=`<rect x="${L-10}" y="${T-8}" width="${iw+20}" height="${ih+8}" rx="10" fill="var(--g-carril)"/>`;
  esc_.marcas.forEach((v,k)=>{ const yy=y(v); g+=`<line class="${k?'grid':'eje'}" x1="${L}" x2="${W-R}" y1="${yy}" y2="${yy}"/><text x="${L-14}" y="${yy+4}" text-anchor="end">${fmt(v)}</text>`; });
  const paso=Math.max(1,Math.ceil(cats.length/Math.max(4,Math.floor(iw/70))));
  cats.forEach((d,i)=>{ const ult=i===cats.length-1; if(ult||(i%paso===0&&cats.length-1-i>=Math.ceil(paso*0.6))) g+=`<text x="${x(i)}" y="${H-10}" text-anchor="middle">${fmtX(d)}</text>`; });
  if(ref&&ref.v>0){ const yy=y(ref.v); g+=`<line x1="${L}" x2="${W-R}" y1="${yy}" y2="${yy}" stroke="var(--c-text-2)" stroke-width="1.3" stroke-dasharray="6 5" opacity=".8"/>`; }
  // cruz y tooltip por columna (van debajo de las líneas para no taparlas)
  const cw=cats.length<2? iw : iw/(cats.length-1);
  cats.forEach((d,i)=>{ const tip=`<b>${tipX(d)}</b><br>`+series.map(s=>`<span style="color:${s.color}">●</span> ${esc(s.nombre)}: <b>${fmt(s.vals[i])}</b>`).join('<br>')+(ref&&ref.v>0?`<br><span style="opacity:.75">┄ ${esc(ref.txt)}: ${fmt(ref.v)}</span>`:'');
    g+=`<g class="hov" data-tip="${esc(tip)}"><rect x="${x(i)-cw/2}" y="${T-8}" width="${cw}" height="${ih+8}" fill="transparent"/><line class="cruz" x1="${x(i)}" x2="${x(i)}" y1="${T-4}" y2="${T+ih}"/></g>`; });
  series.forEach(s=>{ g+=`<polyline fill="none" stroke="${s.color}" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round" pointer-events="none" points="${s.vals.map((v,i)=>x(i)+','+y(v)).join(' ')}"/>`; });
  if(cats.length<=45) series.forEach(s=>s.vals.forEach((v,i)=>{ g+=`<circle cx="${x(i)}" cy="${y(v)}" r="4.5" fill="${s.color}" stroke="${C_SUP}" stroke-width="2" pointer-events="none"/>`; }));
  if(series.length<=4&&cats.length){ const et=series.map(s=>{ const v=s.vals[s.vals.length-1]; return {v,yy:y(v)-8,color:s.color}; }).sort((a,b)=>a.yy-b.yy);
    for(let i=1;i<et.length;i++) if(et[i].yy-et[i-1].yy<13) et[i].yy=et[i-1].yy+13;
    et.forEach(e=>{ g+=`<text x="${x(cats.length-1)+8}" y="${e.yy}" class="val">${fmt(e.v)}</text>`; }); }
  return `<svg class="ch" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">${g}</svg>`;
}
/* Columnas apiladas */
function colSVG(id,cats,series,{fmtX=mesTxt}={}){
  const W=anchoDe(id),H=240,L=44,R=12,T=18,B=30, iw=W-L-R, ih=H-T-B;
  const tots=cats.map((_,i)=>series.reduce((s,x)=>s+x.vals[i],0)), esc_=escala(Math.max(1,...tots)), max=esc_.max;
  const bw=Math.min(46,iw/cats.length*0.62), y=v=>T+ih-v*ih/max;
  let g='';
  esc_.marcas.forEach((v,k)=>{ const yy=y(v); g+=`<line class="${k?'grid':'eje'}" x1="${L}" x2="${W-R}" y1="${yy}" y2="${yy}"/><text x="${L-8}" y="${yy+4}" text-anchor="end">${fmt(v)}</text>`; });
  const paso=Math.max(1,Math.ceil(cats.length/Math.max(3,Math.floor(iw/56))));
  cats.forEach((c,i)=>{ const cx=L+iw*(i+.5)/cats.length; let base=0;
    const vis=series.map((s,k)=>({v:s.vals[i],k})).filter(z=>z.v>0);
    vis.forEach((z,j)=>{ const y0=y(base), y1=y(base+z.v), h=Math.max(y0-y1-(j<vis.length-1?2:0),1);
      const tip=`<b>${fmtX(c)}</b><br><span style="color:${series[z.k].color}">●</span> ${esc(series[z.k].nombre)}: <b>${fmt(z.v)}</b>${series.length>1?`<br>Total: ${fmt(tots[i])}`:''}`;
      const d=j===vis.length-1?barraV(cx-bw/2,y1,bw,h,4):`M${cx-bw/2},${y1}h${bw}v${h}h${-bw}Z`;
      g+=`<path d="${d}" fill="${series[z.k].color}" data-tip="${esc(tip)}"/>`; base+=z.v; });
    if(tots[i]&&cats.length<=14) g+=`<text x="${cx}" y="${y(tots[i])-6}" text-anchor="middle" class="val">${fmt(tots[i])}</text>`;
    if(i%paso===0) g+=`<text x="${cx}" y="${H-10}" text-anchor="middle">${fmtX(c)}</text>`; });
  return `<svg class="ch" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">${g}</svg>`;
}

let GS_ACTUAL=[];
ROOT.addEventListener('click',e=>{ const el=e.target.closest&&e.target.closest('#grDona [data-k]'); if(el) verExamenesTipi(el.dataset.k); });
function verExamenesTipi(tipi){
  const l=GS_ACTUAL.filter(c=>c._tipi===tipi); if(!l.length) return;
  const m=new Map(); l.forEach(c=>{ const k=normClave(c.CODIGO_EXAMEN)+'|'+(c.NOMBRE_EXAMEN||''); const o=m.get(k)||{cod:c.CODIGO_EXAMEN,ex:c.NOMBRE_EXAMEN||'(vacío)',n:0,a:0,pac:[]}; o.n++; o.a+=(c._citas||0); o.pac.push(c); m.set(k,o); });
  const filas=[...m.values()].sort((a,b)=>b.n-a.n);
  const conAg=S.efectivas.includes(tipi);
  pintarModal(`<div class="modal-bg" data-onclick="if(event.target===this)IOapp.cerrarModal()"><div class="modal" role="dialog" aria-modal="true" aria-labelledby="modalT" tabindex="-1" style="width:min(760px,100%)">
    <header><h3 id="modalT"><span class="dot" style="background:${colTipi(tipi)}"></span>${esc(tipi)} · ${fmt(l.length)} ${l.length===1?'gestión':'gestiones'} por ${T.ex}</h3><button class="x" aria-label="Cerrar" data-onclick="IOapp.cerrarModal()">×</button></header>
    <div class="bd">
      <p class="muted" style="margin-top:0;font-size:12px">Según los filtros aplicados en Gráficas. Da clic en ${T.unEx} para ver los pacientes.</p>
      <div class="tw" style="max-height:none"><table><thead><tr><th>Código</th><th>${T.Ex}</th><th>Gestiones</th><th>%</th>${conAg?'<th>Agendas</th>':''}</tr></thead><tbody>
      ${filas.map((o,i)=>`<tr class="exrow" data-onclick="IOapp.verFilaExamen(${i})"><td class="nw">${esc(o.cod)}</td><td><button type="button" class="enl" id="exb${i}" aria-expanded="false" aria-controls="exd${i}">${esc(o.ex)}</button></td><td><b>${fmt(o.n)}</b></td><td>${fmt(pct(o.n,l.length))} %</td>${conAg?`<td>${fmt(o.a)}</td>`:''}</tr>
        <tr id="exd${i}" class="hidden"><td></td><td colspan="${conAg?4:3}"><table class="sub-t"><thead><tr><th>Fecha gestión</th><th>Paciente</th><th>Documento</th><th>${T.fechaCita}</th><th>Asesor</th>${conAg?'<th>Agendas</th>':''}</tr></thead><tbody>
          ${o.pac.sort((a,b)=>b._fg.localeCompare(a._fg)).map(c=>`<tr><td class="nw">${verFecha(c._fg,true)}</td><td>${esc(paciente(c))}</td><td class="nw">${esc(c.PACIDE)}</td><td class="nw">${verFecha(c.FECHA_CITA)}</td><td>${esc(nombreAgente(c._agente))}</td>${conAg?`<td>${c._citas||0}</td>`:''}</tr>`).join('')}
        </tbody></table></td></tr>`).join('')}
      </tbody></table></div>
    </div>
    <footer><button class="btn" data-onclick="IOapp.cerrarModal()">Cerrar</button></footer></div></div>`);
}
function pintarGraficas(){
  const ag=$('grAg').value, ent=$('grEnt').value, serv=$('grServ').value, d=$('grD').value, h=$('grH').value;
  const pasaBase=c=>(!ent||(c.NOMBRE_ENTIDAD||'')===ent)&&(!serv||(c.ESPNOM||'')===serv);
  const gs=gestFiltradas(ag,d,h).filter(pasaBase).filter(c=>!GR_MESES||GR_MESES.has(c._fg.slice(0,7))), ef=new Set(S.efectivas);
  $('grPeriodoTxt').innerHTML = `Gestiones de <b>${esc(d||h ? `${d?verFecha(d+' 00:00'):'el inicio'} a ${h?verFecha(h+' 00:00'):'hoy'}` : grMesTexto(false))}</b> · según los filtros de arriba`;
  const esEf=c=>ef.has(c._tipi);
  $('grEfInfo').textContent = S.efectivas.length? `Efectivas: ${S.efectivas.join(', ')}` : 'No hay tipificaciones marcadas como efectivas';
  const todos=Object.values(S.casos).filter(pasaBase);
  const pend=todos.filter(c=>c._agente&&c._estado==='pendiente'&&(!ag||c._agente===ag)).length, nEf=gs.filter(esEf).length, citas=gs.reduce((t,c)=>t+(c._citas||0),0);
  const sinA=todos.filter(c=>!c._agente).length;
  $('grKpis').innerHTML=[kpiH('Gestionados',fmt(gs.length),`${T.Casos} codificad${T.ga}s`),kpiH('Agendas',fmt(citas),'Citas agendadas','vd'),
    kpiH('Efectividad',fmt(pct(citas,gs.length))+' %','Agendas ÷ gestiones'),kpiH('Pendientes en bandejas',fmt(pend),'Asignados sin codificar',pend?'am':''),
    kpiH('Sin asignar',fmt(sinA),'Libres para asignar')].join('');
  // "Ver más": indicadores adicionales del mismo periodo
  { const porDia=new Map(); gs.forEach(c=>{ const k=c._fg.slice(0,10); porDia.set(k,(porDia.get(k)||0)+1); });
    let mejor=null; porDia.forEach((n,k)=>{ if(!mejor||n>mejor[1]) mejor=[k,n]; });
    const dh=diasPeriodoGr(gs,d,h), nAs=new Set(gs.map(c=>c._agente)).size, prom=dh.length?Math.round(gs.length/dh.length*10)/10:0;
    $('grKpis2').innerHTML=[kpiH('Asesores con gestiones',fmt(nAs),'Codificaron en el periodo'),kpiH('Promedio por día hábil',fmt(prom),`Gestiones ÷ ${fmt(dh.length)} días hábiles`),
      kpiH('Día con más gestiones',mejor?fmt(mejor[1]):'—',mejor?'el '+verFecha(mejor[0]+' 00:00'):'Sin gestiones'),kpiH('Agendas por asesor',nAs?fmt(Math.round(citas/nAs*10)/10):'0','Promedio de agendas de cada asesor','vd')].join(''); }

  // asesores a mostrar
  const porAg=new Map(); gs.forEach(c=>{ const o=porAg.get(c._agente)||{g:0,e:0,citas:0,t:{}}; o.g++; o.citas+=(c._citas||0); if(esEf(c)) o.e++; o.t[c._tipi]=(o.t[c._tipi]||0)+1; porAg.set(c._agente,o); });
  const ases=S.agentes.filter(a=>(!ag||a.id===ag)&&(a.activo!==false||porAg.has(a.id)));
  const dat=id=>porAg.get(id)||{g:0,e:0,citas:0,t:{}};

  // 1. Agendas por asesor
  if(!ases.length) $('grAgAs').innerHTML=vacioG('No hay asesores.');
  else { const rows=ases.map(a=>{ const o=dat(a.id); return {label:a.nombre,vals:[o.citas],etq:`${fmt(o.citas)} agenda${o.citas===1?'':'s'}`,
      tip:`<b>${esc(a.nombre)}</b><br>Agendas: <b>${fmt(o.citas)}</b><br>${T.Casos} gestionad${T.ga}s: ${fmt(o.g)}<br>Efectividad: ${fmt(pct(o.citas,o.g))} %`}; }).sort((x,y)=>y.vals[0]-x.vals[0]);
    $('grAgAs').innerHTML=hbarSVG('grAgAs',rows,[{nombre:'Agendas',color:G_AG}]); }

  // Agendas por examen
  { const m=new Map(); gs.forEach(c=>{ const k=String(c.NOMBRE_EXAMEN||'')||'(vacío)'; const o=m.get(k)||{a:0,g:0,cod:c.CODIGO_EXAMEN}; o.a+=(c._citas||0); o.g++; m.set(k,o); });
    const rows=[...m.entries()].filter(([,o])=>o.a>0).sort((x,y)=>y[1].a-x[1].a).map(([k,o])=>({label:k,vals:[o.a],etq:`${fmt(o.a)} agenda${o.a===1?'':'s'}`,
      tip:`<b>${esc(k)}</b><br>Código: ${esc(o.cod)}<br>Agendas: <b>${fmt(o.a)}</b><br>${T.Casos} gestionad${T.ga}s: ${fmt(o.g)}<br>Efectividad: ${fmt(pct(o.a,o.g))} %`}));
    $('grAgEx').innerHTML = rows.length ? hbarSVG('grAgEx',rows,[{nombre:'Agendas',color:G_AG}],{maxLabel:70,lbMax:470}) : vacioG('Aún no hay agendas para estos filtros.'); }
  const asesCon=ases.filter(a=>dat(a.id).g>0);
  if(!gs.length){ ['grDona','grEfec','grDia'].forEach(id=>$(id).innerHTML=vacioG()); }
  else {
    // 3. Dona general
    const cnt=agrupar(gs,c=>c._tipi,7);
    GS_ACTUAL=gs;
    $('grDona').innerHTML=donaSVG(cnt.map(([t,n])=>({nombre:t,n,color:t==='Otros'?OTRO:colTipi(t)})),gs.length,'gestiones',true)+'<p class="muted" style="font-size:12px;margin:8px 0 0">Da clic en una codificación para ver de qué '+T.exs+' son.</p>';
    // 4. Efectividad
    const rowsE=asesCon.map(a=>{ const o=dat(a.id), p=pct(o.citas,o.g); return {label:a.nombre,vals:[p],etq:`${fmt(p)} %`,tip:`<b>${esc(a.nombre)}</b><br>${fmt(o.citas)} agendas ÷ ${fmt(o.g)} gestionados<br>Efectividad: <b>${fmt(p)} %</b>`}; }).sort((x,y)=>y.vals[0]-x.vals[0]);
    $('grEfec').innerHTML=hbarSVG('grEfec',rowsE,[{nombre:'Efectividad',color:G_AG}],{maxFijo:Math.max(100,...rowsE.map(r=>r.vals[0]))});
    // 5. Por día
    const fechas=gs.map(c=>c._fg.slice(0,10)).sort();
    const dias=diasPeriodoGr(gs,d,h), H=diasGrafica(gs,dias,h,GR_MESES);
    const porMes=GR_GRAN==='m', cats=porMes?[...new Set(dias.concat(fechas).map(x=>x.slice(0,7)))].sort():H.dias, de=x=>gs.filter(c=>(porMes?c._fg.slice(0,7):H.de[c._fg.slice(0,10)])===x);
    $('grDiaT').textContent=porMes?'Gestiones por mes':'Gestiones por día'; $('grDiaP').classList.toggle('hidden',porMes);
    const serD=[{nombre:'Gestiones',color:G_LIN,vals:cats.map(x=>de(x).length)},{nombre:'Agendas',color:G_AG,vals:cats.map(x=>de(x).reduce((t,c)=>t+(c._citas||0),0))}];
    $('grDia').innerHTML=lineaSVG('grDia',cats,serD,porMes?{fmtX:mesTxt,tipX:mesLargo}:{})+leyenda(serD);
  }

  // ---- Por campos de la base
  const U = todos; // toda la base (solo aplican los filtros de Entidad y Especialidad)
  const est=c=> c._estado==='gestionado'?'Gestionado':(c._agente?'Pendiente':'Sin asignar');
  const SER = ['Gestionado','Pendiente','Sin asignar'].map(n=>({nombre:n,color:C_UNIV[n]}));
  const parte = c=>['Gestionado','Pendiente','Sin asignar'].indexOf(est(c));
  $('univInfo').textContent = `Composición de toda la base: ${fmt(U.length)} registros${ent||serv?' (filtrada por Entidad/Especialidad)':''}. Las barras se dividen en gestionado, pendiente y sin asignar.`;
  const ids=['grEnt2','grServ2','grEst','grRein','grCups','grMed','grIng','grAut'];
  if(!U.length){ ids.forEach(id=>$(id).innerHTML=vacioG()); return; }
  const filasPor=(campo,max)=>{ const m=new Map(); U.forEach(c=>{ const k=String(c[campo]??'')||'(vacío)'; if(!m.has(k)) m.set(k,SER.map(()=>0)); m.get(k)[parte(c)]++; });
    let a=[...m.entries()].sort((x,y)=>y[1].reduce((s,v)=>s+v,0)-x[1].reduce((s,v)=>s+v,0));
    if(max && a.length>max) a=a.slice(0,max);
    return a.map(([k,v])=>{ const t=v.reduce((s,x)=>s+x,0); return {label:k,vals:v,tip:`<b>${esc(k)}</b><br>Total: ${fmt(t)}<br>`+SER.map((s,i)=>v[i]?`<span style="color:${s.color}">●</span> ${s.nombre}: ${fmt(v[i])} (${fmt(pct(v[i],t))} %)`:'').filter(Boolean).join('<br>')}; }); };
  $('grEnt2').innerHTML=hbarSVG('grEnt2',filasPor('NOMBRE_ENTIDAD',15),SER,{maxLabel:26})+leyenda(SER);
  const espG=agrupar(U,c=>String(c.ESPNOM||'').trim(),7);
  $('grServ2').innerHTML=donaSVG(espG.map(([t,n],i)=>({nombre:t,n,color:t==='Otros'?OTRO:PAL[i%8]})),U.length,'registros');
  const sedeG=agrupar(U,c=>c.CODIGO_SEDE!==''&&c.CODIGO_SEDE!=null?'Sede '+c.CODIGO_SEDE:'',7);
  $('grEst').innerHTML=donaSVG(sedeG.map(([t,n],i)=>({nombre:t,n,color:t==='Otros'?OTRO:PAL[i%8]})),U.length,'registros');
  // reincidencia por paciente (documento) dentro de lo filtrado
  const porDoc=new Map(); U.forEach(c=>{ const d=docDe(c); porDoc.set(d,(porDoc.get(d)||0)+1); });
  const rein=[['1 '+T.caso,0],['2 '+T.casos,0],['3 o más',0]];
  porDoc.forEach(n=>{ rein[n>=3?2:n-1][1]++; });
  $('grRein').innerHTML=donaSVG(rein.filter(r=>r[1]).map(([t,n],i)=>({nombre:t,n,color:PAL[rein.findIndex(r=>r[0]===t)]})),porDoc.size,'pacientes');
  $('grCups').innerHTML=hbarSVG('grCups',filasPor('NOMBRE_EXAMEN',10),SER,{maxLabel:34})+leyenda(SER);
  $('grMed').innerHTML=hbarSVG('grMed',filasPor('MEDNOM',10),SER,{maxLabel:30})+leyenda(SER);
  // fecha de la cita por día
  const fi=U.map(c=>(c.FECHA_CITA||'').slice(0,10)).filter(Boolean).sort();
  if(!fi.length) $('grIng').innerHTML=vacioG('Sin fechas de cita.');
  else { const dI=[...new Set(fi)];
    const ser=SER.map((s,k)=>({...s,vals:dI.map(x=>U.filter(c=>(c.FECHA_CITA||'').startsWith(x)&&parte(c)===k).length)}));
    $('grIng').innerHTML = dI.length>20 ? lineaSVG('grIng',dI,ser)+leyenda(ser) : colSVG('grIng',dI,ser,{fmtX:dm})+leyenda(ser); }
  if(MOD.id==='ord'){ $('grAut').innerHTML=hbarSVG('grAut',filasPor('DX_NOM',10),SER,{maxLabel:60,lbMax:420})+leyenda(SER); return; }
  const ms=[...new Set(U.map(c=>(c.FECHA_SOL||'').slice(0,7)).filter(Boolean))].sort();
  if(!ms.length) $('grAut').innerHTML=vacioG('Sin fechas.');
  else { const ser=SER.map((s,k)=>({...s,vals:ms.map(m=>U.filter(c=>(c.FECHA_SOL||'').startsWith(m)&&parte(c)===k).length)})); $('grAut').innerHTML=colSVG('grAut',ms,ser)+leyenda(ser); }
}

/* ---------- Gestionados (supervisor) ---------- */
// Lo que se exporta a Excel depende solo de los filtros, no del buscador.
function gestSupLista(){
  const ti=$('gsTi').value;
  return gestFiltradas($('gsAg').value,$('gsD').value,$('gsH').value).filter(c=>!ti||c._tipi===ti).sort((a,b)=>b._fg.localeCompare(a._fg));
}
/* ---------- Regresar a disponibles ---------- */
const GS_SEL=new Set();
/* Filtros en cascada: codificación → especialidad → examen (con casillas). null = todas */
const RG={esp:null,ex:null}; let rgAbierto=null;
function llenarRg(){
  const gest=Object.values(S.casos).filter(c=>c._estado==='gestionado');
  const v=$('rgTi').value; $('rgTi').innerHTML='<option value="">Elige la codificación</option>'+[...new Set(gest.map(c=>c._tipi))].sort((a,b)=>a.localeCompare(b,'es')).map(x=>`<option value="${esc(x)}">${esc(x)}</option>`).join(''); $('rgTi').value=v;
  const va=$('rgAg').value; $('rgAg').innerHTML='<option value="">Nadie: quedan disponibles</option>'+S.agentes.filter(a=>a.activo!==false).map(a=>`<option value="${a.id}">${esc(a.nombre)}</option>`).join(''); $('rgAg').value=va;
}
const rgEspDe=c=>String(c.ESPNOM||'')||'(vacío)', rgExDe=c=>String(c.NOMBRE_EXAMEN||'')||'(vacío)';
// gestiones de la codificación elegida (y rango de fechas)
function rgBase(){ const ti=$('rgTi').value; if(!ti) return []; const d=$('rgD').value, h=$('rgH').value;
  return Object.values(S.casos).filter(c=>c._estado==='gestionado'&&c._tipi===ti&&(!d||c._fg.slice(0,10)>=d)&&(!h||c._fg.slice(0,10)<=h)); }
const conteo=(l,fn)=>{ const m=new Map(); l.forEach(c=>{ const k=fn(c); m.set(k,(m.get(k)||0)+1); }); return [...m.entries()].sort((a,b)=>a[0].localeCompare(b[0],'es')); };
function rgOpciones(){ const b=rgBase(); const esp=conteo(b,rgEspDe);
  const b2=b.filter(c=>!RG.esp||RG.esp.has(rgEspDe(c))); return {esp, ex:conteo(b2,rgExDe)}; }
function rgLista(){ return rgBase().filter(c=>(!RG.esp||RG.esp.has(rgEspDe(c)))&&(!RG.ex||RG.ex.has(rgExDe(c)))); }
function rgTexto(k,ops){ const s=RG[k]; if(!s||s.size===ops.length) return k==='esp'?'Todas las especialidades':T.todosEx; if(!s.size) return 'Ninguno'; return s.size===1?[...s][0]:`${s.size} de ${ops.length}`; }
function rgMsHTML(k,ops,dis){
  const s=RG[k];
  return `<div class="ms rgms" id="rgms_${k}"><button type="button" class="inp ms-btn" ${dis?'disabled':''} data-onclick="IOapp.rgToggle('${k}')"><span>${esc(dis?'Elige primero la codificación':rgTexto(k,ops))}</span><span aria-hidden="true">▾</span></button>
    <div class="ms-pan ${rgAbierto===k?'':'hidden'}"><input class="inp" placeholder="Buscar…" aria-label="Buscar en la lista" data-oninput="IOapp.rgFiltrar('${k}',this.value)">
      <div class="ms-list">${ops.length?ops.map(([v,n])=>`<label data-v="${esc(v.toLowerCase())}"><input type="checkbox" value="${esc(v)}" ${!s||s.has(v)?'checked':''} data-onchange="IOapp.rgMarcar('${k}',this)"> <span>${esc(v)} <span class="muted">(${n})</span></span></label>`).join(''):'<p class="muted" style="padding:6px">Sin opciones</p>'}</div>
      <div class="ms-acc"><span><button type="button" class="enl" data-onclick="IOapp.rgTodo('${k}',true)">Seleccionar todo</button> · <button type="button" class="enl" data-onclick="IOapp.rgTodo('${k}',false)">Quitar todo</button></span><button type="button" class="enl listo" data-onclick="IOapp.rgCerrar()">Listo</button></div></div></div>`; }
function pintarRgFiltros(){ const o=rgOpciones(), dis=!$('rgTi').value;
  // depurar selecciones que ya no existen en la cascada
  ['esp','ex'].forEach(k=>{ if(RG[k]){ const val=new Set(o[k].map(x=>x[0])); RG[k]=new Set([...RG[k]].filter(v=>val.has(v))); if(RG[k].size===o[k].length) RG[k]=null; } });
  $('rgEspBox').innerHTML=rgMsHTML('esp',o.esp,dis); $('rgExBox').innerHTML=rgMsHTML('ex',o.ex,dis); }
function rgToggle(k){ rgAbierto = rgAbierto===k ? null : k; if(!rgAbierto) actualizarRg(); else pintarRgFiltros(); }
function rgCerrar(){ rgAbierto=null; actualizarRg(); }
function rgFiltrar(k,q){ q=q.toLowerCase(); ROOT.querySelectorAll(`#rgms_${k} .ms-list label`).forEach(l=>l.style.display=l.dataset.v.includes(q)?'':'none'); }
function rgTodosDe(k){ return rgOpciones()[k].map(x=>x[0]); }
function rgMarcar(k,el){ if(!RG[k]) RG[k]=new Set(rgTodosDe(k)); el.checked?RG[k].add(el.value):RG[k].delete(el.value); if(RG[k].size===rgTodosDe(k).length) RG[k]=null;
  if(k==='esp') RG.ex=null; rgResumen(); ROOT.querySelector(`#rgms_${k} .ms-btn span`).textContent=rgTexto(k,rgOpciones()[k]); }
function rgTodo(k,on){ if(!RG[k]) RG[k]=new Set(rgTodosDe(k));
  ROOT.querySelectorAll(`#rgms_${k} .ms-list label`).forEach(l=>{ if(l.style.display==='none') return; const cb=l.querySelector('input'); cb.checked=on; on?RG[k].add(cb.value):RG[k].delete(cb.value); });
  if(RG[k].size===rgTodosDe(k).length) RG[k]=null; if(k==='esp') RG.ex=null; rgResumen(); ROOT.querySelector(`#rgms_${k} .ms-btn span`).textContent=rgTexto(k,rgOpciones()[k]); }
ROOT.addEventListener('click',e=>{ if(rgAbierto && !e.target.closest('.rgms')){ rgAbierto=null; actualizarRg(); } });
function rgResumen(){ const n=rgLista().length, ti=$('rgTi').value;
  $('btnRg').disabled=!n; $('rgInfo').textContent= !ti ? 'Elige una codificación para ver cuántas gestiones se regresarían.' : (n===1?'1 gestión coincide con estos filtros.':`${fmt(n)} gestiones coinciden con estos filtros.`);
  $('btnRgSel').disabled=!GS_SEL.size; $('btnRgSel').textContent=`Regresar marcados (${GS_SEL.size})`; }
function actualizarRg(){ pintarRgFiltros(); rgResumen(); }
function marcarGs(el){ el.checked?GS_SEL.add(el.value):GS_SEL.delete(el.value); rgResumen(); }
function marcarGsTodos(on){ ROOT.querySelectorAll('#gsTabla .gsSel:not(:disabled)').forEach(cb=>{ cb.checked=on; on?GS_SEL.add(cb.value):GS_SEL.delete(cb.value); }); rgResumen(); }
async function regresar(ids){
  const dest=$('rgAg').value, n0=ids.length; if(!n0) return;
  const destTx=dest?`a la bandeja de ${nombreAgente(dest)}`:'a disponibles (sin asignar)';
  if(!await confirmar(`Se regresará${n0===1?'':'n'} ${n0} ${n0===1?'gestión':'gestiones'} ${destTx}. Su codificación actual pasa al historial y vuelven a quedar por gestionar. ¿Continuar?`,{titulo:'Regresar a disponibles',ok:'Regresar'})) return;
  const r=await accion(()=>API.regresar(ids,dest||null),'No se pudo regresar');
  await refrescar(); GS_SEL.clear(); RG.esp=null; RG.ex=null; llenarRg(); pintarGestSup(); actualizarRg();
  if(r) toast(`${r.regresados} ${r.regresados===1?'gestión regresada':'gestiones regresadas'} ${destTx}`);
}
function regresarFiltro(){ regresar(rgLista().map(c=>c._id)); }
function regresarMarcados(){ regresar([...GS_SEL]); }
function toggleGsFiltros(){ const p=$('gsFiltros'), abrir=p.classList.contains('hidden'); p.classList.toggle('hidden',!abrir);
  $('btnGsFil').innerHTML = abrir ? '<span class="mas" aria-hidden="true">−</span> Ocultar filtros' : '<span class="mas" aria-hidden="true">+</span> Filtrar y exportar'; $('btnGsFil').setAttribute('aria-expanded',String(abrir)); gsIndicador(); }
// Los filtros que pueden quedar escondidos: agente, codificación y unas fechas distintas a las del mes elegido.
function gsIndicador(){
  const f=fechasGsMes(), n=['gsAg','gsTi'].filter(id=>$(id).value).length+($('gsD').value!==f[0]||$('gsH').value!==f[1]?1:0);
  $('gsFilAct').innerHTML = n && $('gsFiltros').classList.contains('hidden') ? `Hay ${n} filtro${n>1?'s':''} aplicado${n>1?'s':''} · <button type="button" class="enl" data-onclick="IOapp.limpiarGs()">Quitar filtros</button>` : '';
}
function limpiarGs(){ ['gsAg','gsTi'].forEach(id=>$(id).value=''); ponerGsMes(); pintarGestSup(); }
function pintarGestSup(){ gsIndicador(); if(pintarBuscados(20)) return;
  const l=gestSupLista(), tot=gestionesCuentan().length;
  const max=20;
  $('gsInfo').innerHTML = `${l.length.toLocaleString('es-CO')} gestiones${l.length!==tot?` (de ${tot.toLocaleString('es-CO')} en total)`:''}`
    + (l.length>max?` · Se muestran las últimas ${max}. Para ver todas usa <b>Exportar a Excel</b>.`:'');
  if(!l.length){ $('gsTabla').innerHTML='<div class="card vacio">No hay gestiones para mostrar.</div>'; return; }
  $('gsTabla').innerHTML=`<div class="tw"><table><thead><tr><th style="width:34px"><input type="checkbox" aria-label="Marcar todas las visibles" data-onclick="IOapp.marcarGsTodos(this.checked)"></th><th>Fecha</th><th>Hora</th><th>Documento</th><th>Paciente</th><th>${T.Ex}</th><th>Codificación</th><th>Agendas</th><th>Agente</th><th>Ver gestión</th></tr></thead><tbody>
    ${l.slice(0,max).map(c=>`<tr><td><input type="checkbox" class="gsSel" aria-label="Marcar ${esc(c.PACIDE)}" value="${esc(c._id)}" ${c._virtual?'disabled title="Gestión anterior de este registro: solo se puede regresar la actual"':GS_SEL.has(c._id)?'checked':''} data-onchange="IOapp.marcarGs(this)"></td><td class="nw">${verFecha(c._fg)}</td><td class="nw">${c._fg.slice(11,19)}</td><td class="nw">${esc(c.PACIDE)}</td><td>${esc(paciente(c))}</td><td>${esc(c.NOMBRE_EXAMEN)}</td><td><span class="tag ${S.efectivas.includes(c._tipi)?'v':''}">${esc(c._tipi)}</span></td><td>${c._citas||''}</td><td>${esc(nombreAgente(c._agente))}</td><td>${botonOjo(c)}</td></tr>`).join('')}
  </tbody></table></div>${l.length>max?`<div class="fila" style="margin-top:10px"><span class="muted">Mostrando las últimas ${max} de ${l.length.toLocaleString('es-CO')}.</span><button class="btn pri sm" data-onclick="IOapp.exportarGestionados()">Descargar todas (Excel)</button></div>`:''}`;
}
async function exportarGestionados(){
  const l=gestSupLista(); if(!l.length) return toast('No hay gestiones para exportar');
  try{ await API.excel(); }catch(e){ return toast(e.message); }
  const ws=XLSX.utils.json_to_sheet(l.map(c=>({'Fecha':verFecha(c._fg),'Hora':c._fg.slice(11,19),'Tipo documento':c.PACTID,'Documento':c.PACIDE,'Paciente':paciente(c),...(MOD.tel?{'Celular':c.CELULAR,'Teléfono fijo':c.FIJO}:{}),[T.fechaCita]:verFecha(c.FECHA_CITA),[lbl('CODIGO_EXAMEN')]:c.CODIGO_EXAMEN,[T.Ex]:c.NOMBRE_EXAMEN,'Especialidad':c.ESPNOM,'Médico':c.MEDNOM,'Entidad':c.NOMBRE_ENTIDAD,[T.Casos+' anteriores']:historial(c).length,'Codificación':c._tipi,'Agendas':c._citas||'','Observación':c._obs||'','Volver a llamar':c._rell&&c._rell.estado==='pendiente'?verFecha(c._rell.cuando,true):'','Gestiones anteriores':(c._prev||[]).map(p=>`${verFecha(p.fg,true)} ${p.tipi}: ${p.obs||''}`).join(' | '),'Agente':nombreAgente(c._agente)})));
  const wb=XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb,ws,'Gestionados'); XLSX.writeFile(wb,`Gestionados_${MOD.archivo}_${ahora().slice(0,10)}.xlsx`);
}

/* ---------- Tipificaciones ---------- */
function pintarTipis(){
  $('tipiLista').innerHTML = S.tipis.length? S.tipis.map((t,i)=>`<div class="tipi-row"><span>${esc(t)}</span><div class="fila">
    <label class="chk"><input type="checkbox" ${S.efectivas.includes(t)?'checked':''} data-onchange="IOapp.marcarEfectiva(${i},this.checked)"> Efectiva</label>
    <button class="btn sm" ${i===0?'disabled':''} aria-label="Subir ${esc(t)}" data-onclick="IOapp.moverTipi(${i},-1)">↑</button><button class="btn sm" ${i===S.tipis.length-1?'disabled':''} aria-label="Bajar ${esc(t)}" data-onclick="IOapp.moverTipi(${i},1)">↓</button>
    <button class="btn sm peligro" data-onclick="IOapp.borrarTipi(${i})">Quitar</button></div></div>`).join('') : `<p class="muted">No hay tipificaciones. Agrega al menos una.</p>`;
}
async function marcarEfectiva(i,on){ const t=S.tipis[i]; await cambiarTipi({accion:'efectiva',tipi:t,valor:on===true},on?`"${t}" cuenta como efectiva`:`"${t}" ya no cuenta como efectiva`); }
async function crearTipi(){
  const t=$('nuevaTipi').value.trim(); if(!t) return;
  if(await cambiarTipi({accion:'crear',tipi:t})) $('nuevaTipi').value='';
}
async function moverTipi(i,d){ await cambiarTipi({accion:'mover',tipi:S.tipis[i],pasos:d}); }
async function borrarTipi(i){
  const t=S.tipis[i];
  if(!await confirmar(`¿Quitar "${t}"? Las gestiones ya registradas la conservan.`,{titulo:'Quitar tipificación',ok:'Quitar',peligro:true})) return;
  await cambiarTipi({accion:'quitar',tipi:t},`"${t}" quitada`);
}

/* ---------- Plataforma ---------- */
// Devuelve true si cambió algo de lo que se pinta.
async function cargarEstado(){
  const desde = REV;
  let r = await API.estado(desde, EPOCA);
  if(r.parcial && (desde===null || r.vista!==VISTA || r.epoca!==EPOCA || r.desde>REV)) r = await API.estado(null);
  if(r.epoca===EPOCA && REV!==null && r.rev<REV) return false; // llegó después de una lectura más nueva
  const casos = r.parcial ? S.casos : {}, llegan = r.casos||[], borrados = r.borrados||[], docs = new Set(r.docs||[]);
  borrados.forEach(id=>{ delete casos[id]; });
  if(docs.size) Object.keys(casos).forEach(id=>{ if(docs.has(docDe(casos[id]))) delete casos[id]; });
  llegan.forEach(c=>{ casos[c._id]=c; });
  const esAsesor = r.vista==='asesor', ags = new Map(r.parcial && esAsesor ? S.agentes.map(a=>[a.id,a]) : []);
  (r.agentes||[]).forEach(a=>ags.set(a.id,a));
  const cfg = r.config||{tipis:[],efectivas:[]}, firma = JSON.stringify([cfg, r.cargas||0, r.candidatas||0, esAsesor?r.histCuenta:r.agentes]);
  const cambio = !r.parcial || llegan.length>0 || borrados.length>0 || docs.size>0 || firma!==FIRMA;
  VISTA=r.vista; REV=r.rev; EPOCA=r.epoca; FIRMA=firma;
  S={ agentes:[...ags.values()], candidatas:r.candidatas||[], tipis:cfg.tipis.slice(), efectivas:cfg.efectivas.slice(), casos, cargas:r.cargas||[], festivos:(r.parcial ? S.festivos : r.festivos)||[], histCuenta:r.histCuenta||[] };
  if(esAsesor) agenteActual=String(r.yo.id);
  const dif=new Date(String(r.ahora||'').replace(' ','T')).getTime()-Date.now();
  DESFASE = Math.abs(dif)>90000 ? dif : 0; // el reloj o la zona horaria de ese equipo no es la de Colombia
  return cambio;
}
// Las gestiones que cuentan: por registro y mes, la última (server/orlant-gestiones-mes.js). Son la actual y las anteriores que marca el
// servidor, a nombre de quien las hizo.
function gestionAnterior(c,g,id,ag){ return Object.assign({},c,{_id:id,_virtual:true,_estado:'gestionado',_agente:ag,_tipi:g.tipi,_obs:g.obs||'',_fg:g.fg,_citas:g.citas||0,_rell:null}); }
function gestionesCuentan(){ const out=[];
  for(const c of Object.values(S.casos)){ if(c._estado==='gestionado') out.push(c);
    (c._prev||[]).forEach((g,i)=>{ if(g.cuenta) out.push(gestionAnterior(c,g,c._id+'#'+i,g.ag)); }); }
  return out; }
// Las de la asesora. De un registro que ya no es de sus pacientes solo tiene la fecha, la codificación y las agendas.
function misGestiones(){ return Object.values(S.casos).filter(c=>c._agente===agenteActual&&c._estado==='gestionado')
  .concat(S.histCuenta.map((g,i)=>gestionAnterior(S.casos[g.id]||{},g,'h'+i,agenteActual))); }
// Los días de las gráficas por día (js/orlant-dias-habiles.js): «dias» son los del periodo; lo de un fin de semana o un festivo va en
// el siguiente día hábil, si es de los meses elegidos y no pasa de «hasta» ni de hoy.
function diasGrafica(l,dias,hasta,meses){ const hoy=ahora().slice(0,10);
  return diasHabilesGrafica(l.map(c=>c._fg.slice(0,10)),{desde:dias[0],hasta:dias[dias.length-1],tope:hasta&&hasta<hoy?hasta:hoy,festivos:S.festivos,meses:meses&&[...meses]}); }
async function refrescar(){
  try{ await cargarEstado(); return true; }
  catch(e){ if(e.status===403) API.sinAcceso(); else toast('No se pudo leer '+MOD.nombre+': '+e.message); return false; }
}
async function accion(fn,msg){ try{ return await fn(); }catch(e){ toast(msg+': '+e.message); return null; } }
function aplicarTextos(){
  ROOT.querySelectorAll('[data-t]').forEach(e=>{ const v=T[e.dataset.t]; if(v!=null) e.textContent=v; });
  ROOT.querySelectorAll('[data-ph]').forEach(e=>{ const v=T[e.dataset.ph]; if(v!=null) e.placeholder=v; });
}
async function iniciar(){
  await cargarEstado(); aplicarTextos();
  $('inaCargando').classList.add('hidden');
  $('vAgente').classList.toggle('hidden',VISTA!=='asesor'); $('vSupervisor').classList.toggle('hidden',VISTA==='asesor');
  if(VISTA==='asesor') abrirPanelAgente(); else tabSup('asignar',true);
}
// La subpestaña vuelve a verse (o se abre otra vez la ventana): al día y repintada con el ancho de ahora.
async function alMostrar(){
  if(VISTA===null) return;
  if(VISTA==='asesor'){ repintarAgente(); return revisarRellamadas(); }
  await refrescar();
  if(!$('modal').innerHTML && !$('dlg').innerHTML) pintarSup(supTab);
}
function marcarPestana(sel,t){
  ROOT.querySelectorAll(sel).forEach(b=>{ const on=b.dataset.t===t; b.classList.toggle('act',on); if(on) b.setAttribute('aria-current','true'); else b.removeAttribute('aria-current'); });
}
// Las ventanas de la app: el foco entra al abrirlas y vuelve al cerrarlas; Escape hace lo mismo que la X.
function pintarModal(h){
  const abierta=!!$('modal').innerHTML;
  if(!abierta && h) focoAntes=ROOT.activeElement||null;
  $('modal').innerHTML=h;
  const m=ROOT.querySelector('#modal .modal');
  if(m) m.focus();
  else if(focoAntes){ if(focoAntes.isConnected) focoAntes.focus(); focoAntes=null; }
}
// Teclado en la ventana que está encima: Escape hace lo mismo que su X y el tabulador no se sale de ella.
function tecla(e){
  const m=ROOT.querySelector('#dlg .modal')||ROOT.querySelector('#alertaRell .modal')||ROOT.querySelector('#modal .modal'); if(!m) return;
  if(e.key==='Escape'){ const x=m.querySelector('.x'); if(x){ e.stopPropagation(); x.click(); } return; }
  if(e.key!=='Tab') return;
  const l=[...m.querySelectorAll('button,input,select,textarea')].filter(x=>!x.disabled && x.offsetParent!==null), i=l.indexOf(ROOT.activeElement);
  if(!l.length || (e.shiftKey ? i>0 : i<l.length-1)) return;
  e.preventDefault(); l[e.shiftKey?l.length-1:0].focus();
}
function abrirArchivo(id){ $(id).click(); }
// La lista de un filtro abre hacia la izquierda si hacia la derecha se sale de la pantalla.
function ubicarListas(){
  const borde=ROOT.querySelector('.ina-app').getBoundingClientRect().right-8;
  ROOT.querySelectorAll('.ms-pan:not(.hidden)').forEach(p=>{ p.style.left=p.style.right=''; if(p.getBoundingClientRect().right>borde){ p.style.left='auto'; p.style.right='0'; } });
}
// Vuelve a pintar lo de la asesora sin mover el desplazamiento de su bandeja.
function repintarAgente(){
  const tw=ROOT.querySelector('#agTabla .tw'), y=tw?tw.scrollTop:0, x=tw?tw.scrollLeft:0;
  pintarBandeja(); pintarGestionados(); pintarRellamadas();
  const n=ROOT.querySelector('#agTabla .tw'); if(n){ n.scrollTop=y; n.scrollLeft=x; }
}
function pintarSup(t){
  if(t==='base') pintarBase(); if(t==='asignar') pintarAsignar(); if(t==='tipis') pintarTipis();
  if(t==='graficas'){ llenarSelects(); grMesIniciar(); pintarGrMes(); pintarGraficas(); }
  if(t==='gestionados'){ llenarSelects(); llenarGsMes(); llenarRg(); pintarGestSup(); actualizarRg(); }
}
// Lo que hicieron los demás mientras tanto: relee y repinta solo si algo cambió, sin tapar una ventana ni lo que se escribe.
async function ponerAlDia(){
  const t=supTab; let cambio=false;
  try{ cambio=await cargarEstado(); }catch(e){ return; }
  const a=ROOT.activeElement, escribe=!!a && /^(INPUT|SELECT|TEXTAREA)$/.test(a.tagName);
  if(cambio && supTab===t && !escribe && !$('modal').innerHTML && !$('dlg').innerHTML) pintarSup(t);
}
function avisoFaltan(faltan){ return faltan.length?`<div class="msg err">Columnas que no se encontraron en el archivo: ${faltan.map(esc).join(', ')}</div>`:''; }
// Lo que haría la carga, sin haber guardado nada: las cuentas y, debajo, por qué se rechaza cada grupo de filas.
function resumenCarga(R,nombre){
  const malas=[[R.sinNum,`sin documento (${MOD.claveHeader.toUpperCase()})`],[R.aparte,'que ya están en más de un registro, con los ceros de adelante y sin ellos'],[R.repetidas,R.repetidas===1?'repetida en el mismo archivo':'repetidas en el mismo archivo']].filter(x=>x[0]);
  return `<div class="msg warn"><b>Revisa antes de guardar.</b> Todavía no se ha guardado nada de «${esc(nombre)}» (${fmt(R.leidas)} ${R.leidas===1?'fila':'filas'}).</div>
    <div class="kpis k3 rev-kpis" role="group" aria-label="Resumen de la carga">${[['Registros nuevos',R.nuevos],['Ya existen',R.dup-R.repetidas],['Se rechazan',malas.reduce((s,x)=>s+x[0],0)]].map(([a,b])=>`<div class="kpi"><small>${a}</small><b>${fmt(b)}</b></div>`).join('')}</div>`
    + (malas.length?`<div class="msg err">Filas que no entran: ${malas.map(([n,t])=>`<b>${fmt(n)}</b> ${t}`).join(' · ')}.</div>`:'')
    + (R.dup-R.repetidas?`<div class="msg ok">Los que ya existen (${T.identico}) no cambian${R.conCeros?`. De ellos, <b>${fmt(R.conCeros)}</b> solo se ${R.conCeros===1?'diferencia':'diferencian'} en los ceros de adelante`:''}.</div>`:'')
    + (R.sinFecha?`<div class="msg warn"><b>${fmt(R.sinFecha)}</b> de los nuevos no ${R.sinFecha===1?'trae':'traen'} una fecha válida (${esc(T.fechaCita.toLowerCase())}).</div>`:'');
}
function cancelarCarga(){ cargaPendiente=null; $('cargaMsg').innerHTML='<div class="msg warn">No se guardó nada.</div>'; }
async function guardarCarga(){
  const p=cargaPendiente; if(!p||!p.firma) return; cargaPendiente=null; // un doble clic no la guarda dos veces
  const box=$('cargaMsg'), decir=(tono,h)=>{ box.innerHTML=`<div class="msg ${tono}">${h}</div>`; };
  decir('warn',`Guardando ${fmt(p.datos.length)} filas de ${esc(p.nombre)}…`);
  let R; try{ R=await API.cargar(p.nombre,p.cols,p.datos,p.firma); }catch(e){ return decir('err',`No se guardó nada: ${esc(e.message)}`); }
  await refrescar(); pintarBase();
  box.innerHTML = `<div class="msg ok">Se cargaron <b>${fmt(R.nuevos)}</b> registros nuevos.</div>`
    + (R.conHist?`<div class="msg ok"><b>${fmt(R.conHist)}</b> pacientes ya tenían ${T.casos} en bases anteriores. Entraron normal y el asesor verá su histórico.</div>`:'')
    + (R.dup?`<div class="msg warn">No se cargaron <b>${fmt(R.dup)}</b> registros porque ya existen idénticos (${T.identico}).</div>`:'')
    + (R.sinNum?`<div class="msg warn"><b>${fmt(R.sinNum)}</b> filas se omitieron porque no tienen documento (${MOD.claveHeader.toUpperCase()}).</div>`:'')
    + (R.sinFecha?`<div class="msg warn"><b>${fmt(R.sinFecha)}</b> registros entraron sin una fecha válida (${esc(T.fechaCita.toLowerCase())}).</div>`:'')
    + (R.aparte?`<div class="msg err"><b>${fmt(R.aparte)}</b> filas quedaron aparte: ese registro ya está más de una vez en la base, con los ceros de adelante y sin ellos. No se cambió ninguno.</div>`:'')
    + avisoFaltan(p.faltan);
}
function filtrosApi(){
  const f={citD:F.citD,citH:F.citH,solD:F.solD,solH:F.solH};
  Object.keys(MS_CAMPO).forEach(k=>{ f[k]=F[k]?[...F[k]]:null; });
  return f;
}
function cambiarRgTi(){ RG.esp=null; RG.ex=null; actualizarRg(); }
// «Mes» arranca en el mes actual y llena las fechas «Desde» y «Hasta».
function llenarGsMes(){
  const sel=$('gsMes'), act=ahora().slice(0,7), v=gsMesListo?sel.value:act, ms=new Set([act]);
  gestionesCuentan().forEach(c=>ms.add(c._fg.slice(0,7)));
  if(v) ms.add(v);
  sel.innerHTML=[...ms].sort().reverse().map(m=>`<option value="${m}">${mesLargo(m)}</option>`).join('')+'<option value="">Todos los meses</option>';
  sel.value=v;
  if(!gsMesListo){ gsMesListo=true; ponerGsMes(); }
}
function fechasGsMes(){ const m=$('gsMes').value; return m?[m+'-01',coFinMes(m)]:['','']; }
function ponerGsMes(){ [$('gsD').value,$('gsH').value]=fechasGsMes(); }
function elegirGsMes(){ ponerGsMes(); pintarGestSup(); }
// Con algo escrito en el buscador, la lista muestra los casos en CUALQUIER bandeja y de cualquier fecha (primero el registro o el
// documento exacto), dónde está cada uno y el botón para regresarlo a disponibles.
function buscadosSup(){
  const q=normHeader($('gsQ').value); if(!q) return null;
  const parecido=c=>{ const d=normHeader(c.PACIDE); return c._id===q||d===q?3:d.startsWith(q)?2:(d+' '+normHeader(paciente(c))).includes(q)?1:0; };
  return Object.values(S.casos).map(c=>[parecido(c),c]).filter(x=>x[0]).sort((a,b)=>b[0]-a[0]).map(x=>x[1]);
}
function bandejaDe(c){
  const de=c._agente?' · '+nombreAgente(c._agente):'';
  if(c._estado==='gestionado') return (c._rell&&c._rell.estado==='pendiente'?'Volver a llamar':'Gestionado')+de;
  return c._agente?'Pendiente'+de:'Sin asignar';
}
function pintarBuscados(max){
  const l=buscadosSup(); $('gsQx').classList.toggle('hidden',!l); if(!l) return false;
  const q=$('gsQ').value.trim(), n=l.length;
  $('gsInfo').textContent=n?`${fmt(n)} ${n===1?'caso':'casos'} con «${q}» en todas las bandejas${n>max?`. Se muestran ${max}: escribe algo más para acotar`:''}`:'';
  if(!n){ $('gsTabla').innerHTML='<div class="card vacio">No hay ningún caso con ese documento, nombre o número de registro. Revisa que esté bien escrito.</div>'; return true; }
  $('gsTabla').innerHTML=`<div class="tw"><table><thead><tr><th>N.º de registro</th><th>Dónde está</th><th>Regresar</th><th>Documento</th><th>Paciente</th><th>${T.Ex}</th><th>Última codificación</th><th>Ver gestión</th></tr></thead><tbody>
    ${l.slice(0,max).map(c=>{ const g=gestionesDe(c).pop(); return `<tr><td class="nw"><b>${esc(c._id)}</b></td><td><span class="tag">${esc(bandejaDe(c))}</span></td>
      <td>${c._estado==='gestionado'||c._agente?`<button type="button" class="btn sm" aria-label="Regresar a disponibles el registro ${esc(c._id)}" data-onclick="IOapp.regresarUno('${esc(c._id)}')">Regresar a disponibles</button>`:'<span class="muted">Ya está disponible</span>'}</td>
      <td class="nw">${esc(c.PACIDE)}</td><td>${esc(paciente(c))}</td><td>${esc(c.NOMBRE_EXAMEN)}</td><td>${g?`<span class="tag ${S.efectivas.includes(g.tipi)?'v':''}">${esc(g.tipi)}</span> <small class="muted">${verFecha(g.fg)}</small>`:'<span class="muted">—</span>'}</td><td>${botonOjo(c)}</td></tr>`; }).join('')}
  </tbody></table></div>`;
  return true;
}
function limpiarBusqueda(){ $('gsQ').value=''; pintarGestSup(); $('gsQ').focus(); }
// Lo mismo que «Regresar marcados» (gestionado) o «Devolver» (pendiente de una asesora), para ese caso.
async function regresarUno(id){
  const c=S.casos[id]; if(!c) return;
  const pend=c._estado==='pendiente', cual=`El registro ${c._id} (${paciente(c)})`;
  if(!await confirmar(pend?`${cual} está pendiente en la bandeja de ${nombreAgente(c._agente)}. ¿Devolverlo a disponibles?`:`${cual} vuelve a disponibles, sin asignar. Su codificación actual pasa al historial y queda otra vez por gestionar. ¿Continuar?`,{titulo:'Regresar a disponibles',ok:'Regresar'})) return;
  const r=await accion(()=>pend?API.devolver(c._agente,[c._id]):API.regresar([c._id],null),'No se pudo regresar');
  await refrescar(); GS_SEL.delete(c._id); llenarRg(); pintarGestSup(); actualizarRg();
  if(r) toast((pend?r.devueltos:r.regresados)?`El registro ${c._id} ya está en disponibles`:'Ese caso ya había cambiado: mira dónde está ahora');
}
// «Ver gestión»: todas las gestiones de ese registro, de la primera a la última.
function gestionesDe(c){ return seguimiento(c).filter(g=>!g.reg); }
function botonOjo(c){
  const n=gestionesDe(c).length; if(!n) return '';
  return `<button type="button" class="btn sm" title="Ver gestión" aria-label="Ver gestión del registro ${esc(c._id)} (${n} ${n===1?'gestión':'gestiones'})" data-onclick="IOapp.verGestion('${esc(c._id)}')"><svg class="ico" aria-hidden="true" focusable="false"><use href="img/iconos/lucide.svg?v=2#i-eye"></use></svg>${n}</button>`;
}
function verGestion(id){
  const c=S.casos[id]; if(!c) return;
  const g=gestionesDe(c);
  pintarModal(`<div class="modal-bg" data-onclick="if(event.target===this)IOapp.cerrarModal()"><div class="modal" role="dialog" aria-modal="true" aria-labelledby="modalT" tabindex="-1">
    <header><h3 id="modalT">Historial del registro ${esc(c._id)} · ${esc(paciente(c))}</h3><button class="x" aria-label="Cerrar" data-onclick="IOapp.cerrarModal()">×</button></header>
    <div class="bd"><p class="fila" style="margin:0 0 12px"><b>${fmt(g.length)} ${g.length===1?'gestión':'gestiones'}</b>${conteo(g,x=>x.tipi).map(([t,n])=>`<span class="tag ${S.efectivas.includes(t)?'v':''}">${n} × ${esc(t)}</span>`).join('')}</p>
      <div class="tw"><table><thead><tr><th>#</th><th>Fecha</th><th>Hora</th><th>Agente</th><th>Codificación</th><th>Agendas</th><th>Observación</th></tr></thead><tbody>
      ${g.map((x,i)=>`<tr><td>${i+1}</td><td class="nw">${verFecha(x.fg)}</td><td class="nw">${esc(String(x.fg||'').slice(11,19))}</td><td>${esc(nombreAgente(x.ag))}</td><td><span class="tag ${S.efectivas.includes(x.tipi)?'v':''}">${esc(x.tipi)}</span></td><td>${x.citas||''}</td><td>${esc(x.obs||'')}${x.rell?` <small class="muted">· volver a llamar el ${verFecha(x.rell,true)}</small>`:''}</td></tr>`).join('')}
      </tbody></table></div></div>
    <footer><button class="btn" data-onclick="IOapp.cerrarModal()">Cerrar</button></footer>
  </div></div>`);
}
function verFilaExamen(i){
  const f=$('exd'+i), abrir=f.classList.contains('hidden'); f.classList.toggle('hidden',!abrir);
  const b=$('exb'+i); if(b) b.setAttribute('aria-expanded',String(abrir));
}
async function cambiarTipi(cuerpo,msg){
  const r=await accion(()=>API.tipificacion(cuerpo),'No se guardó');
  await refrescar(); pintarTipis(); if(r&&msg) toast(msg); return r;
}
function silenciar(){ clearInterval(sonando); document.title=TITULO; }
function apagar(){ silenciar(); clearInterval(reloj); agenteActual=null; S={ agentes:[], candidatas:[], tipis:[], efectivas:[], casos:{}, cargas:[], festivos:[], histCuenta:[] }; IDX_DOC=null; GS_ACTUAL=[]; }

/* ---------- Eventos de carga ---------- */
const drop=$('drop');
['dragenter','dragover'].forEach(e=>drop.addEventListener(e,ev=>{ev.preventDefault();drop.classList.add('on');}));
['dragleave','drop'].forEach(e=>drop.addEventListener(e,ev=>{ev.preventDefault();drop.classList.remove('on');}));
drop.addEventListener('drop',ev=>{ const f=ev.dataTransfer.files[0]; if(f) procesarCarga(f); });
$('archivo').addEventListener('change',e=>{ const f=e.target.files[0]; if(f) procesarCarga(f); e.target.value=''; });

const IOapp = { isoLocal, ahora, aFecha, verFecha, verValor, normClave, normHeader, nombreAgente, cerrarModal, dialogo, abrirPanelAgente, tabAgente, coMF, coMFReset, coMFOpciones, coMFTexto, coMFCorto, coMFPintar, coMFToggle, coMFCerrar, coMFSolo, coMFTodos, coMFMarcar, coFinMes, coDiasPeriodo, indiceDocs, historial, seguimiento, historialHTML, badgeHist, porCompletar, misPendientes, pintarBandeja, pendientesDoc, etiquetaDueno, abrirCodificar, otroAsesorHTML, abrirCodificarUna, pideCitas, esVolver, cambioTipi, guardarCodificacion, misRell, pintarRellamadas, pitar, revisarRellamadas, pintarGestionados, tabSup, pintarBase, leerArchivo, procesarCarga, casosDeCarga, pedirBorrarCarga, borrarCarga, contar, pintarAsignar, togglePend, pendDe, selDe, pintarPendTodos, selUno, selCantidad, selTodos, devolverSel, pasarSel, crearAgente, selAgente, disponibles, filtrar, opciones, msHTML, toggleMs, filtrarMs, msTodos, msNormalizar, msTexto, msRefrescarTexto, marcarMs, cerrarMs, todoMs, setF, actualizarConteo, limpiarFiltros, pintarPanelAsig, asignar, avisoCantidad, aceptarExistentes, ejecutarAsignacion, eliminarAgente, barraH, barraV, kpiH, tipShow, llenarSelects, limpiarGr, grVerMas, grGran, diasPeriodoGr, grMesesOpciones, grMesIniciar, grMesTexto, pintarGrMes, grMesToggle, grMesCerrar, grMesMarcar, grMesSolo, grMesTodos, grFechaCambio, gestFiltradas, diasHabiles, escala, corta, leyenda, colTipi, hbarSVG, donaSVG, agrupar, lineaSVG, colSVG, verExamenesTipi, pintarGraficas, gestSupLista, llenarRg, rgBase, rgOpciones, rgLista, rgTexto, rgMsHTML, pintarRgFiltros, rgToggle, rgCerrar, rgFiltrar, rgTodosDe, rgMarcar, rgTodo, rgResumen, actualizarRg, marcarGs, marcarGsTodos, regresar, regresarFiltro, regresarMarcados, toggleGsFiltros, gsIndicador, limpiarGs, pintarGestSup, exportarGestionados, pintarTipis, marcarEfectiva, crearTipi, moverTipi, borrarTipi, cargarEstado, gestionAnterior, gestionesCuentan, misGestiones, diasGrafica, refrescar, accion, aplicarTextos, iniciar, alMostrar, marcarPestana, pintarModal, tecla, abrirArchivo, ubicarListas, repintarAgente, pintarSup, ponerAlDia, avisoFaltan, resumenCarga, cancelarCarga, guardarCarga, filtrosApi, cambiarRgTi, llenarGsMes, fechasGsMes, ponerGsMes, elegirGsMes, buscadosSup, bandejaDe, pintarBuscados, limpiarBusqueda, regresarUno, gestionesDe, botonOjo, verGestion, verFilaExamen, cambiarTipi, silenciar, apagar };
const activar = function(){ if (typeof window !== 'undefined') window.IOapp = IOapp; };
activar();
return { iniciar: iniciar, activar: activar, alMostrar: alMostrar, silenciar: silenciar, apagar: apagar, vista: function(){ return VISTA; } };
}

if (typeof module !== 'undefined' && module.exports) module.exports = { INAORD_MARKUP: INAORD_MARKUP, inaordCrearApp: inaordCrearApp };
