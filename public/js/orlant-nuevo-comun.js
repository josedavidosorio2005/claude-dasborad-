// orlant-nuevo-comun.js — Clínica Aurora en el tablero nuevo, parte 4b (23/12/2026, docs/plan-aurora-nuevo.md): lo que su tablero de siempre tiene en
// todas sus pestañas. La variación contra el mes anterior y el mes parcial, el botón que lleva al último mes con datos, «Ver datos» en cada gráfica,
// «Exportar» y «Actualizar datos». Las cuentas y los textos son los de siempre: kpi-tarjeta-logic.js, mes-global-logic.js, ver-datos-logic.js y
// las hojas de Exportar. Solo en las campañas con `comoSiempre` en su ficha y, desde el 28/12/2026, en Infondo y Bivett (`comun`), con sus propias
// cuentas y sin «Actualizar datos». ORLANT no cambia.
'use strict';

function ocHay() { var F = onFicha(); return !!(F.comoSiempre || F.comun); }

// ── Variación contra el mes anterior y mes parcial ── Solo si lo elegido es un mes calendario entero.
function ocMesUnico(f) {
  if (f.dia || f.meses.length > 1) return '';
  if (!f.desde && !f.hasta) return f.meses[0] || '';
  var m = gdMesDelRango(f.desde, f.hasta, gdHoyLocal());
  return !f.meses.length || f.meses[0] === m ? m : '';
}
function _ocMesCorto(m) { return onMesTxt(m).split(' ')[0].toLowerCase(); }
function ocVariacionHtml(v) {
  return !v || v.enCurso ? '' : '<span class="on-kpi-var on-kpi-var--' + (v.bueno === null ? 'igual' : v.bueno ? 'buena' : 'mala') + '"><span aria-hidden="true">' + v.flecha + '</span><span class="sr-only">' + (v.dir === 'igual' ? 'Igual' : v.dir === 'sube' ? 'Sube' : 'Baja') + '</span> ' + _onEsc(v.valor) + ' <small>' + _onEsc(v.contra) + '</small></span>';
}
function ocParcialHtml(texto) {
  if (!texto) return '';
  var nota = onFicha().soloTitulos ? '' : ' · ' + (/en curso/.test(texto) ? 'Sin comparación' : 'Mes en curso: sin comparación'); // sin comparaciones en las tarjetas, no hay qué avisar
  return '<p class="on-parcial" role="note"><b>' + _onEsc(texto) + '</b>' + nota + '</p>';
}
// Las tarjetas de Inbound que se comparan y cómo: [unidad, bajar es mejor]. El nivel de servicio de WhatsApp no se compara, como siempre.
var OC_COMPARA = { i: ['num'], a: ['num'], b: ['num', true], pa: ['pct'], pb: ['pct', true], n20: ['pct'] };
// Los % se restan con un decimal, como se ven. El nivel de servicio lleva dos en las `comoSiempre` y uno en Infondo y Bivett.
function _ocValor(A, k) { return A[k] == null ? null : k === 'pa' || k === 'pb' || (k === 'n20' && !onFicha().comoSiempre) ? Math.round(A[k] * 10) / 10 : A[k]; }
function ocInbound() {
  var f = _on.f, mes = ocMesUnico(f), hoy = gdHoyLocal(), wa = _onWa();
  if (!mes) return null;
  var rows = onFiltrarFlujo(_onFilas(), f);
  if (!rows.length) return null;
  if (gdEsMesEnCurso(mes, hoy)) return { parcial: gdRotuloMesParcial(mes, hoy, wa ? null : rows.reduce(function (m, r) { return r.d > m ? r.d : m; }, ''), onMesTxt) };
  var ant = gdMesAnterior(mes), antes = onFiltrarFlujo(_onFilas(), { lineas: f.lineas, anio: ant.slice(0, 4), meses: [ant], dia: '', desde: '', hasta: '' });
  if (!antes.length) return null;
  var A = onAgregar(rows, _on.canal), B = onAgregar(antes, _on.canal);
  return { de: function (k) { var o = OC_COMPARA[k]; return !o || (wa && k === 'n20') ? null : kpiVariacion(_ocValor(A, k), _ocValor(B, k), { unidad: o[0], mejorBaja: !!o[1], mesAnteriorLbl: _ocMesCorto(ant) }); } };
}
// La salida (i: la columna del canal), contra el mes anterior aunque sea de otro año.
function ocSalida(i) {
  var f = _on.f, l = _on.datos.salm || [], mes = f.meses.length === 1 ? f.meses[0] : '', hoy = gdHoyLocal();
  if (!mes || gdEsMesEnCurso(mes, hoy)) return null;
  var de = function (m) { var r = l.filter(function (x) { return x[0] === m; })[0]; return r ? r[i] : null; }, ant = gdMesAnterior(mes);
  return kpiVariacion(de(mes), de(ant), { unidad: 'num', mesAnteriorLbl: _ocMesCorto(ant) });
}

// ── Sin datos: el botón que lleva al último mes con datos ── `cuando`: el periodo en palabras, si no son solo meses.
function ocSinDatosHtml(que, meses, conDatos, cuando) {
  var ult = conDatos[conDatos.length - 1], per = cuando || meses.map(onMesTxt).join(', ');
  return '<div class="on-empty" role="status"><p>Sin datos de ' + _onEsc(que) + (per ? _onEsc(_onDelPeriodo(' para ', per)) : '') + '.' + (!ult ? '</p>' : ' El último mes con datos es ' + _onEsc(onMesTxt(ult)) + '.</p><button type="button" class="on-btn on-btn-sec" data-oc-mes="' + _onEsc(ult) + '">Ver ' + _onEsc(onMesTxt(ult)) + '</button>') + '</div>';
}
function ocInboundVacioHtml() {
  var f = _on.f, con = {};
  if (!f.lineas.length) return '<div class="on-card on-empty" role="status">Elige al menos una ' + (_onWa() ? 'cola' : 'línea') + '.</div>';
  _onFilas().forEach(function (r) { if (f.lineas.indexOf(r.s) !== -1) con[r.d.slice(0, 7)] = 1; });
  return '<div class="on-card">' + ocSinDatosHtml(_onWa() ? 'Tráfico de WhatsApp' : 'Tráfico de Llamadas', f.meses, Object.keys(con).sort(), _onPeriodoTxt()) + '</div>';
}
function ocIrAMes(m) {
  Object.assign(_on.f, { anio: m.slice(0, 4), meses: [m], dia: '', desde: '', hasta: '' });
  onRender(); _onFocoDe('.on-kpis button');
}

// ── «Ver datos» ── La tabla sale de lo que la gráfica ya tiene: el globo de cada punto o los renglones de su lista. No se pide nada.
function _ocTexto(html) {
  return String(html).replace(/<[^>]*>/g, '').replace(/&(lt|gt|quot|#39|nbsp|amp);/g, function (x, k) { return { lt: '<', gt: '>', quot: '"', '#39': "'", nbsp: ' ', amp: '&' }[k]; }).replace(/\s+/g, ' ').trim();
}
// «<b>1 de diciembre</b><br>● Recibidas: 40<br>…» -> { t, v: [[nombre, valor]] }
function ocLeerGlobo(html) {
  var l = String(html).split(/<br\s*\/?>/).map(_ocTexto).filter(Boolean);
  return { t: l[0] || '', v: l.slice(1).map(function (x) {
    x = x.replace(/^●\s*/, '');
    var i = x.lastIndexOf(': ');
    return i === -1 ? ['Valor', x] : [x.slice(0, i).replace(/^Variación contra .*/, 'Variación contra el mes anterior'), x.slice(i + 2)];
  }) };
}
// grupos: [{ n, globos }], uno por dibujo de la tarjeta. Si dos dibujos traen los mismos datos (el flujo «Por línea»), se dice de cuál es cada fila.
function ocTablaDeGlobos(grupos, primera) {
  var cols = [], filas = [], de = {}, choca = false;
  grupos.forEach(function (g) { g.l = g.globos.map(ocLeerGlobo); g.l.forEach(function (x) { x.v.forEach(function (p) { if (de[p[0]] && de[p[0]] !== g) choca = true; else de[p[0]] = g; if (cols.indexOf(p[0]) === -1) cols.push(p[0]); }); }); });
  var por = {};
  grupos.forEach(function (g) {
    g.l.forEach(function (x) {
      var k = choca ? g.n + '|' + x.t : x.t, f = por[k];
      if (!f || x.v.some(function (p) { return f.v[p[0]] !== undefined; })) { f = por[k] = { t: x.t, g: g.n, v: {} }; filas.push(f); }
      x.v.forEach(function (p) { f.v[p[0]] = p[1]; });
    });
  });
  return { columnas: [primera].concat(choca ? ['Línea'] : [], cols), filas: filas.map(function (f) { return [f.t].concat(choca ? [f.g] : [], cols.map(function (c) { return f.v[c] === undefined ? '—' : f.v[c]; })); }) };
}
function _ocTitulo(caja) {
  var h = caja.classList.contains('on-mot-grid') ? null : caja.querySelector('.on-cardh h3, .on-cardh h4');
  return h ? h.textContent.trim() : (caja.querySelector('svg[aria-label]') || document.createElement('i')).getAttribute('aria-label') || 'la gráfica';
}
function ocTablaDe(caja) {
  var lista = function (l) { return Array.prototype.slice.call(l); }, txt = function (el, q) { var x = el.querySelector(q); return x ? x.textContent.replace(/\s+/g, ' ').trim() : ''; };
  if (caja.classList.contains('on-mot-grid')) { // una torta: todas las categorías, también las agrupadas en «Otras»
    return { columnas: ['Categoría', 'Cantidad', '%'], filas: lista(caja.querySelectorAll('.on-mot-leg .on-mot-row:not(summary):not(.on-mot-total)')).map(function (r) { return [r.children[1].textContent.replace(/\s+/g, ' ').trim(), txt(r, '.on-mot-n'), txt(r, '.on-mot-p')]; }) };
  }
  var sin = lista(caja.querySelectorAll('ul.on-hb>li:not([data-tip])')), t = _ocTitulo(caja);
  if (sin.length) return { columnas: sin[0].classList.contains('on-hb-ina') ? ['Especialidad', '% inasistencia', 'No asistió / citas'] : ['Tiempo de respuesta', 'Conversaciones', '%'], filas: sin.map(function (li) { return [txt(li, '.on-hb-l'), txt(li, '.on-hb-n'), txt(li, '.on-hb-p')]; }) };
  var dibujos = lista(caja.querySelectorAll('svg.on-sv, ul.on-hb'));
  return ocTablaDeGlobos(dibujos.map(function (d) {
    var h = d.previousElementSibling;
    return { n: h && h.classList.contains('on-flujo-cola') ? h.textContent.trim() : d.getAttribute('aria-label') || '', globos: lista(d.querySelectorAll('[data-tip]')).map(function (x) { return x.getAttribute('data-tip'); }) };
  }), /asesor/i.test(t) ? 'Asesor' : /WhatsApp de entrada$/.test(t) ? 'Área / día' : /^Pregunta \d/.test(t) ? 'Respuesta' : dibujos[0] && dibujos[0].tagName === 'UL' ? 'Nombre' : 'Período');
}
// El botón, debajo de cada gráfica con datos. Corre después de cada pintada (la del tablero y la de cada sección).
function ocPonerVerDatos(raiz) {
  if (!raiz || !ocHay()) return;
  var cajas = [];
  Array.prototype.forEach.call(raiz.querySelectorAll('svg.on-sv, ul.on-hb'), function (d) {
    var c = d.closest('.on-mot-grid') || d.closest('.on-card');
    if (c && cajas.indexOf(c) === -1 && (d.tagName === 'UL' || d.querySelector('[data-tip]'))) cajas.push(c);
  });
  cajas.forEach(function (c) {
    var grid = c.classList.contains('on-mot-grid');
    if (grid ? c.nextElementSibling && c.nextElementSibling.classList.contains('btn-ver-datos') : c.querySelector('.btn-ver-datos')) return;
    var b = document.createElement('button');
    b.type = 'button'; b.className = 'btn-sm btn-ver-datos'; b.textContent = 'Ver datos';
    b.setAttribute('data-oc-ver', ''); b.setAttribute('aria-haspopup', 'dialog'); b.setAttribute('aria-label', 'Ver datos de ' + _ocTitulo(c));
    if (grid) c.insertAdjacentElement('afterend', b); else c.appendChild(b);
  });
}
// Una lista recortada («Ver más»): su tabla trae todas las filas, como en el tablero de siempre (28/12/2026).
function _ocCajaEntera(caja) {
  var app = _on.propias[_on.seccion], t = _ocTitulo(caja);
  if (!app || app.estado.mas || !caja.querySelector('[data-oa-accion="mas"]')) return caja;
  var d = document.createElement('div');
  d.innerHTML = OA_TIPOS[_on.seccion].cuerpo(Object.assign({}, app.estado, { mas: true }));
  return Array.prototype.filter.call(d.querySelectorAll('.on-card'), function (c) { return _ocTitulo(c) === t; })[0] || caja;
}
function ocVerDatos(b) {
  var caja = b.previousElementSibling && b.previousElementSibling.classList.contains('on-mot-grid') ? b.previousElementSibling : b.closest('.on-card'), t = 'Datos de ' + _ocTitulo(caja);
  _ocSalirPantallaCompleta();
  document.getElementById('modal-ver-datos-title').textContent = t;
  var tb = ocTablaDe(_ocCajaEntera(caja)), h = verDatosHtml(tb, t);
  // Infondo y Bivett: en el celular la tabla se ajusta a la ventana, para que la cifra se vea sin correrla de lado.
  // Clínica Aurora (29/12/2026): la del WhatsApp de salida trae sus partes, y sus encabezados pueden usar dos renglones para que quepa entera.
  var clase = onFicha().comun ? 'on-vd-justa' : (onFicha().salidaPartes || []).some(function (x) { return tb.columnas.indexOf(x[1]) !== -1; }) ? 'on-vd-partes' : '';
  document.getElementById('ver-datos-tabla').innerHTML = clase ? h.replace('ver-datos-tabla"', 'ver-datos-tabla ' + clase + '"') : h;
  openModal('modal-ver-datos');
}
// Las ventanas de la plataforma van fuera del tablero: en pantalla completa no se verían.
function _ocSalirPantallaCompleta() { if (document.fullscreenElement && document.exitFullscreen) document.exitFullscreen().catch(function () {}); }

// ── Los clics de este archivo ── (los llama _onEventos, orlant-nuevo.js). Los de una sección con datos propios los atiende ella primero.
function ocClic(b) {
  if (b.dataset.ocVer !== undefined) { ocVerDatos(b); return true; }
  if (b.dataset.ocMes) { ocIrAMes(b.dataset.ocMes); return true; }
  return false;
}

// ── «Exportar» ── La sección abierta, con lo que se ve y las columnas de siempre. Cada hoja: { titulo, filas } o { titulo, mensaje }.
function _ocR2(v) { return v == null ? null : Math.round(v * 100) / 100; }
function _ocPct1(n, total) { return total ? Math.round(n / total * 1000) / 10 : 0; }
function _ocFilasTrafico(rows, linea) {
  var wa = _onWa(), total = wa ? 'Total WhatsApp' : (onFicha().textos || {}).col || 'Total Llamadas';
  return onPorPeriodo(rows, _on.mes, _on.canal).map(function (A) {
    var o = { Periodo: A.k };
    o[wa ? 'Cola' : 'Skill'] = linea; o[total] = A.i; o[wa ? 'WhatsApp Contestados' : 'Llamadas Contestadas'] = A.a; o[wa ? 'WhatsApp Abandonados' : 'Llamadas Abandonadas'] = A.b;
    Object.assign(o, { '% Nivel de Atencion': _ocR2(A.pa), '% Tasa de Abandono': _ocR2(A.pb), '% Service Level 20s': _ocR2(A.n20), 'ASA (seg)': _ocR2(A.asa), 'ATA (seg)': _ocR2(A.ata) });
    if (!wa) o['AHT (seg)'] = _ocR2(A.aht);
    if (!onFicha().comoSiempre) delete o['ATA (seg)']; // Infondo y Bivett no lo muestran
    return o;
  });
}
function _ocRangos() {
  var f = _on.f, T = onRangos(_on.datos.wrg, f)[0], nombres = _onRangosNombres(), per = _onPeriodoTxt(), cola = _onLineasTxt();
  if (!T || !T.n) return [];
  var grupo = function (primera, g, nombre) { var o = {}; o[primera] = nombre; nombres.forEach(function (n, i) { o[n] = g.r[i]; o[n + ' (%)'] = _ocPct1(g.r[i], g.n); }); o.Total = g.n; return o; };
  return [
    { titulo: 'NivelServicioTiempos', filas: nombres.map(function (n, i) { return { Mes: per, Cola: cola, 'Tiempo de respuesta': n, Conversaciones: T.r[i], '%': _ocPct1(T.r[i], T.n) }; }).concat([{ Mes: per, Cola: cola, 'Tiempo de respuesta': 'Total', Conversaciones: T.n, '%': 100 }]) },
    { titulo: 'PorCola', filas: onRangos(_on.datos.wrg, f, 'cola').map(function (g) { return Object.assign({ Mes: per }, grupo('Cola', g, onNombreCola(g.k))); }) },
    { titulo: 'PorMes', filas: onRangos(_on.datos.wrg, f, 'mes').map(function (g) { return Object.assign({ Cola: cola }, grupo('Mes', g, onMesTxt(g.k))); }) },
  ];
}
var OC_HOJAS = {
  inbound: function () {
    var wa = _onWa(), rows = onFiltrarFlujo(_onFilas(), _on.f), l = _on.f.lineas.filter(function (s) { return rows.some(function (r) { return r.s === s; }); }), nombre = function (s) { return onNombreLinea(s, _on.canal); };
    var T = [{ titulo: wa ? 'Trafico de WhatsApp' : 'Trafico de Llamadas', filas: _ocFilasTrafico(rows, l.length === 1 ? nombre(l[0]) : 'Todas (combinado)'), mensaje: 'Sin datos para el periodo y los filtros elegidos.' }];
    if (l.length > 1) T.push({ titulo: wa ? 'WhatsApp por cola' : 'Llamadas por línea', filas: l.reduce(function (t, s) { return t.concat(_ocFilasTrafico(rows.filter(function (r) { return r.s === s; }), nombre(s))); }, []) });
    return wa ? T.concat(_ocRangos()) : onFicha().eficacia ? T.concat(omHojas()) : T; // MOBILIZE: Eficacia y One & Done
  },
  outbound: function () {
    return [['Llamadas de salida', 1], ['WhatsApp de salida', 3]].map(function (x) {
      return { titulo: x[0], mensaje: 'Sin datos de salida.', filas: onSalMeses().map(function (r) { return { Mes: onMesTxt(r[0]), Total: r[x[1]], Fuente: ON_SAL_FUENTE[r[x[1] + 1]] || '—' }; }) };
    });
  },
  ttrafico: function (s) { return [{ titulo: 'Total tráfico', filas: gdFilasTotalTrafico(onCampanaActual(), _oaDelMes(s)) }]; },
  agbases: function (s) {
    var F = _oaFiltrar(s), S = auSerieMensual(F, s.g1), dim = AU_DIMENSIONES[s.g2], sin = 'Sin agendas con estos filtros.';
    return [{ titulo: 'Agendas por mes', mensaje: sin, filas: S.meses.map(function (m, k) { var o = { Mes: onMesTxt(m) }; S.series.forEach(function (x) { o[x.etiqueta] = x.data[k]; }); o.Total = S.total[k]; return o; }) },
      { titulo: 'Agendas por ' + dim.toLowerCase(), mensaje: sin, filas: auRanking(F, s.g2, null).items.map(function (x) { var o = {}; o[dim] = x.valor; AU_TIPOS_BASE.forEach(function (b) { o[b.etiqueta] = x.porBase[b.id] || 0; }); o.Total = x.total; return o; }) }];
  },
  tipif: function (s) {
    return OA_TIP.map(function (t) {
      var P = (s.c[t.canal].datos || {}).porTipo || {};
      return { titulo: 'Tipificación de ' + t.nombre, mensaje: 'Sin tipificaciones para el periodo y los filtros elegidos.', filas: (P.todas || P.datos || []).map(function (r) { return { Tipificacion: tipificacionEtiqueta(r.tipificacion), Cantidad: r.cantidad }; }) };
    });
  },
  inaesp: function (s) {
    return [{ titulo: 'Inasistencia por mes', filas: inaPorMes(s.filas, s.f.meses).map(function (x) { return { Mes: onMesTxt(x.mes), Citas: x.total, 'No asistió': x.noAsistio, '% inasistencia': x.pct }; }) },
      { titulo: 'Inasistencia por especialidad', filas: inaPorEspecialidad(s.filas, [s.mesEsp]).map(function (x) { return { Mes: onMesTxt(s.mesEsp), Especialidad: x.especialidad, '% inasistencia': x.pct }; }) }];
  },
  encuestas: function (s) {
    return [{ titulo: 'Encuestas por mes', filas: encPorMes(s.filas, s.f.meses).map(function (x) { return { Mes: onMesTxt(x.mes), Encuestas: x.n }; }) },
      { titulo: 'Encuestas por entidad', filas: encPorEntidad(s.filas, [s.mesDet]).map(function (x) { return { Mes: onMesTxt(s.mesDet), Entidad: x.entidad, Encuestas: x.n }; }) },
      { titulo: 'Encuestas por día', filas: encPorFecha(s.filas, [s.mesDet]).map(function (x) { return { Fecha: x.fecha, Encuestas: x.n }; }) }];
  },
  // Calidad: la lista cerrada de siempre (calidad-panel.js): nunca la observación, el evaluador ni el teléfono.
  calidad: function () {
    var V = _on.cal.vista;
    if (!V || !V.v.total) return [{ titulo: 'Calidad', mensaje: 'Sin monitoreos de Calidad para el filtro actual.' }];
    return cmpHojasDe(V, { ve: _onCalVe() && _cmpVeAsesores(onCampanaActual()), pl: V.pl, plNombre: V.pl ? onCalPlantillaNombre(V.pl, V.plantillas) : '' }, { meses: V.meses, asesores: _on.cal.asesores });
  },
  // Errores: solo las cantidades, sin las observaciones (como siempre).
  errores: function (s) {
    var d = s.filas, por = {}, sin = 'Sin errores registrados para el periodo actual.';
    d.porMes.forEach(function (x) { por[x.mes] = x.errores; });
    return [{ titulo: 'Flujo de errores por mes', mensaje: sin, filas: erroresMesesVisibles(d.meses, s.f.meses).map(function (m) { return { Mes: onMesTxt(m), Errores: por[m] || 0 }; }) },
      { titulo: 'Errores por asesor' + (s.mes ? ' · ' + onMesTxt(s.mes) : ''), mensaje: sin, filas: (d.porAsesor[s.mes] || []).map(function (a) { return { Asesora: a.asesor, Errores: a.errores }; }) }];
  },
  lineasint: function (s) {
    var sin = 'Sin datos para el periodo actual.';
    return [{ titulo: 'Flujo WhatsApp de entrada', mensaje: sin, filas: liFlujoSerie(s.filas.flujo, s.f.meses, s.area).puntos.map(function (x) { return { 'Área / día': x.etiqueta, 'Total de WhatsApp': x.total, Contestadas: x.contestadas, Abandonadas: x.abandonadas, 'Nivel de atención (%)': x.nivelAtencion }; }) }]
      .concat(OA_LI.map(function (t) { return { titulo: t.titulo, mensaje: sin, filas: liTorta(s.filas[t.k], s.f.meses, s.li[t.k]).todas.map(function (r) { return { 'Tipificación': liEtiquetaTipificacion(r.tipificacion), Cantidad: r.cantidad }; }) }; }));
  },
};
// Las hojas de la sección abierta, o null si sus datos no han llegado.
function ocHojas() {
  var k = _on.seccion, app = _on.propias[k];
  if (ON_PROPIAS[k]) {
    if (!app || !app.estado.filas || (k === 'tipif' && document.querySelector('#on-oa [aria-busy="true"]'))) return null;
    var T = OA_TIPOS[k];
    if (T.listo && T.hay(app.estado.filas) && !T.listo(app.estado)) return null; // MOBILIZE: falta lo que depende de sus filtros
    return (T.hay ? T.hay(app.estado.filas) : app.estado.filas.length) ? OC_HOJAS[k](app.estado) : [{ titulo: ON_PROPIAS[k].nombre, mensaje: 'Aún no hay base cargada.' }];
  }
  return (k === 'calidad' ? _on.cal.datos : _on.datos) ? OC_HOJAS[k]() : null;
}
function _ocSeccion() { return (ON_SECCIONES.filter(function (x) { return x.key === _on.seccion; })[0] || {}).label || ''; }
function _ocMesesTxt() {
  var app = _on.propias[_on.seccion];
  return app ? _oaMesesTxt(app.estado.f.meses) : _on.seccion === 'calidad' ? (_on.cal.vista || {}).mesDesc || '' : _on.seccion === 'outbound' ? onSalMesesTxt() : _onPeriodoTxt();
}
function _ocAviso(e) { showToast('No se pudo exportar: ' + (e && e.message ? e.message : 'error desconocido') + '.', 'error'); }
function _ocListas() { var h = ocHojas(); if (!h) showToast('Espera a que terminen de cargar los datos de la sección.', 'error'); return h; }
function ocExportarExcel() {
  var hojas = _ocListas(); if (!hojas) return Promise.resolve();
  var nombre = 'Dashboard_' + [onCampanaActual(), _ocSeccion(), _ocMesesTxt()].join('_').replace(/[\\/:*?"<>|]+/g, '-').replace(/\s+/g, '_').slice(0, 120) + '.xlsx';
  return asegurarXLSX().then(function () {
    var wb = XLSX.utils.book_new(), usados = {};
    xlsxAgregarAvisoDemo(wb); // primero, si los datos son de demostración
    hojas.forEach(function (h) { XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(xlsxFilasSeguras(h.filas && h.filas.length ? h.filas : [{ Aviso: h.mensaje || 'Sin datos.' }]), h.cols ? { header: h.cols } : {}), xlsxNombreHojaUnico(h.titulo, usados)); });
    XLSX.writeFile(wb, nombre);
  }).catch(_ocAviso);
}
// PDF: la impresión del navegador, en una ventana aparte, como siempre.
function ocPrintHtml(hojas) {
  var num = function (v) { return v === null || v === undefined ? '' : typeof v === 'number' ? v.toLocaleString('es-CO') : String(v); };
  var demo = typeof seedDemoActivo !== 'undefined' && seedDemoActivo ? '<p style="background:#92400e;color:#fff;padding:8px 12px;font-weight:700">⚠ DATOS DE DEMOSTRACIÓN — la información de este documento es de prueba y no corresponde a la operación real.</p>' : '';
  return '<!doctype html><html lang="es"><head><meta charset="utf-8"><title>' + _onEsc(onFicha().nombre + ' — ' + _ocSeccion()) + '</title><style>body{font-family:Segoe UI,system-ui,sans-serif;color:#2a4a58;margin:28px}h1,h2{color:#0d4a5e}h1{font-size:18px}h2{font-size:15px}table{border-collapse:collapse;width:100%;margin:10px 0 22px;font-size:11px}th{background:#0d4a5e;color:#fff;padding:6px 8px;text-align:left}td{padding:5px 8px;border-bottom:1px solid #dde8ef}</style></head><body>' + demo +
    '<h1>' + _onEsc(onFicha().nombre + ' — ' + _ocSeccion()) + '</h1><p>Periodo: ' + _onEsc(_ocMesesTxt()) + '</p>' + hojas.map(function (h) {
    if (!h.filas || !h.filas.length) return '<h2>' + _onEsc(h.titulo) + '</h2><p>' + _onEsc(h.mensaje || 'Sin datos.') + '</p>';
    var ks = h.cols || Object.keys(h.filas[0]);
    return '<h2>' + _onEsc(h.titulo) + '</h2><table><thead><tr>' + ks.map(function (k) { return '<th>' + _onEsc(k) + '</th>'; }).join('') + '</tr></thead><tbody>' + h.filas.map(function (f) { return '<tr>' + ks.map(function (k) { return '<td>' + _onEsc(num(f[k])) + '</td>'; }).join('') + '</tr>'; }).join('') + '</tbody></table>';
  }).join('') + '<p style="color:#5b7a88;font-size:10px">Generado por InConexion Platform — ' + new Date().toLocaleString('es-CO') + '</p></body></html>';
}
function ocExportarPdf() {
  var hojas = _ocListas(); if (!hojas) return;
  var w = window.open('', '_blank');
  if (!w) return showToast('No se pudo exportar: permite las ventanas emergentes para exportar a PDF.', 'error');
  try { w.document.write(ocPrintHtml(hojas)); w.document.close(); setTimeout(function () { w.focus(); w.print(); }, 300); } catch (e) { w.close(); _ocAviso(e); }
}
// El menú «Excel / PDF»: flechas, Escape y clic afuera, como el del tablero de siempre.
function ocCerrarMenu(foco) {
  var m = document.getElementById('on-export-menu'), b = document.getElementById('on-export-btn');
  if (!m) return;
  m.remove(); b.setAttribute('aria-expanded', 'false');
  document.removeEventListener('click', _ocAfuera, true);
  motionDesregistrarPopupInterno('on-export-menu');
  if (foco) b.focus();
}
function _ocAfuera(ev) { var m = document.getElementById('on-export-menu'), b = document.getElementById('on-export-btn'); if (m && !m.contains(ev.target) && !b.contains(ev.target)) ocCerrarMenu(false); }
function ocExportar() {
  if (document.getElementById('on-export-menu')) return ocCerrarMenu(false);
  var b = document.getElementById('on-export-btn'), r = b.getBoundingClientRect(), m = document.createElement('div');
  m.id = 'on-export-menu'; m.setAttribute('role', 'menu'); m.setAttribute('aria-labelledby', 'on-export-btn');
  m.innerHTML = '<button type="button" role="menuitem" tabindex="-1" data-oc-exp="excel">Excel (.xlsx)</button><button type="button" role="menuitem" tabindex="-1" data-oc-exp="pdf">PDF / Imprimir</button>';
  m.style.top = (r.bottom + 6) + 'px'; m.style.left = Math.max(8, r.right - 170) + 'px';
  document.getElementById('on-overlay').appendChild(m);
  b.setAttribute('aria-expanded', 'true');
  m.addEventListener('click', function (ev) { var x = ev.target.closest('[data-oc-exp]'); if (!x) return; ocCerrarMenu(true); if (x.dataset.ocExp === 'pdf') ocExportarPdf(); else ocExportarExcel(); });
  m.addEventListener('keydown', function (ev) {
    var l = Array.prototype.slice.call(m.children), i = l.indexOf(document.activeElement), a = { ArrowDown: (i + 1) % l.length, ArrowUp: (i + l.length - 1) % l.length, Home: 0, End: l.length - 1 }[ev.key];
    if (ev.key === 'Tab') { ev.preventDefault(); ev.stopPropagation(); ocCerrarMenu(true); } else if (a !== undefined) { ev.preventDefault(); l[a].focus(); }
  });
  m.firstChild.focus();
  motionRegistrarPopupInterno('on-export-menu', function () { ocCerrarMenu(true); });
  setTimeout(function () { document.addEventListener('click', _ocAfuera, true); }, 0);
}

// ── «Actualizar datos» ── El Centro de cargas, en el módulo de la sección abierta. Al cerrarlo se vuelven a leer los datos.
var OC_MODULOS = { unicas: 'llamadas_unicas', salidas: 'llamadas_unicas', horas: 'flujo_hora', tipllam: 'tipificacion', encuesta: 'encuesta', outbound: 'salida', agbases: 'agendas_usuaria', tipif: 'tipificacion', inaesp: 'inasistencia_au', encuestas: 'encuestas_au', calidad: 'calidad', lineasint: 'flujo_li' };
var _ocCentro = false;
function ocActualizar() {
  _ocSalirPantallaCompleta();
  _ocCentro = true;
  document.getElementById('centro-overlay').classList.add('on-encima');
  return openCentroCargas(onCampanaActual(), _on.seccion === 'inbound' ? (_onWa() ? 'flujo_whatsapp' : 'flujo_llamadas') : OC_MODULOS[_on.seccion]);
}
function ocCentroCerrado() { // lo llama closeCentroCargas (centro-cargas.js)
  if (!_ocCentro) return;
  _ocCentro = false;
  document.getElementById('centro-overlay').classList.remove('on-encima');
  if (_on.abierto) onCargar(true);
}
// Los botones del encabezado: solo en estas campañas; «Actualizar datos», a quien puede cargar.
function ocPintarCabecera() {
  var ver = function (id, si) { var b = document.getElementById(id); if (b) b.classList.toggle('hidden', !si); };
  ver('on-export-btn', ocHay()); ver('on-actualizar-btn', !!onFicha().comoSiempre && typeof canLoadAnyModule === 'function' && canLoadAnyModule());
}

if (typeof module !== 'undefined' && module.exports) module.exports = { ocMesUnico: ocMesUnico, ocLeerGlobo: ocLeerGlobo, ocTablaDeGlobos: ocTablaDeGlobos, ocVariacionHtml: ocVariacionHtml, OC_HOJAS: OC_HOJAS, OC_MODULOS: OC_MODULOS };
