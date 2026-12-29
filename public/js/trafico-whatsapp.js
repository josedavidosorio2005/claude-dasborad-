// trafico-whatsapp.js — InConexion Platform. Fase 50; interfaz reescrita en
// la Fase 68 (Pedido 5, Edwin 23/09) para igualar Trafico de Llamadas.
//
// Panel "Tráfico de WhatsApp" del dashboard de ORLANT (tipo de panel
// 'trafico_whatsapp_combo', dashboard-config-seed.js) + pantalla de carga en
// el admin. Desde la Fase 68 reusa TAL CUAL la misma interfaz/controles/
// tipos de grafica que Trafico de Llamadas (trafico.js): desplegable de
// linea (aqui, cola) + comparador, filtros de fecha, sub-pestanas Resumen/
// Abandono/AHT/ASA-ATA/SL 20s, exportar Excel/PDF -- las funciones de
// DIBUJO (_traficoDibujarKpis/_traficoDibujarResumenChart/_traficoDibujarAbandono/
// _traficoDibujarAht/_traficoDibujarAsaAta/_traficoDibujarSL, trafico.js) son
// las MISMAS para los dos canales, nunca copiadas. La UNICA diferencia real
// de fondo es el grano del dato: aqui cada fila es una COLA por un PERIODO
// completo (fechaInicio..fechaFin), no un dia -- por eso no hay
// granularidad diaria (traficoWppAgregarPorPeriodo, trafico-whatsapp-
// logic.js, agrupa por mes/año en vez de sumar dias) y las graficas de
// tendencia muestran un punto por PERIODO cargado (hoy, uno solo: agosto).
// Fase 250: con la base DIARIA de Wolkvox (Fase 116: cada fila = una cola por
// un dia) tambien hay granularidad "Dia" (traficoWppGranularidades).

// Descarga autenticada de la plantilla (GET requiere el header Authorization
// via JWT, asi que un <a href> plano no sirve -- mismo patron de blob+URL
// temporal que cualquier descarga autenticada de este tipo en un SPA).
async function descargarPlantillaTraficoWpp(){
  var res;
  try{
    res = await fetch(API_BASE + '/calidad/trafico/whatsapp/plantilla', { headers: apiHeaders(false) });
  }catch(e){ showToast('No se pudo conectar con el servidor.'); return; }
  if(!res.ok){
    var data = null; try{ data = await res.json(); }catch(e){}
    showToast((data && data.error) || 'No se pudo descargar la plantilla.');
    return;
  }
  var blob = await res.blob();
  var url = URL.createObjectURL(blob);
  var a = document.createElement('a');
  a.href = url; a.download = 'PLANTILLA_TRAFICO_WHATSAPP_INCONEXION_VACIA.xlsx';
  document.body.appendChild(a); a.click(); document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

var _traficoWpp = {}; // cache por campana: { filas: [...] } (GET /calidad/trafico/whatsapp)
var _traficoWppEstado = {}; // estado de filtros actual por campana (mismo patron que _traficoEstado, trafico.js)
var _traficoWppAgregadoActual = {}; // ultimo agregado calculado por campana (para exportar)
var _traficoWppSubtabActivo = {}; // por campana -> key de subtab activa
// Fase 120: Wolkvox nunca entrega AHT de WhatsApp (confirmado contra los
// archivos reales de ago-sep/2026 -- columna AHT siempre "----", 0 filas
// numericas de 258) -- el panel (p.mostrarAht, dashboard-config-seed.js /
// migracion dashboards_config_orlant_whatsapp_sin_aht_v1 en server/db.js)
// puede desactivarlo por campana. Default true (si el campo no viene, ej.
// un cliente nuevo sin ese ajuste, o Trafico de Llamadas que no usa este
// archivo) para no romper nada que no se haya migrado explicitamente.
var _traficoWppMostrarAht = {};
// Fase 126 (pedido de Edwin): el nivel de servicio a 5 minutos sigue sin
// dato real (Wolkvox no manda SERVICE_LEVEL_5MIN todavia) -- mismo patron
// EXACTO que _traficoWppMostrarAht de arriba (p.mostrarSL5min,
// dashboard-config-seed.js / migracion dashboards_config_orlant_whatsapp_sin_sl5min_v1
// en server/db.js). Con esto en false, la pestana se ve exactamente como
// si WhatsApp solo hubiera tenido SIEMPRE el SL a 20s (nunca un hueco/
// aviso) -- el calculo de 5 min NO se borra, solo se deja de pintar; basta
// con mostrarSL5min:true (o la columna llega) para que vuelva a verse sin
// tocar codigo.
var _traficoWppMostrarSL5min = {};
// Fase 86 (tema 3): mismo patron que _traficoMesSincronizado (trafico.js).
var _traficoWppMesSincronizado = {};
var _traficoWppSinDatosMesGlobal = {};

// Fase 94 (tema C, Edwin vio el aviso viejo y no lo entendio): el CALCULO
// no cambia (el dato de verdad sigue faltando) -- solo el TEXTO, en 2
// niveles. `principal` lo ve cualquiera que mire el dashboard; `detalle`
// (como cargar el dato) solo lo ve quien PUEDE cargar datos (permiso
// cargarDatos o admin, canLoadData() en ui-core.js). Nivel de modulo (no
// dentro de una funcion) para poder reusarlo tal cual en el aviso de la
// tarjeta/grafica (trafico.js, via _traficoWppRenderPanel) Y en Exportar
// (_traficoWppDatosExport, mas abajo en este archivo).
var TRAFICO_WPP_SIN_DATO_5MIN_MSG = {
  principal: 'Nivel de servicio a 5 minutos: aún no hay datos para este período.',
  detalle: 'Para verlo, carga el reporte de WhatsApp con la columna SERVICE_LEVEL_5MIN (umbral de 300 s en Wolkvox).',
};
// Texto plano (Exportar: Excel/PDF no tienen "letra chica" HTML) -- incluye
// el detalle solo si quien exporta puede cargar datos, mismo criterio que
// el aviso de la tarjeta/grafica.
function _traficoWppMensajeSinDatoSL5Texto(){
  var msg = TRAFICO_WPP_SIN_DATO_5MIN_MSG;
  var puedeVerDetalle = typeof canLoadData === 'function' && canLoadData();
  return msg.principal + (puedeVerDetalle ? ' ' + msg.detalle : '');
}

// ASA/ATA/AHT de WhatsApp pueden ser bastante mayores que en voz (un chat
// puede quedar horas sin responder antes de que se marque abandonado, a
// diferencia de una llamada) -- se formatea con horas cuando aplica, no solo
// mm:ss, para que "82800" se lea "23:00:00" y no un numero de minutos gigante.
// Se pasa como `fmtTiempo` a _traficoDibujarAht/_traficoDibujarAsaAta
// (trafico.js) en vez de dejarles su formateador mm:ss por defecto.
function _traficoWppFmtTiempo(v) {
  if (v === null || v === undefined) return '—';
  var total = Math.round(v);
  var h = Math.floor(total / 3600), m = Math.floor((total % 3600) / 60), s = total % 60;
  var pad2 = function (n) { return (n < 10 ? '0' : '') + n; };
  return h > 0 ? (h + ':' + pad2(m) + ':' + pad2(s)) : (m + ':' + pad2(s));
}

async function _traficoWppCargarDatos(campana) {
  if (_traficoWpp[campana]) return _traficoWpp[campana];
  var filas = [];
  try { filas = await apiRequest('GET', '/calidad/trafico/whatsapp?campana=' + encodeURIComponent(campana)) || []; }
  catch (e) { return { filas: [], error: true }; } // 09/12: un fallo no se guarda como «sin datos»
  _traficoWpp[campana] = { filas: filas };
  return _traficoWpp[campana];
}

// Prefijo propio (distinto de TV_URL_PREFIJO en trafico.js) para que los
// filtros de Llamadas y de WhatsApp puedan vivir en la URL al mismo tiempo
// sin pisarse -- las dos pestañas del mismo dashboard de ORLANT comparten
// la misma campana ('ORLANT'), asi que sin un prefijo propio los ?tv_...
// de un canal se leerian/sobreescribirian con los del otro.
var TVW_URL_PREFIJO = 'tvw_';

function _traficoWppEstadoDesdeURL(){
  var params = new URLSearchParams(window.location.search);
  var skillsParam = params.get(TVW_URL_PREFIJO+'skills');
  return {
    skills: skillsParam ? skillsParam.split(',').filter(Boolean) : null,
    desde: params.get(TVW_URL_PREFIJO+'desde') || '',
    hasta: params.get(TVW_URL_PREFIJO+'hasta') || '',
    // Sin 'dia': WhatsApp no tiene granularidad diaria (cada fila ya es un
    // PERIODO completo) -- el desplegable de Granularidad de este panel
    // nunca ofrece esa opcion (ver _traficoWppRenderPanel).
    granularidad: params.get(TVW_URL_PREFIJO+'gran') || 'mes',
    combinar: params.get(TVW_URL_PREFIJO+'modo') !== 'separado',
  };
}
function _traficoWppGuardarEstadoURL(estado){
  var params = new URLSearchParams(window.location.search);
  if(estado.skills && estado.skills.length) params.set(TVW_URL_PREFIJO+'skills', estado.skills.join(','));
  else params.delete(TVW_URL_PREFIJO+'skills');
  if(estado.desde) params.set(TVW_URL_PREFIJO+'desde', estado.desde); else params.delete(TVW_URL_PREFIJO+'desde');
  if(estado.hasta) params.set(TVW_URL_PREFIJO+'hasta', estado.hasta); else params.delete(TVW_URL_PREFIJO+'hasta');
  params.set(TVW_URL_PREFIJO+'gran', estado.granularidad);
  params.set(TVW_URL_PREFIJO+'modo', estado.combinar ? 'combinado' : 'separado');
  var qs = params.toString();
  var url = window.location.pathname + (qs ? '?'+qs : '');
  window.history.replaceState(null, '', url);
}

// Fase 166 (visto en produccion en la Fase 165): si al mes elegido (o a la
// campana) le falta el Flujo de WhatsApp, el panel decia "sin datos" y
// escondia TODAS sus sub-pestanas -- tambien "Nivel de Servicio", aunque los
// tiempos de ese mes si estuvieran cargados (tienen su propia carga). Para
// las campanas con esa vista (wppTiemposUsa), se deja el mismo aviso y,
// debajo, solo la sub-pestana "Nivel de Servicio" con sus botones Excel/PDF.
// Devuelve false si la campana no usa esa vista (el llamador sigue igual).
function _traficoWppSoloNivelServicio(host, i, campana, avisoHtml) {
  if (typeof wppTiemposUsa !== 'function' || !wppTiemposUsa(campana)) return false;
  _traficoWppSubtabActivo[campana] = 'sl';
  host.innerHTML = '<div class="aurora-card"><div class="aurora-card-title">Tráfico de WhatsApp (Wolkvox)</div>' + avisoHtml +
    '<div class="trafico-filtros" style="display:flex;justify-content:flex-end;margin:10px 0 12px">' +
      '<span style="display:flex;gap:6px">' +
        '<button class="btn-sm" data-onclick="_traficoWppExportExcel('+i+')">Excel</button>' +
        '<button class="btn-sm" data-onclick="_traficoWppExportPrint('+i+')">PDF</button>' +
      '</span>' +
    '</div>' +
    '<div class="gd-subtabs" id="tww-subtabs-'+i+'">' +
      _traficoSubtabsNavHTML('tww', i, 'sl', '_traficoWppSwitchSubtab', 'trafwppsub', TRAFICO_WPP_SUBTABS.filter(function(s){ return s.key === 'sl'; })) +
    '</div>' +
    '<div id="tww-content-'+i+'"></div>' +
  '</div>';
  host.dataset.campana = campana;
  _traficoWppRenderSubtabContent(i);
  return true;
}

async function _traficoWppRenderPanel(p, i) {
  var campana = p.campana;
  // Fase 120: solo `false` explicito apaga el AHT -- cualquier otro valor
  // (true, undefined en una instalacion vieja) lo deja encendido.
  _traficoWppMostrarAht[campana] = (p.mostrarAht !== false);
  _traficoWppMostrarSL5min[campana] = (p.mostrarSL5min !== false);
  var host = document.getElementById('gd-p' + i);
  if (!host) return;
  host.innerHTML = '<div class="aurora-card"><div class="aurora-card-title">Tráfico de WhatsApp (Wolkvox)</div>' +
    '<div style="text-align:center;color:var(--c-text-muted);padding:20px 8px">Cargando…</div></div>';

  var datosCampana = await _traficoWppCargarDatos(campana);
  if (datosCampana.error) { gdMostrarErrorCarga(i, 'Tráfico de WhatsApp (Wolkvox)'); return; } // 09/12
  if (!datosCampana.filas.length) {
    var avisoSinFlujo = avisoPendienteHtml('Flujo de WhatsApp', 'Sin datos de Flujo de WhatsApp cargados todavía.'); // Fase 296
    if (_traficoWppSoloNivelServicio(host, i, campana, avisoSinFlujo)) return;
    host.innerHTML = '<div class="aurora-card"><div class="aurora-card-title">Tráfico de WhatsApp (Wolkvox)</div>' +
      avisoPendienteHtml('Tráfico de WhatsApp', 'Sin datos cargados todavía. Un usuario con permiso de administrador debe subir el archivo de Tráfico de WhatsApp desde "Cargar Datos".') + '</div>'; // Fase 296
    return;
  }

  var colas = [];
  var vistoCola = {};
  datosCampana.filas.forEach(function(f){ if(!vistoCola[f.colaWhatsapp]){ vistoCola[f.colaWhatsapp]=true; colas.push(f.colaWhatsapp); } });
  colas.sort();

  // Mismo criterio que Llamadas (traficoVentana12Meses, trafico-logic.js):
  // por defecto, los ultimos 12 meses CALENDARIO con datos -- aqui sobre
  // fechaInicio de cada periodo cargado, no sobre un dia individual.
  // minDisp = primer FECHA INICIO cargado; maxDisp = ultimo FECHA FIN
  // cargado (nunca fechaInicio para el limite "Hasta" -- un periodo tipico
  // dura casi un mes entero, asi que tomar fechaInicio como "Hasta" dejaba
  // el filtro por defecto mostrando "01/08" a "01/08" en vez de "01/08" a
  // "31/08").
  var fechasIniDisp = datosCampana.filas.map(function(f){ return f.fechaInicio; }).sort();
  var fechasFinDisp = datosCampana.filas.map(function(f){ return f.fechaFin; }).sort();
  var minDisp = fechasIniDisp[0], maxDisp = fechasFinDisp[fechasFinDisp.length-1];
  // Fase 86 (tema 2): una fila vieja con fecha futura ya en la base nunca
  // debe arrastrar la ventana por defecto (ver trafico.js).
  if(typeof fechaLimitesRecortar === 'function') maxDisp = fechaLimitesRecortar(maxDisp);

  // Fase 86 (tema 3) + Fase 144 (A1): mismo patron y misma decision pura que
  // trafico.js (traficoDecidirRango, trafico-logic.js) -- el rango del mes
  // elegido se mantiene en todos los dibujos siguientes. Un periodo "tiene
  // datos" de ese mes si SE SOLAPA con el, no solo si empieza justo ese dia 1
  // (mismo criterio que traficoWppFiltrarFilas).
  // Fase 207: igual que Trafico de Llamadas (Fase 203) -- el rango arranca
  // con los meses de MESES (Todos = todo lo cargado). Un periodo "tiene
  // datos" de un mes si SE SOLAPA con el (criterio de traficoWppFiltrarFilas).
  var mesesTWpp = gdMesesTarjetasActual();
  var decision = traficoDecidirRango({
    meses: mesesTWpp,
    todos: !_gdMeses().length,
    mesSincronizado: _traficoWppMesSincronizado[campana],
    estadoPrevio: _traficoWppEstado[campana] || null,
    sinDatosPrevio: _traficoWppSinDatosMesGlobal[campana],
    estadoURL: _traficoWppEstadoDesdeURL(),
    minDisp: minDisp,
    maxDisp: maxDisp,
    tieneDatosMes: mesesTWpp.some(function(m){ var ini = m + '-01', fin = traficoFinDeMes(m); return datosCampana.filas.some(function(f){ return f.fechaInicio <= fin && f.fechaFin >= ini; }); }),
  });
  var estado = decision.estado;
  // Fase 250: 'Dia' solo si la base de esta campana trae el dia en cada fila.
  var granOpc = traficoWppGranularidades(datosCampana.filas);
  if(granOpc.indexOf(estado.granularidad) === -1) estado.granularidad = 'mes';
  if(decision.sincronizar) _traficoWppMesSincronizado[campana] = decision.clave;
  _traficoWppSinDatosMesGlobal[campana] = decision.sinDatosMes;
  _traficoWppEstado[campana] = estado;
  if(decision.sinDatosMes){
    // Se limpia el agregado cacheado: asi Exportar (_traficoWppDatosExport)
    // queda consistente con lo que se ve en pantalla (ver trafico.js).
    _traficoWppAgregadoActual[campana] = [];
    var avisoMes = _gdAvisoSinDatosMesHtml('Tráfico de WhatsApp', mesesTWpp[mesesTWpp.length - 1], maxDisp.slice(0,7));
    if (_traficoWppSoloNivelServicio(host, i, campana, avisoMes)) return;
    host.innerHTML = '<div class="aurora-card"><div class="aurora-card-title">Tráfico de WhatsApp (Wolkvox)</div>'+
      avisoMes + '</div>';
    host.dataset.campana = campana;
    return;
  }
  // Fase 77: ya NO se sustituye en silencio un rango sin datos por el rango
  // por defecto -- ver el comentario equivalente en trafico.js
  // (_traficoRenderPanel) para el bug real que esto corregia (Septiembre
  // mostrando datos de Agosto en produccion).
  if(!estado.skills) estado.skills = colas.slice();
  else estado.skills = estado.skills.filter(function(s){ return colas.indexOf(s)!==-1; });
  if(!estado.skills.length) estado.skills = colas.slice();
  _traficoWppEstado[campana] = estado;

  var GRAN_LABEL = { dia:'Día', mes:'Mes', anio:'Año' }; // Fase 250: 'Dia' igual que Llamadas
  var subActivo = _traficoWppSubtabActivo[campana] || 'resumen';
  // Fase 120: si quedo guardado 'aht' de antes de apagarlo (URL vieja
  // compartida, o estado en memoria de una sesion anterior), cae a Resumen
  // en vez de intentar mostrar una sub-pestana que ya no existe en el nav.
  if (subActivo === 'aht' && !_traficoWppMostrarAht[campana]) {
    subActivo = 'resumen';
    _traficoWppSubtabActivo[campana] = 'resumen';
  }
  var subtabsWpp = _traficoWppMostrarAht[campana] ? TRAFICO_WPP_SUBTABS : TRAFICO_WPP_SUBTABS.filter(function(s){ return s.key !== 'aht'; });
  subtabsWpp = _traficoSubtabsConOcupacion(campana, subtabsWpp); // Edwin, 07/12/2026: «Ocupación» al lado de «Flujo de WhatsApp» (ORLANT)
  host.innerHTML =
    '<div class="aurora-card">' +
      '<div class="aurora-card-title">Tráfico de WhatsApp (Wolkvox)</div>' +
      '<p class="trafico-rango" id="tww-rango-'+i+'">'+esc(traficoRangoTexto(estado.desde, estado.hasta))+'</p>' +
      avisoPendienteMesesHtml('el tráfico de WhatsApp', fechasFinDisp[fechasFinDisp.length-1], fechaLimitesHoyColombia()) + // Fase 296
      '<div class="trafico-filtros" style="display:flex;flex-wrap:wrap;gap:14px;align-items:flex-end;margin-bottom:12px">' +
        '<span id="tww-f-skillbar-'+i+'">'+_traficoFiltroLineaHTML('tww', i, colas, estado.skills, 'Cola', 'colas')+'</span>' +
        '<div><label for="tww-f-desde-'+i+'" style="display:block;font-size:var(--fs-note);color:var(--c-text-muted);margin-bottom:3px">Desde</label><input type="date" id="tww-f-desde-'+i+'" value="'+esc(estado.desde)+'"></div>' +
        '<div><label for="tww-f-hasta-'+i+'" style="display:block;font-size:var(--fs-note);color:var(--c-text-muted);margin-bottom:3px">Hasta</label><input type="date" id="tww-f-hasta-'+i+'" value="'+esc(estado.hasta)+'"></div>' +
        '<div><label for="tww-f-gran-'+i+'" style="display:block;font-size:var(--fs-note);color:var(--c-text-muted);margin-bottom:3px">Granularidad</label>' +
          '<select id="tww-f-gran-'+i+'">' + granOpc.map(function(g){ return '<option value="'+g+'"'+(estado.granularidad===g?' selected':'')+'>'+GRAN_LABEL[g]+'</option>'; }).join('') + '</select></div>' +
        '<div><label style="display:block;font-size:var(--fs-note);color:var(--c-text-muted);margin-bottom:3px">&nbsp;</label>' +
          '<label class="filtro-check" style="font-size:0.8rem"><input type="checkbox" id="tww-f-separado-'+i+'" '+(!estado.combinar?'checked':'')+'> Ver colas por separado</label></div>' +
        '<button class="btn-primary btn-sm" data-onclick="_traficoWppAplicarFiltros('+i+')">Aplicar filtros</button>' +
        '<span style="margin-left:auto;display:flex;gap:6px">' +
          '<button class="btn-sm" data-onclick="_traficoWppExportExcel('+i+')">Excel</button>' +
          '<button class="btn-sm" data-onclick="_traficoWppExportPrint('+i+')">PDF</button>' +
        '</span>' +
      '</div>' +
      '<div class="gd-subtabs" id="tww-subtabs-'+i+'">' +
        _traficoSubtabsNavHTML('tww', i, subActivo, '_traficoWppSwitchSubtab', 'trafwppsub', subtabsWpp) +
      '</div>' +
      '<div id="tww-content-'+i+'"></div>' +
    '</div>';
  host.dataset.campana = campana;

  _traficoWppRenderSubtabContent(i);
}

// Mismo patron que _traficoRenderSubtabContent/_traficoSwitchSubtab
// (trafico.js), reusando _traficoSubtabContentHTML tal cual.
function _traficoWppRenderSubtabContent(i){
  var content = document.getElementById('tww-content-'+i);
  if(!content) return;
  var host = document.getElementById('gd-p'+i);
  var campana = host ? host.dataset.campana : null;
  var activo = _traficoWppSubtabActivo[campana] || 'resumen';
  if (activo === 'aht' && !_traficoWppMostrarAht[campana]) activo = 'resumen';
  if(host) host.classList.toggle('tv-solo-meses', activo === 'ocupacion'); // como en llamadas: solo el filtro de meses
  // Fase 142 (punto 4, ORLANT): "Nivel de Servicio" se muestra por rangos de
  // minutos (whatsapp-tiempos.js), con su propio filtro de Mes/Cola.
  if (activo === 'sl' && typeof wppTiemposUsa === 'function' && wppTiemposUsa(campana)) {
    content.innerHTML = '';
    _wppTiemposRender(i, campana);
    return;
  }
  if (typeof _wppTiemposFiltrosPanel === 'function') _wppTiemposFiltrosPanel(i, false);
  content.innerHTML = _traficoSubtabContentHTML('tww', i, activo, TRAFICO_WPP_SUBTAB_TITULOS);
  if (activo === 'ocupacion') { _traficoOcupacionPestana(i, campana, 'tww'); return; }
  _traficoWppRenderContenido(i);
}

function _traficoWppSwitchSubtab(i, key){
  var host = document.getElementById('gd-p'+i);
  var campana = host ? host.dataset.campana : null;
  if (key === 'aht' && !_traficoWppMostrarAht[campana]) key = 'resumen';
  _traficoWppSubtabActivo[campana] = key;
  var nav = document.getElementById('tww-subtabs-'+i);
  if(nav) Array.prototype.forEach.call(nav.querySelectorAll('.gd-subtab-btn'), function(btn){
    btn.classList.toggle('on', btn.dataset.trafwppsub===key);
  });
  _traficoWppRenderSubtabContent(i);
}

function _traficoWppLeerControles(i){
  var selCmp = document.getElementById('tww-f-skills-cmp-'+i);
  var seleccionCmp = selCmp ? Array.prototype.filter.call(selCmp.options, function(o){ return o.selected; }).map(function(o){ return o.value; }) : [];
  var selPrincipal = document.getElementById('tww-f-skill-'+i);
  var valorPrincipal = selPrincipal ? selPrincipal.value : '';
  var resuelto = traficoResolverSkillsControles(seleccionCmp, valorPrincipal);
  return {
    skills: resuelto.skills,
    desde: document.getElementById('tww-f-desde-'+i).value,
    hasta: document.getElementById('tww-f-hasta-'+i).value,
    granularidad: document.getElementById('tww-f-gran-'+i).value,
    combinar: !document.getElementById('tww-f-separado-'+i).checked,
  };
}

function _traficoWppAplicarFiltros(i){
  var host = document.getElementById('gd-p'+i);
  var campana = host.dataset.campana;
  var estado = _traficoWppLeerControles(i);
  var colasDisponibles = [];
  var visto = {};
  ((_traficoWpp[campana] || {}).filas || []).forEach(function(f){ if(!visto[f.colaWhatsapp]){ visto[f.colaWhatsapp]=true; colasDisponibles.push(f.colaWhatsapp); } });
  if(!estado.skills.length) estado.skills = colasDisponibles;
  _traficoWppEstado[campana] = estado;
  _traficoWppGuardarEstadoURL(estado);
  var skillbar = document.getElementById('tww-f-skillbar-'+i);
  if(skillbar) skillbar.innerHTML = _traficoFiltroLineaHTML('tww', i, colasDisponibles, estado.skills, 'Cola', 'colas');
  // Fase 144 (A1): el subtitulo siempre dice el rango que se esta mostrando.
  var rangoEl = document.getElementById('tww-rango-'+i);
  if(rangoEl) rangoEl.textContent = traficoRangoTexto(estado.desde, estado.hasta);
  _traficoWppRenderContenido(i);
}

// Prepara los datos (filtrar + agregar por periodo) y delega el dibujo a
// las MISMAS funciones que usa Trafico de Llamadas (trafico.js) -- ver el
// comentario de cabecera de este archivo.
function _traficoWppRenderContenido(i){
  var host = document.getElementById('gd-p'+i);
  if(!host) return;
  var campana = host.dataset.campana;
  // Fase 142: con la vista de rangos activa, los filtros del panel no aplican.
  if (typeof _wppTiemposActivo === 'function' && _wppTiemposActivo(i)) return;
  var estado = _traficoWppEstado[campana];
  var datosCampana = _traficoWpp[campana] || { filas: [] };
  var filtradas = traficoWppFiltrarFilas(datosCampana.filas, { skills: estado.skills, desde: estado.desde, hasta: estado.hasta });
  // Fase 77: mismo criterio que Llamadas (trafico.js/_traficoRenderContenido)
  // -- un rango sin ninguna fila muestra un mensaje explicito, nunca se
  // sustituye por otro periodo.
  var content = document.getElementById('tww-content-'+i);
  if(!filtradas.length){
    _traficoWppAgregadoActual[campana] = [];
    if(content) content.innerHTML = '<div style="text-align:center;color:var(--c-text-muted);padding:24px 8px">Sin datos de Tráfico de WhatsApp para el período seleccionado ('+esc(estado.desde)+' a '+esc(estado.hasta)+').</div>';
    return;
  }
  // Fase 167: filtro "Meses" (_traficoFiltroMeses, trafico.js) -- las tarjetas salen de `filtradas`.
  var agregado = _traficoFiltroMeses(traficoWppAgregarPorPeriodo(filtradas, { granularidad: estado.granularidad, combinar: estado.combinar }), estado.granularidad);
  _traficoWppAgregadoActual[campana] = agregado;

  // Totales del periodo YA filtrado (nunca promedio de % de cada cola):
  // suma primero, calcula el % despues — mismo criterio de
  // traficoWppAgregarPorPeriodo/traficoAgregar. Fase 207: solo los periodos
  // de los meses de MESES (Ago + Oct no cuenta septiembre).
  var mesesTarjWpp = _gdMeses().length ? gdMesesTarjetasActual() : null;
  if(mesesTarjWpp) filtradas = gdFiltrarPorMes(filtradas, function(f){ return f.fechaInicio; }, mesesTarjWpp);
  var totalWpp = filtradas.reduce(function(a,f){ return a+f.totalWhatsapp; }, 0);
  var totalContestados = filtradas.reduce(function(a,f){ return a+f.contestados; }, 0);
  var tieneAbandonados = filtradas.some(function(f){ return f.abandonados!=null; });
  var totalAbandonados = tieneAbandonados ? filtradas.reduce(function(a,f){ return a+(f.abandonados||0); }, 0) : null;
  var nivelAtencion = totalWpp>0 ? Math.round((totalContestados/totalWpp)*1000)/10 : null;
  var tasaAbandono = (totalWpp>0 && tieneAbandonados) ? Math.round((totalAbandonados/totalWpp)*1000)/10 : null;
  // Fase 87 (tema B, nota del jefe: "En WhatsApp el nivel de servicio es de
  // 5 minutos") + Fase 90 (tema A, hallazgo real: ese dato todavia no esta
  // cargado en NINGUN periodo real -- mostrar SOLO 5 min dejaba la
  // pastilla entera en blanco). Ahora se calculan LOS DOS, con el MISMO
  // criterio de siempre (ponderado por el total de WhatsApp del periodo/
  // filtro actual): 5 min es la tarjeta/serie PRINCIPAL (la tolerancia que
  // pidio el jefe), 20s es la que YA existe en Wolkvox. Si 5 min viene
  // null (sin esa columna cargada), NUNCA se reemplaza por el de 20s --
  // serian umbrales distintos, se muestra "sin dato" en vez de inventar.
  var nivelServicio20s = traficoWppServiceLevelPromedioPeriodo(filtradas, 'serviceLevel20secPct');
  // Fase 126: con mostrarSL5min:false, el SL a 20s pasa al slot PRINCIPAL
  // (mismo patron que Trafico de Llamadas, que solo tiene un nivel de
  // servicio) -- nunca un slot "2" vacio ni el aviso de 5 min.
  var mostrarSL5 = _traficoWppMostrarSL5min[campana];
  var nivelServicio5min = mostrarSL5 ? traficoWppServiceLevelPromedioPeriodo(filtradas, 'serviceLevel5minPct') : null;
  var SIN_DATO_5MIN_MSG = TRAFICO_WPP_SIN_DATO_5MIN_MSG;

  var kpiTotales = { total: totalWpp, contestadas: totalContestados, abandonadas: totalAbandonados, nivelAtencion: nivelAtencion, tasaAbandono: tasaAbandono };
  var kpiLabels = { total: 'Total de WhatsApp', contestadas: 'WhatsApp contestados', abandonadas: 'WhatsApp abandonados' };
  if (mostrarSL5) {
    kpiTotales.nivelServicio = nivelServicio5min; kpiTotales.nivelServicio2 = nivelServicio20s;
    kpiLabels.nivelServicioLabel = 'Nivel de servicio (5 min)';
    kpiLabels.nivelServicioNota = 'Porcentaje de WhatsApp contestados dentro de los primeros 5 minutos (300 segundos), ponderado por el total de WhatsApp del periodo/filtro actual.';
    kpiLabels.nivelServicioSinDatoMsg = SIN_DATO_5MIN_MSG;
    kpiLabels.nivelServicio2Label = 'Nivel de servicio (20 s)';
    kpiLabels.nivelServicio2Nota = 'Porcentaje de WhatsApp contestados dentro de los primeros 20 segundos, ponderado por el total de WhatsApp del periodo/filtro actual.';
  } else {
    kpiTotales.nivelServicio = nivelServicio20s;
    kpiLabels.nivelServicioLabel = 'Nivel de servicio (20 s)';
    kpiLabels.nivelServicioNota = 'Porcentaje de WhatsApp contestados dentro de los primeros 20 segundos, ponderado por el total de WhatsApp del periodo/filtro actual.';
  }
  // Fase 152 (B8 + B3): mismo criterio que Llamadas -- comparacion contra el
  // mes anterior (mismos filtros) solo si ese mes tiene datos; el mes en
  // curso va marcado como parcial y sin comparacion. El nivel de servicio
  // de WhatsApp no tiene meta acordada: sin semaforo ni meta.
  var hoyKpi = gdHoyLocal();
  var mesRango = gdMesDelRango(estado.desde, estado.hasta, hoyKpi);
  var contextoKpis = {};
  if (mesRango) {
    if (gdEsMesEnCurso(mesRango, hoyKpi)) {
      contextoKpis = { mesEnCurso: true, rotuloParcial: gdRotuloMesParcial(mesRango, hoyKpi, null, mesNombreLargo) };
    } else {
      var mesAnt = gdMesAnterior(mesRango);
      var filasAnt = traficoWppFiltrarFilas(datosCampana.filas, { skills: estado.skills, desde: mesAnt + '-01', hasta: gdFinDeMes(mesAnt) });
      if (filasAnt.length) {
        var tAnt = filasAnt.reduce(function(a,f){ return a+f.totalWhatsapp; }, 0);
        var cAnt = filasAnt.reduce(function(a,f){ return a+f.contestados; }, 0);
        var tieneAbAnt = filasAnt.some(function(f){ return f.abandonados!=null; });
        var abAnt = tieneAbAnt ? filasAnt.reduce(function(a,f){ return a+(f.abandonados||0); }, 0) : null;
        contextoKpis.anteriores = { total: tAnt, contestadas: cAnt, abandonadas: abAnt,
          nivelAtencion: tAnt>0 ? Math.round((cAnt/tAnt)*1000)/10 : null,
          tasaAbandono: (tAnt>0 && tieneAbAnt) ? Math.round((abAnt/tAnt)*1000)/10 : null };
      }
      contextoKpis.mesAnteriorLbl = mesNombreLargo(mesAnt).split(' ')[0].toLowerCase();
    }
  }
  // Fase 248: mismo orden de tarjetas que Trafico de Llamadas (Ingresadas,
  // Contestadas, Abandonadas, Nivel de servicio, Nivel de atencion, Tasa de
  // abandono). La 2a tarjeta de nivel de servicio (20 s, si hay 5 min) sigue al final.
  contextoKpis.orden = TRAFICO_ORDEN_TARJETAS_LLAMADAS;
  _traficoDibujarKpis('tww', i, kpiTotales, kpiLabels, campana, null, contextoKpis);
  _traficoOcupacion(i, campana, estado, mesesTarjWpp, 'tww'); // «Promedio ocupación WhatsApp», al final (solo ORLANT)

  _traficoDibujarResumenChart('tww', i, agregado, estado.combinar, 'Total WhatsApp', 'WhatsApp Contestados', campana);

  // Abandono/AHT/ASA-ATA/SL — siempre agregado combinado, sin depender del
  // checkbox "Ver colas por separado" de arriba (mismo criterio que
  // Llamadas): son la tendencia de la campana completa.
  var agregadoComb = estado.combinar ? agregado : _traficoFiltroMeses(traficoWppAgregarPorPeriodo(filtradas, { granularidad: estado.granularidad, combinar: true }), estado.granularidad);

  _traficoDibujarAbandono('tww', i, agregadoComb, campana);
  // Fase 120: Wolkvox no entrega AHT de WhatsApp -- ni se dibuja ni se
  // calcula cuando el panel lo tiene apagado (p.mostrarAht:false).
  if (_traficoWppMostrarAht[campana]) _traficoDibujarAht('tww', i, agregadoComb, _traficoWppFmtTiempo);
  _traficoDibujarAsaAta('tww', i, agregadoComb, _traficoWppFmtTiempo, false, true); // Fase 163: ASA y ATA en dos graficas
  // Fase 87 (tema B) / Fase 90 (tema A): WhatsApp grafica LAS DOS series --
  // 5 minutos como principal/resaltada (primera en la leyenda, linea mas
  // gruesa), 20 segundos como secundaria (la que ya existe en Wolkvox).
  // Si 5 min no tiene dato mientras 20s si, el aviso especifico aparece
  // DENTRO del area de la grafica (nunca en blanco). Llamadas sigue
  // llamando esta misma funcion sin el 4to/5to/6to argumento -- 1 sola
  // serie a 20s, sin cambios (trafico.js).
  if (mostrarSL5) {
    _traficoDibujarSL('tww', i, agregadoComb, 'serviceLevel5minPct', 'Nivel de servicio a 5 min (tolerancia WhatsApp)',
      { campo: 'serviceLevel20secPct', labelSerie: 'Nivel de servicio a 20 s', sinDatoMsg: SIN_DATO_5MIN_MSG });
  } else {
    // Mismo patron que Trafico de Llamadas (trafico.js): una sola serie,
    // sin la segunda linea de 20s ni el aviso de 5 min.
    _traficoDibujarSL('tww', i, agregadoComb, 'serviceLevel20secPct', 'Nivel de servicio a 20 s');
  }
}

// ═══════════════════════════════════════════════════════════
// EXPORTAR (Excel/PDF) — mismo patron que _traficoDatosExport/
// _traficoExportExcel/_traficoExportPrint (trafico.js), con las columnas
// de WhatsApp. Solo SL 20s (Pedido 3): serviceLevel10secPct/30secPct se
// siguen calculando igual, solo no se incluyen aqui.
// ═══════════════════════════════════════════════════════════
function _traficoWppDatosExport(i){
  var host = document.getElementById('gd-p'+i);
  var campana = host ? host.dataset.campana : null;
  var agregado = _traficoWppAgregadoActual[campana] || [];
  return agregado.map(function(a){
    var fila = {
      Periodo: a.periodo,
      Cola: textoNombreCola(a.skillName || 'Todas (combinado)'),
      'Total WhatsApp': a.totalLlamadas,
      'WhatsApp Contestados': a.contestadas,
      'WhatsApp Abandonados': a.llamadasAbandonadas,
      '% Nivel de Atencion': a.nivelAtencionPct,
      '% Tasa de Abandono': a.tasaAbandonoPct,
      // Fase 87 (tema B) / Fase 90 (tema A): WhatsApp exporta LOS DOS
      // niveles de servicio cuando estan activos (Llamadas sigue
      // exportando solo el de 20s, sin cambios, trafico.js).
      '% Service Level 5 min': a.serviceLevel5minPct,
      '% Service Level 20s': a.serviceLevel20secPct,
      'ASA (seg)': a.asaSegundos,
      'ATA (seg)': a.ataSegundos,
    };
    // Fase 126: igual que AHT (mismo patron, p.mostrarAht, justo debajo),
    // la columna de 5 min se quita del export cuando el panel la tiene
    // apagada (p.mostrarSL5min:false) en vez de exportar una columna
    // siempre vacia sin explicacion. `delete` en vez de nunca agregarla
    // para no reordenar las demas columnas cuando SI esta activa.
    if (!_traficoWppMostrarSL5min[campana]) delete fila['% Service Level 5 min'];
    // Fase 120: Wolkvox no entrega AHT de WhatsApp -- la columna se omite
    // del export cuando el panel lo tiene apagado (p.mostrarAht:false), en
    // vez de exportar una columna siempre vacia sin explicacion.
    if (_traficoWppMostrarAht[campana]) fila['AHT (seg)'] = a.ahtSegundos;
    return fila;
  });
}

function _traficoWppExportExcel(i){
  if(typeof _wppTiemposActivo === 'function' && _wppTiemposActivo(i)){ _wppTiemposExportExcel(i); return; }
  if(typeof XLSX === 'undefined'){ showToast('No se pudo cargar el generador de Excel.'); return; }
  var datos = _traficoWppDatosExport(i);
  if(!datos.length){ showToast('No hay datos para exportar con estos filtros.'); return; }
  var host = document.getElementById('gd-p'+i);
  var campana = host ? host.dataset.campana : 'trafico_whatsapp';
  var wb = XLSX.utils.book_new();
  xlsxAgregarAvisoDemo(wb);
  // Fase 94 (tema C): mismo aviso que la tarjeta/grafica, "en Exportar" --
  // si NINGUNA fila exportada trae SL 5 min, una hoja aparte lo explica
  // (una columna en blanco sin contexto no dice nada de por que). Fase
  // 126: con mostrarSL5min:false la columna ni siquiera existe en `datos`
  // (ver _traficoWppDatosExport) -- este aviso tampoco debe aparecer, el
  // export se ve igual que si WhatsApp nunca hubiera tenido ese campo.
  var campanaExport = host ? host.dataset.campana : null;
  if(_traficoWppMostrarSL5min[campanaExport] !== false && datos.length && datos.every(function(r){ return r['% Service Level 5 min']===null || r['% Service Level 5 min']===undefined; })){
    var wsAviso = XLSX.utils.aoa_to_sheet([['NIVEL DE SERVICIO A 5 MINUTOS'], [_traficoWppMensajeSinDatoSL5Texto()]]);
    XLSX.utils.book_append_sheet(wb, wsAviso, 'AVISO_SL_5MIN');
  }
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(xlsxFilasSeguras(datos)), 'TraficoWhatsApp');
  XLSX.writeFile(wb, 'Trafico_WhatsApp_'+String(campana).replace(/\s+/g,'_')+'.xlsx');
}

function _traficoWppExportPrint(i){
  if(typeof _wppTiemposActivo === 'function' && _wppTiemposActivo(i)){ _wppTiemposExportPrint(i); return; }
  var datos = _traficoWppDatosExport(i);
  if(!datos.length){ showToast('No hay datos para exportar con estos filtros.'); return; }
  var host = document.getElementById('gd-p'+i);
  var campana = host ? host.dataset.campana : '';
  var w = window.open('', '_blank');
  if(!w){ showToast('Permite las ventanas emergentes para exportar a PDF.'); return; }
  var cols = Object.keys(datos[0]);
  var tabla = '<table><thead><tr>'+cols.map(function(c){ return '<th>'+esc(c)+'</th>'; }).join('')+'</tr></thead><tbody>'+
    datos.map(function(r){ return '<tr>'+cols.map(function(c){ var v=r[c]; return '<td>'+(v===null||v===undefined?'—':esc(v))+'</td>'; }).join('')+'</tr>'; }).join('')+
    '</tbody></table>';
  var avisoHtml = (typeof seedDemoActivo !== 'undefined' && seedDemoActivo)
    ? '<div style="background:#92400e;color:#fff;text-align:center;padding:8px 12px;font-weight:700;border-radius:6px;margin-bottom:16px">'+
      '⚠ DATOS DE DEMOSTRACIÓN — la información de este documento es de prueba y no corresponde a la operación real.</div>'
    : '';
  // Fase 94 (tema C): mismo aviso que la tarjeta/grafica, "en Exportar" --
  // si NINGUNA fila exportada trae SL 5 min, una nota lo explica. Fase 126:
  // nunca si mostrarSL5min:false (ver _traficoWppExportExcel, mismo criterio).
  var sinSL5 = _traficoWppMostrarSL5min[campana] !== false && datos.every(function(r){ return r['% Service Level 5 min']===null || r['% Service Level 5 min']===undefined; });
  var avisoSl5Html = sinSL5
    ? '<div style="background:#fef3c7;color:#92400e;padding:8px 12px;border-radius:6px;margin-bottom:16px;font-size:12px">'+esc(_traficoWppMensajeSinDatoSL5Texto())+'</div>'
    : '';
  w.document.write('<!doctype html><html><head><title>Tráfico de WhatsApp — '+esc(campana)+'</title>'+
    '<style>body{font-family:Segoe UI,system-ui,sans-serif;color:#2a4a58;margin:28px}h1{color:#0d4a5e;font-size:18px}'+
    'table{border-collapse:collapse;width:100%;margin:10px 0 22px;font-size:11px}th{background:#0d4a5e;color:#fff;padding:6px 8px;text-align:left}'+
    'td{padding:5px 8px;border-bottom:1px solid #dde8ef}</style></head><body>'+
    avisoHtml + avisoSl5Html +
    '<h1>Tráfico de WhatsApp — '+esc(campana)+'</h1>'+tabla+
    '<p style="margin-top:30px;color:#7a9ba8;font-size:10px">Generado por InConexion Platform — '+new Date().toLocaleString('es-CO')+'</p>'+
    '</body></html>');
  w.document.close();
  setTimeout(function(){ w.focus(); w.print(); }, 300);
}

// ═══════════════════════════════════════════════════════════
// ADMIN — CARGA (parseo en el navegador, POST /calidad/trafico/whatsapp/carga)
// ═══════════════════════════════════════════════════════════
var _twwParsed = null; // { campana, archivoNombre, filas } listo para guardar

async function procesarArchivoTraficoWpp(input) {
  var file = input.files && input.files[0];
  if (!file) return;

  var buf;
  try { buf = await file.arrayBuffer(); }
  catch (e) { showToast('No se pudo leer el archivo'); input.value = ''; return; }
  var wb, aoa;
  try {
    // cellNF:true (Fase 88): ver el comentario de cargas.js.
    wb = XLSX.read(new Uint8Array(buf), { type: 'array', cellNF: true });
    var sheetName = wb.SheetNames.indexOf('DATA') !== -1 ? 'DATA' : wb.SheetNames[0];
    var ws = wb.Sheets[sheetName];
    aoa = XLSX.utils.sheet_to_json(ws, { header: 1, blankrows: false, defval: null });
  } catch (e) { showToast('El archivo no es un Excel válido'); input.value = ''; return; }

  var res = traficoWppParseFilas(aoa, ws);
  if (res.error) { showToast(res.error, 'error'); input.value = ''; return; }

  var campana = document.getElementById('tww-campana-sel').value;
  _twwParsed = { campana: campana, archivoNombre: file.name, filas: res.filas };
  _renderPreviewTraficoWpp(file.name, res);
}

function _renderPreviewTraficoWpp(nombre, res) {
  document.getElementById('tww-errores').innerHTML = (res.avisos || []).map(function (a) { return '&#9888; ' + esc(a); }).join('<br>');
  document.getElementById('tww-preview-resumen').textContent =
    nombre + ' — ' + res.filas.length + ' fila(s) válidas, ' + res.colas.length + ' cola(s), ' +
    res.periodos.length + ' periodo(s)';
  var html = res.filas.slice(0, 60).map(function (f) {
    return '<tr><td>' + esc(f.colaWhatsapp) + '</td><td>' + esc(f.fechaInicio) + '</td><td>' + esc(f.fechaFin) + '</td><td>' + f.totalWhatsapp + '</td><td>' + f.contestados + '</td></tr>';
  }).join('');
  if (res.filas.length > 60) html += '<tr><td colspan="5" style="text-align:center;color:var(--c-text-muted)">… y ' + (res.filas.length - 60) + ' filas más</td></tr>';
  document.getElementById('tww-preview-tbody').innerHTML = html;
  document.getElementById('tww-preview-card').style.display = '';
}

function cancelarPreviewTraficoWpp() {
  _twwParsed = null;
  document.getElementById('tww-preview-card').style.display = 'none';
  document.getElementById('tww-file').value = '';
  document.getElementById('tww-errores').innerHTML = '';
}

// Mismo patron que _traficoConfirmarImpacto (trafico.js, voz) -- Fase 75,
// pendiente A1: antes de este cambio, guardarTraficoWpp() sobrescribia un
// periodo ya cargado sin preguntar nada.
async function _traficoWppConfirmarImpacto() {
  var impacto;
  try { impacto = await apiRequest('POST', '/calidad/trafico/whatsapp/carga/impacto', _twwParsed); }
  catch (e) { showToast(e.message, 'error'); return false; }
  var afectados = (impacto || []).filter(function (p) { return p.filasExistentes > 0; });
  if (!afectados.length) return true;
  var detalle = afectados.map(function (p) { return '• ' + p.colaWhatsapp + ' — ' + p.fechaInicio + ' a ' + p.fechaFin + ': ' + p.filasExistentes + ' registro(s) existentes'; }).join('\n');
  var totalExistentes = afectados.reduce(function (a, p) { return a + p.filasExistentes; }, 0);
  return window.confirm(
    'Esta carga va a REEMPLAZAR ' + totalExistentes + ' registro(s) ya cargados:\n\n' + detalle +
    '\n\n¿Continuar y sobrescribir?'
  );
}

async function guardarTraficoWpp() {
  if (!_twwParsed) { showToast('Primero sube un archivo'); return; }
  var ok = await _traficoWppConfirmarImpacto();
  if (!ok) return;
  var btn = document.getElementById('tww-save-btn');
  var resp;
  try {
    resp = await withButtonLoading(btn, 'Guardando...', function () { return apiRequest('POST', '/calidad/trafico/whatsapp/carga', _twwParsed); });
  } catch (e) { showToast(e.message, 'error'); return; }
  showToast(resp.insertadas + ' fila(s) guardadas (' + resp.colas.length + ' cola(s))');
  cancelarPreviewTraficoWpp();
  delete _traficoWpp[_twwParsed && _twwParsed.campana]; // invalida el cache del panel del dashboard
  _traficoWpp = {}; // por simplicidad, invalida todo el cache (pocas campanas usan este modulo hoy)
}
