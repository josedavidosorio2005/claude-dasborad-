// orlant-nuevo-salida-logic.js — «Tráfico Outbound» del ORLANT nuevo (15/12/2026): los cálculos de la pestaña de salida del
// HTML de Edwin (Plataforma_Llamadas_Orlant, 15/12) sobre `salida` de /api/orlant/nuevo/datos. Sin DOM: lo usan
// orlant-nuevo-salida.js (navegador) y las pruebas (Node).
//
// Reglas del HTML:
//  - Llamadas de salida = marcación manual + campaña (CDR de llamadas). Chats de salida = chats sin skill (CDR de WhatsApp).
//  - Contactabilidad = contestadas ÷ (contestadas + no contestadas), según la tipificación. Una tipificación que no está en
//    ninguna de las dos listas queda «sin clasificar» y no cuenta hasta que alguien la clasifique (botón «Codificaciones»).
//    Cada canal tiene su clasificación y se guarda en el navegador, como en el HTML.
//  - TMO de llamadas = Σ duración ÷ todas las realizadas. Talk = Σ duración ÷ contestadas.
//  - TMO de WhatsApp = Σ tiempo con el asesor ÷ chats con ese tiempo, sin los de 24 h o más (igual que en Inbound).
//  - Citas agendadas = los mismos códigos de la tasa de agenda de Inbound (`agendaCodigos`).
// Diferencia con el HTML (decisión del usuario del 10/12/2026 para todo el tablero): domingos y festivos se muestran como llegan.
'use strict';

var _onSalL = typeof onFechaOk === 'function' ? { onFechaOk: onFechaOk } : require('./orlant-nuevo-logic.js');

var ON_SAL_NO = ['BUZON', 'NO_CONTESTAN', 'FUERA_DE_SERVICIO', 'LLAMADA_MUDA'];
var ON_SAL_SI = ['-', 'AGENDADA_INCONEXION', 'AGENDA_NUTRICION', 'CITA_CANCELADA', 'CONFIRMACION_CITA', 'FAMILIAR_TOMA_MENSAJE',
  'INFORMACION_3P', 'INFORMACION_ADELANTAR_CITA', 'INFORMACION_ARL', 'INFORMACION_AUDIFONOS', 'INFORMACION_AUDIFONOS_IMPLANTES',
  'INFORMACION_AUDIFONOS_MANTENIMIENTO', 'INFORMACION_AUDIOLOGIA_AUDIFONOS', 'INFORMACION_EPS', 'INFORMACION_GENERAL_',
  'ORDEN_VENCIDA_SIN_AUTORIZACION', 'PACIENTE_ATENDIDO', 'PACIENTE_CUELGA_LA_LLAMADA', 'PACIENTE_FALLECIDO', 'PACIENTE_NO_ACEPTA_CITA',
  'PACIENTE_SOLICITA_VOLVER_A_LLAMAR', 'REPROGRAMACION_DE_CITA', 'SIN_AGENDA_OTOLOGIA_CONTROL', 'SIN_AGENDA_OTORRINO_REGIMEN_PAC',
  'SIN_AGENDA_RINOLOGIA', 'TARIFA_VERTIGO_EQUILIBRIO', 'TARIFA_VHIT', 'TELEFONO_EQUIVOCADO', 'TIMEOUTACW', 'TRANSFERENCIA_AGENTE'];

function onSalCfgInicial() { return { no: ON_SAL_NO.slice(), si: ON_SAL_SI.slice() }; }
// Lo guardado en el navegador solo vale si tiene la forma esperada; si no, las listas del HTML.
function onSalCfgLeer(texto) {
  try {
    var v = JSON.parse(texto), ok = function (l) { return Array.isArray(l) && l.every(function (c) { return typeof c === 'string'; }); };
    if (v && ok(v.no) && ok(v.si)) return { no: v.no, si: v.si };
  } catch (e) { /* vacío o dañado */ }
  return onSalCfgInicial();
}
function onSalCod(t) { return String(t == null ? '' : t).trim().toUpperCase() || '-'; }
function onSalClase(t, cfg) { var c = onSalCod(t); return cfg.no.indexOf(c) !== -1 ? 'no' : cfg.si.indexOf(c) !== -1 ? 'si' : 'nc'; }
function onSalClasificar(cfg, cod, clase) {
  var fuera = function (c) { return c !== cod; }, r = { no: cfg.no.filter(fuera), si: cfg.si.filter(fuera) };
  if (r[clase]) r[clase].push(cod);
  return r;
}

// Filas del canal con la misma forma: { d, t, n, m (manuales), c (campaña), seg }.
function onSalFilas(salida, canal) {
  var l = (salida && salida[canal]) || [];
  return canal === 'wpp' ? l.map(function (r) { return { d: r[0], t: r[1], n: r[2], m: 0, c: 0, seg: 0 }; })
    : l.map(function (r) { return { d: r[0], t: r[1], n: r[2] + r[3], m: r[2], c: r[3], seg: r[4] }; });
}
function _onSalCero() { return { n: 0, m: 0, c: 0, si: 0, no: 0, nc: 0, ag: 0, seg: 0, segSi: 0, tn: 0, ts: 0, tx: 0 }; }
function _onSalCerrar(x, canal) {
  var cl = x.si + x.no;
  x.contacto = cl ? x.si / cl * 100 : null;
  x.tasa = x.si ? x.ag / x.si * 100 : null;
  x.tmo = canal === 'wpp' ? (x.tn ? x.ts / x.tn : null) : x.n ? x.seg / x.n : null;
  x.talk = canal !== 'wpp' && x.si ? x.segSi / x.si : null;
  return x;
}
// Total y serie (por día o por mes) de un canal con los filtros de fecha. null si no hay nada en el periodo.
function onSalResumen(salida, canal, f, cfg, agendaCodigos, porMes) {
  var T = _onSalCero(), P = {};
  var punto = function (d) { var k = porMes ? d.slice(0, 7) : d; return P[k] || (P[k] = _onSalCero()); };
  onSalFilas(salida, canal).forEach(function (r) {
    if (!_onSalL.onFechaOk(r.d, f)) return;
    var cl = onSalClase(r.t, cfg), ag = (agendaCodigos || []).indexOf(onSalCod(r.t)) !== -1;
    [T, punto(r.d)].forEach(function (x) {
      x.n += r.n; x.m += r.m; x.c += r.c; x.seg += r.seg; x[cl] += r.n;
      if (cl === 'si') x.segSi += r.seg;
      if (ag) x.ag += r.n;
    });
  });
  if (!T.n) return null;
  if (canal === 'wpp') ((salida && salida.tmo) || []).forEach(function (r) {
    if (!_onSalL.onFechaOk(r[0], f)) return;
    var k = porMes ? r[0].slice(0, 7) : r[0];
    [T].concat(P[k] ? [P[k]] : []).forEach(function (x) { x.tn += r[1]; x.ts += r[2]; x.tx += r[3]; });
  });
  return { total: _onSalCerrar(T, canal), serie: Object.keys(P).sort().map(function (k) { var x = _onSalCerrar(P[k], canal); x.k = k; return x; }) };
}
// ── No conectadas (reporte «5. Detalle de las llamadas para las no conectadas» de Wolkvox) ──
// No están en el CDR de llamadas: no suman en «Llamadas realizadas» ni en la contactabilidad. Tiempo invertido = segundos
// de timbre (RING_TIME). Un resultado o un timbre sin guardar (null) es «sin dato», nunca 0.
var ON_NC_RES = [['CANCEL', 'Cancelada antes de contestar', 'canceladas'], ['NOANSWER', 'No contestaron', 'no contestaron'], ['CHANUNAVAIL', 'Canal no disponible', 'canal no disponible'], ['BUSY', 'Ocupado', 'ocupado']];
var ON_NC_TRAMOS = ['0 s', '1 a 5 s', '6 a 10 s', '11 a 15 s', '16 a 20 s', '21 a 30 s', '31 a 40 s', '41 a 50 s', '51 a 59 s', '60 s o más'];
function onNcRes(k) {
  for (var i = 0; i < ON_NC_RES.length; i++) if (ON_NC_RES[i][0] === k) return { i: i, n: ON_NC_RES[i][1], corto: ON_NC_RES[i][2] };
  return k == null ? { i: 99, n: 'Sin resultado guardado', corto: 'sin resultado' } : { i: 98, n: k, corto: k };
}
// Un día con 30 llamadas manuales o más y ninguna no conectada es un día sin cargar, no un día en cero (lo normal es 1 de cada 4
// intentos). Con menos llamadas sí puede ser un 0 real (sábados cortos), y no se avisa.
var ON_NC_MIN_MANUAL = 30;
function _onNcCero() { return { n: 0, seg: 0, nt: 0, r: {} }; }
function _onNcSumar(o, x) { o.n += x[3]; o.seg += x[4]; o.nt += x[5]; var k = x[2] == null ? '' : x[2]; o.r[k] = (o.r[k] || 0) + x[3]; }
function _onNcLista(o) {
  return Object.keys(o).map(function (k) { return Object.assign({ k: k, prom: o[k].nt ? o[k].seg / o[k].nt : null }, o[k]); });
}
// -> null sin filas en el periodo. total, porRes (orden fijo), serie (día o mes), porAsesor (de más a menos), tramos de timbre
// de las canceladas, faltan (días con salida manual y sin cargar) y manual: no conectadas ÷ (marcación manual del CDR + no conectadas), solo en los días con las dos bases.
function onSalNc(salida, f, porMes) {
  var nc = salida && salida.nc, T = _onNcCero(), R = {}, P = {}, A = {}, dia = {}, man = {};
  ((nc && nc.r) || []).forEach(function (x) {
    if (!_onSalL.onFechaOk(x[0], f)) return;
    var per = porMes ? x[0].slice(0, 7) : x[0], res = x[2] == null ? '' : x[2], ase = nc.a[x[1]];
    [T, R[res] = R[res] || _onNcCero(), P[per] = P[per] || _onNcCero(), A[ase] = A[ase] || _onNcCero()].forEach(function (o) { _onNcSumar(o, x); });
    dia[x[0]] = (dia[x[0]] || 0) + x[3];
  });
  if (!T.n) return null;
  var porDia = {}; ((salida && salida.call) || []).forEach(function (r) { if (_onSalL.onFechaOk(r[0], f)) porDia[r[0]] = (porDia[r[0]] || 0) + r[2]; });
  Object.keys(porDia).forEach(function (d) { if (porDia[d] && dia[d]) man[d] = porDia[d]; });
  var faltan = Object.keys(porDia).filter(function (d) { return !dia[d] && porDia[d] >= ON_NC_MIN_MANUAL; }).sort();
  var ds = Object.keys(man).sort(), m = 0, n = 0; ds.forEach(function (d) { m += man[d]; n += dia[d]; });
  var tr = ON_NC_TRAMOS.map(function () { return 0; });
  ((nc && nc.t) || []).forEach(function (x) { if (_onSalL.onFechaOk(x[0], f)) x[1].forEach(function (v, i) { tr[i] += v; }); });
  T.prom = T.nt ? T.seg / T.nt : null;
  return {
    total: T, tramos: tr, faltan: faltan,
    porRes: _onNcLista(R).sort(function (a, b) { return onNcRes(a.k || null).i - onNcRes(b.k || null).i || b.n - a.n; }),
    serie: _onNcLista(P).sort(function (a, b) { return a.k < b.k ? -1 : 1; }),
    porAsesor: _onNcLista(A).sort(function (a, b) { return b.n - a.n || a.k.localeCompare(b.k, 'es'); }),
    manual: ds.length ? { pct: n / (m + n) * 100, dias: ds.length, desde: ds[0], hasta: ds[ds.length - 1] } : null,
  };
}
// Todas las tipificaciones del canal (aunque no salgan en el periodo) con su clase y lo que suman en el periodo: primero las
// que faltan por clasificar, después las no contestadas y las contestadas; de mayor a menor.
function onSalCodigos(salida, canal, f, cfg) {
  var cnt = {}, orden = { nc: 0, no: 1, si: 2 };
  onSalFilas(salida, canal).forEach(function (r) { var c = onSalCod(r.t); cnt[c] = (cnt[c] || 0) + (_onSalL.onFechaOk(r.d, f) ? r.n : 0); });
  return Object.keys(cnt).map(function (c) { return { cod: c, n: cnt[c], clase: onSalClase(c, cfg) }; })
    .sort(function (a, b) { return orden[a.clase] - orden[b.clase] || b.n - a.n || a.cod.localeCompare(b.cod); });
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { ON_SAL_NO: ON_SAL_NO, ON_SAL_SI: ON_SAL_SI, onSalCfgInicial: onSalCfgInicial, onSalCfgLeer: onSalCfgLeer, onSalCod: onSalCod, onSalClase: onSalClase,
    onSalClasificar: onSalClasificar, onSalFilas: onSalFilas, onSalResumen: onSalResumen, onSalCodigos: onSalCodigos,
    ON_NC_TRAMOS: ON_NC_TRAMOS, onNcRes: onNcRes, onSalNc: onSalNc };
}
