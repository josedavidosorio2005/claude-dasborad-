// orlant-nuevo-basico.js — La Tipificación de Infondo y Clínica Bivett en el tablero nuevo (28/12/2026, reunión con Edwin): la entrada y la salida por
// separado. Los datos son los de /calidad/tipificacion, con sus permisos; la torta y la «Distribución» son las de Clínica Aurora
// (orlant-nuevo-aurora-mas.js) y los filtros y las consultas, los de MOBILIZE (orlant-nuevo-mobilize-mas.js). La variación, el mes parcial, «Ver datos»
// y Exportar, los de orlant-nuevo-comun.js. Aquí no hay cuentas nuevas.
'use strict';

// Dos tarjetas, Entrada y Salida, y la torta de la que esté pulsada: nunca se mezclan. Se piden las dos a la vez; pasar de una a otra no espera. El
// skill manda: al elegir «Salida» o el de entrada se abre su tarjeta.
var OB_SENTIDOS = [['entrada', 'Entrada', 'Llamadas de entrada'], ['salida', 'Salida', 'Llamadas de salida']]; // [valor, tarjeta, nombre de su total]
function _obSentido(s) { return s.f.tipo || 'entrada'; }
function _obDeSkill(v) { return v === TIPIFICACION_SKILL_SALIDA_LLAMADAS ? 'salida' : 'entrada'; } // la salida llega sin skill: el servidor la llama así
// El mes anterior, para comparar: solo con un mes elegido, que no sea el que está en curso, y si los dos tienen datos.
function _obAnterior(s) {
  var m = s.f.meses.length === 1 ? s.f.meses[0] : '', con = _oaMeses(s), ant = m && !gdEsMesEnCurso(m, gdHoyLocal()) ? gdMesAnterior(m) : '';
  return con.indexOf(m) !== -1 && con.indexOf(ant) !== -1 ? ant : '';
}
// La entrada y la salida de lo elegido y, si hay con qué comparar, las del mes anterior con los mismos filtros.
function obTipRutas(s) {
  var ant = _obAnterior(s), de = function (x) { return [].concat.apply([], OB_SENTIDOS.map(function (o) { return _omTipRutas('tipcdr', x, { sentido: o[0] }); })); };
  return de(s).concat(ant ? de(Object.assign({}, s, { f: Object.assign({}, s.f, { meses: [ant] }) })) : []);
}
function obTipHtml(s, r) {
  if (_omSinMes(s)) return _omSinDatos(s);
  var i = _obSentido(s) === 'salida' ? 1 : 0, x = OB_SENTIDOS[i], por = function (j) { return (r[j] || {}).porTipo || { total: 0 }; };
  var ant = _obAnterior(s), varia = function (j) { return ant ? ocVariacionHtml(kpiVariacion(por(j).total || 0, por(j + 2).total || 0, { unidad: 'num', mesAnteriorLbl: _ocMesCorto(ant) })) : ''; };
  return _omParcialHtml(s.f.meses.length ? s.f.meses : _oaMeses(s)) + '<div class="on-kpis on-kpis--dos">' + OB_SENTIDOS.map(function (o, j) {
      return '<button type="button" class="on-card on-kpi' + (j === i ? ' sel' : '') + '" data-ob-sentido="' + o[0] + '" aria-pressed="' + (j === i) + '" title="Ver la tipificación de las ' + o[2].toLowerCase() + '">' +
        '<span class="on-kpi-val">' + onFmtN(por(j).total || 0) + '</span><span class="on-kpi-lbl">' + o[1] + '</span><span class="on-kpi-hint">' + o[2] + '</span>' + varia(j) + '</button>';
    }).join('') + '</div>' +
    '<div class="on-card on-chart-card"><div class="on-cardh"><h3>Tipificación de ' + x[2].toLowerCase() + '</h3> <small>' + _onEsc(_oaMesesTxt(s.f.meses)) + '</small></div>' +
      oaTipHtml(Object.assign({}, _oaTipDe('LLAMADAS'), { total: x[2] }), { datos: { porTipo: por(i) } }, _onAnchoGrafica(), _omSinFilas()) + '</div>';
}
OA_TIPOS.tipcdr = _omSeccion('tipcdr', {
  pedir: function () { return apiRequest('GET', _omRuta('tipcdr', '/opciones', { canal: 'LLAMADAS' })).then(function (r) { return r || {}; }); },
  filtros: function (s) {
    var op = function (l, nombre) { return (l || []).filter(Boolean).map(function (v) { return [v, nombre(v)]; }); };
    return _omFiltro(s, 'skill', 'Skill', op(s.filas.skills, function (v) { return _obDeSkill(v) === 'salida' ? 'Salida' : onNombreSkill(v); })) +
      ((s.filas.agentes || []).length ? _omFiltro(s, 'agente', 'Asesor', op(s.filas.agentes, textoFormatoNombre)) : '');
  },
  rutas: obTipRutas,
  dibujar: obTipHtml,
  cambio: function (s, t) { if (t.dataset.oaF === 'skill' && t.value) s.f.tipo = _obDeSkill(t.value); }, // y sigue como cualquier filtro
});
OA_TIPOS.tipcdr.clic = (function (otra) {
  return function (s, d, el) {
    if (!d.obSentido) return otra(s, d, el);
    s.f.tipo = d.obSentido;
    if (s.f.skill && _obDeSkill(s.f.skill) !== d.obSentido) s.f.skill = ''; // el skill elegido no es de esa tarjeta
    return _onSel('data-ob-sentido', d.obSentido);
  };
})(OA_TIPOS.tipcdr.clic);

// ── «Exportar» ── Las dos tortas, cada una en su hoja, con los meses y los filtros elegidos y las columnas de siempre. No lleva nombres de asesores.
OC_HOJAS.tipcdr = function (s) {
  return OB_SENTIDOS.map(function (o, j) {
    var P = ((s.c.q.datos || [])[j] || {}).porTipo || {};
    return { titulo: 'Tipificación de ' + o[0], mensaje: 'Sin tipificaciones para el periodo y los filtros elegidos.', filas: (P.todas || P.datos || []).map(function (r) { return { Tipificacion: tipificacionEtiqueta(r.tipificacion), Cantidad: r.cantidad }; }) };
  });
};
