// total-trafico.js — Fase 219 (pedido de Edwin, 30/10, ORLANT): pestaña
// "Total tráfico" (panel `total_trafico_panel`). Suma la entrada (Trafico de
// Llamadas y de WhatsApp) y la salida (llamadas y WhatsApp de salida) por mes,
// desde GET /calidad/total-trafico/mensual (server/total-trafico.js).
// Mismo estilo que Efectividad de Citas: tarjetas con numero grande y
// descripcion corta, y una grafica con 2 barras por mes. Sin filtros propios:
// los meses los pone MESES (Fase 207). Cada salida cuenta como contestada
// (decision de Edwin); la contactabilidad de la salida queda pendiente.
'use strict';

var _ttCampanaPorPanel = {};
// Fase B1 (plan de accion, «mejoras» 27/11): tarjetas de citas solo donde las
// pidieron (ORLANT: su tabla agendas es la base cruda del aplicativo).
var TT_CITAS_CLIENTES = ['ORLANT'];
function totalTraficoMuestraCitas(campana){ return TT_CITAS_CLIENTES.indexOf(campana) !== -1; }
// B3 del plan de ORLANT (21/11/2026), parte «canal»: Total / Llamadas / WhatsApp en las tarjetas y la
// gráfica de Total tráfico, solo para ORLANT. Sale de los mismos datos (cada mes ya viene separado por
// canal desde el servidor). La parte «línea» (General / 3P) espera a Edwin: la entrada no trae línea.
var _ttFilasPorPanel = {};
var _ttTituloPorPanel = {};
var _ttCanalPorPanel = {};
var TT_CANALES = [{ v: 'total', t: 'Total' }, { v: 'llamadas', t: 'Llamadas' }, { v: 'whatsapp', t: 'WhatsApp' }];
function totalTraficoCanalAplica(campana){ return String(campana || '').trim().toUpperCase() === 'ORLANT'; }
// Respuesta de Edwin (23/12/2026): las colas de Aurora que cuentan solo como salida (`colasDeSalida`, server/tipificaciones.js). Su Tráfico de
// WhatsApp sí las trae, así que la nota dice por qué aquí la entrada es menor. La usa también el tablero nuevo (orlant-nuevo-aurora-mas.js).
var TT_NOTA_COLAS = { 'CLINICA AURORA': 'El WhatsApp de entrada es solo la cola WhatsApp: Confirmaciones y Recordaciones cuentan solo como salida.' };
function totalTraficoNotaColas(campana){ return TT_NOTA_COLAS[campana] || ''; }

async function _totalTraficoRenderPanel(p, i){
  var campana = p.campana;
  if(_ttCampanaPorPanel[i] !== campana) delete _ttCanalPorPanel[i]; // otra campaña en el mismo panel: vuelve a «Total»
  _ttCampanaPorPanel[i] = campana;
  _ttTituloPorPanel[i] = p.titulo;
  var host = document.getElementById('gd-p'+i);
  if(!host) return;
  var titulo = p.titulo || 'Total tráfico';
  host.innerHTML = '<div class="aurora-card"><div class="aurora-card-title">'+esc(titulo)+'</div>'+
    '<div style="text-align:center;color:var(--c-text-muted);padding:20px 8px">Cargando…</div></div>';

  var filas = [];
  try{ filas = await apiRequest('GET','/calidad/total-trafico/mensual?campana='+encodeURIComponent(campana)) || []; }
  catch(e){ // 09/12: la consulta falló -- aviso con Reintentar, no «Sin tráfico cargado»
    delete _ttFilasPorPanel[i];
    gdMostrarErrorCarga(i, titulo);
    return;
  }
  _ttFilasPorPanel[i] = filas;
  _ttPintarPanel(p, i);
}

function _ttPintarPanel(p, i){
  var campana = p.campana;
  var host = document.getElementById('gd-p'+i);
  if(!host) return;
  var titulo = p.titulo || 'Total tráfico';
  var filas = _ttFilasPorPanel[i] || [];
  var canal = totalTraficoCanalAplica(campana) ? (_ttCanalPorPanel[i] || 'total') : 'total';
  if(!filas.length){
    host.innerHTML = '<div class="aurora-card"><div class="aurora-card-title">'+esc(titulo)+'</div>'+
      avisoPendienteHtml('Total tráfico', 'Sin tráfico cargado todavía (Tráfico de Llamadas, Tráfico de WhatsApp o Llamadas y WhatsApp de salida).') + '</div>'; // Fase 296
    return;
  }

  var conDatos = filas.map(function(f){ return f.mes; });
  var mesesTt = gdMesesTarjetasActual().filter(function(m){ return conDatos.indexOf(m) !== -1; }); // Fase 207
  var html = '<div class="aurora-card">';
  html += '<div class="aurora-card-title">'+esc(titulo)+'</div>';
  if(!mesesTt.length){
    html += _gdAvisoSinDatosMesHtml('Total tráfico', _gdMeses().slice(-1)[0] || '', conDatos[conDatos.length-1], mesNombreLargo);
  }
  var delMeses = filas.filter(function(f){ return mesesTt.indexOf(f.mes) !== -1; });
  var s = totalTraficoSumaFilas(delMeses, canal);
  var lbl = esc(gdMesesTarjetasTexto(mesesTt, !_gdMeses().length, mesNombreLargo));
  var cTxt = totalTraficoCanalTexto(canal);
  if(totalTraficoCanalAplica(campana)){
    html += '<div class="gd-subtabs gd-botones-resaltados tt-canal" role="group" aria-label="Canal de Total tráfico">' + TT_CANALES.map(function(c){
      var on = c.v === canal;
      return '<button type="button" class="gd-subtab-btn' + (on ? ' on' : '') + '" aria-pressed="' + (on ? 'true' : 'false') + '" data-tt-canal="' + c.v + '" data-i="' + i + '">' + esc(c.t) + '</button>';
    }).join('') + '</div>';
  }
  var kpi = function(valor, etiqueta){ return '<div class="aurora-kpi gd-kpi"><div class="kv">'+valor+'</div><div class="kl">'+etiqueta+'</div></div>'; };
  html += '<div class="aurora-kpis">' +
    kpi(delMeses.length ? gdFmtValor(s.ingresados) : '—', 'Total ingresados · '+cTxt.ingresados+' · '+lbl) +
    kpi(delMeses.length ? gdFmtValor(s.contestados) : '—', 'Total contestados · '+cTxt.contestados+' · '+lbl) +
    kpi(delMeses.length && s.nivelAtencion !== null ? gdFmtValor(s.nivelAtencion*100, '%') : '—', 'Nivel de atención total · contestados ÷ ingresados · '+lbl) +
    (totalTraficoMuestraCitas(campana) ?
      kpi(s.citasAsignadas !== null ? gdFmtValor(s.citasAsignadas) : '—', 'Citas asignadas · agendas de Línea General y 3P · '+lbl) +
      kpi(s.efectividadAgendamiento !== null ? gdFmtValor(s.efectividadAgendamiento*100, '%') : '—', 'Efectividad de agendamiento · citas asignadas ÷ interacciones atendidas y realizadas' + (canal && canal !== 'total' ? ' (todos los canales)' : '') + ' · '+lbl)
      : '') +
    '</div>';
  if(totalTraficoMuestraCitas(campana) && delMeses.length && s.mesesSinCitas.length){
    html += '<p class="lu-aviso tt-nota-citas">Sin agendas cargadas en '+esc(s.mesesSinCitas.map(mesNombreLargo).join(', '))+
      (s.citasAsignadas !== null ? ': las citas y la efectividad de agendamiento cuentan solo los meses con agendas.' : '.')+'</p>';
  }
  if(p.notaWhatsappSalida) html += '<p class="lu-aviso tt-nota-wpp">WhatsApp de salida en 0: '+esc(p.notaWhatsappSalida)+'.</p>'; // Fase AU13
  // «Total ocupación» (Edwin, 07/12/2026), encima de las gráficas de siempre. Se llena sola si hay datos.
  if(_ttMuestraOcupacion(campana)) html += '<div id="tt-ocup-'+i+'" hidden></div>';
  // Fase 297: Aurora y HLM, lineas de ingreso por mes con su propio titulo.
  if(typeof totalTraficoLineasAplica === 'function' && totalTraficoLineasAplica(campana)){ // Fase 300: + ORLANT
    html += '<div class="aurora-chart-title gl-titulo">Flujo de llamadas &amp; WhatsApp – líneas de ingreso por mes (solo entrada)</div>';
  }
  html += '<div class="aurora-chart-wrap" style="height:320px"><canvas id="tt-c-'+i+'"></canvas></div>';
  if(totalTraficoNotaColas(campana)) html += '<p class="lu-aviso tt-nota-colas">'+esc(totalTraficoNotaColas(campana))+'</p>';
  html += '</div>';
  host.innerHTML = html;

  var filasMeses = (typeof gdAplicarFiltroMeses === 'function' ? gdAplicarFiltroMeses(filas, function(f){ return f.mes; }) : filas);
  _ttDibujarGrafica(i, filasMeses, canal);
  if(_ttMuestraOcupacion(campana)) _ttOcupacion(i, campana);
}

// «Total ocupación» (pedido de Edwin, 07/12/2026, ORLANT): una línea por mes con ocupación de llamadas % + ocupación de
// WhatsApp % (SUMA; puede pasar de 100 %). Sin datos de las dos, no sale. No cambia con Llamadas / WhatsApp.
function _ttMuestraOcupacion(campana){
  return typeof TRAFICO_CAMPANAS_OCUPACION !== 'undefined' && TRAFICO_CAMPANAS_OCUPACION.indexOf(campana) !== -1;
}
async function _ttOcupacion(i, campana){
  var d = await Promise.all([_traficoOcupacionFilas(campana), _traficoOcupacionWppFilas(campana)]);
  var caja = document.getElementById('tt-ocup-'+i);
  if(!caja || _ttCampanaPorPanel[i] !== campana) return;
  var filas = ocupacionTotalPorMes(d[0], d[1], _gdMeses().slice());
  if(!filas.length) return;
  caja.innerHTML = '<div class="aurora-chart-title gl-titulo">Total ocupación</div>' +
    '<div class="aurora-chart-wrap" style="height:280px"><canvas id="tt-ocup-c-'+i+'" data-titulo="Total ocupación" data-ver-datos-col="Mes" role="img" aria-label="Total ocupación por mes: ocupación de llamadas más ocupación de WhatsApp"></canvas></div>';
  caja.hidden = false;
  var fmt = function(x){ return x == null ? '' : x.toLocaleString('es-CO') + ' %'; };
  var C = colorSerie('principal');
  var o = lo(null, 0);
  o.plugins.legend = { display: false };
  o.plugins.datalabels = Object.assign({}, o.plugins.datalabels || {}, { display: true, align: 'top', anchor: 'end', formatter: fmt });
  o.plugins.tooltip = { callbacks: {
    label: function(ctx){ return 'Total ocupación: ' + fmt(ctx.parsed.y); },
    afterLabel: function(ctx){ var f = filas[ctx.dataIndex]; return f ? ['Llamadas: ' + fmt(f.llamadas), 'WhatsApp: ' + fmt(f.whatsapp)] : ''; } } };
  o.scales.y.ticks.callback = function(x){ return x + ' %'; };
  o.scales.x.offset = true; // el primer % no se monta en el eje
  o.scales.y.beginAtZero = true; o.scales.y.suggestedMax = 100;
  o.layout = { padding: { top: 22, left: 24, right: 28 } };
  _gdChart('tt-ocup-c-'+i, { type: 'line', data: { labels: filas.map(function(f){ return mesNombreLargo(f.mes); }),
    datasets: [{ label: 'Total ocupación', data: filas.map(function(f){ return f.total; }), borderColor: C, backgroundColor: C, borderWidth: 2.5, pointRadius: 4, tension: 0, fill: false }] }, options: o });
}

// Cambiar de canal repinta con las filas ya traídas (sin volver a pedirlas al servidor).
if (typeof document !== 'undefined') {
  document.addEventListener('click', function(e){
    var b = e.target && e.target.closest && e.target.closest('[data-tt-canal]');
    if(!b) return;
    var i = b.getAttribute('data-i');
    var canal = b.getAttribute('data-tt-canal');
    if(!_ttFilasPorPanel[i] || _ttCanalPorPanel[i] === canal) return;
    _ttCanalPorPanel[i] = canal;
    _ttPintarPanel({ campana: _ttCampanaPorPanel[i], titulo: _ttTituloPorPanel[i] }, i);
    var nb = document.querySelector('[data-tt-canal="'+canal+'"][data-i="'+i+'"]');
    if(nb) nb.focus();
  });
}

// Totales sumados de varios meses (nunca el promedio de los %).
// B3 (canal): 'total' (por defecto, igual que antes), 'llamadas' o 'whatsapp'. Cada salida cuenta
// como contestada (decisión de Edwin, Fase 219), también dentro de su canal.
function totalTraficoFilaCanal(f, canal){
  f = f || {};
  if(canal === 'llamadas') return { ingresados: (f.llamadasEntrada||0) + (f.llamadasSalida||0), contestados: (f.llamadasContestadas||0) + (f.llamadasSalida||0) };
  if(canal === 'whatsapp') return { ingresados: (f.whatsappEntrada||0) + (f.whatsappSalida||0), contestados: (f.whatsappContestados||0) + (f.whatsappSalida||0) };
  return { ingresados: f.ingresados || 0, contestados: f.contestados || 0 };
}
// Fase B1: citas solo de los meses con agendas, contra los contestados TOTALES de esos
// mismos meses (igual que totalTraficoSuma del servidor). Las citas no tienen canal, así
// que la efectividad de agendamiento no cambia con el botón Llamadas / WhatsApp.
function totalTraficoSumaFilas(filas, canal){
  var ing = 0, con = 0, citas = null, conCitas = 0, sinCitas = [];
  (filas || []).forEach(function(f){
    var x = totalTraficoFilaCanal(f, canal); ing += x.ingresados; con += x.contestados;
    if(f.citasAsignadas === null || f.citasAsignadas === undefined){ sinCitas.push(f.mes); return; }
    citas = (citas || 0) + f.citasAsignadas; conCitas += f.contestados || 0;
  });
  return { ingresados: ing, contestados: con, nivelAtencion: ing > 0 ? con / ing : null,
    citasAsignadas: citas, contestadosConCitas: conCitas,
    efectividadAgendamiento: citas !== null && conCitas > 0 ? citas / conCitas : null, mesesSinCitas: sinCitas };
}
function totalTraficoCanalTexto(canal){
  if(canal === 'llamadas') return { ingresados: 'solo llamadas, de entrada y de salida', contestados: 'solo llamadas, incluye las de salida' };
  if(canal === 'whatsapp') return { ingresados: 'solo WhatsApp, de entrada y de salida', contestados: 'solo WhatsApp, incluye los de salida' };
  return { ingresados: 'llamadas y WhatsApp, de entrada y de salida', contestados: 'incluye todas las salidas' };
}

// 2 barras por mes: Total llamadas + WhatsApp (ingresados) y Total contestados.
// Fase 297: Aurora y HLM, 3 lineas de ingreso (_ttDibujarLineas).
function _ttDibujarGrafica(i, filas, canal){
  if(typeof totalTraficoLineasAplica === 'function' && totalTraficoLineasAplica(_ttCampanaPorPanel[i])){ _ttDibujarLineas(i, filas, canal); return; } // Fase 300: + ORLANT
  var ds = [
    { label: 'Total llamadas + WhatsApp', data: filas.map(function(f){ return f.ingresados; }), backgroundColor: (typeof colorSerie==='function' ? colorSerie('principal') : '#004150'), borderRadius: 4 },
    { label: 'Total contestados', data: filas.map(function(f){ return f.contestados; }), backgroundColor: (typeof colorSerie==='function' ? colorSerie('secundaria') : '#3DA2DB'), borderRadius: 4 },
  ];
  // La barra azul lleva su borde en claro (estiloBarraSecundaria, 3:1), igual que Efectividad de Citas.
  if(typeof estiloBarraSecundaria === 'function') Object.assign(ds[1], estiloBarraSecundaria());
  var o = loBar();
  o.scales = {
    y: { beginAtZero:true, grid:{color:(typeof CHART_GRID!=='undefined'?CHART_GRID:'#f0f4f8')}, ticks:{font:{size:12}, callback:function(v){ return gdFmtValor(v); }} },
    x: { grid:{display:false}, ticks:{font:{size:12}} },
  };
  o.plugins.datalabels = { align:'end', anchor:'end', font:{size:12,weight:'bold'},
    color: (typeof colorSerie==='function' ? colorSerie('principal') : '#004150'),
    backgroundColor: (typeof CHART_DL_BG!=='undefined' ? CHART_DL_BG : 'rgba(255,255,255,0.95)'), borderRadius:3, padding:{ top:1, bottom:1, left:3, right:3 },
    display: function(ctx){ return !ctx.chart || ctx.chart.width > 480; },
    formatter: function(v){ return gdFmtValor(v); } };
  loDatalabelsAuto(o);
  _gdChart('tt-c-'+i, { type: 'bar', data: { labels: filas.map(function(f){ return citasAtendidasMesLbl(f.mes); }), datasets: ds }, options: o });
}

// Fase 297 (pedido del supervisor): 3 lineas por mes -- Total (azul) =
// llamadas ingresadas + WhatsApp ingresados, Llamadas ingresadas (naranja) y
// WhatsApp ingresados (verde). Valor encima de cada punto, leyenda abajo. Sin
// contestados ni salida: esos siguen en las tarjetas de arriba.
function _ttDibujarLineas(i, filas, canal){
  var s = totalTraficoSeriesIngreso(filas);
  var col = graficasLineasColores(typeof temaActual === 'function' && temaActual() === 'dark');
  var linea = function(label, data, color, orden){
    return { type: 'line', label: label, data: data, borderColor: color, backgroundColor: color, pointBackgroundColor: color,
      borderWidth: 2.5, pointRadius: 4, pointHoverRadius: 6, tension: 0.2, fill: false, order: orden,
      datalabels: { color: (typeof colorTextoSerie === 'function' ? colorTextoSerie(color) : color) } }; // Fase 345: texto >= 4,5:1
  };
  var ds = [
    linea('Total (llamadas + WhatsApp ingresados)', s.total, col.total, 1),
    linea('Llamadas ingresadas', s.llamadas, col.llamadas, 2),
    linea('WhatsApp ingresados', s.whatsapp, col.whatsapp, 3),
  ];
  // B3 (canal): con «Llamadas» o «WhatsApp» queda solo esa línea.
  if(canal === 'llamadas') ds = [ds[1]];
  else if(canal === 'whatsapp') ds = [ds[2]];
  var o = loFmt(lo());
  o.plugins.legend = { position: 'bottom', labels: { font: { size: 12 }, boxWidth: 12, padding: 10, usePointStyle: true, color: leyendaColorTexto() } };
  o.plugins.datalabels = Object.assign({}, o.plugins.datalabels, { align: 'top', anchor: 'center', offset: 4,
    display: function(ctx){ return ctx.chart && ctx.chart.width > 600 ? true : 'auto'; },
    formatter: function(v){ return v===null||v===undefined ? '' : gdFmtValor(v); } });
  o.scales.y.beginAtZero = true;
  o.scales.y.grace = '12%';
  o.layout = { padding: { top: 20, left: 10, right: 30 } }; // la ultima etiqueta no se corta en el celular
  _gdChart('tt-c-'+i, { type: 'line', data: { labels: filas.map(function(f){ return mesNombreLargo(f.mes); }), datasets: ds }, options: o });
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { totalTraficoSumaFilas: totalTraficoSumaFilas, totalTraficoMuestraCitas: totalTraficoMuestraCitas, totalTraficoFilaCanal: totalTraficoFilaCanal, totalTraficoCanalTexto: totalTraficoCanalTexto, totalTraficoCanalAplica: totalTraficoCanalAplica, totalTraficoNotaColas: totalTraficoNotaColas, TT_CANALES: TT_CANALES };
}
