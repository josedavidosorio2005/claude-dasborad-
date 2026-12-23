// orlant-sta-dashboard.js — Fase STA (parte 2, usuario 21/11/2026): las gráficas de «Gestión STA»
// dentro del Dashboard de ORLANT, pestaña «Gestión de la base STA» (panel sta_resumen_panel).
// Desde el 23/11 (pedido de Edwin) el panel monta la visual de «Gráficas» de Edwin (orlant-sta.js,
// staMontarCliente); el resumen de agregados sigue para destapar la pestaña y para «Exportar».
// Es lo que ve el CLIENTE de ORLANT (que no tiene la tarjeta «Gestión STA»); también el
// supervisor de ORLANT y los administrativos. Lee GET /api/orlant/sta/resumen, que solo trae
// agregados (ningún número de autorización, paciente ni asesor). Toda la base: no depende de «Meses».
// 22/12/2026 (pedido de Edwin): la pestaña lleva también «Inasistencia» y «Ordenamiento 3P» (solo totales, orlant-totales.js) como
// subpestañas, cada una cuando tiene datos, y entonces se llama «STA y gestiones proactivas» (23/12/2026). Lo de la STA no cambia.
'use strict';

// ── Lógica pura (se prueba en Node) ──
var STA_RES_PARTES = [['gestionado', 'Gestionados'], ['pendiente', 'Pendientes en bandejas'], ['sinAsignar', 'Sin asignar']];

function _staResNum(n) { return Number(n || 0).toLocaleString('es-CO'); }

// Indicadores de arriba, en el mismo orden que la pestaña Gráficas del HTML de Edwin.
function staResumenKpis(r) {
  r = r || {};
  return [
    { k: 'total', l: 'Casos en la base', v: _staResNum(r.total) },
    { k: 'gestionados', l: 'Gestionados', v: _staResNum(r.gestionados) },
    { k: 'agendas', l: 'Agendas (efectivas)', v: _staResNum(r.agendas) },
    { k: 'citas', l: 'Citas agendadas', v: _staResNum(r.citas) },
    { k: 'efectividad', l: 'Efectividad (citas ÷ gestiones)', v: String(r.efectividad || 0).replace('.', ',') + ' %' },
    { k: 'pendientes', l: 'Pendientes en bandejas', v: _staResNum(r.pendientes) },
    { k: 'sinAsignar', l: 'Sin asignar', v: _staResNum(r.sinAsignar) },
  ];
}

// {categoria: {gestionado, pendiente, sinAsignar}} -> filas ordenadas por total (desc); las que
// pasan de `max` se juntan en «Otros».
function staResumenCategorias(mapa, max) {
  max = max || 10;
  var filas = Object.keys(mapa || {}).map(function (k) {
    var x = mapa[k] || {};
    var f = { nombre: k, gestionado: x.gestionado || 0, pendiente: x.pendiente || 0, sinAsignar: x.sinAsignar || 0 };
    f.total = f.gestionado + f.pendiente + f.sinAsignar;
    return f;
  }).sort(function (a, b) { return b.total - a.total || a.nombre.localeCompare(b.nombre, 'es'); });
  if (filas.length > max + 1) {
    var resto = filas.slice(max);
    var otros = { nombre: 'Otros', gestionado: 0, pendiente: 0, sinAsignar: 0, total: 0 };
    resto.forEach(function (f) { otros.gestionado += f.gestionado; otros.pendiente += f.pendiente; otros.sinAsignar += f.sinAsignar; otros.total += f.total; });
    filas = filas.slice(0, max).concat([otros]);
  }
  return filas;
}

function staResumenTipis(porTipi) {
  return Object.keys(porTipi || {}).map(function (k) { return { nombre: k, n: porTipi[k] || 0 }; })
    .sort(function (a, b) { return b.n - a.n || a.nombre.localeCompare(b.nombre, 'es'); });
}

function staResumenDias(porDia) {
  return Object.keys(porDia || {}).sort().map(function (d) { var x = porDia[d] || {}; return { dia: d, gestiones: x.gestiones || 0, citas: x.citas || 0 }; });
}

// Filas para «Exportar» (solo agregados).
function staResumenFilasExport(r) {
  var out = [{ titulo: 'Gestión de la base STA · indicadores', tipo: 'tabla', filas: staResumenKpis(r).map(function (k) { return { Indicador: k.l, Valor: k.v }; }) }];
  var cat = function (titulo, mapa) {
    var f = staResumenCategorias(mapa, 1000);
    if (f.length) out.push({ titulo: titulo, tipo: 'tabla', filas: f.map(function (x) { return { Categoria: x.nombre, Gestionados: x.gestionado, Pendientes: x.pendiente, 'Sin asignar': x.sinAsignar, Total: x.total }; }) });
  };
  var t = staResumenTipis(r && r.porTipi);
  if (t.length) out.push({ titulo: 'Gestiones por tipificación', tipo: 'tabla', filas: t.map(function (x) { return { Tipificacion: x.nombre, Gestiones: x.n }; }) });
  var d = staResumenDias(r && r.porDia);
  if (d.length) out.push({ titulo: 'Gestiones y citas por día', tipo: 'tabla', filas: d.map(function (x) { return { Dia: x.dia, Gestiones: x.gestiones, Citas: x.citas }; }) });
  cat('Casos por entidad', r && r.porEntidad);
  cat('Casos por servicio', r && r.porServicio);
  cat('Casos por estado de la base', r && r.porEstado);
  return out;
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { staResumenKpis: staResumenKpis, staResumenCategorias: staResumenCategorias, staResumenTipis: staResumenTipis, staResumenDias: staResumenDias, staResumenFilasExport: staResumenFilasExport };
}

// ── Navegador ──
// hay: qué tienen la STA y los otros dos módulos; sub: la subpestaña que se ve; apps: los totales ya armados (se conservan al volver a
// pintar el tablero, con sus filtros).
var _staRes = { datos: null, hay: { sta: false, tot: null }, sub: 'sta', apps: {} };

function _staResCargar() {
  return apiRequest('GET', '/orlant/sta/resumen').then(function (r) { _staRes.datos = r; return r; });
}

// 11/12/2026 (pedido de Edwin): el STA del cliente pasó al ORLANT nuevo (sección «STA», orlant-nuevo.js) y aquí se
// dejó de destapar la pestaña «Gestión de la base STA». 14/12/2026 (reunión con Edwin): vuelve a verse también aquí,
// sin quitarla del nuevo. Se destapa solo si /orlant/sta/hay dice que hay base STA (mismos roles: admin completo y
// SUPERVISOR, CLIENTES_DASH y GERENCIA con ORLANT). En false se oculta otra vez sin borrar nada. «Gestión STA»
// (supervisor/admin) y el HTML de Edwin no dependen de esto.
var STA_PESTANA_EN_TABLERO_VIEJO = true;

// Al abrir el tablero: si la base STA tiene casos, se destapa la pestaña (en memoria).
// Lentitud 04/12 (parte 2): pregunta solo «¿hay?» (/hay); el resumen se pide al exportar.
function staResumenDestapar(tabs) {
  if (!STA_PESTANA_EN_TABLERO_VIEJO) return Promise.resolve([]); // 11/12: ni la pregunta (/hay) se hace
  var pedir = function (ruta) { return apiRequest('GET', ruta).catch(function () { return null; }); }; // sin permiso o sin red: como si no hubiera
  return Promise.all([pedir('/orlant/sta/hay'), pedir('/orlant/totales/hay')]).then(function (r) {
    _staRes.datos = null; _staRes.sub = 'sta'; _staRes.apps = {};
    _staRes.hay = { sta: !!(r[0] && r[0].hay === true), tot: r[1] };
    var subs = _staResSubs(), t = (tabs || []).find(function (x) { return x.key === 'sta_gestion'; });
    if (t && subs.length) { t.oculta = false; t.labelSta = t.labelSta || t.label; t.label = totNombre(subs, t.labelSta); }
    return [];
  }).catch(function () { return []; });
}
function _staResSubs() { return totSubpestanas(_staRes.hay.sta, _staRes.hay.tot); }

// Pedido de Edwin (23/11/2026): la MISMA visual de «Gráficas» del panel de Gestión STA (el código de
// Edwin: agendas por asesor, codificación general, efectividad por asesor, gestiones por día y análisis
// por campos de la base), de solo lectura, con sus filtros. Antes eran gráficas propias más simples.
async function _staResumenRenderPanel(p, i) {
  var host = document.getElementById('gd-p' + i); if (!host) return;
  var subs = _staResSubs();
  if (subs.some(function (x) { return x[0] !== 'sta'; })) return _staResSubpestanas(host, subs, p);
  return _staResMontarSta(host, p);
}
// La barra y, debajo, una subpestaña a la vez. La STA se monta la primera vez que se entra a ella, igual que cuando está sola.
function _staResSubpestanas(host, subs, p) {
  if (!subs.some(function (x) { return x[0] === _staRes.sub; })) _staRes.sub = subs[0][0];
  host.innerHTML = (subs.length < 2 ? '' : '<div class="gd-subtabs gd-sta-subs" aria-label="' + esc(totNombre(subs, 'STA')) + '">' + subs.map(function (x) {
    return '<button type="button" class="gd-subtab-btn" data-sta-sub="' + x[0] + '">' + esc(x[1]) + '</button>';
  }).join('') + '</div>') + '<div class="sta-res-de-sta"></div><div class="sta-res-de-tot"></div>';
  var deSta = host.querySelector('.sta-res-de-sta'), deTot = host.querySelector('.sta-res-de-tot');
  var ver = function (sub) {
    _staRes.sub = sub;
    Array.prototype.forEach.call(host.querySelectorAll('[data-sta-sub]'), function (b) { b.classList.toggle('on', b.dataset.staSub === sub); });
    deSta.hidden = sub !== 'sta'; deTot.hidden = sub === 'sta';
    if (sub === 'sta') return deSta.querySelector('.sta-res-app') ? null : _staResMontarSta(deSta, p);
    var app = _staRes.apps[sub] = _staRes.apps[sub] || totCrear(sub);
    deTot.textContent = '';
    deTot.appendChild(app.el);
    app.mostrar();
  };
  if (subs.length > 1) host.firstElementChild.addEventListener('click', function (ev) { var b = ev.target.closest('[data-sta-sub]'); if (b && b.dataset.staSub !== _staRes.sub) ver(b.dataset.staSub); });
  return ver(_staRes.sub);
}
async function _staResMontarSta(host, p) {
  host.innerHTML = '<div class="aurora-card"><div class="aurora-card-title">' + esc(p.titulo || 'Gestión de la base STA') + '</div><div class="loading-state"><span class="spinner" aria-hidden="true"></span>Cargando…</div></div>';
  if (typeof staMontarCliente !== 'function' || typeof staCrearApp !== 'function') {
    host.innerHTML = '<div class="aurora-card"><div class="gd-vacio" role="status">No se pudo abrir la visual de Gestión STA.</div></div>';
    return;
  }
  var cont = document.createElement('div');
  cont.className = 'sta-res-app';
  try {
    host.innerHTML = '';
    host.appendChild(cont);
    await staMontarCliente(cont);
  } catch (e) {
    if (cont.parentNode === host) host.innerHTML = '<div class="aurora-card"><div class="gd-vacio" role="status">No se pudo leer la base STA.</div></div>';
  }
}

async function _gdExportarStaResumen() {
  var r = _staRes.datos;
  if (!r) { try { r = await _staResCargar(); } catch (e) { r = null; } }
  var otros = _staResSubs().filter(function (x) { return x[0] !== 'sta'; }), out = [];
  if (r && r.total) out = staResumenFilasExport(r);
  else if (!otros.length || _staRes.hay.sta) out = [{ titulo: 'Gestión de la base STA', tipo: 'aviso', filas: [], mensaje: 'Todavía no hay casos en la base STA.' }];
  // Inasistencia y Ordenamiento 3P: también toda la base, sin los filtros de su subpestaña.
  for (var i = 0; i < otros.length; i++) {
    try { out = out.concat(totFilasExport(await apiRequest('GET', '/orlant/totales/' + otros[i][0]))); }
    catch (e) { out.push({ titulo: otros[i][1], tipo: 'aviso', filas: [], mensaje: 'No se pudieron leer los totales de ' + otros[i][1] + '.' }); }
  }
  return out;
}
