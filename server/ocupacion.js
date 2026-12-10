// ocupacion.js — Fase OC1 (Edwin, 02/12/2026, autorizado por escrito por el usuario): ocupación de llamadas de los
// asesores de ORLANT desde Wolkvox «Agentes › 1. Agente tiempo por estado» (agent_1), un día por consulta (agent_1 no
// trae la fecha por fila). Se guarda SOLO: fecha, id y nombre del asesor, % de ocupación y tiempo logueado (segundos);
// desde la Fase OC3 el tiempo ocupado y la base, y desde el 10/12/2026 (ORLANT nuevo) el ACW y las llamadas del día.
// Nunca la cédula (agent_dni) ni los demás tiempos. Reemplazo por día con respaldo (wolkvox_ocupacion_respaldo).
'use strict';

const CAMPANAS = Object.freeze(['ORLANT']); // lista cerrada: ampliar = autorización nueva

function asegurarTabla(db) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS wolkvox_ocupacion (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      campana TEXT NOT NULL,
      fecha TEXT NOT NULL,
      agenteId TEXT NOT NULL DEFAULT '',
      agente TEXT NOT NULL,
      ocupacion REAL NOT NULL,
      loginSeg INTEGER,
      archivoNombre TEXT,
      createdAt TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_wolkvox_ocupacion ON wolkvox_ocupacion (campana, fecha);
    CREATE TABLE IF NOT EXISTS wolkvox_ocupacion_respaldo (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      campana TEXT NOT NULL, fecha TEXT NOT NULL, agenteId TEXT, agente TEXT, ocupacion REAL, loginSeg INTEGER,
      guardadoEn TEXT NOT NULL
    );
    -- Ocupación de WhatsApp (decisión del 07/12/2026): cuándo tuvo cada asesor un chat abierto. Una fila por chat (chat_1),
    -- solo el asesor y las horas (segundos, hora de Colombia); nada del cliente. «cierre» es el día en que se cerró.
    CREATE TABLE IF NOT EXISTS wolkvox_ocupacion_chats (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      campana TEXT NOT NULL,
      cierre TEXT NOT NULL,
      agente TEXT NOT NULL,
      ini INTEGER NOT NULL,
      fin INTEGER NOT NULL,
      archivoNombre TEXT,
      createdAt TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_wolkvox_ocupacion_chats ON wolkvox_ocupacion_chats (campana, cierre);
    CREATE TABLE IF NOT EXISTS wolkvox_ocupacion_chats_respaldo (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      campana TEXT NOT NULL, cierre TEXT NOT NULL, agente TEXT NOT NULL, ini INTEGER NOT NULL, fin INTEGER NOT NULL, archivoNombre TEXT, createdAt TEXT,
      guardadoEn TEXT NOT NULL
    );
  `);
  // Fase OC3: los dos tiempos de la fórmula de Wolkvox (ocupado = entrante + saliente + ACW; base = conectado − aux).
  const cols = db.prepare('PRAGMA table_info(wolkvox_ocupacion)').all().map((c) => c.name);
  if (!cols.includes('ocupadoSeg')) db.exec('ALTER TABLE wolkvox_ocupacion ADD COLUMN ocupadoSeg INTEGER');
  if (!cols.includes('baseSeg')) db.exec('ALTER TABLE wolkvox_ocupacion ADD COLUMN baseSeg INTEGER');
  // Revisión 03/12/2026: el respaldo guarda también esos dos tiempos; sin ellos, un día restaurado pesaría por el tiempo
  // conectado y ya no cuadraría con Wolkvox. Solo agrega columnas (las filas de respaldo que ya existen quedan igual).
  const colsR = db.prepare('PRAGMA table_info(wolkvox_ocupacion_respaldo)').all().map((c) => c.name);
  if (!colsR.includes('ocupadoSeg')) db.exec('ALTER TABLE wolkvox_ocupacion_respaldo ADD COLUMN ocupadoSeg INTEGER');
  if (!colsR.includes('baseSeg')) db.exec('ALTER TABLE wolkvox_ocupacion_respaldo ADD COLUMN baseSeg INTEGER');
  // ORLANT nuevo (usuario, 10/12/2026, por escrito): el ACW (acw_time) y las llamadas (calls) del asesor ese día, para el
  // «ACW promedio» (ACW ÷ llamadas, entrada y salida juntas). Salen de la MISMA consulta diaria de agent_1: sin consultas
  // nuevas. Solo desde el 10/12/2026: los días de antes quedan sin dato (NULL), nunca en 0, y no se reconsultan.
  for (const t of ['wolkvox_ocupacion', 'wolkvox_ocupacion_respaldo']) {
    const c = db.prepare('PRAGMA table_info(' + t + ')').all().map((x) => x.name);
    if (!c.includes('acwSeg')) db.exec('ALTER TABLE ' + t + ' ADD COLUMN acwSeg INTEGER');
    if (!c.includes('llamadas')) db.exec('ALTER TABLE ' + t + ' ADD COLUMN llamadas INTEGER');
  }
  // ORLANT nuevo (revisión final, 10/12/2026): la hora en que se abrió el chat (`date` de la MISMA descarga de chat_1). Con ella
  // se enlaza con su tipificación, que guarda esa hora. Sigue siendo solo el asesor y sus horas; lo ya guardado queda sin dato.
  for (const t of ['wolkvox_ocupacion_chats', 'wolkvox_ocupacion_chats_respaldo']) {
    const c = db.prepare('PRAGMA table_info(' + t + ')').all().map((x) => x.name);
    if (!c.includes('abre')) db.exec('ALTER TABLE ' + t + ' ADD COLUMN abre INTEGER');
  }
}

const _v = (r, k) => { if (!r || typeof r !== 'object') return undefined; if (k in r) return r[k]; const kk = Object.keys(r).find((x) => x.toLowerCase() === k); return kk === undefined ? undefined : r[kk]; };
// «85.3 %», «85,3», 85.3 -> 85.3. Una fracción (0.853) se detecta por día (todas ≤ 1) en filasDeAgent1.
function numero(v) {
  if (typeof v === 'number') return Number.isFinite(v) ? v : NaN;
  if (typeof v !== 'string') return NaN;
  const m = v.trim().match(/^(-?\d+(?:[.,]\d+)?)\s*%?$/);
  return m ? Number(m[1].replace(',', '.')) : NaN;
}
function conPorcentaje(v) { return typeof v === 'string' && v.includes('%'); }
// «0:1:5», «00:01:05», 65 -> segundos
function segundos(v) {
  if (typeof v === 'number') return Number.isFinite(v) ? Math.round(v) : null;
  if (typeof v !== 'string') return null;
  const s = v.trim();
  if (/^\d+(\.\d+)?$/.test(s)) return Math.round(Number(s));
  const m = s.match(/^(\d{1,4}):(\d{1,2}):(\d{1,2})$/);
  return m ? Number(m[1]) * 3600 + Number(m[2]) * 60 + Number(m[3]) : null;
}

// Respuesta de agent_1 de UN día -> { filas: [{ agenteId, agente, ocupacion, loginSeg }], sinDato, formato } o { error }.
// Solo asesores con nombre y ocupación numérica entre 0 y 100. La cédula y lo demás se descartan aquí, en memoria.
function filasDeAgent1(data) {
  if (!Array.isArray(data)) return { error: 'sin lista de datos' };
  if (data.length && !data.some((r) => _v(r, 'occupancy') !== undefined)) return { error: 'falta la columna occupancy' };
  const crudas = [];
  let sinDato = 0;
  for (const r of data) {
    const agente = String(_v(r, 'agent_name') == null ? '' : _v(r, 'agent_name')).trim().slice(0, 120);
    const occ = _v(r, 'occupancy');
    const n = numero(occ);
    if (!agente || !Number.isFinite(n) || n < 0) { sinDato++; continue; }
    // Fase OC3 (validado el 02/12/2026 contra el informe de Wolkvox de noviembre, 20 asesores, error 0,02 pts):
    // OCCUPANCY = (inbound_time + outbound_time + acw_time) ÷ (login_time − aux_time).
    const loginSeg = segundos(_v(r, 'login_time')), aux = segundos(_v(r, 'aux_time'));
    const partes = ['inbound_time', 'outbound_time', 'acw_time'].map((k) => segundos(_v(r, k)));
    const ocupadoSeg = partes.every((x) => x != null) ? partes.reduce((a, b) => a + b, 0) : null;
    const baseSeg = loginSeg != null && aux != null ? Math.max(0, loginSeg - aux) : null;
    // ORLANT nuevo (10/12/2026): ACW y llamadas del día (para el ACW promedio). Sin dato si no vienen.
    const acwSeg = partes[2];
    const callsN = numero(_v(r, 'calls'));
    const llamadas = Number.isFinite(callsN) && callsN >= 0 ? Math.round(callsN) : null;
    crudas.push({ agenteId: String(_v(r, 'agent_id') == null ? '' : _v(r, 'agent_id')).replace(/[^0-9A-Za-z_-]/g, '').slice(0, 30), agente, n, pct: conPorcentaje(occ), loginSeg, ocupadoSeg, baseSeg, acwSeg, llamadas });
  }
  // Formato: con «%» o > 1 en algún valor = porcentaje; todos ≤ 1 y sin «%» = fracción (se pasa a %).
  const fraccion = crudas.length > 0 && !crudas.some((c) => c.pct || c.n > 1);
  const filas = [];
  for (const c of crudas) {
    const pct = fraccion ? c.n * 100 : c.n;
    if (pct > 100) { sinDato++; continue; }
    filas.push({ agenteId: c.agenteId, agente: c.agente, ocupacion: Math.round(pct * 100) / 100, loginSeg: c.loginSeg, ocupadoSeg: c.ocupadoSeg, baseSeg: c.baseSeg, acwSeg: c.acwSeg, llamadas: c.llamadas });
  }
  return { filas, sinDato, formato: fraccion ? 'fracción (0–1, pasada a %)' : (crudas.some((c) => c.pct) ? 'porcentaje con «%»' : 'número 0–100') };
}

// Reemplaza la ocupación de UN día de la campaña (respaldo antes). -> { insertadas, borradas }
function cargarDia(db, { campana, fecha, filas, archivoNombre }) {
  if (!CAMPANAS.includes(campana)) throw new Error('Campaña no autorizada para la ocupación');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(fecha))) throw new Error('Fecha inválida');
  asegurarTabla(db);
  const ahora = new Date().toISOString();
  let borradas = 0;
  db.transaction(() => {
    db.prepare('INSERT INTO wolkvox_ocupacion_respaldo (campana, fecha, agenteId, agente, ocupacion, loginSeg, ocupadoSeg, baseSeg, acwSeg, llamadas, guardadoEn) SELECT campana, fecha, agenteId, agente, ocupacion, loginSeg, ocupadoSeg, baseSeg, acwSeg, llamadas, ? FROM wolkvox_ocupacion WHERE campana = ? AND fecha = ?').run(ahora, campana, fecha);
    borradas = db.prepare('DELETE FROM wolkvox_ocupacion WHERE campana = ? AND fecha = ?').run(campana, fecha).changes;
    const ins = db.prepare('INSERT INTO wolkvox_ocupacion (campana, fecha, agenteId, agente, ocupacion, loginSeg, ocupadoSeg, baseSeg, acwSeg, llamadas, archivoNombre, createdAt) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)');
    const n = (x) => (x == null ? null : x);
    for (const f of filas) ins.run(campana, fecha, f.agenteId || '', f.agente, f.ocupacion, n(f.loginSeg), n(f.ocupadoSeg), n(f.baseSeg), n(f.acwSeg), n(f.llamadas), archivoNombre || null, ahora);
  })();
  return { insertadas: filas.length, borradas };
}

// Fase OC5 (usuario, 03/12/2026): los usuarios de Wolkvox que no son asesores de la campaña (no cuentan en la
// ocupación) viven en configuración, no en el código público: OCUPACION_EXCLUIDOS (SSM), nombres separados por «;»
// o saltos de línea. Se comparan sin tildes, mayúsculas ni espacios de más. Sus filas siguen en la base (no se borran);
// solo no salen de listar() — ni al tablero, ni a la API, ni al diagnóstico por asesor.
function normNombre(s) { return String(s == null ? '' : s).normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/\s+/g, ' ').trim().toUpperCase(); }
function excluidos() {
  return new Set(String(process.env.OCUPACION_EXCLUIDOS || '').split(/[;\n]/).map(normNombre).filter(Boolean));
}

// Fase OC7 (usuario, 03/12/2026): una cuenta de respaldo de Wolkvox con el sufijo «_falla» es la misma persona que la
// cuenta sin el sufijo: sus días se suman a esa (mismo nombre en la API, el tablero y el diagnóstico; la fórmula
// Σ ocupado ÷ Σ base las junta sola). La base no cambia: las filas siguen guardadas con su nombre de Wolkvox.
const SUFIJO_RESPALDO = /\s*_\s*falla\s*$/i;
function nombreAsesor(s) { return String(s == null ? '' : s).replace(SUFIJO_RESPALDO, '').trim(); }

function listar(db, campana) {
  asegurarTabla(db);
  const fuera = excluidos();
  const filas = db.prepare('SELECT fecha, agenteId, agente, ocupacion, loginSeg, ocupadoSeg, baseSeg, acwSeg, llamadas FROM wolkvox_ocupacion WHERE campana = ? ORDER BY fecha, agente').all(campana)
    .map((f) => (SUFIJO_RESPALDO.test(f.agente) ? Object.assign(f, { agente: nombreAsesor(f.agente) }) : f));
  return fuera.size ? filas.filter((f) => !fuera.has(normNombre(f.agente))) : filas;
}

// ── Ocupación de WhatsApp (decisión del usuario, 07/12/2026: opción B) ──
// Ocupación WhatsApp % = tiempo con AL MENOS UN chat abierto ÷ tiempo disponible (conectado − auxiliares, el baseSeg de
// agent_1). Los chats que se cruzan cuentan una sola vez y nunca más que el tiempo disponible del día: no pasa de 100 %.
// Sale de la misma descarga de chat_1 de la Tipificación de WhatsApp, sin consultas nuevas.
// «2026-11-23 08:15:02», «2026-11-23T08:15:02» o «20261123081502» -> segundos (hora de Colombia, sin convertir).
function segFechaHora(v) {
  const m = String(v == null ? '' : v).trim().match(/^(\d{4})-?(\d{2})-?(\d{2})[ T]?(\d{2}):?(\d{2}):?(\d{2})/);
  return m ? Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +m[6]) / 1000 : null;
}
const _dia = (s) => new Date(s * 1000).toISOString().slice(0, 10);
// Respuesta de chat_1 -> { filas: [{ cierre, agente, ini, fin, abre }], sinDato, fuera } o { error }. El asesor tuvo el chat desde
// «cierre − time_on_agent» (nunca antes de que empezara, `abre`) hasta el cierre. Lo demás del chat se descarta aquí, en memoria.
// (Medido con 13.218 chats reales de septiembre: ese tramo cabe en el chat en el 97–99 % de los casos.)
function chatsAbiertos(data, { desde, hasta }) {
  if (!Array.isArray(data)) return { error: 'sin lista de datos' };
  if (data.length && !data.some((r) => _v(r, 'time_on_agent') !== undefined && _v(r, 'date_close') !== undefined)) return { error: 'faltan date_close o time_on_agent' };
  const filas = [];
  let sinDato = 0, fuera = 0;
  for (const r of data) {
    const agente = String(_v(r, 'agent_name') == null ? '' : _v(r, 'agent_name')).trim().slice(0, 120);
    const canal = String(_v(r, 'channel') == null ? '' : _v(r, 'channel'));
    if (canal && !/whatsapp/i.test(canal)) { fuera++; continue; }
    const fin = segFechaHora(_v(r, 'date_close')), t = segundos(_v(r, 'time_on_agent')), abre = segFechaHora(_v(r, 'date'));
    if (!agente || fin == null || t == null || !(t > 0)) { sinDato++; continue; }
    const cierre = _dia(fin);
    if (cierre < desde || cierre > hasta) { fuera++; continue; }
    const ini = abre != null && abre < fin ? Math.max(fin - t, abre) : fin - t;
    filas.push({ cierre, agente, ini, fin, abre });
  }
  return { filas, sinDato, fuera };
}
// Reemplaza los chats cerrados de «desde» a «hasta» (respaldo antes). Sin filas, no cambia nada. -> { insertadas, borradas }
function cargarChats(db, { campana, desde, hasta, filas, archivoNombre }) {
  if (!CAMPANAS.includes(campana)) throw new Error('Campaña no autorizada para la ocupación');
  if (![desde, hasta].every((f) => /^\d{4}-\d{2}-\d{2}$/.test(String(f)))) throw new Error('Fecha inválida');
  asegurarTabla(db);
  if (!filas.length) return { insertadas: 0, borradas: 0 };
  const ahora = new Date().toISOString();
  let borradas = 0;
  db.transaction(() => {
    db.prepare('INSERT INTO wolkvox_ocupacion_chats_respaldo (campana, cierre, agente, ini, fin, abre, archivoNombre, createdAt, guardadoEn) SELECT campana, cierre, agente, ini, fin, abre, archivoNombre, createdAt, ? FROM wolkvox_ocupacion_chats WHERE campana = ? AND cierre BETWEEN ? AND ?').run(ahora, campana, desde, hasta);
    borradas = db.prepare('DELETE FROM wolkvox_ocupacion_chats WHERE campana = ? AND cierre BETWEEN ? AND ?').run(campana, desde, hasta).changes;
    const ins = db.prepare('INSERT INTO wolkvox_ocupacion_chats (campana, cierre, agente, ini, fin, abre, archivoNombre, createdAt) VALUES (?,?,?,?,?,?,?,?)');
    for (const f of filas) ins.run(campana, f.cierre, f.agente, f.ini, f.fin, f.abre == null ? null : f.abre, archivoNombre || null, ahora);
  })();
  return { insertadas: filas.length, borradas };
}
// [[8,10],[9,12],[15,16]] -> [[8,12],[15,16]]
function unirIntervalos(l) {
  const o = [];
  for (const i of l.slice().sort((a, b) => a[0] - b[0])) { const q = o[o.length - 1]; if (q && i[0] <= q[1]) q[1] = Math.max(q[1], i[1]); else o.push(i.slice()); }
  return o;
}
// Una fila por asesor y día con tiempo disponible: { fecha, agente, waSeg, baseSeg }, waSeg ≤ baseSeg. Los asesores son los
// de la ocupación de llamadas (agent_1): mismas exclusiones y cuentas «_falla» unidas (sus chats se cruzan como uno solo).
// Wolkvox no da las horas de entrada y salida, así que de cada día cuenta solo entre el primer y el último movimiento de
// chats del asesor (apertura o cierre, de 6:00 a 20:00): la noche de un chat que quedó abierto no cuenta. Solo los días
// con chats cargados: un día sin descargar no baja el porcentaje.
function _calcularWhatsapp(db, campana) {
  const chats = db.prepare('SELECT cierre, agente, ini, fin FROM wolkvox_ocupacion_chats WHERE campana = ?').all(campana);
  const dias = new Set(chats.map((c) => c.cierre));
  const por = new Map();
  for (const f of listar(db, campana)) {
    const k = normNombre(f.agente);
    if (!por.has(k)) por.set(k, { agente: f.agente, base: new Map(), ints: [], mov: new Map() });
    // Sin baseSeg (días anteriores a la Fase OC3), el tiempo conectado, como en la ocupación de llamadas.
    if (dias.has(f.fecha)) { const b = por.get(k).base; b.set(f.fecha, (b.get(f.fecha) || 0) + ((f.baseSeg != null ? f.baseSeg : f.loginSeg) || 0)); }
  }
  const claves = new Map(); // nombre de Wolkvox -> clave del asesor (son pocos nombres y muchos chats)
  for (const c of chats) {
    if (!claves.has(c.agente)) claves.set(c.agente, normNombre(nombreAsesor(c.agente)));
    const a = por.get(claves.get(c.agente));
    if (!a) continue;
    a.ints.push([c.ini, c.fin]);
    for (const p of [c.ini, c.fin]) {
      const hora = p % 86400; // las fechas se leen como si fueran UTC: el resultado no depende de la zona del servidor
      if (hora < 6 * 3600 || hora > 20 * 3600) continue;
      const d = Math.floor(p / 86400), m = a.mov.get(d);
      if (!m) a.mov.set(d, [p, p]); else { m[0] = Math.min(m[0], p); m[1] = Math.max(m[1], p); }
    }
  }
  const out = [];
  for (const a of por.values()) {
    // Cada tramo se reparte solo en los días que toca (con un año de chats, recorrer todos los tramos por día tardaba 1 s).
    const abierto = new Map();
    for (const [ini, fin] of unirIntervalos(a.ints)) {
      for (let d = Math.floor(ini / 86400); d <= Math.floor(fin / 86400); d++) {
        const m = a.mov.get(d);
        if (m) abierto.set(d, (abierto.get(d) || 0) + Math.max(0, Math.min(fin, m[1]) - Math.max(ini, m[0])));
      }
    }
    for (const [fecha, baseSeg] of a.base) {
      if (baseSeg > 0) out.push({ fecha, agente: a.agente, waSeg: Math.min(baseSeg, abierto.get(Date.parse(fecha) / 86400000) || 0), baseSeg });
    }
  }
  const es = new Intl.Collator('es');
  return out.sort((x, y) => (x.fecha < y.fecha ? -1 : x.fecha > y.fecha ? 1 : es.compare(x.agente, y.agente)));
}
// Se guarda el último cálculo mientras no cambien los datos ni los excluidos (son decenas de miles de chats).
let _memoWa = null;
function listarWhatsapp(db, campana) {
  asegurarTabla(db);
  const marca = (t) => Object.values(db.prepare('SELECT COUNT(*) n, MAX(id) m FROM ' + t + ' WHERE campana = ?').get(campana)).join(':');
  const clave = [campana, marca('wolkvox_ocupacion_chats'), marca('wolkvox_ocupacion'), process.env.OCUPACION_EXCLUIDOS || ''].join('|');
  if (!_memoWa || _memoWa.db !== db || _memoWa.clave !== clave) _memoWa = { db, clave, filas: _calcularWhatsapp(db, campana) };
  return _memoWa.filas;
}

// Fase OC2 (OK del usuario, 02/12/2026): respuesta de agent_1 de un MES completo (como el informe de Edwin) -> por asesor
// la OCCUPANCY de Wolkvox y sus tiempos en segundos (sin la cédula ni el id), en memoria, sin guardar.
function diagnosticoMes(data) {
  if (!Array.isArray(data)) return { error: 'sin lista de datos' };
  const T = ['login_time', 'inbound_time', 'outbound_time', 'acw_time', 'ready_time', 'aux_time', 'ring_time'];
  return { filas: data.map((r) => {
    const o = { agente: String(_v(r, 'agent_name') == null ? '' : _v(r, 'agent_name')).trim().slice(0, 120), occupancy: numero(_v(r, 'occupancy')), occupancyTexto: String(_v(r, 'occupancy') == null ? '' : _v(r, 'occupancy')).slice(0, 12) };
    for (const k of T) o[k.replace('_time', 'Seg')] = segundos(_v(r, k));
    return o;
  }).filter((o) => o.agente) };
}
// Lo que muestra el tablero, por asesor, para el mes: promedio simple (todos los días), solo días conectados y ponderado
// por tiempo conectado (Σ ocupación × conexión ÷ Σ conexión).
function tableroPorAsesor(db, campana, mes) {
  const out = {};
  for (const f of listar(db, campana)) {
    if (f.fecha.slice(0, 7) !== mes) continue;
    const a = out[f.agente] = out[f.agente] || { n: 0, s: 0, nc: 0, sc: 0, sp: 0, lp: 0 };
    a.n++; a.s += f.ocupacion;
    if (f.loginSeg == null || f.loginSeg > 0) { a.nc++; a.sc += f.ocupacion; }
    if (f.loginSeg > 0) { a.sp += f.ocupacion * f.loginSeg; a.lp += f.loginSeg; }
  }
  const r = (x) => Math.round(x * 10) / 10;
  const L = require('../public/js/trafico-logic.js');
  const del = listar(db, campana).filter((f) => f.fecha.slice(0, 7) === mes);
  return Object.fromEntries(Object.entries(out).map(([k, a]) => [k, { dias: a.n, diasConectado: a.nc, simple: r(a.s / a.n), conectado: a.nc ? r(a.sc / a.nc) : null, ponderado: a.lp ? r(a.sp / a.lp) : null, tablero: L.ocupacionAgregar(del.filter((f) => f.agente === k), {}).promedio }]));
}

module.exports = { chatsAbiertos, cargarChats, unirIntervalos, listarWhatsapp, CAMPANAS, asegurarTabla, filasDeAgent1, cargarDia, listar, numero, segundos, diagnosticoMes, tableroPorAsesor, excluidos, normNombre, nombreAsesor };
