// orlant-nuevo-aurora-mas.js — Clínica Aurora en el tablero nuevo, parte 4 (23/12/2026, docs/plan-aurora-nuevo.md): Total tráfico, Tipificación y
// Encuestas. Los datos son los de su tablero de siempre (las mismas rutas) y las cuentas también: total-trafico.js, graficas-lineas-logic.js,
// tipificacion-logic.js y aurora-bases-logic.js. Aquí solo cambia el dibujo. El componente (filtros, avisos y clics) es el de
// orlant-nuevo-aurora.js: cada sección se suma a OA_TIPOS.
'use strict';

function _oaTarjeta(v, nombre, nota) { return '<div class="on-card on-kpi"><span class="on-kpi-val">' + v + '</span><span class="on-kpi-lbl">' + nombre + '</span><span class="on-kpi-hint">' + _onEsc(nota) + '</span></div>'; }
function _oaNota(t) { return t ? '<p class="on-note">' + _onEsc(t) + '</p>' : ''; }
function _oaDelMes(s) { return s.filas.filter(function (r) { return !s.f.meses.length || s.f.meses.indexOf(r.mes) !== -1; }); }

// ── Total tráfico ── Las tarjetas suman la entrada y la salida (cada salida cuenta como contestada, como siempre); la gráfica, solo la entrada.
function oaTotalHtml(s) {
  var del = _oaDelMes(s), T = totalTraficoSumaFilas(del, 'total'), G = totalTraficoSeriesIngreso(del);
  return '<div class="on-kpis on-kpis--tres">' + _oaTarjeta(onFmtN(T.ingresados), 'Total ingresados', 'Llamadas y WhatsApp, de entrada y de salida') +
      _oaTarjeta(onFmtN(T.contestados), 'Total contestados', 'Incluye todas las salidas') +
      _oaTarjeta(T.nivelAtencion === null ? '—' : onFmtP(Math.round(T.nivelAtencion * 1000) / 10), 'Nivel de atención total', 'Contestados ÷ ingresados') + '</div>' +
    '<div class="on-card on-chart-card"><div class="on-cardh"><h3>Líneas de ingreso por mes</h3> <small>' + _onEsc(_oaMesesTxt(s.f.meses)) + ' · solo la entrada</small></div>' +
      svLineas(del.map(function (r) { return r.mes; }), [
        { n: 'Total (llamadas + WhatsApp ingresados)', v: G.total, c: 'var(--c-text)', forma: 'circulo', cifras: true, ancho: 3.4 },
        { n: 'Llamadas ingresadas', v: G.llamadas, c: onSerie(0), forma: 'cuadro', cifras: true },
        { n: 'WhatsApp ingresados', v: G.whatsapp, c: onSerie(3), forma: 'triangulo', cifras: true },
      ], { fmt: onFmtN, etq: _onEtqMes, h: 360, titulo: 'Llamadas y WhatsApp de entrada por mes' }) + _oaNota(totalTraficoNotaColas(onCampanaActual())) + '</div>' + _oaTotalPendiente(del);
}
// Lo que todavía no suma porque falta definirlo (Hospital La María). Con datos, el aviso se va solo.
function _oaTotalPendiente(del) {
  var hay = function (k) { return del.some(function (r) { return r[k] > 0; }); };
  var falta = onFicha().pendiente ? [hay('whatsappEntrada') ? '' : 'el WhatsApp', hay('llamadasSalida') || hay('whatsappSalida') ? '' : 'la salida'].filter(Boolean) : [];
  return falta.length ? '<p class="on-note" role="note">Este total todavía no trae ' + falta.join(' ni ') + ' de esta sede: falta definir cómo se separa' + (falta.length > 1 ? 'n' : '') + ' por sede.</p>' : '';
}

// ── Encuestas ── Por mes y, del mes elegido, por entidad y por día.
var _OA_NOTA_ENC = '<p class="on-note">Las encuestas sin entidad no se cuentan.</p>';
function oaEncuestasHtml(s) {
  var S = encPorMes(s.filas, s.f.meses), meses = S.map(function (x) { return x.mes; }), varios = S.length > 1, prom = abPromedio(S.map(function (x) { return x.n; }));
  if (!S.length) return '<div class="on-card on-empty">Sin encuestas para los meses elegidos.</div>';
  if (meses.indexOf(s.mesDet) === -1) s.mesDet = meses[meses.length - 1]; // el último de los elegidos, como siempre
  var E = encPorEntidad(s.filas, [s.mesDet]), D = encPorFecha(s.filas, [s.mesDet]), mes = _onEsc(onMesTxt(s.mesDet));
  var linea = function (pts, o) {
    return svLineaPeriodo(pts, Object.assign({ c: onSerie(0), avg: null, fmt: onFmtN, h: 320, tip: function (p) { return '<b>' + svEsc(o.lbl(p.k, true)) + '</b><br>Encuestas: <b>' + onFmtN(p.v) + '</b>'; } }, o));
  };
  return '<div class="on-card on-chart-card"><div class="on-cardh"><h3>Encuestas por mes</h3> <small>' + _onEsc(_oaMesesTxt(s.f.meses)) + (varios ? ' · promedio de los meses: <b>' + _oaPromTxt(prom) + '</b>' : '') + '</small></div>' +
      linea(S.map(function (x) { return { k: x.mes, v: x.n }; }), { avg: varios ? prom : null, fmtAvg: _oaPromTxt, lbl: _onEtqMes, titulo: 'Encuestas por mes' }) + _OA_NOTA_ENC + '</div>' +
    '<div class="on-oa-base">' + _oaMesHtml('data-oa-mesdet', meses, s.mesDet, 'Mes del detalle') + '</div>' +
    '<div class="on-card on-chart-card"><div class="on-cardh"><h3>Encuestas por entidad</h3> <small>' + mes + ' · ' + E.length + (E.length === 1 ? ' entidad' : ' entidades, de mayor a menor') + '</small></div>' +
      '<ul class="on-hb on-hb--oa">' + (s.mas ? E : E.slice(0, OA_TOP)).map(function (x) {
        return '<li class="on-hb-row" data-tip="' + _onEsc('<b>' + _onEsc(x.entidad) + '</b><br>Encuestas: <b>' + onFmtN(x.n) + '</b>') + '"><div class="on-hb-l"><span>' + _onEsc(x.entidad) + '</span></div><div class="on-hb-bar" aria-hidden="true"><i style="width:' + (x.n / E[0].n * 100).toFixed(2) + '%;background:' + onSerie(0) + '"></i></div><div class="on-hb-n">' + onFmtN(x.n) + '</div></li>';
      }).join('') + '</ul>' + _oaMasHtml(E.length, s.mas) + '</div>' +
    '<div class="on-card on-chart-card"><div class="on-cardh"><h3>Encuestas por día</h3> <small>' + mes + ' · un punto por día con encuestas</small></div>' +
      linea(D.map(function (x) { return { k: x.fecha, v: x.n }; }), { lbl: _onEtqDia, titulo: 'Encuestas por día' }) + '</div>';
}
function _oaPromTxt(v) { return Number(v).toLocaleString('es-CO', { maximumFractionDigits: 1 }); } // el promedio de siempre: hasta un decimal

// ── Tipificación ── Los dos canales, cada uno con sus filtros. Las cifras llegan sumadas del servidor (/totales): un pedido por canal cada vez
// que cambian sus filtros o los meses. s.c[canal]: { agente, skill, sentido, url (lo pedido), datos, error }.
var OA_TIP = [
  { canal: 'LLAMADAS', nombre: 'Llamadas', unidad: 'llamadas', skill: 'Skill', total: 'Total llamadas' },
  { canal: 'WHATSAPP', nombre: 'WhatsApp', unidad: 'chats', skill: 'Cola', total: 'Total WhatsApp' },
];
var OA_SENTIDOS = [['', 'Todos'], ['entrada', 'Entrada'], ['salida', 'Salida']];
function _oaTipVacio() { return { agente: '', skill: '', sentido: '', url: '', datos: null, error: null }; }
// La misma consulta de siempre: un mes, o el rango de los elegidos con su lista (el servidor no suma los del medio que no se marcaron).
function oaTipUrl(s, t) {
  var meses = s.f.meses.length ? s.f.meses : _oaMeses(s), c = s.c[t.canal], r = gdRangoDeMeses(meses);
  var q = meses.length === 1 ? { mes: meses[0] } : { desde: r.desde, hasta: r.hasta, meses: meses.join(',') };
  q = Object.assign({ campana: onCampanaActual(), canal: t.canal }, q, { agente: c.agente, skill: c.skill, sentido: c.sentido, salida: t.canal === 'LLAMADAS' ? '1' : '', lineas: s.filas.op[t.canal].clasificacionAsesores ? '1' : '' });
  return ON_PROPIAS.tipif.ruta + '/totales?' + Object.keys(q).filter(function (k) { return q[k]; }).map(function (k) { return k + '=' + encodeURIComponent(q[k]); }).join('&');
}
// Lo de un canal: sus cifras, su torta y su «Distribución». Las porciones, las de siempre: 15 en el computador y la tableta y 10 en el celular.
// Hospital La María reparte la salida por la línea del asesor (lo dice el servidor): sus tarjetas de siempre o, sin salida, lo que falta definir.
function _oaTipLineas(t, c) {
  var L = c.datos && c.datos.lineas;
  if (!L) return '';
  if (!L.salida && (onFicha().pendiente || {}).salida) return '<p class="on-note" role="note" style="margin-bottom:14px">Salida General y Salida 3P: pendientes. ' + _onEsc(onFicha().pendiente.salida) + '</p>';
  return svCifras(clasifTarjetasSalida(L, t.canal).tarjetas.map(function (x) { return [onFmtN(x.valor), x.etiqueta]; }));
}
function oaTipHtml(t, c, ancho, vacio) { // vacio: el aviso, si no es el de siempre
  var P = (c.datos && c.datos.porTipo) || { total: 0 }, S = c.datos && c.datos.resumenSalida, sin = vacio || '<div class="on-empty">Sin datos de ' + t.nombre + ' cargados para este período.</div>';
  var total = S ? S.totalLlamadas || 0 : P.total || 0; // «Total llamadas» no cambia con «Entrada o salida»
  if (!P.total) return S ? svCifras([[onFmtN(total), t.total]]) + sin : sin;
  var pct = function (v) { return tipificacionPctTexto(Math.round(v * 100) / 100); };
  var nombre = function (r) { return r.esOtras ? r.tipificacion : tipificacionEtiqueta(r.tipificacion); };
  var M = { total: P.total, porciones: tipificacionPorcionesTorta(P.todas || P.datos, tipificacionMaxPorciones(Math.min(ancho, 899))).map(function (r) {
    return { motivo: nombre(r), n: r.cantidad, pct: r.cantidad / P.total * 100, otros: r.esOtras ? r.incluye.map(function (x) { return { motivo: nombre(x), n: x.cantidad }; }) : null };
  }) };
  var parte = !!S && !!c.sentido; // con «Entrada» o «Salida», el total de las llamadas y el de lo elegido
  return _onMotCuerpo(M, t.unidad, parte ? t.nombre + ' de ' + c.sentido : t.total, { cifras: parte ? [[onFmtN(total), t.total]] : [], distintos: 'Tipificaciones distintas', principal: 'Tipificación principal', otros: 'otras', agrupa: 'Ver las tipificaciones agrupadas en Otras', titulo: 'Tipificación de ' + t.nombre, pct: pct });
}
function _oaTipOpciones(c, k, opciones) { return opciones.map(function (o) { return '<option value="' + _onEsc(o[0]) + '"' + (o[0] === c[k] ? ' selected' : '') + '>' + _onEsc(o[1]) + '</option>'; }).join(''); }
function _oaTipFiltro(t, c, k, nombre, opciones) {
  return '<label class="on-campo"><span>' + nombre + '</span><select data-oa-tip="' + t.canal + '|' + k + '">' + _oaTipOpciones(c, k, opciones) + '</select></label>';
}
function _oaTipLista(l, nombre) { return [['', 'Todos']].concat((l || []).map(function (v) { return [v, nombre(v)]; })); }
// Los skills (o las colas) que se pueden elegir. 28/12/2026 (pedido de Edwin, Clínica Aurora): con Entrada o Salida, solo los de ese sentido; con
// «Todos», todos. De qué sentido es cada uno lo dice el servidor, con la misma regla del filtro: Confirmaciones y Recordaciones, solo de salida.
function _oaTipSkills(s, t) {
  var op = s.filas.op[t.canal], sentido = s.c[t.canal].sentido, por = onFicha().sentidoPrimero && sentido ? op.skillsPorSentido : null;
  return _oaTipLista(por ? por[sentido] : op.skills, function (v) { return tipificacionEtiquetaSkill(v, onCampanaActual()); });
}
// Cambió «Entrada o salida»: la lista de skills es otra, y si el elegido no está en ella vuelve a «Todos», para no dejar la pantalla vacía.
function _oaTipSeguirSentido(s, el, t) {
  if (!onFicha().sentidoPrimero) return;
  var c = s.c[t.canal], l = _oaTipSkills(s, t), sel = el.querySelector('[data-oa-tip="' + t.canal + '|skill"]');
  if (!l.some(function (o) { return o[0] === c.skill; })) c.skill = '';
  if (sel) sel.innerHTML = _oaTipOpciones(c, 'skill', l);
}
function oaTipificacionHtml(s) {
  return OA_TIP.map(function (t) {
    var c = s.c[t.canal], op = s.filas.op[t.canal], sentido = _oaTipFiltro(t, c, 'sentido', 'Entrada o salida', OA_SENTIDOS), primero = onFicha().sentidoPrimero;
    return '<div class="on-card on-chart-card"><div class="on-cardh"><h3>Tipificación de ' + t.nombre + '</h3> <small>' + _onEsc(_oaMesesTxt(s.f.meses)) + '</small></div>' +
      '<div class="on-filtros on-oa-tip" role="group" aria-label="Filtros de ' + t.nombre + '">' + (primero ? sentido : '') + ((op.agentes || []).length ? _oaTipFiltro(t, c, 'agente', 'Agente', _oaTipLista(op.agentes, textoFormatoNombre)) : '') + // al cliente el servidor no le manda los agentes
        _oaTipFiltro(t, c, 'skill', t.skill, _oaTipSkills(s, t)) + (primero ? '' : sentido) + '</div>' +
      '<div class="on-oa-canal" data-oa-canal="' + t.canal + '"></div></div>';
  }).join('');
}
// Pinta un canal. Si cambió lo elegido, lo pide: mientras llega se queda lo anterior, atenuado.
function _oaTipPintar(s, el, t) {
  var c = s.c[t.canal], url = oaTipUrl(s, t), caja = el.querySelector('[data-oa-canal="' + t.canal + '"]');
  if (!caja) return;
  var pend = t.canal === 'WHATSAPP' && !(s.filas.op[t.canal].meses || []).length ? onPendienteHtml('wpp', 'WhatsApp de esta sede') : '';
  var vacio = pend || (s.f.meses.length && !c.agente && !c.skill && !c.sentido ? ocSinDatosHtml('Tipificación de ' + t.nombre, s.f.meses, (s.filas.op[t.canal].meses || []).slice().sort()) : '');
  if (c.url !== url) {
    c.url = url; c.error = null;
    apiRequest('GET', url).then(function (r) { if (c.url === url) c.datos = r || {}; }, function (e) { if (c.url === url) { c.error = e; c.datos = null; } }).then(function () { if (c.url === url && el.isConnected) { c.lista = url; _oaTipPintar(s, el, t); } });
  }
  caja.setAttribute('aria-busy', String(c.lista !== url));
  caja.innerHTML = c.error ? '<div class="on-vacio" role="alert"><p>No se pudo cargar la tipificación de ' + t.nombre + ': ' + _onEsc(c.error.message) + '</p><button type="button" class="on-btn" data-oa-tipre="' + t.canal + '">Intentar de nuevo</button></div>'
    : c.datos ? (pend ? '' : _oaTipLineas(t, c)) + oaTipHtml(t, c, _onAnchoGrafica(), vacio) : '<div class="loading-state" role="status" aria-live="polite"><span class="spinner" aria-hidden="true"></span>Cargando ' + t.nombre + '…</div>';
  ocPonerVerDatos(caja);
}
function _oaTipDe(canal) { return OA_TIP.filter(function (t) { return t.canal === canal; })[0]; }

Object.assign(OA_TIPOS, {
  ttrafico: { estado: function () { return {}; }, cuerpo: oaTotalHtml },
  encuestas: {
    estado: function () { return { mesDet: '', mas: false }; },
    cuerpo: oaEncuestasHtml,
    cambio: function (s, t) { if (t.dataset.oaMesdet !== undefined) { s.mesDet = t.value; s.mas = false; return '[data-oa-mesdet]'; } },
  },
  tipif: {
    estado: function () { return { c: { LLAMADAS: _oaTipVacio(), WHATSAPP: _oaTipVacio() } }; },
    pedir: function (campana) { // las opciones de los dos canales: sus meses, agentes y skills
      return Promise.all(OA_TIP.map(function (t) { return apiRequest('GET', ON_PROPIAS.tipif.ruta + '/opciones?campana=' + encodeURIComponent(campana) + '&canal=' + t.canal); })).then(function (r) { return { op: { LLAMADAS: r[0] || {}, WHATSAPP: r[1] || {} } }; });
    },
    meses: function (filas) { return OA_TIP.reduce(function (l, t) { return l.concat(filas.op[t.canal].meses || []); }, []).filter(function (m, i, l) { return l.indexOf(m) === i; }).sort(); },
    hay: function (filas) { return OA_TIPOS.tipif.meses(filas).length > 0; },
    cuerpo: oaTipificacionHtml,
    despues: function (s, el) { OA_TIP.forEach(function (t) { _oaTipPintar(s, el, t); }); },
    limpiar: function (s) { OA_TIP.forEach(function (t) { Object.assign(s.c[t.canal], { agente: '', skill: '', sentido: '' }); }); },
    clic: function (s, d, el) { if (d.oaTipre) { s.c[d.oaTipre].url = ''; _oaTipPintar(s, el, _oaTipDe(d.oaTipre)); return true; } },
    cambio: function (s, t, el) {
      if (!t.dataset.oaTip) return;
      var k = t.dataset.oaTip.split('|');
      s.c[k[0]][k[1]] = t.value;
      if (k[1] === 'sentido') _oaTipSeguirSentido(s, el, _oaTipDe(k[0]));
      _oaTipPintar(s, el, _oaTipDe(k[0])); // el filtro no se vuelve a pintar: el foco sigue en él
      return true;
    },
  },
});

if (typeof module !== 'undefined' && module.exports) module.exports = { oaTotalHtml: oaTotalHtml, oaEncuestasHtml: oaEncuestasHtml, oaTipificacionHtml: oaTipificacionHtml, oaTipHtml: oaTipHtml, oaTipUrl: oaTipUrl, OA_TIP: OA_TIP };
