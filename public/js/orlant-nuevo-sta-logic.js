// orlant-nuevo-sta-logic.js — sección «STA» del ORLANT nuevo (pedido de Edwin, 21/12/2026: con el diseño del tablero).
// Cálculos puros sobre lo que manda GET /orlant/sta/estado?vista=cliente (casos recortados, sin número de autorización ni
// datos del paciente). Son los de «Gráficas» de Gestión STA (orlant-sta-app.js, pintarGraficas): las mismas cifras.
// Doble modo: globales en el navegador y require() en Node (pruebas).
'use strict';

var _onStaDias = typeof diasHabilesGrafica === 'function' ? diasHabilesGrafica : require('./orlant-dias-habiles.js').diasHabilesGrafica;
var ON_STA_PARTES = ['Gestionado', 'Pendiente', 'Sin asignar', 'Fuera de gestión'];
var ON_STA_SIN = '(vacío)';
function _staTxt(v) { return String(v == null ? '' : v).replace(/\s+/g, ' ').trim() || ON_STA_SIN; }

// -> { casos, gestiones, agentes: { id: nombre }, efectivas, hoy (AAAA-MM-DD), festivos }. Una gestión = un caso gestionado, más las
// del histórico que cuentan (_prev), cada una con su asesor, su codificación, su fecha y su caso (la posición en «casos»).
function onStaPreparar(r) {
  var casos = [], gest = [], ag = {}, ef = {};
  ((r && r.config && r.config.efectivas) || []).forEach(function (t) { ef[t] = 1; });
  ((r && r.agentes) || []).forEach(function (a) { ag[String(a.id)] = a.nombre; });
  ((r && r.casos) || []).forEach(function (c) {
    var b = { ent: _staTxt(c.Entidad), serv: _staTxt(c.Servicio), est: _staTxt(c.Estado), cups: _staTxt(c['Descripcion Cups']) };
    var id = c._agente == null ? '' : String(c._agente);
    var parte = c._estado === 'gestionado' ? 0 : c._estado === 'fuera' ? 3 : id ? 1 : 2;
    casos.push(Object.assign({ ag: id, parte: parte }, b));
    var suma = function (a, tipi, fg, citas) { gest.push(Object.assign({ caso: casos.length - 1, ag: a == null ? '' : String(a), tipi: _staTxt(tipi), ef: !!ef[tipi], fg: String(fg || ''), d: String(fg || '').slice(0, 10), citas: Number(citas) || 0 }, b)); };
    if (parte === 0) suma(c._agente, c._tipi, c._fg, c._citas);
    (c._prev || []).forEach(function (p) { if (p && p.cuenta && p.fg) suma(p.agente, p.tipi, p.fg, p.citas); });
  });
  return { casos: casos, gestiones: gest, agentes: ag, efectivas: Object.keys(ef), hoy: String((r && r.ahora) || '').slice(0, 10), festivos: (r && r.festivos) || [] };
}
// Meses con gestión, del más nuevo al más viejo; el mes en curso siempre está (como Gestión STA).
function onStaMeses(S) {
  var o = {};
  if (S.hoy) o[S.hoy.slice(0, 7)] = 1;
  S.gestiones.forEach(function (g) { if (/^\d{4}-\d{2}-\d{2}$/.test(g.d)) o[g.d.slice(0, 7)] = 1; });
  return Object.keys(o).sort().reverse();
}
function onStaRangoMes(m) {
  if (!m) return ['', ''];
  return [m + '-01', m + '-' + String(new Date(Date.UTC(Number(m.slice(0, 4)), Number(m.slice(5, 7)), 0)).getUTCDate()).padStart(2, '0')];
}
// Filtros: { ag, ent, serv, desde, hasta }. Entidad y servicio van en todo; asesor y fechas, solo en las gestiones.
function onStaBase(S, f) { return S.casos.filter(function (c) { return (!f.ent || c.ent === f.ent) && (!f.serv || c.serv === f.serv); }); }
function onStaGestiones(S, f) {
  return S.gestiones.filter(function (g) {
    return (!f.ent || g.ent === f.ent) && (!f.serv || g.serv === f.serv) && (!f.ag || g.ag === f.ag) && (!f.desde || g.d >= f.desde) && (!f.hasta || g.d <= f.hasta);
  });
}
function _staSuma(l, k) { return l.reduce(function (t, x) { return t + x[k]; }, 0); }
// Tarjetas: agendas = citas brindadas; efectividad = citas ÷ gestiones.
function onStaResumen(S, f) {
  var g = onStaGestiones(S, f), base = onStaBase(S, f), citas = _staSuma(g, 'citas');
  return {
    gestiones: g.length, citas: citas, efectividad: g.length ? citas / g.length * 100 : null,
    pendientes: base.filter(function (c) { return c.parte === 1 && (!f.ag || c.ag === f.ag); }).length,
    sinAsignar: base.filter(function (c) { return c.parte === 2; }).length,
  };
}
// Por día o por mes: [{ k, n, citas, pct }]. filas: [{ d, n, citas }]. Por día, solo los hábiles hasta hoy (Edwin y Jairo, 22/12/2026):
// uno sin gestión sale en 0, y lo de un sábado, un domingo o un festivo se suma al siguiente (orlant-dias-habiles.js). El porcentaje sale
// de los totales de cada día. Por mes, cada gestión cuenta en el mes de su propia fecha.
function onStaSerie(S, f, porMes) {
  return onSerieSeguida(onStaGestiones(S, f).map(function (x) { return { d: x.d, n: 1, citas: x.citas }; }), f, S.hoy, porMes, S.festivos);
}
function onSerieSeguida(filas, f, hoy, porMes, festivos) {
  var g = filas.filter(function (x) { return /^\d{4}-\d{2}-\d{2}$/.test(x.d); }), o = {}, claves = [], clave;
  if (!g.length) return [];
  var ds = g.map(function (x) { return x.d; }).sort(), ultimo = ds[ds.length - 1], ini = f.desde || ds[0], fin = f.hasta || ultimo;
  if (hoy && fin > hoy) fin = ultimo > hoy ? ultimo : hoy;
  if (porMes) {
    clave = function (d) { return d.slice(0, 7); };
    for (var m = clave(ini); m <= clave(fin) && claves.length < 40; m = new Date(Date.UTC(Number(m.slice(0, 4)), Number(m.slice(5, 7)), 1)).toISOString().slice(0, 7)) claves.push(m);
  } else {
    var H = _onStaDias(ds, { desde: ini, hasta: fin, tope: !hoy || (f.hasta && f.hasta < hoy) ? fin : hoy, festivos: festivos });
    clave = function (d) { return H.de[d]; };
    claves = H.dias;
  }
  claves.forEach(function (k) { o[k] = { n: 0, citas: 0 }; });
  g.forEach(function (x) { var k = clave(x.d), p = o[k] = o[k] || { n: 0, citas: 0 }; p.n += x.n; p.citas += x.citas; });
  return Object.keys(o).sort().map(function (k) { return { k: k, n: o[k].n, citas: o[k].citas, pct: o[k].n ? o[k].citas / o[k].n * 100 : null }; });
}
function _staOrden(a, b) { return b.n - a.n || a.nombre.localeCompare(b.nombre, 'es'); }
// Codificación: TODAS, de mayor a menor, cada una con sus servicios y su cantidad (el desglose que se abre al tocarla).
function onStaCodificacion(S, f) {
  var g = onStaGestiones(S, f), o = {};
  g.forEach(function (x) { var c = o[x.tipi] = o[x.tipi] || { nombre: x.tipi, n: 0, s: {} }; c.n++; c.s[x.serv] = (c.s[x.serv] || 0) + 1; });
  return {
    total: g.length,
    filas: Object.keys(o).map(function (k) {
      var c = o[k];
      return { nombre: c.nombre, n: c.n, pct: c.n / g.length * 100,
        servicios: Object.keys(c.s).map(function (s) { return { nombre: s, n: c.s[s], pct: c.s[s] / c.n * 100 }; }).sort(_staOrden) };
    }).sort(_staOrden),
  };
}
// Las gestiones de una codificación en un servicio: las que suma su número en el desglose. De ellas salen «Ver gestiones» (en el
// servidor) y «Descripción CUPS» (aquí): cuántas hay de cada descripción, de mayor a menor.
function onStaDelServicio(S, f, cod, serv) { return onStaGestiones(S, f).filter(function (g) { return g.tipi === cod && g.serv === serv; }); }
function onStaCups(S, f, cod, serv) {
  var o = {};
  onStaDelServicio(S, f, cod, serv).forEach(function (g) { o[g.cups] = (o[g.cups] || 0) + 1; });
  return Object.keys(o).map(function (k) { return { nombre: k, n: o[k] }; }).sort(_staOrden);
}
// Gestiones, o agendas (solo las efectivas), por 'ent' o 'serv'. Agendas: el mayor entre casos agendados y citas (Edwin, 27/11).
function onStaPor(S, f, campo, agendas) {
  var o = {};
  onStaGestiones(S, f).forEach(function (g) {
    if (agendas && !g.ef) return;
    var x = o[g[campo]] = o[g[campo]] || { casos: 0, citas: 0 }; x.casos++; x.citas += g.citas;
  });
  return Object.keys(o).map(function (k) { return { nombre: k, n: agendas ? Math.max(o[k].casos, o[k].citas) : o[k].casos }; }).sort(_staOrden);
}
// Por asesor: gestiones, agendas (como arriba) y efectividad (citas de las efectivas ÷ gestiones). Solo asesores conocidos.
function onStaAsesores(S, f) {
  var o = {};
  onStaGestiones(S, f).forEach(function (g) {
    if (!S.agentes[g.ag]) return;
    var x = o[g.ag] = o[g.ag] || { nombre: S.agentes[g.ag], gestiones: 0, casos: 0, citas: 0 };
    x.gestiones++; if (g.ef) { x.casos++; x.citas += g.citas; }
  });
  return Object.keys(o).map(function (k) { var x = o[k]; return { nombre: x.nombre, gestiones: x.gestiones, citas: x.citas, n: Math.max(x.casos, x.citas), pct: x.citas / x.gestiones * 100 }; }).sort(_staOrden);
}
// Toda la base por 'ent', 'serv', 'est' o 'cups', partida en ON_STA_PARTES: [{ nombre, n, partes: [4] }].
function onStaComposicion(S, f, campo) {
  var o = {};
  onStaBase(S, f).forEach(function (c) { var x = o[c[campo]] = o[c[campo]] || { nombre: c[campo], n: 0, partes: [0, 0, 0, 0] }; x.n++; x.partes[c.parte]++; });
  return Object.keys(o).map(function (k) { return o[k]; }).sort(_staOrden);
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { ON_STA_PARTES: ON_STA_PARTES, onStaTxt: _staTxt, onStaPreparar: onStaPreparar, onStaMeses: onStaMeses, onStaRangoMes: onStaRangoMes, onStaBase: onStaBase, onStaGestiones: onStaGestiones, onStaResumen: onStaResumen,
    onStaSerie: onStaSerie, onSerieSeguida: onSerieSeguida, onStaCodificacion: onStaCodificacion, onStaDelServicio: onStaDelServicio, onStaCups: onStaCups, onStaPor: onStaPor, onStaAsesores: onStaAsesores, onStaComposicion: onStaComposicion };
}
