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
    onSalClasificar: onSalClasificar, onSalFilas: onSalFilas, onSalResumen: onSalResumen, onSalCodigos: onSalCodigos };
}
