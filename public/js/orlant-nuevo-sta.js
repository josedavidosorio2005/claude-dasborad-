// orlant-nuevo-sta.js — sección «STA» del ORLANT nuevo con el diseño del tablero (pedido de Edwin, 21/12/2026: la app de
// Gestión STA dentro del tablero «chocaba» con el resto). Los mismos datos y permisos de siempre (GET
// /orlant/sta/estado?vista=cliente, solo lectura) y las mismas cifras de «Gráficas»; aquí solo cambia cómo se ven, y al tocar
// una codificación se abren sus servicios con su cantidad. Gestión STA, su HTML y la pestaña del ORLANT de siempre no cambian.
// Cálculos: orlant-nuevo-sta-logic.js. Los clics y los filtros llegan por onStaClic y onStaCambio (orlant-nuevo.js).
// Las piezas «onSta…Card» y _onSta… con parámetros las usan también los totales del cliente (orlant-totales.js, 22/12/2026).
'use strict';

var _onStaPedido = 0;
// Cada apertura del tablero vuelve a leer los datos y empieza en el mes en curso.
function onStaReiniciar() {
  _onStaPedido++;
  Object.assign(_on.sta, { datos: null, cargando: false, error: null, f: null, met: 'n', porMes: null, cod: null });
}
function _onStaPedir() {
  var mio = ++_onStaPedido, s = _on.sta;
  s.cargando = true; s.error = null;
  apiRequest('GET', '/orlant/sta/estado?vista=cliente').then(function (r) {
    if (mio !== _onStaPedido) return;
    s.cargando = false; s.datos = onStaPreparar(r);
    if (!s.f) s.f = _onStaFiltroInicial();
  }, function (e) {
    if (mio !== _onStaPedido) return;
    s.cargando = false; s.error = e;
  }).then(function () { if (mio === _onStaPedido && _on.abierto && _on.seccion === 'sta') onRender(); });
}
function _onStaFiltroInicial() {
  var r = onStaRangoMes(_on.sta.datos.hoy.slice(0, 7));
  return { ag: '', ent: '', serv: '', desde: r[0], hasta: r[1] };
}
// El mes que corresponde a las fechas elegidas: 'AAAA-MM', '' (todos) o 'fechas' (un rango cualquiera).
function _onStaMesDe(f) {
  if (!f.desde && !f.hasta) return '';
  var m = f.desde.slice(0, 7), r = onStaRangoMes(m);
  return m && r[0] === f.desde && r[1] === f.hasta ? m : 'fechas';
}

function onStaHtml() {
  var s = _on.sta;
  if (!s.datos) {
    if (s.error) return '<div class="on-vacio" role="alert"><p>No se pudo leer la base STA: ' + _onEsc(s.error.message) + '</p><button type="button" class="on-btn" data-on-accion="sta-reintentar">Intentar de nuevo</button></div>';
    if (!s.cargando) _onStaPedir();
    return '<div class="loading-state" role="status" aria-live="polite"><span class="spinner" aria-hidden="true"></span>Cargando la base STA…</div>';
  }
  return _onStaFiltrosHtml() + _onStaKpisHtml() + _onStaSerieHtml() + _onStaCodHtml() + _onStaGestionHtml() + _onStaBaseHtml();
}

function _onStaOpciones(valores, sel, todos) {
  return '<option value="">' + todos + '</option>' + valores.map(function (v) { return '<option value="' + _onEsc(v[0]) + '"' + (v[0] === sel ? ' selected' : '') + '>' + _onEsc(v[1]) + '</option>'; }).join('');
}
function _onStaFiltrosHtml() {
  var S = _on.sta.datos, f = _on.sta.f, mes = _onStaMesDe(f);
  var unicos = function (k) { return Object.keys(S.casos.reduce(function (o, c) { o[c[k]] = 1; return o; }, {})).sort(function (a, b) { return a.localeCompare(b, 'es'); }).map(function (v) { return [v, v]; }); };
  var ags = Object.keys(S.agentes).map(function (k) { return [k, S.agentes[k]]; }).sort(function (a, b) { return a[1].localeCompare(b[1], 'es'); });
  var campo = function (t, id, ops) { return '<label class="on-campo"><span>' + t + '</span><select id="on-sta-' + id + '">' + ops + '</select></label>'; };
  return '<div class="on-card on-filtros on-filtros--sta" role="group" aria-label="Filtros de STA">' +
    campo('Asesor', 'ag', _onStaOpciones(ags, f.ag, 'Todos')) + campo('Entidad', 'ent', _onStaOpciones(unicos('ent'), f.ent, 'Todas')) + campo('Servicio', 'serv', _onStaOpciones(unicos('serv'), f.serv, 'Todos')) +
    campo('Mes', 'mes', _onStaOpciones(onStaMeses(S).map(function (m) { return [m, onMesTxt(m)]; }).concat(mes === 'fechas' ? [['fechas', 'Por fechas']] : []), mes, 'Todos')) +
    '<label class="on-campo"><span>Desde</span><input type="date" id="on-sta-desde" value="' + _onEsc(f.desde) + '"></label>' +
    '<label class="on-campo"><span>Hasta</span><input type="date" id="on-sta-hasta" value="' + _onEsc(f.hasta) + '"></label>' +
    '<div class="on-campo"><button type="button" class="on-limpiar" data-on-accion="sta-limpiar">Limpiar</button></div></div>';
}

// Tarjetas: las tres primeras abren su gráfica por día o por mes; las otras dos son de la base de hoy.
var ON_STA_MET = {
  n: { t: 'Gestiones', tipo: 'n', v: function (x) { return x.n; }, sub: 'Casos codificados' },
  citas: { t: 'Agendas', tipo: 'n', v: function (x) { return x.citas; }, sub: 'Citas brindadas en las gestiones' },
  pct: { t: 'Efectividad', tipo: 'p', tope: 100, v: function (x) { return x.pct; }, sub: 'Citas ÷ gestiones' }, // pasa de 100 % si una gestión da varias citas
};
function _onStaKpisHtml() {
  var R = onStaResumen(_on.sta.datos, _on.sta.f);
  return onStaKpisCard([['n', onFmtN(R.gestiones), 'Gestionados', 'Casos codificados'], ['citas', onFmtN(R.citas), 'Agendas', 'Citas brindadas'],
    ['pct', onFmtP(R.efectividad), 'Efectividad', 'Citas ÷ gestiones'], [null, onFmtN(R.pendientes), 'Pendientes en bandejas', 'Asignados, sin gestionar'], [null, onFmtN(R.sinAsignar), 'Sin asignar', 'Disponibles en la base']], _on.sta.met, 'data-on-stamet');
}
// l: [su gráfica (o null: sin gráfica), cifra, nombre, detalle]; abierta: la gráfica que se ve; attr: el atributo de su botón.
function onStaKpisCard(l, abierta, attr) {
  return '<div class="on-kpis on-sta-kpis">' + l.map(function (x) {
    var sel = x[0] === abierta;
    var dentro = '<span class="on-kpi-val">' + _onEsc(x[1]) + '</span><span class="on-kpi-lbl">' + x[2] + '</span><span class="on-kpi-hint">' + x[3] + '</span>';
    return x[0] ? '<button type="button" class="on-card on-kpi' + (sel ? ' sel' : '') + '" ' + attr + '="' + x[0] + '" aria-pressed="' + sel + '" title="Ver ' + x[2] + ' por día o por mes">' + dentro + '</button>'
      : '<div class="on-card on-kpi">' + dentro + '</div>';
  }).join('') + '</div>';
}
function _onStaSerieHtml() {
  var s = _on.sta;
  return onStaSerieCard({ met: s.met, porMes: s.porMes, attr: 'data-on-staper', citas: 'Citas', serie: function (porMes) { return onStaSerie(s.datos, s.f, porMes); } });
}
// o: { met: de ON_STA_MET, porMes: true, false o null (automático), attr, citas: el nombre de las agendas en el globo,
// sub: el detalle del título (o el de ON_STA_MET), serie(porMes) }.
function onStaSerieCard(o) {
  var X = ON_STA_MET[o.met], dias = o.serie(false);
  var dosMeses = !dias.length || Date.parse(dias[dias.length - 1].k) - Date.parse(dias[0].k) < 62 * 864e5;
  var porMes = o.porMes == null ? !dosMeses : o.porMes; // como Agendas: con más de dos meses, por mes
  var l = porMes ? o.serie(true) : dias, lbl = porMes ? _onEtqMes : _onEtqDia, per = porMes ? 'por mes' : 'por día';
  var ctl = l.length ? onSeg(o.attr, [['dia', 'Por día'], ['mes', 'Por mes']], porMes ? 'mes' : 'dia', 'Agrupar', 'on-seg-v') : '';
  var M = { kind: X.tipo, f: X.tipo === 'p' ? svPct : svNumero };
  var cuerpo = !l.length ? _onVacio('No hay gestiones con estos filtros.') : svPanel(M, l.map(function (x) { return x.k; }), l.map(X.v), onSerie(0), X.t, {
    H: 380, showX: true, etq: lbl, tope: X.tope, seguida: true, tip: function (i) { var x = l[i]; return o.met === 'n' ? '<br>Agendas: ' + onFmtN(x.citas) : '<br>Gestiones: ' + onFmtN(x.n) + (o.met === 'pct' ? '<br>' + o.citas + ': ' + onFmtN(x.citas) : ''); },
  }) + svLeyenda([{ t: X.t, c: onSerie(0), forma: 'punto' }].concat(X.tope && l.some(function (x) { return X.v(x) > X.tope; }) ? [{ t: 'Más de ' + X.tope + ' %: va en el tope, con su valor', c: onSerie(0), forma: 'pasa' }] : [])) +
    (porMes ? '' : '<p class="on-note">' + DIAS_HABILES_NOTA + '</p>');
  return '<div class="on-card on-chart-card"><div class="on-cardh"><h3>' + X.t + ' ' + per + '</h3> <small>' + (o.sub || X.sub) + '</small>' + ctl + '</div>' + cuerpo + '</div>';
}

// Codificación: la torta y la lista completa. Al tocar una (en la lista o en la torta) se abren sus servicios.
function _onStaCodHtml() {
  return onStaCodCard(onStaCodificacion(_on.sta.datos, _on.sta.f), { abierta: _on.sta.cod, attr: 'data-on-stacod', id: 'on-sta-cod-', de: 'servicio', des: 'servicios' });
}
// C: lo que da onStaCodificacion. o: { abierta, attr, id: el comienzo de los id, de y des: de qué es el desglose («servicio», «servicios») }.
function onStaCodCard(C, o) {
  var abierta = o.abierta;
  var cab = '<div class="on-cardh"><h3>Codificación</h3> <small>Toca una codificación para ver sus ' + o.des + '</small></div>';
  if (!C.total) return '<div class="on-card on-agd">' + cab + _onVacio('No hay gestiones con estos filtros.') + '</div>';
  var filas = C.filas.map(function (x, i) {
    var ver = x.nombre === abierta, id = o.id + i;
    var det = !ver ? '' : svHbars(x.servicios.map(function (s) { return { label: s.nombre, n: s.n, c: onSerie(i) }; }), x.n, { fmtN: onFmtN, fmtP: onFmtP });
    return '<li><button type="button" class="on-mot-row on-sta-cod" ' + o.attr + '="' + _onEsc(x.nombre) + '" data-on-pi="' + i + '" aria-expanded="' + ver + '" aria-controls="' + id + '"><i style="background:' + onSerie(i) + '"></i><span>' + _onEsc(x.nombre) + '</span>' +
      '<span class="on-mot-n">' + onFmtN(x.n) + '</span><span class="on-mot-p">' + onFmtP(x.pct) + '</span>' + ON_DD_FLECHA + '</button>' +
      '<div class="on-sta-serv" id="' + id + '" role="region" aria-label="' + _onEsc(x.nombre + ', por ' + o.de) + '"' + (ver ? '' : ' hidden') + '>' + (ver ? '<p class="on-sta-serv-t">' + _onEsc(x.nombre) + ' por ' + o.de + ' · ' + onFmtN(x.n) + (x.n === 1 ? ' gestión' : ' gestiones') + '</p>' + det : '') + '</div></li>';
  }).join('');
  return '<div class="on-card on-agd">' + cab + '<div class="on-mot-grid"><div class="on-card on-card2 on-mot-torta on-sta-torta">' +
    svTorta(C.filas.map(function (x, i) { return { name: x.nombre, n: x.n, c: onSerie(i) }; }), C.total, 'gestiones', _onTxtSobre, 'Codificación de las gestiones') + '</div>' +
    '<div class="on-card on-card2"><ul class="on-mot-leg on-sta-cods">' + filas + '</ul><div class="on-mot-row on-sta-cod on-mot-total"><i></i><span>Total</span><span class="on-mot-n">' + onFmtN(C.total) + '</span><span class="on-mot-p">100,0 %</span></div></div></div></div>';
}

function _onStaTarjeta(titulo, sub, cuerpo, clase) { return '<div class="on-card on-card2' + (clase || '') + '"><div class="on-cardh"><h4>' + titulo + '</h4> <small>' + _onEsc(sub) + '</small></div><div class="on-scroll">' + cuerpo + '</div></div>'; }
function _onStaBarras(filas, color, vacio) {
  var tot = filas.reduce(function (t, x) { return t + x.n; }, 0);
  return filas.length ? svHbars(filas.map(function (x) { return { label: x.nombre, sub: x.sub, n: x.n, c: color }; }), tot, { fmtN: onFmtN, fmtP: onFmtP }) : _onVacio(vacio);
}
function _onStaGestionHtml() {
  var S = _on.sta.datos, f = _on.sta.f, ase = onStaAsesores(S, f), sinA = 'No hay agendas con estos filtros.', sinG = 'No hay gestiones con estos filtros.';
  var agendas = function (campo) { return _onStaBarras(onStaPor(S, f, campo, true), onSerie(3), sinA); }, gest = function (campo) { return _onStaBarras(onStaPor(S, f, campo, false), onSerie(0), sinG); };
  var efec = ase.slice().sort(function (a, b) { return b.pct - a.pct; }).map(function (x) { return { label: x.nombre, v: x.pct, ina: x.citas, prog: x.gestiones, c: onSerie(3) }; });
  return '<div class="on-card on-agd"><div class="on-cardh"><h3>Gestión de los asesores</h3> <small>Con los filtros de arriba</small></div><div class="on-agd-grid">' +
    _onStaTarjeta('Agendas por asesor', 'Agendas y casos gestionados', _onStaBarras(ase.filter(function (x) { return x.n > 0; }).map(function (x) { return { nombre: x.nombre, n: x.n, sub: onFmtN(x.gestiones) + ' gestionados' }; }), onSerie(3), sinA)) +
    _onStaTarjeta('Efectividad por asesor', 'Citas ÷ gestiones', efec.length ? svInaBars(efec, { fmtP1: onFmtP, fmtN: onFmtN }) : _onVacio(sinG)) +
    _onStaTarjeta('Agendas por servicio', 'De las gestiones efectivas', agendas('serv')) + _onStaTarjeta('Gestiones por servicio', 'Casos codificados', gest('serv')) +
    _onStaTarjeta('Agendas por entidad', 'De las gestiones efectivas', agendas('ent')) + _onStaTarjeta('Gestiones por entidad', 'Casos codificados', gest('ent')) + '</div></div>';
}

// Toda la base, partida por su estado de gestión.
function _onStaColorParte(i) { return i === 2 ? 'var(--c-text-muted)' : onSerie([0, 2, 0, 4][i]); }
function _onStaBaseHtml() {
  var S = _on.sta.datos, f = _on.sta.f, base = onStaBase(S, f);
  var barras = function (campo, max) { return onStaPartesBarras(onStaComposicion(S, f, campo).slice(0, max || undefined), base.length, 'Sin casos con estos filtros.'); };
  return '<div class="on-card on-agd"><div class="on-cardh"><h3>Base STA</h3> <small>' + onFmtN(base.length) + ' casos · solo cambian con Entidad y Servicio</small></div>' +
    svLeyenda(ON_STA_PARTES.map(function (p, i) { return { t: p, c: _onStaColorParte(i) }; })) + '<div class="on-agd-grid">' +
    _onStaTarjeta('Por servicio', 'Casos de la base', barras('serv')) + _onStaTarjeta('Por entidad', 'Casos de la base', barras('ent')) +
    _onStaTarjeta('Por estado', 'El estado que trae la base', barras('est')) + _onStaTarjeta('Por descripción CUPS', 'Las 10 con más casos', barras('cups', 10)) + '</div></div>';
}

// Barras partidas por estado de gestión. filas: lo que da onStaComposicion; total: el de toda la base (para el %).
function onStaPartesBarras(filas, total, vacio) {
  var top = filas.length ? filas[0].n : 1;
  return filas.length ? '<ul class="on-hb">' + filas.map(function (x) {
    var det = ON_STA_PARTES.map(function (p, i) { return x.partes[i] ? p + ': ' + onFmtN(x.partes[i]) + ' (' + onFmtP(x.partes[i] / x.n * 100) + ')' : ''; }).filter(Boolean);
    return '<li class="on-hb-row" data-tip="' + _onEsc('<b>' + _onEsc(x.nombre) + '</b><br>' + det.join('<br>')) + '"><div class="on-hb-l"><span>' + _onEsc(x.nombre) + '<span class="sr-only"> · ' + _onEsc(det.join(' · ')) + '</span></span></div>' +
      '<div class="on-hb-bar on-hb-partes" aria-hidden="true">' + x.partes.map(function (n, i) { return n ? '<i style="width:' + (n / top * 100).toFixed(2) + '%;background:' + _onStaColorParte(i) + '"></i>' : ''; }).join('') + '</div>' +
      '<div class="on-hb-n">' + onFmtN(x.n) + '</div><div class="on-hb-p">' + onFmtP(x.n / total * 100) + '</div></li>';
  }).join('') + '</ul>' : _onVacio(vacio);
}

// Clics y filtros de la sección. true = atendido.
function _onStaVerCod(nombre) { _on.sta.cod = _on.sta.cod === nombre ? null : nombre; onRender(); _onFocoDe(_onSel('data-on-stacod', nombre)); }
function onStaClic(ds) {
  var s = _on.sta;
  if (ds.onStacod !== undefined) { _onStaVerCod(ds.onStacod); return true; }
  if (ds.onStamet) { s.met = ds.onStamet; onRender(); _onFocoDe(_onSel('data-on-stamet', ds.onStamet)); return true; }
  if (ds.onStaper) { s.porMes = ds.onStaper === 'mes'; onRender(); _onFocoDe(_onSel('data-on-staper', ds.onStaper)); return true; }
  if (ds.onAccion === 'sta-reintentar') { s.error = null; onRender(); return true; }
  if (ds.onAccion === 'sta-limpiar') { s.f = _onStaFiltroInicial(); s.met = 'n'; s.porMes = null; s.cod = null; onRender(); _onFocoDe('[data-on-accion="sta-limpiar"]'); return true; }
  return false;
}
// Una porción de la torta abre la misma codificación que su fila (con el teclado, la fila).
function onStaPorcion(t) {
  var p = t && t.closest ? t.closest('.on-sta-torta [data-on-pi]') : null;
  if (!p) return false;
  var x = onStaCodificacion(_on.sta.datos, _on.sta.f).filas[Number(p.getAttribute('data-on-pi'))];
  if (x) _onStaVerCod(x.nombre);
  return true;
}
function onStaCambio(t) {
  var k = t && t.id && t.id.indexOf('on-sta-') === 0 ? t.id.slice(7) : '', f = _on.sta.f;
  if (!f || ['ag', 'ent', 'serv', 'mes', 'desde', 'hasta'].indexOf(k) === -1) return false;
  if (k === 'mes') { if (t.value !== 'fechas') { var r = onStaRangoMes(t.value); f.desde = r[0]; f.hasta = r[1]; } } else f[k] = t.value;
  if (k === 'mes' || k === 'desde' || k === 'hasta') _on.sta.porMes = null; // día o mes, según cuántos días quedan
  onRender(); _onFocoDe('#' + t.id);
  return true;
}

if (typeof module !== 'undefined' && module.exports) module.exports = { onStaHtml: onStaHtml, onStaReiniciar: onStaReiniciar, onStaClic: onStaClic, onStaCambio: onStaCambio, onStaPorcion: onStaPorcion };
