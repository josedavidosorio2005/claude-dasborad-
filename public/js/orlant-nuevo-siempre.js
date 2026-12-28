// orlant-nuevo-siempre.js — Clínica Aurora en el tablero nuevo, parte 2 (23/12/2026, docs/plan-aurora-nuevo.md): lo que su tablero de siempre
// tiene y el motor no. Los tiempos de respuesta de WhatsApp por rangos (whatsapp-tiempos.js) y la salida por mes (salida.js), con las mismas
// cuentas: aquí solo cambia el dibujo. Los clics y los filtros son los del tablero (orlant-nuevo.js).
'use strict';

function _onTabla(clase, cab, filas, pie) {
  var fila = function (f) { return '<tr' + (f.sel ? ' class="on-fila-sel"' : '') + '><th scope="row">' + _onEsc(f.t) + '</th>' + f.v.map(function (v, i) { return '<td data-l="' + _onEsc(cab[i + 1]) + '">' + v + '</td>'; }).join('') + '</tr>'; };
  return '<div class="on-tabla-wrap"><table class="on-tabla on-per-tabla ' + clase + '"><thead><tr>' + cab.map(function (c) { return '<th scope="col">' + _onEsc(c) + '</th>'; }).join('') + '</tr></thead><tbody>' + filas.map(fila).join('') + '</tbody>' +
    (pie && pie.length ? '<tfoot>' + pie.map(fila).join('') + '</tfoot>' : '') + '</table></div>';
}

// ── Tiempo de respuesta de WhatsApp ── Cinco rangos: menos de 3, 5, 8 y 10 minutos, y el resto (WPP_TIEMPOS_RANGOS).
function _onRangosNombres() {
  var l = typeof WPP_TIEMPOS_RANGOS !== 'undefined' ? WPP_TIEMPOS_RANGOS : require('./whatsapp-tiempos-logic.js').WPP_TIEMPOS_RANGOS;
  return l.map(function (r) { return r.label; });
}
function onRangosHtml() {
  var f = _on.f, wrg = _on.datos.wrg, nombres = _onRangosNombres(), T = onRangos(wrg, f)[0];
  var cab = '<div class="on-card on-rangos"><div class="on-cardh"><h3>Tiempo de respuesta por rangos</h3> <small>' + _onEsc(_onPeriodoTxt() + ' · ' + _onLineasTxt()) + '</small></div>';
  if (!T || !T.n) return cab + _onVacio('Sin conversaciones con tiempo de respuesta para la cola o el periodo elegido.') + '</div>';
  var pct = function (n, total) { return onFmtP(total ? Math.round(n / total * 1000) / 10 : 0); };
  var celda = function (g) { return g.r.map(function (n) { return onFmtN(n) + ' <span class="on-pct">(' + pct(n, g.n) + ')</span>'; }).concat(['<b>' + onFmtN(g.n) + '</b>']); };
  var meses = onRangos(wrg, f, 'mes'), colas = onRangos(wrg, f, 'cola');
  // «Total del mes» suma un solo mes; con varios, el de cada uno y el de todos (como la tabla de siempre).
  var entero = !f.dia && !f.desde && !f.hasta, uno = entero ? 'Total del mes' : 'Total del periodo';
  var pie = meses.length < 2 ? [] : meses.map(function (m) { return { t: uno + ' · ' + onMesTxt(m.k), v: [onFmtN(m.n), pct(m.n, T.n)] }; });
  pie.push({ t: meses.length < 2 ? uno : 'Total de los ' + meses.length + ' meses', v: [onFmtN(T.n), pct(T.n, T.n)] });
  var bloque = function (titulo, cuerpo) { return '<h4 class="on-rangos-t">' + _onEsc(titulo) + '</h4>' + cuerpo; };
  return cab +
    svCifras([[pct(T.r[0], T.n), '% contestado en 0 a 3 minutos'], [onFmtN(T.n), 'Conversaciones contestadas']]) +
    svHbars(nombres.map(function (n, i) { return { label: n, n: T.r[i], c: onSerie(0) }; }), T.n, { fmtN: onFmtN, fmtP: function (p) { return onFmtP(Math.round(p * 10) / 10); }, linea: true }) +
    bloque('Por rango', _onTabla('on-rg-3', ['Tiempo de respuesta', 'Conversaciones', '%'], nombres.map(function (n, i) { return { t: n, v: [onFmtN(T.r[i]), pct(T.r[i], T.n)] }; }), pie)) +
    bloque('Por cola', _onTabla('on-rg-7', ['Cola'].concat(nombres, 'Total'), colas.map(function (g) { return { t: onNombreCola(g.k), v: celda(g) }; }))) +
    bloque('Por mes', _onTabla('on-rg-7', ['Mes'].concat(nombres, 'Total'), meses.map(function (g) { return { t: onMesTxt(g.k), v: celda(g) }; }))) +
    '</div>';
}

// ── Salida por mes ── Los dos canales juntos, como su pestaña «Llamadas y WhatsApp de salida». Las tarjetas suman los meses elegidos; las
// gráficas y la tabla traen todos los meses del año, para poder comparar, con los elegidos resaltados. En Clínica Aurora (28/12/2026), con varios
// meses elegidos traen solo esos, como en su tablero de siempre; con uno solo sigue el año completo.
var ON_SAL_FUENTE = { cdr: 'CDR', archivo: 'Archivo mensual' };
function _onVarTxt(p) {
  var s = variacionSentido(p);
  return s ? { t: (s === 'sube' ? '▲ ' : s === 'baja' ? '▼ ' : '') + variacionTexto(p), cls: s === 'sube' ? 'on-sv-ok-t' : s === 'baja' ? 'on-sv-mal-t' : '' } : null;
}
// Los meses que se ven en las gráficas, la tabla y el Excel, y cómo se llaman.
function _onSalSolo() { return !!onFicha().filtrosDeSiempre && _on.f.meses.length > 1; }
function onSalMeses() {
  var f = _on.f, anio = onAnioElegido(f);
  return (_on.datos.salm || []).filter(function (r) { return (!anio || r[0].slice(0, 4) === anio) && (!_onSalSolo() || f.meses.indexOf(r[0]) !== -1); });
}
function onSalMesesTxt() {
  var f = _on.f, anio = onAnioElegido(f), de = anio ? 'Meses de ' + anio : 'Todos los meses';
  return _onSalSolo() ? f.meses.slice().sort().map(onMesTxt).join(', ') : de;
}
function onSalMesHtml() {
  var f = _on.f, anio = onAnioElegido(f), hay = onFicha().filtrosDeSiempre ? _on.datos.salm || [] : onSalMeses(), todos = onSalMeses(), de = onSalMesesTxt();
  if (onFicha().filtrosDeSiempre && f.meses.length === 1) de += ' · ' + onMesTxt(f.meses[0]) + ' resaltado';
  if (!todos.length) return '<div class="on-card on-empty">Todavía no hay llamadas ni WhatsApp de salida de ' + _onEsc(onFicha().nombre) + '.</div>';
  var elegido = function (m) { return !f.meses.length || f.meses.indexOf(m) !== -1; };
  var del = todos.filter(function (r) { return elegido(r[0]); }), per = f.meses.length ? del.map(function (r) { return onMesTxt(r[0]); }).join(', ') : 'Todos los meses' + (anio ? ' de ' + anio : '');
  var suma = function (i) { return del.reduce(function (t, r) { return t + r[i]; }, 0); };
  var canales = [{ n: 'Llamadas de salida', i: 1, c: onSerie(0) }, { n: 'WhatsApp de salida', i: 3, c: onSerie(0) }];
  var meses = todos.map(function (r) { return r[0]; });
  return onFiltrosHtml() + ocParcialHtml(gdRotuloParcialMeses(f.meses.length ? del.map(function (r) { return r[0]; }) : meses, gdHoyLocal(), onMesTxt)) +
    '<div class="on-kpis on-kpis--dos">' + canales.map(function (x) { return '<div class="on-card on-kpi"><span class="on-kpi-val">' + onFmtN(suma(x.i)) + '</span><span class="on-kpi-lbl">' + x.n + '</span><span class="on-kpi-hint">' + _onEsc(per) + '</span>' + ocVariacionHtml(ocSalida(x.i)) + '</div>'; }).join('') + '</div>' +
    canales.map(function (x) {
      // En Clínica Aurora la variación sale siempre del mes anterior, aunque no esté elegido o sea de otro año.
      var con = hay.map(function (r) { return r[0]; }), vari = variacionMesAMes(hay.map(function (r) { return r[x.i]; }), con), v = {};
      con.forEach(function (m, j) { v[m] = _onVarTxt(vari[j]); });
      return '<div class="on-card on-chart-card"><div class="on-cardh"><h3>' + x.n + ' por mes</h3> <small>' + _onEsc(de) + '</small></div>' +
        svLineaPeriodo(todos.map(function (r) { return { k: r[0], v: r[x.i] }; }), { c: x.c, avg: null, fmt: onFmtN, lbl: _onEtqMes, h: 300, titulo: x.n + ' por mes', sel: f.meses, debajo: function (p) { return v[p.k]; },
          tip: function (p) { var j = con.indexOf(p.k); return '<b>' + svEsc(onMesTxt(p.k)) + '</b><br>' + x.n + ': <b>' + onFmtN(p.v) + '</b>' + (v[p.k] ? '<br>Variación contra ' + svEsc(onMesTxt(con[j - 1]).toLowerCase()) + ': ' + svEsc(variacionTexto(vari[j])) : ''); } }) +
        '<p class="on-note">▲ ▼ = variación frente al mes anterior (no es un porcentaje del total).</p></div>';
    }).join('') +
    '<div class="on-card"><div class="on-cardh"><h3>Salida por mes</h3> <small>' + _onEsc(de) + ', con la fuente de cada cifra</small></div>' +
    _onTabla('on-rg-5', ['Mes', 'Llamadas de salida', 'Fuente de llamadas', 'WhatsApp de salida', 'Fuente de WhatsApp'], todos.map(function (r) {
      return { t: onMesTxt(r[0]), sel: f.meses.length > 0 && elegido(r[0]), v: [onFmtN(r[1]), ON_SAL_FUENTE[r[2]] || '—', onFmtN(r[3]), ON_SAL_FUENTE[r[4]] || '—'] };
    })) + '</div>';
}

// ── Escribir una fecha con el teclado ── La casilla cambia de valor con cada cifra, y volver a pintar en medio borra lo que se está escribiendo. En
// Clínica Aurora (28/12/2026) se espera un segundo sin teclas; con el calendario la fecha se aplica al instante. Vale en todas sus secciones.
var ON_ESPERA_FECHA = 1000;
function onFechasEscritas(host) {
  var tecla = 0, escritas = [], espera = null, lista = false;
  var aplicar = function () {
    var id = (document.activeElement || {}).id, l = escritas;
    escritas = [];
    l.forEach(function (x) {
      var t = x.t.isConnected ? x.t : x.t.id ? document.getElementById(x.t.id) : null; // se pintó otra vez: la casilla nueva
      if (!t) return;
      t.value = x.v; lista = true;
      try { t.dispatchEvent(new Event('change', { bubbles: true })); } finally { lista = false; }
    });
    if (id) _onFocoDe('#' + id); // si ya pasó a otra casilla, el foco sigue ahí
  };
  host.addEventListener('keydown', function (ev) {
    if (!ev.target || ev.target.type !== 'date') return;
    tecla = Date.now();
    if (escritas.length) { clearTimeout(espera); espera = setTimeout(aplicar, ON_ESPERA_FECHA); }
  }, true);
  host.addEventListener('change', function (ev) {
    var t = ev.target;
    if (lista || !t || t.type !== 'date' || !onFicha().filtrosDeSiempre || Date.now() - tecla > ON_ESPERA_FECHA) return;
    ev.stopPropagation();
    escritas = escritas.filter(function (x) { return x.t !== t; }).concat([{ t: t, v: t.value }]);
    clearTimeout(espera); espera = setTimeout(aplicar, ON_ESPERA_FECHA);
  }, true);
}

if (typeof module !== 'undefined' && module.exports) module.exports = { onFechasEscritas: onFechasEscritas, onRangosHtml: onRangosHtml, onSalMesHtml: onSalMesHtml, onSalMeses: onSalMeses, onSalMesesTxt: onSalMesesTxt };
