// orlant-nuevo-mobilize-mas.js — MOBILIZE en el tablero nuevo, parte 2 (24/12/2026, docs/plan-mobilize-nuevo.md): Llamadas únicas, Tráfico Outbound
// (las llamadas de salida) y Flujo por hora. Los datos son los de su tablero de siempre (las mismas rutas, con sus mismos permisos) y las cuentas
// también: mes-global-logic.js, llamadas-unicas-logic.js, llamadas-unicas.js, flujo-hora-logic.js y flujo-hora.js. Aquí solo cambia el dibujo.
// Una salida «conectada» es la de la pestaña «Llamadas Únicas y de Salida» de hoy: toda la que está en el CDR (docs/pendientes.md, falta que
// Edwin responda). El componente (meses, avisos y clics) es el de orlant-nuevo-aurora.js: cada sección se suma a OA_TIPOS.
'use strict';

// ── Las cuentas ── Sin pantalla: reciben lo que responden las rutas de siempre. `meses`: los elegidos ([] = todos).
var OM_UNICAS = ['total', 'contestadas', 'abandonadas'], OM_SALIDAS = ['total', 'noConectadas', 'conectadas'];
function _omDe(m) { return m.periodo; }
function _omSuma(porMes, meses, campos) {
  var l = gdFiltrarPorMes(porMes, _omDe, meses);
  return { porMes: l, total: gdSumarMeses(l, _omDe, l.map(_omDe), campos) };
}
// porMes: /calidad/llamadas-unicas/por-mes. soloTotal: sin ninguna abandonada, una sola tarjeta, como siempre.
function omUnicas(porMes, meses) {
  var U = _omSuma(porMes, meses, OM_UNICAS);
  U.soloTotal = _llamadasUnicasSoloTotal(U.total);
  return U;
}
// porMes: /calidad/llamadas-salida/por-mes. Un mes sin la base de no conectadas deja el total «Pendiente», nunca una suma a medias.
function omSalidas(porMes, meses) {
  var S = _omSuma(porMes, meses, OM_SALIDAS);
  S.tasa = llamadasSalidaTasaContacto(S.total);
  S.pendientes = S.porMes.filter(function (m) { return m.noConectadas == null; }).map(_omDe);
  return S;
}
// lista: un /calidad/llamadas-salida/detalle por mes elegido (o uno solo, con todo). Los asesores se suman; los días van uno tras otro.
function omDetalle(lista) {
  var por = {}, uno = function () { return 'uno'; };
  lista.forEach(function (d) { (d.porAsesor || []).forEach(function (r) { (por[r.agente] = por[r.agente] || []).push(r); }); });
  return {
    porAsesor: Object.keys(por).map(function (a) { return Object.assign({ agente: a }, gdSumarMeses(por[a], uno, ['uno'], OM_SALIDAS)); })
      .sort(function (a, b) { return b.conectadas - a.conectadas || (a.agente < b.agente ? -1 : 1); }),
    porDia: lista.reduce(function (l, d) { return l.concat(d.porDia || []); }, []).sort(function (a, b) { return a.fecha < b.fecha ? -1 : 1; }),
  };
}
// lista: un /calidad/flujo-hora/mes por cada uno de esos meses. -> las tres tablas, en el orden de siempre.
function omHoras(lista, meses) {
  var filas = [].concat.apply([], lista);
  return FLUJO_HORA_METRICAS.map(function (x) { return { metrica: x, m: flujoHoraMatrizMeses(filas, meses, x.key) }; });
}

// ── Las consultas ── Las de siempre. El mes se elige aquí; los demás filtros los resuelve el servidor, como en su pestaña.
function _omRuta(tipo, fin, q) {
  q = Object.assign({ campana: onCampanaActual() }, q);
  return ON_PROPIAS[tipo].ruta + fin + '?' + Object.keys(q).filter(function (k) { return q[k]; }).map(function (k) { return k + '=' + encodeURIComponent(q[k]); }).join('&');
}
function omUnicasRutas(s) { return [_omRuta('unicas', '/por-mes', { skill: s.f.skill, agente: s.f.agente })]; }
// El detalle no se filtra por meses en el servidor: se pide uno por mes elegido, con sus fechas.
function omSalidasRutas(s) {
  var f = { tipo: s.f.tipo, agente: s.f.agente }, rangos = s.f.meses.length ? s.f.meses.map(function (m) { return gdRangoDeMeses([m]); }) : [{}];
  return [_omRuta('salidas', '/por-mes', f)].concat(!s.filas.agentes ? [] : rangos.map(function (r) { return _omRuta('salidas', '/detalle', Object.assign({}, f, r)); }));
}
function _omHorasMeses(s) { var con = s.filas.meses || []; return s.f.meses.length ? con.filter(function (m) { return s.f.meses.indexOf(m) !== -1; }) : con; }
function omHorasRutas(s) { return _omHorasMeses(s).map(function (m) { return _omRuta('horas', '/mes', { mes: m }); }); }

// ── Dibujo ──
function _omTarjetas(clase, l) { // solo la cifra y el título, como las demás de MOBILIZE (Edwin, noviembre)
  return '<div class="on-kpis ' + clase + '">' + l.map(function (x) { return '<div class="on-card on-kpi"><span class="on-kpi-val">' + _onEsc(x[0]) + '</span><span class="on-kpi-lbl">' + x[1] + '</span></div>'; }).join('') + '</div>';
}
function _omParcialHtml(meses) { return ocParcialHtml(gdRotuloParcialMeses(meses, gdHoyLocal(), onMesTxt)); }
// Ningún mes de los elegidos está cargado. Un mes cargado sin llamadas de ese skill o de ese asesor es otra cosa: dice 0, como siempre.
function _omSinMes(s) { var con = _oaMeses(s); return s.f.meses.length > 0 && !s.f.meses.some(function (m) { return con.indexOf(m) !== -1; }); }
function _omSinDatos(s) { return '<div class="on-card">' + ocSinDatosHtml(ON_PROPIAS[s.tipo].nombre, s.f.meses, _oaMeses(s)) + '</div>'; }
function _omSinFilas() { return _onVacio('Sin llamadas con esos filtros en los meses elegidos.'); }
// Barras por mes, una por serie: [campo, nombre, lugar en la paleta]. tasa(mes): el % de la franja de arriba, si lleva.
function _omBarrasMes(porMes, series, o) {
  var val = function (v) { return v == null ? 'Pendiente' : onFmtN(v); };
  return svGrupos({
    ks: porMes.map(_omDe), series: series.map(function (x) { return { n: x[1], c: onSerie(x[2]), ct: _onTxtSerie(x[2]), v: porMes.map(function (m) { return m[x[0]] == null ? null : m[x[0]]; }) }; }),
    pct: o.pct, cp: onSerie(2), franja: o.franja, unidad: 'LLAMADAS', nulo: 'Pendiente', etq: _onEtqMes, titulo: o.titulo,
    tip: function (j) {
      return '<b>' + svEsc(onMesTxt(porMes[j].periodo)) + '</b>' + series.map(function (x) { return '<br><span style="color:' + onSerie(x[2]) + '">●</span> ' + x[1] + ': <b>' + val(porMes[j][x[0]]) + '</b>'; }).join('') + (o.masTip ? o.masTip(porMes[j]) : '');
    },
  }) + svLeyenda(series.map(function (x) { return { t: x[1], c: onSerie(x[2]) }; }).concat(o.pct ? [{ t: o.nombrePct, c: onSerie(2), forma: 'punto' }] : []));
}

// ── Llamadas únicas ──
function omUnicasHtml(s, r) {
  var U = omUnicas(r[0] || [], s.f.meses), t = U.total;
  if (_omSinMes(s)) return _omSinDatos(s);
  var series = U.soloTotal ? [['total', 'Llamadas únicas de ingreso', 0]] : [['total', 'Total únicas', 0], ['contestadas', 'Contestadas únicas', 1], ['abandonadas', 'Abandonadas únicas', 3]];
  return _omParcialHtml(U.porMes.map(_omDe)) +
    _omTarjetas(U.soloTotal ? 'on-kpis--una' : 'on-kpis--tres', series.map(function (x) { return [onFmtN(t[x[0]]), x[1]]; })) +
    '<div class="on-card on-chart-card"><div class="on-cardh"><h3>Llamadas únicas de ingreso por mes</h3> <small>' + _onEsc(_oaMesesTxt(s.f.meses)) + '</small></div>' +
      (U.porMes.length ? _omBarrasMes(U.porMes, series, { titulo: 'Llamadas únicas de ingreso por mes' }) : _omSinFilas()) + '<p class="on-note on-note--larga">' + _onEsc(LLAMADAS_UNICAS_AVISO) + '</p></div>';
}

// ── Tráfico Outbound ──
function _omTasa(m) { var t = llamadasSalidaTasaContacto(m); return /\d/.test(t) ? Number(t.replace(/[^\d,]/g, '').replace(',', '.')) : null; }
function _omDetalleHtml(titulo, primera, filas, nombre, cuantos) {
  if (!filas.length) return '';
  var n = function (v) { return v == null ? '—' : onFmtN(v); }; // sin la base de no conectadas, «—», como siempre
  return '<div class="on-card"><div class="on-cardh"><h3>' + titulo + '</h3> <small>' + onFmtN(filas.length) + ' ' + cuantos[filas.length === 1 ? 0 : 1] + '</small></div>' +
    '<div class="on-tabla-wrap on-per-wrap" tabindex="0" role="region" aria-label="' + titulo + '"><table class="on-tabla on-om-tabla"><thead><tr>' + [primera, 'Total', 'No conectadas', 'Conectadas'].map(function (c) { return '<th scope="col">' + c + '</th>'; }).join('') + '</tr></thead><tbody>' +
    filas.map(function (f) { return '<tr><th scope="row">' + _onEsc(nombre(f)) + '</th><td>' + n(f.total) + '</td><td>' + n(f.noConectadas) + '</td><td>' + n(f.conectadas) + '</td></tr>'; }).join('') + '</tbody></table></div></div>';
}
function omSalidasHtml(s, r) {
  var S = omSalidas(r[0] || [], s.f.meses), t = S.total;
  if (_omSinMes(s)) return _omSinDatos(s);
  var D = r.length > 1 ? omDetalle(r.slice(1)) : null, tasas = S.porMes.map(_omTasa), con = tasas.some(function (v) { return v != null; });
  return _omParcialHtml(S.porMes.map(_omDe)) +
    _omTarjetas('on-kpis--cuatro', [[_llamadasSalidaNum(t.total), 'Total llamadas de salida'], [_llamadasSalidaNum(t.noConectadas), 'Llamadas de salida no conectadas'], [_llamadasSalidaNum(t.conectadas), 'Llamadas de salida conectadas'], [S.tasa, 'Tasa de contacto llamadas de salida']]) +
    (S.pendientes.length ? '<p class="on-aviso" role="note"><span><b>Pendiente:</b> falta la base de llamadas no conectadas de ' + _onEsc(S.pendientes.map(onMesTxt).join(', ')) + '. Hasta que se cargue, las no conectadas, el total y la tasa de contacto quedan pendientes.</span></p>' : '') +
    '<div class="on-card on-chart-card"><div class="on-cardh"><h3>Llamadas de salida por mes</h3> <small>' + _onEsc(_oaMesesTxt(s.f.meses)) + '</small></div>' +
      (!S.porMes.length ? _omSinFilas() : _omBarrasMes(S.porMes, [['total', 'Total', 0], ['noConectadas', 'No conectadas', 3], ['conectadas', 'Conectadas', 1]], { titulo: 'Llamadas de salida por mes', pct: con ? tasas : null, franja: 'TASA DE CONTACTO', nombrePct: 'Tasa de contacto (conectadas ÷ total)',
        masTip: function (m) { return '<br>Tasa de contacto: <b>' + svEsc(llamadasSalidaTasaContacto(m)) + '</b>'; } })) + '<p class="on-note on-note--larga">' + _onEsc(LLAMADAS_SALIDA_AVISO) + '</p></div>' +
    (D ? '<div class="on-om-duo">' + _omDetalleHtml('Detalle por asesor', 'Asesor', D.porAsesor, function (x) { return textoFormatoNombre(x.agente); }, ['asesor', 'asesores']) +
      _omDetalleHtml('Detalle por día', 'Día', D.porDia, function (x) { return _llamadasUnicasFmtFechaCorta(x.fecha); }, ['día', 'días']) + '</div>' : '');
}

// ── Flujo por hora ── La tabla y los colores son los de su pestaña; en el celular se corre de lado con la hora fija.
function omHorasHtml(s, r) {
  var meses = _omHorasMeses(s), per = _onEsc(_flujoHoraTituloMeses(meses));
  if (!meses.length) return _omSinDatos(s);
  return _omParcialHtml(meses) + '<div class="on-card on-om-colores"><p class="on-note">Llamadas por hora y día del mes, del reporte de cola por hora de Wolkvox.</p>' + _flujoHoraLeyendaHtml() +
      (meses.length > 1 ? '<p class="on-note">Suma de los meses elegidos: cada día suma ese día de todos los meses.</p>' : '') + '</div>' +
    omHoras(r, meses).map(function (x) {
      return '<div class="on-card on-chart-card" data-om-metrica="' + x.metrica.key + '"><div class="on-cardh"><h3>Llamadas ' + x.metrica.titulo.toLowerCase() + '</h3> <small>' + per + ' · total: <b>' + onFmtN(x.m.total) + '</b></small></div>' + _flujoHoraTablaHtml(x.m, x.metrica) + '</div>';
    }).join('');
}

// ── Los filtros de cada sección ── Al lado del mes. Lo elegido lo pone el componente (data-oa-f); lo que ya no está en la lista se quita.
function _omFiltro(s, k, nombre, opciones) {
  if (s.f[k] && !opciones.some(function (o) { return o[0] === s.f[k]; })) s.f[k] = '';
  return '<label class="on-campo"><span>' + nombre + '</span><select data-oa-f="' + k + '"><option value="">Todos</option>' + opciones.map(function (o) { return '<option value="' + _onEsc(o[0]) + '">' + _onEsc(o[1]) + '</option>'; }).join('') + '</select></label>';
}
function _omOpciones(l) { return (l || []).map(function (v) { return [v, v === LLAMADAS_UNICAS_SKILL_ABANDONADA_ETIQUETA ? v : textoFormatoNombre(v)]; }); }
function _omAsesor(s) { return s.filas.agentes ? _omFiltro(s, 'agente', 'Asesor', _omOpciones(s.filas.agentes)) : ''; } // sin la lista, esa cuenta no ve nombres
function _omFiltroVacio() { return { skill: '', agente: '', tipo: '' }; }

// Lo que depende de los filtros se pide al pintar, como en Tipificación. Mientras llega lo nuevo se queda lo anterior, atenuado; lo que ya se pidió
// (otro mes, otro asesor) no se vuelve a pedir. Con datos recién cargados, `url` llega vacía (oaRenovar) y se pide todo.
function _omTraer(s, el) {
  var T = OA_TIPOS[s.tipo], c = s.c.q, rutas = T.rutas(s), clave = '>' + rutas.join('|'), caja = el.querySelector('[data-om-caja]');
  if (!caja) return;
  if (c.url !== clave) {
    if (!c.url) c.memo = {};
    c.url = clave; c.lista = null; c.error = null;
    Promise.all(rutas.map(function (r) { return c.memo[r] || (c.memo[r] = apiRequest('GET', r)); }))
      .then(function (l) { if (c.url === clave) c.datos = l; }, function (e) { c.memo = {}; if (c.url === clave) { c.error = e; c.datos = c.html = null; } })
      .then(function () { if (c.url === clave) { c.lista = clave; if (el.isConnected) _omTraer(s, el); } });
  }
  if (c.lista === clave && !c.error) c.html = T.dibujar(s, c.datos);
  caja.setAttribute('aria-busy', String(c.lista !== clave));
  caja.innerHTML = c.error ? '<div class="on-vacio" role="alert"><p>No se pudo cargar ' + ON_PROPIAS[s.tipo].nombre + ': ' + _onEsc(c.error.message) + '</p><button type="button" class="on-btn" data-om-otra>Intentar de nuevo</button></div>'
    : c.html || '<div class="loading-state" role="status" aria-live="polite"><span class="spinner" aria-hidden="true"></span>Cargando ' + ON_PROPIAS[s.tipo].nombre + '…</div>';
  ocPonerVerDatos(caja);
}
function _omSeccion(tipo, o) {
  return Object.assign({
    estado: function () { return { f: Object.assign(_oaFiltro(), _omFiltroVacio()), c: { q: { url: '', lista: null, datos: null, html: null, error: null, memo: {} } } }; },
    pedir: function () { return apiRequest('GET', _omRuta(tipo, '/opciones')).then(function (r) { return r || {}; }); }, // sus meses, asesores y skills
    hay: function (op) { return (op.meses || []).length > 0; },
    meses: function (op) { return (op.meses || []).slice().sort(); },
    limpiar: function (s) { Object.assign(s.f, _omFiltroVacio()); },
    cuerpo: function () { return '<div class="on-oa-canal" data-om-caja></div>'; },
    despues: _omTraer,
    listo: function (s) { return !!s.c.q.datos && s.c.q.lista === s.c.q.url; }, // para Exportar
    clic: function (s, d) { if (d.omOtra !== undefined) { s.c.q.url = ''; return '.on-tot-cuerpo'; } }, // se vuelve a pintar, y con eso a pedir
  }, o);
}
Object.assign(OA_TIPOS, {
  unicas: _omSeccion('unicas', { filtros: function (s) { return _omFiltro(s, 'skill', 'Skill', _omOpciones(s.filas.skills)) + _omAsesor(s); }, rutas: omUnicasRutas, dibujar: omUnicasHtml }),
  salidas: _omSeccion('salidas', { filtros: function (s) { return _omFiltro(s, 'tipo', 'Tipo', LS_TIPOS.map(function (x) { return [x.v, x.t]; })) + _omAsesor(s); }, rutas: omSalidasRutas, dibujar: omSalidasHtml }),
  horas: _omSeccion('horas', { rutas: omHorasRutas, dibujar: omHorasHtml }),
});

// ── «Exportar» ── Las hojas de siempre, con sus columnas, de los meses y los filtros elegidos.
Object.assign(OC_HOJAS, {
  unicas: function (s) {
    return [{ titulo: 'Llamadas de ingreso únicas', mensaje: 'Sin llamadas únicas para los meses elegidos.', filas: omUnicas(s.c.q.datos[0] || [], s.f.meses).porMes.map(function (m) {
      return { Mes: onMesTxt(m.periodo), 'Total únicas': m.total, 'Contestadas únicas': m.contestadas, 'Abandonadas únicas': m.abandonadas, Fuente: llamadasUnicasFuenteMes(m) };
    }) }];
  },
  salidas: function (s) {
    var n = function (v) { return v === null ? 'Pendiente' : v; };
    return [{ titulo: 'Llamadas de salida', mensaje: 'Sin llamadas de salida para los meses elegidos.', filas: omSalidas(s.c.q.datos[0] || [], s.f.meses).porMes.map(function (m) {
      return { Mes: onMesTxt(m.periodo), 'Total llamadas de salida': n(m.total), 'No conectadas': n(m.noConectadas), Conectadas: m.conectadas, Fuente: llamadasSalidaFuenteMes(m) };
    }) }];
  },
  horas: function (s) {
    var meses = _omHorasMeses(s);
    if (!meses.length) return [{ titulo: 'Flujo por hora', filas: [], mensaje: 'Sin flujo por hora para estos meses.' }];
    return _flujoHoraTablasExport([].concat.apply([], s.c.q.datos), meses).map(function (h) { // cols: la hora, primero. Las columnas de los días son números y el navegador las pone antes
      return Object.assign({ cols: ['Hora'].concat(Object.keys(h.filas[0]).filter(function (k) { return k !== 'Hora'; })) }, h);
    });
  },
});

if (typeof module !== 'undefined' && module.exports) module.exports = { omUnicas: omUnicas, omSalidas: omSalidas, omDetalle: omDetalle, omHoras: omHoras };
