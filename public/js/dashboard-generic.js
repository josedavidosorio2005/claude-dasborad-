// dashboard-generic.js — InConexion Platform. FASE 3.
// Un unico modulo que renderiza CUALQUIER dashboard de cliente a partir de su
// configuracion (GET /api/dashboard/<cliente> -> {config, secciones:cargas}).
// Ya no hay un archivo JS por cliente: crear un dashboard = crear su config.
//
// Tipos de panel: kpi_row | line | bar | pie | combo | tabla | calidad_kpis | calidad_pie
// Ver server/dashboard-config-seed.js para la forma de la config y las "fuentes".

var _gd = {
  cliente: null, config: null, cargas: {}, periodos: [],
  compSel: '', vistaSel: '', tab: null, subtab: null, charts: {},
  // Fase 167: meses elegidos en el filtro "Meses" ([] = todos). Solo cambia
  // las graficas/tablas por mes (gdFiltrarPorMes), nunca el MES de arriba.
  mesesSel: []
};

var _GD_MESES = ['Ene','Feb','Mar','Abr','May','Jun','Jul','Ago','Sep','Oct','Nov','Dic'];
function _gdNum(v){ var n = typeof v==='number'?v:Number(v); return Number.isFinite(n)?n:0; }
// Fase 207: meses de MESES para el nombre del archivo exportado ("Sep-26" o "Ago-26_a_Oct-26").
function _gdMesesLblExport(){
  var m = (typeof gdMesesTarjetasActual === 'function') ? gdMesesTarjetasActual() : [];
  if(!m.length) return 's/d';
  return m.length === 1 ? _gdMesLbl(m[0]) : _gdMesLbl(m[0]) + '_a_' + _gdMesLbl(m[m.length-1]);
}
function _gdMesLbl(p){ var x=String(p||'').split('-'); return x.length<2?(p||''):((_GD_MESES[parseInt(x[1],10)-1]||x[1])+'-'+x[0].slice(2)); }
// Fase 147: dia con el mes en letras ('15 sep'), ver periodoLegible.
function _gdDiaLbl(f){ return (typeof fechaDiaCorta === 'function') ? fechaDiaCorta(String(f||'')) : String(f||''); }
// Fase 147: mes con nombre completo ('Septiembre 2026') para lo que se VE
// (avisos, comparacion, titulo del PDF). _gdMesLbl (corto) queda solo para
// nombres de archivo exportado y datos de exportacion.
function _gdMesLargo(p){ return (typeof mesNombreLargo === 'function') ? mesNombreLargo(p) : _gdMesLbl(p); }
function _gdUp(v){ return String(v==null?'':v).trim().toUpperCase().replace(/\s+/g,''); }

function _gdFmt(v, formato){
  var n = _gdNum(v);
  if(formato==='porcentaje') return (n % 1 !== 0 ? n.toFixed(2) : n) + '%';
  if(formato==='decimal') return (Math.round(n*100)/100).toLocaleString('es-CO');
  if(formato==='tiempo_mmss'){ var t=Math.round(n), m=Math.floor(t/60), s=t%60; return m+':'+(s<10?'0':'')+s; } // auditoría 18/12: sin «1:60»
  return Math.round(n).toLocaleString('es-CO'); // entero / miles
}

// ── Umbrales de semaforo (color por dato) ───────────────────
// Configurables desde el panel de administracion (tabla umbrales_semaforo,
// pantalla "Umbrales", public/js/umbrales.js), leidos aqui sin ningun
// codigo/valor quemado. Se recargan cada vez que se abre un dashboard (la
// lista es chica) para que un cambio de umbral se vea al instante, sin
// desplegar ni tener que limpiar cache. Reemplaza las 3 implementaciones de
// color que existian antes (k.semaforo binario, barra de meta hardcodeada,
// promedio de Calidad hardcodeado): todas pasan ahora por _gdSemaforoColor.
var _gdUmbrales = [];
// Lentitud 07/12/2026: al abrir un tablero, _gdBootstrap y loadCalData (Calidad) los pedían dos veces casi a la vez.
// Se reusa la misma petición (en curso o de hace menos de 3 s); la pantalla Umbrales la olvida al cargar, guardar o
// borrar (renderUmbralesSection), así que un cambio de umbral se sigue viendo al instante.
var _gdUmbralesTarea = null, _gdUmbralesHora = 0;
function _gdUmbralesOlvidar(){ _gdUmbralesTarea = null; }
function _gdCargarUmbrales(){
  var ahora = Date.now();
  if(_gdUmbralesTarea && ahora - _gdUmbralesHora < 3000) return _gdUmbralesTarea;
  _gdUmbralesHora = ahora;
  var tarea = (async function(){
    try{ _gdUmbrales = (await apiRequest('GET','/umbrales')) || []; }
    catch(e){ _gdUmbrales = []; if(_gdUmbralesTarea === tarea) _gdUmbralesTarea = null; }
    return _gdUmbrales;
  })();
  _gdUmbralesTarea = tarea;
  return tarea;
}
// Identificador de metrica: k.metrica explicito si existe (recomendado), si
// no se deriva del titulo. Logica pura compartida en semaforo-logic.js (con
// pruebas en server/tests/semaforo-logic.test.js) para no duplicarla.
function _gdMetricaKey(k){
  if(k && k.metrica) return k.metrica;
  return semaforoMetricaKey((k && k.titulo) || '');
}
function _gdUmbralPara(metrica, campana){
  return semaforoUmbralPara(_gdUmbrales, metrica, campana);
}
// 'verde'|'amarillo'|'rojo' segun el umbral configurado, o null si no hay
// umbral para esa metrica (no se inventa color sin config).
function _gdSemaforoColor(valor, k, campanaOverride){
  var metrica = _gdMetricaKey(k);
  var campana = campanaOverride || (k && k.campana) || _gd.cliente;
  return semaforoColorDe(valor, _gdUmbralPara(metrica, campana));
}
function _gdSemaforoClase(color){
  return semaforoClaseCss(color);
}

// ── Resolucion de una "fuente" de datos ─────────────────────
function _gdSeccionCargas(s){ return (_gd.cargas && _gd.cargas[s]) || []; }
// Fase 207: las cargas genericas siguen a MESES (Todos = todas). Una sola
// carga solo si hay UN mes; con varios, _gdCargasDeMeses y la suma.
function _gdCargasDeMeses(s){
  var meses = gdMesesTarjetasActual();
  return _gdSeccionCargas(s).filter(function(c){ return meses.indexOf(String(c.periodo).slice(0, 7)) !== -1; })
    .sort(function(a,b){ return a.periodo.localeCompare(b.periodo); });
}
function _gdCargaMes(s){
  var arr = _gdCargasDeMeses(s);
  return arr.length === 1 ? arr[0] : null;
}
// Formatos de KPI que se pueden sumar entre meses (conteos). Un % / decimal
// / tiempo sin formula no se suma: la tarjeta pide elegir un solo mes.
var GD_FORMATOS_SUMABLES = ['entero', 'miles', undefined, null, ''];
// Suma de un campo (o de los dos terminos de su formula) en las filas
// elegidas de varias cargas; null si no se puede sumar.
function _gdSumarCargas(cargas, f, formato){
  if(!cargas.length) return null;
  if(f.formula){
    var sa = 0, sb = 0, hay = false;
    cargas.forEach(function(c){
      var row = _gdPickFila(c.filas);
      if(!row || row[f.a] === null || row[f.a] === undefined || row[f.b] === null || row[f.b] === undefined) return;
      sa += _gdNum(row[f.a]); sb += _gdNum(row[f.b]); hay = true;
    });
    if(!hay) return null;
    var tot = {}; tot[f.a] = sa; tot[f.b] = sb;
    return _gdEvalCampo(tot, f);
  }
  if(GD_FORMATOS_SUMABLES.indexOf(formato) === -1) return null;
  var suma = 0, alguno = false;
  cargas.forEach(function(c){ var v = _gdEvalCampo(_gdPickFila(c.filas), f); if(v !== null && v !== undefined){ suma += v; alguno = true; } });
  return alguno ? suma : null;
}
function _gdVistaFiltro(){
  var v = _gd.config && _gd.config.vista;
  if(!v || !_gd.vistaSel) return null;
  return { campo: v.campo, valor: _gd.vistaSel };
}
function _gdFilaMatch(row, filtro){
  if(!filtro) return true;
  return Object.keys(filtro).every(function(k){ return _gdUp(row[k]) === _gdUp(filtro[k]); });
}
function _gdPickFila(filas){
  var vf = _gdVistaFiltro();
  if(vf){ var m = (filas||[]).filter(function(r){ return _gdUp(r[vf.campo])===_gdUp(vf.valor); }); return m[0] || null; }
  return (filas && filas[0]) || null;
}
function _gdEvalCampo(row, f){
  if(!row) return null;
  if(f.formula){
    // Fase 75 (hallazgo Fase 74, pendiente A2): si el mes no trae `a` o `b`,
    // _gdNum los volvia 0 en vez de tratarlos como "sin dato" -- un panel de
    // formula (Ordenamiento Medico, Recuperacion de Cancelados, STA por mes,
    // etc.) pintaba un 0% o una resta/suma parcial en vez de un hueco ("—").
    // Mismo criterio que ya usan _gdRenderNotaKpi (linea 943) y el nota_kpi
    // de _gdExportarTabDatos (linea 1079): null si falta cualquiera de los
    // dos campos (o si `b` es 0, division invalida).
    var rawA = row[f.a], rawB = row[f.b];
    var faltaA = rawA === null || rawA === undefined;
    var faltaB = rawB === null || rawB === undefined;
    var a = _gdNum(rawA), b = _gdNum(rawB);
    if(f.formula === 'a+b') return (faltaA || faltaB) ? null : a + b;
    if(f.formula === 'a-b') return (faltaA || faltaB) ? null : a - b;
    if(f.formula === 'a/b*100') return (faltaA || faltaB || !b) ? null : Math.round((a/b)*1000)/10;
    if(f.formula === 'a/b') return (faltaA || faltaB || !b) ? null : a/b;
    return null;
  }
  return _gdNum(row[f.campo]);
}

// Devuelve { scalar } o { labels:[], values:[] }.
// `extra` (opcional, solo aplica a modo:'filas'): { categorias:[...] } para
// quedarse solo con esas categorias de f.x (pie/bar por categoria), o
// { desde, hasta } para acotar por f.x==='fecha' (lineas diarias) — el
// filtro nuevo de graficas de Gestion de base (gd-filtro-logic.js), ademas
// del `f.filtro` de igualdad exacta que ya existia. Sin `extra`, el
// comportamiento es identico al de antes de este cambio.
function _gdResolver(f, extra){
  if(!f) return { scalar: null };
  var vf = _gdVistaFiltro();

  if(f.modo === 'serie'){
    var cargas = _gdSeccionCargas(f.s).slice().sort(function(a,b){ return a.periodo.localeCompare(b.periodo); });
    var labels = cargas.map(function(c){ return _gdMesLargo(c.periodo); });
    var values = cargas.map(function(c){ return _gdEvalCampo(_gdPickFila(c.filas), f); });
    if(f.transform === 'incremento'){
      values = values.map(function(v,i){ return i===0 ? null : (values[i-1] ? Math.round(((_gdNum(v)-_gdNum(values[i-1]))/_gdNum(values[i-1]))*100) : null); });
    }
    // Fase 167: filtro "Meses" -- despues del incremento, que se sigue
    // midiendo contra el mes anterior real (no contra el ultimo elegido).
    if(_gdMeses().length){
      var idx = gdFiltrarPorMes(cargas.map(function(c, k){ return { p: c.periodo, k: k }; }), function(x){ return x.p; }, _gdMeses())
        .map(function(x){ return x.k; });
      labels = idx.map(function(k){ return labels[k]; });
      values = idx.map(function(k){ return values[k]; });
    }
    return { labels: labels, values: values };
  }

  if(f.modo === 'ultimo'){
    // Fase 207: un mes = esa carga; varios = suma (formula: con sus dos
    // terminos sumados); un % o promedio sin formula -> null + unMes.
    var cargasU = _gdCargasDeMeses(f.s);
    if(cargasU.length <= 1) return { scalar: cargasU.length ? _gdEvalCampo(_gdPickFila(cargasU[0].filas), f) : null };
    var sumU = _gdSumarCargas(cargasU, f, extra && extra.formato);
    return { scalar: sumU, unMes: sumU === null && !f.formula && GD_FORMATOS_SUMABLES.indexOf(extra && extra.formato) === -1 };
  }

  if(f.modo === 'filas'){
    var xk = f.x || 'fecha';

    // `f.anual`: en vez de la carga de UN mes, junta las filas de TODAS las
    // cargas del año (gdCargasDelAnio, gd-filtro-logic.js) y agrupa-suma por
    // xk. Para series "(año)" que el PDF pide acumuladas (ej. Ordenes STA
    // por servicio/estado), no solo el ultimo mes cargado.
    if(f.anual){
      var anio = gdAnioDeMes(gdMesesTarjetasActual().slice(-1)[0] || null); // Fase 207: año del ultimo mes de MESES
      var cargasAnio = gdCargasDelAnio(_gdSeccionCargas(f.s), anio);
      var sumas = {}, orden = [];
      cargasAnio.forEach(function(c){
        (c.filas||[]).filter(function(r){ return _gdFilaMatch(r, f.filtro) && (!vf || _gdUp(r[vf.campo])===_gdUp(vf.valor)); })
          .forEach(function(r){
            var k = r[xk];
            if(k === undefined || k === null || k === '') return;
            if(sumas[k] === undefined){ sumas[k] = 0; orden.push(k); }
            sumas[k] += _gdEvalCampo(r, f) || 0;
          });
      });
      return { labels: orden, values: orden.map(function(k){ return sumas[k]; }) };
    }

    // Fase 207: las filas de TODAS las cargas de MESES; con varios meses y
    // un eje que no es fecha, se agrupan por categoria (suma; formula con
    // sus terminos sumados).
    var cargas2 = _gdCargasDeMeses(f.s);
    var filas = [];
    cargas2.forEach(function(c){ filas = filas.concat(c.filas || []); });
    filas = filas.filter(function(r){
      return _gdFilaMatch(r, f.filtro) && (!vf || _gdUp(r[vf.campo])===_gdUp(vf.valor));
    });
    if(cargas2.length > 1 && xk !== 'fecha') filas = gdAgruparFilasPorCategoria(filas, xk, f);
    // filtroCampo (panel con filtro por una columna distinta al eje X, ej. un
    // pie de tipificacion por 'tipificacion' filtrable por 'linea') pisa xk
    // solo para saber QUE columna filtrar — el eje X del grafico sigue siendo xk.
    var campoFiltro = (extra && extra.filtroCampo) || xk;
    if(extra && extra.categorias) filas = gdFiltrarFilasCategorias(filas, campoFiltro, extra.categorias);
    if(extra && (extra.desde || extra.hasta)) filas = gdFiltrarFilasRangoFechas(filas, extra.desde, extra.hasta);
    var esFecha = xk === 'fecha';
    if(esFecha) filas = filas.slice().sort(function(a,b){ return String(a.fecha).localeCompare(String(b.fecha)); });
    return {
      labels: filas.map(function(r){ return esFecha ? _gdDiaLbl(r[xk]) : r[xk]; }),
      values: filas.map(function(r){ return _gdEvalCampo(r, f); })
    };
  }

  if(f.modo === 'agregado'){
    var rows = [];
    _gdCargasDeMeses(f.s).forEach(function(c){ rows = rows.concat(c.filas || []); }); // Fase 207
    rows = rows.filter(function(r){
      return _gdFilaMatch(r, f.filtro) && (!vf || _gdUp(r[vf.campo])===_gdUp(vf.valor));
    });
    var total = 0, count = 0;
    rows.forEach(function(r){ (f.campos || [f.campo]).forEach(function(k){ total += _gdNum(r[k]); count++; }); });
    return { scalar: f.op === 'promedio' ? (count ? total/count : 0) : total };
  }

  // Suma de un campo across TODAS las cargas del año (gdCargasDelAnio) — KPI
  // anual con texto (ej. "Efectividad del año" de ordenamiento medico 3P).
  if(f.modo === 'anual'){
    var anioK = gdAnioDeMes(gdMesesTarjetasActual().slice(-1)[0] || null); // Fase 207
    var cargasK = gdCargasDelAnio(_gdSeccionCargas(f.s), anioK);
    var totalK = 0;
    cargasK.forEach(function(c){
      (c.filas||[]).filter(function(r){ return _gdFilaMatch(r, f.filtro) && (!vf || _gdUp(r[vf.campo])===_gdUp(vf.valor)); })
        .forEach(function(r){ totalK += _gdEvalCampo(r, f) || 0; });
    });
    return { scalar: cargasK.length ? totalK : null };
  }

  // AHT real de Trafico de Llamadas (Wolkvox) para el mes seleccionado
  // (Fase 207: los meses de MESES; antes `_gd.mesSel` o el mas reciente
  // elegido) -- Fase 65: reemplaza el dato manual de Gestion de base
  // (`aht_segundos`) en 6 clientes, para que la tarjeta "AHT Promedio" de
  // la franja global sea la MISMA fuente y formula que la sub-pestaña
  // "AHT" del panel de Trafico (traficoAhtPromedioPeriodo,
  // trafico-logic.js). `_trafico[f.campana]` lo precarga _gdBootstrap
  // (mismo patron que ya usa loadCalData para Calidad) antes de llamar a
  // renderGenericKpis, asi que estos datos ya estan en cache para cuando
  // se llega aqui. Sin datos de Wolkvox para el mes -> scalar:null, que
  // ya renderiza como "—" (_gdKpiCardHtml), nunca un 0 que parezca real.
  if(f.modo === 'trafico_aht'){
    var campanaAht = f.campana || _gd.cliente;
    var datosAht = (typeof _trafico !== 'undefined' && _trafico[campanaAht]) ? _trafico[campanaAht] : null;
    if(!datosAht || !datosAht.filas || !datosAht.filas.length) return { scalar: null };
    // Fase 207: los dias de los meses de MESES (ponderado por contestadas).
    var mesesTarjAht = gdMesesTarjetasActual();
    var filasMesAht = datosAht.filas.filter(function(r){ return mesesTarjAht.indexOf(String(r.fecha).slice(0,7)) !== -1; });
    if(!filasMesAht.length) return { scalar: null };
    return { scalar: (typeof traficoAhtPromedioPeriodo === 'function') ? traficoAhtPromedioPeriodo(filasMesAht) : null };
  }

  return { scalar: null };
}

// ── Preferencia de visualizacion por usuario (no altera la config del admin) ──
// Cada visor puede cambiar el tipo de grafico de un panel para SU vista.
// Se guarda por cliente en localStorage; los demas siguen viendo la config real.
function _gdPrefsKey(){ return 'gdprefs:' + (_gd.cliente || ''); }
function _gdPrefs(){
  try{ return JSON.parse(localStorage.getItem(_gdPrefsKey()) || '{}') || {}; }catch(e){ return {}; }
}
function _gdSetPref(panelKey, tipo){
  var p = _gdPrefs();
  if(tipo) p[panelKey] = tipo; else delete p[panelKey];
  try{ localStorage.setItem(_gdPrefsKey(), JSON.stringify(p)); }catch(e){}
}
function _gdPanelKey(i){ return _gd.tab + '|' + i; }
// Tipo efectivo de un panel: preferencia del visor si existe, si no la de la config.
function _gdPanelTipo(p, i){
  var pref = _gdPrefs()[_gdPanelKey(i)];
  var permitidos = { line:1, bar:1, area:1 };
  if(pref && permitidos[pref]) return pref;
  return p.tipo;
}
function _gdCyclePanelTipo(i, tipo){
  _gdSetPref(_gdPanelKey(i), tipo);
  var tab = (_gd.config.layout.tabs || []).find(function(t){ return t.key === _gd.tab; });
  if(tab) _gdRenderPanel(tab.panels[i], i);
  // refrescar los botones activos
  var tools = document.querySelector('#gd-c' + i);
  if(tools){
    var card = tools.closest('.aurora-card');
    if(card) card.querySelectorAll('.gd-panel-tools button').forEach(function(b){
      b.classList.toggle('on', b.dataset.t === tipo);
    });
  }
}

// ── Filtro por panel (categorias o rango de fechas) — Gestion de base ──
// Extiende de forma consistente el patron combinable de Trafico de Llamadas
// (skill + Desde/Hasta) a los pie/bar/line que leen filas de un Excel
// (modo:'filas'): pie/bar sobre un campo categorico -> filtro de que
// categorias incluir; line sobre 'fecha' -> filtro Desde/Hasta. Nunca se
// inventa un filtro sobre un panel que no usa modo:'filas' (series
// mensuales, KPIs escalares, combos de 2 barras fijas quedan intactos).
var _gdCatFiltro = {};    // por 'tab|indice': { incluidas:[...] }
var _gdFechaFiltro = {};  // por 'tab|indice': { desde, hasta }
var _gdSerieFiltro = {};  // por 'tab|indice': { label } — panel con filtroSerie:true
var _gdUnicoFiltro = {};  // por 'tab|indice': { valor } — panel con filtroCampo + filtroUnico:true

// 'categoria' | 'fecha' | 'serie' | 'unico' | null, segun el panel.
//  - p.filtroSerie (panel line/bar con >1 serie): 'serie' — un selector que
//    elige CUAL serie dibujar (ej. Salida: Linea General / Linea 3P), en vez
//    de mostrarlas todas juntas.
//  - p.filtroCampo + p.filtroUnico (pie/line sobre modo:'filas'): 'unico' —
//    un selector de UN SOLO valor de esa columna a la vez (ej. pie de
//    Tipificacion, x:'tipificacion', UNA linea 3P/General a la vez) — evita
//    que la misma categoria aparezca duplicada en la leyenda cuando ambas
//    lineas comparten nombres (el bug que este tipo corrige).
//  - p.filtroCampo sin filtroUnico: 'categoria' (multi-select, filtrando por
//    esa columna en vez del eje X del grafico) — se mantiene para paneles
//    que de verdad quieran combinar varios valores a la vez.
//  - si no, el criterio de siempre: x==='fecha' -> 'fecha', si no 'categoria'.
function _gdPanelFiltroTipo(p){
  if(p.filtroSerie && p.series && p.series.length > 1) return 'serie';
  var f = p.tipo === 'pie' ? p.fuente : (p.series && p.series[0] && p.series[0].fuente);
  // f.anual (agregado multi-periodo, ver _gdResolver) no soporta el filtro
  // de categorias de `extra` -- no se dibuja una barra de filtro que no
  // haria nada.
  if(!f || f.modo !== 'filas' || f.anual) return null;
  if(p.filtroCampo && p.filtroUnico) return 'unico';
  if(p.filtroCampo) return 'categoria';
  var xk = f.x || (p.tipo === 'pie' ? 'categoria' : 'fecha');
  return xk === 'fecha' ? 'fecha' : 'categoria';
}
function _gdPanelFuentes(p){
  if(p.tipo === 'pie') return p.fuente ? [p.fuente] : [];
  return (p.series||[]).map(function(s){ return s.fuente; }).filter(Boolean);
}
function _gdFilasBaseParaFiltro(p){
  var f = _gdPanelFuentes(p)[0];
  if(!f) return { filas: [], campo: 'categoria' };
  var carga = _gdCargaMes(f.s);
  var vf = _gdVistaFiltro();
  var filas = (carga ? carga.filas||[] : []).filter(function(r){
    return _gdFilaMatch(r, f.filtro) && (!vf || _gdUp(r[vf.campo])===_gdUp(vf.valor));
  });
  return { filas: filas, campo: p.filtroCampo || f.x || 'categoria' };
}
function _gdRenderFiltroBar(p, i, tipo){
  var host = document.getElementById('gd-f'+i);
  if(!host) return;
  var key = _gdPanelKey(i);

  if(tipo === 'serie'){
    var estadoS = _gdSerieFiltro[key] || {};
    var actual = gdSerieSeleccionada(p.series, estadoS.label);
    host.innerHTML = '<div class="gd-panel-filtro">' +
      '<div><label for="gd-serief-'+i+'">Línea</label><select id="gd-serief-'+i+'">' +
        p.series.map(function(s){ return '<option value="'+esc(s.label)+'"'+(actual && actual.label===s.label?' selected':'')+'>'+esc(s.label)+'</option>'; }).join('') +
      '</select></div>' +
      '<button class="btn-sm" data-onclick="_gdAplicarFiltroPanel('+i+')">Aplicar</button>' +
    '</div>';
    return;
  }

  var base = _gdFilasBaseParaFiltro(p);

  if(tipo === 'unico'){
    var disponiblesU = gdValoresDistintos(base.filas, base.campo);
    var actualU = gdValorFiltroUnico(disponiblesU, (_gdUnicoFiltro[key]||{}).valor);
    host.innerHTML = '<div class="gd-panel-filtro">' +
      '<div><label for="gd-unicof-'+i+'">Línea</label><select id="gd-unicof-'+i+'">' +
        disponiblesU.map(function(v){ return '<option value="'+esc(v)+'"'+(v===actualU?' selected':'')+'>'+esc(v)+'</option>'; }).join('') +
      '</select></div>' +
      '<button class="btn-sm" data-onclick="_gdAplicarFiltroPanel('+i+')">Aplicar</button>' +
    '</div>';
    return;
  }

  if(tipo === 'categoria'){
    var disponibles = gdValoresDistintos(base.filas, base.campo);
    var estado = _gdCatFiltro[key] || {};
    var incluidas = (estado.incluidas && estado.incluidas.length) ? estado.incluidas : disponibles;
    host.innerHTML = '<div class="gd-panel-filtro">' +
      '<div><label for="gd-catf-'+i+'">Categorias</label><select multiple id="gd-catf-'+i+'" size="'+Math.min(5, Math.max(2, disponibles.length))+'">' +
        disponibles.map(function(v){ return '<option value="'+esc(v)+'"'+(incluidas.indexOf(v)!==-1?' selected':'')+'>'+esc(v)+'</option>'; }).join('') +
      '</select></div>' +
      '<button class="btn-sm" data-onclick="_gdAplicarFiltroPanel('+i+')">Aplicar</button>' +
    '</div>';
    return;
  }

  // 'fecha'
  var fechas = base.filas.map(function(r){ return r.fecha; }).filter(Boolean).sort();
  var minF = fechas[0] || '', maxF = fechas[fechas.length-1] || '';
  var estadoF = _gdFechaFiltro[key] || {};
  var desde = estadoF.desde || minF, hasta = estadoF.hasta || maxF;
  host.innerHTML = '<div class="gd-panel-filtro">' +
    '<div><label for="gd-fechaf-desde-'+i+'">Desde</label><input type="date" id="gd-fechaf-desde-'+i+'" value="'+esc(desde)+'" min="'+esc(minF)+'" max="'+esc(maxF)+'"></div>' +
    '<div><label for="gd-fechaf-hasta-'+i+'">Hasta</label><input type="date" id="gd-fechaf-hasta-'+i+'" value="'+esc(hasta)+'" min="'+esc(minF)+'" max="'+esc(maxF)+'"></div>' +
    '<button class="btn-sm" data-onclick="_gdAplicarFiltroPanel('+i+')">Aplicar</button>' +
  '</div>';
}
function _gdExtraFiltroPanel(p, i){
  var tipo = _gdPanelFiltroTipo(p);
  if(tipo === 'unico'){
    var baseU = _gdFilasBaseParaFiltro(p);
    var disponiblesU = gdValoresDistintos(baseU.filas, baseU.campo);
    var valorU = gdValorFiltroUnico(disponiblesU, (_gdUnicoFiltro[_gdPanelKey(i)]||{}).valor);
    return { categorias: valorU ? [valorU] : [], filtroCampo: p.filtroCampo };
  }
  if(tipo === 'categoria') return { categorias: (_gdCatFiltro[_gdPanelKey(i)]||{}).incluidas, filtroCampo: p.filtroCampo };
  if(tipo === 'fecha') return _gdFechaFiltro[_gdPanelKey(i)] || {};
  return null;
}
function _gdAplicarFiltroPanel(i){
  var tab = (_gd.config.layout.tabs || []).find(function(t){ return t.key === _gd.tab; });
  if(!tab) return;
  var p = tab.panels[i];
  var tipo = _gdPanelFiltroTipo(p);
  var key = _gdPanelKey(i);
  if(tipo === 'unico'){
    var selU = document.getElementById('gd-unicof-'+i);
    _gdUnicoFiltro[key] = { valor: selU ? selU.value : '' };
  } else if(tipo === 'categoria'){
    var sel = document.getElementById('gd-catf-'+i);
    var incluidas = sel ? Array.prototype.filter.call(sel.options, function(o){ return o.selected; }).map(function(o){ return o.value; }) : [];
    _gdCatFiltro[key] = { incluidas: incluidas };
  } else if(tipo === 'fecha'){
    var d = document.getElementById('gd-fechaf-desde-'+i);
    var h = document.getElementById('gd-fechaf-hasta-'+i);
    _gdFechaFiltro[key] = { desde: d ? d.value : '', hasta: h ? h.value : '' };
  } else if(tipo === 'serie'){
    var selS = document.getElementById('gd-serief-'+i);
    _gdSerieFiltro[key] = { label: selS ? selS.value : '' };
  }
  _gdRenderPanel(p, i);
}

// ── Analisis: valor del periodo de comparacion (periodo anterior o el elegido) ──
// Para una fuente 'ultimo', devuelve el escalar del periodo con el que se compara:
//   - si el usuario eligio "Comparar contra", ese periodo exacto (o el ultimo <=).
//   - si no, el periodo inmediatamente anterior al que se esta viendo.
function _gdResolverComp(f){
  // Fase 207: comparar solo tiene sentido con UN mes marcado en MESES.
  if(!f || f.modo !== 'ultimo' || !gdMesUnicoMarcado()) return { scalar: null, periodo: null };
  var actual = _gdCargaMes(f.s);
  if(!actual) return { scalar: null, periodo: null };
  var arr = _gdSeccionCargas(f.s).slice().sort(function(a,b){ return b.periodo.localeCompare(a.periodo); });
  var prev;
  if(_gd.compSel){
    prev = arr.filter(function(c){ return c.periodo <= _gd.compSel && c.periodo !== actual.periodo; })[0];
  }
  if(!prev){
    prev = arr.filter(function(c){ return c.periodo < actual.periodo; })[0];
  }
  return prev ? { scalar: _gdEvalCampo(_gdPickFila(prev.filas), f), periodo: prev.periodo } : { scalar: null, periodo: null };
}

// Variacion absoluta y % entre el valor actual y el de comparacion.
function _gdVariacion(cur, prev){
  if(cur === null || cur === undefined || prev === null || prev === undefined) return null;
  var abs = cur - prev;
  var pct = prev === 0 ? null : Math.round((abs / Math.abs(prev)) * 1000) / 10;
  return { abs: abs, pct: pct, sube: abs > 0, baja: abs < 0, plano: abs === 0 };
}

// Meta objetivo de un KPI: numero fijo, o una fuente { s, campo, modo }.
function _gdMetaValor(k){
  if(k.meta === null || k.meta === undefined) return null;
  if(typeof k.meta === 'number') return k.meta;
  var r = _gdResolver(k.meta);
  return r.scalar;
}

// ¿El valor esta fuera del rango esperado? k.alerta = { min?, max?, caidaPct? }
function _gdFueraDeRango(cur, prev, k){
  var a = k.alerta;
  if(!a || cur === null || cur === undefined) return false;
  if(a.min !== undefined && a.min !== null && cur < a.min) return true;
  if(a.max !== undefined && a.max !== null && cur > a.max) return true;
  if(a.caidaPct !== undefined && a.caidaPct !== null && prev !== null && prev !== undefined && prev > 0){
    if(((prev - cur) / prev) * 100 >= a.caidaPct) return true;
  }
  return false;
}

// HTML de una tarjeta KPI "de BI": valor grande, tendencia vs comparacion,
// avance de meta y borde de alerta si esta fuera de rango.
function _gdKpiCardHtml(k){
  var resK = _gdResolver(k.fuente, { formato: k.formato });
  var cur = resK.scalar;
  var comp = _gdResolverComp(k.fuente);
  var prev = comp.scalar;
  var vari = _gdVariacion(cur, prev);
  var meta = _gdMetaValor(k);
  var alerta = _gdFueraDeRango(cur, prev, k);
  var mejorBaja = k.mejorDireccion === 'baja'; // para % inasistencia, abandono, costo…

  var txt = (cur === null || cur === undefined) ? '—' : _gdFmt(cur, k.formato);
  var semColor = _gdSemaforoColor(cur, k);
  var cls, semBadge = '';
  if(semColor){
    cls = _gdSemaforoClase(semColor);
    semBadge = (typeof semaforoBadgeHtml === 'function') ? semaforoBadgeHtml(semColor) : '';
  } else if(k.semaforo && cur !== null && cur !== undefined){
    // Compatibilidad: KPI con el semaforo binario viejo (un solo umbral
    // quemado en la config) y sin fila en umbrales_semaforo todavia.
    var binOk = _gdNum(cur) >= k.semaforo;
    cls = binOk ? 'kpi-green' : 'kpi-red';
    semBadge = (typeof semaforoBadgeHtml === 'function') ? semaforoBadgeHtml(binOk ? 'verde' : 'rojo') : '';
  } else {
    cls = k.cls || '';
  }

  var trendHtml = '';
  if(vari){
    var bueno = vari.plano ? null : (mejorBaja ? vari.baja : vari.sube);
    var tcls = vari.plano ? 'gd-tr-flat' : (bueno ? 'gd-tr-up' : 'gd-tr-down');
    var arrow = vari.plano ? '→' : (vari.sube ? '▲' : '▼');
    var pctTxt = vari.pct === null ? '' : (vari.pct > 0 ? '+' : '') + vari.pct + '%';
    var absTxt = _gdFmt(Math.abs(vari.abs), k.formato);
    trendHtml = '<div class="gd-kpi-trend ' + tcls + '">' + arrow + ' ' + (pctTxt ? pctTxt + ' ' : '') +
      '<span>(' + (vari.abs >= 0 ? '+' : '-') + absTxt + ') vs ' + (comp.periodo ? _gdMesLargo(comp.periodo) : 'periodo anterior') + '</span></div>';
  }

  var metaHtml = '';
  var av = gdPorcentajeMeta(cur, meta);
  if(av !== null){
    var avColor = _gdSemaforoColor(av, { metrica: 'cumplimiento_meta' });
    var mcls = avColor==='verde' ? 'gd-meta-ok' : avColor==='amarillo' ? 'gd-meta-warn' : avColor==='rojo' ? 'gd-meta-bad'
      : (av >= 100 ? 'gd-meta-ok' : (av >= 80 ? 'gd-meta-warn' : 'gd-meta-bad')); // sin umbral configurado: mismo default de siempre
    metaHtml = '<div class="gd-kpi-meta ' + mcls + '"><span class="gd-meta-bar"><i style="width:' +
      Math.max(0, Math.min(100, av)) + '%"></i></span>' + av + '% de la meta (' + _gdFmt(meta, k.formato) + ')</div>';
  }

  return '<div class="aurora-kpi gd-kpi ' + cls + (alerta ? ' gd-kpi-alerta' : '') + '">' +
    (alerta ? '<div class="gd-kpi-flag" title="Valor fuera del rango esperado">⚠</div>' : '') +
    '<div class="kv">' + semBadge + txt + '</div><div class="kl">' + esc(k.titulo) + '</div>' +
    (resK.unMes ? '<div class="gd-kpi-nota">Elige un solo mes en MESES para ver este dato.</div>' : '') +
    trendHtml + metaHtml + '</div>';
}

// ── Chart helpers (reutiliza lo/loBar/loPie/paleta de charts.js) ──
function _gdChart(canvasId, cfg){
  var el = document.getElementById(canvasId);
  if(!el) return;
  if(_gd.charts[canvasId]){ try{ _gd.charts[canvasId].destroy(); }catch(e){} delete _gd.charts[canvasId]; }
  var empty = gdGraficaEstaVacia(cfg);
  // Fase 90 (hallazgo real: la pastilla de Nivel de Servicio de WhatsApp
  // quedaba en blanco, sin ningun mensaje, cuando su unica serie no tenia
  // dato para el periodo). Causa: este aviso solo se insertaba dentro de
  // un ancestro .aurora-card -- las sub-pestanas de Trafico (Resumen
  // aparte, Abandono/AHT/ASA y ATA/Nivel de Servicio, Fase 68) NUNCA
  // envuelven su canvas en .aurora-card (solo un titulo + .aurora-chart-
  // wrap), asi que el aviso nunca se insertaba y el area quedaba vacia.
  // Ahora cae al contenedor mas cercano que exista: .aurora-card si esta,
  // si no .aurora-chart-wrap (el padre directo del canvas, SIEMPRE
  // presente), si no el padre directo tal cual -- nunca queda sin donde
  // insertar el aviso.
  var contenedor = (el.closest && (el.closest('.aurora-card') || el.closest('.aurora-chart-wrap'))) || el.parentElement;
  var note = contenedor ? contenedor.querySelector('.oc-nodata') : null;
  // Fase 152 (B4): en movil/tableta, leyenda debajo y etiquetas del eje
  // inclinadas (filtros-movil-logic.js).
  if(typeof gdOpcionesGraficaLineas === 'function') gdOpcionesGraficaLineas(cfg); // 22/12/2026: líneas con las cifras a la vista (charts.js)
  if(typeof gdOpcionesGraficaMovil === 'function' && typeof window !== 'undefined') gdOpcionesGraficaMovil(cfg, window.innerWidth);
  _gdVerDatosBoton(el, canvasId, empty);
  if(empty){
    el.style.display = 'none';
    if(contenedor && !note){
      note = document.createElement('div');
      note.className = 'oc-nodata';
      note.style.cssText = 'text-align:center;color:var(--c-text-muted);font-size:0.8rem;padding:24px 8px';
      note.textContent = 'Sin datos cargados para este periodo';
      contenedor.appendChild(note);
    }
    return;
  }
  if(note) note.remove();
  el.style.display = '';
  _gdAgregarFraccionTooltip(cfg);
  _gd.charts[canvasId] = new Chart(el, cfg);
  if(typeof gdEtiquetarCanvasChart === 'function') gdEtiquetarCanvasChart(_gd.charts[canvasId]);
}

// ── Fase 152 (B9): fraccion "3 de 45" en los tooltips ────────
// Tortas/donas: "Sobresaliente: 3 de 45 (6,7 %)". Series de % que traen
// `fraccion: { num, den }` (ej. Nivel de atencion = contestadas de total):
// se agrega "(4.325 de 4.547)" al texto de siempre. El resto, sin cambios.
function _gdAgregarFraccionTooltip(cfg){
  if(typeof fraccionDePunto !== 'function' || !cfg || !cfg.data) return;
  var tipo = cfg.type;
  var ds = cfg.data.datasets || [];
  var esTorta = tipo === 'pie' || tipo === 'doughnut';
  if(!esTorta && !ds.some(function(d){ return d.fraccion; })) return;
  cfg.options = cfg.options || {};
  cfg.options.plugins = cfg.options.plugins || {};
  cfg.options.plugins.tooltip = cfg.options.plugins.tooltip || {};
  var cbs = cfg.options.plugins.tooltip.callbacks = cfg.options.plugins.tooltip.callbacks || {};
  var previo = cbs.label;
  cbs.label = function(ctx){
    var fr = fraccionDePunto(tipo, ctx.dataset, ctx.dataIndex);
    if(esTorta && !previo){
      var total = (ctx.dataset.data || []).reduce(function(a, v){ return a + (Number(v) || 0); }, 0);
      var pct = total ? Math.round((Number(ctx.raw) || 0) / total * 1000) / 10 : null;
      return (ctx.label ? ctx.label + ': ' : '') + (fr || String(ctx.raw)) + (pct === null ? '' : ' (' + String(pct).replace('.', ',') + ' %)');
    }
    var base = previo ? previo.call(this, ctx) : ((ctx.dataset.label ? ctx.dataset.label + ': ' : '') + ctx.formattedValue);
    if(Array.isArray(base)) base = base.join(' ');
    return fr && String(base).indexOf(fr) === -1 ? base + ' (' + fr + ')' : base;
  };
}

// ── Fase 152 (B9): "Ver datos" en cada grafica ───────────────
// Un boton pequeno debajo de cada grafica abre un dialogo con la tabla de
// los MISMOS numeros que ya tiene la grafica (no se pide nada al
// servidor), con el mismo formato del tooltip. Patron de dialogo A3b
// (motion-helpers.js, MOTION_DIALOGOS_SIMPLES). Sin onclick en linea.
function _gdTituloGrafica(el){
  // Fase 160: una grafica que comparte tarjeta con otra trae su propio titulo.
  if(el.getAttribute && el.getAttribute('data-titulo')) return el.getAttribute('data-titulo');
  var card = el.closest ? el.closest('.aurora-card') : null;
  var t = card ? card.querySelector('.aurora-card-title') : null;
  var txt = t ? t.textContent.trim() : '';
  return txt || 'la gráfica';
}
// Fase 341: el boton «Ver datos» va siempre debajo de la grafica Y de su leyenda, a la derecha.
// Una torta con la leyenda al lado (.cmp-torta) lo ponia en medio; la banda de colores de
// «Calificación definitiva por asesor» (.cmp-banda) quedaba debajo del boton.
var GD_VER_DATOS_CONTENEDOR = '.cmp-torta';
var GD_VER_DATOS_LEYENDA = '.cmp-banda, .cmp-pie-leg';
function _gdVerDatosAncla(wrap){
  var a = wrap;
  if(a.parentElement && a.parentElement.matches && a.parentElement.matches(GD_VER_DATOS_CONTENEDOR) && a.parentElement.parentElement) a = a.parentElement;
  while(a.nextElementSibling && a.nextElementSibling.matches && a.nextElementSibling.matches(GD_VER_DATOS_LEYENDA)) a = a.nextElementSibling;
  return a;
}
function _gdVerDatosBoton(el, canvasId, vacio){
  var wrap = (el.closest && el.closest('.aurora-chart-wrap')) || el.parentElement;
  if(!wrap || !wrap.parentElement) return;
  wrap = _gdVerDatosAncla(wrap);
  var btn = wrap.parentElement.querySelector('.btn-ver-datos[data-canvas="' + canvasId + '"]');
  if(!btn){
    btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'btn-sm btn-ver-datos';
    btn.setAttribute('data-canvas', canvasId);
    btn.setAttribute('aria-haspopup', 'dialog');
    btn.textContent = 'Ver datos';
    btn.addEventListener('click', function(){ abrirVerDatos(canvasId); });
    wrap.insertAdjacentElement('afterend', btn);
  }
  btn.setAttribute('aria-label', 'Ver datos de ' + _gdTituloGrafica(el));
  btn.hidden = !!vacio;
}
function abrirVerDatos(canvasId){
  var chart = _gd.charts[canvasId];
  var el = document.getElementById(canvasId);
  if(!chart || !el) return;
  var tipo = chart.config.type;
  var cbs = (chart.options.plugins && chart.options.plugins.tooltip && chart.options.plugins.tooltip.callbacks) || {};
  var horizontal = chart.options.indexAxis === 'y';
  var labels = chart.data.labels || [];
  var formatear = function(j, i, v){
    if(v === null || v === undefined) return '—';
    var ds = chart.data.datasets[j];
    var ctx = { chart: chart, dataset: ds, datasetIndex: j, dataIndex: i, raw: v, label: labels[i],
      formattedValue: (typeof v === 'number' ? v.toLocaleString('es-CO') : String(v)),
      parsed: (tipo === 'pie' || tipo === 'doughnut') ? v : (horizontal ? { x: v, y: i } : { x: i, y: v }) };
    var txt;
    try{ txt = typeof cbs.label === 'function' ? cbs.label.call({ chart: chart }, ctx) : ctx.formattedValue; }catch(e){ txt = ctx.formattedValue; }
    if(Array.isArray(txt)) txt = txt.join(' ');
    txt = sinPrefijoSerie(txt, ds.label);
    return sinPrefijoSerie(txt, labels[i]);
  };
  var titulo = _gdTituloGrafica(el);
  // Fase 205: una torta que agrupa en "Otras" trae su listado completo
  // (`verDatosTodas`): la tabla muestra una fila por categoria, sin "Otras".
  var completo = (tipo === 'pie' || tipo === 'doughnut') && chart.data.datasets[0] && chart.data.datasets[0].verDatosTodas;
  var tabla = completo
    ? { columnas: ['Categoría', 'Cantidad (%)'], filas: completo.filas.map(function(f){ return [f.etiqueta, tipificacionCantidadPct(f.cantidad, completo.total)]; }) }
    : verDatosTabla(chart.data, { formatear: formatear, primeraColumna: (el.dataset && el.dataset.verDatosCol) || ((tipo === 'pie' || tipo === 'doughnut') ? 'Categoría' : (horizontal ? 'Nombre' : 'Período')) }); // Fase OC6: data-ver-datos-col (opcional)
  document.getElementById('modal-ver-datos-title').textContent = 'Datos de ' + titulo;
  document.getElementById('ver-datos-tabla').innerHTML = verDatosHtml(tabla, 'Datos de ' + titulo);
  openModal('modal-ver-datos');
}
function cerrarVerDatos(){ closeModal('modal-ver-datos'); }
(function(){
  if(typeof document === 'undefined' || typeof document.getElementById !== 'function') return;
  var ov = document.getElementById('modal-ver-datos');
  var cerrar = document.getElementById('ver-datos-cerrar');
  if(!ov || !cerrar) return;
  cerrar.addEventListener('click', cerrarVerDatos);
  ov.addEventListener('click', function(e){ if(e.target === ov) cerrarVerDatos(); });
})();

// ── Fase 152 (B4): movil y tableta ───────────────────────────
// Sin tocar cada panel: un solo potenciador, que corre cada vez que el
// tablero dibuja algo (MutationObserver sobre #gd-overlay), hace dos cosas:
//  1) Filtros plegables: la fila de filtros de cada panel (la que contiene
//     su boton "Aplicar filtros") gana un boton "Filtros (N)" que solo se ve
//     en pantallas de 768 px o menos; ahi la fila arranca plegada y se
//     vuelve a plegar al aplicar. Lo que no es un filtro (Excel/PDF) queda
//     siempre a la vista. En escritorio no cambia nada.
//  2) Tablas anchas: toda tabla del tablero queda dentro de un contenedor
//     con su propio scroll horizontal (.gd-tabla-scroll); en movil la
//     primera columna queda fija. La pagina nunca hace scroll horizontal.
var _gdFiltrosSeq = 0;
function _gdCamposFiltro(fila){
  return Array.prototype.slice.call(fila.querySelectorAll('select, input')).filter(function(c){
    return c.type !== 'hidden' && c.type !== 'button' && c.type !== 'submit';
  }).map(function(c){ return { tipo: c.type, valor: c.value, marcado: c.checked }; });
}
function _gdEsBotonAplicar(b){
  return b.hasAttribute('data-calapply') || /^Aplicar( filtros)?$/.test((b.textContent || '').trim());
}
function _gdPlegarFiltros(raiz){
  Array.prototype.forEach.call(raiz.querySelectorAll('button'), function(b){
    if(!_gdEsBotonAplicar(b)) return;
    var fila = b.parentElement;
    if(fila && fila.classList.contains('ig')) fila = fila.parentElement;
    if(!fila || fila.getAttribute('data-filtros-plegables')) return;
    fila.setAttribute('data-filtros-plegables', '1');
    if(!fila.id) fila.id = 'gd-filtros-' + (++_gdFiltrosSeq);
    fila.classList.add('gd-filtros-plegables', 'gd-filtros-cerrado');
    Array.prototype.forEach.call(fila.children, function(h){
      var esFiltro = h.querySelector('select, input') || h.matches('select, input') || h === b || h.contains(b);
      if(!esFiltro) h.classList.add('gd-filtros-siempre');
    });
    var tog = document.createElement('button');
    tog.type = 'button';
    tog.className = 'btn-sm gd-filtros-toggle';
    tog.setAttribute('aria-expanded', 'false');
    tog.setAttribute('aria-controls', fila.id);
    var actualizar = function(){ tog.textContent = gdTextoBotonFiltros(gdContarFiltrosActivos(_gdCamposFiltro(fila))); };
    actualizar();
    tog.addEventListener('click', function(){
      var abrir = fila.classList.contains('gd-filtros-cerrado');
      fila.classList.toggle('gd-filtros-cerrado', !abrir);
      tog.setAttribute('aria-expanded', abrir ? 'true' : 'false');
    });
    fila.addEventListener('change', actualizar);
    b.addEventListener('click', function(){
      actualizar();
      fila.classList.add('gd-filtros-cerrado');
      tog.setAttribute('aria-expanded', 'false');
    });
    fila.parentElement.insertBefore(tog, fila);
  });
}
function _gdEnvolverTablas(raiz){
  Array.prototype.forEach.call(raiz.querySelectorAll('table'), function(t){
    var padre = t.parentElement;
    if(!padre) return;
    var cont = padre;
    if(!padre.classList.contains('gd-tabla-scroll')){
      var ox = window.getComputedStyle(padre).overflowX;
      if(ox === 'auto' || ox === 'scroll') padre.classList.add('gd-tabla-scroll');
      else {
        cont = document.createElement('div');
        cont.className = 'gd-tabla-scroll';
        padre.insertBefore(cont, t);
        cont.appendChild(t);
      }
    }
    _gdTablaScrollAccesible(cont);
  });
}
// Fase 164 (D-10): el contenedor con scroll entra en el orden del teclado y
// se anuncia con el titulo de su grafica o de su cuadro (sin el "?" de ayuda).
function _gdTablaScrollAccesible(cont){
  if(cont.hasAttribute('tabindex')) return;
  var cuadro = cont.closest('.gd-grafica') || cont.closest('.aurora-card');
  var tituloEl = cuadro ? cuadro.querySelector('.gd-grafica-titulo, .aurora-card-title') : null;
  var titulo = '';
  if(tituloEl){
    var copia = tituloEl.cloneNode(true);
    Array.prototype.forEach.call(copia.querySelectorAll('button, .gd-help, [aria-hidden="true"]'), function(b){ b.remove(); });
    titulo = copia.textContent;
  }
  var th = cont.querySelector('th:not(:empty)');
  var usados = Array.prototype.map.call(document.querySelectorAll('#gd-overlay .gd-tabla-scroll[aria-label]'), function(e){ return e.getAttribute('aria-label'); });
  var attrs = gdAtributosTablaScroll(titulo, th ? th.textContent : '', usados);
  Object.keys(attrs).forEach(function(k){ cont.setAttribute(k, attrs[k]); });
}
(function(){
  if(typeof document === 'undefined' || typeof MutationObserver !== 'function') return;
  var raiz = document.getElementById('gd-overlay');
  if(!raiz || typeof gdContarFiltrosActivos !== 'function') return;
  var pendiente = false;
  new MutationObserver(function(){
    if(pendiente) return;
    pendiente = true;
    requestAnimationFrame(function(){
      pendiente = false;
      _gdPlegarFiltros(raiz);
      _gdEnvolverTablas(raiz);
    });
  }).observe(raiz, { childList: true, subtree: true });
})();

// ── Apertura ────────────────────────────────────────────────
// Fase 105 (hallazgo real de la verificacion final en produccion de la
// Fase 104, con un Chrome real -- en headless nunca aparecio): mientras
// #gd-modal esta abierto, la pagina de FONDO (detras del overlay, nunca
// visible) seguia pudiendo tener su propia barra de scroll vertical si su
// contenido era mas alto que el viewport. Un Chrome real reserva el ancho
// de esa barra al calcular `100vw`/`100%` del arbol completo -- el modal
// (ahora a pantalla completa, Fase 103) quedaba sistematicamente ~15px
// mas angosto que el viewport real, en toda resolucion/tema. Bloquear el
// scroll de `html`/`body` mientras el modal esta abierto (estandar para
// cualquier modal a pantalla completa: nada detras deberia poder
// scrollear de todos modos) elimina esa barra de raiz -- el modal usa su
// PROPIO scroll interno (`#gd-modal{overflow-y:auto}`), nunca el de la
// pagina de fondo.
function _gdBloquearScrollFondo(bloquear){
  document.documentElement.style.overflow = bloquear ? 'hidden' : '';
  document.body.style.overflow = bloquear ? 'hidden' : '';
}

// Fase 149 (punto 7): alto real del encabezado sticky del tablero en
// --gd-header-h, para que la barra de pestañas (sticky desde 768px, ver
// styles.css) quede justo debajo y nunca tapada. Se observa una sola vez:
// el alto cambia con los filtros visibles (VISTA, COMPARAR) y con el wrap.
var _gdHeaderObservado = false;
function _gdObservarAlturaHeader(){
  if (_gdHeaderObservado) return;
  var modal = document.getElementById('gd-modal');
  var head = modal && modal.querySelector('.aurora-header');
  if (!head) return;
  _gdHeaderObservado = true;
  var fijar = function(){ modal.style.setProperty('--gd-header-h', head.offsetHeight + 'px'); };
  fijar();
  if (typeof ResizeObserver === 'function') new ResizeObserver(fijar).observe(head);
}

var GD_CARGANDO_HTML = '<div class="loading-state gd-cargando" role="status" aria-live="polite"><span class="spinner" aria-hidden="true"></span>Cargando el tablero…</div>';
async function openGenericDashboard(cliente){
  _gdBloquearScrollFondo(true);
  _gdObservarAlturaHeader();
  document.getElementById('gd-overlay').classList.add('show');
  if (typeof motionAbrirModal === 'function') motionAbrirModal('gd-modal');
  document.getElementById('gd-title').textContent = 'Cargando…';
  document.getElementById('gd-kpis').innerHTML = '';
  document.getElementById('gd-tabs').innerHTML = '';
  // Fase 273 (punto 5): mientras llegan la config y los datos, un indicador de
  // carga (antes, el cuerpo en blanco hasta ~4 s). Lo reemplaza el primer
  // renderGenericTab (switchGenericTab siempre corre al final de _gdBootstrap).
  document.getElementById('gd-panels').innerHTML = GD_CARGANDO_HTML;
  try{
    var resp = await apiRequest('GET','/dashboard/'+encodeURIComponent(cliente));
    if(typeof gdCambiarEstadoACliente === 'function') gdCambiarEstadoACliente(cliente); // Fase 305: filtros por cliente
    _gd.cliente = cliente;
    _gd.config = resp.config;
    _gd.cargas = resp.secciones || {};
    // 10/12/2026 (Edwin no veía «Nuevo»): el botón se pinta apenas se sabe el cliente, sin esperar a que lleguen
    // todos los datos (renderGenericHeader lo vuelve a pintar igual), y se revisa si esta pestaña quedó de un deploy viejo.
    if (typeof onPintarBotonNuevo === 'function') onPintarBotonNuevo(cliente);
    if (typeof versionNuevaRevisar === 'function') versionNuevaRevisar();
  }catch(e){
    document.getElementById('gd-panels').innerHTML = '';
    document.getElementById('gd-title').textContent = 'Dashboard';
    showToast('No se pudo abrir el dashboard: '+e.message);
    return;
  }
  await _gdBootstrap();
}

// Previsualizacion desde el constructor: usa una config en memoria (sin guardar)
// y, si el cliente ya existe, sus cargas reales; si no, se ve la estructura vacia.
async function openGenericDashboardPreview(config){
  _gdBloquearScrollFondo(true);
  _gdObservarAlturaHeader();
  document.getElementById('gd-overlay').classList.add('show');
  if (typeof motionAbrirModal === 'function') motionAbrirModal('gd-modal');
  document.getElementById('gd-kpis').innerHTML = '';
  document.getElementById('gd-tabs').innerHTML = '';
  document.getElementById('gd-panels').innerHTML = '';
  if(typeof gdCambiarEstadoACliente === 'function') gdCambiarEstadoACliente(config.cliente); // Fase 305: filtros por cliente
  _gd.cliente = config.cliente;
  _gd.config = config;
  _gd.cargas = {};
  try{
    var resp = await apiRequest('GET','/dashboard/'+encodeURIComponent(config.cliente));
    _gd.cargas = resp.secciones || {};
  }catch(e){ _gd.cargas = {}; }
  await _gdBootstrap();
}

// `conservar` (Fase 178, gdDatosCambiaron): filtros y pestaña de antes de
// volver a pedir los datos; sin el, el tablero arranca como al abrirlo.
async function _gdBootstrap(conservar){
  if(typeof _auCache !== 'undefined') _auCache = {}; // Fase 259: al abrir/actualizar, datos y nombres frescos
  // Fase 315: lo mismo para Inasistencia/Encuestas (Fase 306) y Gestión líneas internas (Fase 311):
  // sin esto, una base subida desde otra sesion no se veia hasta recargar la pagina.
  if(typeof _abCache !== 'undefined') _abCache = {};
  if(typeof _liCache !== 'undefined') _liCache = {};
  if(!conservar && typeof _liEstado !== 'undefined') _liEstado = {}; // al abrir de nuevo, filtros limpios
  // Fase 305: botones resaltados solo en los clientes de la lista (hoy MOBILIZE).
  var ovB = document.getElementById('gd-overlay');
  if(ovB) ovB.classList.toggle('gd-botones-resaltados', typeof gdBotonesResaltados === 'function' && gdBotonesResaltados(_gd.cliente));
  _gd.compSel = conservar ? conservar.compSel : '';
  _gd.mesesSel = conservar ? conservar.mesesSel : [];
  if(!conservar) _gd.mesesUno = {}; // 22/12/2026
  _gd.vistaSel = conservar ? conservar.vistaSel : ((_gd.config.vista && _gd.config.vista.opciones[0] && _gd.config.vista.opciones[0].valor) || '');

  // Fase 90 (tema B, hallazgo real en produccion: el selector "MES" de
  // arriba solo miraba dashboard_cargas -- Agendas/Tipificacion/Trafico
  // Llamadas/Trafico WhatsApp/Calidad viven en sus PROPIAS tablas, nunca
  // ahi. El resultado: la lista de meses podia faltarle meses enteros, y
  // el mes por defecto podia caer en uno que ni siquiera fuera una opcion
  // del selector (ORLANT abria en "Sep-26" con el selector en blanco y la
  // UNICA opcion real era "Ago-26"). Ahora se detectan las campanas de
  // CADA tipo de panel presentes en la config de este cliente (nunca
  // hardcodeado a un cliente puntual) y se junta la lista de TODAS las
  // fuentes de datos mensuales.
  var campanasCalidad = {}, campanasTraficoLlamadas = {}, campanasTraficoWpp = {}, campanasAgendas = {}, campanasEfectividadAgendamiento = {}, campanasInasistencia = {}, campanasEfectividadCitas = {}, campanasTipificacion = {}, campanasSalida = {}, campanasLlamadasUnicas = {};
  (_gd.config.layout.tabs || []).forEach(function(t){
    (t.panels || []).forEach(function(p){
      if(p.tipo && p.tipo.indexOf('calidad')===0 && p.campana) campanasCalidad[p.campana] = true;
      if(p.tipo === 'trafico_combo') campanasTraficoLlamadas[p.campana || _gd.cliente] = true;
      if(p.tipo === 'trafico_whatsapp_combo') campanasTraficoWpp[p.campana || _gd.cliente] = true;
      if(p.tipo === 'agendas_panel') campanasAgendas[p.campana || _gd.cliente] = true;
      if(p.tipo === 'efectividad_agendamiento_panel') campanasEfectividadAgendamiento[p.campana || _gd.cliente] = true;
      if(p.tipo === 'inasistencia_panel') campanasInasistencia[p.campana || _gd.cliente] = true;
      if(p.tipo === 'efectividad_citas_panel') campanasEfectividadCitas[p.campana || _gd.cliente] = true;
      if(p.tipo === 'tipificacion_panel') campanasTipificacion[p.campana || _gd.cliente] = true;
      if(p.tipo === 'salida_panel') campanasSalida[p.campana || _gd.cliente] = true;
      if(p.tipo === 'llamadas_unicas_panel') campanasLlamadasUnicas[p.campana || _gd.cliente] = true;
    });
  });
  // Precarga de Trafico de Llamadas para cualquier KPI de la franja global
  // que lo necesite (fuente.modo==='trafico_aht', Fase 65) -- mismo motivo
  // de siempre: la franja global se dibuja ANTES de que el usuario abra la
  // pestaña "Trafico de Llamadas".
  (_gd.config.layout.kpis || []).forEach(function(k){
    if(k.fuente && k.fuente.modo === 'trafico_aht') campanasTraficoLlamadas[k.fuente.campana || _gd.cliente] = true;
  });

  // Fase 91: las 6 fuentes de abajo (Calidad, Trafico Llamadas, Trafico
  // WhatsApp, umbrales, Agendas, Tipificacion) son independientes entre si
  // -- antes se pedian en serie (hasta ~11 idas y vueltas de red, una
  // atras de otra), lo que ademas de ser mas lento dejaba mas tiempo
  // muerto en el que un solo fetch lento podia hacer sentir el resto como
  // "colgado". Ahora se disparan todas a la vez y se espera el conjunto
  // con Promise.all -- cada tarea sigue con su propio try/catch (un fallo
  // en una fuente no debe tumbar a las demas), y los efectos sobre
  // mesesAgendas/mesesTipificacion/tabs.oculta son seguros en paralelo
  // porque JS es de un solo hilo (nunca hay dos tareas escribiendo a la
  // vez, solo turnos intercalados en cada await).
  var mesesAgendas = [], mesesEfectividadAgendamiento = [], mesesInasistencia = [], mesesEfectividadCitas = [], mesesTipificacion = [], mesesSalida = [], mesesLlamadasUnicas = [];
  var tareasBootstrap = [];

  Object.keys(campanasCalidad).forEach(function(camp){
    // Fase 145: _gdCalCargada solo queda en true si la carga TERMINO bien --
    // asi "Todavia no hay monitoreos" (_gdRenderCalidad) nunca sale por un
    // error de red, solo cuando la campaña de verdad tiene 0 monitoreos.
    _gdCalCargada[camp] = false;
    tareasBootstrap.push((async function(){ try{
      await loadCalData(camp); _gdCalCargada[camp] = true;
      // Fase 262 (Aurora y HLM): la pestaña Calidad oculta se destapa en memoria
      // al tener monitoreos, como Agendamiento/Inasistencia/Tipificacion.
      if(camp === _gd.cliente && CAL_DB[camp] && (CAL_DB[camp].monitoreos || []).length){
        var tabCalidad = (_gd.config.layout.tabs || []).find(function(t){ return t.key === 'calidad'; });
        if(tabCalidad) tabCalidad.oculta = false;
      }
    }catch(e){} })());
  });
  // Lentitud 04/12, parte 2 (punto 3): lo que necesita la primera pestaña (ver _gdPrimeraPestanaTemprana).
  var tareasTrafico = {};
  Object.keys(campanasTraficoLlamadas).forEach(function(campT){
    tareasTrafico[campT] = (async function(){ try{ if(typeof _traficoCargarDatos === 'function') await _traficoCargarDatos(campT); }catch(e){} })();
    tareasBootstrap.push(tareasTrafico[campT]);
  });
  Object.keys(campanasTraficoWpp).forEach(function(campW){
    tareasBootstrap.push((async function(){ try{ if(typeof _traficoWppCargarDatos === 'function') await _traficoWppCargarDatos(campW); }catch(e){} })());
  });
  var tareaUmbrales = _gdCargarUmbrales();
  tareasBootstrap.push(tareaUmbrales);
  // Fase 131 (Parte 4, pedido explicito): "Ultima actualizacion" = la
  // carga mas reciente de ESTE cliente, en cualquiera de sus fuentes de
  // datos reales -- independiente del resto (un fallo aqui nunca debe
  // tumbar el resto del dashboard).
  _gd.ultimaActualizacion = null;
  // Lentitud 04/12 (parte 2): el dibujo temprano también la espera: es parte de la cabecera y, si llegaba después,
  // la cabecera crecía y movía las pestañas (salto que detectó ci-pantallas-orlant.js).
  var tareaUltimaActualizacion = (async function(){
    try{ _gd.ultimaActualizacion = await apiRequest('GET', '/dashboard/ultima-actualizacion?campana='+encodeURIComponent(_gd.cliente)); }
    catch(e){ _gd.ultimaActualizacion = null; }
  })();
  tareasBootstrap.push(tareaUltimaActualizacion);

  // Agendas/Tipificacion: ademas de juntar sus meses (abajo), este mismo
  // GET ya destapa el tab en memoria cuando corresponde (Fases 77/78 --
  // el tab sigue oculto por defecto en la config guardada, se destapa
  // SOLO cuando ya hay datos cargados, sin escribir nunca ese cambio en
  // el servidor). Antes esto estaba hardcodeado a "ORLANT"; ahora sigue
  // las campanas que de verdad tienen ese tipo de panel (hoy, solo
  // ORLANT lo tiene -- mismo resultado, ya generico).
  Object.keys(campanasAgendas).forEach(function(campAg){
    tareasBootstrap.push((async function(){
      try{
        var agendasOp = await apiRequest('GET', '/calidad/agendas/opciones?campana='+encodeURIComponent(campAg));
        if(agendasOp && agendasOp.meses) mesesAgendas = mesesAgendas.concat(agendasOp.meses);
        if(campAg === _gd.cliente && agendasOp && agendasOp.meses && agendasOp.meses.length){
          var tabAgendamiento = (_gd.config.layout.tabs || []).find(function(t){ return t.key === 'agendamiento'; });
          if(tabAgendamiento) tabAgendamiento.oculta = false;
        }
      }catch(e){ /* se queda oculta / sin esos meses */ }
    })());
  });
  // Fase 111 (pedido textual de Edwin): "Ranking de Asesores" vive en el
  // MISMO tab "agendamiento" (su visibilidad ya la destapan los paneles
  // agendas_panel de arriba) -- aqui solo se juntan SUS PROPIOS meses
  // (tabla efectividad_agendamiento) al selector global de Mes, nunca al
  // mes POR DEFECTO (mesesPrincipales, mas abajo, no cambia).
  Object.keys(campanasEfectividadAgendamiento).forEach(function(campEa){
    tareasBootstrap.push((async function(){
      try{
        var eaOp = await apiRequest('GET', '/calidad/efectividad-agendamiento/opciones?campana='+encodeURIComponent(campEa));
        if(eaOp && eaOp.meses) mesesEfectividadAgendamiento = mesesEfectividadAgendamiento.concat(eaOp.meses);
      }catch(e){ /* sin datos o sin acceso -- el panel muestra su propio aviso */ }
    })());
  });
  // Fase 98 (ORLANT, pedido URGENTE de Edwin): Inasistencia sigue el MISMO
  // criterio que Agendas -- se destapa en memoria solo cuando ya hay datos
  // reales cargados (tabla `inasistencias`), nunca escribiendo ese cambio
  // en el servidor.
  Object.keys(campanasInasistencia).forEach(function(campIn){
    tareasBootstrap.push((async function(){
      try{
        var inasistOp = await apiRequest('GET', '/calidad/inasistencia/opciones?campana='+encodeURIComponent(campIn));
        if(inasistOp && inasistOp.meses) mesesInasistencia = mesesInasistencia.concat(inasistOp.meses);
        if(campIn === _gd.cliente && inasistOp && inasistOp.meses && inasistOp.meses.length){
          var tabInasistencia = (_gd.config.layout.tabs || []).find(function(t){ return t.key === 'inasistencia'; });
          if(tabInasistencia) tabInasistencia.oculta = false;
        }
      }catch(e){ /* se queda oculta / sin esos meses */ }
    })());
  });
  // Fase 111 (pedido textual de InCo): "Efectividad de Citas" sigue el
  // MISMO criterio que Agendas/Inasistencia -- se destapa en memoria solo
  // cuando ya hay datos reales cargados (tabla efectividad_citas), nunca
  // escribiendo ese cambio en el servidor.
  Object.keys(campanasEfectividadCitas).forEach(function(campEc){
    tareasBootstrap.push((async function(){
      try{
        var ecOp = await apiRequest('GET', '/calidad/efectividad-citas/opciones?campana='+encodeURIComponent(campEc));
        if(ecOp && ecOp.meses) mesesEfectividadCitas = mesesEfectividadCitas.concat(ecOp.meses);
        if(campEc === _gd.cliente && ecOp && ecOp.meses && ecOp.meses.length){
          var tabEfectividadCitas = (_gd.config.layout.tabs || []).find(function(t){ return t.key === 'efectividad'; });
          if(tabEfectividadCitas) tabEfectividadCitas.oculta = false;
        }
      }catch(e){ /* se queda oculta / sin esos meses */ }
    })());
  });
  // Fase 127 (pedido textual de Edwin): "Salida" (renombrada en la Fase 128,
  // Parte 1, a "Llamadas y WhatsApp de salida" -- el `key` interno sigue
  // siendo 'salida') sigue el MISMO criterio que Agendas/Inasistencia/
  // Efectividad de Citas -- se destapa en memoria solo cuando ya hay datos
  // reales cargados (tabla salida_mensual), nunca
  // escribiendo ese cambio en el servidor.
  Object.keys(campanasSalida).forEach(function(campSal){
    tareasBootstrap.push((async function(){
      try{
        var salOp = await apiRequest('GET', '/calidad/salida/opciones?campana='+encodeURIComponent(campSal));
        if(salOp && salOp.meses) mesesSalida = mesesSalida.concat(salOp.meses);
        if(campSal === _gd.cliente && salOp && salOp.meses && salOp.meses.length){
          var tabSalida = (_gd.config.layout.tabs || []).find(function(t){ return t.key === 'salida'; });
          if(tabSalida) tabSalida.oculta = false;
        }
      }catch(e){ /* se queda oculta / sin esos meses */ }
    })());
  });
  Object.keys(campanasTipificacion).forEach(function(campTip){
    tareasBootstrap.push((async function(){
      try{
        // Fase 267: solo los meses de cada canal (un pedido liviano, sin agentes ni skills).
        var tipifMeses = await apiRequest('GET', '/calidad/tipificacion/meses?campana='+encodeURIComponent(campTip)) || {};
        var tipifLlamadas = { meses: tipifMeses.LLAMADAS || [] };
        var tipifWhatsapp = { meses: tipifMeses.WHATSAPP || [] };
        if(tipifLlamadas && tipifLlamadas.meses) mesesTipificacion = mesesTipificacion.concat(tipifLlamadas.meses);
        if(tipifWhatsapp && tipifWhatsapp.meses) mesesTipificacion = mesesTipificacion.concat(tipifWhatsapp.meses);
        var tieneLlamadas = tipifLlamadas && tipifLlamadas.meses && tipifLlamadas.meses.length;
        var tieneWhatsapp = tipifWhatsapp && tipifWhatsapp.meses && tipifWhatsapp.meses.length;
        if(campTip === _gd.cliente && (tieneLlamadas || tieneWhatsapp)){
          var tabTipificacion = (_gd.config.layout.tabs || []).find(function(t){ return t.key === 'tipificacion'; });
          if(tabTipificacion) tabTipificacion.oculta = false;
        }
      }catch(e){ /* se queda oculta / sin esos meses */ }
    })());
  });
  // Fase 138, PR3 (Mobilize): Llamadas Unicas vive en un panel DENTRO del
  // tab "flujo" (ya siempre visible) -- a diferencia de Agendas/Tipificacion/
  // Inasistencia/Salida (tabs ocultos que se destapan solos), aqui solo hace
  // falta juntar sus meses para el selector global, nunca tocar `oculta`.
  Object.keys(campanasLlamadasUnicas).forEach(function(campLu){
    tareasBootstrap.push((async function(){
      try{
        var luOp = await apiRequest('GET', '/calidad/llamadas-unicas/opciones?campana='+encodeURIComponent(campLu));
        if(luOp && luOp.meses) mesesLlamadasUnicas = mesesLlamadasUnicas.concat(luOp.meses);
      }catch(e){ /* sin datos o sin acceso -- el panel muestra su propio aviso */ }
    })());
  });
  // Fase 178 (punto 4 de la auditoria de v1.72.1): un mes que solo tiene
  // Resumen de calidad, Encuesta, WhatsApp por rangos o Llamadas de salida
  // tambien entra en el MES y en MESES. Usan el mismo cargador (y cache)
  // de su panel, asi que el panel no vuelve a pedirlo.
  var mesesSoloPanel = [];
  var fuentesSoloPanel = [];
  (_gd.config.layout.tabs || []).forEach(function(t){
    (t.panels || []).forEach(function(p){
      var camp = p.campana || _gd.cliente;
      if(p.tipo === 'flujo_hora_panel' && typeof _flujoHoraCargarOpciones === 'function') fuentesSoloPanel.push(function(){ return _flujoHoraCargarOpciones(camp).then(function(r){ return r.meses; }); }); // Fase 196
      if(p.tipo === 'calidad_resumen_panel' && typeof _calResCargar === 'function') fuentesSoloPanel.push(function(){ return _calResCargar(camp).then(function(r){ return (r.meses || []).map(function(m){ return m.mes; }); }); });
      if(p.tipo === 'encuesta_panel' && typeof _encuestaCargarOpciones === 'function') fuentesSoloPanel.push(function(){ return _encuestaCargarOpciones(camp).then(function(r){ return r.meses; }); });
      // Fase 259: Agendas por usuaria -- sus meses entran en MESES y su pestaña se destapa (en memoria) al tener datos.
      if(p.tipo === 'agendas_usuaria_panel' && typeof _auCargarOpciones === 'function') fuentesSoloPanel.push(function(){ return _auCargarOpciones(camp).then(function(r){ if(r.meses.length && (camp === _gd.cliente || p.leeDeReal)){ var tabAu = (_gd.config.layout.tabs || []).find(function(t){ return t.key === 'agendas_usuaria'; }); if(tabAu) tabAu.oculta = false; } return r.meses; }); });
      // Fase 306: Inasistencia y Encuestas de Aurora -- sus meses entran en MESES.
      if(p.tipo === 'aurora_inasistencia_panel' && typeof _abCargarOpciones === 'function') fuentesSoloPanel.push(function(){ return _abCargarOpciones('inasistencia', camp).then(function(r){ return r.meses; }); });
      if(p.tipo === 'aurora_encuestas_panel' && typeof _abCargarOpciones === 'function') fuentesSoloPanel.push(function(){ return _abCargarOpciones('encuestas', camp).then(function(r){ return r.meses; }); });
      // Fase 311: «Gestión líneas internas» -- sus meses entran en MESES.
      if(typeof LI_PANEL_TIPO !== 'undefined' && LI_PANEL_TIPO[p.tipo] && typeof _abCargarOpciones === 'function') fuentesSoloPanel.push(function(){ return _abCargarOpciones(LI_PANEL_TIPO[p.tipo], camp).then(function(r){ return r.meses; }); });
      if(p.tipo === 'trafico_whatsapp_combo' && typeof wppTiemposUsa === 'function' && wppTiemposUsa(camp)) fuentesSoloPanel.push(function(){ return _wppTiemposCargarOpciones(camp).then(function(r){ return r.meses; }); });
      if(p.tipo === 'llamadas_unicas_panel' && typeof _llamadasSalidaCargarOpciones === 'function') fuentesSoloPanel.push(function(){ return _llamadasSalidaCargarOpciones(camp).then(function(r){ return r.meses; }); });
      // Fase STA: «Gestión de la base STA» (ORLANT) -- se destapa (en memoria) si la base tiene casos; no aporta meses.
      if(p.tipo === 'sta_resumen_panel' && typeof staResumenDestapar === 'function') fuentesSoloPanel.push(function(){ return staResumenDestapar(_gd.config.layout.tabs); });
      // Equidad profesionales (ORLANT, 24/11): se destapa (en memoria) si hay citas y acceso; no aporta meses.
      if(p.tipo === 'equidad_panel' && typeof equidadDestapar === 'function') fuentesSoloPanel.push(function(){ return equidadDestapar(_gd.config.layout.tabs); });
    });
  });
  fuentesSoloPanel.forEach(function(fuente){
    tareasBootstrap.push((async function(){
      // Fase 184: primero el await y despues el concat. Con
      // `mesesSoloPanel.concat(await ...)` cada fuente leia la lista ANTES
      // de esperar y la ultima en terminar pisaba a las demas (en Mobilize,
      // el Resumen de calidad vacio borraba los meses de la Encuesta).
      try{ var mesesFuente = (await fuente()) || []; mesesSoloPanel = mesesSoloPanel.concat(mesesFuente); }
      catch(e){ /* sin datos o sin acceso -- el panel muestra su propio aviso */ }
    })());
  });

  // Lentitud 04/12, parte 2 (punto 3): la primera pestaña se dibuja apenas llegan SUS datos (Tráfico de
  // Llamadas y los umbrales), sin esperar las demás peticiones. Al terminar todo, el tablero queda igual que
  // antes: mismas pestañas visibles, mismos meses y misma pestaña elegida (se vuelve a dibujar solo si cambió algo).
  var tabAntes = _gd.tab;
  var generacion = _gd.generacion = (_gd.generacion || 0) + 1;
  var bootstrapListo = false;
  var temprano = null; // { key, firma } de la pestaña ya dibujada
  var tabTemprana = conservar ? null : _gdPrimeraPestanaTemprana();
  if(tabTemprana){
    Promise.all([tareaUmbrales.catch(function(){}), tareaUltimaActualizacion].concat(Object.keys(tareasTrafico).map(function(c){ return tareasTrafico[c]; }))).then(function(){
      if(bootstrapListo || _gd.generacion !== generacion) return;
      try{
        _gd.periodos = gdMesesUnion([_gdMesesDeCargas(), _gdMesesTraficoLlamadas(campanasTraficoLlamadas)]);
        _gd.mesesSel = _gdMeses().filter(function(m){ return _gd.periodos.indexOf(m) !== -1; });
        renderGenericHeader();
        renderGenericTabs();
        switchGenericTab(tabTemprana.key, { anterior: tabAntes });
        temprano = { key: tabTemprana.key, firma: _gdFirmaPestana() };
      }catch(e){ temprano = null; }
    });
  }

  await Promise.all(tareasBootstrap);
  bootstrapListo = true;
  if(_gd.generacion !== generacion) return; // se abrió otro tablero mientras tanto: ese manda

  var mesesCargas = {};
  Object.keys(_gd.cargas).forEach(function(s){ (_gd.cargas[s]||[]).forEach(function(c){ mesesCargas[c.periodo] = true; }); });
  var mesesTraficoLlamadas = [];
  for(var campTr in campanasTraficoLlamadas){
    ((typeof _trafico!=='undefined' && _trafico[campTr] && _trafico[campTr].filas) || []).forEach(function(f){ mesesTraficoLlamadas.push(f.fecha); });
  }
  var mesesTraficoWpp = [];
  for(var campWp in campanasTraficoWpp){
    ((typeof _traficoWpp!=='undefined' && _traficoWpp[campWp] && _traficoWpp[campWp].filas) || []).forEach(function(f){ mesesTraficoWpp.push(f.fechaInicio); });
  }
  // Fase 153 (P3): Flujo de Llamadas/WhatsApp se destapan solos cuando ESTE
  // cliente ya tiene filas (cliente nuevo desde la plantilla, todo oculto).
  if(typeof _trafico!=='undefined' && _trafico[_gd.cliente] && (_trafico[_gd.cliente].filas || []).length) gdDestaparPorDatos(_gd.config.layout, 'trafico_combo', _gd.cliente);
  if(typeof _traficoWpp!=='undefined' && _traficoWpp[_gd.cliente] && (_traficoWpp[_gd.cliente].filas || []).length) gdDestaparPorDatos(_gd.config.layout, 'trafico_whatsapp_combo', _gd.cliente);
  var mesesCalidad = [];
  for(var campCal in campanasCalidad){
    ((typeof CAL_DB!=='undefined' && CAL_DB[campCal] && CAL_DB[campCal].monitoreos) || []).forEach(function(m){ mesesCalidad.push(m.fecha); });
  }

  // Datos mensuales PRINCIPALES (pedido explicito): el mes por defecto es
  // el mas reciente con Trafico de Llamadas o Tipificacion. Si el cliente
  // no tiene ninguno de esos (ej. Aurora/HLM hoy, o un cliente sin esos 2
  // tipos de panel), cae al mes mas reciente con CUALQUIER dato -- nunca
  // un mes que no sea una opcion real del selector.
  var mesesPrincipales = gdMesesUnion([mesesTraficoLlamadas, mesesTipificacion]);
  _gd.periodos = gdMesesUnion([Object.keys(mesesCargas), mesesTraficoLlamadas, mesesTraficoWpp, mesesAgendas, mesesEfectividadAgendamiento, mesesInasistencia, mesesEfectividadCitas, mesesTipificacion, mesesCalidad, mesesSalida, mesesLlamadasUnicas, mesesSoloPanel]);
  // Fase 207: las tarjetas de TODAS las campañas siguen a MESES (Todos = todos
  // los meses cargados; gdMesesTarjetasActual). MESES se conserva al recargar.
  // mesDefecto (mes mas reciente con datos) se conserva como dato, pero NINGUNA
  // tarjeta lo lee (lo verifica fase207-meses-todas-campanas.test.js).
  _gd.mesDefecto = gdMesPorDefecto(mesesPrincipales, _gd.periodos);
  _gd.mesesSel = _gdMeses().filter(function(m){ return _gd.periodos.indexOf(m) !== -1; });

  renderGenericHeader();
  renderGenericKpis();
  renderGenericTabs();
  var visibles = _gdTabsVisibles();
  var tabSel = (conservar && visibles.some(function(t){ return t.key === conservar.tab; })) ? conservar.tab : (visibles[0] ? visibles[0].key : null);
  if(!temprano){
    switchGenericTab(tabSel);
  }else if(_gd.tab !== temprano.key && visibles.some(function(t){ return t.key === _gd.tab; })){
    // Mientras cargaba, la persona ya pasó a otra pestaña: se queda ahí, ahora con todos los datos.
    switchGenericTab(_gd.tab, { anterior: _gd.tab, siIgual: null });
  }else{
    // La primera pestaña ya está dibujada: solo se vuelve a dibujar si cambiaron los meses o los filtros.
    switchGenericTab(tabSel, { anterior: temprano.key, siIgual: temprano.key === tabSel ? temprano.firma : null });
  }
  renderGenericBanner();
}

// Lentitud 04/12, parte 2 (punto 3): la pestaña que se puede dibujar antes de que lleguen todos los datos. Solo
// si es la PRIMERA de todas (también contando las ocultas, que se destapan al llegar sus datos: así nunca queda
// por delante otra que aparezca después), está visible y solo tiene «Tráfico de Llamadas», que pide sus propios
// datos. Sin franja de indicadores arriba (dependen de todas las fuentes). Si no, se espera todo como antes.
function _gdPrimeraPestanaTemprana(){
  var layout = (_gd.config && _gd.config.layout) || {};
  if((layout.kpis || []).length) return null;
  var todas = layout.tabs || [];
  var ordenadas = typeof pestanasOrdenCliente === 'function' ? pestanasOrdenCliente(todas, _gd.cliente) : todas;
  var t = ordenadas[0];
  if(!t || t.oculta || GD_TABS_BOTON_APARTE.indexOf(t.key) !== -1) return null;
  var panels = (t.panels || []).filter(function(p){ return !gdPanelOculto(p); });
  if(!panels.length || panels.some(function(p){ return p.tipo !== 'trafico_combo'; })) return null;
  return t;
}
function _gdMesesDeCargas(){
  var meses = {};
  Object.keys(_gd.cargas || {}).forEach(function(s){ (_gd.cargas[s] || []).forEach(function(c){ meses[c.periodo] = true; }); });
  return Object.keys(meses);
}
function _gdMesesTraficoLlamadas(campanas){
  var meses = [];
  Object.keys(campanas || {}).forEach(function(c){
    ((typeof _trafico !== 'undefined' && _trafico[c] && _trafico[c].filas) || []).forEach(function(f){ meses.push(f.fecha); });
  });
  return meses;
}
// Lo que cambia lo que se ve en una pestaña ya dibujada: meses disponibles y elegidos, comparar y vista.
function _gdFirmaPestana(){
  return JSON.stringify([_gd.periodos || [], _gd.mesesSel || [], _gd.compSel || '', _gd.vistaSel || '']);
}

function closeGenericDashboard(){
  // Fase 103: si se cierra el dashboard estando en pantalla completa del
  // navegador, hay que salir primero -- si no, el navegador se queda en
  // fullscreen mostrando lo que sea que quede detras (el overlay ya oculto).
  if(document.fullscreenElement) document.exitFullscreen();
  gdFiltrosHeaderToggle(false); // Fase 175: el tablero siguiente abre con los filtros plegados
  // Fase 136 (PR 8, F04): el ORDEN de lo que ya hacia esta funcion no
  // cambia -- exitFullscreen() sigue yendo primero, igual que antes. Lo
  // unico nuevo es que ocultar el overlay/destruir los charts/
  // desbloquear el scroll ahora espera a que termine la transicion de
  // salida del modal (motionCerrarModal), en vez de pasar en el mismo
  // instante del clic.
  var cerrarReal = function(){
    document.getElementById('gd-overlay').classList.remove('show');
    Object.keys(_gd.charts).forEach(function(k){ try{_gd.charts[k].destroy();}catch(e){} delete _gd.charts[k]; });
    _gdBloquearScrollFondo(false);
  };
  if (typeof motionCerrarModal === 'function') motionCerrarModal('gd-modal', cerrarReal);
  else cerrarReal();
}
document.getElementById('gd-overlay').addEventListener('click',function(e){ if(e.target===this) closeGenericDashboard(); });

// ── Pantalla completa del navegador (Fase 103, pedido de InCo) ──────────
// Boton opcional en la cabecera del dashboard de cliente: usa la Fullscreen
// API sobre document.documentElement (TODA la pagina, no solo #gd-overlay).
// Hallazgo real probando con Playwright: el menu de "Exportar"
// (#gd-export-menu, ver _gdExport() mas abajo) se agrega como hijo directo
// de <body>, fuera del subarbol de #gd-overlay -- cuando el elemento en
// fullscreen es #gd-overlay (no la pagina completa), el navegador solo
// pinta ESE subarbol en la "top layer" de fullscreen, y cualquier otra cosa
// colgada directo de <body> (el menu de Exportar, un toast, etc.) deja de
// ser clickeable aunque siga "visible" (los clics los recibe lo que SI esta
// en el subarbol fullscreen, como la cabecera). Fullscreen sobre la pagina
// COMPLETA evita este problema de raiz: no hay ningun elemento que quede
// "afuera". Si el navegador no soporta la API (ej. iOS Safari, que no la
// implementa para iPhone), el boton se queda oculto -- `.hidden` ya viene
// puesto en el HTML por defecto.
// Fase 152 (F10): iconos SVG de Lucide (iconos.js) en lugar de ⛶ / 🗗.
var GD_FS_ICON_ENTRAR = iconoSvg('maximize'), GD_FS_ICON_SALIR = iconoSvg('minimize');
(function(){
  var btn = document.getElementById('gd-fullscreen-btn');
  if(!btn) return;
  var soportado = !!(document.documentElement.requestFullscreen || document.documentElement.webkitRequestFullscreen);
  btn.classList.toggle('hidden', !soportado);
})();

function toggleGdFullscreen(){
  var el = document.documentElement;
  if(!document.fullscreenElement){
    var pedir = el.requestFullscreen || el.webkitRequestFullscreen;
    if(pedir) pedir.call(el).catch(function(e){ showToast('No se pudo activar pantalla completa: '+e.message); });
  }else{
    (document.exitFullscreen || document.webkitExitFullscreen).call(document);
  }
}

// Cubre tambien el Esc del navegador (dispara este mismo evento) -- el
// icono y el estado quedan consistentes sin importar como se salio.
function _gdOnFullscreenChange(){
  var btn = document.getElementById('gd-fullscreen-btn');
  if(!btn) return;
  var activo = document.fullscreenElement === document.documentElement;
  btn.innerHTML = activo ? GD_FS_ICON_SALIR : GD_FS_ICON_ENTRAR;
  btn.title = btn.ariaLabel = activo ? 'Salir de pantalla completa' : 'Pantalla completa';
}
document.addEventListener('fullscreenchange', _gdOnFullscreenChange);
document.addEventListener('webkitfullscreenchange', _gdOnFullscreenChange);

// Fase 175: filtros del encabezado plegados en el boton "Filtros" hasta
// 768 px (en escritorio el boton no se ve y los filtros siguen a la vista,
// ver styles.css). El boton dice el mes elegido; elegir MES, VISTA o
// COMPARAR cierra el panel (MESES no: ahi se marcan varios).
function gdFiltrosHeaderToggle(abrir){
  var cont = document.getElementById('gd-filtros-header');
  var btn = document.getElementById('gd-filtros-btn');
  if(!cont || !btn) return;
  var desdeBoton = typeof abrir !== 'boolean';
  if(desdeBoton) abrir = !cont.classList.contains('gd-filtros-abierto');
  cont.classList.toggle('gd-filtros-abierto', abrir);
  btn.setAttribute('aria-expanded', abrir ? 'true' : 'false');
  // En el DOM el panel va antes del boton (asi el escritorio no cambia):
  // al abrirlo, el foco pasa al primer filtro visible; Esc lo devuelve.
  if(desdeBoton && abrir){
    var primero = Array.prototype.find.call(cont.querySelectorAll('select, summary'), function(el){ return el.offsetParent !== null; });
    if(primero) primero.focus();
  }
}
function _gdFiltrosHeaderTexto(){
  var txt = document.getElementById('gd-filtros-btn-txt');
  if(!txt) return;
  // Fase 203: el boton dice los meses de MESES (los mismos de las tarjetas).
  var nMeses = _gdMeses().length;
  var mesesT = gdMesesTarjetasActual();
  var mes = mesesT.length ? gdMesesTarjetasTexto(mesesT, !nMeses, mesNombreLargo) : '';
  var extra = '';
  var detalle = mes;
  // En el telefono (styles.css) se ocultan "Filtros:" y el texto largo; el
  // corto es "Todos", "Sep 2026" / "Ago 2026, Sep 2026" o "3 meses"; el
  // texto completo queda en aria-label.
  var corto = !nMeses ? (mesesT.length ? 'Todos' : '') : nMeses > 2 ? nMeses + ' meses' : gdMesesTexto(_gdMeses(), mesNombreLargo);
  txt.innerHTML = '<span class="gd-filtros-prefijo">Filtros' + (detalle ? ': ' : '') + '</span>' +
    '<span class="gd-filtros-largo">' + esc(mes) + '</span><span class="gd-filtros-corto">' + esc(corto) + '</span>' + esc(extra);
  var btn = document.getElementById('gd-filtros-btn');
  if(btn) btn.setAttribute('aria-label', 'Filtros' + (detalle ? ': ' + detalle : ''));
}
(function(){
  var cont = document.getElementById('gd-filtros-header');
  if(!cont) return;
  cont.addEventListener('change', function(e){
    if(e.target && e.target.tagName === 'SELECT' && cont.classList.contains('gd-filtros-abierto')){
      gdFiltrosHeaderToggle(false);
      var btn = document.getElementById('gd-filtros-btn');
      if(btn) btn.focus();
    }
    _gdFiltrosHeaderTexto();
  });
  cont.addEventListener('keydown', function(e){
    if(e.key !== 'Escape' || !cont.classList.contains('gd-filtros-abierto')) return;
    var det = document.getElementById('gd-meses');
    if(det && det.open) return; // primero cierra la lista de MESES (su propio Esc)
    // Este Esc solo pliega los filtros: no debe llegar a motion-helpers.js,
    // que cerraria el tablero entero.
    e.stopPropagation();
    e.preventDefault();
    gdFiltrosHeaderToggle(false);
    var btn = document.getElementById('gd-filtros-btn');
    if(btn) btn.focus();
  });
})();

// Fase 176: "Ultima actualizacion" en largo ("Última actualización: dd/mm/aaaa
// hh:mm", escritorio) o corto ("dd/mm hh:mm", sin el año, para el telefono).
// `fecha` viene del servidor como "dd/mm/aaaa hh:mm:ss" (hora de Colombia).
function gdUltimaActTexto(fecha, corto){
  var f = String(fecha || '');
  if(!corto) return 'Última actualización: ' + f.slice(0, 16); // sin segundos
  return /^\d{2}\/\d{2}\/\d{4} \d{2}:\d{2}/.test(f) ? f.slice(0, 5) + ' ' + f.slice(11, 16) : f.slice(0, 16);
}

// 21/12/2026: la última corrida automática terminó bien y no trajo nada (p. ej. un domingo). Sin `consultado`, nada.
// La usan los dos tableros (el de siempre y el nuevo); en el teléfono va corta, como la fecha.
function gdConsultadoHtml(r){
  var f = String((r && r.consultado) || '');
  if(!/^\d{2}\/\d{2}\/\d{4} \d{2}:\d{2}/.test(f)) return '';
  var t = f.slice(0, 5) + ' ' + f.slice(11, 16);
  return '<span class="gd-ua-largo"> · Consultado: ' + t + ', sin datos nuevos</span>' +
    '<span class="gd-ua-corto"> · <abbr title="Consultado, sin datos nuevos">Cons.</abbr> ' + t + '</span>';
}

function renderGenericHeader(){
  _gdFiltrosHeaderTexto();
  // Fase 132 (Parte 8): logo de Mobilize en el encabezado -- unica
  // version (clara, para fondo oscuro) porque .aurora-header es SIEMPRE
  // var(--c-brand) (teal fijo, no cambia con el tema). Provisional: ver
  // docs/pendientes.md (falta el original en alta resolucion de Edwin).
  var elLogo = document.getElementById('gd-cliente-logo');
  // Fase 139 (hallazgo de la verificacion del salto de pestanas): al pasar
  // de un cliente a otro, el navegador sigue pintando la imagen ANTERIOR
  // hasta que termina de cargar la nueva -- Mobilize mostraba un instante
  // el logo de Orlant (y al reves). Si la imagen cambia, se oculta
  // (visibility, el espacio sigue reservado: alto fijo en styles.css) hasta
  // que cargue la correcta. Sin transicion.
  // Fase 153 (Paso 2): el logo de cada cliente sale del registro de
  // clientes (LISTAS_REGISTRO.logos, registro-clientes.js). Fase 138 (PR1):
  // el blanco de Orlant es provisional (ver docs/marca.md), mismo alto que
  // el de Mobilize (25px/50px a 2x). width/height explicitos para que no
  // haya salto de layout mientras carga.
  var logoCli = LISTAS_REGISTRO.logos[_gd.cliente] || null;
  var nuevoLogo = logoCli ? logoCli.src : null;
  if(elLogo && nuevoLogo && elLogo.getAttribute('src') !== nuevoLogo){
    elLogo.style.visibility = 'hidden';
    elLogo.onload = elLogo.onerror = function(){ elLogo.style.visibility = ''; };
  }
  if(elLogo){
    if(logoCli){
      elLogo.src = logoCli.src;
      elLogo.srcset = logoCli.src + ' 1x' + (logoCli.src2x ? ', ' + logoCli.src2x + ' 2x' : '');
      elLogo.alt = logoCli.alt || '';
      elLogo.width = logoCli.width; elLogo.height = logoCli.height;
      // Fase 218: alto propio del cliente (ORLANT 28/22 px); sin el dato, 25/18 como antes.
      elLogo.style.setProperty('--gd-logo-alto', (logoCli.alto || 25) + 'px');
      elLogo.style.setProperty('--gd-logo-alto-movil', (logoCli.altoMovil || 18) + 'px');
      elLogo.style.display = '';
    } else {
      elLogo.style.display = 'none';
      elLogo.removeAttribute('src');
      elLogo.removeAttribute('srcset');
      elLogo.alt = '';
    }
  }
  // Fase 153 (P2, maqueta): "Actualizar datos" abre el Centro de cargas en
  // este cliente y modulo; solo para quien puede cargar (nunca el cliente).
  var btnAct = document.getElementById('gd-actualizar-btn');
  // Fase 354b: los «Datos anteriores» de un cliente con sedes son de solo lectura (salvo el administrador).
  var gdSoloLectura = typeof sedesDe === 'function' && sedesDe((typeof REGISTRO_CLIENTES !== 'undefined' ? REGISTRO_CLIENTES : []), _gd.cliente).length > 0 && !(typeof isFullAdmin === 'function' && isFullAdmin());
  if (btnAct) btnAct.classList.toggle('hidden', gdSoloLectura || !(typeof canLoadAnyModule === 'function' && canLoadAnyModule() && typeof openCentroCargas === 'function'));
  if (typeof wvPruebaPintarBoton === 'function') wvPruebaPintarBoton(_gd.cliente); // Fase W2: solo admin y solo la replica interna
  document.getElementById('gd-title').textContent = _gd.config.titulo || _gd.cliente;
  if (typeof gdPintarSede === 'function') gdPintarSede(_gd.cliente); // Fase 354: en que sede se esta
  if (typeof reportePdfPintarBoton === 'function') reportePdfPintarBoton(_gd.cliente); // Fase 355: PDF del mes (HLM)
  if (typeof onPintarBotonNuevo === 'function') onPintarBotonNuevo(_gd.cliente); // ORLANT nuevo (10/12/2026)
  // Fase 283: el supervisor abre el tablero desde su portal, en su vista (no la del cliente).
  var vistaSup = document.getElementById('gd-vista-sup');
  if (vistaSup) vistaSup.classList.toggle('hidden', !(typeof currentUser !== 'undefined' && currentUser && currentUser.rol === 'SUPERVISOR'));
  _gdPintarSubtitulo();
  _gdPintarUltimaAct();
  _gdPintarVistaYMeses();
}
function _gdPintarSubtitulo(){
  // Fase 249 (pedido de Edwin, 04/11: "entre mas sencillo, mejor"): el
  // encabezado ya no muestra la linea "Informe <meses> — <cliente>"; quedan
  // solo el titulo y "Ultima actualizacion". Los meses siguen en el boton
  // Filtros/MESES y en los exports (Excel/PDF arman su propio texto con
  // _gdMesesLblExport, nunca leian este subtitulo).
  var sub = document.getElementById('gd-sub');
  if(sub){ sub.innerHTML = ''; sub.hidden = true; }
  _gdFiltrosHeaderTexto();
}
function _gdPintarUltimaAct(){

  // Fase 131 (Parte 4): "Ultima actualizacion" -- resaltado naranja para
  // Mobilize, verde InConexion (#74B859, color de marca) para el resto.
  // Oculto si el cliente todavia no tiene ninguna carga real (nunca
  // inventa una fecha ni muestra un estado vacio confuso).
  var elUa = document.getElementById('gd-ultima-act');
  var fechaUa = _gd.ultimaActualizacion && _gd.ultimaActualizacion.fechaColombia;
  if(fechaUa){
    // Fase 176: version larga (escritorio) y corta "Act. dd/mm hh:mm" (telefono,
    // styles.css), para que quepa en una linea a 375 px.
    elUa.innerHTML = '<span class="gd-ua-largo">' + esc(gdUltimaActTexto(fechaUa, false)) + '</span>' +
      '<span class="gd-ua-corto"><abbr title="Última actualización">Act.</abbr> ' + esc(gdUltimaActTexto(fechaUa, true)) + '</span>' +
      gdConsultadoHtml(_gd.ultimaActualizacion);
    var claseUa = LISTAS_REGISTRO.claseUltimaActualizacion[_gd.cliente]; // Fase 153: del registro
    elUa.className = 'gd-ultima-act' + (claseUa ? ' ' + claseUa : '');
    elUa.style.display = '';
  } else {
    elUa.style.display = 'none';
  }

}
function _gdPintarVistaYMeses(){
  var vw = document.getElementById('gd-vista-wrap');
  if(_gd.config.vista){
    vw.style.display = '';
    document.getElementById('gd-vista-label').textContent = (_gd.config.vista.label || 'Vista').toUpperCase() + ':';
    var vs = document.getElementById('gd-vista-sel');
    vs.innerHTML = _gd.config.vista.opciones.map(function(o){ return '<option value="'+esc(o.valor)+'">'+esc(o.label)+'</option>'; }).join('');
    vs.value = _gd.vistaSel;
  } else { vw.style.display = 'none'; }

  _gdPintarMeses();
  _gdPintarCompararContra();
}

// "Comparar contra": periodo anterior automatico + cualquier periodo previo
// al mes marcado. Fase 207: solo con UN mes marcado en MESES.
function _gdPintarCompararContra(){
  var cs = document.getElementById('gd-comp-sel');
  if(cs){
    var verMes = gdMesUnicoMarcado();
    var previos = _gd.periodos.filter(function(p){ return !verMes || p < verMes; });
    cs.innerHTML = '<option value="">Período anterior (auto)</option>' +
      previos.map(function(p){ return '<option value="'+p+'">'+mesNombreLargo(p)+'</option>'; }).join('');
    cs.value = _gd.compSel && previos.indexOf(_gd.compSel) !== -1 ? _gd.compSel : '';
    if(cs.value !== _gd.compSel) _gd.compSel = cs.value;
  }
  _gdActualizarCompararContra();
}

// Fase 86 (tema 3): "Comparar contra" (periodo anterior) solo tiene
// sentido para los paneles de RESUMEN (kpi_row/line/bar/pie/combo/tabla/
// nota_kpi -- todos leen _gdResolverComp), nunca para los 5 paneles
// autonomos (Trafico Llamadas/WhatsApp, Agendas, Tipificacion, Calidad):
// esos tienen su PROPIA ventana de tiempo (ahora sincronizada con el MES
// de arriba, tema 3) y ninguno calcula un "periodo anterior" -- mostrar el
// selector ahi confundiria (pareceria que hace algo y no hace nada). Si la
// pestana/sub-pestana activa es TODA de paneles autonomos (GD_TIPOS_AUTONOMOS,
// mes-global-logic.js), se esconde el selector y se muestra una nota
// discreta en su lugar; si mezcla paneles autonomos con paneles de resumen
// (ej. Agendamiento: "Citas por Especialidad" autonomo + "Ordenamiento
// medico" de resumen en otras sub-pestanas), el selector sigue disponible
// sin cambios.
function _gdActualizarCompararContra(){
  var wrap = document.getElementById('gd-comp-wrap');
  var nota = document.getElementById('gd-comp-nota');
  if(!wrap || !nota) return;
  var tab = (_gd.config && _gd.config.layout ? (_gd.config.layout.tabs || []) : []).find(function(t){ return t.key === _gd.tab; });
  if(!tab || !tab.panels || !tab.panels.length){ wrap.style.display = ''; nota.style.display = 'none'; return; }
  var subActiva = _gdSubtabActiva(tab);
  var indicesVisibles = subActiva ? subActiva.indices : tab.panels.map(function(p,i){ return i; });
  var visibles = tab.panels.filter(function(p,i){ return indicesVisibles.indexOf(i) !== -1 && !gdPanelOculto(p); }); // Fase 332
  var todosAutonomos = gdTodosAutonomos(visibles);
  // Fase 207: con Todos o varios meses no hay "mes anterior" contra el que comparar.
  var sinComparar = todosAutonomos || !gdMesUnicoMarcado();
  wrap.style.display = sinComparar ? 'none' : '';
  // 22/12/2026: un tablero sin ninguna pestaña de resumen no habla de ellas.
  nota.style.display = sinComparar && gdDependeDeCargasGenericas(_gd.config.layout) ? '' : 'none';
  nota.textContent = todosAutonomos ? 'La comparación aplica a las pestañas de resumen' : 'La comparación aplica con un solo mes marcado en MESES';
}

// Fase 201: el mes de las tarjetas cambia con MESES. Solo se repinta lo que
// depende de el (subtitulo, Comparar contra, tarjetas y la pestaña); la lista
// de MESES no se redibuja, asi el foco se queda en la casilla.
function _gdMesDesdeMeses(){
  if(typeof _gdMesesPorPestana === 'function' && _gdMesesPorPestana() && _gd.tab){ _gd.mesesPorTab = _gd.mesesPorTab || {}; _gd.mesesPorTab[_gd.tab] = _gdMeses().slice(); } // Fase E2
  _gdPintarSubtitulo();
  _gdPintarCompararContra();
  renderGenericKpis();
  renderGenericTab(_gd.tab);
}
// ── Fase 171: al cerrar sesion, el tablero arranca sin filtros ──
// Varias personas usan el mismo usuario (pedido de Edwin): los filtros de
// cada panel (mes, cola/skill, asesor, Desde/Hasta, sub-pestaña), sus
// sincronizaciones con el MES, las caches de datos y los parametros de
// Trafico en la URL se borran al cerrar sesion. No toca la preferencia de
// tipo de grafica (no es un filtro) ni el tema.
var GD_ESTADO_A_REINICIAR = [
  '_traficoEstado', '_traficoMesSincronizado', '_traficoSinDatosMesGlobal', '_traficoSubtabActivo', '_trafico', '_traficoAgregadoActual',
  '_traficoWppEstado', '_traficoWppMesSincronizado', '_traficoWppSinDatosMesGlobal', '_traficoWppSubtabActivo', '_traficoWpp', '_traficoWppAgregadoActual', '_traficoOcupDatos', '_traficoOcupWppDatos',
  '_tipificacionEstadoCompartido', '_tipificacionEstadoCanal', '_tipificacionMesSincronizado', '_tipificacionSinDatosMesGlobal', '_tipificacionOpciones', '_tipificacionMesesTarjetas',
  '_agendasEstado', '_agendasMesSincronizado', '_agendasSinDatosMesGlobal', '_agendasOpciones',
  '_inasistenciaEstado', '_inasistenciaOpciones', '_ecOpciones', '_eaOpciones', '_eaBusqueda', '_eaUltimoRanking', '_eaLinea',
  '_encuestaEstado', '_encuestaMesSincronizado', '_encuestaOpciones', '_encuestaUltimo', '_encuestaOadUltimo',
  '_llamadasUnicasEstado', '_llamadasUnicasOpciones', '_llamadasSalidaEstado', '_llamadasSalidaOpciones',
  '_wppTiemposEstado', '_wppTiemposMesSincronizado', '_wppTiemposOpciones', '_wppTiemposUltimo', '_wppTiemposUltimoResumen',
  '_calDashFiltro', '_calDashMesSincronizado', '_calDashSinDatosMesGlobal',
  '_gdCatFiltro', '_gdFechaFiltro', '_gdSerieFiltro', '_gdUnicoFiltro', '_salOpciones', '_salEditor', '_calResOpciones',
];
// Fase 305 (bug: un filtro elegido en una campaña, ej. Tráfico «Día», aparecia
// aplicado en otra): cada CLIENTE guarda sus propios filtros. Al pasar de un
// cliente a otro se aparta el estado del anterior (los objetos de arriba, los de
// cada panel de abajo y los ?tv_/?tvw_ de la URL) y se pone el del nuevo (vacio
// si nunca se abrio). Volver a abrir el mismo cliente no cambia nada (igual que
// antes): por eso un cliente usado solo se ve y calcula exactamente igual.
var GD_ESTADO_POR_PANEL = ['_salLinea', '_encuestaVistaQ1', '_errEstado', '_cmpFiltro', '_cmpEstado', '_cmpVerTodas', '_eficaciaUltimo'];
var GD_URL_PREFIJOS_FILTRO = ['tv_', 'tvw_'];
var _gdEstadoPorCliente = {};
var _gdEstadoClienteActivo = null;
function _gdGlobal(){ return (typeof window !== 'undefined') ? window : globalThis; }
function _gdNombresEstado(){ return GD_ESTADO_A_REINICIAR.concat(GD_ESTADO_POR_PANEL); }
function _gdEsFiltroURL(k){ return GD_URL_PREFIJOS_FILTRO.some(function(p){ return k.indexOf(p) === 0; }); }
function gdApartarEstadoCliente(cliente){
  var g = _gdGlobal(), snap = { objs: {}, url: [] };
  _gdNombresEstado().forEach(function(n){
    var o = g[n];
    if(o && typeof o === 'object' && !Array.isArray(o)){
      snap.objs[n] = Object.assign({}, o);
      Object.keys(o).forEach(function(k){ delete o[k]; });
    }
  });
  try{
    if(g.location && g.history && g.history.replaceState){
      var params = new URLSearchParams(g.location.search || '');
      var quedan = new URLSearchParams();
      params.forEach(function(v, k){ if(_gdEsFiltroURL(k)) snap.url.push([k, v]); else quedan.append(k, v); });
      var qs = quedan.toString();
      g.history.replaceState(null, '', g.location.pathname + (qs ? '?' + qs : '') + (g.location.hash || ''));
    }
  }catch(e){}
  if(cliente) _gdEstadoPorCliente[cliente] = snap;
}
function gdPonerEstadoCliente(cliente){
  var g = _gdGlobal(), snap = _gdEstadoPorCliente[cliente];
  if(!snap) return;
  Object.keys(snap.objs).forEach(function(n){ if(g[n] && typeof g[n] === 'object') Object.assign(g[n], snap.objs[n]); });
  try{
    if(snap.url.length && g.location && g.history && g.history.replaceState){
      var params = new URLSearchParams(g.location.search || '');
      snap.url.forEach(function(kv){ params.set(kv[0], kv[1]); });
      var qs = params.toString();
      g.history.replaceState(null, '', g.location.pathname + (qs ? '?' + qs : '') + (g.location.hash || ''));
    }
  }catch(e){}
}
// Se llama al abrir un tablero (normal o vista previa) ANTES de pintarlo.
function gdCambiarEstadoACliente(cliente){
  if(_gdEstadoClienteActivo === cliente) return;
  gdApartarEstadoCliente(_gdEstadoClienteActivo);
  gdPonerEstadoCliente(cliente);
  _gdEstadoClienteActivo = cliente;
}

function gdReiniciarFiltros(){
  var g = (typeof window !== 'undefined') ? window : globalThis;
  _gdEstadoPorCliente = {}; _gdEstadoClienteActivo = null; // Fase 305: al cerrar sesion, nada de ningun cliente
  GD_ESTADO_A_REINICIAR.forEach(function(n){
    if(g[n] && typeof g[n] === 'object' && !Array.isArray(g[n])) Object.keys(g[n]).forEach(function(k){ delete g[n][k]; });
  });
  if(typeof _gd !== 'undefined'){
    _gd.cliente = null; _gd.config = null; _gd.cargas = {}; _gd.periodos = [];
    _gd.mesDefecto = ''; _gd.compSel = ''; _gd.vistaSel = ''; _gd.tab = null; _gd.subtab = null; _gd.mesesSel = [];
  }
  // Parametros de filtros en la URL (Trafico: tv_*/tww_*): fuera.
  try{
    if(g.location && g.location.search && g.history && g.history.replaceState){
      g.history.replaceState(null, '', g.location.pathname + (g.location.hash || ''));
    }
  }catch(e){}
}

// ── Fase 178: despues de Deshacer / Eliminar (Centro de cargas) o de una
// carga, los paneles ya abiertos vuelven a pedir sus datos ──
// Se vacian las caches de opciones de todos los paneles (y los datos de
// Trafico, que tambien se guardan en memoria) y, si el tablero de ese
// cliente esta abierto, se vuelve a armar con el mismo MES, MESES y pestaña
// (si siguen existiendo). Sin el tablero abierto, solo se vacian las caches.
function gdCachesDatos(){
  return GD_ESTADO_A_REINICIAR.filter(function(n){ return /Opciones$/.test(n) || n === '_trafico' || n === '_traficoWpp' || n === '_traficoOcupDatos' || n === '_traficoOcupWppDatos'; }); // Fase OC1: «Actualizar datos» relee la ocupación (y la de WhatsApp)
}
async function gdDatosCambiaron(cliente){
  var g = (typeof window !== 'undefined') ? window : globalThis;
  gdCachesDatos().forEach(function(n){
    if(g[n] && typeof g[n] === 'object' && !Array.isArray(g[n])) Object.keys(g[n]).forEach(function(k){ delete g[n][k]; });
  });
  var overlay = (typeof document !== 'undefined') ? document.getElementById('gd-overlay') : null;
  if(!overlay || !overlay.classList.contains('show') || !_gd.cliente || (cliente && _gd.cliente !== cliente)) return;
  var conservar = { mesesSel: _gdMeses().slice(), compSel: _gd.compSel, vistaSel: _gd.vistaSel, tab: _gd.tab }; // Fase 201: el mes sale de MESES
  try{
    var resp = await apiRequest('GET','/dashboard/'+encodeURIComponent(_gd.cliente));
    _gd.config = resp.config;
    _gd.cargas = resp.secciones || {};
  }catch(e){ return; } // se queda lo que ya se veia; al reabrir el tablero sale bien
  await _gdBootstrap(conservar);
}

// ── Fase 167: filtro "Meses" (varios meses sueltos, lado a lado) ──
function _gdMeses(){ return (_gd && _gd.mesesSel) || []; }

function _gdPintarMeses(){
  var lista = document.getElementById('gd-meses-lista');
  if(!lista) return;
  _gd.mesesSel = _gdMeses().filter(function(m){ return _gd.periodos.indexOf(m) !== -1; });
  lista.innerHTML = _gd.periodos.map(function(p){ // mismo orden que el MES (del mas nuevo al mas viejo)
    return '<label class="filtro-check gd-meses-op"><input type="checkbox" value="'+esc(p)+'"'+(_gd.mesesSel.indexOf(p) !== -1 ? ' checked' : '')+
      ' data-onchange="onGdMesesChange()"> '+esc(mesNombreLargo(p))+'</label>';
  }).join('') || '<p class="gd-meses-ayuda">Sin meses con datos.</p>';
  _gdMesesBoton();
}

// Texto del boton y marca de "filtro activo". No redibuja la lista: asi el
// foco se queda en la casilla que se acaba de marcar (teclado).
function _gdMesesBoton(){
  var btn = document.getElementById('gd-meses-btn');
  if(btn) btn.textContent = gdMesesTexto(_gd.mesesSel, mesNombreLargo);
  _gdFiltrosHeaderTexto(); // Fase 175
  var wrap = document.getElementById('gd-meses-wrap');
  if(wrap) wrap.classList.toggle('gd-meses-activo', _gdMeses().length > 0);
  // Fase E2: en ORLANT el filtro de meses va dentro de cada pestaña; el del encabezado se oculta.
  if(wrap && wrap.style) wrap.style.display = (typeof _gdMesesPorPestana === 'function' && _gdMesesPorPestana()) ? 'none' : 'flex';
}

// ── Fase E2 (Edwin, reunión 02/12/2026): filtro de meses dentro de cada pestaña (ORLANT) ──
// Usa el mismo estado de siempre (_gd.mesesSel, lo leen las tarjetas y cada panel), pero cada pestaña guarda
// el suyo (_gd.mesesPorTab) y lo vuelve a poner al entrar. Selección múltiple: Todos, uno o varios meses.
function _gdMesesPorPestana(){ return !!(typeof _gd !== 'undefined' && _gd && typeof gdMesesPorPestanaCliente === 'function' && gdMesesPorPestanaCliente(_gd.cliente)); }
function gdMesesPestanaHtml(tab){
  if(!_gdMesesPorPestana() || !gdTabConMesesPropios(_gd.cliente, tab)) return '';
  var sel = _gdMeses();
  var meses = (_gd.periodos || []).slice().sort();
  var uno = _gdVistaUnMes(); // 22/12/2026: vista de un solo mes, sin «Todos»
  var btn = function(valor, texto, on){ return '<button type="button" class="gd-subtab-btn' + (on ? ' on' : '') + '" data-gdmes="' + esc(valor) + '" aria-pressed="' + (on ? 'true' : 'false') + '">' + esc(texto) + '</button>'; };
  return '<div class="gd-meses-pestana" role="group" aria-label="Meses de esta pestaña"><span class="gd-meses-pestana-lbl">' + (uno ? 'Mes' : 'Meses') + '</span>' +
    (uno ? '' : btn('', 'Todos', !sel.length)) + meses.map(function(m){ return btn(m, _gdMesLargo(m), sel.indexOf(m) !== -1); }).join('') + '</div>';
}
function gdMesesPestanaClick(mes){
  _gd.mesesSel = gdMesesAlternar(_gdMeses(), mes);
  if(mes && _gdVistaUnMes()) _gd.mesesSel = [mes];
  _gdMesesBoton();
  _gdMesDesdeMeses();
  var b = document.querySelector('#gd-panels button[data-gdmes="' + (window.CSS && CSS.escape ? CSS.escape(mes) : mes) + '"]');
  if(b) b.focus(); // el foco se queda en el mes que se acaba de tocar (teclado)
}
// ── 22/12/2026 (revisión visual): el mes de arriba es siempre el que se ve adentro ──
// Una vista de UN solo mes (Inasistencia «Por especialidad», Encuestas «Por entidad» y «Por día») se elige con los botones
// de arriba: al entrar queda marcado el mes que se muestra y al volver a una vista de varios meses vuelve lo que había.
function _gdVistaUnMes(){ return !!(_gd.mesesUno && _gd.mesesUno[_gd.tab]); }
function _gdPonerMeses(lista){
  if(lista.join(',') !== _gdMeses().join(',')){
    _gd.mesesSel = lista.slice();
    _gd.mesesPorTab = _gd.mesesPorTab || {}; _gd.mesesPorTab[_gd.tab] = lista.slice();
    _gdMesesBoton();
    _gdPintarSubtitulo();
    _gdPintarCompararContra();
    renderGenericKpis();
  }
  var fila = document.querySelector('#gd-panels .gd-meses-pestana');
  var tab = ((_gd.config && _gd.config.layout && _gd.config.layout.tabs) || []).find(function(t){ return t.key === _gd.tab; });
  var html = fila && tab ? gdMesesPestanaHtml(tab) : '';
  if(!html || html === fila.outerHTML) return;
  var foco = fila.contains(document.activeElement) ? document.activeElement.getAttribute('data-gdmes') : null;
  fila.outerHTML = html;
  if(foco === null) return;
  var b = document.querySelector('#gd-panels .gd-meses-pestana [data-gdmes="' + foco + '"]');
  if(b) b.focus();
}
// `meses`: los que puede mostrar la vista (ya filtrados por los de arriba); `visto`: el último que se miró. Devuelve el mes
// a dibujar, o '' si este tablero no tiene los botones arriba (la vista usa entonces los suyos).
function gdUnMesArriba(meses, visto){
  if(!_gdMesesPorPestana() || !meses || !meses.length) return '';
  _gd.mesesUno = _gd.mesesUno || {};
  if(!_gd.mesesUno[_gd.tab]) _gd.mesesUno[_gd.tab] = { antes: _gdMeses().slice() };
  var mes = meses.indexOf(visto) !== -1 ? visto : meses[meses.length - 1];
  _gdPonerMeses([mes]);
  return mes;
}
function gdVariosMesesArriba(){
  if(!_gdVistaUnMes()) return false;
  var antes = _gd.mesesUno[_gd.tab].antes;
  delete _gd.mesesUno[_gd.tab];
  _gdPonerMeses(antes);
  return true;
}
// Un filtro de mes propio del panel (WhatsApp › Nivel de Servicio) marca ese mismo mes arriba. true = se redibujó la pestaña.
function gdMarcarMesArriba(mes){
  if(!_gdMesesPorPestana() || !mes || (_gd.periodos || []).indexOf(mes) === -1 || _gdMeses().join(',') === mes) return false;
  _gd.mesesSel = [mes];
  _gdMesesBoton();
  _gdMesDesdeMeses();
  return true;
}
// Al cambiar de pestaña: guarda los meses de la que se deja y pone los de la nueva (Todos si nunca se eligió).
function _gdMesesAlCambiarTab(anterior, nueva){
  if(!_gdMesesPorPestana()) return;
  _gd.mesesPorTab = _gd.mesesPorTab || {};
  if(anterior) _gd.mesesPorTab[anterior] = _gdMeses().slice();
  var tabs = (_gd.config && _gd.config.layout && _gd.config.layout.tabs) || [];
  var t = tabs.find(function(x){ return x.key === nueva; });
  _gd.mesesSel = gdTabConMesesPropios(_gd.cliente, t) ? (_gd.mesesPorTab[nueva] || []).filter(function(m){ return (_gd.periodos || []).indexOf(m) !== -1; }) : [];
  _gdMesesBoton();
  _gdPintarSubtitulo();
  renderGenericKpis();
}

// La lista se cierra al hacer clic afuera, y con Escape: en fase de CAPTURA,
// para que ese Escape cierre SOLO la lista y no llegue al Escape de los
// modales (motion-helpers.js), que cerraria el tablero entero.
if(typeof document !== 'undefined' && document.addEventListener){
  document.addEventListener('click', function(e){
    var det = document.getElementById('gd-meses');
    if(det && det.open && !det.contains(e.target)) det.open = false;
  });
  document.addEventListener('keydown', function(e){
    var det = document.getElementById('gd-meses');
    if(e.key !== 'Escape' || !det || !det.open) return;
    e.stopPropagation();
    e.preventDefault();
    det.open = false;
    var b = document.getElementById('gd-meses-btn');
    if(b) b.focus();
  }, true);
}

function onGdMesesChange(){
  var marcados = document.querySelectorAll('#gd-meses-lista input:checked');
  _gd.mesesSel = Array.prototype.map.call(marcados, function(x){ return x.value; }).sort();
  _gdMesesBoton();
  _gdMesDesdeMeses();
}

function gdMesesTodos(){
  _gd.mesesSel = [];
  _gdPintarMeses();
  var det = document.getElementById('gd-meses');
  if(det) det.open = false;
  var b = document.getElementById('gd-meses-btn');
  if(b) b.focus();
  _gdMesDesdeMeses();
}

function onGdCompChange(){
  _gd.compSel = document.getElementById('gd-comp-sel').value;
  renderGenericKpis();
  renderGenericTab(_gd.tab);
}
function exportGenericDashboard(){ if(typeof _gdExport === 'function') _gdExport(); }
function onGdVistaChange(){
  _gd.vistaSel = document.getElementById('gd-vista-sel').value;
  renderGenericKpis();
  renderGenericTab(_gd.tab);
}

// Fase 86 (tema 3): el boton "Ver <mes>" del aviso "sin datos" de un panel
// autonomo (trafico_combo/trafico_whatsapp_combo/agendas_panel/
// tipificacion_panel) mueve el mes de ARRIBA -- asi el resto de pestanas
// tambien queda consistente con lo que se ve. Fase 201: sin selector MES,
// deja marcado SOLO ese mes en MESES (el mes de las tarjetas sale de ahi).
function _gdIrAMes(mes){
  _gd.mesesSel = (_gd.periodos || []).indexOf(mes) !== -1 ? [mes] : [];
  _gdPintarMeses();
  _gdMesDesdeMeses();
}

// _gdFinDeMes: ver gdFinDeMes en mes-global-logic.js (mismo criterio,
// extraido ahi para poder probarlo con node:test sin cargar el navegador).
var _gdFinDeMes = gdFinDeMes;

// HTML del aviso "sin datos para el mes elegido arriba" + boton al ultimo
// mes con datos -- mismo texto/estructura para los 5 paneles autonomos
// (Fase 86, tema 3): "Sin datos de <etiqueta> para <mes elegido> — el
// ultimo mes con datos es <ultimo mes> [Ver <ultimo mes>]".
// `formatearMes` (Fase 122, opcional): funcion de formato del mes a usar en
// este mensaje -- por defecto _gdMesLbl (formato corto, "Sep-26"), que
// siguen usando los paneles autonomos de siempre (Trafico/Agendas/
// Tipificacion). Efectividad de Agendamiento/Citas pasan mesNombreLargo
// (mes-nombre-logic.js) para mostrar el nombre completo ("Septiembre
// 2026"), pedido textual de Edwin -- sin este parametro, el comportamiento
// es EXACTAMENTE igual al de siempre.
// 09/12/2026 (OK del usuario): cuando la API FALLA, el panel lo dice claro y ofrece Reintentar -- distinto del
// «Sin datos» real (la consulta respondió bien y no hay filas). No cambia datos ni números: solo el aviso.
var GD_ERROR_CARGA_TXT = 'No se pudo cargar, intenta de nuevo.';
function gdErrorCargaHtml(i){
  return '<div class="gd-aviso-error" role="alert"><span>'+GD_ERROR_CARGA_TXT+'</span> '+
    '<button type="button" class="btn-sm gd-reintentar" data-onclick="gdReintentarPanel('+Number(i)+')">Reintentar</button></div>';
}
// Pinta el aviso en el contenedor del panel, dentro de su tarjeta con el título.
function gdErrorCargaCardHtml(titulo, i){
  return '<div class="aurora-card"><div class="aurora-card-title">'+esc(titulo)+'</div>'+gdErrorCargaHtml(i)+'</div>';
}
function gdMostrarErrorCarga(i, titulo){
  var host = document.getElementById('gd-p'+i);
  if(host) host.innerHTML = gdErrorCargaCardHtml(titulo, i);
}
// Vuelve a dibujar SOLO ese panel de la pestaña abierta (las cargas que fallaron no quedaron guardadas).
function gdReintentarPanel(i){
  if(typeof _gd === 'undefined' || !_gd.config) return;
  var tab = (_gd.config.layout.tabs || []).find(function(t){ return t.key === _gd.tab; });
  if(tab && tab.panels && tab.panels[i]) _gdRenderPanel(tab.panels[i], i);
}

function _gdAvisoSinDatosMesHtml(etiqueta, mesElegido, ultimoMesConDatos, formatearMes){
  var fmt = formatearMes || _gdMesLargo;
  var msg = 'Sin datos de ' + esc(etiqueta) + ' para ' + esc(fmt(mesElegido)) + '.';
  if(ultimoMesConDatos){
    msg += ' El último mes con datos es ' + esc(fmt(ultimoMesConDatos)) +
      ' <button class="btn-sm" data-mes="'+esc(ultimoMesConDatos)+'" data-onclick="_gdIrAMes(this.dataset.mes)">Ver '+esc(fmt(ultimoMesConDatos))+'</button>';
  }
  // Fase 144 (A6, hallazgo D05): clase en vez de estilo en linea + role="status"
  // (lo anuncia un lector de pantalla). Dentro de la grilla de tarjetas KPI
  // (.aurora-kpis) ocupa TODO el ancho -- antes quedaba encajado en una celda
  // de ~150px, partido en 5 renglones (Calidad con el mes en curso sin datos).
  return '<div class="gd-aviso-mes" role="status">'+msg+'</div>';
}

// Fase 144 (A6): un panel de grafica sin datos para el mes elegido muestra
// UNA linea de texto en vez de un <canvas> vacio sin explicacion (mismo
// criterio F09 de la Fase 136 que ya usan Calidad y Mis Resultados).
function _gdPanelVacioEnCanvas(i, texto){
  var canvasId = 'gd-c'+i;
  var c = document.getElementById(canvasId);
  var wrap = c ? c.parentElement : null;
  if(!wrap) return;
  if(_gd.charts[canvasId]){ try{ _gd.charts[canvasId].destroy(); }catch(e){} delete _gd.charts[canvasId]; }
  wrap.innerHTML = '<div class="gd-panel-vacio">'+esc(texto)+'</div>';
}

function renderGenericBanner(){
  var host = document.getElementById('gd-kpis');
  var hayCargas = Object.keys(_gd.cargas).some(function(s){ return (_gd.cargas[s]||[]).length; });
  var esModulo = _gd.cliente === 'INVENTARIO' || _gd.cliente === 'GERENCIA';
  var ex = document.getElementById('gd-nodata-banner');
  // Fase 145: un dashboard solo de paneles autonomos (Mobilize) nunca
  // muestra este aviso -- ver gdMostrarAvisoSinCargas (mes-global-logic.js).
  var layoutGd = (_gd.config && _gd.config.layout) || {};
  // Fase 153 (P3): cliente nuevo con todas las pestanas ocultas (Clinica
  // Aurora antes de su primera carga) -- un aviso en vez de la pagina en blanco.
  if(!esModulo && gdTodasLasPestanasOcultas(layoutGd)){
    if(!ex){ ex = document.createElement('div'); ex.id = 'gd-nodata-banner'; ex.className = 'gd-nodata-banner'; host.appendChild(ex); }
    ex.innerHTML = '<strong>Este dashboard todavía no tiene datos.</strong> Cada pestaña aparece sola cuando se cargan los datos de su módulo (Cargar Datos).';
    return;
  }
  if(esModulo || !gdMostrarAvisoSinCargas(layoutGd, hayCargas)){ if(ex) ex.remove(); return; }
  if(ex) return;
  var d = document.createElement('div');
  d.id = 'gd-nodata-banner';
  d.style.cssText = 'grid-column:1/-1;background:var(--c-warning-bg);border:1px solid var(--c-warning);border-radius:8px;padding:12px 16px;color:var(--c-warning-dark);font-size:0.85rem';
  d.innerHTML = avisoPendientePuedeCargar() ? 'Este dashboard todavía no tiene datos cargados. Un usuario con permiso de <strong>Cargar Datos</strong> debe subir los Excel del periodo.' : '<strong>Información pendiente.</strong> Los datos de este tablero todavía no están disponibles. Aparecerán aquí en cuanto se carguen.'; // Fase 296
  host.appendChild(d);
}

function renderGenericKpis(){
  var strip = document.getElementById('gd-kpis');
  var kpis = (_gd.config.layout && _gd.config.layout.kpis) || [];
  if(!kpis.length){ strip.innerHTML = ''; renderGenericBanner(); return; }
  strip.innerHTML = kpis.map(_gdKpiCardHtml).join('');
  renderGenericBanner();
}

// `oculta: true` (opcional, en la config de la pestana) la saca del menu sin
// borrar nada -- panels/subtabs/datos/calculos siguen intactos, solo no se
// renderiza su boton ni puede quedar como pestana activa por defecto
// (_gdBootstrap, abajo, usa el mismo filtro). Revertir = quitar `oculta` de
// la config (server/dashboard-config-seed.js).
function _gdTabsVisibles(){
  var tabs = (_gd.config.layout.tabs || []).filter(function(t){ return !t.oculta; });
  // Fase 297: Aurora y HLM, orden pedido por el supervisor (solo al mostrar; la base no cambia).
  return typeof pestanasOrdenCliente === 'function' ? pestanasOrdenCliente(tabs, _gd.cliente) : tabs;
}
// Fase 314 (Clinica Aurora): vistas que no van en la fila de pestañas sino como boton
// aparte en la esquina superior derecha (#gd-li-btn). Mismo acceso: solo si la
// pestaña existe y no esta oculta para quien mira (_gdTabsVisibles).
var GD_TABS_BOTON_APARTE = ['lineas_internas'];
function _gdActualizarBotonAparte(){
  var wrap = document.getElementById('gd-li-wrap'), btn = document.getElementById('gd-li-btn');
  if(!wrap || !btn) return;
  var hay = _gdTabsVisibles().some(function(t){ return GD_TABS_BOTON_APARTE.indexOf(t.key) !== -1; });
  wrap.classList.toggle('hidden', !hay);
  var on = hay && GD_TABS_BOTON_APARTE.indexOf(_gd.tab) !== -1;
  btn.classList.toggle('on', on);
  btn.setAttribute('aria-pressed', on ? 'true' : 'false');
}
function gdAbrirVistaAparte(key){ switchGenericTab(key); }
function renderGenericTabs(){
  _gdActualizarBotonAparte();
  document.getElementById('gd-tabs').innerHTML = _gdTabsVisibles().filter(function(t){ return GD_TABS_BOTON_APARTE.indexOf(t.key) === -1; }).map(function(t){
    // Fase 163: la pestana lleva el color de su seccion (Llamadas/WhatsApp/Salida).
    var sec = gdSeccionDeTipo(t.panels && t.panels[0] && t.panels[0].tipo);
    return '<button class="atab'+(sec ? ' gd-tab-sec-'+sec : '')+'" data-gdtab="'+esc(t.key)+'">'+esc(t.label)+'</button>';
  }).join('');
  if(typeof gdMenuLateralAplicar === 'function') gdMenuLateralAplicar(_gd.cliente); // Fase 348 (G) / 349 / 350: menu lateral, solo los clientes de la lista (Mobilize, Aurora, HLM y ORLANT)
  if(typeof gdPestanasMas === 'function') gdPestanasMas(); // 22/12/2026: «N más ›» si la fila de pestañas no cabe
}

// La navegacion por pestanas usa data-gdtab (no un onclick con texto libre).
document.getElementById('gd-tabs').addEventListener('click', function(e){
  var btn = e.target.closest('button[data-gdtab]');
  if(btn) switchGenericTab(btn.dataset.gdtab);
});

// El boton "Aplicar filtros" de Calidad lleva la campana en data-camp (no en
// un onclick con texto libre — mismo criterio que data-gdtab de arriba y
// data-cliente de dashboards-admin.js: evita inyeccion via el nombre).
document.getElementById('gd-panels').addEventListener('click', function(e){
  var btn = e.target.closest('button[data-calapply]');
  if(btn) _calDashAplicarFiltros(btn.dataset.camp, Number(btn.dataset.i));
  var subBtn = e.target.closest('button[data-gdsubtab]');
  if(subBtn) switchGenericSubtab(subBtn.dataset.gdsubtab);
  var mesBtn = e.target.closest('button[data-gdmes]'); // Fase E2
  if(mesBtn) gdMesesPestanaClick(mesBtn.dataset.gdmes);
});

// Fase 136 (PR 6): transicion de entrada SOLO al cambiar de pestana/sub-
// pestana real (aqui y en switchGenericSubtab) -- NUNCA en
// onGdMesesChange/onGdCompChange/onGdVistaChange/_gdIrAMes ni en el
// listener de theme.js, que tambien llaman a renderGenericTab() pero son
// cambios de FILTRO (mes/comparar/vista), no de seccion -- un supervisor
// los usa para leer una cifra rapido, frecuentes, no deben esperar una
// animacion (ver docs/auditoria-ui-fase135.md, Paso 4: "nada que retrase
// ver un numero"). motionEnter() esta en motion-helpers.js.
// `op` (Lentitud 04/12, parte 2; solo lo usa _gdBootstrap): `anterior` = la pestaña de la que se viene (por
// defecto _gd.tab); `siIgual` = la firma (_gdFirmaPestana) con la que ya está dibujada: si no cambió, no se vuelve
// a dibujar (y si cambió, se redibuja sin la animación de entrada: la pestaña ya estaba a la vista).
function switchGenericTab(key, op){
  op = op || {};
  var anterior = ('anterior' in op) ? op.anterior : _gd.tab;
  _gd.tab = key;
  if(anterior !== key && typeof _gdMesesAlCambiarTab === 'function') _gdMesesAlCambiarTab(anterior, key); // Fase E2: cada pestaña con sus meses (ORLANT)
  var redibujar = !(op.siIgual && op.siIgual === _gdFirmaPestana() && document.getElementById('gd-panels').children.length);
  if(redibujar) _gd.subtab = null; // cada pestana nueva empieza en su primera sub-pestana (si tiene)
  document.querySelectorAll('#gd-tabs .atab').forEach(function(el){ el.classList.toggle('atab-active', el.dataset.gdtab===key); });
  if(typeof gdPestanaALaVista === 'function') gdPestanaALaVista(); // 22/12/2026
  _gdActualizarBotonAparte(); // Fase 314
  if(redibujar){
    Object.keys(_gd.charts).forEach(function(k){ try{_gd.charts[k].destroy();}catch(e){} delete _gd.charts[k]; });
    renderGenericTab(key);
    if (!('siIgual' in op)) { if (typeof motionEnter === 'function') motionEnter(document.getElementById('gd-panels')); }
  }
  _gdActualizarCompararContra();
}

// Sub-pestanas dentro de una pestana (Fase 40): campo opcional `subtabs` en
// la config de la pestana -- [{ key, label, indices:[...] }], cada `indices`
// apunta a posiciones del MISMO array `panels` de siempre (no se duplica ni
// reordena nada). Si la pestana no trae `subtabs`, el comportamiento es
// identico al de antes (todas sus graficas en la rejilla de 2 columnas) --
// asi AURORA, HOSPITAL LA MARIA y las 9 plantillas de cliente, que nunca
// traen este campo, no se ven afectadas por este cambio.
function _gdSubtabActiva(tab){
  if(!tab.subtabs || !tab.subtabs.length) return null;
  var encontrada = tab.subtabs.find(function(s){ return s.key === _gd.subtab; });
  return encontrada || tab.subtabs[0];
}
function switchGenericSubtab(key){
  _gd.subtab = key;
  Object.keys(_gd.charts).forEach(function(k){ try{_gd.charts[k].destroy();}catch(e){} delete _gd.charts[k]; });
  renderGenericTab(_gd.tab);
  if (typeof motionEnter === 'function') motionEnter(document.getElementById('gd-panels'));
  _gdActualizarCompararContra();
}

// Fase 276: UNA sola lista de los paneles grandes y autonomos (filtros, KPIs,
// graficas y export propios, ancho completo): la usan el armado del panel y
// la exclusion de la rejilla de graficas, que antes eran dos copias a mano.
var GD_TIPOS_PANEL_PROPIO = ['trafico_combo', 'trafico_whatsapp_combo', 'agendas_panel', 'inasistencia_panel', 'tipificacion_panel',
  'efectividad_agendamiento_panel', 'efectividad_citas_panel', 'salida_panel', 'total_trafico_panel', 'llamadas_unicas_panel',
  'encuesta_panel', 'calidad_resumen_panel', 'calidad_monitoreos_panel', 'agendas_usuaria_panel', 'flujo_hora_panel', 'errores_panel', 'aurora_inasistencia_panel', 'aurora_encuestas_panel', 'aurora_li_flujo_panel', 'aurora_li_cdr_panel', 'aurora_li_whatsapp_panel', 'sta_resumen_panel']; // Fase STA // Fase 311 // Fase 306 // Fase 284: errores_panel
GD_TIPOS_PANEL_PROPIO.push('equidad_panel'); // Equidad profesionales (ORLANT, 24/11)
// Paneles que nunca van en la rejilla de graficas (<canvas id="gd-c<i>">).
var GD_TIPOS_SIN_LIENZO = ['kpi_row', 'calidad_kpis', 'tabla', 'nota_kpi'].concat(GD_TIPOS_PANEL_PROPIO);

// Fase 332: un panel con `oculto: true` en la configuracion no se dibuja ni se exporta
// (queda en dashboards_config y su codigo de lectura sigue ahi; se vuelve a ver quitando la marca).
function gdPanelOculto(p){ return !!(p && p.oculto === true); }

function renderGenericTab(key){
  var tab = (_gd.config.layout.tabs || []).find(function(t){ return t.key===key; });
  var host = document.getElementById('gd-panels');
  if(!tab){ host.innerHTML = ''; return; }
  var panels = tab.panels || [];
  var subActiva = _gdSubtabActiva(tab);
  // Sin `subtabs`: todos los indices del tab, igual que siempre. Con
  // `subtabs`: solo los indices de la sub-pestana activa.
  var indicesVisibles = (subActiva ? subActiva.indices : panels.map(function(p,i){ return i; })).filter(function(i){ return !gdPanelOculto(panels[i]); }); // Fase 332
  var subtabsHtml = '';
  if(tab.subtabs && tab.subtabs.length > 1){
    subtabsHtml = '<div class="gd-subtabs">' + tab.subtabs.map(function(s){
      return '<button class="gd-subtab-btn' + (s.key===subActiva.key?' on':'') + '" data-gdsubtab="' + esc(s.key) + '">' + esc(s.label) + '</button>';
    }).join('') + '</div>';
  }

  // KPI-row panels van fuera de la rejilla; el resto en una rejilla de 2 columnas
  var html = (typeof gdMesesPestanaHtml === 'function' ? gdMesesPestanaHtml(tab) : '') + subtabsHtml; // Fase E2: meses de la pestaña (ORLANT), arriba de todo
  // Fase 307: en una pestaña que tambien tiene graficas en la rejilla (Calidad de
  // ORLANT: indicadores + torta + barras), «Resultado de los monitoreos» va al
  // FINAL, despues de la rejilla, para no correr lo que ya se veia. Sin rejilla
  // (Mobilize, Aurora, HLM) queda donde siempre.
  var tieneRejilla = panels.some(function(p, i){ return indicesVisibles.indexOf(i) !== -1 && GD_TIPOS_SIN_LIENZO.indexOf(p.tipo) === -1; });
  var htmlAlFinal = '';
  var liTortasAbierto = false; // Fase 314
  panels.forEach(function(p, i){
    if(indicesVisibles.indexOf(i) === -1) return;
    if(liTortasAbierto && p.tipo !== 'aurora_li_cdr_panel' && p.tipo !== 'aurora_li_whatsapp_panel'){ html += '</div>'; liTortasAbierto = false; }
    if(p.tipo === 'calidad_monitoreos_panel' && tieneRejilla){ var secAlFinal = gdClaseSeccion(gdSeccionDeTipo(p.tipo)); htmlAlFinal += '<div id="gd-p'+i+'"'+(secAlFinal ? ' class="'+secAlFinal+'"' : '')+'></div>'; return; }
    if(p.tipo === 'kpi_row' || p.tipo === 'calidad_kpis'){
      // El filtro de asesor/fecha de Calidad (_gdRenderCalidad) va ANTES de
      // la rejilla de tarjetas KPI, nunca adentro (.aurora-kpis es un
      // flex/grid de tarjetas — un filtro adentro se veria como una tarjeta
      // rota). kpi_row (sin Calidad) no tiene filtro: el div queda vacio.
      if(p.tipo === 'calidad_kpis') html += '<div id="gd-f'+i+'"></div>';
      html += '<div class="aurora-kpis" id="gd-p'+i+'"></div>';
    } else if(p.tipo === 'tabla'){
      html += '<div class="aurora-card"><div class="aurora-card-title">'+esc(p.titulo||'')+'</div>'+
        '<div style="overflow-x:auto"><table class="aurora-rank-table" id="gd-p'+i+'"></table></div></div>';
    } else if(GD_TIPOS_PANEL_PROPIO.indexOf(p.tipo) !== -1){
      // Panel grande y autonomo (filtros + KPIs + grafica + export propios):
      // no entra en la rejilla de 2 columnas, ocupa el ancho completo.
      // agendas_panel (Fase 78), inasistencia_panel (Fase 98),
      // tipificacion_panel (Fase 77, ORLANT), efectividad_agendamiento_panel
      // y efectividad_citas_panel (Fase 111), salida_panel (Fase 127),
      // llamadas_unicas_panel (Fase 138, PR3, Mobilize) siguen el mismo
      // criterio. Fase 163: el contenedor lleva el color de su seccion.
      var claseSec = gdClaseSeccion(gdSeccionDeTipo(p.tipo));
      // Fase 314 (Aurora, Gestión líneas internas): las tortas de llamadas y de
      // WhatsApp van lado a lado (llamadas a la izquierda), una debajo de otra en pantallas angostas.
      var liTorta = (p.tipo === 'aurora_li_cdr_panel' || p.tipo === 'aurora_li_whatsapp_panel');
      if(liTorta && !liTortasAbierto){ html += '<div class="li-tortas">'; liTortasAbierto = true; }
      if(!liTorta && liTortasAbierto){ html += '</div>'; liTortasAbierto = false; }
      if(p.notaFuente) html += '<p class="lu-aviso gd-nota-fuente">'+esc(p.notaFuente)+'</p>'; // Fase AU14: réplica que lee la real
      html += '<div id="gd-p'+i+'"'+(claseSec ? ' class="'+claseSec+'"' : '')+'></div>';
    } else if(p.tipo === 'nota_kpi'){
      // KPI anual con texto explicativo (ej. efectividad de ordenamiento
      // medico): es texto, no un grafico — mismo criterio que trafico_combo,
      // ancho completo, sin canvas.
      html += '<div id="gd-p'+i+'"></div>';
    }
  });
  if(liTortasAbierto) html += '</div>'; // Fase 314
  // Fase 276: los paneles que se dibujan solos (GD_TIPOS_PANEL_PROPIO) y los de
  // texto/tabla/KPI nunca llevan la tarjeta con <canvas> de la rejilla (antes
  // esta lista era una copia a mano y le faltaba flujo_hora_panel: Mobilize ›
  // Flujo por hora quedaba con un lienzo vacio).
  var chartPanels = panels.map(function(p,i){ return {p:p,i:i}; }).filter(function(x){ return indicesVisibles.indexOf(x.i)!==-1 && GD_TIPOS_SIN_LIENZO.indexOf(x.p.tipo) === -1; });
  if(chartPanels.length){
    html += '<div class="aurora-grid-2">' + chartPanels.map(function(x){
      var conmuta = (x.p.tipo === 'line' || x.p.tipo === 'bar' || x.p.tipo === 'area');
      var eff = _gdPanelTipo(x.p, x.i);
      var tools = conmuta ? '<span class="gd-panel-tools">' +
        ['line','bar','area'].map(function(t){
          return '<button data-t="' + t + '"' + (t === eff ? ' class="on"' : '') +
            ' data-onclick="_gdCyclePanelTipo(' + x.i + ',\'' + t + '\')">' +
            (t === 'line' ? 'Líneas' : t === 'bar' ? 'Barras' : 'Área') + '</button>';
        }).join('') + '</span>' : '';
      var filtroDiv = _gdPanelFiltroTipo(x.p) ? '<div id="gd-f'+x.i+'"></div>' : '';
      var totalSpan = x.p.filtroSerie ? '<span id="gd-serietot-'+x.i+'" style="font-size:var(--fs-note);color:var(--c-text-muted);font-weight:600;margin-left:10px"></span>' : '';
      var notasDiv = (x.p.notas && x.p.notas.length) ? '<div id="gd-notas-'+x.i+'" style="padding:10px 4px 2px;font-size:var(--fs-note);color:var(--c-text-2);line-height:1.5"></div>' : '';
      return '<div class="aurora-card"><div class="aurora-card-title' + (tools ? ' gd-flex' : '') + '">' +
        '<span>' + esc(x.p.titulo || '') + '</span>' + totalSpan + tools + '</div>' + filtroDiv +
        '<div class="aurora-chart-wrap" style="height:230px"><canvas id="gd-c'+x.i+'"></canvas></div>' + notasDiv + '</div>';
    }).join('') + '</div>';
  }
  html += htmlAlFinal; // Fase 307
  host.innerHTML = html;

  panels.forEach(function(p, i){ if(indicesVisibles.indexOf(i)!==-1) _gdRenderPanel(p, i); });
}

function _gdRenderPanel(p, i){
  if(p.tipo === 'kpi_row'){
    var el = document.getElementById('gd-p'+i); if(!el) return;
    el.innerHTML = (p.items||[]).map(_gdKpiCardHtml).join('');
    return;
  }

  if(p.tipo === 'calidad_kpis' || p.tipo === 'calidad_pie' || p.tipo === 'calidad_bar_asesores'){ _gdRenderCalidad(p, i); return; }

  if(p.tipo === 'trafico_combo'){ _traficoRenderPanel(p, i); return; }
  if(p.tipo === 'trafico_whatsapp_combo'){ _traficoWppRenderPanel(p, i); return; }
  if(p.tipo === 'agendas_panel'){ _agendasRenderPanel(p, i); return; }
  if(p.tipo === 'efectividad_agendamiento_panel'){ _efectividadAgendamientoRenderPanel(p, i); return; }
  if(p.tipo === 'inasistencia_panel'){ _inasistenciaRenderPanel(p, i); return; }
  if(p.tipo === 'efectividad_citas_panel'){ _efectividadCitasRenderPanel(p, i); return; }
  if(p.tipo === 'tipificacion_panel'){ _tipificacionRenderPanel(p, i); return; }
  if(p.tipo === 'salida_panel'){ _salidaRenderPanel(p, i); return; }
  if(p.tipo === 'calidad_resumen_panel'){ _calidadResumenRenderPanel(p, i); return; } // Fase 172
  if(p.tipo === 'calidad_monitoreos_panel'){ _cmpRender(p, i); return; } // Fase 256
  if(p.tipo === 'agendas_usuaria_panel'){ _auRender(p, i); return; } // Fase 259
  if(p.tipo === 'aurora_inasistencia_panel'){ _abRenderInasistencia(p, i); return; } // Fase 306
  if(p.tipo === 'aurora_encuestas_panel'){ _abRenderEncuestas(p, i); return; } // Fase 306
  if(p.tipo === 'aurora_li_flujo_panel' || p.tipo === 'aurora_li_cdr_panel' || p.tipo === 'aurora_li_whatsapp_panel'){ _liRender(p, i); return; } // Fase 311
  if(p.tipo === 'flujo_hora_panel'){ _flujoHoraRenderPanel(p, i); return; } // Fase 196
  if(p.tipo === 'errores_panel'){ _erroresRenderPanel(p, i); return; } // Fase 284
  if(p.tipo === 'sta_resumen_panel'){ _staResumenRenderPanel(p, i); return; } // Fase STA
  if(p.tipo === 'equidad_panel'){ _equidadRenderPanel(p, i); return; } // Equidad profesionales (24/11)
  if(p.tipo === 'total_trafico_panel'){ _totalTraficoRenderPanel(p, i); return; } // Fase 219
  if(p.tipo === 'llamadas_unicas_panel'){ _llamadasUnicasRenderPanel(p, i); return; }
  if(p.tipo === 'encuesta_panel'){ _encuestaRenderPanel(p, i); return; }

  if(p.tipo === 'nota_kpi'){ _gdRenderNotaKpi(p, i); return; }

  if(p.tipo === 'tabla'){
    var t = document.getElementById('gd-p'+i); if(!t) return;
    var r = _gdResolver(p.fuente); // espera modo:'filas'
    var cols = p.columnas || [];
    var carga = _gdCargaMes(p.fuente.s);
    var filas = carga ? (carga.filas||[]) : [];
    var html = '<tr>'+cols.map(function(c){ return '<th>'+esc(c.label)+'</th>'; }).join('')+'</tr>';
    if(!filas.length) html += '<tr><td colspan="'+cols.length+'" style="text-align:center;color:var(--c-text-muted)">Sin datos cargados</td></tr>';
    else html += filas.map(function(f){ return '<tr>'+cols.map(function(c){
      var v = f[c.key];
      if(v==null) return '<td>-</td>';
      return '<td>'+(typeof v==='number' ? v.toLocaleString('es-CO') : esc(v))+'</td>';
    }).join('')+'</tr>'; }).join('');
    t.innerHTML = html;
    return;
  }

  var canvasId = 'gd-c'+i;

  if(p.tipo === 'pie'){
    var filtroTipoPie = _gdPanelFiltroTipo(p);
    if(filtroTipoPie) _gdRenderFiltroBar(p, i, filtroTipoPie);
    var pr = _gdResolver(p.fuente, _gdExtraFiltroPanel(p, i));
    _gdChart(canvasId, { type:'doughnut',
      // Fase 164 (lote 2): sin colores repetidos dentro de la torta (cada
      // porcion conserva su color propio salvo choque), igual que Tipificacion.
      data:{ labels: pr.labels||[], datasets:[{ data: pr.values||[], backgroundColor: paletaColoresSinRepetir(pr.labels||[]) }] },
      options: loDatalabelsAuto(loPie()) });
    _gdRenderNotasPanel(p, i);
    return;
  }

  if(p.tipo === 'line' || p.tipo === 'bar' || p.tipo === 'area'){
    var eff = _gdPanelTipo(p, i);          // tipo efectivo (preferencia del visor)
    var esLinea = eff === 'line' || eff === 'area';
    var hex2rgba = function(h, a){ h = h.replace('#',''); return 'rgba(' + parseInt(h.slice(0,2),16) + ',' + parseInt(h.slice(2,4),16) + ',' + parseInt(h.slice(4,6),16) + ',' + a + ')'; };
    var filtroTipoLb = _gdPanelFiltroTipo(p);
    if(filtroTipoLb) _gdRenderFiltroBar(p, i, filtroTipoLb);
    // filtroSerie: en vez de dibujar TODAS las series juntas, solo la
    // seleccionada en el filtro (ej. Salida: Linea General o 3P, nunca las 2
    // superpuestas — mismo criterio de un dato a la vez que ya usa Trafico).
    var series = p.filtroSerie
      ? [gdSerieSeleccionada(p.series, (_gdSerieFiltro[_gdPanelKey(i)]||{}).label)].filter(Boolean)
      : (p.series || []);
    var extraLb = _gdExtraFiltroPanel(p, i);
    var labels = null;
    var datasets = series.map(function(s){
      var rr = _gdResolver(s.fuente, extraLb);
      if(!labels) labels = rr.labels || [];
      var color = paletaColorPara(s.label);
      if(esLinea){
        return { label: s.label, data: rr.values||[], borderColor: color, backgroundColor: hex2rgba(color, eff === 'area' ? 0.18 : 0.08),
          tension:0.3, pointRadius:3, borderWidth:2, fill: eff === 'area' || series.length===1 };
      }
      return { label: s.label, data: rr.values||[], backgroundColor: color, borderRadius:3 };
    });
    if(p.filtroSerie){
      var totEl = document.getElementById('gd-serietot-'+i);
      if(totEl){
        var suma = (datasets[0] && datasets[0].data || []).reduce(function(a,v){ return a + (v||0); }, 0);
        totEl.textContent = 'Total: ' + suma.toLocaleString('es-CO');
      }
    }
    var opts = esLinea
      ? (p.unidad==='%' ? loPct() : (p.unidad==='tiempo' ? _gdTiempoOpts() : loFmt(lo(null, 50), p.unidad)))
      : loFmt(loBar(), p.unidad);
    // pctDeTotal: loFmt() ya puso el tooltip/eje en formato legible arriba —
    // solo se pisa el datalabel (numero crudo) por el de "% del total"
    // (loBarPct, charts.js), sin perder el resto del formato.
    if(!esLinea && p.pctDeTotal) opts.plugins.datalabels.formatter = loBarPct().plugins.datalabels.formatter;
    if(eff==='bar' && p.horizontal){ opts.indexAxis='y'; opts.scales.x={ticks:{font:{size:12}}}; opts.scales.y={ticks:{font:{size:12}}}; }
    // Auto-ocultado (Fase 47, mismo helper de Fase 45): evita que las
    // etiquetas se amontonen en paneles densos (ej. una linea diaria de un
    // mes completo), sin perder el formatter ya calculado arriba.
    loDatalabelsAuto(opts);
    _gdChart(canvasId, { type: esLinea ? 'line' : 'bar', data:{ labels: labels||[], datasets: datasets }, options: opts });
    _gdRenderNotasPanel(p, i);
    return;
  }

  if(p.tipo === 'combo'){
    var barras = (p.barras||[]).map(function(b){
      var rb = _gdResolver(b.fuente);
      return { _r: rb, label: b.label, data: rb.values||[], color: paletaColorPara(b.label) };
    });
    var labels2 = (barras[0] && barras[0]._r.labels) || [];
    var lin = p.linea ? _gdResolver(p.linea.fuente) : null;
    if(lin && !labels2.length) labels2 = lin.labels || [];
    // gdComboDatasets (gd-combo-logic.js, Fase 76): limita el ancho maximo
    // de las barras y fuerza que la linea se dibuje siempre encima -- con
    // varias categorias/series no cambia nada (ver comentario de cabecera
    // de ese archivo).
    var linCfg = lin ? { label: p.linea.label, data: lin.values||[], color: (typeof colorSerie==='function' ? colorSerie('linea') : '#0d4a5e') } : null; // Fase 152 (B1)
    var ds = gdComboDatasets(barras, linCfg);
    var o = loBar();
    // Chart.js usa el mismo `order` (gd-combo-logic.js) tambien para
    // reordenar la leyenda -- sin esto, la linea pasaria a listarse PRIMERO
    // en vez de al final, cambiando la leyenda de todas las graficas combo
    // aunque su dibujo (que es lo unico que debia cambiar) se vea igual.
    // Se fuerza generateLabels a listar los datasets en su orden original
    // (barras, despues la linea), igual que antes del arreglo.
    o.plugins.legend.labels = Object.assign({}, o.plugins.legend.labels, {
      generateLabels: function(chart){
        return chart.data.datasets.map(function(dset, i){
          var color = dset.type === 'line' ? dset.borderColor : dset.backgroundColor;
          return { text: dset.label, fontColor: leyendaColorTexto(), fillStyle: color, strokeStyle: color, lineWidth: dset.type==='line' ? 2 : 0, hidden: !chart.isDatasetVisible(i), datasetIndex: i };
        });
      }
    });
    o.scales = {
      y:{ position:'left', grid:{color:(typeof CHART_GRID!=='undefined'?CHART_GRID:'#f0f4f8')}, ticks:{font:{size:12}} },
      y2:{ position:'right', grid:{display:false}, ticks:{font:{size:12}, callback:function(v){ return gdFmtValor(v,'%'); }} },
      x:{ grid:{display:false}, ticks:{font:{size:12}} }
    };
    // v+'%' sin redondear mostraba ruido de punto flotante en el eje y en el
    // datalabel de la linea -- gdFmtValor(v,'%') redondea a 1 decimal.
    o.plugins.datalabels = { display:true, align:'end', anchor:'end', font:{size:12,weight:'bold'}, color:(typeof CD!=='undefined'?CD:'#0d4a5e'),
      formatter:function(v,ctx){ return ctx.dataset.type==='line' ? (v!=null?gdFmtValor(v,'%'):'') : v; } };
    loDatalabelsAuto(o);
    _gdChart(canvasId, { data:{ labels: labels2, datasets: ds }, options: o });
    return;
  }
}

function _gdTiempoOpts(){
  var o = lo(null, 50);
  var f = function(v){ var t=Math.round(v), m=Math.floor(t/60), s=t%60; return m+':'+(s<10?'0':'')+s; }; // auditoría 18/12: sin «1:60»
  o.plugins.datalabels.formatter = f;
  o.scales.y.ticks.callback = f;
  return o;
}

// Texto opcional (glosario/nota) debajo de un panel pie/bar/line — ej. el
// glosario de codigos de tipificacion, o la lista de servicios excluidos de
// "Ordenes por estado". Contenido siempre estatico (viene de la config del
// panel, nunca de una carga de Excel), pero se escapa igual que cualquier
// otro valor renderizado (mismo criterio del resto del frontend desde la
// fase de fix de XSS).
function _gdRenderNotasPanel(p, i){
  if(!p.notas || !p.notas.length) return;
  var el = document.getElementById('gd-notas-'+i);
  if(!el) return;
  el.innerHTML = p.notas.map(function(n){ return '<div style="margin-bottom:4px">'+esc(n)+'</div>'; }).join('');
}

// Panel `nota_kpi`: resuelve 2-3 valores (modo:'anual', ver _gdResolver),
// aplica una formula simple opcional y los sustituye en una plantilla de
// texto — ej. "Efectividad del año" de ordenamiento medico 3P (PDF de InCo:
// KPI anual con texto explicativo, no solo un numero).
//   p.valores  : [{ clave, fuente }]  — cada uno resuelto via _gdResolver.
//   p.formula  : { clave, a, b } opcional -> valores[clave] = b? round(a/b*100*10)/10 : null
//   p.plantilla: texto con {clave} a sustituir (cada valor se escapa al insertarse).
function _gdRenderNotaKpi(p, i){
  var el = document.getElementById('gd-p'+i);
  if(!el) return;
  var valores = {};
  (p.valores || []).forEach(function(v){ valores[v.clave] = _gdResolver(v.fuente).scalar; });
  if(p.formula){
    var a = valores[p.formula.a], b = valores[p.formula.b];
    valores[p.formula.clave] = (a === null || a === undefined || b === null || b === undefined || !b)
      ? null : Math.round((_gdNum(a) / _gdNum(b)) * 1000) / 10;
  }
  var faltan = Object.keys(valores).some(function(k){ return valores[k] === null || valores[k] === undefined; });
  var texto = faltan
    ? 'Todavía no hay datos suficientes del año para este cálculo.'
    : String(p.plantilla || '').replace(/\{(\w+)\}/g, function(_, k){
        var v = valores[k];
        return esc(typeof v === 'number' ? v.toLocaleString('es-CO') : String(v == null ? '' : v));
      });
  el.innerHTML = '<div class="aurora-card"><div class="aurora-card-title">' + esc(p.titulo || '') + '</div>' +
    '<div style="padding:6px 4px 2px;font-size:0.92rem;line-height:1.6;color:var(--c-text)">' + texto + '</div></div>';
}

// ── Paneles de Calidad (usan CAL_DB de la Fase 1) ───────────
// Filtro de asesor/fecha (extiende el patron combinable de Trafico de
// Llamadas a Calidad, 2026-09-16): estado compartido por campana entre
// calidad_kpis y calidad_pie (son dos paneles separados de la misma
// pestaña, "tabCalidad" siempre los emite juntos) — la barra de filtro se
// dibuja una sola vez (en calidad_kpis, que va primero) y calidad_pie lee
// el mismo estado sin dibujar una segunda barra redundante. A diferencia
// del selector de mes global de antes de la Fase 86, este
// filtro ahora SI sigue al selector de mes de arriba (tema 3): el mes
// elegido desliza la ventana de 12 meses igual que Trafico -- ver
// _calDashMesSincronizado mas abajo.
var _calDashFiltro = {}; // por campana: { asesores:[...]|null, desde, hasta }
var _calDashMesSincronizado = {}; // por campana: ultima clave de MESES aplicada (Fase 207)
var _calDashSinDatosMesGlobal = {}; // por campana: true si los meses de MESES no tienen monitoreos

function _calDashEstado(camp, todos){
  if(!_calDashFiltro[camp]){
    var fechas = todos.map(function(m){ return m.fecha; }).filter(Boolean).sort();
    var minF = fechas[0], maxF = fechas[fechas.length-1];
    // Fase 86 (tema 2): una fila vieja con fecha futura ya en la base nunca
    // debe arrastrar la ventana por defecto (ver trafico.js).
    if(typeof fechaLimitesRecortar === 'function') maxF = fechaLimitesRecortar(maxF);
    var desdeDefault = (typeof traficoVentana12Meses === 'function') ? traficoVentana12Meses(maxF, minF) : minF;
    _calDashFiltro[camp] = { asesores: null, desde: desdeDefault || '', hasta: maxF || '' };
  }
  return _calDashFiltro[camp];
}

function _calDashAplicarFiltros(camp, i){
  var sel = document.getElementById('cd-f-asesor-'+i);
  var asesores = sel ? Array.prototype.filter.call(sel.options, function(o){ return o.selected; }).map(function(o){ return o.value; }) : [];
  var desde = document.getElementById('cd-f-desde-'+i);
  var hasta = document.getElementById('cd-f-hasta-'+i);
  _calDashFiltro[camp] = { asesores: asesores, desde: desde ? desde.value : '', hasta: hasta ? hasta.value : '' };
  var tab = (_gd.config.layout.tabs || []).find(function(t){ return t.key === _gd.tab; });
  if(tab) renderGenericTab(tab.key);
}

var _gdCalCargada = {};
function _gdRenderCalidad(p, i){
  var camp = p.campana;
  var todos = (typeof CAL_DB!=='undefined' && CAL_DB[camp] && CAL_DB[camp].monitoreos) || [];

  // Fase 145: la campaña no tiene NINGUN monitoreo (Mobilize hoy). Mismo
  // aviso de A6 (.gd-aviso-mes, role="status"), pero con un texto que no
  // culpa al mes elegido: "Todavia no hay monitoreos de calidad para X".
  if(!todos.length && _gdCalCargada[camp]){
    // Fase 208: con el resumen de calidad cargado en esta pestaña, los
    // paneles de monitoreos vacios se esconden (sin aviso ni torta vacia).
    var tabCal = (_gd.config.layout.tabs || []).find(function(t){ return t.key === _gd.tab; });
    var resCal = (typeof _calResOpciones !== 'undefined' && _calResOpciones[camp]) || null;
    if(tabCal && typeof calDashResumenCubreSinMonitoreos === 'function' &&
       calDashResumenCubreSinMonitoreos(tabCal.panels, camp, resCal ? resCal.meses : null)){
      var fElRes = document.getElementById('gd-f'+i); if(fElRes) fElRes.innerHTML = '';
      if(p.tipo === 'calidad_kpis'){
        var elRes = document.getElementById('gd-p'+i); if(elRes){ elRes.innerHTML = ''; elRes.style.display = 'none'; }
      } else {
        var cvRes = document.getElementById('gd-c'+i);
        var cardRes = cvRes ? cvRes.closest('.aurora-card') : null;
        if(cardRes) cardRes.style.display = 'none';
      }
      return;
    }
    if(p.tipo === 'calidad_kpis'){
      var fElVacio = document.getElementById('gd-f'+i); if(fElVacio) fElVacio.innerHTML = '';
      var elVacio = document.getElementById('gd-p'+i);
      if(elVacio) elVacio.innerHTML = '<div class="gd-aviso-mes" role="status">'+esc(calDashTextoSinMonitoreos(camp))+'</div>';
    } else {
      _gdPanelVacioEnCanvas(i, 'Sin monitoreos todavía.');
    }
    return;
  }
  var asesoresDisp = calDashAsesoresDistintos(todos);
  var estado = _calDashEstado(camp, todos);

  // Fase 207: el rango sigue a MESES (Todos = todos los monitoreos; uno o
  // varios meses = del primero al ultimo marcado, y solo esos meses). Un
  // rango puesto a mano se respeta hasta que MESES cambie. Meses marcados sin
  // monitoreos: aviso con boton al ultimo mes con datos.
  var marcadosCal = _gdMeses().slice().sort();
  var claveCal = marcadosCal.length ? marcadosCal.join(',') : 'todos';
  var fechasCalTodas = todos.map(function(m){ return m.fecha; }).filter(Boolean).sort();
  if(_calDashMesSincronizado[camp] !== claveCal){
    _calDashMesSincronizado[camp] = claveCal;
    var rangoCal = marcadosCal.length ? gdRangoDeMeses(marcadosCal) : { desde: fechasCalTodas[0] || '', hasta: fechasCalTodas[fechasCalTodas.length-1] || '' };
    // Se fija el rango SIEMPRE (incluso sin datos): asi Exportar
    // (_gdExportarCalidad, que recalcula fresco desde _calDashFiltro en
    // el momento del clic) queda consistente con lo que se ve en pantalla.
    estado.desde = rangoCal.desde;
    estado.hasta = rangoCal.hasta;
    estado.meses = marcadosCal.slice();
    _calDashSinDatosMesGlobal[camp] = marcadosCal.length > 0 && !todos.some(function(m){ return marcadosCal.indexOf(String(m.fecha).slice(0,7)) !== -1; });
  }
  if(_calDashSinDatosMesGlobal[camp]){
    var ultimoMesCal = fechasCalTodas.length ? fechasCalTodas[fechasCalTodas.length-1].slice(0,7) : null;
    if(p.tipo === 'calidad_kpis'){
      var fElAviso = document.getElementById('gd-f'+i); if(fElAviso) fElAviso.innerHTML = '';
      var elAviso = document.getElementById('gd-p'+i);
      if(elAviso) elAviso.innerHTML = _gdAvisoSinDatosMesHtml('Calidad', marcadosCal[marcadosCal.length-1], ultimoMesCal);
    } else {
      // calidad_pie / calidad_bar_asesores: una linea de texto en vez de un
      // canvas vacio (Fase 144, A6) -- el aviso con "Ver <mes>" ya esta arriba.
      _gdPanelVacioEnCanvas(i, 'Sin monitoreos en los meses elegidos.');
    }
    return;
  }

  if(!estado.asesores) estado.asesores = asesoresDisp.slice();
  else estado.asesores = estado.asesores.filter(function(a){ return asesoresDisp.indexOf(a)!==-1; });
  if(!estado.asesores.length) estado.asesores = asesoresDisp.slice();

  var arr = calDashFiltrarMonitoreos(todos, { asesores: estado.asesores, desde: estado.desde, hasta: estado.hasta });
  // Fase 207: con meses sueltos (Ago + Oct), solo los monitoreos de esos meses.
  if(estado.meses && estado.meses.length) arr = gdFiltrarPorMes(arr, function(m){ return m.fecha; }, estado.meses);
  var r = calDashResumen(arr);

  if(p.tipo === 'calidad_kpis'){
    var fEl = document.getElementById('gd-f'+i);
    if(fEl){
      fEl.innerHTML = '<div class="gd-panel-filtro">' +
        '<div><label for="cd-f-asesor-'+i+'">Asesor</label><select multiple id="cd-f-asesor-'+i+'" size="'+Math.min(5, Math.max(2, asesoresDisp.length))+'">' +
          // Fase 87 (tema C): `value` sigue siendo el nombre ORIGINAL del
          // asesor (los filtros tienen que seguir funcionando igual); solo
          // el texto visible pasa por textoFormatoNombre.
          asesoresDisp.map(function(a){ return '<option value="'+esc(a)+'"'+(estado.asesores.indexOf(a)!==-1?' selected':'')+'>'+esc(textoFormatoNombre(a))+'</option>'; }).join('') +
        '</select></div>' +
        '<div><label for="cd-f-desde-'+i+'">Desde</label><input type="date" id="cd-f-desde-'+i+'" value="'+esc(estado.desde)+'"></div>' +
        '<div><label for="cd-f-hasta-'+i+'">Hasta</label><input type="date" id="cd-f-hasta-'+i+'" value="'+esc(estado.hasta)+'"></div>' +
        '<button class="btn-sm" data-calapply data-camp="'+esc(camp)+'" data-i="'+i+'">Aplicar filtros</button>' +
      '</div>';
    }
    var el = document.getElementById('gd-p'+i); if(!el) return;
    // 'qa_promedio' via umbrales_semaforo (default global 90/70, editable
    // desde el panel de administracion); si no hay umbral configurado cae
    // al mismo corte 90/70 que este panel siempre uso, para no perder color.
    // qaColor (y por lo tanto qaCls) se calcula IGUAL que siempre -- umbral
    // configurado si existe, si no el mismo corte 90/70 sobre r.promedio
    // (sin mirar r.total, igual que antes) -- no se toca esa clasificacion.
    // qaBadge (Fase 133, WCAG 1.4.1) usa ese mismo color para decidir el
    // simbolo -- nunca un color aparte.
    var qaColor = _gdSemaforoColor(r.total ? r.promedio : null, { metrica: 'qa_promedio', campana: camp })
      || (r.promedio>=90?'verde':r.promedio>=70?'amarillo':'rojo');
    var qaCls = _gdSemaforoClase(qaColor);
    var qaBadge = (typeof semaforoBadgeHtml === 'function') ? semaforoBadgeHtml(qaColor) : '';
    // Fase 152 (B8): tarjeta ejecutiva. La meta del puntaje sale SOLO del
    // umbral qa_promedio (pantalla Umbrales); la tarjeta de clasificacion
    // conserva su color de siempre (qaCls). Sin variacion: el rango de
    // Calidad no es un mes calendario (ventana movil de hasta 12 meses).
    var metaQa = kpiMeta(r.total ? r.promedio : null, _gdUmbralPara('qa_promedio', camp), { unidad: 'num' });
    el.innerHTML =
      kpiTarjetaHtml({ valor: String(r.total), etiqueta: 'Monitoreos realizados' }) +
      kpiTarjetaHtml({ valor: r.total ? String(r.promedio).replace('.', ',') : '—', etiqueta: 'Puntaje promedio de calidad', meta: r.total ? metaQa : null }) +
      '<div class="aurora-kpi kpi-ejecutiva '+qaCls+'"><div class="kv kv-texto">'+qaBadge+calEstadoHtml(r.clasificacion, { sinColor:true })+'</div><div class="kl">Clasificación general</div></div>';
    return;
  }
  if(p.tipo === 'calidad_bar_asesores'){
    // Fase 130 (pedido de Edwin): nombre + % promedio por asesor, barras
    // horizontales ordenadas de mayor a menor -- NUNCA el numero de
    // monitoreos (ni dataset, ni tooltip, ni eje: calDashPromedioPorAsesor
    // ni siquiera lo calcula). Mismo `arr` ya filtrado por mes/asesor/fecha
    // que calidad_kpis/calidad_pie -- el promedio nunca mezcla meses.
    // Fase 213 (pedido de Edwin): ademas, el promedio del equipo (todos los
    // monitoreos) como linea, y cada asesor por encima (▲) o por debajo (▼):
    // color de marca + simbolo, nunca solo color (WCAG 1.4.1).
    var vsEquipo = calDashPuntajeVsEquipo(arr);
    var porAsesor = vsEquipo.filas;
    var labelsAsesores = porAsesor.map(function(x){ return textoFormatoNombre(x.asesor); });
    var valoresAsesores = porAsesor.map(function(x){ return x.promedio; });
    var optsBar = loFmt(loBar(), '%');
    optsBar.indexAxis = 'y';
    optsBar.scales.x = { ticks:{ font:{ size:12 } } };
    // Fase 164 (D-03, auditoria de diseno): con el alto fijo de 230px Chart.js
    // saltaba la mitad de los nombres del eje (autoSkip) y cada barra salia de
    // un color distinto, asi que no se sabia de quien era cada una. Ahora
    // todos los nombres, un solo color (una sola serie: sin leyenda) y el
    // alto crece con el numero de asesores (~28px por barra).
    optsBar.scales.y = { ticks:{ font:{ size:12 }, autoSkip:false } };
    optsBar.plugins = optsBar.plugins || {};
    optsBar.plugins.legend = { display:false };
    var canvasAsesores = document.getElementById('gd-c'+i);
    var wrapAsesores = canvasAsesores && canvasAsesores.closest ? canvasAsesores.closest('.aurora-chart-wrap') : null;
    if(wrapAsesores) wrapAsesores.style.height = calDashAltoBarrasAsesores(labelsAsesores.length) + 'px';
    if(wrapAsesores){
      var notaEq = document.getElementById('cal-equipo-nota-'+i);
      if(!notaEq){ notaEq = document.createElement('p'); notaEq.id = 'cal-equipo-nota-'+i; notaEq.className = 'tipif-linea-nota'; wrapAsesores.parentNode.insertBefore(notaEq, wrapAsesores); }
      notaEq.textContent = vsEquipo.equipo === null ? '' : 'Promedio del equipo (todos los monitoreos): ' + vsEquipo.equipo.toLocaleString('es-CO', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' %' +
        ' · ▲ ' + vsEquipo.encima + ' por encima · ▼ ' + vsEquipo.debajo + ' por debajo';
    }
    var colEncima = colorSerie('principal'), colDebajo = colorSerie('secundaria');
    optsBar.plugins.legend = { display:true, labels: { generateLabels: function(){
      return [
        { text: '▲ Por encima del promedio', fontColor: leyendaColorTexto(), fillStyle: colEncima, strokeStyle: colEncima, lineWidth: 0 },
        { text: '▼ Por debajo del promedio', fontColor: leyendaColorTexto(), fillStyle: colDebajo, strokeStyle: (typeof SERIE_SECUNDARIA_BORDE!=='undefined' && SERIE_SECUNDARIA_BORDE) || colDebajo, lineWidth: 1 },
        { text: 'Promedio del equipo', fontColor: leyendaColorTexto(), fillStyle: colorSerie('linea'), strokeStyle: colorSerie('linea'), lineWidth: 2 },
      ];
    } } };
    optsBar.plugins.datalabels = Object.assign({}, optsBar.plugins.datalabels, {
      display: function(ctx){ return ctx.dataset.type !== 'line'; },
      formatter: function(v, ctx){ return gdFmtValor(v, '%') + ' ' + (porAsesor[ctx.dataIndex] && porAsesor[ctx.dataIndex].encima ? '▲' : '▼'); },
    });
    loDatalabelsAuto(optsBar);
    var dsAsesores = [{ type:'bar', label:'Promedio', data: valoresAsesores, borderRadius:3, order: 2,
      backgroundColor: porAsesor.map(function(x){ return x.encima ? colEncima : colDebajo; }),
      borderColor: porAsesor.map(function(x){ return x.encima ? colEncima : ((typeof SERIE_SECUNDARIA_BORDE!=='undefined' && SERIE_SECUNDARIA_BORDE) || colDebajo); }),
      borderWidth: porAsesor.map(function(x){ return x.encima ? 0 : 1; }) }];
    if(vsEquipo.equipo !== null){
      dsAsesores.push({ type:'line', label:'Promedio del equipo', data: valoresAsesores.map(function(){ return vsEquipo.equipo; }),
        borderColor: colorSerie('linea'), borderWidth: 2, borderDash: [6, 4], pointRadius: 0, order: 1 });
    }
    _gdChart('gd-c'+i, { type:'bar', data:{ labels: labelsAsesores, datasets: dsAsesores }, options: optsBar });
    return;
  }
  // calidad_pie — clasificacion cualitativa fija (sobresaliente/no critico/
  // critico), no la paleta categorica: colores intencionalmente iguales al
  // semaforo (verde/naranja/rojo = bueno/medio/malo), pero es una decision
  // de diseño de ESTE grafico puntual, no el motor de umbrales de
  // semaforo-logic.js (no hay umbral configurable de por medio aqui).
  _gdChart('gd-c'+i, { type:'doughnut',
    data:{ labels:['Sobresaliente','No Crítico','Crítico'], datasets:[{ data:[r.sobresaliente,r.noCritico,r.critico], backgroundColor:[
      (typeof CG!=='undefined'?CG:'#27ae60'), (typeof CO!=='undefined'?CO:'#e67e22'), (typeof CR!=='undefined'?CR:'#e74c3c') ] }] },
    options: loDatalabelsAuto(loPie()) });
}

// ══════════════════════════════════════════════════════════════
// EXPORTACION (Excel real + PDF por impresion) — Fase A6
// ══════════════════════════════════════════════════════════════

// Extrae, ya calculadas, las filas de KPIs y de datos de una pestana.
function _gdDatosKpis(){
  var kpis = (_gd.config.layout && _gd.config.layout.kpis) || [];
  return kpis.map(function(k){
    var cur = _gdResolver(k.fuente, { formato: k.formato }).scalar; // Fase 207
    var comp = _gdResolverComp(k.fuente);
    var v = _gdVariacion(cur, comp.scalar);
    var meta = _gdMetaValor(k);
    return {
      Indicador: k.titulo,
      Valor: cur === null || cur === undefined ? '' : cur,
      'Periodo comparado': comp.periodo ? _gdMesLbl(comp.periodo) : '',
      'Var. %': v && v.pct !== null ? v.pct : '',
      'Var. abs': v ? v.abs : '',
      Meta: meta === null || meta === undefined ? '' : meta,
      // Fase 88 (hallazgo real del barrido): usa la MISMA funcion que la
      // tarjeta en pantalla (_gdKpiCardHtml, dashboard-kpi-logic.js) --
      // antes esto era un calculo aparte que no chequeaba `cur`, y con
      // `cur` null (sin dato del periodo) pero `meta` configurada, el
      // export mostraba "% Meta: 0" como si la meta estuviera en 0%
      // cumplida en vez de "sin dato".
      '% Meta': (function(){ var av = gdPorcentajeMeta(cur, meta); return av === null ? '' : av; })(),
      Alerta: _gdFueraDeRango(cur, comp.scalar, k) ? 'FUERA DE RANGO' : '',
      Semaforo: (function(){
        var c = _gdSemaforoColor(cur, k);
        return c ? c.toUpperCase() : '';
      })(),
    };
  });
}
// Fase 85 (hallazgo real: "Exportar" no exportaba nada en NINGUNA de las 5
// pestanas de ORLANT). Causa con 2 partes:
//  1. El menu de "Exportar" (#gd-export-menu) se pintaba con z-index:50,
//     por DEBAJO del modal del dashboard (#gd-overlay, z-index:600) -- el
//     menu quedaba invisible/inclicable detras del propio dashboard (ver
//     el fix de z-index en _gdExport, mas abajo). Sin esto, ni siquiera
//     se podia llegar a "Excel (.xlsx)".
//  2. Aunque se pudiera hacer clic, esta funcion (_gdDatosPanelesTab)
//     saltaba por completo los 5 tipos de panel autonomo (trafico_combo,
//     trafico_whatsapp_combo, agendas_panel, tipificacion_panel,
//     calidad_kpis/calidad_pie) con un comentario que decia "export
//     propio" -- cierto para Trafico (_traficoDatosExport/
//     _traficoWppDatosExport YA EXISTIAN, con botones Excel/PDF DENTRO de
//     cada panel, Fase 68 -- nunca conectados a este boton de arriba) pero
//     FALSO para Agendas/Tipificacion/Calidad (Fases 77/78): nunca tuvieron
//     ningun export, ni aqui ni en su propio panel.
//
// GD_EXPORT_TIPOS_SOPORTADOS (lista CERRADA de tipos de panel que esta
// funcion sabe exportar) vive en dashboard-export-tipos.js -- ver ese
// archivo y server/tests/dashboard-generic-export-fase85-lista-cerrada.test.js.

// Agendas (Fase 78; Fase 94 tema B, pedido explicito de Edwin: "Exportar
// tiene que incluir las 4 sub-pestañas con los filtros aplicados"). Cada
// una de las 4 sub-pestañas es su propio panel `agendas_panel` (distinto
// `vista`) -- _gdDatosPanelesTab llama esta funcion UNA VEZ POR PANEL (los
// 4, sin importar cual este activo en pantalla), asi el export siempre
// trae las 4. El filtro que se usa es el ESTADO COMPARTIDO por campana
// (_agendasEstado[campana], el mismo que ya usa _agendasDibujar) -- no el
// de un panel puntual -- para que quede igual sin importar cual de las 4
// sub-pestañas se visito ultimo.
// 09/12/2026: si una consulta de la exportación falla, la hoja lo dice (nunca «Sin datos»).
function _gdAvisoErrorExport(titulo){
  return { titulo: titulo, tipo: 'aviso', filas: [], mensaje: 'No se pudo cargar, intenta de nuevo (vuelve a exportar).' };
}

async function _gdExportarAgendas(p, i){
  var campana = p.campana;
  var vista = p.vista || 'especialidad';
  var filtros = _agendasEstado[campana] || {};
  var titulo = p.titulo || (_AGENDAS_VISTAS[vista] && _AGENDAS_VISTAS[vista].titulo) || 'Agendas';
  var def = _AGENDAS_VISTAS[vista];
  if(!def) return [];

  var datos = [];
  try{ datos = await apiRequest('GET', def.endpoint+'?'+_agendasQueryString(campana, filtros, def.incluirMes)) || []; }catch(e){ return [_gdAvisoErrorExport(titulo)]; }
  if(!datos.length){
    return [{ titulo: titulo, tipo: 'aviso', filas: [], mensaje: 'Sin datos de Agendas para el mes/filtros actuales.' }];
  }
  // Fase 212: los filtros aplicados (con el nombre de la sede) en una columna.
  var txtFiltros = (typeof _agendasFiltrosTexto === 'function') ? _agendasFiltrosTexto(filtros) : '';
  var conFiltros = function(fila){ if(txtFiltros) fila.Filtros = txtFiltros; return fila; };
  if(vista === 'especialidad'){
    return [{ titulo: titulo, tipo: 'tabla', filas: datos.map(function(r){ return conFiltros({ Especialidad: textoFormatoNombre(r.especialidad), Cantidad: r.cantidad }); }) }];
  }
  if(vista === 'mensual'){
    return [{ titulo: titulo, tipo: 'tabla', filas: datos.map(function(r){ return conFiltros({ Mes: _agendasMesLbl(r.mes), Cantidad: r.cantidad }); }) }];
  }
  if(vista === 'linea'){
    return [{ titulo: titulo, tipo: 'tabla', filas: datos.map(function(r){ return conFiltros({ Mes: _agendasMesLbl(r.mes), 'Tipo de Línea': r.tipoLinea, Cantidad: r.cantidad }); }) }];
  }
  return [];
}

// "Ranking de Asesores" (Fase 111, pedido textual de Edwin: "el ranking va
// a ser efectividad por agendamiento"): exporta la tabla COMPLETA del mes
// elegido arriba (Fase 207: los meses de MESES -- este panel no tiene su propio filtro de
// mes, ver public/js/efectividad-agendamiento.js), igual que se ve en
// pantalla, mas una fila de totales del equipo (ponderado, nunca el
// promedio simple de los %). La proteccion contra inyeccion de formulas
// (Fase 72) se aplica de forma generica a cualquier panel tipo:'tabla' al
// armar el libro (xlsxFilasSeguras, mas abajo en este archivo).
async function _gdExportarEfectividadAgendamiento(p, i){
  var campana = p.campana;
  var titulo = p.titulo || 'Ranking de Asesores';
  var mesesEaExp = (typeof _eaMesesPanel === 'function') ? _eaMesesPanel(_eaOpciones[campana] || { meses: [] }) : []; // Fase 207
  if(!mesesEaExp.length) return [{ titulo: titulo, tipo: 'aviso', filas: [], mensaje: 'Sin datos de Efectividad de agendamiento para los meses elegidos.' }];
  var ranking = { filas: [], equipo: { gestiones: 0, agendas: 0, efectividad: 0 } };
  try{ ranking = await apiRequest('GET', (typeof _eaRankingUrl === 'function') ? _eaRankingUrl(campana, mesesEaExp) : '/calidad/efectividad-agendamiento/ranking?campana='+encodeURIComponent(campana)+'&meses='+encodeURIComponent(mesesEaExp.join(','))) || ranking; }catch(e){ return [_gdAvisoErrorExport(titulo)]; }
  if(!ranking.filas || !ranking.filas.length){
    return [{ titulo: titulo, tipo: 'aviso', filas: [], mensaje: 'Sin datos de Efectividad de agendamiento para ' + gdMesesTarjetasTexto(mesesEaExp, false, mesNombreLargo) + '.' }];
  }
  // Fase 213 (ORLANT): contestadas (llamadas + WhatsApp) en vez de gestiones
  // (Fase 214: ingreso + salida, con la marca de mas del 100 % en "Nota");
  // "OTROS" y los usuarios sin asesor, fuera del ranking, al final.
  if(ranking.fuente === 'contactos'){
    // Fase 214: con el filtro 3P / General, la columna dice de que agendas son.
    var colAg = ranking.linea ? 'Agendas ' + (ranking.linea === 'GENERAL' ? 'General' : ranking.linea) : 'Agendas';
    var fila = function(o, agendas, pct, nota){ o[colAg] = agendas; o['% Efectividad'] = pct; o.Nota = nota; return o; };
    var filasC = ranking.filas.map(function(f){
      return fila({ Puesto: f.puesto, Asesor: textoFormatoNombre(f.asesor), 'Llamadas (ingreso + salida)': f.llamadas, 'WhatsApp (ingreso + salida)': f.whatsapp, Ingreso: f.ingreso, Salida: f.salida, 'Contestadas (ingreso + salida)': f.gestiones }, f.agendas, efectividadAgendamientoFmtPct(f.efectividad), f.sobreWolkvox ? EA_MARCA_WOLKVOX : '');
    });
    filasC.push(fila({ Puesto: '', Asesor: 'TOTAL EQUIPO', 'Llamadas (ingreso + salida)': '', 'WhatsApp (ingreso + salida)': '', Ingreso: '', Salida: '', 'Contestadas (ingreso + salida)': ranking.equipo.gestiones }, ranking.equipo.agendas, efectividadAgendamientoFmtPct(ranking.equipo.efectividad), ''));
    (ranking.aparte || []).forEach(function(a){
      filasC.push(fila({ Puesto: '', Asesor: textoFormatoNombre(a.asesor) + ' (fuera del ranking)', 'Llamadas (ingreso + salida)': '', 'WhatsApp (ingreso + salida)': '', Ingreso: '', Salida: '', 'Contestadas (ingreso + salida)': a.sinUsuario ? a.gestiones : '' }, a.agendas, '', a.sinUsuario ? 'agente de Wolkvox sin usuario de Agendamiento' : ''));
    });
    return [{ titulo: titulo, tipo: 'tabla', filas: filasC }];
  }
  var filas = ranking.filas.map(function(f){
    return { Puesto: f.puesto, Asesor: textoFormatoNombre(f.asesor), Gestiones: f.gestiones, Agendas: f.agendas, '% Efectividad': efectividadAgendamientoFmtPct(f.efectividad) };
  });
  filas.push({ Puesto: '', Asesor: 'TOTAL EQUIPO', Gestiones: ranking.equipo.gestiones, Agendas: ranking.equipo.agendas, '% Efectividad': efectividadAgendamientoFmtPct(ranking.equipo.efectividad) });
  return [{ titulo: titulo, tipo: 'tabla', filas: filas }];
}

// "Efectividad de Citas" (Fase 111, pedido textual de InCo): exporta
// TODOS los meses con datos (tabla completa, igual que se ve en pantalla)
// mas una fila de totales del periodo (ponderado, nunca el promedio
// simple de los %).
// Fase 219: "Total tráfico" de ORLANT, los meses de MESES, con el detalle de entrada y salida.
async function _gdExportarTotalTrafico(p, i){
  var titulo = p.titulo || 'Total tráfico';
  var filas = [];
  try{ filas = await apiRequest('GET', '/calidad/total-trafico/mensual?campana='+encodeURIComponent(p.campana)) || []; }catch(e){ return [_gdAvisoErrorExport(titulo)]; }
  var filasM = (typeof gdAplicarFiltroMeses === 'function' ? gdAplicarFiltroMeses(filas, function(f){ return f.mes; }) : filas);
  if(!filasM.length) return [{ titulo: titulo, tipo: 'aviso', filas: [], mensaje: 'Sin tráfico para los meses elegidos.' }];
  return [{ titulo: titulo, tipo: 'tabla', filas: gdFilasTotalTrafico(p.campana, filasM) }];
}
// Las filas de Total tráfico para exportar, con su total (también las usa el tablero nuevo de Clínica Aurora, orlant-nuevo-comun.js).
function gdFilasTotalTrafico(campana, filasM){
  var conCitas = typeof totalTraficoMuestraCitas === 'function' && totalTraficoMuestraCitas(campana); // Fase B1
  var pct = function(v){ return v === null || v === undefined ? '—' : gdFmtValor(v*100, '%'); };
  var fila = function(mes, f, nivel){
    var o = { Mes: mes, 'Llamadas de entrada': f.llamadasEntrada, 'Llamadas contestadas': f.llamadasContestadas, 'WhatsApp de entrada': f.whatsappEntrada,
      'WhatsApp contestados': f.whatsappContestados, 'Llamadas de salida': f.llamadasSalida, 'WhatsApp de salida': f.whatsappSalida,
      'Total ingresados': f.ingresados, 'Total contestados (incluye todas las salidas)': f.contestados, 'Nivel de atención total': pct(nivel) };
    if(conCitas){
      o['Citas asignadas'] = f.citasAsignadas === null || f.citasAsignadas === undefined ? '—' : f.citasAsignadas;
      o['Efectividad de agendamiento (citas ÷ interacciones atendidas y realizadas)'] = pct(f.efectividadAgendamiento);
    }
    return o;
  };
  var out = filasM.map(function(f){ return fila(citasAtendidasMesLbl(f.mes), f, f.nivelAtencion); });
  var tot = {};
  ['llamadasEntrada','llamadasContestadas','whatsappEntrada','whatsappContestados','llamadasSalida','whatsappSalida','ingresados','contestados'].forEach(function(k){ tot[k] = filasM.reduce(function(a, f){ return a + (f[k] || 0); }, 0); });
  var sumaTt = totalTraficoSumaFilas(filasM);
  tot.citasAsignadas = sumaTt.citasAsignadas; tot.efectividadAgendamiento = sumaTt.efectividadAgendamiento;
  out.push(fila('TOTAL ('+citasAtendidasRangoLbl(filasM)+')', tot, sumaTt.nivelAtencion));
  return out;
}

async function _gdExportarEfectividadCitas(p, i){
  var campana = p.campana;
  var titulo = p.titulo || 'Efectividad de Citas';
  var filas = [];
  try{ filas = await apiRequest('GET', '/calidad/efectividad-citas/mensual?campana='+encodeURIComponent(campana)) || []; }catch(e){ return [_gdAvisoErrorExport(titulo)]; }
  if(!filas.length){
    return [{ titulo: titulo, tipo: 'aviso', filas: [], mensaje: 'Sin datos de Efectividad de citas para el periodo actual.' }];
  }
  // Fase 212 (ORLANT): agendas / (llamadas + WhatsApp contestados), los meses de MESES.
  if(filas[0].contactos !== undefined){
    var filasC = (typeof gdAplicarFiltroMeses === 'function' ? gdAplicarFiltroMeses(filas, function(f){ return f.mes; }) : filas);
    if(!filasC.length) return [{ titulo: titulo, tipo: 'aviso', filas: [], mensaje: 'Sin datos de Efectividad de citas para los meses elegidos.' }];
    var outC = filasC.map(function(f){
      return { Mes: citasAtendidasMesLbl(f.mes), 'Agendas (3P + General)': f.agendas, 'Llamadas contestadas': f.llamadasContestadas, 'WhatsApp contestados': f.whatsappContestados, 'Total contestados': f.contactos, '% Efectividad': citasAtendidasFmtPct(citasEfectividadFraccion(f).pct) };
    });
    var totC = citasEfectividadPonderado(filasC);
    outC.push({ Mes: 'TOTAL ('+citasAtendidasRangoLbl(filasC)+')', 'Agendas (3P + General)': totC.num,
      'Llamadas contestadas': filasC.reduce(function(a, f){ return a + f.llamadasContestadas; }, 0),
      'WhatsApp contestados': filasC.reduce(function(a, f){ return a + f.whatsappContestados; }, 0),
      'Total contestados': totC.den, '% Efectividad': citasAtendidasFmtPct(totC.pct) });
    return [{ titulo: titulo, tipo: 'tabla', filas: outC }];
  }
  var ponderado = citasAtendidasPonderado(filas);
  var out = filas.map(function(f){
    return { Mes: citasAtendidasMesLbl(f.mes), Agendas: f.agendas, Atendidas: f.atendidas, '% Efectividad': citasAtendidasFmtPct(f.agendas>0?f.atendidas/f.agendas:null) };
  });
  out.push({ Mes: 'PERÍODO ('+citasAtendidasRangoLbl(filas)+')', Agendas: ponderado.agendas, Atendidas: ponderado.atendidas, '% Efectividad': citasAtendidasFmtPct(ponderado.pct) });
  return [{ titulo: titulo, tipo: 'tabla', filas: out }];
}

// Salida (Fase 127, pedido textual de Edwin): 2 hojas separadas (Llamadas/
// WhatsApp), una fila por mes -- mismo criterio de "nunca mezclar datos de
// naturaleza distinta en una sola hoja" que Tipificacion (justo abajo).
// Participacion 3P dentro del total de ESE mismo mes (nunca un denominador
// de entrada/gestion, Edwin no lo definio).
async function _gdExportarSalida(p, i){
  var campana = p.campana;
  var filas = [];
  try{ filas = await apiRequest('GET', '/calidad/salida/mensual?campana='+encodeURIComponent(campana)) || []; }catch(e){ return [_gdAvisoErrorExport('Llamadas y WhatsApp de salida')]; }
  if(!filas.length){
    return [{ titulo: 'Llamadas y WhatsApp de salida', tipo: 'aviso', filas: [], mensaje: 'Sin datos de Llamadas y WhatsApp de salida para el periodo actual.' }];
  }
  // Exportacion (Excel/PDF): conserva su formato de siempre ("12.5%") --
  // el cambio a coma decimal de la Fase 152 (B4) es solo de graficas y tooltips.
  function pct(parte, total){ if(!(total>0)) return '—'; var n = Math.round(parte/total*1000)/10; return (n % 1 !== 0 ? n.toFixed(1) : n) + '%'; }
  // Fase 170: con CDR, "Sin asignar" (asesores sin linea) suma al total; y se dice la fuente.
  var fuente = function(v){ return v === 'cdr' ? 'CDR' : 'Archivo mensual'; };
  var llamadas = filas.map(function(f){
    var sin = f.llamadasSinAsignar || 0, total = f.llamadas3p + f.llamadasGeneral + sin;
    return { Mes: salidaMesLbl(f.mes), 'Línea 3P': f.llamadas3p, 'Línea General': f.llamadasGeneral, [_salSinTexto(f)]: sin, 'Total': total, '% 3P': pct(f.llamadas3p, total), 'Fuente': fuente(f.fuenteLlamadas) };
  });
  var whatsapp = filas.map(function(f){
    var sin = f.wppSinAsignar || 0, total = f.wpp3p + f.wppGeneral + sin;
    return { Mes: salidaMesLbl(f.mes), 'WhatsApp 3P': f.wpp3p, 'WhatsApp General': f.wppGeneral, [_salSinTexto(f)]: sin, 'Total': total, '% 3P': pct(f.wpp3p, total), 'Fuente': fuente(f.fuenteWpp) };
  });
  return [
    { titulo: 'Llamadas de salida', tipo: 'tabla', filas: llamadas },
    { titulo: 'WhatsApp de salida', tipo: 'tabla', filas: whatsapp },
  ];
}

// Llamadas Unicas (Fase 138, PR3, Mobilize): 1 sola tabla, por mes -- mismo
// criterio que _gdExportarSalida (no respeta los filtros Desde/Hasta/Skill/
// Asesor del panel, exporta el total mensual completo). El telefono nunca
// llega hasta aqui (ya no existe desde que se cargo, ver llamadas-unicas.js
// del servidor).
async function _gdExportarLlamadasUnicas(p, i){
  var campana = p.campana;
  var porMes = [];
  try{ porMes = await apiRequest('GET', '/calidad/llamadas-unicas/por-mes?campana='+encodeURIComponent(campana)) || []; }catch(e){ return [_gdAvisoErrorExport('Llamadas de ingreso únicas')]; }
  if(!porMes.length){
    return [{ titulo: 'Llamadas de ingreso únicas', tipo: 'aviso', filas: [], mensaje: 'Sin llamadas únicas cargadas todavía.' }];
  }
  var filas = porMes.map(function(m){
    return { Mes: (typeof mesNombreLargo==='function') ? mesNombreLargo(m.periodo) : m.periodo, 'Total únicas': m.total, 'Contestadas únicas': m.contestadas, 'Abandonadas únicas': m.abandonadas, Fuente: llamadasUnicasFuenteMes(m) }; // Fase 191: Fuente
  });
  return [{ titulo: 'Llamadas de ingreso únicas', tipo: 'tabla', filas: filas }].concat(await _gdExportarLlamadasSalida(campana));
}

// Fase 147 (Parte B): Encuesta -- una tabla por pregunta + comentarios, con
// los filtros que el panel tiene aplicados (_encuestaDatosExport, encuesta.js).
function _gdExportarEncuesta(p, i){
  var campana = p.campana || _gd.cliente;
  var bloques = (typeof _encuestaDatosExport === 'function') ? _encuestaDatosExport(campana) : [];
  if(!bloques.length) return [{ titulo: 'Encuesta', tipo: 'aviso', filas: [], mensaje: 'Sin encuestas para los filtros actuales.' }];
  return bloques.map(function(b){
    return b.filas.length ? { titulo: 'Encuesta — '+b.titulo, tipo: 'tabla', filas: b.filas }
      : { titulo: 'Encuesta — '+b.titulo, tipo: 'aviso', filas: [], mensaje: 'Sin comentarios con estos filtros.' };
  });
}

// Fase 141 (Parte C): la mitad de salida exporta solo el resumen por mes
// (sin nombres de asesor, para cualquier rol).
async function _gdExportarLlamadasSalida(campana){
  var porMes = [];
  try{ porMes = await apiRequest('GET', '/calidad/llamadas-salida/por-mes?campana='+encodeURIComponent(campana)) || []; }catch(e){ return [_gdAvisoErrorExport('Llamadas de salida')]; }
  if(!porMes.length){
    return [{ titulo: 'Llamadas de salida', tipo: 'aviso', filas: [], mensaje: 'Sin llamadas de salida cargadas todavía.' }];
  }
  return [{ titulo: 'Llamadas de salida', tipo: 'tabla', filas: porMes.map(function(m){
    return { Mes: (typeof mesNombreLargo==='function') ? mesNombreLargo(m.periodo) : m.periodo, 'Total llamadas de salida': m.total === null ? 'Pendiente' : m.total, 'No conectadas': m.noConectadas === null ? 'Pendiente' : m.noConectadas, 'Conectadas': m.conectadas, Fuente: llamadasSalidaFuenteMes(m) }; // Fase 191
  }) }];
}

// Tipificacion (Fase 77, pedido explicito de esta fase): las 2 mitades
// (Llamadas y WhatsApp) por separado -- si una no tiene datos, se dice
// (nunca se omite en silencio). Mismo estado compartido/por-canal que ya
// usa _tipificacionDibujarCanal.
async function _gdExportarTipificacion(p, i){
  var campana = p.campana;
  var compartido = _tipificacionEstadoCompartido[i] || {};
  var out = [];
  // Fase 131 (Mobilize): respeta `soloCanal` -- un cliente sin WhatsApp
  // (Mobilize) nunca exporta una hoja "Sin datos de WhatsApp" que no
  // corresponde a su operacion real. ORLANT (sin soloCanal) sigue
  // exportando las 2, exactamente igual que siempre.
  var canalesAUsar = (_tipificacionCanalesPorPanel && _tipificacionCanalesPorPanel[i]) || (p.soloCanal ? TIPIFICACION_CANALES.filter(function(c){ return c.canal === p.soloCanal; }) : TIPIFICACION_CANALES);
  for(var c=0; c<canalesAUsar.length; c++){
    var def = canalesAUsar[c];
    var deCanal = _tipificacionEstadoCanal[i+'::'+def.canal] || {};
    var resultado = { datos: [], total: 0 };
    // Fase 232: mismos meses que la pantalla (con meses no seguidos, suma por tramos).
    var titulo = 'Tipificación de ' + def.titulo;
    try{ resultado = await _tipificacionPorTipo(campana, def.canal, compartido, deCanal) || resultado; }
    catch(e){ out.push(_gdAvisoErrorExport(titulo)); continue; }
    if(resultado.total){
      // Fase 205: el listado completo (una por fila, sin "Otras").
      out.push({ titulo: titulo, tipo: 'tabla', filas: (resultado.todas || resultado.datos).map(function(r){ return { Tipificacion: (typeof tipificacionEtiqueta==='function'?tipificacionEtiqueta(r.tipificacion):r.tipificacion), Cantidad: r.cantidad }; }) });
    } else {
      out.push({ titulo: titulo, tipo: 'aviso', filas: [], mensaje: 'Sin datos de ' + def.titulo + ' para el mes/filtros actuales.' });
    }
  }
  return out;
}

// Inasistencia (Fase 98, pedido URGENTE de Edwin; Fase 106, "que en
// Inasistencia solo quede en porcentaje, por mes"; Fase 108, pedido
// textual de InCo: filtros de sede/especialidad/entidad + sub-pestaña "Por
// especialidad"). Se llama UNA VEZ por panel `inasistencia_panel` del tab
// (hoy 2: vista 'pormes' y 'porespecialidad') -- "una hoja por vista,
// respetando los filtros" sale solo de que cada llamada exporta la hoja de
// SU propia vista, usando el mismo estado de filtros compartido que pinto
// la pantalla (_inasistenciaEstado, inasistencia.js) -- nunca vuelve a
// preguntar nada, nunca una fila cruda (solo mes/especialidad y %, Fase
// 106). La proteccion anti-formula (xlsxFilasSeguras, Fase 72) se aplica
// de forma generica mas abajo en este archivo a TODO lo que devuelva esto,
// no hace falta llamarla aqui.
async function _gdExportarInasistencia(p, i){
  var campana = p.campana;
  var vista = p.vista || 'pormes';
  var titulo = p.titulo || 'Inasistencia';
  var estado = _inasistenciaEstado[campana] || {};

  if(vista === 'porespecialidad'){
    var mesesEspExp = estado.meses || []; // Fase 207: los de MESES con datos
    if(!mesesEspExp.length) return [{ titulo: titulo, tipo: 'aviso', filas: [], mensaje: 'Sin datos de Inasistencia todavía.' }];
    var paramsEsp = new URLSearchParams();
    paramsEsp.set('campana', campana);
    paramsEsp.set('meses', mesesEspExp.join(','));
    if(estado.sede) paramsEsp.set('sede', estado.sede);
    if(estado.entidad) paramsEsp.set('entidad', estado.entidad);
    var filasEsp = [];
    try{ filasEsp = await apiRequest('GET', '/calidad/inasistencia/especialidad?'+paramsEsp.toString()) || []; }catch(e){ return [_gdAvisoErrorExport(titulo)]; }
    if(!filasEsp.length) return [{ titulo: titulo, tipo: 'aviso', filas: [], mensaje: 'Sin datos de Inasistencia para ' + gdMesesTarjetasTexto(mesesEspExp, false, mesNombreLargo) + ' con estos filtros.' }];
    var conPct = filasEsp.map(function(f){ return { especialidad: f.especialidad, pct: inasistenciaPctPonderado(f.inasistencia, f.pendiente, f.total), total: f.total }; });
    var ordenadas = inasistenciaPorPct(conPct); // Fase 213: sin base baja
    return [{ titulo: titulo, tipo: 'tabla', filas: ordenadas.map(function(f){
      return { Especialidad: textoFormatoNombre(f.especialidad), '% de inasistencia': f.pct===null?'':f.pct };
    }) }];
  }

  var paramsMes = new URLSearchParams();
  paramsMes.set('campana', campana);
  if(estado.sede) paramsMes.set('sede', estado.sede);
  if(estado.especialidad) paramsMes.set('especialidad', estado.especialidad);
  if(estado.entidad) paramsMes.set('entidad', estado.entidad);
  var datosPorMes = [];
  try{ datosPorMes = await apiRequest('GET', '/calidad/inasistencia/mensual?'+paramsMes.toString()) || []; }catch(e){ return [_gdAvisoErrorExport(titulo)]; }
  var agregado = inasistenciaAgregarPorMes(datosPorMes);
  if(!agregado.length) return [{ titulo: titulo, tipo: 'aviso', filas: [], mensaje: 'Sin datos de Inasistencia todavía.' }];
  // Fase 109: "Exportar trae los mismos valores de la tabla" -- la tabla de
  // datos debajo de la grafica de linea trae Mes/% de inasistencia/Total de
  // citas (ver _inasistenciaTablaHtml, inasistencia.js), mismas 3 columnas
  // aqui, mismo orden.
  return [{ titulo: titulo, tipo: 'tabla', filas: agregado.map(function(a){
    return { Mes: inasistenciaMesLbl(a.mes), '% de inasistencia': a.pct===null?'':a.pct, 'Total de citas': a.total };
  }) }];
}

// Calidad: KPIs + desglose del pie, con el filtro de asesor/fecha que este
// aplicado ahora mismo en el panel (_calDashEstado, el mismo que usa
// _gdRenderCalidad). calidad_pie se omite a proposito -- es la MISMA data
// de calidad_kpis, solo visualizada distinto; exportarla dos veces
// duplicaria la hoja sin aportar nada nuevo.
function _gdExportarCalidad(p, i){
  var camp = p.campana;
  var todos = (typeof CAL_DB!=='undefined' && CAL_DB[camp] && CAL_DB[camp].monitoreos) || [];
  var estado = _calDashEstado(camp, todos);
  var arr = calDashFiltrarMonitoreos(todos, { asesores: estado.asesores, desde: estado.desde, hasta: estado.hasta });
  if(estado.meses && estado.meses.length) arr = gdFiltrarPorMes(arr, function(m){ return m.fecha; }, estado.meses); // Fase 207
  var r = calDashResumen(arr);
  if(!r.total){
    return [{ titulo: 'Calidad', tipo: 'aviso', filas: [], mensaje: 'Sin monitoreos de Calidad para el filtro actual.' }];
  }
  return [{
    titulo: 'Calidad', tipo: 'tabla',
    filas: [{ 'Monitoreos Realizados': r.total, 'Puntaje Promedio': r.promedio, Clasificacion: r.clasificacion,
      Sobresaliente: r.sobresaliente, 'No Critico': r.noCritico, Critico: r.critico }],
  }];
}

async function _gdDatosPanelesTab(){
  var tab = (_gd.config.layout.tabs || []).find(function(t){ return t.key === _gd.tab; });
  if(!tab) return [];
  var out = [];
  var panels = tab.panels || [];
  for(var i=0; i<panels.length; i++){
    var p = panels[i];
    if(gdPanelOculto(p)) continue; // Fase 332: lo oculto tampoco se exporta
    if(p.tipo === 'kpi_row'){
      (p.items || []).forEach(function(it){ out.push({ titulo: it.titulo, tipo: 'kpi', filas: [{ Valor: _gdResolver(it.fuente).scalar }] }); });
      continue;
    }
    if(p.tipo === 'calidad_kpis'){ out = out.concat(_gdExportarCalidad(p, i)); continue; }
    if(p.tipo === 'calidad_pie'){ continue; } // misma data que calidad_kpis, ver comentario arriba
    // Fase 130: la barra por asesor (nombre + %) queda FUERA del export a
    // proposito -- un Excel con nombre+nota es una superficie de privacidad
    // nueva (quien lo descarga se lo lleva) que nadie pidio todavia; se deja
    // anotado en docs/pendientes.md para que el usuario decida si hace falta.
    if(p.tipo === 'calidad_bar_asesores'){ continue; }
    // 16/12/2026 (pedido del usuario): lo que se ve en el panel de monitoreos (antes no se exportaba, Fase 256, y el Excel
    // quedaba vacio donde la pestaña solo tiene este panel). Si la pestaña ya exporta calidad_kpis, sigue como estaba.
    if(p.tipo === 'calidad_monitoreos_panel'){
      if(!panels.some(function(q){ return q.tipo === 'calidad_kpis' && !gdPanelOculto(q); })) out = out.concat(_cmpHojasExport(p.campana));
      continue;
    }
    // Fase 284: errores por mes y por asesora (solo conteos, sin las observaciones).
    if(p.tipo === 'errores_panel'){
      var fEr = (typeof erroresFilasExport === 'function') ? erroresFilasExport(p.campana) : [];
      out = out.concat(fEr.length ? fEr : [{ titulo: 'Errores', tipo: 'aviso', filas: [], mensaje: 'Sin errores registrados para el periodo actual.' }]);
      continue;
    }
    // Fase 306: Inasistencia (% por especialidad) y Encuestas (por entidad) de Aurora.
    if(p.tipo === 'aurora_inasistencia_panel' || p.tipo === 'aurora_encuestas_panel'){
      var fAb = (typeof _abFilasExport === 'function') ? _abFilasExport(i) : [];
      var tAb = p.tipo === 'aurora_inasistencia_panel' ? 'Inasistencia por especialidad' : 'Encuestas por entidad';
      out.push(fAb.length ? { titulo: tAb, tipo: 'tabla', filas: fAb } : { titulo: tAb, tipo: 'aviso', filas: [], mensaje: 'Sin datos para el periodo actual.' });
      continue;
    }
    // Fase 311: «Gestión líneas internas» (la tabla que se ve).
    if(typeof LI_PANEL_TIPO !== 'undefined' && LI_PANEL_TIPO[p.tipo]){
      var fLi = (typeof _liFilasExport === 'function') ? _liFilasExport(i) : [];
      var tLi = p.titulo || 'Gestión líneas internas';
      out.push(fLi.length ? { titulo: tLi, tipo: 'tabla', filas: fLi } : { titulo: tLi, tipo: 'aviso', filas: [], mensaje: 'Sin datos para el periodo actual.' });
      continue;
    }
    // Fase 259: la tabla por asesora (solo conteos), con los filtros del panel.
    if(p.tipo === 'agendas_usuaria_panel'){
      var fAu = (typeof _auFilasExport === 'function') ? _auFilasExport(i) : [];
      out.push(fAu.length ? { titulo: 'Agendas', tipo: 'tabla', filas: fAu } : { titulo: 'Agendas', tipo: 'aviso', filas: [], mensaje: 'Sin agendas para el periodo/filtros actuales.' });
      continue;
    }
    if(p.tipo === 'trafico_combo'){
      var dT = (typeof _traficoDatosExport === 'function') ? _traficoDatosExport(i) : [];
      // Fase 150: con la sub-pestaña One & Done activa, la tabla va con su titulo.
      var tT = (typeof _traficoExportTitulo === 'function') ? _traficoExportTitulo(i) : 'Trafico de Llamadas';
      out.push(dT.length ? { titulo: tT, tipo: 'tabla', filas: dT }
        : { titulo: tT, tipo: 'aviso', filas: [], mensaje: 'Sin datos de ' + tT + ' para el periodo/filtros actuales.' });
      continue;
    }
    if(p.tipo === 'trafico_whatsapp_combo'){
      var dW = (typeof _traficoWppDatosExport === 'function') ? _traficoWppDatosExport(i) : [];
      out.push(dW.length ? { titulo: 'Trafico de WhatsApp', tipo: 'tabla', filas: dW }
        : { titulo: 'Trafico de WhatsApp', tipo: 'aviso', filas: [], mensaje: 'Sin datos de Trafico de WhatsApp para el periodo/filtros actuales.' });
      continue;
    }
    if(p.tipo === 'agendas_panel'){ out = out.concat(await _gdExportarAgendas(p, i)); continue; }
    if(p.tipo === 'efectividad_agendamiento_panel'){ out = out.concat(await _gdExportarEfectividadAgendamiento(p, i)); continue; }
    if(p.tipo === 'inasistencia_panel'){ out = out.concat(await _gdExportarInasistencia(p, i)); continue; }
    if(p.tipo === 'efectividad_citas_panel'){ out = out.concat(await _gdExportarEfectividadCitas(p, i)); continue; }
    if(p.tipo === 'tipificacion_panel'){ out = out.concat(await _gdExportarTipificacion(p, i)); continue; }
    if(p.tipo === 'salida_panel'){ out = out.concat(await _gdExportarSalida(p, i)); continue; }
    if(p.tipo === 'llamadas_unicas_panel'){ out = out.concat(await _gdExportarLlamadasUnicas(p, i)); continue; }
    if(p.tipo === 'encuesta_panel'){ out = out.concat(_gdExportarEncuesta(p, i)); continue; }
    if(p.tipo === 'calidad_resumen_panel'){ out = out.concat(await _gdExportarCalidadResumen(p, i)); continue; } // Fase 172
    if(p.tipo === 'flujo_hora_panel'){ out = out.concat(await _gdExportarFlujoHora(p, i)); continue; } // Fase 196
    if(p.tipo === 'total_trafico_panel'){ out = out.concat(await _gdExportarTotalTrafico(p, i)); continue; } // Fase 219
    if(p.tipo === 'sta_resumen_panel'){ out = out.concat(await _gdExportarStaResumen(p, i)); continue; } // Fase STA
    if(p.tipo === 'equidad_panel'){ out = out.concat(await _gdExportarEquidad(p, i)); continue; } // Equidad (24/11)
    if(p.tipo === 'nota_kpi'){
      var valoresN = {};
      (p.valores || []).forEach(function(v){ valoresN[v.clave] = _gdResolver(v.fuente).scalar; });
      if(p.formula){
        var aN = valoresN[p.formula.a], bN = valoresN[p.formula.b];
        valoresN[p.formula.clave] = (aN===null||aN===undefined||bN===null||bN===undefined||!bN) ? null : Math.round((_gdNum(aN)/_gdNum(bN))*1000)/10;
      }
      out.push({ titulo: p.titulo, tipo: 'kpi', filas: [valoresN] });
      continue;
    }
    if(p.tipo === 'pie'){
      var r = _gdResolver(p.fuente);
      out.push({ titulo: p.titulo, tipo: 'pie', filas: (r.labels || []).map(function(l, idx){ return { Categoria: l, Valor: (r.values || [])[idx] }; }) });
      continue;
    }
    if(p.tipo === 'tabla'){
      var carga = _gdCargaMes(p.fuente.s);
      out.push({ titulo: p.titulo, tipo: 'tabla', filas: carga ? (carga.filas || []) : [] });
      continue;
    }
    if(p.tipo === 'line' || p.tipo === 'bar' || p.tipo === 'area' || p.tipo === 'combo'){
      var series = p.series || (p.barras || []).map(function(b){ return b; });
      if(p.linea) series = series.concat([p.linea]);
      var labels = null;
      var cols = {};
      series.forEach(function(s){
        var rr = _gdResolver(s.fuente);
        if(!labels) labels = rr.labels || [];
        cols[s.label || 'Serie'] = rr.values || [];
      });
      var filas = (labels || []).map(function(l, idx){
        var row = { Periodo: l };
        Object.keys(cols).forEach(function(c){ row[c] = cols[c][idx]; });
        return row;
      });
      out.push({ titulo: p.titulo, tipo: 'serie', filas: filas });
      continue;
    }
    // Fase 85: tipo de panel no reconocido -- un aviso claro, nunca se
    // rompe ni se ignora en silencio (ver GD_EXPORT_TIPOS_SOPORTADOS).
    out.push({ titulo: p.titulo || p.tipo || ('panel ' + i), tipo: 'aviso', filas: [], mensaje: 'Este panel (tipo "' + (p.tipo || '?') + '") todavía no tiene soporte de exportación.' });
  }
  return out;
}

async function _gdExportExcel(){
  if(typeof XLSX === 'undefined'){ showToast('No se pudo exportar: no se pudo cargar el generador de Excel.'); return; }
  try{
    var wb = XLSX.utils.book_new();
    var mesLbl = _gdMesesLblExport(); // Fase 207: los meses de MESES
    // El aviso va PRIMERO (primera hoja que se ve al abrir el archivo) si los
    // datos de este dashboard son de demostracion — para que un Excel con
    // datos falsos nunca circule sin decirlo.
    xlsxAgregarAvisoDemo(wb);
    var usados = {};
    // Fase 100 (hallazgo real en produccion): ORLANT (y cualquier cliente
    // sin franja de KPIs arriba, layout.kpis:[]) exportaba una hoja "KPIs"
    // siempre vacia, sin ningun aviso -- mismo criterio que los paneles de
    // abajo (`if(!pan.filas.length) return;`): si no hay KPIs, no se agrega
    // la hoja en absoluto, en vez de agregarla vacia.
    var datosKpis = _gdDatosKpis();
    if(datosKpis.length){
      XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(xlsxFilasSeguras(datosKpis)), xlsxNombreHojaUnico('KPIs', usados));
    }
    var paneles = await _gdDatosPanelesTab();
    paneles.forEach(function(pan){
      var name = xlsxNombreHojaUnico(pan.titulo || 'Panel', usados);
      if(pan.tipo === 'aviso'){
        XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet([{ Aviso: pan.mensaje }]), name);
        return;
      }
      if(!pan.filas.length) return;
      XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(xlsxFilasSeguras(pan.filas)), name);
    });
    XLSX.writeFile(wb, 'Dashboard_' + (_gd.cliente || '').replace(/\s+/g, '_') + '_' + mesLbl + '.xlsx');
  }catch(e){
    showToast('No se pudo exportar: ' + (e && e.message ? e.message : 'error desconocido') + '.');
  }
}

// PDF por impresion nativa: abre una ventana solo con el tablero + estilo de
// impresion y llama print(); el usuario elige "Guardar como PDF".
async function _gdExportPrint(){
  var w = window.open('', '_blank');
  if(!w){ showToast('No se pudo exportar: permite las ventanas emergentes para exportar a PDF.'); return; }
  try{
    var mesLbl = _gdMesesLblExport(); // Fase 207: los meses de MESES
    var kpis = _gdDatosKpis();
    var tab = (_gd.config.layout.tabs || []).find(function(t){ return t.key === _gd.tab; });
    var SEM_HEX = { VERDE: '#27ae60', AMARILLO: '#e67e22', ROJO: '#e74c3c' };
    var tblKpis = '<table><thead><tr><th>Indicador</th><th>Valor</th><th>Var. %</th><th>% Meta</th><th>Alerta</th><th>Semaforo</th></tr></thead><tbody>' +
      kpis.map(function(r){
        var semColorTd = r.Semaforo ? ('<td style="color:' + SEM_HEX[r.Semaforo] + ';font-weight:700">' + esc(r.Semaforo) + '</td>') : '<td></td>';
        return '<tr><td>' + esc(r.Indicador) + '</td><td>' + esc(_fmtCell(r.Valor)) + '</td><td>' + esc(_fmtCell(r['Var. %'])) +
        '</td><td>' + esc(_fmtCell(r['% Meta'])) + '</td><td>' + esc(r.Alerta || '') + '</td>' + semColorTd + '</tr>'; }).join('') + '</tbody></table>';
    var paneles = await _gdDatosPanelesTab();
    var secs = paneles.map(function(pan){
      if(pan.tipo === 'aviso'){
        return '<h3>' + esc(pan.titulo || '') + '</h3><p style="color:#92400e;font-style:italic">' + esc(pan.mensaje) + '</p>';
      }
      if(!pan.filas.length) return '';
      var keys = Object.keys(pan.filas[0]);
      return '<h3>' + esc(pan.titulo || '') + '</h3><table><thead><tr>' + keys.map(function(k){ return '<th>' + esc(k) + '</th>'; }).join('') +
        '</tr></thead><tbody>' + pan.filas.map(function(f){ return '<tr>' + keys.map(function(k){ return '<td>' + esc(_fmtCell(f[k])) + '</td>'; }).join('') + '</tr>'; }).join('') + '</tbody></table>';
    }).join('');
    // Mismo criterio que el Excel: si el dashboard tiene datos de demostracion,
    // el aviso va como lo PRIMERO que se ve — un PDF con datos falsos no puede
    // salir de la app sin decirlo.
    var avisoHtml = (typeof seedDemoActivo !== 'undefined' && seedDemoActivo)
      ? '<div style="background:#92400e;color:#fff;text-align:center;padding:8px 12px;font-weight:700;border-radius:6px;margin-bottom:16px">' +
        '⚠ DATOS DE DEMOSTRACIÓN — la información de este documento es de prueba y no corresponde a la operación real.</div>'
      : '';
    w.document.write('<!doctype html><html><head><title>' + esc((_gd.config.titulo || _gd.cliente) + ' — ' + mesLbl) + '</title>' +
      '<style>body{font-family:Segoe UI,system-ui,sans-serif;color:#2a4a58;margin:28px}h1{color:#0d4a5e;font-size:18px}h2,h3{color:#0d4a5e}' +
      'table{border-collapse:collapse;width:100%;margin:10px 0 22px;font-size:11px}th{background:#0d4a5e;color:#fff;padding:6px 8px;text-align:left}' +
      'td{padding:5px 8px;border-bottom:1px solid #dde8ef}</style></head><body>' +
      avisoHtml +
      '<h1>' + esc(_gd.config.titulo || _gd.cliente) + '</h1><p>Periodo ' + esc(mesLbl) + ' — ' + esc(_gd.cliente) +
      (_gd.compSel ? ' · comparado con ' + esc(_gdMesLargo(_gd.compSel)) : '') + '</p>' +
      '<h2>Indicadores principales</h2>' + tblKpis +
      '<h2>' + esc(tab ? tab.label : '') + '</h2>' + secs +
      '<p style="margin-top:30px;color:#7a9ba8;font-size:10px">Generado por InConexion Platform — ' + new Date().toLocaleString('es-CO') + '</p>' +
      '</body></html>');
    w.document.close();
    setTimeout(function(){ w.focus(); w.print(); }, 300);
  }catch(e){
    w.close();
    showToast('No se pudo exportar: ' + (e && e.message ? e.message : 'error desconocido') + '.');
  }
}
function _fmtCell(v){ return v === null || v === undefined || v === '' ? '' : (typeof v === 'number' ? v.toLocaleString('es-CO') : String(v)); }

// Menu de exportacion (lo llama exportGenericDashboard del boton del header).
// Fase 85: el menu se pintaba con position:absolute + z-index:50 -- por
// DEBAJO de #gd-overlay (z-index:600, styles.css), es decir INVISIBLE/
// INCLICABLE detras del propio dashboard en TODAS las pestanas (confirmado
// con Playwright: "…subtree intercepts pointer events" al hacer clic).
// Fix: position:fixed (getBoundingClientRect() ya es relativo al viewport,
// igual que fixed -- absolute podia desalinearse si la pagina estaba
// scrolleada) + z-index por encima del overlay, y un cierre al hacer clic
// afuera para que no quede pegado en pantalla.
// Fase 137 (Parte C, bug real de Escape): este es el UNICO popup
// interno ad-hoc de los 6 modales (nunca parte de MOTION_OVERLAY_STACK)
// -- se registra en motion-helpers.js al abrirse y se desregistra al
// cerrarse (en los 3 caminos: toggle de este mismo boton, clic afuera, y
// Escape) para que el Escape global cierre PRIMERO este popup (si sigue
// abierto) o se de por "gastado" un instante despues de que se cierre
// por cualquier otro camino -- nunca cascadea a cerrar el dashboard
// entero. Ver motion-helpers.js para el detalle completo del hallazgo.
// Fase 144 (A3, hallazgo D11): menu de boton accesible (patron "Menu
// Button" de la WAI-ARIA APG, consultado en Context7): aria-expanded en el
// boton, role="menu"/"menuitem", el foco ENTRA al primer item al abrir
// (antes hacian falta 12 Tab para llegar), flechas/Inicio/Fin entre items,
// Tab o Escape lo cierran y devuelven el foco a "Exportar". El menu ahora se
// agrega DENTRO de #gd-overlay (el dialogo, role="dialog" aria-modal) en vez
// de colgar de <body>: fuera del dialogo un lector de pantalla no lo veria.
// #gd-overlay ocupa toda la pantalla (inset:0), asi que las coordenadas
// position:fixed del menu siguen siendo las mismas de siempre; y desde la
// Fase 103 la pantalla completa es la pagina entera, sin el problema de
// clics que obligo a colgarlo de <body>.
function _gdExportCerrar(devolverFoco){
  var m = document.getElementById('gd-export-menu');
  var btn = document.getElementById('gd-export-btn');
  if(!m) return;
  var focoDentro = m.contains(document.activeElement);
  m.remove();
  document.removeEventListener('click', _gdExportClickAfuera, true);
  if (typeof motionDesregistrarPopupInterno === 'function') motionDesregistrarPopupInterno('gd-export-menu');
  if(btn){
    btn.setAttribute('aria-expanded', 'false');
    if(devolverFoco || focoDentro) btn.focus();
  }
}
function _gdExportTeclado(ev){
  var m = document.getElementById('gd-export-menu');
  if(!m) return;
  var items = Array.prototype.slice.call(m.querySelectorAll('[role="menuitem"]'));
  var i = items.indexOf(document.activeElement);
  var sig = -1;
  if(ev.key === 'ArrowDown') sig = (i + 1) % items.length;
  else if(ev.key === 'ArrowUp') sig = (i - 1 + items.length) % items.length;
  else if(ev.key === 'Home') sig = 0;
  else if(ev.key === 'End') sig = items.length - 1;
  else if(ev.key === 'Tab'){ ev.preventDefault(); _gdExportCerrar(true); return; }
  if(sig >= 0){ ev.preventDefault(); items[sig].focus(); }
}
function _gdExport(){
  var m = document.getElementById('gd-export-menu');
  if(m){ _gdExportCerrar(false); return; }
  var btn = document.getElementById('gd-export-btn');
  m = document.createElement('div');
  m.id = 'gd-export-menu';
  m.setAttribute('role', 'menu');
  m.setAttribute('aria-labelledby', 'gd-export-btn');
  m.style.cssText = 'position:fixed;background:var(--c-surface);border:1px solid var(--c-border);border-radius:8px;box-shadow:0 8px 30px rgba(var(--shadow-rgb),.2);z-index:700;overflow:hidden;font-size:0.85rem';
  m.innerHTML =
    '<button role="menuitem" tabindex="-1" style="display:block;width:100%;text-align:left;padding:9px 16px;border:none;background:none;cursor:pointer;color:var(--c-text)" data-onclick="_gdExportExcel();_gdExport()">Excel (.xlsx)</button>' +
    '<button role="menuitem" tabindex="-1" style="display:block;width:100%;text-align:left;padding:9px 16px;border:none;background:none;cursor:pointer;color:var(--c-text);border-top:1px solid var(--c-border-soft2)" data-onclick="_gdExportPrint();_gdExport()">PDF / Imprimir</button>';
  var r = btn.getBoundingClientRect();
  m.style.top = (r.bottom + 6) + 'px';
  m.style.left = Math.max(8, r.right - 160) + 'px';
  m.style.width = '160px';
  (document.getElementById('gd-overlay') || document.body).appendChild(m);
  m.addEventListener('keydown', _gdExportTeclado);
  btn.setAttribute('aria-expanded', 'true');
  var primero = m.querySelector('[role="menuitem"]');
  if(primero) primero.focus();
  if (typeof motionRegistrarPopupInterno === 'function') motionRegistrarPopupInterno('gd-export-menu', function(){ _gdExportCerrar(true); });
  setTimeout(function(){ document.addEventListener('click', _gdExportClickAfuera, true); }, 0);
}
function _gdExportClickAfuera(ev){
  var m = document.getElementById('gd-export-menu');
  var btn = document.getElementById('gd-export-btn');
  if(!m) return;
  if(m.contains(ev.target) || (btn && btn.contains(ev.target))) return;
  _gdExportCerrar(false);
}
