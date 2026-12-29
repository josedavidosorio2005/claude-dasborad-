// orlant-nuevo-mobilize-encuesta.js — MOBILIZE en el tablero nuevo, parte 3 (24/12/2026, docs/plan-mobilize-nuevo.md): Tipificación (solo llamadas) y la
// Encuesta de satisfacción. Los datos son los de su tablero de siempre (las mismas rutas, con sus mismos permisos) y las cuentas también:
// tipificacion.js, encuesta-logic.js y encuesta.js. Aquí solo cambia el dibujo. La torta y la «Distribución» son las de Clínica Aurora
// (orlant-nuevo-aurora-mas.js); los filtros, los avisos y las consultas, los de la parte 2 (orlant-nuevo-mobilize-mas.js).
'use strict';

// ── Tipificación ── Una sola consulta (/totales) trae la torta y las tres cifras de la salida, como siempre.
// El filtro se llama «Entrada o salida», como en las demás campañas, y manda lo mismo que el filtro «Tipo» de hoy: así da las mismas cifras.
var OM_TIPOS_LLAMADA = [['inbound', 'Entrada', 'Llamadas de entrada'], ['outbound_ma', 'Salida', 'Llamadas de salida'], ['otro', 'Otro', 'Otras llamadas']]; // [valor, opción, nombre de su total]
var OM_NOTA_CONECTADA = 'Aquí, una salida «no conectada» es la que el asesor tipificó como no contestada. En Tráfico Outbound se cuenta con otra regla: por eso esas cifras pueden ser distintas. Estas tres no cambian con «Entrada o salida».';
function omTipllamRutas(s) { return _omTipRutas('tipllam', s, { salida: '1', tipoInteraccion: s.f.tipo }); }
function _omTipRutas(tipo, s, mas) { // también la de Infondo y Clínica Bivett (orlant-nuevo-basico.js)
  if (_omSinMes(s)) return [];
  var meses = s.f.meses.length ? s.f.meses : _oaMeses(s), r = gdRangoDeMeses(meses); // un mes, o el rango con su lista: el servidor no suma los del medio
  return [_omRuta(tipo, '/totales', Object.assign({ canal: 'LLAMADAS', agente: s.f.agente, skill: s.f.skill }, mas,
    meses.length === 1 ? { mes: meses[0] } : { desde: r.desde, hasta: r.hasta, meses: meses.join(',') }))];
}
function omTipllamHtml(s, r) {
  if (_omSinMes(s)) return _omSinDatos(s);
  var d = r[0] || {}, tipo = OM_TIPOS_LLAMADA.filter(function (x) { return x[0] === s.f.tipo; })[0];
  return _omParcialHtml(s.f.meses.length ? s.f.meses : _oaMeses(s)) +
    _omTarjetas('on-kpis--tres', tipificacionTarjetasSalida(d.resumenSalida || { total: 0, conectadas: 0, noConectadas: 0 }).map(function (x) { return [onFmtN(x[0]), x[1]]; })) +
    '<p class="on-note on-note--larga on-om-nota">' + OM_NOTA_CONECTADA + '</p>' +
    '<div class="on-card on-chart-card on-om-tip"><div class="on-cardh"><h3>Tipificación de llamadas</h3> <small>' + _onEsc(_oaMesesTxt(s.f.meses)) + '</small></div>' +
      oaTipHtml(Object.assign({}, _oaTipDe('LLAMADAS'), tipo ? { total: tipo[2] } : {}), { datos: { porTipo: d.porTipo } }, _onAnchoGrafica(), _omSinFilas()) + '</div>';
}

// ── Encuesta ── Las mismas consultas de siempre: el resumen por pregunta y los comentarios.
// Los filtros, con la forma del panel de siempre: también son los de la ventana «Monitoreo».
function omEncuestaFiltros(s) {
  var r = gdRangoDeMeses(s.f.meses);
  return { desde: r.desde, hasta: r.hasta, meses: s.f.meses.length > 1 ? s.f.meses.join(',') : '', skill: s.f.skill, agente: s.f.agente };
}
function omEncuestaRutas(s) { var f = omEncuestaFiltros(s); return _omSinMes(s) ? [] : [_omRuta('encuesta', '/resumen', f), _omRuta('encuesta', '/comentarios', f)]; }

// Una barra por respuesta posible, aunque tenga 0. pts: [{ t (la respuesta), v, txt (lo que se escribe encima), tip }], o = { pct, c, ct, titulo }.
function omBarrasRespuesta(pts, o) {
  var n = pts.length, W = _svAncho, chico = W < SV_CHICO, x1 = chico ? 44 : 52, x2 = W - 12, bw = (x2 - x1) / n, w = Math.min(64, bw * 0.66), g = '';
  _svZona(x1, x2);
  var tope = o.pct ? 100 : svPaso(Math.max(_svMax(pts.map(function (p) { return p.v; })) * 1.06, 4) / 4) * 4;
  var gira = pts.some(function (p) { return p.txt.length * 12.5 * 0.6 > bw; }), t = gira ? 52 : 28, H = gira ? 324 : 300, bB = H - 48; // el número que no cabe va girado, nunca se esconde
  var cx = function (i) { return x1 + bw * i + bw / 2; }, Y = function (v) { return bB - (bB - t) * v / tope; };
  for (var i = 0; i <= 4; i++) g += _svRejilla(x1, x2, Y(tope * i / 4), svEje(tope * i / 4) + (o.pct ? '%' : ''));
  pts.forEach(function (p, j) {
    if (p.v > 0) g += '<rect x="' + _svR(cx(j) - w / 2) + '" y="' + _svR(Y(p.v)) + '" width="' + _svR(w) + '" height="' + _svR(bB - Y(p.v)) + '" rx="' + (w > 8 ? 4 : 1) + '" fill="' + o.c + '"/>';
    g += gira && p.txt.length > 1 ? '<text class="on-sv-val on-sv-val-sin" transform="translate(' + _svR(cx(j) + 4) + ',' + _svR(Y(p.v) - 6) + ') rotate(-90)" font-size="11.5" font-weight="800" style="fill:' + o.ct + '">' + svEsc(p.txt) + '</text>' : p.txt ? _svVal(cx(j), Y(p.v) - 8, p.txt, 12.5, 'on-sv-val-sin', o.ct) : '';
    g += '<text class="on-sv-x" x="' + _svR(cx(j)) + '" y="' + (bB + 19) + '" text-anchor="middle" font-size="12.5">' + svEsc(p.t) + '</text>' + _svTip(x1 + bw * j, t - 20, bw, bB - t + 44, p.tip);
  });
  return _svSvg(W, H, g + '<text class="on-sv-eje on-sv-eje-t" x="' + _svR((x1 + x2) / 2) + '" y="' + (H - 8) + '" text-anchor="middle" font-size="11.5" font-weight="700" letter-spacing="1">RESPUESTA</text>', o.titulo);
}
// q: la pregunta (ENCUESTA_PREGUNTAS); d: { respondieron, sinRespuesta, valores } de /resumen; k: su lugar, que da el color, como siempre.
function _omPreguntaHtml(s, q, d, k) {
  var una = q.key === 'q1', nps = una && s.vista === 'nps' ? encuestaNps(d) : null, color = '<span style="color:' + onSerie(k) + '">●</span> ';
  var pts = d.valores.map(function (x, j) {
    var t = encuestaEtiquetaValor(q, x.valor), p = nps ? nps.porcentajes[j].pct : null, cant = onFmtN(x.cantidad);
    return { t: t, v: nps ? p || 0 : x.cantidad, txt: nps ? p ? encuestaFmtPct(p).replace(' ', '\u00a0') : '' : cant,
      tip: '<b>Respuesta ' + svEsc(t) + '</b><br>' + color + (nps ? '% de las que contestaron: <b>' + svEsc(encuestaFmtPct(p)) + '</b><br>' : '') + 'Cantidad: <b>' + cant + '</b>' };
  });
  return '<div class="on-card on-chart-card on-om-pregunta" data-om-q="' + q.key + '"><div class="on-cardh"><h3>Pregunta ' + q.n + '</h3>' +
      (una ? onSeg('data-om-vista', [['cantidad', 'Cantidad'], ['nps', 'NPS']], nps ? 'nps' : 'cantidad', 'Vista de la pregunta 1', 'on-seg-v') : '') +
      (s.filas.monitoreo ? '<button type="button" class="on-btn on-btn-sec on-om-mon" data-om-mon="' + q.key + '" aria-haspopup="dialog" aria-label="Monitoreo de la pregunta ' + q.n + '">Monitoreo</button>' : '') + '</div>' +
    omBarrasRespuesta(pts, { pct: !!nps, c: onSerie(k), ct: _onTxtSerie(k), titulo: 'Pregunta ' + q.n + ': ' + (nps ? 'porcentaje' : 'cantidad') + ' por respuesta' }) +
    '<p class="on-om-pie"><b>' + onFmtN(d.respondieron) + '</b> respondieron · <b>' + onFmtN(d.sinRespuesta) + '</b> sin respuesta</p>' +
    (una ? '<div class="enc-nps" aria-live="polite">' + (nps ? _encuestaNpsHtml(nps) : '') + '</div>' : '') + '</div>';
}
// ve: si el servidor mandó los asesores (esa cuenta ve sus nombres).
function _omComentariosHtml(lista, ve) {
  if (!lista.length) return _onVacio('No hay comentarios con estos filtros.');
  return '<div class="on-tabla-wrap on-per-wrap" tabindex="0" role="region" aria-label="Comentarios de la encuesta"><table class="on-tabla on-om-coment"><thead><tr>' +
    ['Fecha', 'Skill'].concat(ve ? ['Asesor'] : [], ['Comentario', 'ID de llamada']).map(function (c) { return '<th scope="col">' + c + '</th>'; }).join('') + '</tr></thead><tbody>' +
    lista.map(function (c) {
      return '<tr><td>' + _onEsc(_encuestaFmtFecha(c.fecha)) + '</td><td>' + _onEsc(c.skill || 'Sin dato') + '</td>' + (ve ? '<td>' + _onEsc(_encuestaNombre(c.agente)) + '</td>' : '') +
        '<td class="on-om-coment-t">' + _onEsc(c.comentario) + '</td><td class="on-om-coment-id">' + _onEsc(c.connId || '') + '</td></tr>';
    }).join('') + '</tbody></table></div>';
}
function omEncuestaHtml(s, r) {
  if (_omSinMes(s)) return _omSinDatos(s);
  var R = r[0] || { total: 0, preguntas: [] }, L = r[1] || [], ancho = _onAnchoGrafica(), html;
  html = _omParcialHtml(s.f.meses.length ? s.f.meses : _oaMeses(s)) +
    '<div class="on-card on-om-enc"><div><p class="on-om-enc-n">' + (R.total ? '<b>' + onFmtN(R.total) + '</b> ' + (R.total === 1 ? 'encuesta' : 'encuestas') + ' con estos filtros' : 'No hay encuestas con estos filtros.') + '</p><p class="on-note">' + _onEsc(ENCUESTA_AVISO) + '</p></div>' +
      '<button type="button" class="on-btn on-btn-sec" data-om-preguntas aria-haspopup="dialog">Preguntas de la encuesta</button></div>';
  if (!R.total) return html;
  svPonerAncho(window.innerWidth > 1100 ? ancho / 2 - 30 : ancho); // de a dos por fila en el computador: cada dibujo, a la medida de su tarjeta
  html += '<div class="on-om-duo on-om-preguntas">' + ENCUESTA_PREGUNTAS.map(function (q, k) { return _omPreguntaHtml(s, q, R.preguntas.filter(function (x) { return x.key === q.key; })[0], k); }).join('') + '</div>';
  svPonerAncho(ancho);
  return html + '<div class="on-card"><div class="on-cardh"><h3>Comentarios</h3> <small>' + (L.length >= 1000 ? 'Los ' + onFmtN(L.length) + ' más recientes' : onFmtN(L.length) + (L.length === 1 ? ' comentario' : ' comentarios')) + '</small></div>' + _omComentariosHtml(L, !!s.filas.agentes) + '</div>';
}
// Sus dos ventanas son las del tablero de siempre, fuera de este: en pantalla completa no se verían.
function _omEncuestaClic(s, d, el) {
  if (d.omVista) { s.vista = d.omVista; return _onSel('data-om-vista', s.vista); }
  if (d.omPreguntas !== undefined) { _ocSalirPantallaCompleta(); _encuestaAbrirPreguntas(); return true; }
  if (d.omMon) { _ocSalirPantallaCompleta(); encMonAbrir(onCampanaActual(), d.omMon, el.querySelector(_onSel('data-om-mon', d.omMon)), omEncuestaFiltros(s)); return true; }
}

Object.assign(OA_TIPOS, {
  tipllam: _omSeccion('tipllam', {
    pedir: function () { return apiRequest('GET', _omRuta('tipllam', '/opciones', { canal: 'LLAMADAS' })).then(function (r) { return r || {}; }); },
    // Como en Clínica Aurora (29/12/2026): «Entrada o salida» va de primero y la lista de skills la sigue. Si el elegido no es de ese tipo, vuelve a «Todos».
    filtros: function (s) {
      var c = onCampanaActual(), op = function (l, nombre) { return (l || []).filter(Boolean).map(function (v) { return [v, nombre(v)]; }); };
      var por = s.f.tipo ? s.filas.skillsPorTipo : null; // sin él (una respuesta de antes), la lista completa
      return _omFiltro(s, 'tipo', 'Entrada o salida', OM_TIPOS_LLAMADA) + _omFiltro(s, 'agente', 'Agente', op(s.filas.agentes, textoFormatoNombre)) +
        _omFiltro(s, 'skill', 'Skill', op(por ? por[s.f.tipo] : s.filas.skills, function (v) { return tipificacionEtiquetaSkill(v, c); }));
    },
    rutas: omTipllamRutas, dibujar: omTipllamHtml,
  }),
  encuesta: _omSeccion('encuesta', {
    pedir: function (campana) { // con sus opciones, si esa cuenta puede abrir «Monitoreo» (lo decide el servidor, como siempre)
      return Promise.all([apiRequest('GET', _omRuta('encuesta', '/opciones')), encMonCargarAcceso(campana)]).then(function (r) { return Object.assign({}, r[0], { monitoreo: r[1] }); });
    },
    filtros: function (s) { return _omFiltro(s, 'skill', 'Skill', (s.filas.skills || []).map(function (v) { return [v, v]; })) + _omAsesor(s); },
    rutas: omEncuestaRutas, dibujar: omEncuestaHtml,
  }),
});
OA_TIPOS.encuesta.clic = (function (otra) { return function (s, d, el) { return otra(s, d, el) || _omEncuestaClic(s, d, el); }; })(OA_TIPOS.encuesta.clic);

// ── «Exportar» ── Las hojas de siempre, con sus columnas, de los meses y los filtros elegidos.
Object.assign(OC_HOJAS, {
  tipllam: function (s) { return OC_HOJAS.tipif({ c: { LLAMADAS: { datos: s.c.q.datos[0] }, WHATSAPP: {} } }).slice(0, 1); },
  encuesta: function (s) {
    var l = encuestaBloquesExport({ resumen: s.c.q.datos[0], comentarios: s.c.q.datos[1] }, !!s.filas.agentes);
    return l.length ? l.map(function (b) { return { titulo: 'Encuesta — ' + b.titulo, filas: b.filas, mensaje: 'Sin comentarios con estos filtros.' }; }) : [{ titulo: 'Encuesta', filas: [], mensaje: 'Sin encuestas para los meses y los filtros elegidos.' }];
  },
});

if (typeof module !== 'undefined' && module.exports) module.exports = { omTipllamRutas: omTipllamRutas, omTipllamHtml: omTipllamHtml, omEncuestaFiltros: omEncuestaFiltros, omEncuestaRutas: omEncuestaRutas, omEncuestaHtml: omEncuestaHtml, omBarrasRespuesta: omBarrasRespuesta };
