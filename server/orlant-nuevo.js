// orlant-nuevo.js — «ORLANT nuevo» (pedido del usuario, 10/12/2026): el tablero de Edwin
// (Plataforma_Llamadas_Orlant.html, fuera del repo) dentro de la plataforma, con nuestro diseño y
// SOLO con datos reales que ya tenemos (la API de las 7:00 y lo cargado a mano). Nada nuevo se
// consulta a Wolkvox desde aquí: todo es lectura de tablas que ya existen.
//
// Fase 1 (llamadas de entrada):
//   - call: Flujo diario (calidad_nivel_servicio_diario), SOLO los 3 skills de entrada de ORLANT
//     (skillFlujoOrlant: 3P, General y Régimen especiales), como Tráfico de llamadas (Fase E7).
//   - mot:  CDR de llamadas (tipificaciones, canal LLAMADAS) de esos 3 skills, agrupado por skill, día y
//     tipificación. La entrada es TODO lo que no es salida: `inbound` + «otro» (internalcall), nunca
//     solo `inbound` (docs/plan-orlant-entrantes.md § 2.2).
//   - ocu:  ocupación por asesor y día (agent_1, wolkvox_ocupacion), con el ACW y las llamadas desde el
//     10/12/2026 (antes no se guardaban: sin dato, nunca 0).
//   - agd:  agendas (base de citas cargada a mano), por día, línea y asesor (para «Número de asesores»).
//
// Fase 2 (WhatsApp de entrada):
//   - wpp:  Tráfico de WhatsApp por cola y día (trafico_whatsapp; la API trae una fila por cola y día). Una fila
//     con un periodo de varios días (carga manual por rango) no se puede repartir por día: no entra, y sus meses
//     van en `wppSoloMes` para decirlo en pantalla.
//   - wans: tiempo hasta contestar (whatsapp_tiempos, ANSWER_TIME de skill_10) por cola y día: 0–3 min, 3–5 min y
//     más de 5 min.
//   - motw: CDR de WhatsApp (tipificaciones, canal WHATSAPP) de las colas de entrada (las que dicen WHATSAPP, sin
//     Confirmaciones ni la salida), por cola, día y tipificación. agw: de ese CDR, las agendas por cola, día y asesor.
//   - tmw:  TMO de WhatsApp por cola y día: el tiempo de cada chat con el asesor (TIME_ON_AGENT de chat_1, el tramo
//     que ya guarda la ocupación de WhatsApp) con la cola de su tipificación (mismo asesor y misma hora de cierre;
//     las dos tablas salen de la misma descarga diaria de chat_1). Sin consultas nuevas ni datos nuevos guardados.
//   - ocw:  ocupación de WhatsApp por asesor y día (la de la plataforma, decisión del usuario del 07/12/2026).
//   - «Chats abiertos al mismo tiempo» se calcula aparte (simultaneos), con las colas que elija el usuario.
//
// Fase 3 (Agendas, Inasistencia y Citas asistidas):
//   - agx:  agendas por año, línea y sede / especialidad / entidad (la línea es la del archivo, TIPO DE LINEA; la entidad
//     ya viene agrupada por privacidad desde la carga: «PARTICULAR / OTRA» si tiene menos de 5 citas). Por día y asesor
//     ya están en `agd`.
//   - ina:  inasistencia por mes de la cita (la base se carga agregada por mes, sede, especialidad y entidad, sin línea):
//     atendidas (T), inasistencia (I), pendiente (P) y canceladas (C). Como el HTML: programadas = T + I + P.
//
// Fase 4 (Calidad): los monitoreos de Calidad de ORLANT que ya se califican en la plataforma (tabla monitoreos) y sus
// plantillas, aparte (calidad), para no hacer más pesada la carga del tablero. Mismas reglas que la pestaña Calidad del
// tablero (GET /monitoreos): el rol CALIDAD ve solo lo que calificó (Fase 334) y el teléfono nunca sale.
//
// Privacidad: la cuenta de cliente (CLIENTES_DASH) recibe los asesores como «Asesor N» (decisión del
// usuario, 10/12/2026), con un solo mapa para todo el tablero, así el mismo asesor tiene el mismo
// seudónimo en todas las secciones (también en «Chats abiertos al mismo tiempo» y en Calidad). En Calidad,
// además, sin evaluador, observaciones, motivo de afectación ni nada de `extras` que no sea el tipo de llamada
// (el ID de agente diría quién es).
'use strict';

const { skillFlujoOrlant, CAMPANA_ORLANT } = require('./wolkvox-destinos');
const { traficoAbandonadasDe } = require('../public/js/trafico-logic.js');
const OC = require('./ocupacion');
const priv = require('./privacidad-cliente');
const { isFullAdmin } = require('./auth');
const { claveNombre } = require('./enlace-asesor');

// Códigos del CDR que cuentan como agenda (tasa de agenda del HTML de Edwin).
const AGENDA_COD = Object.freeze(['AGENDADA_INCONEXION', 'AGENDADA_INCONEXION_2', 'AGENDA_NUTRICION']);
const DIA_SEG = 86400;

const _norm = (s) => String(s == null ? '' : s).normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/\s+/g, ' ').trim().toUpperCase();
const _num = (v) => (v == null || v === '' || !Number.isFinite(Number(v)) ? null : Number(v));
const _dia = (seg) => new Date(seg * 1000).toISOString().slice(0, 10);

// Línea de cada skill de entrada: '3P', 'GENERAL' o 'REGIMEN' (en el HTML, General = General + Régimen especiales).
function lineaDeSkill(skill) {
  const n = _norm(skill);
  if (n.includes('3P')) return '3P';
  if (n.includes('REGIMEN')) return 'REGIMEN';
  if (n.includes('GENERAL')) return 'GENERAL';
  return null;
}
// Colas de WhatsApp de ENTRADA (como el HTML): dicen WHATSAPP y no son Confirmaciones ni la salida («WHATSAPP DE SALIDA»).
function colaWaEntrada(cola) {
  const n = _norm(cola);
  return n.includes('WHATSAPP') && !n.includes('CONFIRMACION') && !n.includes('SALIDA');
}

function flujo(db, campana) {
  return db.prepare('SELECT fecha, skillName, totalLlamadas, contestadas, llamadasAbandonadas, serviceLevel10secPct, serviceLevel20secPct, serviceLevel30secPct, asaSegundos, ataSegundos, ahtSegundos FROM calidad_nivel_servicio_diario WHERE campana = ? ORDER BY fecha, skillName')
    .all(campana)
    .filter((r) => skillFlujoOrlant(r.skillName))
    .map((r) => ({
      s: r.skillName, d: String(r.fecha).slice(0, 10),
      i: Number(r.totalLlamadas) || 0, a: Number(r.contestadas) || 0, b: traficoAbandonadasDe(r),
      n10: _num(r.serviceLevel10secPct), n20: _num(r.serviceLevel20secPct), n30: _num(r.serviceLevel30secPct),
      asa: _num(r.asaSegundos), ata: _num(r.ataSegundos), aht: _num(r.ahtSegundos),
    }));
}

// CDR de llamadas de entrada: [skill, día, tipificación, llamadas, llamadas con duración, segundos].
// Fuera solo la salida (outbound_ma); `inbound` y «otro» cuentan las dos.
function cdrEntrada(db, campana) {
  const filas = db.prepare(`SELECT skill, substr(fecha,1,10) AS d, tipificacion AS t, COUNT(*) AS n,
      SUM(CASE WHEN duracionSeg IS NOT NULL AND duracionSeg >= 0 THEN 1 ELSE 0 END) AS tn,
      SUM(CASE WHEN duracionSeg IS NOT NULL AND duracionSeg >= 0 THEN duracionSeg ELSE 0 END) AS ts
    FROM tipificaciones
    WHERE campana = ? AND canal = 'LLAMADAS' AND (tipoInteraccion IS NULL OR tipoInteraccion <> 'outbound_ma')
    GROUP BY skill, d, t ORDER BY d, skill, t`).all(campana);
  return filas.filter((r) => skillFlujoOrlant(r.skill)).map((r) => [r.skill, r.d, r.t, r.n, r.tn, r.ts]);
}

function agendasPorDia(db, campana) {
  return db.prepare(`SELECT substr(fechaSolicitud,1,10) AS d, tipoLinea AS l, asesor AS a, COUNT(*) AS n
    FROM agendas WHERE campana = ? GROUP BY d, l, a ORDER BY d, l, a`).all(campana)
    .map((r) => [r.d, r.l === 'GENERAL' ? 'GENERAL' : '3P', r.a, r.n]);
}

// ── Agendas e inasistencia (fase 3) ──
// [año, línea, valor, agendas] por sede, especialidad o entidad. Las columnas salen de esta lista, nunca de la petición.
const _AGD_COL = Object.freeze({ sede: 'sede', esp: 'especialidad', ent: 'entidad' });
function agendasPor(db, campana, clave) {
  const col = _AGD_COL[clave];
  if (!col) throw new Error('Columna de agendas no válida');
  return db.prepare(`SELECT substr(fechaSolicitud,1,4) AS y, tipoLinea AS l, ${col} AS v, COUNT(*) AS n
    FROM agendas WHERE campana = ? GROUP BY y, l, v ORDER BY y, l, v`).all(campana)
    .map((r) => [r.y, r.l === 'GENERAL' ? 'GENERAL' : '3P', r.v, r.n]);
}
// [mes, valor, T, I, P, C] del mes (valor vacío) o por sede, especialidad o entidad.
const _INA_COL = Object.freeze({ mes: null, sede: 'sede', esp: 'especialidad', ent: 'entidad' });
function inasistenciaPor(db, campana, clave) {
  if (!Object.prototype.hasOwnProperty.call(_INA_COL, clave)) throw new Error('Columna de inasistencia no válida');
  const col = _INA_COL[clave];
  return db.prepare(`SELECT mes, ${col || "''"} AS v, SUM(atendidas) AS t, SUM(inasistencia) AS i, SUM(pendiente) AS p, SUM(cancelada) AS c
    FROM inasistencias WHERE campana = ? GROUP BY mes${col ? ', v' : ''} ORDER BY mes${col ? ', v' : ''}`).all(campana)
    .map((r) => [r.mes, r.v, r.t || 0, r.i || 0, r.p || 0, r.c || 0]);
}

function ocupacion(db, campana) {
  return OC.listar(db, campana).map((f) => ({
    d: f.fecha, n: f.agente, oc: f.ocupacion, lg: f.loginSeg, busy: f.ocupadoSeg, base: f.baseSeg,
    acw: f.acwSeg == null ? null : f.acwSeg, c: f.llamadas == null ? null : f.llamadas,
  }));
}

// ── WhatsApp (fase 2) ──
// Tráfico por cola y día. Las filas de un periodo de varios días no entran (sus meses, en `soloMes`).
function whatsappFlujo(db, campana) {
  const filas = db.prepare(`SELECT colaWhatsapp, fechaInicio, fechaFin, totalWhatsapp, contestados, abandonados, serviceLevel10secPct,
      serviceLevel20secPct, serviceLevel30secPct, asaSegundos, ataSegundos, ahtSegundos
    FROM trafico_whatsapp WHERE campana = ? ORDER BY fechaInicio, colaWhatsapp`).all(campana);
  const dias = [], conDia = new Set(), deRango = new Set();
  for (const r of filas) {
    const ini = String(r.fechaInicio).slice(0, 10), fin = String(r.fechaFin || r.fechaInicio).slice(0, 10);
    if (ini !== fin) { deRango.add(ini.slice(0, 7)); continue; }
    conDia.add(ini.slice(0, 7));
    dias.push({
      s: r.colaWhatsapp, d: ini, i: Number(r.totalWhatsapp) || 0, a: Number(r.contestados) || 0, b: _num(r.abandonados),
      n10: _num(r.serviceLevel10secPct), n20: _num(r.serviceLevel20secPct), n30: _num(r.serviceLevel30secPct),
      asa: _num(r.asaSegundos), ata: _num(r.ataSegundos), aht: _num(r.ahtSegundos),
    });
  }
  return { dias, soloMes: [...deRango].filter((m) => !conDia.has(m)).sort() };
}

// Tiempo hasta contestar por cola y día: [cola, día, 0–3 min, 3–5 min, más de 5 min] (como el HTML: ≤ 180 s, ≤ 300 s).
function whatsappRespuesta(db, campana) {
  return db.prepare(`SELECT skill, fecha AS d,
      SUM(CASE WHEN segundos <= 180 THEN 1 ELSE 0 END) AS a,
      SUM(CASE WHEN segundos > 180 AND segundos <= 300 THEN 1 ELSE 0 END) AS b,
      SUM(CASE WHEN segundos > 300 THEN 1 ELSE 0 END) AS c
    FROM whatsapp_tiempos WHERE campana = ? GROUP BY skill, fecha ORDER BY fecha, skill`).all(campana)
    .map((r) => [r.skill, String(r.d).slice(0, 10), r.a, r.b, r.c]);
}

const _WA_ENTRADA_SQL = "campana = ? AND canal = 'WHATSAPP' AND (tipoInteraccion IS NULL OR tipoInteraccion <> 'outbound_ma')";
// CDR de WhatsApp de entrada: [cola, día, tipificación, chats].
function cdrWhatsapp(db, campana) {
  return db.prepare(`SELECT skill, substr(fecha,1,10) AS d, tipificacion AS t, COUNT(*) AS n FROM tipificaciones
    WHERE ${_WA_ENTRADA_SQL} GROUP BY skill, d, t ORDER BY d, skill, t`).all(campana)
    .filter((r) => colaWaEntrada(r.skill)).map((r) => [r.skill, r.d, r.t, r.n]);
}
// Agendas del CDR de WhatsApp por cola, día y asesor: [cola, día, asesor, agendas] (sin asesor «---» ni vacío).
function agendasWhatsapp(db, campana) {
  return db.prepare(`SELECT skill, substr(fecha,1,10) AS d, agente AS a, COUNT(*) AS n FROM tipificaciones
    WHERE ${_WA_ENTRADA_SQL} AND UPPER(TRIM(tipificacion)) IN (${AGENDA_COD.map(() => '?').join(',')})
      AND TRIM(COALESCE(agente, '')) NOT IN ('', '---')
    GROUP BY skill, d, a ORDER BY d, skill, a`).all(campana, ...AGENDA_COD)
    .filter((r) => colaWaEntrada(r.skill)).map((r) => [r.skill, r.d, r.a, r.n]);
}

// «AAAA-MM-DD» + «HH:MM:SS» -> segundos (hora de Colombia leída como UTC, igual que wolkvox_ocupacion_chats).
function _segDe(d, hora) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(d || '')), h = /^(\d{1,2}):(\d{2}):(\d{2})/.exec(String(hora || '').trim());
  return m && h ? Date.UTC(+m[1], +m[2] - 1, +m[3], +h[1], +h[2], +h[3]) / 1000 : null;
}
// Chats de chat_1 con su cola: el tramo con el asesor (wolkvox_ocupacion_chats) + la cola de su tipificación. Los dos
// guardan el mismo cierre (DATE_CLOSE) y el mismo asesor; se acepta 1 s de diferencia y cada tipificación se usa una vez.
// -> { chats: [{ s, sal (es de salida), d, a, ini, fin }], total, sinCola }. Se guarda el último cálculo mientras no cambien los datos:
// la clave (filas e id máximo de las dos tablas) cambia con cada carga, porque las dos usan AUTOINCREMENT (un id nunca se repite
// al borrar y volver a cargar un día) y nadie las modifica con UPDATE.
let _memoChats = null;
function chatsConCola(db, campana) {
  OC.asegurarTabla(db);
  const marca = (sql) => Object.values(db.prepare(sql).get(campana)).join(':');
  const clave = [campana,
    marca('SELECT COUNT(*) n, MAX(id) m FROM wolkvox_ocupacion_chats WHERE campana = ?'),
    marca("SELECT COUNT(*) n, MAX(id) m FROM tipificaciones WHERE campana = ? AND canal = 'WHATSAPP'")].join('|');
  if (_memoChats && _memoChats.db === db && _memoChats.clave === clave) return _memoChats.r;
  const porClave = new Map();
  // Todas las tipificaciones (también la salida), para que un chat de salida no tome la cola de otro; la salida se marca.
  for (const t of db.prepare("SELECT agente, substr(fecha,1,10) AS d, hora, skill, tipoInteraccion FROM tipificaciones WHERE campana = ? AND canal = 'WHATSAPP'").iterate(campana)) {
    const seg = _segDe(t.d, t.hora);
    if (seg == null) continue;
    const k = _norm(t.agente) + '|' + seg, v = { s: t.skill, sal: t.tipoInteraccion === 'outbound_ma' };
    const l = porClave.get(k);
    if (l) l.push(v); else porClave.set(k, [v]);
  }
  const chats = [];
  let total = 0, sinCola = 0;
  for (const c of db.prepare('SELECT cierre, agente, ini, fin FROM wolkvox_ocupacion_chats WHERE campana = ? ORDER BY fin, id').iterate(campana)) {
    total++;
    const a = _norm(c.agente);
    let l = null;
    for (const s of [c.fin, c.fin - 1, c.fin + 1]) { const x = porClave.get(a + '|' + s); if (x && x.length) { l = x; break; } }
    if (!l) { sinCola++; continue; }
    const v = l.shift();
    chats.push({ s: v.s, sal: v.sal, d: c.cierre, a: c.agente, ini: c.ini, fin: c.fin });
  }
  const r = { chats, total, sinCola };
  _memoChats = { db, clave, r };
  return r;
}
// TMO de WhatsApp por cola y día: [cola, día, chats con tiempo, segundos, chats de 24 h o más (no entran)].
function tmoWhatsapp(chats) {
  const por = new Map();
  for (const c of chats) {
    if (c.sal || !colaWaEntrada(c.s)) continue;
    const k = c.s + '|' + c.d;
    const o = por.get(k) || por.set(k, [c.s, c.d, 0, 0, 0]).get(k);
    const dur = c.fin - c.ini;
    if (dur >= DIA_SEG) o[4]++;
    else if (dur > 0) { o[2]++; o[3] += dur; }
  }
  return [...por.values()].sort((x, y) => (x[1] < y[1] ? -1 : x[1] > y[1] ? 1 : x[0] < y[0] ? -1 : 1));
}
function ocupacionWhatsapp(db, campana) {
  return OC.listarWhatsapp(db, campana).map((f) => ({ d: f.fecha, n: f.agente, wa: f.waSeg, base: f.baseSeg }));
}

// «Chats abiertos al mismo tiempo» (como el HTML): por asesor, mientras tiene al menos un chat de entrada abierto de las
// colas elegidas, cuántos tiene a la vez. Cada tramo se reparte en los días que toca (corte a medianoche); fuera los de
// 24 h o más. -> { filas: [[día, asesor, Σ chats × segundos, segundos con al menos 1, máximo]], chats: [[día, n]] }.
function simultaneos(db, campana, colas, alias) {
  const sel = new Set((colas || []).map(_norm));
  const porA = new Map(), nDia = new Map();
  for (const c of chatsConCola(db, campana).chats) {
    if (c.sal || !colaWaEntrada(c.s) || !sel.has(_norm(c.s))) continue;
    const dur = c.fin - c.ini;
    if (!(dur > 0) || dur >= DIA_SEG) continue;
    const l = porA.get(c.a);
    if (l) l.push(c); else porA.set(c.a, [c]);
    nDia.set(c.d, (nDia.get(c.d) || 0) + 1);
  }
  const filas = [];
  for (const [a, lista] of porA) {
    const ev = [];
    for (const c of lista) ev.push([c.ini, 1], [c.fin, -1]);
    ev.sort((x, y) => x[0] - y[0] || x[1] - y[1]); // en el mismo segundo, primero el que cierra
    const porDia = new Map();
    const sumar = (t0, t1, n) => {
      while (t0 < t1) {
        const fin = Math.min(t1, (Math.floor(t0 / DIA_SEG) + 1) * DIA_SEG), k = _dia(t0);
        const o = porDia.get(k) || porDia.set(k, { acc: 0, tot: 0, mx: 0 }).get(k);
        o.acc += n * (fin - t0); o.tot += fin - t0; if (n > o.mx) o.mx = n;
        t0 = fin;
      }
    };
    let n = 0, antes = null;
    for (const [t, delta] of ev) { if (antes != null && n > 0 && t > antes) sumar(antes, t, n); n += delta; antes = t; }
    const nombre = alias ? alias(a) : a;
    for (const [d, o] of porDia) filas.push([d, nombre, o.acc, o.tot, o.mx]);
  }
  filas.sort((x, y) => (x[0] < y[0] ? -1 : x[0] > y[0] ? 1 : String(x[1]).localeCompare(String(y[1]), 'es')));
  return { filas, chats: [...nDia].sort((x, y) => (x[0] < y[0] ? -1 : 1)) };
}
// Colas de entrada que tienen chats con tiempo (para validar lo que pide la pantalla).
function colasConChats(db, campana) {
  return [...new Set(chatsConCola(db, campana).chats.filter((c) => !c.sal && colaWaEntrada(c.s)).map((c) => c.s))].sort();
}

// ── Calidad (fase 4) ──
const _json = (s, def) => { if (s == null || s === '') return def; try { return JSON.parse(s); } catch (e) { return def; } };
// «Invalid Date» guardado como asesor (Fase 333) no es un nombre: la pantalla lo muestra «Sin asesor», como en Calidad.
const _nombreInvalido = (n) => /^\s*invalid date\s*$/i.test(String(n == null ? '' : n));
// Como GET /monitoreos (soloPropios, Fase 334): el rol CALIDAD ve solo lo que calificó; el supervisor y los demás, el
// consolidado de la pestaña Calidad del tablero; el administrador, todo.
function _calSoloPropios(actor) {
  return !!actor && !actor.isMasterAdmin && !isFullAdmin(actor) && actor.rol === 'CALIDAD';
}
const _CAL_COLS = 'id, campana, asesor, fecha, mes, idLlamada, codificacion, canalAuditado, answers, puntaje, fallos, plantillaId, extras, evaluador, observaciones';
const _CAL_PROPIOS = ' AND (evaluadorUserId = @uid OR (evaluadorUserId IS NULL AND nombre_clave(evaluador) = @nombre))';
// Solo lo que pinta la sección (nunca el teléfono ni quién lo vio). Interno: también evaluador, observaciones y extras.
function _monitoreoNuevo(r, interno) {
  const ex = _json(r.extras, null);
  const m = {
    id: r.id, campana: r.campana, asesor: r.asesor, fecha: r.fecha, mes: r.mes,
    idLlamada: r.idLlamada || '', codificacion: r.codificacion || '', canalAuditado: r.canalAuditado || null,
    answers: _json(r.answers, {}), puntaje: r.puntaje, fallos: r.fallos, plantillaId: r.plantillaId || null,
  };
  if (interno) Object.assign(m, { evaluador: r.evaluador || '', observaciones: r.observaciones || '', extras: ex });
  else m.extras = ex && ex.tipoLlamada ? { tipoLlamada: ex.tipoLlamada } : null;
  return m;
}
function monitoreosCalidad(db, actor, campana) {
  const propios = _calSoloPropios(actor);
  return db.prepare('SELECT ' + _CAL_COLS + ' FROM monitoreos WHERE campana = @campana' + (propios ? _CAL_PROPIOS : '') + ' ORDER BY id DESC')
    .all({ campana, uid: (actor && actor.id) || 0, nombre: claveNombre((actor && actor.nombre) || '') })
    .map((r) => _monitoreoNuevo(r, !priv.esCuentaCliente(actor)));
}
// Plantillas de la campaña (también las versiones viejas, con las que se calificaron monitoreos de antes).
function plantillasCalidad(db, campana) {
  return db.prepare('SELECT id, nombre, campana, engine, items, principal, activo FROM calidad_plantillas WHERE campana = ? ORDER BY principal DESC, id').all(campana)
    .map((r) => ({
      id: r.id, nombre: r.nombre || r.campana, campana: r.campana, engine: r.engine, items: _json(r.items, []),
      principal: r.principal === undefined ? true : !!r.principal, activo: r.activo === undefined ? true : !!r.activo,
    }));
}
// Todos los asesores con monitoreos de la campaña (para el mapa de seudónimos; el cliente nunca es CALIDAD).
function _nombresCalidad(db, campana) {
  return db.prepare('SELECT DISTINCT asesor FROM monitoreos WHERE campana = ?').all(campana).map((r) => r.asesor).filter((n) => !_nombreInvalido(n));
}

// Un solo mapa de seudónimos para todo el tablero: todos los asesores que aparecen en cualquier sección.
function _aliasCliente(db, campana, partes) {
  const p = partes || {};
  const nombres = (p.ocu || ocupacion(db, campana)).map((f) => f.n)
    .concat((p.agd || agendasPorDia(db, campana)).map((r) => r[2]))
    .concat((p.agw || agendasWhatsapp(db, campana)).map((r) => r[2]))
    .concat((p.ocw || ocupacionWhatsapp(db, campana)).map((f) => f.n))
    .concat(chatsConCola(db, campana).chats.map((c) => c.a))
    .concat(_nombresCalidad(db, campana));
  return priv.seudonimos(nombres);
}

// Todo lo que pinta el tablero. `actor` decide si los asesores van con seudónimo.
function datos(db, actor, campana) {
  campana = campana || CAMPANA_ORLANT;
  const wa = whatsappFlujo(db, campana);
  const cc = chatsConCola(db, campana);
  const out = {
    campana,
    call: flujo(db, campana),
    mot: cdrEntrada(db, campana),
    ocu: ocupacion(db, campana),
    agd: agendasPorDia(db, campana),
    wpp: wa.dias,
    wppSoloMes: wa.soloMes,
    wans: whatsappRespuesta(db, campana),
    motw: cdrWhatsapp(db, campana),
    agw: agendasWhatsapp(db, campana),
    tmw: tmoWhatsapp(cc.chats),
    chatsInfo: { total: cc.total, sinCola: cc.sinCola },
    ocw: ocupacionWhatsapp(db, campana),
    agx: { sede: agendasPor(db, campana, 'sede'), esp: agendasPor(db, campana, 'esp'), ent: agendasPor(db, campana, 'ent') },
    ina: { mes: inasistenciaPor(db, campana, 'mes'), sede: inasistenciaPor(db, campana, 'sede'), esp: inasistenciaPor(db, campana, 'esp'), ent: inasistenciaPor(db, campana, 'ent') },
    agendaCodigos: AGENDA_COD.slice(),
    seudonimos: false,
  };
  if (priv.esCuentaCliente(actor)) {
    const alias = _aliasCliente(db, campana, out);
    out.ocu = out.ocu.map((f) => Object.assign({}, f, { n: alias(f.n) }));
    out.agd = out.agd.map((r) => [r[0], r[1], alias(r[2]), r[3]]);
    out.agw = out.agw.map((r) => [r[0], r[1], alias(r[2]), r[3]]);
    out.ocw = out.ocw.map((f) => Object.assign({}, f, { n: alias(f.n) }));
    out.seudonimos = true;
  }
  return out;
}

// «Chats abiertos al mismo tiempo» de las colas elegidas, con los mismos seudónimos que `datos`.
function datosSimultaneos(db, actor, campana, colas) {
  campana = campana || CAMPANA_ORLANT;
  const cliente = priv.esCuentaCliente(actor);
  const r = simultaneos(db, campana, colas, cliente ? _aliasCliente(db, campana) : null);
  return Object.assign(r, { seudonimos: cliente });
}

// Calidad (fase 4): los monitoreos y las plantillas de la campaña, con los mismos seudónimos que `datos`.
// propios = el rol CALIDAD (solo lo que calificó); evaluador = si la respuesta trae evaluador y observaciones.
function datosCalidad(db, actor, campana) {
  campana = campana || CAMPANA_ORLANT;
  const cliente = priv.esCuentaCliente(actor);
  let monitoreos = monitoreosCalidad(db, actor, campana);
  if (cliente) {
    const alias = _aliasCliente(db, campana);
    monitoreos = monitoreos.map((m) => Object.assign(m, { asesor: _nombreInvalido(m.asesor) ? m.asesor : alias(m.asesor) }));
  }
  return { campana, monitoreos, plantillas: plantillasCalidad(db, campana), seudonimos: cliente, propios: _calSoloPropios(actor), evaluador: !cliente };
}

module.exports = { datos, datosSimultaneos, datosCalidad, simultaneos, colasConChats, chatsConCola, colaWaEntrada, lineaDeSkill, AGENDA_COD };
