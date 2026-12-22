// orlant-totales.js — 22/12/2026 (pedido de Edwin): lo que el CLIENTE de ORLANT ve de «Inasistencia», «Ordenamiento 3P» y
// «Gestión correo»: SOLO totales. Al navegador no llega ningún registro: el servidor manda las cuentas ya hechas, y son las de
// «Gráficas» del supervisor (server/routes/orlant-totales.js). Se ven con el diseño de la sección STA del ORLANT nuevo (sus piezas,
// orlant-nuevo-sta.js) en los dos tableros, como subpestañas de la STA; «Gestión correo», que es nueva, en su propia sección del
// ORLANT nuevo. Cada una aparece cuando su módulo tiene datos: hasta entonces, el cliente ve lo mismo de siempre.
'use strict';

var TOT_MODULOS = { ina: 'Inasistencia', ord: 'Ordenamiento 3P' };

// ── Qué se ve ── hay: la respuesta de GET /orlant/totales/hay ({ ina, ord, correo }), o null.
function totSubpestanas(staHay, hay) {
  return [['sta', 'STA', staHay], ['ina', TOT_MODULOS.ina, hay && hay.ina], ['ord', TOT_MODULOS.ord, hay && hay.ord]]
    .filter(function (x) { return x[2] === true; }).map(function (x) { return x.slice(0, 2); });
}
// «STA, Inasistencia y Ordenamiento 3P», con lo que tiene datos. Si solo hay STA, `soloSta`: el nombre que ya tenía.
function totNombre(subs, soloSta) {
  var n = subs.map(function (x) { return x[1]; }), ultimo = n[n.length - 1];
  if (!n.length || (n.length === 1 && subs[0][0] === 'sta')) return soloSta;
  return n.length === 1 ? ultimo : n.slice(0, -1).join(', ') + (/^h?i/i.test(ultimo) ? ' e ' : ' y ') + ultimo;
}

// ── Inasistencia y Ordenamiento 3P ── s: { datos, f: { ent, esp, desde, hasta }, met, porMes, cod }; id: el comienzo de los id.
function totFiltroInicial(hoy) { var r = onStaRangoMes(hoy.slice(0, 7)); return { ent: '', esp: '', desde: r[0], hasta: r[1] }; }
function _totOpciones(l, todos) { return _onStaOpciones(l.map(function (v) { return Array.isArray(v) ? v : [v, v]; }), '', todos); }
function _totMesesHtml(meses, hoy) { // el mes en curso siempre está, aunque no tenga nada todavía
  var l = [hoy.slice(0, 7)].concat(meses.map(function (m) { return m.mes; }));
  return _totOpciones(l.filter(function (m, i) { return l.indexOf(m) === i; }).sort().reverse().map(function (m) { return [m, onMesTxt(m)]; }), 'Todos');
}
// Los filtros dependen solo de las listas; lo elegido lo pone el componente, para no volver a pintarlos en cada cambio (se perdía
// lo que se iba escribiendo en una fecha).
function totFiltrosHtml(mod, d, hoy) {
  var campo = function (t, k, ops) { return '<label class="on-campo"><span>' + t + '</span><select data-tot-f="' + k + '">' + ops + '</select></label>'; };
  var fecha = function (t, k) { return '<label class="on-campo"><span>' + t + '</span><input type="date" data-tot-f="' + k + '"></label>'; };
  var abre = function (clase, nombre) { return '<div class="on-card on-filtros' + clase + '" role="group" aria-label="Filtros de ' + nombre + '">'; };
  if (mod === 'correo') return abre('', 'Gestión correo') + campo('Mes', 'mes', _totMesesHtml(d.meses, hoy)) + '</div>';
  return abre(' on-filtros--tot', TOT_MODULOS[mod]) + campo('Entidad', 'ent', _totOpciones(d.entidades, 'Todas')) + campo('Especialidad', 'esp', _totOpciones(d.especialidades, 'Todas')) +
    campo('Mes', 'mes', _totMesesHtml(d.meses, hoy) + '<option value="fechas" hidden>Por fechas</option>') + fecha('Desde', 'desde') + fecha('Hasta', 'hasta') +
    '<div class="on-campo"><button type="button" class="on-limpiar" data-tot-accion="limpiar">Limpiar</button></div></div>';
}
var TOT_SUB = { n: 'Registros codificados', citas: 'Citas agendadas en las gestiones', pct: 'Agendas ÷ gestiones' };
function totModuloHtml(s, id) {
  var d = s.datos, R = d.resumen, sinG = 'No hay gestiones con estos filtros.', sinA = 'No hay agendas con estos filtros.', sinR = 'No hay registros con estos filtros.';
  // Por día, como en la gráfica del supervisor: sin los fines de semana ni los festivos en los que nadie gestionó. Un «Desde» muy
  // anterior a la primera gestión empieza en el mes de ella.
  var primero = d.dias.length ? d.dias[0].dia.slice(0, 8) + '01' : '', f = { desde: s.f.desde && s.f.desde < primero ? primero : s.f.desde, hasta: s.f.hasta };
  var serie = function (porMes) {
    var l = onSerieSeguida(d.dias.map(function (x) { return { d: x.dia, n: x.gestiones, citas: x.agendas }; }), f, d.hoy, porMes);
    return porMes ? l : l.filter(function (x) { return x.n > 0 || (new Date(x.k + 'T00:00:00Z').getUTCDay() % 6 !== 0 && d.festivos.indexOf(x.k) === -1); });
  };
  var cods = { total: R.gestiones, filas: d.codificacion.map(function (c) {
    return { nombre: c.nombre, n: c.gestiones, pct: c.gestiones / R.gestiones * 100, servicios: c.especialidades.map(function (e) { return { nombre: e.nombre, n: e.gestiones }; }) };
  }) };
  var barras = function (l, que, color, vacio) {
    return _onStaBarras(l.map(function (x) { return { nombre: x.nombre, n: x[que] }; }).filter(function (x) { return x.n > 0; }).sort(function (a, b) { return b.n - a.n; }), color, vacio);
  };
  var base = function (l, nombre) {
    return onStaPartesBarras(l.map(function (x) { return { nombre: nombre ? nombre(x.nombre) : x.nombre, n: x.partes[0] + x.partes[1] + x.partes[2], partes: x.partes }; }), R.registros, sinR);
  };
  return onStaKpisCard([['n', onFmtN(R.gestiones), 'Gestionados', TOT_SUB.n], ['citas', onFmtN(R.agendas), 'Agendas', 'Citas agendadas'],
    ['pct', onFmtP(R.gestiones ? R.agendas / R.gestiones * 100 : null), 'Efectividad', TOT_SUB.pct], [null, onFmtN(R.pendientes), 'Pendientes en bandejas', 'Asignados, sin gestionar'], [null, onFmtN(R.sinAsignar), 'Sin asignar', 'Disponibles en la base']], s.met, 'data-tot-met') +
    onStaSerieCard({ met: s.met, porMes: s.porMes, attr: 'data-tot-per', citas: 'Agendas', sub: TOT_SUB[s.met], serie: serie }) +
    onStaCodCard(cods, { abierta: s.cod, attr: 'data-tot-cod', id: id + 'cod-', de: 'especialidad', des: 'especialidades' }) +
    '<div class="on-card on-agd"><div class="on-cardh"><h3>Agendas y gestiones</h3> <small>Con los filtros de arriba</small></div><div class="on-agd-grid">' +
      _onStaTarjeta('Agendas por especialidad', 'Citas agendadas', barras(d.porEspecialidad, 'agendas', onSerie(3), sinA)) + _onStaTarjeta('Gestiones por especialidad', TOT_SUB.n, barras(d.porEspecialidad, 'gestiones', onSerie(0), sinG)) +
      _onStaTarjeta('Agendas por entidad', 'Citas agendadas', barras(d.porEntidad, 'agendas', onSerie(3), sinA)) + _onStaTarjeta('Gestiones por entidad', TOT_SUB.n, barras(d.porEntidad, 'gestiones', onSerie(0), sinG)) + '</div></div>' +
    '<div class="on-card on-agd"><div class="on-cardh"><h3>Toda la base</h3> <small>' + onFmtN(R.registros) + ' registros · solo cambian con Entidad y Especialidad</small></div>' +
      svLeyenda(ON_STA_PARTES.slice(0, 3).map(function (p, i) { return { t: p, c: _onStaColorParte(i) }; })) + '<div class="on-agd-grid">' +
      _onStaTarjeta('Por especialidad', 'Registros de la base', base(d.base.especialidad)) + _onStaTarjeta('Por entidad', 'Registros de la base', base(d.base.entidad)) +
      _onStaTarjeta('Por sede', 'Registros de la base', base(d.base.sede, function (n) { return n === ON_STA_SIN ? n : 'Sede ' + n; }), ' on-span2 on-dos-col') + '</div></div>';
}

// Lo mismo, en tablas, para «Exportar» del ORLANT de siempre.
function totFilasExport(d) {
  var R = d.resumen, out = [];
  var tabla = function (titulo, filas) { if (filas.length) out.push({ titulo: d.nombre + ' · ' + titulo, tipo: 'tabla', filas: filas }); };
  var gest = function (l, col) { return l.map(function (x) { var o = {}; o[col] = x.nombre || x.dia; o.Gestiones = x.gestiones; o.Agendas = x.agendas; return o; }); };
  var base = function (l, col) { return l.map(function (x) { var o = {}; o[col] = x.nombre; ON_STA_PARTES.slice(0, 3).forEach(function (p, i) { o[p] = x.partes[i]; }); o.Total = x.partes[0] + x.partes[1] + x.partes[2]; return o; }); };
  tabla('indicadores', [['Registros en la base', onFmtN(R.registros)], ['Gestionados', onFmtN(R.gestiones)], ['Agendas', onFmtN(R.agendas)], ['Efectividad (agendas ÷ gestiones)', onFmtP(R.gestiones ? R.agendas / R.gestiones * 100 : null)],
    ['Pendientes en bandejas', onFmtN(R.pendientes)], ['Sin asignar', onFmtN(R.sinAsignar)]].map(function (x) { return { Indicador: x[0], Valor: x[1] }; }));
  tabla('por codificación', gest(d.codificacion, 'Codificación'));
  tabla('por día', gest(d.dias, 'Día'));
  tabla('por especialidad', gest(d.porEspecialidad, 'Especialidad'));
  tabla('por entidad', gest(d.porEntidad, 'Entidad'));
  tabla('base por especialidad', base(d.base.especialidad, 'Especialidad'));
  tabla('base por entidad', base(d.base.entidad, 'Entidad'));
  tabla('base por sede', base(d.base.sede, 'Sede'));
  return out;
}

// ── Gestión correo ── s: { datos, f: { mes }, per }
var TOT_PER = { dia: { t: 'por día', lista: 'porDia', prom: 'promedioDia', de: 'por día hábil', uno: 'día hábil', varios: 'días hábiles' },
  semana: { t: 'por semana', lista: 'porSemana', prom: 'promedioSemana', de: 'por semana', uno: 'semana', varios: 'semanas' },
  mes: { t: 'por mes', lista: 'porMes', prom: 'promedioMes', de: 'por mes', uno: 'mes', varios: 'meses' } };
function _totDecimal(v) { return v.toLocaleString('es-CO', { maximumFractionDigits: 1 }); }
function totCorreoHtml(s) {
  var d = s.datos, P = TOT_PER[s.per], pts = d[P.lista].map(function (x) { return { k: x.clave, v: x.correos }; });
  var promedio = function (per) { var p = TOT_PER[per], n = d[p.lista].length; return [null, _totDecimal(d[p.prom]), 'Promedio ' + p.de, 'Correos ÷ ' + onFmtN(n) + ' ' + (n === 1 ? p.uno : p.varios)]; };
  var dia = function (k) { return onFechaLarga(k); };
  var que = function (k) { return s.per === 'mes' ? onMesTxt(k) : s.per === 'dia' ? onDiaTxt(k) : 'Semana del ' + dia(k); };
  var cuerpo = !d.correos ? _onVacio('No hay correos en este periodo.') : svLineaPeriodo(pts, {
    c: onSerie(0), avg: d[P.prom], fmt: onFmtN, fmtAvg: _totDecimal, lbl: s.per === 'mes' ? _onEtqMes : _onEtqDia, h: 340, titulo: 'Correos ' + P.t,
    tip: function (p) { return '<b>' + _onEsc(que(p.k)) + '</b><br>Correos: <b>' + onFmtN(p.v) + '</b>'; },
  });
  return onStaKpisCard([[null, onFmtN(d.correos), 'Correos gestionados', s.f.mes ? onMesTxt(s.f.mes) : 'Todos los meses'], promedio('dia'), promedio('semana')].concat(d.porMes.length > 1 ? [promedio('mes')] : [], [
    [null, d.mejorDia ? onFmtN(d.mejorDia.correos) : '—', 'Día con más correos', d.mejorDia ? 'El ' + dia(d.mejorDia.dia) : 'Sin correos en el periodo']]), null, '') +
    '<div class="on-card on-chart-card"><div class="on-cardh"><h3>Correos ' + P.t + '</h3> <small>' + (s.per === 'semana' ? 'Cada punto, la semana que empieza ese lunes' : 'Correos gestionados') + '</small>' +
    onSeg('data-tot-per', [['dia', 'Por día'], ['semana', 'Por semana'], ['mes', 'Por mes']], s.per, 'Agrupar', 'on-seg-v') + '</div>' + cuerpo + '</div>';
}

// ── El componente ── Se arma una vez por apertura del tablero, guarda sus filtros y se puede quitar y volver a poner en la página.
var _totN = 0;
function totCrear(mod) {
  var correo = mod === 'correo', nombre = correo ? 'Gestión correo' : TOT_MODULOS[mod], id = 'tot' + (++_totN) + '-';
  var hoy = fechaLimitesHoyColombia(), pedido = 0, filtros = '', ancho = 0;
  var s = { datos: null, error: null, f: correo ? { mes: hoy.slice(0, 7) } : totFiltroInicial(hoy), met: 'n', porMes: null, cod: null, per: 'dia' };
  var el = document.createElement('div');
  el.className = 'on-totales';
  el.innerHTML = '<div class="on-tot-filtros"></div><p class="sr-only" role="status"></p><div class="on-tot-cuerpo" tabindex="-1"></div>';
  var parte = function (c) { return el.querySelector(c); };

  function ruta() {
    var q = correo ? { meses: s.f.mes } : { entidad: s.f.ent, especialidad: s.f.esp, desde: s.f.desde, hasta: s.f.hasta };
    q = Object.keys(q).filter(function (k) { return q[k]; }).map(function (k) { return k + '=' + encodeURIComponent(q[k]); }).join('&');
    return '/orlant/totales/' + mod + (q ? '?' + q : '');
  }
  function pedir() {
    var mio = ++pedido; // si se cambia otro filtro antes de que responda, esta respuesta ya no cuenta
    s.error = null;
    el.setAttribute('aria-busy', 'true');
    return apiRequest('GET', ruta()).then(function (r) { if (mio === pedido) s.datos = r; }, function (e) { if (mio === pedido) s.error = e; }).then(function () {
      if (mio !== pedido) return;
      el.removeAttribute('aria-busy');
      pintar();
      if (!s.error) parte('[role="status"]').textContent = nombre + ': ' + (correo ? onFmtN(s.datos.correos) + ' correos gestionados' : onFmtN(s.datos.resumen.gestiones) + ' gestionados y ' + onFmtN(s.datos.resumen.agendas) + ' agendas');
    });
  }
  function ponerFiltros() {
    var html = totFiltrosHtml(mod, s.datos, hoy);
    if (html !== filtros) { parte('.on-tot-filtros').innerHTML = html; filtros = html; }
    var v = correo ? { mes: s.f.mes } : Object.assign({ mes: _onStaMesDe(s.f) }, s.f);
    Object.keys(v).forEach(function (k) { var x = parte('[data-tot-f="' + k + '"]'); if (x.value !== v[k]) x.value = v[k]; });
  }
  // Ancho de la tarjeta de la gráfica, para dibujarla a esa medida (orlant-nuevo-svg.js): sin sus márgenes (orlant-nuevo.css).
  function medir() { return el.clientWidth ? el.clientWidth - (window.innerWidth <= 600 ? 30 : 46) : 0; }
  function pintar() {
    var act = document.activeElement, foco = null, cuerpo = parte('.on-tot-cuerpo');
    if (act && cuerpo.contains(act)) ['data-tot-met', 'data-tot-per', 'data-tot-cod', 'data-tot-accion'].forEach(function (a) { if (act.hasAttribute(a)) foco = _onSel(a, act.getAttribute(a)); });
    if (s.error) cuerpo.innerHTML = '<div class="on-vacio" role="alert"><p>No se pudieron leer los totales de ' + nombre + ': ' + _onEsc(s.error.message) + '</p><button type="button" class="on-btn" data-tot-accion="reintentar">Intentar de nuevo</button></div>';
    else if (!s.datos) cuerpo.innerHTML = '<div class="loading-state" role="status" aria-live="polite"><span class="spinner" aria-hidden="true"></span>Cargando ' + nombre + '…</div>';
    else {
      ponerFiltros();
      ancho = medir();
      svPonerAncho(ancho);
      cuerpo.innerHTML = correo ? totCorreoHtml(s) : totModuloHtml(s, id);
    }
    if (foco) (cuerpo.querySelector(foco) || cuerpo).focus();
  }
  function verCod(nombre) { s.cod = s.cod === nombre ? null : nombre; pintar(); var b = parte(_onSel('data-tot-cod', nombre)); if (b) b.focus(); }

  el.addEventListener('click', function (ev) {
    var b = ev.target.closest('button'), p = b ? null : ev.target.closest('.on-sta-torta [data-on-pi]');
    if (p) return verCod(s.datos.codificacion[Number(p.getAttribute('data-on-pi'))].nombre); // una porción abre la misma que su fila
    var ds = b ? b.dataset : {};
    if (ds.totCod !== undefined) return verCod(ds.totCod);
    if (ds.totMet) { s.met = ds.totMet; pintar(); }
    if (ds.totPer) { if (correo) s.per = ds.totPer; else s.porMes = ds.totPer === 'mes'; pintar(); }
    if (ds.totAccion === 'limpiar') { Object.assign(s, { f: totFiltroInicial(hoy), met: 'n', porMes: null, cod: null }); ponerFiltros(); pedir(); }
    if (ds.totAccion === 'reintentar') pedir();
  });
  el.addEventListener('change', function (ev) {
    var t = ev.target, k = t.dataset.totF, v = t.value;
    if (!k || (k === 'mes' && v === 'fechas')) return;
    if ((k === 'desde' || k === 'hasta') && v && v < '2000') return; // el año a medio escribir (0002, 0020…)
    if (k === 'mes' && !correo) { var r = onStaRangoMes(v); s.f.desde = r[0]; s.f.hasta = r[1]; } else s.f[k] = v;
    if (k !== 'ent' && k !== 'esp') s.porMes = null; // día o mes, según cuántos días quedan
    ponerFiltros();
    pedir();
  });
  // El globo con el detalle y el resaltado. Dentro del ORLANT nuevo los pone el tablero (orlant-nuevo.js).
  var tip = null;
  var ocultarTip = function () { if (tip) tip.hidden = true; };
  el.addEventListener('mousemove', function (ev) {
    if (el.closest('#on-host')) return;
    var t = ev.target.closest('[data-tip]'), pi = ev.target.closest('[data-on-pi]'), i = pi ? pi.getAttribute('data-on-pi') : null;
    Array.prototype.forEach.call(el.querySelectorAll('[data-on-pi]'), function (x) { x.classList.toggle('on-hl', i !== null && x.getAttribute('data-on-pi') === i); });
    if (!t) return ocultarTip();
    if (!tip) { tip = document.createElement('div'); tip.className = 'on-tip'; tip.setAttribute('role', 'tooltip'); el.appendChild(tip); }
    tip.innerHTML = t.getAttribute('data-tip');
    onPonerTip(tip, ev);
  });
  el.addEventListener('mouseleave', ocultarTip);
  // Al girar el teléfono o cambiar el tamaño, se vuelve a dibujar. Diferencias pequeñas (una barra de desplazamiento) no cuentan.
  if (typeof ResizeObserver === 'function') new ResizeObserver(function () { if (s.datos && !s.error && el.clientWidth && Math.abs(medir() - ancho) > 24) pintar(); }).observe(el);

  // mostrar: al ponerlo en la página, y otra vez al cambiar el tema (los colores de las gráficas).
  return { el: el, mostrar: function () { pintar(); if (!s.datos && !el.hasAttribute('aria-busy') && !s.error) pedir(); } };
}

// ── En el ORLANT nuevo (_on, onStaHtml…: orlant-nuevo.js) ──
function _onTotSubs() { return totSubpestanas(_on.sta.hay, _on.tot.hay); }
// La subpestaña que se ve: la elegida o, si ya no tiene datos, la primera que tenga.
function onTotSub() {
  var l = _onTotSubs();
  return l.some(function (x) { return x[0] === _on.tot.sub; }) ? _on.tot.sub : l.length ? l[0][0] : 'sta';
}
function onTotNombre() { return totNombre(_onTotSubs(), 'STA'); }
function onTotStaHtml() {
  var l = _onTotSubs(), sub = onTotSub();
  return (l.length < 2 ? '' : '<div class="on-chbar on-tot-barra" role="group" aria-label="' + _onEsc(onTotNombre()) + '">' + l.map(function (x) {
    return '<button type="button" class="' + (x[0] === sub ? 'on' : '') + '" data-on-totsub="' + x[0] + '" aria-pressed="' + (x[0] === sub) + '">' + _onEsc(x[1]) + '</button>';
  }).join('') + '</div>') + (sub === 'sta' ? onStaHtml() : onTotHuecoHtml());
}
function onTotHuecoHtml() { return '<div id="on-tot"></div>'; }
// El componente va a su sitio después de cada pintada del tablero.
function onTotEnganchar(mod) {
  var cont = document.getElementById('on-tot'); if (!cont) return;
  var app = _on.tot.apps[mod] = _on.tot.apps[mod] || totCrear(mod);
  cont.appendChild(app.el);
  app.mostrar();
}

if (typeof module !== 'undefined' && module.exports) module.exports = { totSubpestanas: totSubpestanas, totNombre: totNombre, onTotNombre: onTotNombre };
