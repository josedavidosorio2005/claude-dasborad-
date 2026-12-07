// ocupacion.js — Fase OC1 (Edwin, 02/12/2026, autorizado por escrito por el usuario): ocupación de llamadas de los
// asesores de ORLANT desde Wolkvox «Agentes › 1. Agente tiempo por estado» (agent_1), un día por consulta (agent_1 no
// trae la fecha por fila). Se guarda SOLO: fecha, id y nombre del asesor, % de ocupación y tiempo logueado (segundos).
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
    crudas.push({ agenteId: String(_v(r, 'agent_id') == null ? '' : _v(r, 'agent_id')).replace(/[^0-9A-Za-z_-]/g, '').slice(0, 30), agente, n, pct: conPorcentaje(occ), loginSeg, ocupadoSeg, baseSeg });
  }
  // Formato: con «%» o > 1 en algún valor = porcentaje; todos ≤ 1 y sin «%» = fracción (se pasa a %).
  const fraccion = crudas.length > 0 && !crudas.some((c) => c.pct || c.n > 1);
  const filas = [];
  for (const c of crudas) {
    const pct = fraccion ? c.n * 100 : c.n;
    if (pct > 100) { sinDato++; continue; }
    filas.push({ agenteId: c.agenteId, agente: c.agente, ocupacion: Math.round(pct * 100) / 100, loginSeg: c.loginSeg, ocupadoSeg: c.ocupadoSeg, baseSeg: c.baseSeg });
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
    db.prepare('INSERT INTO wolkvox_ocupacion_respaldo (campana, fecha, agenteId, agente, ocupacion, loginSeg, ocupadoSeg, baseSeg, guardadoEn) SELECT campana, fecha, agenteId, agente, ocupacion, loginSeg, ocupadoSeg, baseSeg, ? FROM wolkvox_ocupacion WHERE campana = ? AND fecha = ?').run(ahora, campana, fecha);
    borradas = db.prepare('DELETE FROM wolkvox_ocupacion WHERE campana = ? AND fecha = ?').run(campana, fecha).changes;
    const ins = db.prepare('INSERT INTO wolkvox_ocupacion (campana, fecha, agenteId, agente, ocupacion, loginSeg, ocupadoSeg, baseSeg, archivoNombre, createdAt) VALUES (?,?,?,?,?,?,?,?,?,?)');
    const n = (x) => (x == null ? null : x);
    for (const f of filas) ins.run(campana, fecha, f.agenteId || '', f.agente, f.ocupacion, n(f.loginSeg), n(f.ocupadoSeg), n(f.baseSeg), archivoNombre || null, ahora);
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
  const filas = db.prepare('SELECT fecha, agenteId, agente, ocupacion, loginSeg, ocupadoSeg, baseSeg FROM wolkvox_ocupacion WHERE campana = ? ORDER BY fecha, agente').all(campana)
    .map((f) => (SUFIJO_RESPALDO.test(f.agente) ? Object.assign(f, { agente: nombreAsesor(f.agente) }) : f));
  return fuera.size ? filas.filter((f) => !fuera.has(normNombre(f.agente))) : filas;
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

// Ocupación de WhatsApp (Edwin, 07/12/2026), diagnóstico sin guardar: respuesta de chat_16 («16. Productividad de
// agentes») -> por agente, solo los campos con forma de número, porcentaje o tiempo, tal como llegan (para ver la unidad),
// y su tiempo disponible (conectado − auxiliares) del mismo rango. Nunca la cédula, teléfonos, correos ni textos.
function diagnosticoChat16(db, campana, data, desde, hasta) {
  if (!Array.isArray(data)) return { error: 'sin lista de datos' };
  const base = {};
  for (const f of listar(db, campana)) if (f.fecha >= desde && f.fecha <= hasta) { const b = base[normNombre(f.agente)] = base[normNombre(f.agente)] || { baseSeg: 0, loginSeg: 0, dias: 0 }; b.baseSeg += f.baseSeg || 0; b.loginSeg += f.loginSeg || 0; if (f.loginSeg > 0) b.dias++; }
  return { filas: data.filter((r) => r && typeof r === 'object').map((r) => {
    const agente = String(_v(r, 'agent_name') == null ? '' : _v(r, 'agent_name')).trim().slice(0, 120);
    const valores = {};
    for (const k of Object.keys(r)) {
      if (!/^[A-Za-z0-9_]{1,40}$/.test(k) || /dni|phone|mail|customer|(^|_)id$/i.test(k)) continue;
      const v = r[k], t = typeof v;
      if ((t === 'number' || t === 'string') && /^-?[\d.,: ]{1,16}\s*%?$/.test(String(v))) valores[k] = { tipo: t, valor: String(v) };
    }
    return { agente, excluido: excluidos().has(normNombre(nombreAsesor(agente))), valores, disponible: base[normNombre(nombreAsesor(agente))] || null };
  }) };
}

// Ocupación de WhatsApp, opción B (usuario, 07/12/2026), diagnóstico sin guardar: respuesta de chat_1 («1. Chats») -> por
// asesor, el tiempo con AL MENOS UN chat abierto (varios a la vez cuentan una sola vez), dentro de su tiempo disponible
// de cada día (conectado − auxiliares, agent_1). De cada chat solo se leen el asesor, el cierre y el tiempo con el asesor:
// estuvo abierto de «cierre − time_on_agent» a «cierre». Nada del cliente.
//  - bDiaSeg: unión del día completo, con tope en el disponible (cuenta también la noche de un chat que quedó abierto);
//  - bJornadaSeg: lo mismo, pero solo entre el primer y el último movimiento de chats del asesor ese día, de 6:00 a 20:00.
function _segFechaHora(v) {
  const m = String(v == null ? '' : v).trim().match(/^(\d{4})-?(\d{2})-?(\d{2})[ T]?(\d{2}):?(\d{2}):?(\d{2})/);
  return m ? Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +m[6]) / 1000 : null;
}
function unirIntervalos(l) {
  const o = [];
  for (const i of l.slice().sort((a, b) => a[0] - b[0])) { const q = o[o.length - 1]; if (q && i[0] <= q[1]) q[1] = Math.max(q[1], i[1]); else o.push(i.slice()); }
  return o;
}
function _dentroDe(l, desde, hasta) { return l.reduce((t, i) => t + Math.max(0, Math.min(i[1], hasta) - Math.max(i[0], desde)), 0); }
function diagnosticoChatsAbiertos(db, campana, data, desde, hasta) {
  if (!Array.isArray(data)) return { error: 'sin lista de datos' };
  if (data.length && !data.some((r) => _v(r, 'time_on_agent') !== undefined && _v(r, 'date_close') !== undefined)) return { error: 'faltan date_close o time_on_agent' };
  const asesores = new Map();
  for (const f of listar(db, campana)) {
    if (f.fecha < desde || f.fecha > hasta || /^\s*pruebas?\s*$/i.test(f.agente)) continue;
    const k = normNombre(f.agente);
    if (!asesores.has(k)) asesores.set(k, { agente: f.agente, base: {}, chats: [] });
    const a = asesores.get(k);
    a.base[f.fecha] = (a.base[f.fecha] || 0) + (f.baseSeg || 0);
  }
  let sinDato = 0, otros = 0, incoherentes = 0;
  for (const r of data) {
    const c = _segFechaHora(_v(r, 'date_close')), t = segundos(_v(r, 'time_on_agent')), ini = _segFechaHora(_v(r, 'date'));
    const a = asesores.get(normNombre(nombreAsesor(_v(r, 'agent_name'))));
    if (!a) { otros++; continue; }
    if (c == null || t == null || t < 0) { sinDato++; continue; }
    if (ini != null && c - t < ini - 60) incoherentes++; // el asesor no pudo tenerlo antes de que empezara
    if (t > 0) a.chats.push([c - t, c]);
  }
  const L = require('../public/js/trafico-logic.js');
  const mias = listar(db, campana).filter((f) => f.fecha >= desde && f.fecha <= hasta);
  const llamadas = (fs) => L.ocupacionAgregar(fs, {}).promedio;
  const filas = [...asesores.values()].map((a) => {
    const union = unirIntervalos(a.chats);
    const o = { agente: a.agente, chats: a.chats.length, baseSeg: 0, sumaSeg: a.chats.reduce((x, i) => x + i[1] - i[0], 0), bDiaSeg: 0, bJornadaSeg: 0, llamadasPct: llamadas(mias.filter((f) => f.agente === a.agente)) };
    for (const [fecha, base] of Object.entries(a.base)) {
      o.baseSeg += base;
      const d0 = _segFechaHora(fecha + ' 00:00:00'), h6 = d0 + 6 * 3600, h20 = d0 + 20 * 3600;
      const mov = a.chats.reduce((x, i) => x.concat(i), []).filter((p) => p >= h6 && p <= h20);
      o.bDiaSeg += Math.min(base, _dentroDe(union, d0, d0 + 86400));
      if (mov.length) o.bJornadaSeg += Math.min(base, _dentroDe(union, Math.min(...mov), Math.max(...mov)));
    }
    return o;
  }).filter((o) => o.baseSeg > 0);
  return { filas, chats: data.length, sinDato, otros, incoherentes, llamadasPct: llamadas(mias) };
}

module.exports = { diagnosticoChatsAbiertos, unirIntervalos, diagnosticoChat16, CAMPANAS, asegurarTabla, filasDeAgent1, cargarDia, listar, numero, segundos, diagnosticoMes, tableroPorAsesor, excluidos, normNombre, nombreAsesor };
