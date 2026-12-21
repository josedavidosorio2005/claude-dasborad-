// orlant-nuevo-logic.js — «ORLANT nuevo» (10/12/2026): los cálculos del tablero de Edwin
// (Plataforma_Llamadas_Orlant.html) sobre los datos reales de /api/orlant/nuevo/datos. Sin DOM: lo
// usan orlant-nuevo.js (navegador) y las pruebas (Node).
//
// Diferencias con el HTML, decididas por el usuario el 10/12/2026 (se cambian si Edwin dice otra cosa):
//  - TMO: el AHT del Flujo, que en ORLANT sale del CDR (entrada = `inbound` + «otro»).
//  - Talk promedio: CDR de entrada = `inbound` + «otro» (el HTML cuenta solo `inbound`).
//  - Ocupación: la de la plataforma (Σ ocupado ÷ Σ base de agent_1, fórmula de Wolkvox), aprobada por Edwin el 03/12.
//  - Domingos y festivos: se muestran tal como llegan (el HTML los quita).
//  - Un dato que no llegó (NS, ASA, AHT de un día) no cuenta como 0: el promedio se pondera solo con los días que lo traen.
//  - WhatsApp (fase 2): la ocupación es la de la plataforma (decisión del 07/12/2026) y el TMO sale del tramo de cada chat
//    con el asesor que ya guarda esa ocupación (TIME_ON_AGENT de chat_1), con la cola de su tipificación.
//  - Agendas (fase 3): asesor y línea los mismos de la pestaña Agendas (base cruda: usuario y código de entidad; formato
//    anterior: los del archivo), sin «Particular». Inasistencia: la base es mensual y sin línea (un día o un rango toman el mes completo).
//  - Calidad (fase 4): el HTML de llamadas no la trae; es la pestaña Calidad de ORLANT (los monitoreos de la plataforma).
'use strict';

var ON_METAS = { n20: 80, pb: 5, ocuMin: 75, ocuMax: 85 };

// Las 3 líneas de entrada (por el nombre del skill) y su nombre en pantalla.
function onLineaDeSkill(s) {
  var n = String(s == null ? '' : s).normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase();
  if (n.indexOf('3P') !== -1) return '3P';
  if (n.indexOf('REGIMEN') !== -1) return 'REGIMEN';
  if (n.indexOf('GENERAL') !== -1) return 'GENERAL';
  return null;
}
var ON_LINEA_NOMBRE = { '3P': 'Línea 3P', GENERAL: 'Línea General', REGIMEN: 'Regímenes Especiales' };
var ON_LINEA_ORDEN = { '3P': 1, GENERAL: 2, REGIMEN: 3 };
function onNombreSkill(s) { var l = onLineaDeSkill(s); return l ? ON_LINEA_NOMBRE[l] : String(s); }
function onOrdenSkills(lista) {
  return lista.slice().sort(function (a, b) { return (ON_LINEA_ORDEN[onLineaDeSkill(a)] || 9) - (ON_LINEA_ORDEN[onLineaDeSkill(b)] || 9) || String(a).localeCompare(String(b)); });
}
// Botones rápidos: Todas, Línea 3P, Línea General (= General + Regímenes Especiales, como el HTML).
function onSkillsDeGrupo(grupo, skills) {
  if (grupo === '3p') return skills.filter(function (s) { return onLineaDeSkill(s) === '3P'; });
  if (grupo === 'gen') return skills.filter(function (s) { var l = onLineaDeSkill(s); return l === 'GENERAL' || l === 'REGIMEN'; });
  return skills.slice();
}
function onGrupoActivo(sel, skills) {
  var igual = function (a) { return a.length === sel.length && a.every(function (x) { return sel.indexOf(x) !== -1; }); };
  if (igual(skills)) return 'all';
  if (igual(onSkillsDeGrupo('3p', skills))) return '3p';
  if (igual(onSkillsDeGrupo('gen', skills))) return 'gen';
  return null;
}
// Líneas de agenda que tocan los skills elegidos (las agendas solo distinguen 3P y General).
function onLineasAgenda(sel) {
  var o = {};
  sel.forEach(function (s) { var l = onLineaDeSkill(s); if (l === '3P') o['3P'] = true; else if (l) o.GENERAL = true; });
  return o;
}

// Colas de WhatsApp (fase 2): nombre en pantalla como el HTML, orden fijo y cuáles son de entrada (sin Confirmaciones).
function _onNorm(s) { return String(s == null ? '' : s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, ' ').trim().toUpperCase(); }
var ON_COLA_NOMBRE = { 'WHATSAPP ORLANT 3P': 'WhatsApp 3P', 'WHATSAPP ORLANT GENERAL': 'WhatsApp General', 'WHATSAPP AUDIFONOS': 'WhatsApp Audífonos',
  'WHATSAPP FONOAUDIOLOGIA': 'WhatsApp Fonoaudiología', 'WHATSAPP FONIATRIA': 'WhatsApp Foniatría', CONFIRMACIONES: 'Confirmaciones' };
var ON_COLA_ORDEN = ['WHATSAPP ORLANT 3P', 'WHATSAPP ORLANT GENERAL', 'WHATSAPP AUDIFONOS', 'WHATSAPP FONOAUDIOLOGIA', 'WHATSAPP FONIATRIA', 'CONFIRMACIONES'];
// Una cola sin nombre fijo sale con mayúscula inicial en cada palabra; «WhatsApp» siempre así (11/12/2026: «Whatsapp
// Pautas» → «WhatsApp Pautas»). Solo cambia lo que se muestra: la cola guardada (y los filtros) siguen con su nombre.
function onNombreCola(s) {
  var n = ON_COLA_NOMBRE[_onNorm(s)];
  return n || String(s == null ? '' : s).toLowerCase().replace(/(^|\s)\S/g, function (c) { return c.toUpperCase(); }).replace(/\bWhatsapp\b/g, 'WhatsApp');
}
function onOrdenColas(lista) {
  var pos = function (s) { var i = ON_COLA_ORDEN.indexOf(_onNorm(s)); return i === -1 ? 99 : i; };
  return lista.slice().sort(function (a, b) { return pos(a) - pos(b) || String(a).localeCompare(String(b)); });
}
function onColaEntrada(s) { var n = _onNorm(s); return n.indexOf('WHATSAPP') !== -1 && n.indexOf('CONFIRMACION') === -1 && n.indexOf('SALIDA') === -1; }
// Nombre de una línea según el canal ('call' o 'wpp').
function onNombreLinea(s, canal) { return canal === 'wpp' ? onNombreCola(s) : onNombreSkill(s); }
// Motivo como el HTML: «_» por espacio y «-» / «---» = «Sin tipificar».
function onNombreMotivo(m) {
  var t = String(m == null ? '' : m).trim();
  return t === '' || t === '-' || t === '---' ? 'Sin tipificar' : t.replace(/_/g, ' ').replace(/\s+/g, ' ').trim();
}

// ¿La fecha entra en los filtros de fecha? (año, meses, día, desde, hasta). `dia` es «AAAA-MM-DD» (con un mes
// elegido) o el número de día «7» (con varios meses), como el HTML.
function onFechaOk(d, f) {
  d = String(d || '').slice(0, 10);
  if (!d) return false;
  if (f.anio && d.slice(0, 4) !== String(f.anio)) return false;
  if (f.meses && f.meses.length && f.meses.indexOf(d.slice(0, 7)) === -1) return false;
  if (f.dia) { if (String(f.dia).length > 2) { if (d !== f.dia) return false; } else if (Number(d.slice(8)) !== Number(f.dia)) return false; }
  if (f.desde && d < f.desde) return false;
  if (f.hasta && d > f.hasta) return false;
  return true;
}
function onFiltrarFlujo(call, f) {
  return (call || []).filter(function (r) { return f.lineas.indexOf(r.s) !== -1 && onFechaOk(r.d, f); });
}

// Agregado del Flujo (fórmulas del HTML): NS ponderado por recibidas, ASA y AHT por contestadas, ATA por abandonadas.
function onAgregar(rows) {
  // `b` puede no venir (WhatsApp cargado a mano sin abandonados): el abandono sale solo de las filas que lo traen.
  var t = { i: 0, a: 0, b: 0, iB: 0, hayB: false, dias: {} };
  var p = { n10: [0, 0], n20: [0, 0], n30: [0, 0], asa: [0, 0], ata: [0, 0], aht: [0, 0] };
  var suma = function (k, v, w) { if (v != null && isFinite(v) && w > 0) { p[k][0] += v * w; p[k][1] += w; } };
  (rows || []).forEach(function (r) {
    t.i += r.i; t.a += r.a; t.dias[r.d] = 1;
    if (r.b != null) { t.b += r.b; t.iB += r.i; t.hayB = true; }
    suma('n10', r.n10, r.i); suma('n20', r.n20, r.i); suma('n30', r.n30, r.i);
    suma('asa', r.asa, r.a); suma('aht', r.aht, r.a); suma('ata', r.ata, r.b);
  });
  var pr = function (k) { return p[k][1] ? p[k][0] / p[k][1] : null; };
  return {
    i: t.i, a: t.a, b: t.hayB ? t.b : null, dias: Object.keys(t.dias).length,
    pa: t.i ? t.a / t.i * 100 : null, pb: t.iB ? t.b / t.iB * 100 : null,
    n10: pr('n10'), n20: pr('n20'), n30: pr('n30'), asa: pr('asa'), ata: pr('ata'), aht: pr('aht'),
    // Atendidas en ≤ 20 s (cantidad), como el HTML: NS 20 s × recibidas.
    a20: p.n20[1] ? p.n20[0] / 100 : null,
  };
}

// Tasa de agenda = tipificaciones de agenda del CDR (mismos skills y días) ÷ atendidas. Sin CDR para esos días: null.
function onAgendasCdr(rows, mot, codigos) {
  if (!rows || !rows.length) return null;
  var claves = {}; rows.forEach(function (r) { claves[r.s + '|' + r.d] = 1; });
  var cods = (codigos || []).map(function (c) { return String(c).trim().toUpperCase(); });
  var n = 0, hay = false;
  (mot || []).forEach(function (m) {
    if (!claves[m[0] + '|' + m[1]]) return;
    hay = true;
    if (cods.indexOf(String(m[2] || '').trim().toUpperCase()) !== -1) n += m[3];
  });
  return hay ? n : null;
}
// Atendidas con las que se compara la tasa de agenda: en WhatsApp, solo las colas de entrada (Confirmaciones no tiene CDR de
// entrada, y en el HTML no está; contarla bajaba la tasa).
function onAtendidasTasa(rows, canal) {
  return onAgregar(canal === 'wpp' ? (rows || []).filter(function (r) { return onColaEntrada(r.s); }) : rows).a;
}
// Número de asesores = asesores distintos que registraron agendas esos días, en la línea de los skills elegidos.
function onAsesoresAgenda(rows, agd, sel) {
  if (!rows || !rows.length) return null;
  var dias = {}; rows.forEach(function (r) { dias[r.d] = 1; });
  var lin = onLineasAgenda(sel);
  var as = {}, hay = false;
  (agd || []).forEach(function (g) {
    if (!dias[g[0]] || !lin[g[1]]) return;
    hay = true; as[String(g[2]).trim().toUpperCase()] = 1;
  });
  return hay ? Object.keys(as).length : null;
}

// Ocupación (la de la plataforma, ocupacionAgregar de trafico-logic.js) con los filtros de fecha. Todos los
// asesores, sin filtro de línea (como el HTML).
function _onTL() {
  if (typeof ocupacionAgregar === 'function') return { ocupacionAgregar: ocupacionAgregar };
  if (typeof require === 'function') return require('./trafico-logic.js');
  return null;
}
function onOcupacionFilas(ocu, f) {
  return (ocu || []).filter(function (o) { return onFechaOk(o.d, f); })
    .map(function (o) { return { fecha: o.d, agente: o.n, ocupacion: o.oc, loginSeg: o.lg, baseSeg: o.base, ocupadoSeg: o.busy, acwSeg: o.acw, llamadas: o.c }; });
}
function onOcupacion(ocu, f) {
  var L = _onTL();
  var filas = onOcupacionFilas(ocu, f);
  if (!filas.length || !L) return null;
  var r = L.ocupacionAgregar(filas, {});
  if (r.promedio == null) return null;
  var porAs = r.porAsesor.map(function (a) {
    var del = filas.filter(function (x) { return x.agente === a.agente; });
    var s = function (k) { return del.reduce(function (t, x) { return t + (Number(x[k]) || 0); }, 0); };
    return { agente: a.agente, dias: a.dias, ocupacion: a.promedio, loginSeg: s('loginSeg'), ocupadoSeg: s('ocupadoSeg'), baseSeg: s('baseSeg') };
  }).sort(function (a, b) { return b.ocupacion - a.ocupacion; });
  return { promedio: r.promedio, porAsesor: porAs };
}
function onOcupacionEstado(v) {
  if (v == null) return null;
  return v < ON_METAS.ocuMin ? 'bajo' : v > ON_METAS.ocuMax ? 'alto' : 'meta';
}

// ACW promedio = Σ ACW ÷ Σ llamadas (entrada y salida juntas), por asesor y total. Solo los días que traen los dos
// datos (desde el 10/12/2026): un día sin ACW guardado no cuenta como 0.
function onAcw(ocu, f) {
  var por = {}, tot = { s: 0, c: 0 }, dias = {};
  (ocu || []).forEach(function (o) {
    if (!onFechaOk(o.d, f) || o.acw == null || o.c == null || !(o.c > 0)) return;
    var a = por[o.n] = por[o.n] || { agente: o.n, s: 0, c: 0 };
    a.s += o.acw; a.c += o.c; tot.s += o.acw; tot.c += o.c; dias[o.d] = 1;
  });
  if (!tot.c) return null;
  return {
    promedio: tot.s / tot.c, acwSeg: tot.s, llamadas: tot.c, dias: Object.keys(dias).sort(),
    porAsesor: Object.keys(por).map(function (k) { var a = por[k]; return { agente: a.agente, promedio: a.s / a.c, acwSeg: a.s, llamadas: a.c }; })
      .sort(function (x, y) { return y.promedio - x.promedio; }),
  };
}

// ── WhatsApp (fase 2) ──
// Claves cola|día de las filas elegidas (los indicadores del CDR y de los tiempos se cruzan por cola y día, como el HTML).
function _onClaves(rows) { var c = {}; (rows || []).forEach(function (r) { c[r.s + '|' + r.d] = 1; }); return c; }
// Tiempo hasta contestar: chats atendidos en 0–3 min (a), 3–5 min (b) y más de 5 min (c).
function onRespuesta(rows, wans) {
  var c = _onClaves(rows), o = { a: 0, b: 0, c: 0 };
  (wans || []).forEach(function (w) { if (c[w[0] + '|' + w[1]]) { o.a += w[2]; o.b += w[3]; o.c += w[4]; } });
  o.n = o.a + o.b + o.c;
  return o;
}
// TMO de WhatsApp = Σ tiempo del chat con el asesor ÷ chats con tiempo (sin los de 24 h o más). Sin chats: null.
function onTmoWa(rows, tmw) {
  var c = _onClaves(rows), o = { n: 0, s: 0, x: 0 }, hay = false;
  (tmw || []).forEach(function (t) { if (c[t[0] + '|' + t[1]]) { hay = true; o.n += t[2]; o.s += t[3]; o.x += t[4]; } });
  if (!hay) return null;
  o.promedio = o.n ? o.s / o.n : null;
  return o;
}
// Número de asesores (WhatsApp) = asesores distintos que tipificaron agendas en el CDR de WhatsApp esos días y colas.
// Si hay CDR pero ninguna agenda, 0; sin CDR, null (como el HTML).
function onAsesoresWa(rows, motw, agw) {
  var c = _onClaves(rows), hay = false, as = {};
  (motw || []).forEach(function (m) { if (c[m[0] + '|' + m[1]]) hay = true; });
  if (!hay) return null;
  (agw || []).forEach(function (g) { if (c[g[0] + '|' + g[1]]) as[String(g[2]).trim().toUpperCase()] = 1; });
  return Object.keys(as).length;
}
// Ocupación de WhatsApp (la de la plataforma: ocupacionWhatsappAgregar de trafico-logic.js) con los filtros de fecha.
function _onTLWa() {
  if (typeof ocupacionWhatsappAgregar === 'function') return { ocupacionWhatsappAgregar: ocupacionWhatsappAgregar };
  if (typeof require === 'function') return require('./trafico-logic.js');
  return null;
}
function onOcupacionWa(ocw, f) {
  var L = _onTLWa();
  var filas = (ocw || []).filter(function (o) { return onFechaOk(o.d, f); }).map(function (o) { return { fecha: o.d, agente: o.n, waSeg: o.wa, baseSeg: o.base }; });
  if (!filas.length || !L) return null;
  var r = L.ocupacionWhatsappAgregar(filas, {});
  if (r.promedio == null) return null;
  var porAs = r.porAsesor.map(function (a) {
    var del = filas.filter(function (x) { return x.agente === a.agente; });
    var s = function (k) { return del.reduce(function (t, x) { return t + (Number(x[k]) || 0); }, 0); };
    return { agente: a.agente, dias: a.dias, ocupacion: a.promedio, waSeg: s('waSeg'), baseSeg: s('baseSeg') };
  }).filter(function (a) { return a.ocupacion != null; }).sort(function (a, b) { return b.ocupacion - a.ocupacion; });
  return { promedio: r.promedio, porAsesor: porAs };
}
// «Chats abiertos al mismo tiempo»: filas del servidor [día, asesor, Σ chats × s, s con al menos 1, máximo] con los
// filtros de fecha. Promedio = Σ ÷ tiempo con al menos un chat abierto; máximo = el mayor del periodo.
function onSimultaneos(sim, f, porMes) {
  if (!sim) return null;
  var A = {}, P = {}, acc = 0, tot = 0, mx = 0, mxA = '', mxD = '';
  (sim.filas || []).forEach(function (r) {
    if (!onFechaOk(r[0], f) || !(r[3] > 0)) return;
    var a = A[r[1]] = A[r[1]] || { agente: r[1], acc: 0, tot: 0, mx: 0, mxD: '' };
    a.acc += r[2]; a.tot += r[3]; if (r[4] > a.mx) { a.mx = r[4]; a.mxD = r[0]; }
    var k = porMes ? r[0].slice(0, 7) : r[0];
    var p = P[k] = P[k] || { periodo: k, acc: 0, tot: 0, mx: 0, mxA: '' };
    p.acc += r[2]; p.tot += r[3]; if (r[4] > p.mx) { p.mx = r[4]; p.mxA = r[1]; }
    acc += r[2]; tot += r[3];
    if (r[4] > mx) { mx = r[4]; mxA = r[1]; mxD = r[0]; }
  });
  if (!tot) return null;
  var chats = (sim.chats || []).reduce(function (t, c) { return onFechaOk(c[0], f) ? t + c[1] : t; }, 0);
  return {
    promedio: acc / tot, maximo: mx, maxAsesor: mxA, maxDia: mxD, chats: chats, segundos: tot,
    serie: Object.keys(P).sort().map(function (k) { var p = P[k]; return { periodo: k, promedio: p.acc / p.tot, maximo: p.mx, maxAsesor: p.mxA }; }),
    porAsesor: Object.keys(A).map(function (k) { var a = A[k]; return { agente: a.agente, promedio: a.acc / a.tot, maximo: a.mx, maxDia: a.mxD, segundos: a.tot }; })
      .sort(function (x, y) { return y.promedio - x.promedio; }),
  };
}

// ── Agendas, inasistencia y citas asistidas (fase 3) ──
// Líneas de agenda (como el HTML: 3P y General; Régimen Especiales va con General).
var ON_AGD_CATS = [{ k: '3P', n: '3P' }, { k: 'GENERAL', n: 'General' }];
function onAgdDisponibles(lineas) { var o = onLineasAgenda(lineas || []); return ON_AGD_CATS.filter(function (c) { return o[c.k]; }).map(function (c) { return c.k; }); }
function onAniosAgendas(datos) {
  var s = {};
  ((datos && datos.agd) || []).forEach(function (r) { s[String(r[0]).slice(0, 4)] = 1; });
  return Object.keys(s).sort();
}
// Meses con agendas, en orden (el filtro de mes de Agendas, pedido de Edwin 21/12/2026).
function onMesesAgendas(datos) {
  var s = {};
  ((datos && datos.agd) || []).forEach(function (r) { s[String(r[0]).slice(0, 7)] = 1; });
  return Object.keys(s).sort();
}
// ¿El día o el mes `k` entra en `per`? `per`: un año ('2026', vacío = todos) o la lista de meses elegidos (['2026-11']).
function onAgdPerOk(k, per) {
  k = String(k);
  return Array.isArray(per) ? per.indexOf(k.slice(0, 7)) !== -1 : !per || k.slice(0, 4) === per;
}
// Agendas del periodo `per` (onAgdPerOk) de las líneas `lineas` (las tarjetas) y, para las gráficas, de las líneas `cats`.
// -> null sin agendas, o { total, dias, asesores, porDia (total ÷ días), serie [{ periodo, '3P', GENERAL, t }],
//    porAsesor [{ agente, n, '3P', GENERAL }], totalCats }.
function onAgendas(agd, per, lineas, cats, porMes) {
  var rows = (agd || []).filter(function (r) { return onAgdPerOk(r[0], per) && lineas.indexOf(r[1]) !== -1; });
  if (!rows.length) return null;
  var total = 0, dias = {}, ases = {}, P = {}, A = {}, totalCats = 0;
  rows.forEach(function (r) {
    total += r[3]; dias[r[0]] = 1; ases[String(r[2]).trim().toUpperCase()] = 1;
    var k = porMes ? String(r[0]).slice(0, 7) : r[0];
    var p = P[k] = P[k] || { periodo: k, '3P': 0, GENERAL: 0, t: 0 };
    if (cats.indexOf(r[1]) === -1) return;
    p[r[1]] += r[3]; p.t += r[3]; totalCats += r[3];
    var a = A[r[2]] = A[r[2]] || { agente: r[2], n: 0, '3P': 0, GENERAL: 0 };
    a.n += r[3]; a[r[1]] += r[3];
  });
  var nd = Object.keys(dias).length;
  return {
    total: total, dias: nd, asesores: Object.keys(ases).length, porDia: total / nd, totalCats: totalCats,
    serie: Object.keys(P).sort().map(function (k) { return P[k]; }),
    porAsesor: Object.keys(A).map(function (k) { return A[k]; }).sort(function (x, y) { return y.n - x.n || String(x.agente).localeCompare(String(y.agente), 'es'); }),
  };
}
// Agendas por sede, especialidad o entidad ([mes, línea, valor, n]) del periodo `per` y las líneas `cats`: [{ valor, n, '3P', GENERAL }].
function onAgendasPor(arr, per, cats) {
  var o = {};
  (arr || []).forEach(function (r) {
    if (!onAgdPerOk(r[0], per) || cats.indexOf(r[1]) === -1) return;
    var x = o[r[2]] = o[r[2]] || { valor: r[2], n: 0, '3P': 0, GENERAL: 0 };
    x.n += r[3]; x[r[1]] += r[3];
  });
  return Object.keys(o).map(function (k) { return o[k]; }).sort(function (a, b) { return b.n - a.n || String(a.valor).localeCompare(String(b.valor), 'es'); });
}
// ¿El mes entra en los filtros? La base de inasistencia es mensual: un día o un rango de fechas toman el mes completo.
function onMesOk(mes, f) {
  mes = String(mes || '');
  if (f.anio && mes.slice(0, 4) !== f.anio) return false;
  if (f.meses && f.meses.length && f.meses.indexOf(mes) === -1) return false;
  if (f.dia && String(f.dia).length > 2 && String(f.dia).slice(0, 7) !== mes) return false;
  if (f.desde && mes < f.desde.slice(0, 7)) return false;
  if (f.hasta && mes > f.hasta.slice(0, 7)) return false;
  return true;
}
// Como el HTML: inasistencia = I + P; programadas = T + I + P (las canceladas no cuentan).
function onInaAgg(rows) {
  var a = { t: 0, i: 0, p: 0, c: 0 };
  (rows || []).forEach(function (r) { a.t += r[2]; a.i += r[3]; a.p += r[4]; a.c += r[5]; });
  a.prog = a.t + a.i + a.p; a.ina = a.i + a.p;
  a.pct = a.prog ? a.ina / a.prog * 100 : null;
  a.asis = a.prog ? a.t / a.prog * 100 : null;
  return a;
}
// Inasistencia y citas asistidas con los filtros de fecha. -> null sin citas, o { A, serie [{ mes, …A }],
// sede / esp / ent [{ valor, …A }], parcial (se pidió un día o un rango: se toma el mes completo) }.
function onInasistencia(ina, f) {
  if (!ina) return null;
  var ok = function (r) { return onMesOk(r[0], f); };
  var mes = (ina.mes || []).filter(ok);
  var A = onInaAgg(mes);
  if (!A.prog && !A.c) return null;
  var agrupar = function (arr, col) {
    var G = {};
    arr.forEach(function (r) { var k = r[col]; (G[k] = G[k] || []).push(r); });
    return Object.keys(G).map(function (k) { var a = onInaAgg(G[k]); a[col === 0 ? 'mes' : 'valor'] = k; return a; });
  };
  return {
    A: A,
    serie: agrupar(mes, 0).sort(function (x, y) { return x.mes < y.mes ? -1 : 1; }),
    sede: agrupar((ina.sede || []).filter(ok), 1), esp: agrupar((ina.esp || []).filter(ok), 1), ent: agrupar((ina.ent || []).filter(ok), 1),
    parcial: !!((f.dia && String(f.dia).length > 2) || f.desde || f.hasta),
  };
}

// CDR de entrada filtrado por skills y fechas: [skill, día, tipificación, n, n con duración, segundos].
function onFiltrarCdr(mot, f, skills) {
  var sk = skills || f.lineas;
  return (mot || []).filter(function (m) { return sk.indexOf(m[0]) !== -1 && onFechaOk(m[1], f); });
}
// Talk promedio = Σ duración ÷ llamadas con duración, total y por día o mes.
function onTalk(mot, f, porMes) {
  var filas = onFiltrarCdr(mot, f);
  var per = {}, n = 0, s = 0;
  filas.forEach(function (m) {
    var k = porMes ? m[1].slice(0, 7) : m[1];
    var p = per[k] = per[k] || { n: 0, s: 0 };
    p.n += m[4]; p.s += m[5]; n += m[4]; s += m[5];
  });
  if (!n) return null;
  return { promedio: s / n, llamadas: n, serie: Object.keys(per).sort().map(function (k) { return { periodo: k, promedio: per[k].n ? per[k].s / per[k].n : null, llamadas: per[k].n }; }) };
}
// Motivos (tipificación) de las llamadas de entrada: los 10 primeros y «Otros».
function onMotivos(mot, f, skills, top) {
  top = top || 10;
  var cnt = {};
  onFiltrarCdr(mot, f, skills).forEach(function (m) { var k = onNombreMotivo(m[2]); cnt[k] = (cnt[k] || 0) + m[3]; });
  var lista = Object.keys(cnt).map(function (k) { return { motivo: k, n: cnt[k] }; }).sort(function (a, b) { return b.n - a.n || a.motivo.localeCompare(b.motivo); });
  var total = lista.reduce(function (t, x) { return t + x.n; }, 0);
  var arriba = lista.slice(0, top), resto = lista.slice(top);
  var porciones = arriba.map(function (x) { return { motivo: x.motivo, n: x.n, pct: total ? x.n / total * 100 : 0 }; });
  if (resto.length) {
    var nr = resto.reduce(function (t, x) { return t + x.n; }, 0);
    porciones.push({ motivo: 'Otros (' + resto.length + ' motivos)', n: nr, pct: total ? nr / total * 100 : 0, otros: resto });
  }
  return { total: total, porciones: porciones };
}

// ── «Servicio Inbound» (pedido del usuario, 18/12/2026; definición de Jhojan, 18/12; docs/plan-orlant-servicio-inbound.md) ──
// Sobre los contactos de entrada tipificados del CDR (mot o motw), con los filtros de línea y fecha:
//   - volumen informativo atendido por asesor: CONTEO de los códigos que empiezan por INFORMACION;
//   - tasa de transferencia (APROXIMADA, la tipificación del asesor): TRANSFERENCIA_AGENTE ÷ tipificados.
// «Llamadas mal enrutadas» no se puede medir (el asesor corrige en línea): «No disponible».
var ON_SI_TRANSFERENCIA = ['TRANSFERENCIA_AGENTE'];
function onServicioInbound(mot, f, skills) {
  var r = { total: 0, info: 0, transf: 0 };
  onFiltrarCdr(mot, f, skills).forEach(function (m) {
    var c = _onNorm(m[2]).replace(/ /g, '_'), n = Number(m[3]) || 0;
    r.total += n;
    if (c.indexOf('INFORMACION') === 0) r.info += n;
    if (ON_SI_TRANSFERENCIA.indexOf(c) !== -1) r.transf += n;
  });
  r.pTransf = r.total ? r.transf / r.total * 100 : null;
  return r;
}
// IVR de llamadas (diagram_1, solo conteos por día; no va por línea): `ivr` = [[día, total, OK, hang up]].
// Abandono en IVR = hang up ÷ total que entró al IVR; enrutamiento correcto = OK ÷ total que entró al IVR. null sin datos.
function onIvr(ivr, f) {
  var r = { total: 0, ok: 0, colgadas: 0, dias: 0 };
  (ivr || []).forEach(function (x) {
    if (!onFechaOk(x[0], f)) return;
    r.total += Number(x[1]) || 0; r.ok += Number(x[2]) || 0; r.colgadas += Number(x[3]) || 0; r.dias++;
  });
  if (!r.total) return null;
  r.pAbandono = r.colgadas / r.total * 100;
  r.pOk = r.ok / r.total * 100;
  return r;
}
// Uso del menú por opción (COD option menu, la última elegida): `ivrOp` = [[día, opción, llamadas]]. Las `top` primeras
// y «Otras (n opciones)».
function onIvrOpciones(ivrOp, f, top) {
  top = top || 10;
  var cnt = {};
  (ivrOp || []).forEach(function (x) { if (onFechaOk(x[0], f)) cnt[x[1]] = (cnt[x[1]] || 0) + (Number(x[2]) || 0); });
  var lista = Object.keys(cnt).map(function (k) { return { opcion: k, n: cnt[k] }; }).sort(function (a, b) { return b.n - a.n || a.opcion.localeCompare(b.opcion); });
  var total = lista.reduce(function (t, x) { return t + x.n; }, 0);
  var filas = lista.slice(0, top).map(function (x) { return { opcion: x.opcion, n: x.n, pct: total ? x.n / total * 100 : 0 }; });
  var resto = lista.slice(top);
  if (resto.length) { var nr = resto.reduce(function (t, x) { return t + x.n; }, 0); filas.push({ opcion: 'Otras (' + resto.length + ' opciones)', n: nr, pct: total ? nr / total * 100 : 0 }); }
  return { total: total, filas: filas };
}
// Recontacto en 24 h (solo con la bandera del servidor: `rec` = [[día, llamadas, recontactos, ventana completa]]). No se
// filtra por línea: el mismo número cuenta aunque vuelva por otra línea. null si no hay llamadas en las fechas elegidas.
function onRecontacto(rec, f) {
  var r = { llamadas: 0, recontactos: 0, dias: 0, incompletos: 0 };
  (rec || []).forEach(function (x) {
    if (!onFechaOk(x[0], f)) return;
    r.llamadas += Number(x[1]) || 0; r.recontactos += Number(x[2]) || 0; r.dias++;
    if (!x[3]) r.incompletos++;
  });
  if (!r.llamadas) return null;
  r.pct = r.recontactos / r.llamadas * 100;
  return r;
}

// Indicadores por día (para la gráfica que se abre al hacer clic en una tarjeta): un valor por día y grupo.
var ON_METRICAS = {
  i: { t: 'Llamadas recibidas', tipo: 'n' },
  pa: { t: 'Nivel de atención', tipo: 'p', sub: 'Contestadas ÷ recibidas', cant: 'a', cantT: 'Contestadas' },
  tag: { t: 'Tasa de agenda', tipo: 'p', sub: 'Agendas del CDR (AGENDADA_InConexion, AGENDADA_InConexion_2, AGENDA_NUTRICION) ÷ atendidas', cant: 'ag', cantT: 'Agendas' },
  pb: { t: 'Abandono', tipo: 'p', sub: 'Abandonadas ÷ recibidas · meta máx. 5 %', meta: 5, cant: 'b', cantT: 'Abandonadas' },
  n20: { t: 'Nivel de servicio (20 s)', tipo: 'p', sub: 'Meta 80 %', meta: 80, cant: 'a20', cantT: 'Atendidas en ≤ 20 s' },
  aht: { t: 'TMO / AHT', tipo: 't', sub: 'Tiempo medio de operación (CDR de entrada)' },
  asa: { t: 'ASA', tipo: 't', sub: 'Velocidad media de respuesta' },
  ase: { t: 'Número de asesores', tipo: 'n', sub: 'Asesores distintos que registraron agendas' },
  // WhatsApp (fase 2)
  r3: { t: 'Atendidas de 0 a 3 min', tipo: 'p', sub: 'Chats atendidos en 3 min o menos ÷ atendidos con tiempo (ANSWER_TIME)', cant: 'w', cantT: 'Chats de 0 a 3 min' },
  r35: { t: 'Atendidas de 3 a 5 min', tipo: 'p', sub: 'Chats atendidos entre 3 y 5 min ÷ atendidos con tiempo (ANSWER_TIME)', cant: 'w', cantT: 'Chats de 3 a 5 min' },
  r5: { t: 'Atendidas en más de 5 min', tipo: 'p', sub: 'Chats atendidos en más de 5 min ÷ atendidos con tiempo (ANSWER_TIME)', cant: 'w', cantT: 'Chats de más de 5 min' },
  tmow: { t: 'TMO', tipo: 't', sub: 'Promedio del tiempo del chat con el asesor (TIME_ON_AGENT) · sin chats abiertos 24 h o más' },
};
// Textos que cambian con el canal.
var ON_METRICAS_WA = {
  i: { t: 'Chats recibidos' },
  pa: { sub: 'Contestados ÷ recibidos', cantT: 'Contestados' },
  tag: { sub: 'Agendas del CDR de WhatsApp (AGENDADA_InConexion, AGENDADA_InConexion_2, AGENDA_NUTRICION) ÷ atendidos' },
  pb: { sub: 'Abandonados ÷ recibidos · meta máx. 5 %', cantT: 'Abandonados' },
  ase: { sub: 'Asesores distintos que tipificaron agendas en el CDR de WhatsApp' },
};
function onMetrica(key, canal) {
  var M = ON_METRICAS[key];
  if (!M) return null;
  return canal === 'wpp' && ON_METRICAS_WA[key] ? Object.assign({}, M, ON_METRICAS_WA[key]) : M;
}
var ON_RT = { r3: 'a', r35: 'b', r5: 'c' };
function onValorDia(key, rows, datos, sel, unidad, canal) {
  var wa = canal === 'wpp';
  var A = onAgregar(rows);
  if (key === 'tag') {
    var ag = onAgendasCdr(rows, wa ? datos.motw : datos.mot, datos.agendaCodigos), at = onAtendidasTasa(rows, canal);
    if (unidad === 'n') return ag;
    return ag == null || !at ? null : ag / at * 100;
  }
  if (key === 'ase') return wa ? onAsesoresWa(rows, datos.motw, datos.agw) : onAsesoresAgenda(rows, datos.agd, sel);
  if (ON_RT[key]) {
    var W = onRespuesta(rows, datos.wans);
    if (!W.n) return null;
    return unidad === 'n' ? W[ON_RT[key]] : W[ON_RT[key]] / W.n * 100;
  }
  if (key === 'tmow') { var T = onTmoWa(rows, datos.tmw); return T ? T.promedio : null; }
  var M = ON_METRICAS[key];
  if (unidad === 'n' && M && M.cant) return M.cant === 'a20' ? (A.a20 == null ? null : Math.round(A.a20)) : A[M.cant];
  if (key === 'i') return A.i;
  return A[key];
}
// Serie por día: { dias: [...], grupos: [{ clave, nombre, valores }] }. `porLinea`: un grupo por skill elegido;
// si no, uno solo con el total. `porMes` (15/12, «Por día / Por mes» de Inbound): `dias` trae los meses ('2026-11') y cada
// valor sale de todas las filas del mes con la misma fórmula del día (sumas y promedios ponderados, nunca promedio de días).
function onSerieMetrica(key, datos, f, porLinea, unidad, canal, porMes) {
  var wa = canal === 'wpp';
  var rows = onFiltrarFlujo(wa ? datos.wpp : datos.call, f);
  var per = function (d) { return porMes ? d.slice(0, 7) : d; };
  var dias = Object.keys(rows.reduce(function (o, r) { o[per(r.d)] = 1; return o; }, {})).sort();
  var conFilas = f.lineas.filter(function (s) { return rows.some(function (r) { return r.s === s; }); });
  var grupos = porLinea ? (wa ? onOrdenColas(conFilas) : onOrdenSkills(conFilas)).map(function (s) { return { clave: s, nombre: onNombreLinea(s, canal), skills: [s] }; })
    : [{ clave: 'total', nombre: 'Total', skills: f.lineas }];
  return {
    dias: dias,
    grupos: grupos.map(function (g) {
      return { clave: g.clave, nombre: g.nombre, valores: dias.map(function (d) {
        var del = rows.filter(function (r) { return per(r.d) === d && g.skills.indexOf(r.s) !== -1; });
        return del.length ? onValorDia(key, del, datos, g.skills, unidad, canal) : null;
      }) };
    }),
  };
}

// Tabla de detalle: una fila por día y skill, ordenable.
function onDetalle(rows, orden, canal) {
  var o = orden || { k: 'd', dir: 1 };
  var wa = canal === 'wpp';
  var filas = (rows || []).map(function (r) {
    var A = onAgregar([r]);
    return { d: r.d, s: r.s, nombre: onNombreLinea(r.s, canal), i: r.i, a: r.a, b: r.b, pb: A.pb, n10: A.n10, n20: A.n20, n30: A.n30, asa: A.asa, ata: A.ata, aht: A.aht };
  });
  var orden2 = function (s) { if (!wa) return ON_LINEA_ORDEN[onLineaDeSkill(s)] || 9; var i = ON_COLA_ORDEN.indexOf(_onNorm(s)); return i === -1 ? 99 : i; };
  var val = function (x) { return o.k === 'd' ? x.d + '|' + String(orden2(x.s)).padStart(2, '0') : o.k === 'nombre' ? x.nombre : x[o.k]; };
  return filas.sort(function (a, b) {
    var va = val(a), vb = val(b);
    if (va == null && vb == null) return 0;
    if (va == null) return 1;
    if (vb == null) return -1;
    return (va < vb ? -1 : va > vb ? 1 : 0) * o.dir;
  });
}

// Formatos (como el HTML).
function onFmtN(n) { return n == null ? '—' : Math.round(n).toLocaleString('es-CO'); }
function onFmtP(v) { return v == null || !isFinite(v) ? '—' : v.toLocaleString('es-CO', { minimumFractionDigits: 1, maximumFractionDigits: 1 }) + ' %'; }
function onFmtM(s) { if (s == null) return '—'; s = Math.round(s); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); }
function onFmtS(s) {
  if (s == null) return '—';
  s = Math.round(s);
  if (s < 60) return s + ' s';
  if (s < 3600) return onFmtM(s) + ' min';
  var h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60);
  return h + ' h ' + String(m).padStart(2, '0') + ' min';
}
function onFmtSeg1(s) { return s == null ? '—' : s.toLocaleString('es-CO', { minimumFractionDigits: 1, maximumFractionDigits: 1 }) + ' s'; }
function onFmtHm(s) { if (s == null) return '—'; s = Math.round(s); return onFmtN(Math.floor(s / 3600)) + ' h ' + String(Math.floor((s % 3600) / 60)).padStart(2, '0') + ' min'; }

// ── Calidad (fase 4): «Resultado de los monitoreos» de la pestaña Calidad de ORLANT (calidad-panel.js), con los MISMOS
// cálculos (calidad-equipo-logic.js, la vista «Resultados del equipo» del HTML de Calidad de Edwin): solo cuentan los
// monitoreos con nota (todos los ítems calificados), escala 0–69 Crítico · 70–89 No crítico · 90–100 Sobresaliente.
var ON_CE = (typeof ceResultado === 'function') ? {
  ceResultado: ceResultado, ceMesesEfectivos: ceMesesEfectivos, ceMesFiltroDesc: ceMesFiltroDesc, ceMesesConDatos: ceMesesConDatos,
  ceMesPorDefecto: ceMesPorDefecto, ceAsesoresDe: ceAsesoresDe, ceVsEquipo: ceVsEquipo, ceOrdenSinAsesorAlFinal: ceOrdenSinAsesorAlFinal,
  ceDetalleMes: ceDetalleMes, ceMesesDetalle: ceMesesDetalle, ceResumenAsesores: ceResumenAsesores, ceClase: ceClase, ceMesLabel: ceMesLabel, ceKey: ceKey,
} : (typeof require === 'function' ? require('./calidad-equipo-logic.js') : null); // sin el script de Calidad: solo esa sección avisa
var _onCaPlantillaDe = (typeof caPlantillaDe === 'function') ? caPlantillaDe
  : (typeof require === 'function' ? require('./calidad-analisis-logic.js').caPlantillaDe : function () { return null; });

// Plantillas de la campaña que tienen monitoreos (en el orden del servidor: la principal primero) y cuántos tiene cada una.
function onCalPlantillas(cal) {
  var pls = (cal && cal.plantillas) || [], conteo = {};
  ((cal && cal.monitoreos) || []).forEach(function (m) { var q = _onCaPlantillaDe(m, pls); if (q) conteo[q.id] = (conteo[q.id] || 0) + 1; });
  return { lista: pls.filter(function (q) { return conteo[q.id]; }), conteo: conteo };
}
// La que se elige sola (como la pestaña): la que tiene más monitoreos.
function onCalPlantillaPorDefecto(cal) {
  var P = onCalPlantillas(cal);
  return P.lista.slice().sort(function (a, b) { return P.conteo[b.id] - P.conteo[a.id]; })[0] || null;
}
// Diccionario: el de la plantilla con la que se califica HOY (la principal y activa); sin principal, la elegida (Fase 279).
function onCalPlantillaDicc(cal, pl) {
  var pls = (cal && cal.plantillas) || [];
  return pls.filter(function (q) { return q.principal && q.activo !== false; })[0] || pl || null;
}
// Un monitoreo «con fallas»: algún ítem en NO (Llamadas con fallas).
function onCalTieneNo(m) { var a = (m && m.answers) || {}; return Object.keys(a).some(function (n) { return a[n] === 'NO'; }); }
// Motivo de afectación: el guardado (interno) o los ítems en NO de su plantilla (lo que ve el cliente).
function onCalMotivo(m, pl) {
  if (m.extras && m.extras.motivo) return m.extras.motivo;
  return ((pl && pl.items) || []).filter(function (it) { return (m.answers || {})[it.n] === 'NO'; }).map(function (it) { return it.n + '. ' + it.label; }).join(' · ');
}
// Un solo nombre por persona: «Ana Prueba» y «ANA PRUEBA» son la misma (ceKey, como ya las agrupan las tablas), con el
// nombre de su monitoreo más reciente (el servidor los manda del más nuevo al más viejo). Así el filtro Asesor no la
// repite y elegirla trae todos sus monitoreos.
function onCalNombresUnicos(mons) {
  var canon = {};
  (mons || []).forEach(function (m) { var k = ON_CE.ceKey(m.asesor); if (!(k in canon)) canon[k] = m.asesor; });
  return (mons || []).map(function (m) { var c = canon[ON_CE.ceKey(m.asesor)]; return c === m.asesor ? m : Object.assign({}, m, { asesor: c }); });
}
// La vista entera. st: { plId, meses (null = el mes por defecto; [] = todos los meses con monitoreos), asesores (null = todos) }.
function onCalVista(cal, st, hoyMes) {
  st = st || {};
  var pls = (cal && cal.plantillas) || [], mons = onCalNombresUnicos((cal && cal.monitoreos) || []);
  var P = onCalPlantillas(cal);
  var pl = P.lista.filter(function (q) { return q.id === st.plId; })[0] || onCalPlantillaPorDefecto(cal);
  var arr = pl ? mons.filter(function (m) { var q = _onCaPlantillaDe(m, pls); return q && q.id === pl.id; }) : mons;
  var meses = st.meses ? st.meses.slice() : [ON_CE.ceMesPorDefecto(arr, hoyMes)];
  var mesesEf = ON_CE.ceMesesEfectivos(meses, arr);
  var v = ON_CE.ceResultado(arr, { meses: mesesEf, asesores: st.asesores, plantilla: pl });
  var conDatos = ON_CE.ceMesesConDatos(arr);
  var opMeses = conDatos.concat([hoyMes], meses).filter(function (m, k, a) { return m && a.indexOf(m) === k; }).sort().reverse()
    .map(function (m) { return { mes: m, on: meses.indexOf(m) !== -1, sinDatos: conDatos.indexOf(m) === -1 }; });
  var disp = ON_CE.ceAsesoresDe(arr, mesesEf);
  (st.asesores || []).forEach(function (a) { if (disp.indexOf(a) === -1) disp.push(a); });
  disp.sort(ON_CE.ceOrdenSinAsesorAlFinal(function (a, b) { return a < b ? -1 : a > b ? 1 : 0; }));
  var fallas = v.monitoreos.filter(onCalTieneNo).sort(function (a, b) { return String(b.fecha || '').localeCompare(String(a.fecha || '')) || b.id - a.id; });
  return {
    plantillas: P.lista, pl: pl, arr: arr, meses: meses, mesesEf: mesesEf, mesDesc: ON_CE.ceMesFiltroDesc(meses),
    v: v, vsEq: ON_CE.ceVsEquipo(v.porAsesor, v.kpis.promedio), opMeses: opMeses, asesores: disp, fallas: fallas,
  };
}
// Mes con el que abren «Detalle por mes» y «Resumen por asesor»: el actual si está; si no, el más reciente (o todos).
function onCalMesDialogo(meses, hoyMes) { return meses.indexOf(hoyMes) !== -1 ? hoyMes : (meses[0] || 'all'); }

if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    ON_METAS: ON_METAS, ON_METRICAS: ON_METRICAS, onLineaDeSkill: onLineaDeSkill, onNombreSkill: onNombreSkill, onOrdenSkills: onOrdenSkills,
    onSkillsDeGrupo: onSkillsDeGrupo, onGrupoActivo: onGrupoActivo, onLineasAgenda: onLineasAgenda, onFechaOk: onFechaOk, onFiltrarFlujo: onFiltrarFlujo, onAtendidasTasa: onAtendidasTasa,
    onAgregar: onAgregar, onAgendasCdr: onAgendasCdr, onAsesoresAgenda: onAsesoresAgenda, onOcupacion: onOcupacion, onOcupacionEstado: onOcupacionEstado,
    onAcw: onAcw, onFiltrarCdr: onFiltrarCdr, onTalk: onTalk, onMotivos: onMotivos, onValorDia: onValorDia, onSerieMetrica: onSerieMetrica, onDetalle: onDetalle,
    onNombreCola: onNombreCola, onOrdenColas: onOrdenColas, onColaEntrada: onColaEntrada, onNombreLinea: onNombreLinea, onNombreMotivo: onNombreMotivo,
    onRespuesta: onRespuesta, onTmoWa: onTmoWa, onAsesoresWa: onAsesoresWa, onOcupacionWa: onOcupacionWa, onSimultaneos: onSimultaneos, onMetrica: onMetrica, ON_RT: ON_RT,
    ON_AGD_CATS: ON_AGD_CATS, onAgdDisponibles: onAgdDisponibles, onAniosAgendas: onAniosAgendas, onMesesAgendas: onMesesAgendas, onAgdPerOk: onAgdPerOk, onAgendas: onAgendas, onAgendasPor: onAgendasPor,
    onMesOk: onMesOk, onInaAgg: onInaAgg, onInasistencia: onInasistencia,
    ON_CE: ON_CE, onCalPlantillas: onCalPlantillas, onCalPlantillaPorDefecto: onCalPlantillaPorDefecto, onCalPlantillaDicc: onCalPlantillaDicc,
    onCalTieneNo: onCalTieneNo, onCalMotivo: onCalMotivo, onCalNombresUnicos: onCalNombresUnicos, onCalVista: onCalVista, onCalMesDialogo: onCalMesDialogo,
    onFmtN: onFmtN, onFmtP: onFmtP, onFmtM: onFmtM, onFmtS: onFmtS, onFmtSeg1: onFmtSeg1, onFmtHm: onFmtHm,
    onServicioInbound: onServicioInbound, onRecontacto: onRecontacto, onIvr: onIvr, onIvrOpciones: onIvrOpciones, ON_SI_TRANSFERENCIA: ON_SI_TRANSFERENCIA, // 18/12/2026
  };
}
