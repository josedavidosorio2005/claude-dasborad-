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
function onSalDias(d) {
  var s = d && d.salida, l = onSalFilas(s, _on.canal);
  return _onWa() || !s || !s.nc ? l : l.concat(s.nc.r.map(function (r) { return { d: r[0] }; })); // también los días que solo tienen no conectadas
}
function _onSalTxt() {
  return _onWa() ? { u: 'chats', r: 'Chats realizados', cont: 'Contactabilidad', si: 'con respuesta', src: 'CDR de WhatsApp, chats sin skill', volver: '← Ver flujo de salida' }
    : { u: 'llamadas', r: 'Llamadas realizadas', cont: 'Contactabilidad (aló)', si: 'contestadas', src: 'CDR de llamadas, salientes', volver: '← Ver flujo de salida' };
}

function onSalidaHtml() {
  var wa = _onWa(), X = _onSalTxt(), sal = _on.datos.salida;
  if (!onSalDias(_on.datos).length) return '<div class="on-card on-empty">Todavía no hay ' + X.u + ' de salida de ' + onFicha().nombre + '.</div>';
  var R = onSalResumen(sal, _on.canal, _on.f, _onSalCfg(), _on.datos.agendaCodigos, _on.sal.mes);
  var filtros = onFiltrosHtml(), nc = wa ? null : onSalNc(sal, _on.f, _on.sal.mes);
  if (!R && nc) return filtros + '<p class="on-sal-aviso" role="status">No hay CDR de llamadas de salida para estos filtros; solo se muestran las no conectadas.</p><div class="on-kpis on-sal-kpis">' + _onNcKpi(nc, true) + '</div>' + _onSalGrafica(null, null, null, nc);
  if (!R) return filtros + '<div class="on-card on-empty">No hay ' + X.u + ' de salida para los filtros elegidos.</div>';
  var soloUno = wa ? ['talk', 'nc'] : ['sim', 'tasa'];
  if (soloUno.indexOf(_on.sal.met) !== -1) _on.sal.met = null;
  var mot = onMotivos(onSalFilas(sal, _on.canal).map(function (r) { return ['', r.d, r.t, r.n]; }), _on.f, ['']);
  var sim = wa ? onSimultaneos(sal.sim, _on.f, _on.sal.mes) : null;
  return filtros + _onSalKpis(R.total, mot, sim, nc) + _onSalGrafica(R, mot, sim, nc) + _onSalCodDlg();
}

function _onSalKpis(T, mot, sim, nc) {
  var wa = _onWa(), X = _onSalTxt(), sinC = T.nc ? ' · ' + onFmtN(T.nc) + ' sin clasificar' : '';
  var motivo = { k: 'mot', v: onFmtP(mot.porciones[0].pct), n: wa ? 'Motivos de atención' : 'Motivo de llamadas', s: 'Principal: ' + mot.porciones[0].motivo };
  var citas = { k: 'ag', v: onFmtN(T.ag), n: 'Citas agendadas', s: wa ? 'Chats tipificados como agendada' : T.si ? onFmtP(T.ag / T.si * 100) + ' de las contestadas' : 'Sin contestadas', e: 'ok' };
  var l = [
    { k: 'flujo', v: onFmtN(T.n), n: X.r, s: wa ? 'Sin skill · los abre el asesor' : 'Manual ' + onFmtN(T.m) + ' · Campaña ' + onFmtN(T.c) },
    { k: 'flujo', v: onFmtP(T.contacto), n: X.cont, s: onFmtN(T.si) + ' ' + X.si + sinC, e: 'ok' },
  ].concat(wa ? [
    { k: 'tmo', v: onFmtS(T.tmo), n: 'TMO / AHT', s: T.tn ? onFmtN(T.tn) + ' de ' + onFmtN(T.n) + ' chats con tiempo del asesor' : 'Sin tiempos para el periodo' },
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
  }).join('') + (wa ? '' : _onNcKpi(nc, met === 'nc')) + '</div>';
}

function _onSalNotaTiempo(T) { return T && T.tn < T.n ? ' Chats de salida del periodo con tiempo del asesor: ' + onFmtN(T.tn) + ' de ' + onFmtN(T.n) + '.' : ''; }
// La tarjeta de la gráfica: el flujo de salida o el indicador elegido.
function _onSalGrafica(R, mot, sim, nc) {
  var wa = _onWa(), X = _onSalTxt(), m = R ? _on.sal.met : 'nc', T = R && R.total, porMes = _on.sal.mes, per = porMes ? 'por mes' : 'por día', lbl = porMes ? _onEtqMes : _onEtqDia;
  var cab = function (k) { return '<b>' + svEsc(lbl(k, true)) + '</b><br>'; };
  var r = { controles: onSeg('data-on-salper', [['dia', 'Por día'], ['mes', 'Por mes']], porMes ? 'mes' : 'dia', 'Agrupar', 'on-seg-v'), nota: '', leyenda: '' };
  // Una línea por periodo con su promedio (inaLine del HTML). Un periodo sin dato no se dibuja: nunca se pone en 0.
  var linea = function (titulo, sub, valor, prom, serie, fmt, tip, nota) {
    var pts = R.serie.map(function (x) { return { k: x.k, v: valor(x), x: x }; }).filter(function (p) { return p.v != null; }), c = onSerie(serie);
    r.titulo = titulo; r.sub = sub + ' · ' + per + ' · ' + X.src; r.nota = nota;
    r.cuerpo = pts.length ? svLineaPeriodo(pts, { c: c, avg: prom, fmt: fmt, fmtAvg: fmt || onFmtP, lbl: lbl, titulo: titulo, tip: function (p) { return cab(p.k) + tip(p.x); } }) : _onVacio('Sin datos para los filtros elegidos.');
    r.leyenda = svLeyenda([{ t: titulo, c: c, forma: 'punto' }, { t: 'Promedio del periodo', forma: 'raya', cls: 'on-ley-prom' }]);
  };
  if (m === 'nc') {
    var v = onNcVista(); r.titulo = v.titulo; r.sub = v.sub; r.cuerpo = v.cuerpo; if (!nc) r.controles = '';
  } else if (m === 'mot') {
    r.controles = ''; r.titulo = wa ? 'Motivos de atención de salida' : 'Motivo de llamadas de salida'; r.sub = X.src + ' · ' + _onPeriodoTxt();
    r.cuerpo = _onMotCuerpo(mot, X.u, wa ? 'Chats de salida tipificados' : 'Llamadas de salida tipificadas');
  } else if (m === 'sim') {
    r.titulo = 'Chats de salida abiertos al mismo tiempo por asesor'; r.sub = X.src;
    r.cuerpo = sim ? _onSimCuerpo(sim, porMes, '', ' Solo chats de salida: los de entrada que el asesor tenga abiertos a la vez no se suman.' + _onSalNotaTiempo(T)) : _onVacio('No hay chats de salida con tiempo del asesor para los filtros elegidos.');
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
      wa ? 'Igual que el TMO de WhatsApp en Inbound. No entran los chats sin tiempo del asesor ni los de 24 h o más (' + onFmtN(T.tx) + ').' + _onSalNotaTiempo(T) : 'Incluye buzón y no contestan. El tiempo de las contestadas está en «Talk promedio». No incluye el ACW: el CDR no lo trae por llamada.');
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
    (m && R ? '<button type="button" class="on-back" data-on-salmet="flujo">' + X.volver + '</button>' : '') + '</div>' + r.cuerpo + r.leyenda + (r.nota ? '<p class="on-note">' + _onEsc(r.nota) + '</p>' : '') + '</div>';
}

// ── No conectadas (ncChart del HTML): tarjeta y vista, en Outbound y en Inbound › Llamadas ──
function _onNcFaltanTxt(q) { return q === 1 ? 'falta 1 día' : 'faltan ' + onFmtN(q) + ' días'; }
function _onNcTxt(nc) {
  if (!nc) return { v: '—', s: 'Sin no conectadas para el periodo', na: true };
  var T = nc.total, can = T.r.CANCEL, conRes = T.n - (T.r[''] || 0), q = nc.faltan.length;
  return { v: onFmtN(T.n), s: (q ? 'Incompleto: ' + _onNcFaltanTxt(q) + ' · ' : '') + (T.nt ? 'Tiempo invertido: ' + onFmtS(T.seg) + (T.nt < T.n ? ' (en ' + onFmtN(T.nt) + ' de ' + onFmtN(T.n) + ')' : '') : 'Sin tiempo de timbre para el periodo') + (can ? ' · ' + onFmtP(can / conRes * 100) + ' canceladas' : ''), t: 'Llamadas de salida que no conectaron' };
}
function _onNcKpi(nc, sel) {
  var x = _onNcTxt(nc), cls = 'on-card on-kpi' + (x.na ? ' on-kpi--na' : ' on-kpi--bad') + (sel ? ' sel' : '');
  var d = '<span class="on-kpi-val">' + x.v + '</span><span class="on-kpi-lbl">No conectadas</span><span class="on-kpi-hint">' + _onEsc(x.s) + '</span>';
  return x.na ? '<div class="' + cls + '">' + d + '</div>' : '<button type="button" class="' + cls + '" data-on-salmet="nc" aria-pressed="' + !!sel + '" title="Ver No conectadas">' + d + '</button>';
}
// La misma tarjeta para Inbound › Llamadas (onKpis): no depende de la línea, son llamadas de salida.
function onNcKpiInbound() {
  if (!_on.datos.salida || !_on.datos.salida.nc || !_on.datos.salida.nc.r.length) return [];
  var x = _onNcTxt(onSalNc(_on.datos.salida, _on.f, false));
  return [x.na ? { v: x.v, n: 'No conectadas', s: x.s, na: true } : { k: 'nc', v: x.v, n: 'No conectadas', s: x.s, t: x.t, e: 'bad' }];
}
// En Inbound › Llamadas sigue al «Por día / Por mes» de Inbound (15/12); en Outbound, al de Outbound.
function onNcVista() {
  var inb = _on.seccion !== 'outbound', porMes = inb ? _on.mes : _on.sal.mes, N = onSalNc(_on.datos.salida, _on.f, porMes), lbl = porMes ? _onEtqMes : _onEtqDia;
  var r = { titulo: 'Llamadas de salida no conectadas', sub: 'todas las líneas · ' + (porMes ? 'por mes' : 'por día') + ' · reporte de no conectadas',
    controles: inb ? onPerSeg() : onSeg('data-on-salper', [['dia', 'Por día'], ['mes', 'Por mes']], porMes ? 'mes' : 'dia', 'Agrupar', 'on-seg-v') };
  if (!N) { r.controles = ''; r.cuerpo = _onVacio('No hay llamadas no conectadas para los filtros elegidos.'); return r; }
  var T = N.total, color = {};
  // Un color por resultado (el mismo en las tres gráficas); lo guardado sin resultado, en gris.
  N.porRes.forEach(function (x, i) { var q = onNcRes(x.k || null); color[x.k] = q.i === 99 ? 'var(--c-text-muted)' : onSerie([1, 0, 2, 3][q.i] == null ? 4 + i : [1, 0, 2, 3][q.i]); });
  var timbre = function (x) { return x.nt ? onFmtS(x.seg) + ' · promedio ' + onFmtS(x.prom) : 'sin dato'; };
  var globo = function (tit, x) {
    return '<b>' + svEsc(tit) + '</b><br>No conectadas: <b>' + onFmtN(x.n) + '</b><br>Tiempo invertido: <b>' + svEsc(timbre(x)) + '</b>' + N.porRes.filter(function (q) { return x.r[q.k]; }).map(function (q) { return '<br>' + svEsc(onNcRes(q.k || null).n) + ': ' + onFmtN(x.r[q.k]) + ' · ' + onFmtP(x.r[q.k] / x.n * 100); }).join('');
  };
  var fmt = { fmtN: onFmtN, fmtP: onFmtP };
  var franjas = function (x) { // barra de un asesor, repartida por resultado
    var a = 0; return 'linear-gradient(90deg,' + N.porRes.filter(function (q) { return x.r[q.k]; }).map(function (q) { var d = a; a += x.r[q.k] / x.n * 100; return color[q.k] + ' ' + d.toFixed(2) + '% ' + a.toFixed(2) + '%'; }).join(',') + ')';
  };
  var cT = N.tramos.reduce(function (t, v) { return t + v; }, 0), c20 = N.tramos.slice(0, 5).reduce(function (t, v) { return t + v; }, 0);
  var tramos = N.tramos.map(function (v, i) { return { label: ON_NC_TRAMOS[i], n: v, c: color.CANCEL }; }).filter(function (x, i) { return i || x.n; });
  var q = N.faltan.length;
  r.cuerpo = (q ? '<p class="on-sal-aviso" role="status">' + _onEsc('Cifra incompleta: ' + _onNcFaltanTxt(q) + ' por cargar ' + (q === 1 ? '(' + onFechaLarga(N.faltan[0]) + ')' : 'entre el ' + onFechaLarga(N.faltan[0]) + ' y el ' + onFechaLarga(N.faltan[q - 1])) + '. Esos días hubo llamadas de salida, pero el reporte de no conectadas no está cargado.') + '</p>' : '') + _onCifras([
    [onFmtN(T.n), 'Llamadas no conectadas'],
    [T.nt ? onFmtS(T.seg) : '—', 'Tiempo invertido (timbre)' + (T.nt < T.n ? ' · con dato en ' + onFmtN(T.nt) + ' de ' + onFmtN(T.n) : ''), _onTxtSerie(1)],
    [T.nt ? onFmtS(T.prom) : '—', 'Timbre promedio por llamada'],
    [N.manual ? onFmtP(N.manual.pct) : '—', N.manual ? 'De los intentos manuales no conectó · ' + onFmtN(N.manual.dias) + (N.manual.dias === 1 ? ' día' : ' días') + ' con CDR (' + onFechaLarga(N.manual.desde) + ' a ' + onFechaLarga(N.manual.hasta) + ')' : 'De los intentos manuales (sin CDR de llamadas en el periodo)'],
  ]) + '<div class="on-ina-grid"><div class="on-card on-card2 on-ina-full">' + _onH4('No conectadas por resultado', porMes ? 'por mes' : 'por día') +
    svApiladas(N.serie.map(function (x) { return { k: x.k, n: x.n, tip: globo(lbl(x.k, true), x), partes: N.porRes.map(function (q) { return { v: x.r[q.k] || 0, c: color[q.k] }; }) }; }), { etq: lbl, titulo: 'No conectadas por resultado' }) +
    svLeyenda(N.porRes.map(function (q) { return { t: onNcRes(q.k || null).n, c: color[q.k] }; })) + '</div>' +
    '<div class="on-card on-card2">' + _onH4('Por resultado', 'cantidad · % del total · timbre') + svHbars(N.porRes.map(function (q) { return { label: onNcRes(q.k || null).n, sub: 'Timbre: ' + timbre(q), n: q.n, c: color[q.k] }; }), T.n, fmt) + '</div>' +
    '<div class="on-card on-card2">' + _onH4('Tiempo de timbre de las canceladas', cT ? onFmtN(cT) + ' canceladas · ' + onFmtP(c20 / cT * 100) + ' con 20 s o menos' : 'sin dato') + (cT ? svHbars(tramos, cT, fmt) : _onVacio('Sin tiempo de timbre guardado para el periodo.')) + '</div>' +
    '<div class="on-card on-card2 on-ina-full">' + _onH4('Por asesor', 'cantidad · % del total · tiempo invertido') + '<div class="on-scroll">' + svHbars(N.porAsesor.map(function (x) {
      return { label: x.k, sub: 'Timbre: ' + timbre(x), full: x.k + ' · ' + N.porRes.filter(function (q) { return x.r[q.k]; }).map(function (q) { return onFmtN(x.r[q.k]) + ' ' + onNcRes(q.k || null).corto; }).join(' · '), n: x.n, c: franjas(x) };
    }), T.n, fmt) + '</div></div></div>' +
    '<p class="on-note">Cada una es un intento de llamada de salida que no conectó. Tiempo invertido = segundos de timbre (RING_TIME de Wolkvox). Cancelada = se colgó antes de que contestaran; no contestaron = timbró sin respuesta. No están en el CDR de llamadas: no suman en «Llamadas realizadas» ni en la contactabilidad.' +
    (T.nt < T.n ? ' El resultado y el timbre se guardan desde el 15/12/2026: los días cargados antes solo tienen la cantidad.' : '') + '</p>';
  return r;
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
    if (_on.seccion !== 'outbound') return false;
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

if (typeof module !== 'undefined' && module.exports) module.exports = { onSalidaHtml: onSalidaHtml, onSalDias: onSalDias, onSalClic: onSalClic, _onSalCodHtml: _onSalCodHtml, onNcVista: onNcVista, onNcKpiInbound: onNcKpiInbound };
