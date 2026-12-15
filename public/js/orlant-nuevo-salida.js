// orlant-nuevo-salida.js — sección «Tráfico Outbound» del ORLANT nuevo (15/12/2026, HTML de Edwin del 15/12): llamadas y
// chats de salida. Usa los filtros, las tarjetas y las gráficas del tablero (orlant-nuevo.js, orlant-nuevo-svg.js) y los
// cálculos de orlant-nuevo-salida-logic.js. Los clics llegan por onSalClic (manejador de clics de orlant-nuevo.js).
'use strict';

// Clasificación de cada canal, en este navegador (las mismas claves del HTML).
var ON_SAL_CLAVE = { call: 'orlant_out_contacto_v2', wpp: 'orlant_out_contacto_wpp_v1' };
var _onSalCfgs = {};
function _onSalCfg() {
  var c = _on.canal;
  if (!_onSalCfgs[c]) { var t = null; try { t = localStorage.getItem(ON_SAL_CLAVE[c]); } catch (e) { /* sin almacenamiento */ } _onSalCfgs[c] = onSalCfgLeer(t); }
  return _onSalCfgs[c];
}
function _onSalCfgGuardar(cfg) {
  _onSalCfgs[_on.canal] = cfg;
  try { localStorage.setItem(ON_SAL_CLAVE[_on.canal], JSON.stringify(cfg)); } catch (e) { /* vale solo hasta cerrar la página */ }
}
// Los días con salida del canal, para los filtros de año, mes y día (como el HTML: salen de la base de salida).
function onSalDias(d) { return onSalFilas(d && d.salida, _on.canal); }
function _onSalTxt() {
  return _onWa() ? { u: 'chats', r: 'Chats realizados', cont: 'Contactabilidad', si: 'con respuesta', src: 'CDR de WhatsApp, chats sin skill', volver: '← Ver flujo de salida' }
    : { u: 'llamadas', r: 'Llamadas realizadas', cont: 'Contactabilidad (aló)', si: 'contestadas', src: 'CDR de llamadas, salientes', volver: '← Ver flujo de salida' };
}

function onSalidaHtml() {
  var wa = _onWa(), X = _onSalTxt(), sal = _on.datos.salida;
  if (!onSalDias(_on.datos).length) return '<div class="on-card on-empty">Todavía no hay ' + X.u + ' de salida de ORLANT.</div>';
  var R = onSalResumen(sal, _on.canal, _on.f, _onSalCfg(), _on.datos.agendaCodigos, _on.sal.mes);
  var filtros = onFiltrosHtml();
  if (!R) return filtros + '<div class="on-card on-empty">No hay ' + X.u + ' de salida para los filtros elegidos.</div>';
  var soloUno = wa ? ['talk'] : ['sim', 'tasa'];
  if (soloUno.indexOf(_on.sal.met) !== -1) _on.sal.met = null;
  var mot = onMotivos(onSalDias(_on.datos).map(function (r) { return ['', r.d, r.t, r.n]; }), _on.f, ['']);
  var sim = wa ? onSimultaneos(sal.sim, _on.f, _on.sal.mes) : null;
  return filtros + _onSalKpis(R.total, mot, sim) + _onSalGrafica(R, mot, sim) + _onSalCodDlg();
}

function _onSalKpis(T, mot, sim) {
  var wa = _onWa(), X = _onSalTxt(), sinC = T.nc ? ' · ' + onFmtN(T.nc) + ' sin clasificar' : '';
  var motivo = { k: 'mot', v: onFmtP(mot.porciones[0].pct), n: wa ? 'Motivos de atención' : 'Motivo de llamadas', s: 'Principal: ' + mot.porciones[0].motivo };
  var citas = { k: 'ag', v: onFmtN(T.ag), n: 'Citas agendadas', s: wa ? 'Chats tipificados como agendada' : T.si ? onFmtP(T.ag / T.si * 100) + ' de las contestadas' : 'Sin contestadas', e: 'ok' };
  var l = [
    { k: 'flujo', v: onFmtN(T.n), n: X.r, s: wa ? 'Sin skill · los abre el asesor' : 'Manual ' + onFmtN(T.m) + ' · Campaña ' + onFmtN(T.c) },
    { k: 'flujo', v: onFmtP(T.contacto), n: X.cont, s: onFmtN(T.si) + ' ' + X.si + sinC, e: 'ok' },
  ].concat(wa ? [
    { k: 'tmo', v: onFmtS(T.tmo), n: 'TMO / AHT', s: T.tn ? onFmtN(T.tn) + ' chats con tiempo del asesor' : 'Sin tiempos para el periodo' },
    { k: 'sim', v: sim ? onFmt1(sim.promedio) : '—', n: 'Chats al mismo tiempo', s: sim ? 'Promedio por asesor · máx. ' + onFmtN(sim.maximo) : 'Sin tiempos para el periodo' },
    citas, { k: 'tasa', v: onFmtP(T.tasa), n: 'Tasa de agenda', s: onFmtN(T.ag) + ' citas / ' + onFmtN(T.si) + ' con respuesta', e: 'ok' }, motivo,
  ] : [
    { k: 'tmo', v: onFmtM(T.tmo), n: 'TMO / AHT (min)', s: 'Todas las llamadas realizadas' },
    { k: 'talk', v: onFmtM(T.talk), n: 'Talk promedio (min)', s: onFmtN(T.si) + ' llamadas contestadas' },
    citas, motivo,
  ]);
  var met = _on.sal.met || 'flujo';
  return '<div class="on-kpis on-sal-kpis">' + l.map(function (x) {
    var sel = x.k === met;
    return '<button type="button" class="on-card on-kpi' + (x.e ? ' on-kpi--' + x.e : '') + (sel ? ' sel' : '') + '" data-on-salmet="' + x.k + '" aria-pressed="' + sel + '" title="' + _onEsc('Ver ' + x.n) + '">' +
      '<span class="on-kpi-val' + (String(x.v).length > 8 ? ' on-kpi-val--largo' : '') + '">' + _onEsc(x.v) + '</span><span class="on-kpi-lbl">' + _onEsc(x.n) + '</span><span class="on-kpi-hint">' + _onEsc(x.s) + '</span></button>';
  }).join('') + '</div>';
}

// La tarjeta de la gráfica: el flujo de salida o el indicador elegido.
function _onSalGrafica(R, mot, sim) {
  var wa = _onWa(), X = _onSalTxt(), m = _on.sal.met, T = R.total, porMes = _on.sal.mes, per = porMes ? 'por mes' : 'por día', lbl = porMes ? _onEtqMes : _onEtqDia;
  var cab = function (k) { return '<b>' + svEsc(lbl(k, true)) + '</b><br>'; };
  var r = { controles: onSeg('data-on-salper', [['dia', 'Por día'], ['mes', 'Por mes']], porMes ? 'mes' : 'dia', 'Agrupar', 'on-seg-v'), nota: '', leyenda: '' };
  // Una línea por periodo con su promedio (inaLine del HTML). Un periodo sin dato no se dibuja: nunca se pone en 0.
  var linea = function (titulo, sub, valor, prom, serie, fmt, tip, nota) {
    var pts = R.serie.map(function (x) { return { k: x.k, v: valor(x), x: x }; }).filter(function (p) { return p.v != null; }), c = onSerie(serie);
    r.titulo = titulo; r.sub = sub + ' · ' + per + ' · ' + X.src; r.nota = nota;
    r.cuerpo = pts.length ? svLineaPeriodo(pts, { c: c, avg: prom, fmt: fmt, fmtAvg: fmt || onFmtP, lbl: lbl, titulo: titulo, tip: function (p) { return cab(p.k) + tip(p.x); } }) : _onVacio('Sin datos para los filtros elegidos.');
    r.leyenda = svLeyenda([{ t: titulo, c: c, forma: 'punto' }, { t: 'Promedio del periodo', forma: 'raya', cls: 'on-ley-prom' }]);
  };
  if (m === 'mot') {
    r.controles = ''; r.titulo = wa ? 'Motivos de atención de salida' : 'Motivo de llamadas de salida'; r.sub = X.src + ' · ' + _onPeriodoTxt();
    r.cuerpo = _onMotCuerpo(mot, X.u, wa ? 'Chats de salida tipificados' : 'Llamadas de salida tipificadas');
  } else if (m === 'sim') {
    r.titulo = 'Chats de salida abiertos al mismo tiempo por asesor'; r.sub = X.src;
    r.cuerpo = sim ? _onSimCuerpo(sim, porMes, '', ' Solo chats de salida: los de entrada que el asesor tenga abiertos a la vez no se suman.' + _onNotaColas()) : _onVacio('No hay chats de salida con tiempo del asesor para los filtros elegidos.');
  } else if (m === 'ag') {
    linea('Citas agendadas en ' + X.u + ' de salida', 'cantidad', function (x) { return x.ag; }, T.ag / R.serie.length, 2, onFmtN, function (x) { return 'Citas agendadas: <b>' + onFmtN(x.ag) + '</b><br>' + (wa ? 'Chats con respuesta: ' : 'Llamadas contestadas: ') + onFmtN(x.si); },
      'Tipificadas como AGENDADA_InConexion, AGENDADA_InConexion_2 o AGENDA_NUTRICION, los mismos códigos de la tasa de agenda de Inbound.');
  } else if (m === 'tasa') {
    linea('Tasa de agenda de salida', 'citas agendadas ÷ chats con respuesta', function (x) { return x.tasa; }, T.tasa, 2, null, function (x) { return 'Tasa de agenda: <b>' + onFmtP(x.tasa) + '</b><br>Citas: ' + onFmtN(x.ag) + '<br>Chats con respuesta: ' + onFmtN(x.si); },
      'Qué cuenta como respuesta se define en «Codificaciones» (en la gráfica del flujo de salida).');
  } else if (m === 'talk') {
    linea('Talk promedio de salida', 'duración de las llamadas contestadas', function (x) { return x.talk; }, T.talk, 1, onFmtM, function (x) { return 'Talk promedio: <b>' + onFmtM(x.talk) + ' min</b><br>Llamadas contestadas: ' + onFmtN(x.si); },
      'Qué cuenta como contestada se define en «Codificaciones» (en la gráfica del flujo de salida). Las que faltan por clasificar no entran.');
  } else if (m === 'tmo') {
    linea('TMO / AHT de salida', wa ? 'tiempo promedio del chat con el asesor' : 'duración promedio de todas las realizadas', function (x) { return x.tmo; }, T.tmo, 3, wa ? onFmtS : onFmtM, function (x) { return 'TMO: <b>' + (wa ? onFmtS(x.tmo) : onFmtM(x.tmo) + ' min') + '</b><br>' + (wa ? 'Chats con tiempo del asesor: ' + onFmtN(x.tn) + ' de ' + onFmtN(x.n) : 'Llamadas realizadas: ' + onFmtN(x.n)); },
      wa ? 'Igual que el TMO de WhatsApp en Inbound. No entran los chats sin tiempo del asesor ni los de 24 h o más (' + onFmtN(T.tx) + ').' + _onNotaColas() : 'Incluye buzón y no contestan. El tiempo de las contestadas está en «Talk promedio». No incluye el ACW: el CDR no lo trae por llamada.');
  } else {
    var c = { bar: onSerie(wa ? 3 : 0), linea: onSerie(2) };
    r.titulo = wa ? 'Chats realizados y contactabilidad' : 'Llamadas realizadas y contactabilidad (aló)'; r.sub = per + ' · ' + X.src;
    r.controles += '<button type="button" class="on-btn on-btn-sec on-sal-cod-btn" data-on-accion="sal-cod" aria-haspopup="dialog">Codificaciones' + (T.nc ? ' · ' + onFmtN(T.nc) + ' sin clasificar' : '') + '</button>';
    r.cuerpo = svSalida({ pts: R.serie.map(function (x) {
      return { k: x.k, v: x.n, p: x.contacto, tip: cab(x.k) + X.r + ': <b>' + onFmtN(x.n) + '</b>' + (wa ? '' : '<br>Manual: ' + onFmtN(x.m) + ' · Campaña: ' + onFmtN(x.c)) + '<br>' + X.cont + ': <b>' + onFmtP(x.contacto) + '</b> (' + onFmtN(x.si) + ' ' + X.si + ')' + (x.nc ? '<br>Sin clasificar: ' + onFmtN(x.nc) : '') };
    }), prom: T.contacto, c: c, ct: _onTxtSerie(wa ? 3 : 0), franja: X.cont.toUpperCase(), unidad: X.r.toUpperCase(), etq: lbl, titulo: r.titulo });
    r.leyenda = svLeyenda([{ t: X.r, c: c.bar }, { t: X.cont + ' %', c: c.linea, forma: 'punto' }, { t: 'Promedio del periodo', forma: 'raya', cls: 'on-ley-prom' }]);
    r.nota = (wa ? 'Chats sin skill del CDR de WhatsApp: no entran por ninguna cola, los abre el asesor. ' : 'Cada llamada de salida del CDR, contestada o no: marcación manual y campaña. ') +
      'Contactabilidad = ' + X.si + ' ÷ ' + X.u + ' con tipificación clasificada; se cambia en «Codificaciones».';
  }
  return '<div class="on-card on-chart-card"><div class="on-cardh"><h3>' + _onEsc(r.titulo) + '</h3> <small>' + _onEsc(r.sub) + '</small>' + r.controles +
    (m ? '<button type="button" class="on-back" data-on-salmet="flujo">' + X.volver + '</button>' : '') + '</div>' + r.cuerpo + r.leyenda + (r.nota ? '<p class="on-note">' + _onEsc(r.nota) + '</p>' : '') + '</div>';
}

// ── «Codificaciones» (ventana del HTML): qué tipificaciones cuentan como contestadas ──
function _onSalCodDlg() {
  return '<dialog class="on-dlg on-modal on-sal-dlg" id="on-sal-dlg" aria-labelledby="on-sal-dlg-tit"><div class="on-modal-head"><h2 id="on-sal-dlg-tit">Codificaciones de salida · ' + (_onWa() ? 'WhatsApp' : 'Llamadas') + '</h2>' +
    '<button type="button" class="on-modal-x" data-on-accion="sal-cod-cerrar" aria-label="Cerrar">✕</button></div><div id="on-sal-dlg-cuerpo">' + _onSalCodHtml() + '</div></dialog>';
}
function _onSalCodHtml() {
  var wa = _onWa(), X = _onSalTxt(), l = onSalCodigos(_on.datos.salida, _on.canal, _on.f, _onSalCfg());
  var t = { si: 0, no: 0, nc: 0 }; l.forEach(function (x) { t[x.clase] += x.n; });
  var faltan = l.filter(function (x) { return x.clase === 'nc'; }).length, cl = t.si + t.no;
  return '<p class="on-modal-ctx">Contactabilidad = ' + X.u + ' «' + (wa ? 'Respondió' : 'Contestada') + '» ÷ ' + X.u + ' con codificación clasificada. Periodo: <b>' + _onEsc(_onPeriodoTxt()) + '</b>. Los cambios se guardan en este navegador.</p>' +
    _onCifras([[cl ? onFmtP(t.si / cl * 100) : '—', 'Contactabilidad con esta configuración'], [onFmtN(t.si), wa ? 'Con respuesta' : 'Contestadas'], [onFmtN(t.no), wa ? 'Sin respuesta' : 'No contestadas'], [onFmtN(t.nc), 'Sin clasificar (no cuentan)']]) +
    (faltan ? '<p class="on-sal-aviso" role="status">' + (faltan === 1 ? 'Hay 1 codificación sin clasificar. No entra' : 'Hay ' + faltan + ' codificaciones sin clasificar. No entran') + ' en la contactabilidad hasta que elijas.</p>' : '') +
    '<ul class="on-sal-cods">' + l.map(function (x) {
      var nombre = onNombreMotivo(x.cod);
      return '<li><span class="on-sal-cod-n">' + _onEsc(nombre) + (x.clase === 'nc' ? ' <em>Sin clasificar</em>' : '') + '</span><span class="on-sal-cod-q">' + onFmtN(x.n) + '</span>' +
        '<span class="on-seg" role="group" aria-label="' + _onEsc(nombre) + '">' + [['si', wa ? 'Respondió' : 'Contestada'], ['no', wa ? 'No respondió' : 'No contestada']].map(function (o) {
          return '<button type="button" data-on-salcod="' + _onEsc(o[0] + '|' + x.cod) + '" class="' + (x.clase === o[0] ? 'on' : '') + '" aria-pressed="' + (x.clase === o[0]) + '">' + o[1] + '</button>';
        }).join('') + '</span></li>';
    }).join('') + '</ul><button type="button" class="on-btn on-btn-sec" data-on-accion="sal-cod-restaurar">Restaurar predeterminado</button>';
}
// Al cambiar una codificación solo se vuelve a pintar la ventana; el tablero de atrás, al cerrarla.
function _onSalCodAplicar(cfg, foco) {
  _onSalCfgGuardar(cfg);
  var c = document.getElementById('on-sal-dlg-cuerpo'); if (!c) return;
  var lista = c.querySelector('.on-sal-cods'), y = lista ? lista.scrollTop : 0;
  c.innerHTML = _onSalCodHtml();
  lista = c.querySelector('.on-sal-cods'); if (lista) lista.scrollTop = y;
  var el = foco && c.querySelector(foco); if (el) el.focus({ preventScroll: true });
}

// Clics de la sección. Devuelve true si el clic era de aquí.
function onSalClic(ds) {
  if (ds.onSalmet) {
    _on.sal.met = ds.onSalmet === 'flujo' || ds.onSalmet === _on.sal.met ? null : ds.onSalmet;
    onRender(); _onFocoDe('.on-kpi' + _onSel('data-on-salmet', ds.onSalmet)); return true;
  }
  if (ds.onSalper) { _on.sal.mes = ds.onSalper === 'mes'; onRender(); _onFocoDe(_onSel('data-on-salper', ds.onSalper)); return true; }
  if (ds.onSalcod) {
    var i = ds.onSalcod.indexOf('|');
    _onSalCodAplicar(onSalClasificar(_onSalCfg(), ds.onSalcod.slice(i + 1), ds.onSalcod.slice(0, i)), _onSel('data-on-salcod', ds.onSalcod)); return true;
  }
  var dlg = document.getElementById('on-sal-dlg');
  if (ds.onAccion === 'sal-cod') {
    if (dlg && dlg.showModal) {
      dlg.addEventListener('close', function () { onRender(); _onFocoDe('[data-on-accion="sal-cod"]'); }, { once: true });
      dlg.showModal();
    }
    return true;
  }
  if (ds.onAccion === 'sal-cod-cerrar') { if (dlg) dlg.close(); return true; }
  if (ds.onAccion === 'sal-cod-restaurar') { _onSalCodAplicar(onSalCfgInicial(), '[data-on-accion="sal-cod-restaurar"]'); return true; }
  return false;
}

if (typeof module !== 'undefined' && module.exports) module.exports = { onSalidaHtml: onSalidaHtml, onSalDias: onSalDias, onSalClic: onSalClic, _onSalCodHtml: _onSalCodHtml };
