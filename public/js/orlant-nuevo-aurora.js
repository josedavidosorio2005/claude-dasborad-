// orlant-nuevo-aurora.js — Clínica Aurora en el tablero nuevo (23/12/2026, docs/plan-aurora-nuevo.md): el componente de sus secciones con datos
// propios (oaCrear) y las dos de la parte 3, Agendas e Inasistencia. Las de la parte 4, en orlant-nuevo-aurora-mas.js.
// Los datos son los de su tablero de siempre (las mismas rutas) y las cuentas también: agendas-usuaria-logic.js y aurora-bases-logic.js.
// Aquí solo cambia el dibujo. Cada sección es un componente con sus propios filtros, que se conserva al ir y volver del menú.
'use strict';

var OA_TOP = 10;
var OA_G1 = [['fechaSolicitud', 'Fecha de registro'], ['fechaCita', 'Fecha de cita']];
var OA_G2 = [['usuario', 'Usuario que registra'], ['especialidad', 'Especialidad'], ['prof', 'Profesional']];
// Los filtros de lista, en el orden del tablero de siempre: [campo, nombre, la opción sin filtro].
var OA_LISTAS = [['entidad', 'Entidad', 'Todas'], ['usuario', 'Usuario que registra', 'Todos'], ['especialidad', 'Especialidad', 'Todas'], ['prof', 'Profesional', 'Todos'], ['sede', 'Sede', 'Todas']];
var OA_FECHAS = [['registroDesde', 'Registro desde'], ['registroHasta', 'Registro hasta'], ['citaDesde', 'Cita desde'], ['citaHasta', 'Cita hasta']];
// Cada base con su color y su figura: no se distinguen solo por el color.
var OA_FORMAS = { citas: 'cuadro', cancelaciones: 'triangulo', inasistencias: 'rombo' };
function _oaColor(base) { return onSerie({ citas: 0, cancelaciones: 3, inasistencias: 4 }[base]); }

function _oaFiltro() { return { meses: [], entidad: '', usuario: '', especialidad: '', prof: '', sede: '', registroDesde: '', registroHasta: '', citaDesde: '', citaHasta: '' }; }
// Las agendas usan solo lo cargado con las tres bases, como siempre (auFiltrarAgendas).
function _oaFilas(tipo, filas) { return tipo === 'agbases' ? filas.filter(function (r) { return r.base; }) : filas; }
function _oaMeses(s) { var T = OA_TIPOS[s.tipo]; return T.meses ? T.meses(s.filas) : abMesesConDatos(s.filas, []); } // los que tienen datos
function _oaMesesTxt(l) { return !l.length ? 'Todos los meses' : l.map(onMesTxt).join(', '); }
function _oaFiltrar(s) { return auFiltrarAgendas(s.filas, Object.assign({}, s.f, { bases: s.base ? [s.base] : null })); }

// ── Filtros ── La página depende solo de las opciones; lo elegido lo pone el componente (no se pierde lo que se escribe en una fecha).
function _oaMesDd(s) {
  return '<div class="on-campo"><span>Mes</span><details class="on-dd" data-on-dd="oa-' + s.tipo + '"><summary><span data-oa-meses></span>' + ON_DD_FLECHA + '</summary><div class="on-dd-menu" role="group" aria-label="Meses de ' + ON_PROPIAS[s.tipo].nombre + '">' +
    '<label class="on-check on-check-todas"><input type="checkbox" data-oa-mes="__todos"> Todos los meses</label><div class="on-dd-sep"></div>' +
    _oaMeses(s).map(function (m) { return '<label class="on-check"><input type="checkbox" data-oa-mes="' + _onEsc(m) + '"> ' + _onEsc(onMesTxt(m)) + '</label>'; }).join('') + '</div></details></div>';
}
var _OA_LIMPIAR = '<div class="on-campo"><button type="button" class="on-limpiar" data-oa-accion="limpiar">Limpiar</button></div>';
// Las opciones: las del mes y la base elegidos, sin contar los demás filtros. Lo elegido que ya no está entre ellas se quita (como siempre).
function _oaParaOpciones(s) { return auFiltrarAgendas(s.filas, { meses: s.f.meses, bases: s.base ? [s.base] : null }); }
function oaQuitarAusentes(s) {
  var hay = _oaParaOpciones(s);
  OA_LISTAS.forEach(function (x) { if (s.f[x[0]] && auOpcionesAgendas(hay, x[0]).indexOf(s.f[x[0]]) === -1) s.f[x[0]] = ''; });
}
function oaFiltrosHtml(s) {
  if (s.tipo !== 'agbases') return '<div class="on-card on-filtros on-filtros--agd' + (OA_TIPOS[s.tipo].filtros ? ' on-filtros--om' : '') + '" role="group" aria-label="Filtros de ' + ON_PROPIAS[s.tipo].nombre + '">' + _oaMesDd(s) + (OA_TIPOS[s.tipo].filtros ? OA_TIPOS[s.tipo].filtros(s) : '') + _OA_LIMPIAR + '</div>'; // las demás, el mes y, en MOBILIZE, los suyos
  var hay = _oaParaOpciones(s);
  return '<div class="on-card on-filtros on-filtros--tot on-filtros--oa" role="group" aria-label="Filtros de Agendas">' + _oaMesDd(s) +
    OA_LISTAS.map(function (x) {
      return '<label class="on-campo"><span>' + x[1] + '</span><select data-oa-f="' + x[0] + '"><option value="">' + x[2] + '</option>' +
        auOpcionesAgendas(hay, x[0]).map(function (v) { return '<option value="' + _onEsc(v) + '">' + _onEsc(v) + '</option>'; }).join('') + '</select></label>';
    }).join('') +
    OA_FECHAS.map(function (x) { return '<label class="on-campo"><span>' + x[1] + '</span><input type="date" data-oa-f="' + x[0] + '"></label>'; }).join('') + _OA_LIMPIAR + '</div>';
}

// ── Agendas ──
// Con «Todas» y más de una base, el total va primero y es el único con sus cifras escritas; las demás salen al pasar el mouse.
function _oaSeries(series, total, conTotal) {
  var l = series.map(function (x) { return { n: x.etiqueta, v: x.data, c: _oaColor(x.base), forma: OA_FORMAS[x.base], cifras: !conTotal }; });
  return conTotal ? [{ n: 'Total', v: total, c: 'var(--c-text)', forma: 'circulo', cifras: true, ancho: 3.4 }].concat(l) : l;
}
function _oaPorMesHtml(s, filas) {
  var S = auSerieMensual(filas, s.g1), series = _oaSeries(S.series, S.total, !s.base && S.series.length > 1);
  var sin = Object.keys(S.sinFecha).filter(function (b) { return S.sinFecha[b] > 0; });
  var nota = s.g1 === 'fechaSolicitud' && sin.length ? '<p class="on-note">' + _onEsc(sin.map(auEtiquetaBase).join(' y ')) + ' no ' + (sin.length > 1 ? 'traen' : 'trae') + ' fecha de registro: esas citas no suman en esta gráfica.</p>' : '';
  return '<div class="on-card on-chart-card"><div class="on-cardh"><h3>Agendas por mes</h3> <small>Citas por ' + (s.g1 === 'fechaCita' ? 'fecha de cita' : 'fecha de registro') + '</small>' +
    onSeg('data-oa-g1', OA_G1, s.g1, 'Agendas por mes según', 'on-seg-v') + '</div>' +
    (S.meses.length ? svLineas(S.meses, series, { fmt: onFmtN, etq: _onEtqMes, h: 340, titulo: 'Agendas por mes' }) : _onVacio('Sin citas con fecha para esta vista.')) + nota + '</div>';
}
// «Ver más (N)» de una lista larga: abre con las 10 primeras.
function _oaMasHtml(cantidad, mas) {
  return cantidad <= OA_TOP ? '' : '<div class="on-oa-mas"><button type="button" class="on-btn on-btn-sec" data-oa-accion="mas" aria-expanded="' + !!mas + '">' + (mas ? 'Ver menos' : 'Ver más (' + cantidad + ')') + '</button></div>';
}
function _oaRankingHtml(s, filas) {
  var R = auRanking(filas, s.g2, s.mas ? null : OA_TOP), que = AU_DIMENSIONES[s.g2].toLowerCase(), top = R.items.length ? R.items[0].total : 1;
  var bases = AU_TIPOS_BASE.filter(function (b) { return R.items.some(function (x) { return x.porBase[b.id]; }); });
  var fila = function (x) {
    var de = bases.filter(function (b) { return x.porBase[b.id]; }), det = de.map(function (b) { return b.etiqueta + ': ' + onFmtN(x.porBase[b.id]); });
    return '<li class="on-hb-row" data-tip="' + _onEsc('<b>' + _onEsc(x.valor) + '</b><br>' + det.join('<br>')) + '"><div class="on-hb-l"><span>' + _onEsc(x.valor) + '<span class="sr-only"> · ' + _onEsc(det.join(' · ')) + '</span></span></div>' +
      '<div class="on-hb-bar on-hb-partes" aria-hidden="true">' + de.map(function (b) { return '<i style="width:' + (x.porBase[b.id] / top * 100).toFixed(2) + '%;background:' + _oaColor(b.id) + '"></i>'; }).join('') + '</div><div class="on-hb-n">' + onFmtN(x.total) + '</div></li>';
  };
  return '<div class="on-card on-chart-card"><div class="on-cardh"><h3>Agendas por ' + que + '</h3> <small>Citas, de mayor a menor</small>' + onSeg('data-oa-g2', OA_G2, s.g2, 'Agendas según', 'on-seg-v') + '</div>' +
    (R.items.length ? '<ul class="on-hb on-hb--oa">' + R.items.map(fila).join('') + '</ul>' + svLeyenda(bases.map(function (b) { return { t: b.etiqueta, c: _oaColor(b.id) }; })) : _onVacio('Sin datos de ' + que + ' con estos filtros.')) +
    _oaMasHtml(R.cantidad, s.mas) + '</div>';
}
function oaAgendasHtml(s) {
  var filas = _oaFiltrar(s);
  return '<div class="on-oa-base"><span>Base</span>' + onSeg('data-oa-base', [['', 'Todas']].concat(AU_TIPOS_BASE.map(function (b) { return [b.id, b.etiqueta]; })), s.base, 'Base') + '</div>' +
    (filas.length ? _oaPorMesHtml(s, filas) + _oaRankingHtml(s, filas) : '<div class="on-card on-empty">Sin agendas con estos filtros.</div>');
}

// El mes de lo que se ve de un solo mes. `attr`: el atributo con el que se reconoce la lista.
function _oaMesHtml(attr, meses, actual, etiqueta) {
  return '<label class="on-oa-mes"><span>' + etiqueta + '</span><select ' + attr + '>' + meses.map(function (m) { return '<option value="' + _onEsc(m) + '"' + (m === actual ? ' selected' : '') + '>' + _onEsc(onMesTxt(m)) + '</option>'; }).join('') + '</select></label>';
}

// ── Inasistencia ──
var _OA_NOTA_INA = '<p class="on-note">% de inasistencia = citas con estado «No asistió» ÷ total de citas.</p>';
function oaInasistenciaHtml(s) {
  var S = inaPorMes(s.filas, s.f.meses), meses = S.map(function (x) { return x.mes; }), prom = abPromedio(S.map(function (x) { return x.pct; }));
  if (!S.length) return '<div class="on-card on-empty">Sin citas para los meses elegidos.</div>';
  if (meses.indexOf(s.mesEsp) === -1) s.mesEsp = meses[meses.length - 1]; // el último de los elegidos, como siempre
  var E = inaPorEspecialidad(s.filas, [s.mesEsp]);
  var tip = function (nombre, x) { return '<b>' + svEsc(nombre) + '</b><br>% inasistencia: <b>' + abPct(x.pct) + '</b><br>No asistió: ' + onFmtN(x.noAsistio) + ' de ' + onFmtN(x.total) + ' citas'; };
  return '<div class="on-card on-chart-card"><div class="on-cardh"><h3>Inasistencia por mes</h3> <small>' + _onEsc(_oaMesesTxt(s.f.meses)) + ' · promedio de los meses: <b>' + abPct(prom) + '</b></small></div>' +
      svLineaPeriodo(S.map(function (x) { return { k: x.mes, v: x.pct, x: x }; }), { c: onSerie(0), avg: S.length > 1 ? prom : null, lbl: _onEtqMes, h: 320, titulo: 'Porcentaje de inasistencia por mes', tip: function (p) { return tip(onMesTxt(p.k), p.x); } }) + _OA_NOTA_INA + '</div>' +
    '<div class="on-card on-chart-card"><div class="on-cardh"><h3>Inasistencia por especialidad</h3> <small>' + E.length + (E.length === 1 ? ' especialidad' : ' especialidades, de mayor a menor') + ' · «No asistió» / total de citas</small>' +
      _oaMesHtml('data-oa-mesesp', meses, s.mesEsp, 'Mes') + '</div>' +
      svInaBars(E.map(function (x) { return { label: x.especialidad, v: x.pct, ina: x.noAsistio, prog: x.total, c: onSerie(0) }; }), { fmtP1: onFmtP, fmtN: onFmtN }) + _OA_NOTA_INA + '</div>';
}

// ── Las secciones ── De cada una:
//   estado()        lo que recuerda, además de sus filas y sus filtros
//   cuerpo(s)       su HTML
//   clic(s, datos) y cambio(s, control)  lo que hacen sus botones y sus listas -> el control donde queda el foco (se vuelve a pintar), o
//                   true si ya se encargó de todo
//   y, si hace falta: pedir(campana) (si no es una sola lista de filas), hay(filas), meses(filas), filtros(s) (al lado del mes), limpiar(s), listo(s)
//   (¿ya se puede exportar?) y despues(s, el), que corre al terminar de pintar (orlant-nuevo-aurora-mas.js, Tipificación)
var OA_TIPOS = {
  agbases: {
    estado: function () { return { base: '', g1: 'fechaCita', g2: 'usuario', mas: false }; },
    cuerpo: oaAgendasHtml,
    limpiar: function (s) { s.base = ''; },
    clic: function (s, d) {
      if (d.oaBase !== undefined) { s.base = d.oaBase; return _onSel('data-oa-base', s.base); }
      if (d.oaG1) { s.g1 = d.oaG1; return _onSel('data-oa-g1', s.g1); }
      if (d.oaG2) { s.g2 = d.oaG2; s.mas = false; return _onSel('data-oa-g2', s.g2); }
    },
  },
  inaesp: {
    estado: function () { return { mesEsp: '' }; },
    cuerpo: oaInasistenciaHtml,
    cambio: function (s, t) { if (t.dataset.oaMesesp !== undefined) { s.mesEsp = t.value; return '[data-oa-mesesp]'; } },
  },
};

// ── El componente ── s.filas: null mientras llegan los datos.
function oaCrear(tipo) {
  var F = ON_PROPIAS[tipo], T = OA_TIPOS[tipo], el = document.createElement('div'), filtros = '';
  var s = Object.assign({ tipo: tipo, filas: null, error: null, f: _oaFiltro() }, T.estado());
  el.className = 'on-totales on-oa';
  el.innerHTML = '<div class="on-tot-filtros"></div><div class="on-tot-cuerpo" tabindex="-1"></div>';
  var parte = function (c) { return el.querySelector(c); };

  function pedir() {
    s.error = null; s.filas = null;
    pintar();
    var c = onCampanaActual(), llega = T.pedir ? T.pedir(c) : apiRequest('GET', F.ruta + '?campana=' + encodeURIComponent(c)).then(function (r) { return _oaFilas(tipo, (Array.isArray(r) ? r : r && r.filas) || []); });
    return llega.then(function (filas) { s.filas = filas; }, function (e) { s.error = e; }).then(function () { if (el.isConnected) pintar(); });
  }
  function ponerFiltros() {
    if (tipo === 'agbases') oaQuitarAusentes(s);
    var html = oaFiltrosHtml(s), dd = parte('details.on-dd'), abierto = !!dd && dd.open;
    if (html !== filtros) { // con el foco adentro (se eligió un mes o un filtro que cambia la lista de otro), sigue abierto y en la misma casilla
      var act = document.activeElement, de = act && el.contains(act) ? ['data-oa-mes', 'data-oa-f'].filter(function (a) { return act.getAttribute(a); })[0] : '', m = de && act.getAttribute(de);
      parte('.on-tot-filtros').innerHTML = html; filtros = html;
      parte('details.on-dd').open = abierto;
      if (m) { var c = parte(_onSel(de, m)); if (c) c.focus(); }
    }
    Array.prototype.forEach.call(el.querySelectorAll('[data-oa-f]'), function (x) { var v = s.f[x.getAttribute('data-oa-f')]; if (x.value !== v) x.value = v; });
    Array.prototype.forEach.call(el.querySelectorAll('[data-oa-mes]'), function (x) { var k = x.getAttribute('data-oa-mes'); x.checked = k === '__todos' ? !s.f.meses.length : s.f.meses.indexOf(k) !== -1; });
    parte('[data-oa-meses]').textContent = !s.f.meses.length ? 'Todos' : s.f.meses.length === 1 ? onMesTxt(s.f.meses[0]) : s.f.meses.length + ' meses';
  }
  function pintar() {
    var cuerpo = parte('.on-tot-cuerpo');
    if (s.error) cuerpo.innerHTML = '<div class="on-vacio" role="alert"><p>No se pudo cargar ' + F.nombre + ': ' + _onEsc(s.error.message) + '</p><button type="button" class="on-btn" data-oa-accion="reintentar">Intentar de nuevo</button></div>';
    else if (!s.filas) cuerpo.innerHTML = '<div class="loading-state" role="status" aria-live="polite"><span class="spinner" aria-hidden="true"></span>Cargando ' + F.nombre + '…</div>';
    else if (!(T.hay ? T.hay(s.filas) : s.filas.length)) cuerpo.innerHTML = '<div class="on-card on-empty on-sin-base" role="status"><h3>Aún no hay base cargada</h3><p>' + F.vacia + '</p></div>';
    else {
      ponerFiltros();
      cuerpo.innerHTML = T.cuerpo(s);
      if (T.despues) T.despues(s, el);
    }
    ocPonerVerDatos(el);
  }
  function volverA(sel) { pintar(); (parte(sel) || parte('.on-tot-cuerpo')).focus(); }
  function hecho(r) { if (typeof r === 'string') volverA(r); return !!r; }

  el.addEventListener('click', function (ev) {
    var b = ev.target.closest('button'), d = b ? b.dataset : {};
    if (d.oaAccion === 'mas') { s.mas = !s.mas; volverA('[data-oa-accion="mas"]'); }
    else if (d.oaAccion === 'limpiar') { s.f = _oaFiltro(); if (T.limpiar) T.limpiar(s); pintar(); }
    else if (d.oaAccion === 'reintentar') pedir();
    else if (d.ocMes) { s.f.meses = [d.ocMes]; volverA('.on-dd>summary'); }
    else if (b && T.clic) hecho(T.clic(s, d, el));
  });
  el.addEventListener('change', function (ev) {
    var t = ev.target, k = t.dataset.oaF, m = t.dataset.oaMes;
    if (T.cambio && hecho(T.cambio(s, t, el))) return;
    if (m) {
      var l = s.f.meses, i = l.indexOf(m);
      if (m === '__todos') l = []; else if (i === -1) l = l.concat(m).sort(); else l = l.filter(function (x) { return x !== m; });
      s.f.meses = l;
      return pintar();
    }
    if (!k || (t.type === 'date' && t.value && t.value < '2000')) return; // el año a medio escribir (0002, 0020…)
    s.f[k] = t.value;
    pintar();
  });
  return { el: el, estado: s, mostrar: function () { if (s.filas || s.error) pintar(); else pedir(); } };
}
// Después de cargar datos: se vuelven a pedir, con los mismos filtros.
function oaRenovar(s) { s.filas = null; s.error = null; if (s.c) Object.keys(s.c).forEach(function (k) { s.c[k].url = ''; }); }
// El componente va a su sitio después de cada pintada del tablero.
function oaHuecoHtml() { return '<div id="on-oa"></div>'; }
function oaEnganchar(tipo) {
  var cont = document.getElementById('on-oa'); if (!cont) return;
  var app = _on.propias[tipo] = _on.propias[tipo] || oaCrear(tipo);
  cont.appendChild(app.el);
  app.mostrar();
}

if (typeof module !== 'undefined' && module.exports) module.exports = { OA_TIPOS: OA_TIPOS, oaCrear: oaCrear, oaAgendasHtml: oaAgendasHtml, oaInasistenciaHtml: oaInasistenciaHtml, oaFiltrosHtml: oaFiltrosHtml };
