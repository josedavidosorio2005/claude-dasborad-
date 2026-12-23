// orlant-nuevo-sta.js — la pestaña «STA» (de «STA y gestiones proactivas») del ORLANT nuevo, con el diseño del tablero (pedido de Edwin, 21/12/2026: la app de
// Gestión STA dentro del tablero «chocaba» con el resto). Los mismos datos y permisos de siempre (GET
// /orlant/sta/estado?vista=cliente, solo lectura) y las mismas cifras de «Gráficas»; aquí solo cambia cómo se ven, y al tocar
// una codificación se abren sus servicios con su cantidad. Gestión STA, su HTML y la pestaña del ORLANT de siempre no cambian.
// 22/12/2026 (Edwin y Jairo): cada servicio de una codificación lleva «Ver gestiones» y «Descripción CUPS», cada uno en su ventana, que
// desde el 23/12/2026 usan también Inasistencia y Ordenamiento 3P (onGes…).
// Cálculos: orlant-nuevo-sta-logic.js. Los clics y los filtros llegan por onStaClic y onStaCambio (orlant-nuevo.js).
// Las piezas «onSta…Card» y _onSta… con parámetros las usan también los totales del cliente (orlant-totales.js, 22/12/2026).
'use strict';

var _onStaPedido = 0;
// Cada apertura del tablero vuelve a leer los datos y empieza en el mes en curso.
function onStaReiniciar() {
  _onStaPedido++;
  Object.assign(_on.sta, { datos: null, cargando: false, error: null, f: null, met: 'n', porMes: null, cod: null, verGestiones: false });
}
function _onStaPedir() {
  var mio = ++_onStaPedido, s = _on.sta;
  s.cargando = true; s.error = null;
  apiRequest('GET', '/orlant/sta/estado?vista=cliente').then(function (r) {
    if (mio !== _onStaPedido) return;
    s.cargando = false; s.datos = onStaPreparar(r); s.verGestiones = r.verGestiones === true;
    if (!s.f) s.f = _onStaFiltroInicial();
  }, function (e) {
    if (mio !== _onStaPedido) return;
    s.cargando = false; s.error = e;
  }).then(function () { if (mio === _onStaPedido && _on.abierto && onPestanaAbierta() === 'sta') onRender(); });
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
  return onStaKpisCard([['n', onFmtN(R.gestiones), 'Gestionados', 'Casos codificados, uno por mes'], ['citas', onFmtN(R.citas), 'Agendas', 'Citas brindadas'],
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
  return onStaCodCard(onStaCodificacion(_on.sta.datos, _on.sta.f), { abierta: _on.sta.cod, attr: 'data-on-stacod', id: 'on-sta-cod-', de: 'servicio', des: 'servicios', acc: _onStaServBotones });
}
// C: lo que da onStaCodificacion. o: { abierta, attr, id: el comienzo de los id, de y des: de qué es el desglose («servicio», «servicios»),
// acc(nombre): sus botones (html), en la misma línea }.
function onStaCodCard(C, o) {
  var abierta = o.abierta;
  var cab = '<div class="on-cardh"><h3>Codificación</h3> <small>Toca una codificación para ver sus ' + o.des + '</small></div>';
  if (!C.total) return '<div class="on-card on-agd">' + cab + _onVacio('No hay gestiones con estos filtros.') + '</div>';
  var filas = C.filas.map(function (x, i) {
    var ver = x.nombre === abierta, id = o.id + i;
    var det = !ver ? '' : svHbars(x.servicios.map(function (s) { return { label: s.nombre, n: s.n, c: onSerie(i), acc: o.acc ? o.acc(s.nombre) : '' }; }), x.n, { fmtN: onFmtN, fmtP: onFmtP, linea: true });
    return '<li><button type="button" class="on-mot-row on-sta-cod" ' + o.attr + '="' + _onEsc(x.nombre) + '" data-on-pi="' + i + '" aria-expanded="' + ver + '" aria-controls="' + id + '"><i style="background:' + onSerie(i) + '"></i><span>' + _onEsc(x.nombre) + '</span>' +
      '<span class="on-mot-n">' + onFmtN(x.n) + '</span><span class="on-mot-p">' + onFmtP(x.pct) + '</span>' + ON_DD_FLECHA + '</button>' +
      '<div class="on-sta-serv" id="' + id + '" role="region" aria-label="' + _onEsc(x.nombre + ', por ' + o.de) + '"' + (ver ? '' : ' hidden') + '>' + (ver ? '<p class="on-sta-serv-t">' + _onEsc(x.nombre) + ' por ' + o.de + ' · ' + onFmtN(x.n) + (x.n === 1 ? ' gestión' : ' gestiones') + '</p>' + det : '') + '</div></li>';
  }).join('');
  return '<div class="on-card on-agd">' + cab + '<div class="on-mot-grid"><div class="on-card on-card2 on-mot-torta on-sta-torta">' +
    svTorta(C.filas.map(function (x, i) { return { name: x.nombre, n: x.n, c: onSerie(i) }; }), C.total, 'gestiones', _onTxtSobre, 'Codificación de las gestiones') + '</div>' +
    '<div class="on-card on-card2"><ul class="on-mot-leg on-sta-cods">' + filas + '</ul><div class="on-mot-row on-sta-cod on-mot-total"><i></i><span>Total</span><span class="on-mot-n">' + onFmtN(C.total) + '</span><span class="on-mot-p">100,0 %</span></div></div></div></div>';
}

// ── La ventana de una cifra del desglose (pedidos de Edwin y Jairo, 22 y 23/12/2026) ── De un servicio en la STA y de una especialidad en
// Inasistencia y Ordenamiento 3P (orlant-totales.js). «Ver gestiones» se pide al servidor, que decide quién la ve y qué datos manda de cada
// caso (server/orlant-ver-gestiones.js): aquí solo se pinta lo que llegó, y el botón sale si el servidor dijo que sí. «Descripción CUPS» (en
// los otros dos, los exámenes o las órdenes) son nombres y cantidades que suman ese número. Llevan los filtros de arriba, y al cerrar no
// queda nada de ellas en la página.
var _onGes = null, _onGesEspera = null;
var ON_STA_DLG = { ges: 'Ver gestiones', cups: 'Descripción CUPS' };
// Los botones de un renglón. nombres: como ON_STA_DLG, solo los que puede ver. En una lista angosta el CSS esconde la primera palabra
// («Gestiones», «CUPS»); el nombre completo queda en title y aria-label.
function onGesBotones(grupo, nombres) {
  return Object.keys(nombres).map(function (k) {
    var t = nombres[k], i = t.indexOf(' ') + 1, nombre = _onEsc(t + ': ' + grupo);
    return '<button type="button" class="on-sta-ver" data-on-staver="' + k + '" data-on-staserv="' + _onEsc(grupo) + '" title="' + nombre + '" aria-label="' + nombre + '">' +
      '<span class="on-ver-1">' + t.slice(0, i) + '</span><span class="on-ver-2">' + t.slice(i) + '</span></button>';
  }).join('');
}
function _onStaServBotones(serv) { return onGesBotones(serv, _on.sta.verGestiones ? ON_STA_DLG : { cups: ON_STA_DLG.cups }); }
function _onStaFecha(d) { return d.slice(8, 10) + '/' + d.slice(5, 7) + '/' + d.slice(0, 4); }
function _onStaPeriodo(f) {
  var m = _onStaMesDe(f);
  return !m ? 'Todos los meses' : m !== 'fechas' ? onMesTxt(m) : (f.desde ? (f.hasta ? 'Del ' : 'Desde el ') + _onStaFecha(f.desde) : '') + (f.hasta ? (f.desde ? ' al ' : 'Hasta el ') + _onStaFecha(f.hasta) : '');
}
function _onStaCuantas(n, una, varias) { return onFmtN(n) + ' ' + (n === 1 ? una : varias); }
function onStaAbrir(que, serv) {
  var s = _on.sta, f = s.f, cod = s.cod;
  onGesAbrir({
    que: que, titulo: ON_STA_DLG[que], cod: cod, grupo: serv, numero: 'N.º de autorización', cosas: ['descripción', 'descripciones'],
    filtros: [_onStaPeriodo(f)].concat(f.ag ? s.datos.agentes[f.ag] || [] : [], f.ent || []),
    pedir: que === 'cups' ? function () { return { lista: onStaCups(s.datos, f, cod, serv) }; } : function (q, pag) { // la de CUPS sale de las gestiones que ya están en la página
      return apiRequest('POST', '/orlant/sta/casos-codificacion', { codificacion: cod, servicio: serv, asesor: f.ag, entidad: f.ent, desde: f.desde, hasta: f.hasta, buscar: q, pagina: pag });
    },
  });
}
// La ventana vive fuera de lo que el tablero vuelve a pintar: si llegan datos mientras está abierta, sigue ahí.
function _onGesDlg() {
  var d = document.getElementById('on-sta-dlg');
  if (d) return d;
  d = document.createElement('dialog');
  if (!d.showModal) return null;
  d.className = 'on-dlg on-modal on-sta-dlg'; d.id = 'on-sta-dlg'; d.setAttribute('aria-labelledby', 'on-sta-dlg-tit');
  (document.getElementById('on-overlay') || document.body).appendChild(d);
  d.addEventListener('click', function (ev) {
    var b = ev.target.closest('button'), ds = b ? b.dataset : {}, g = _onGes;
    if (!g) return;
    if (ds.onGescopiar) onGesCopiar(b);
    if (ds.onStapag) { g.pag += Number(ds.onStapag); g.irA = ds.onStapag; _onGesPedir(); }
    if (ds.onAccion === 'sta-dlg-otra') { (document.getElementById('on-sta-dlg-q') || d).focus(); _onGesPedir(); }
    if (ds.onAccion === 'sta-dlg-cerrar') d.close();
  });
  d.addEventListener('input', function (ev) {
    var g = _onGes;
    if (!g || ev.target.id !== 'on-sta-dlg-q') return;
    g.q = ev.target.value; g.pag = 1; g.turno++; // lo que venga en camino ya no sirve
    clearTimeout(_onGesEspera);
    _onGesEspera = setTimeout(function () { if (_onGes === g) _onGesPedir(); }, 300);
  });
  d.addEventListener('close', function () {
    var g = _onGes;
    clearTimeout(_onGesEspera);
    _onGes = null; d.innerHTML = '';
    if (g && _on.abierto) _onFocoDe('[data-on-staver="' + g.o.que + '"]' + _onSel('data-on-staserv', g.o.grupo));
  });
  return d;
}
// o: { que: 'ges' (casos, con buscador y páginas) o 'cups' (nombres y cantidades), titulo, cod, grupo, filtros: textos, numero: cómo se
// llama el número del caso, cosas: [una, varias], pedir(q, pagina): lo que se pinta o su promesa }.
function onGesAbrir(o) {
  var d = _onGesDlg();
  if (!d || !o.titulo) return;
  _onGes = { o: o, q: '', pag: 1, irA: null, r: null, error: null, turno: 0 };
  d.innerHTML = '<div class="on-modal-head"><h2 id="on-sta-dlg-tit">' + _onEsc(o.titulo) + '</h2><button type="button" class="on-modal-x" data-on-accion="sta-dlg-cerrar" aria-label="Cerrar">✕</button></div>' +
    '<p class="on-modal-ctx"><b>' + _onEsc(o.cod) + '</b> en <b>' + _onEsc(o.grupo) + '</b> · ' + _onEsc(o.filtros.join(' · ')) + '</p>' +
    (o.que === 'cups' ? '' : '<label class="on-campo on-sta-buscar"><span>Buscar</span><input type="search" id="on-sta-dlg-q" maxlength="100" autocomplete="off" placeholder="' + _onEsc(o.numero) + ', fecha, observación…"></label>') +
    '<p class="on-sta-serv-t" id="on-sta-dlg-est" role="status"></p><div id="on-sta-dlg-res"></div>';
  d.showModal();
  _onGesPedir();
}
function _onGesPedir() {
  var g = _onGes, turno = ++g.turno, r = g.o.pedir(g.q, g.pag);
  var listo = function (x, e) { if (_onGes !== g || g.turno !== turno) return; g.r = x; g.error = e; if (x && x.pagina) g.pag = x.pagina; _onGesPintar(); };
  if (!r.then) return listo(r, null);
  _onGesPintar(true);
  r.then(function (x) { listo(x, null); }, function (e) { listo(null, e); });
}
// Solo cambia la lista: el buscador no se vuelve a pintar mientras se escribe.
function _onGesPintar(pidiendo) {
  var g = _onGes, r = g.r, q = g.q.trim(), cups = g.o.que === 'cups', res = document.getElementById('on-sta-dlg-res'), est = document.getElementById('on-sta-dlg-est');
  res.setAttribute('aria-busy', String(!!pidiendo));
  if (pidiendo && r) return; // la lista anterior sigue a la vista hasta que llegue la nueva
  var total = cups && r ? r.lista.reduce(function (t, x) { return t + x.n; }, 0) : 0;
  est.textContent = pidiendo ? 'Cargando…' : !r ? '' : cups ? _onStaCuantas(r.lista.length, g.o.cosas[0], g.o.cosas[1]) + ' en ' + _onStaCuantas(total, 'gestión', 'gestiones') : q ? _onStaCuantas(r.encontrados, 'caso', 'casos') + ' de ' + onFmtN(r.casos) + ' con «' + q + '»' :
    r.gestiones !== r.casos ? _onStaCuantas(r.gestiones, 'gestión', 'gestiones') + ' en ' + _onStaCuantas(r.casos, 'caso', 'casos') : _onStaCuantas(r.casos, 'caso', 'casos');
  if (r && r.paginas > 1 && !pidiendo) est.textContent += ' · página ' + onFmtN(r.pagina) + ' de ' + onFmtN(r.paginas);
  g.est = est.textContent;
  res.innerHTML = pidiendo ? '<div class="loading-state"><span class="spinner" aria-hidden="true"></span></div>' :
    !r ? '<div class="on-vacio" role="alert"><p>No se pudo leer: ' + _onEsc(g.error.message) + '</p><button type="button" class="on-btn" data-on-accion="sta-dlg-otra">Intentar de nuevo</button></div>' :
    !r.lista.length ? _onVacio(q ? 'Ningún caso coincide con lo que buscas.' : 'No hay gestiones con estos filtros.') : cups ? svHbars(r.lista.map(function (x) { return { label: x.nombre, n: x.n, c: onSerie(0) }; }), total, { fmtN: onFmtN, fmtP: onFmtP }) +
      '<p class="on-sta-cups-total"><span>Total</span><b>' + onFmtN(total) + '</b></p>' : _onGesCasosHtml(r, g.o.numero);
  if (!g.irA || pidiendo) return;
  // Cambió de página: se ve desde el comienzo y el foco sigue en los botones de las páginas.
  var l = Array.prototype.filter.call(res.querySelectorAll('[data-on-stapag]'), function (x) { return !x.hasAttribute('disabled'); });
  var b = l.filter(function (x) { return x.dataset.onStapag === g.irA; })[0] || l[0];
  g.irA = null; document.getElementById('on-sta-dlg').scrollTop = 0;
  if (b) b.focus({ preventScroll: true });
}
// Un caso por grupo, con su número en la primera columna. Al cliente el servidor le manda otro caso: sin CUPS, sin entidad y sin asesora, con
// el servicio (o la especialidad).
function _onGesCasosHtml(r, numero) {
  var ir = function (hacia, t, no) { return '<button type="button" class="on-btn on-btn-sec" data-on-stapag="' + hacia + '"' + (no ? ' disabled' : '') + '>' + t + '</button>'; };
  var corto = r.lista[0].cups === undefined, segunda = !corto ? 'Asesor' : numero === 'N.º de registro' ? 'Especialidad' : 'Servicio', cols = [numero, 'Fecha', segunda, 'Codificación', 'Observación'];
  var td = function (i, html, mas) { return '<td data-l="' + cols[i] + '"' + (mas || '') + '>' + html + '</td>'; };
  return '<table class="on-sta-ges on-ges' + (corto ? ' on-ges--corta' : '') + '"><thead><tr>' + cols.map(function (c) { return '<th scope="col">' + c + '</th>'; }).join('') + '</tr></thead>' + r.lista.map(function (c, i) {
    var varias = c.gestiones.length > 1;
    return '<tbody>' + (corto ? '' : '<tr><th colspan="5" scope="rowgroup">' + onFmtN(r.desde + i + 1) + '. ' + _onEsc(c.cups) + '<small>' + _onEsc(c.entidad) + ' · ' + _onStaCuantas(c.gestiones.length, 'gestión', 'gestiones') + '</small></th></tr>') + c.gestiones.map(function (x, j) {
      return '<tr>' + (j ? '' : td(0, '<span class="on-ges-caso"><b>' + _onEsc(c.numero) + '</b><button type="button" class="on-sta-ver" data-on-gescopiar="' + _onEsc(c.numero) + '" aria-label="Copiar el ' + numero + ' ' + _onEsc(c.numero) + '">Copiar</button></span>', varias ? ' rowspan="' + c.gestiones.length + '"' : '')) +
        td(1, _onStaFecha(x.fecha) + ' ' + _onEsc(x.fecha.slice(11))) + td(2, _onEsc(corto ? c.servicio : x.asesora || 'Sin dato')) + td(3, _onEsc(x.codificacion) + (varias && x.suma ? '<em>Suma en esta cifra</em>' : '')) + td(4, _onEsc(x.observacion || '—')) + '</tr>';
    }).join('') + '</tbody>';
  }).join('') + '</table>' + (JSON.stringify(r.lista).indexOf('•••') === -1 ? '' : '<p class="on-note">Los números que parecen una cédula o un teléfono, y los correos, salen como •••.</p>') +
    (r.paginas > 1 ? '<div class="on-sta-pag" role="group" aria-label="Páginas">' + ir(-1, 'Anterior', r.pagina === 1) + '<span>Página ' + onFmtN(r.pagina) + ' de ' + onFmtN(r.paginas) + '</span>' + ir(1, 'Siguiente', r.pagina === r.paginas) + '</div>' : '');
}
// Copia el número, para buscar ese caso en el módulo. Si el navegador no deja, lo selecciona. El aviso va en la ventana: uno de la página
// quedaría detrás.
function onGesCopiar(b) {
  var g = _onGes, num = b.dataset.onGescopiar, est = document.getElementById('on-sta-dlg-est');
  var decir = function (t, aviso) {
    b.textContent = t; est.textContent = aviso;
    setTimeout(function () { b.textContent = 'Copiar'; if (est.textContent === aviso) est.textContent = g.est; }, 2500);
  };
  var aMano = function () {
    var s = window.getSelection && window.getSelection();
    if (s && s.selectAllChildren) s.selectAllChildren(b.parentElement.querySelector('b'));
    decir('Copiar', 'No se pudo copiar solo: el número ' + num + ' quedó seleccionado para copiarlo.');
  };
  if (!(navigator.clipboard && navigator.clipboard.writeText)) return aMano();
  return navigator.clipboard.writeText(num).then(function () { decir('Copiado', 'Copiado: ' + num); }, aMano);
}

// El interruptor del cliente, en la barra de arriba de cada pestaña: solo al administrador completo (el servidor lo vuelve a exigir).
function onGesInterruptorHtml() {
  var si = _on.tot.hay && _on.tot.hay.clienteVeGestiones;
  return typeof si !== 'boolean' ? '' : '<label class="on-check on-ges-cli"><input type="checkbox" role="switch" data-on-gescli' + (si ? ' checked' : '') + '>El cliente puede abrir «Ver gestiones»</label>';
}
function onGesInterruptor(t) {
  var si = t.checked;
  t.disabled = true;
  return apiRequest('PUT', '/orlant/sta/ver-gestiones-cliente', { abierto: si }).then(function (r) {
    if (_on.tot.hay) _on.tot.hay.clienteVeGestiones = r.abierto;
    showToast(r.abierto ? 'Listo: el cliente puede abrir «Ver gestiones»' : 'Listo: el cliente ya no puede abrir «Ver gestiones»');
  }, function (e) { showToast('No se pudo cambiar: ' + e.message, 'error'); }).then(function () {
    var u = document.querySelector('#on-host [data-on-gescli]'); // entre tanto se pudo volver a pintar
    if (!u || !_on.tot.hay) return;
    u.checked = _on.tot.hay.clienteVeGestiones; u.disabled = false; u.focus();
  });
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
  if (ds.onStaver) { onStaAbrir(ds.onStaver, ds.onStaserv); return true; }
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

if (typeof module !== 'undefined' && module.exports) module.exports = { onStaHtml: onStaHtml, onStaReiniciar: onStaReiniciar, onStaClic: onStaClic, onStaCambio: onStaCambio, onStaPorcion: onStaPorcion, onGesInterruptorHtml: onGesInterruptorHtml };
