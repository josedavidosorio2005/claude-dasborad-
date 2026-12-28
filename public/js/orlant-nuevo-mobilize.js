// orlant-nuevo-mobilize.js — MOBILIZE en el tablero nuevo, parte 1 (24/12/2026, docs/plan-mobilize-nuevo.md): lo que su tablero de siempre tiene y el
// motor no, la Eficacia y la Solución en primer contacto (One & Done). Las cuentas y las notas son las de siempre (eficacia.js, encuesta-logic.js y
// encuesta.js); aquí solo cambia el dibujo. Sus conteos llegan por día en /datos (`ef` y `fcr`), así responden a Año, Mes, Día, Desde y Hasta sin
// pedir nada. Ninguna de las dos cambia con la línea, como hoy (docs/pendientes.md, fila 26): se dice en la tarjeta y al abrirla.
'use strict';

// Los conteos de `filas` ([día, …]) que pasan los filtros de fecha, sumados por mes. sinMes: todos los del año, para comparar.
function _omPorMes(filas, f, sinMes) {
  var por = {}, g = sinMes ? Object.assign({}, f, { meses: [] }) : f;
  (filas || []).forEach(function (r) {
    if (!onFechaOk(r[0], g)) return;
    var k = r[0].slice(0, 7), t = por[k] || (por[k] = r.slice(1).map(function () { return 0; }));
    r.slice(1).forEach(function (n, i) { t[i] += n; });
  });
  return por;
}
// Con la forma de las rutas de siempre: un objeto por mes.
function omEficacia(d, f, sinMes) {
  var por = _omPorMes(d.ef, f, sinMes);
  return Object.keys(por).sort().map(function (m) { return Object.assign({ periodo: m }, eficaciaSumarMeses([{ contestadas: por[m][0], positivas: por[m][1] }])); });
}
function omFcr(d, f, sinMes) {
  var por = _omPorMes(d.fcr, f, sinMes), base = onFicha().fcrBase;
  return Object.keys(por).sort().map(function (m) {
    var x = por[m], r = encuestaFcr(x[3], x[0], x[1], base, x[2]);
    return { periodo: m, base: base, total: x[0], respondieron: x[1], empezaron: x[2], si: x[3], den: r.den, pct: r.pct };
  });
}
// Los meses del año que tienen algo en cualquiera de las tres bases (un mes sin encuestas también se nombra) y, de ellos, los elegidos.
function _omMeses(d, f) {
  var g = Object.assign({}, f, { meses: [] }), con = {};
  [(d.call || []).map(function (r) { return r.d; }), (d.ef || []).map(function (r) { return r[0]; }), (d.fcr || []).map(function (r) { return r[0]; })].forEach(function (l) {
    l.forEach(function (x) { if (onFechaOk(x, g)) con[x.slice(0, 7)] = 1; });
  });
  return Object.keys(con).sort();
}
function _omElegidos(meses, f) { return f.meses.length ? meses.filter(function (m) { return f.meses.indexOf(m) !== -1; }) : meses; }

// Las dos tarjetas. Se abren aunque el periodo no tenga dato: sus barras traen los demás meses del año.
var OM_LINEAS = 'Todas las líneas';
function omTarjetas() {
  var d = _on.datos, f = _on.f, E = eficaciaSumarMeses(omEficacia(d, f)), F = omFcr(d, f), S = encuestaFcrTarjetaMeses(F, F.map(function (m) { return m.periodo; }));
  var aviso = f.lineas.length === _on.skills.length ? '' : OM_LINEAS; // con una línea elegida, dice que esta cifra no es de esa línea
  return [
    { k: 'ef', v: E.contestadas ? onFmtP(E.pct) : '—', n: 'Eficacia', s: E.contestadas ? '' : 'Sin CDR de llamadas en el periodo', aviso: aviso, t: 'Llamadas contestadas de ingreso con un código positivo. No cambia con la línea' },
    { k: 'fcr', v: S.sinEncuestas ? '—' : onFmtP(S.pct), n: ENCUESTA_FCR_TITULO, s: S.sinEncuestas ? 'Sin encuestas en el periodo' : '', aviso: aviso, t: 'Encuestas con «Sí» en la pregunta 3. No cambia con la línea' },
  ];
}

// Al abrirlas: las cifras del periodo elegido y una barra por mes del año, con los elegidos llenos.
function _omBarras(meses, elegidos, punto, nombre) {
  return svBarrasPct(meses.map(function (m) { return Object.assign({ k: m, sel: elegidos.indexOf(m) !== -1 }, punto(m)); }), { c: onSerie(0), ct: _onTxtSerie(0), etq: _onEtqMes, titulo: nombre + ' por mes' });
}
function _omLeyenda(nombre, meses, elegidos) {
  return svLeyenda(elegidos.length === meses.length ? [{ t: nombre, c: onSerie(0) }] : [{ t: elegidos.length === 1 ? 'Mes elegido' : 'Meses elegidos', c: onSerie(0) }, { t: 'Otros meses' + (onAnioElegido(_on.f) ? ' del año' : ''), cls: 'on-ley-otros' }]);
}
function _omTip(m, nombre, valor, filas) {
  return '<b>' + svEsc(onMesTxt(m)) + '</b><br><span style="color:' + onSerie(0) + '">●</span> ' + nombre + ': <b>' + svEsc(valor) + '</b>' + filas.map(function (x) { return '<br>' + x[0] + ': ' + onFmtN(x[1]); }).join('');
}
function _omVistaEficacia() {
  var d = _on.datos, f = _on.f, meses = _omMeses(d, f), eleg = _omElegidos(meses, f), E = eficaciaSumarMeses(omEficacia(d, f)), por = {}, per = _onPeriodoTxt();
  omEficacia(d, f, true).forEach(function (m) { por[m.periodo] = m; });
  var r = { titulo: 'Eficacia por mes', sub: 'Llamadas de ingreso con código positivo · ' + OM_LINEAS.toLowerCase() };
  if (!Object.keys(por).length) { r.cuerpo = _onVacio('Sin CDR de llamadas en el periodo elegido. Cuando se cargue en Tipificación, aquí aparecerá la Eficacia por mes.'); return r; }
  r.cuerpo = svCifras(E.contestadas ? [[onFmtP(E.pct), 'Eficacia · ' + per, _onTxtSerie(0)], [onFmtN(E.positivas), 'Con código positivo'], [onFmtN(E.contestadas), 'Contestadas de ingreso en el CDR']] : [['—', 'Eficacia · ' + per + ': sin CDR de llamadas']]) +
    _omBarras(meses, eleg, function (m) {
      var x = por[m];
      return x ? { v: x.pct, tip: _omTip(m, 'Eficacia', onFmtP(x.pct), [['Con código positivo', x.positivas], ['Contestadas de ingreso', x.contestadas]]) } : { v: null, sin: 'Sin CDR', tip: _omTip(m, 'Eficacia', 'Sin CDR este mes', []) };
    }, 'Eficacia');
  r.leyenda = _omLeyenda('Eficacia', meses, eleg) + '<p class="on-note on-note--larga">' + _onEsc(eficaciaNotaTexto(d.efCodigos)) + ' No cambia con el tipo de línea, y sus contestadas no son exactamente las del Flujo.</p>';
  return r;
}
function _omVistaFcr() {
  var d = _on.datos, f = _on.f, meses = _omMeses(d, f), eleg = _omElegidos(meses, f), F = omFcr(d, f), base = onFicha().fcrBase, por = {}, per = _onPeriodoTxt();
  var S = encuestaFcrTarjetaMeses(F, eleg), Q = encuestaQ3Desglose(F);
  omFcr(d, f, true).forEach(function (m) { por[m.periodo] = m; });
  var r = { titulo: ENCUESTA_FCR_TITULO + ' por mes', sub: 'One & Done: encuestas con «Sí» en la pregunta 3 · ' + OM_LINEAS.toLowerCase() };
  if (!Object.keys(por).length) { r.cuerpo = _onVacio('Sin encuestas en el periodo elegido. Cuando se cargue la Encuesta de satisfacción, aquí aparecerá One & Done por mes.'); return r; }
  var parte = function (n, p, t) { return [onFmtN(n) + ' (' + onFmtP(p) + ')', t]; };
  r.cuerpo = svCifras(S.sinEncuestas ? [['—', ENCUESTA_FCR_TITULO + ' · ' + per + ': sin encuestas']] : [[onFmtP(S.pct), ENCUESTA_FCR_TITULO + ' · ' + per, _onTxtSerie(0)], [encuestaFcrFraccion(S.si, S.den, base), 'Encuestas con «Sí» en la pregunta 3', null, 'on-cifra-txt']]) +
    _omBarras(meses, eleg, function (m) {
      var x = por[m];
      return x ? { v: x.pct, sin: 'Sin respuestas', tip: _omTip(m, ENCUESTA_FCR_TITULO, onFmtP(x.pct), [['Con «Sí» en la pregunta 3', x.si], ['Contestaron la pregunta 1', x.empezaron], ['Encuestas del mes', x.total]]) }
        : { v: null, sin: 'Sin encuestas', tip: _omTip(m, ENCUESTA_FCR_TITULO, 'Sin encuestas este mes', []) };
    }, ENCUESTA_FCR_TITULO);
  var sin = eleg.filter(function (m) { return !por[m]; }).map(onMesTxt);
  r.leyenda = _omLeyenda(ENCUESTA_FCR_TITULO, meses, eleg) +
    (!Q.total ? '' : '<h4 class="on-rangos-t">Respuestas de la pregunta 3</h4><p class="on-sub on-sub--q3">' + _onEsc(per) + ' · ' + onFmtN(Q.total) + (Q.total === 1 ? ' encuesta' : ' encuestas') + '</p>' + svCifras([parte(Q.si, Q.pctSi, 'Sí'), parte(Q.no, Q.pctNo, 'No'), parte(Q.sinRespuesta, Q.pctSinRespuesta, 'Sin respuesta')])) +
    '<p class="on-note on-note--larga">' + (sin.length ? _onEsc(sin.join(', ')) + ': sin encuestas este mes. ' : '') + _onEsc(encuestaFcrNota(base)) + ' No cambia con el tipo de línea.</p>';
  return r;
}
function omVista(m) { return m === 'ef' ? _omVistaEficacia() : _omVistaFcr(); }

// Sus dos hojas de «Exportar», con las columnas de siempre.
function omHojas() {
  var d = _on.datos, f = _on.f;
  return [
    { titulo: 'Eficacia', mensaje: 'Sin CDR de llamadas en el periodo elegido.', filas: eficaciaFilasExport(omEficacia(d, f)) },
    { titulo: 'One & Done', mensaje: 'Sin encuestas en el periodo elegido.', filas: encuestaOadFilasExport(encuestaOneAndDoneSerie(omFcr(d, f), _omElegidos(_omMeses(d, f), f), onFicha().fcrBase)) },
  ];
}

if (typeof module !== 'undefined' && module.exports) module.exports = { omEficacia: omEficacia, omFcr: omFcr, omVista: omVista, omHojas: omHojas, omTarjetas: omTarjetas };
