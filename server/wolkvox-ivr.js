// wolkvox-ivr.js — IVR de llamadas del ORLANT real desde Wolkvox `diagram_1` («Detalle de llamadas de IVR»).
// Autorización escrita del usuario (18/12/2026, definición de Jhojan para «Servicio Inbound»; CLAUDE.md):
//  - 1 consulta por día en la corrida de las 7:00 (módulo `ivr`), y el backfill de diciembre de 2026 con «Ejecutar ahora»;
//  - se guardan SOLO conteos por día: total que entró al IVR, «OK» (pasó a la cola), «hang up» (colgó en el IVR) y
//    cuántas llamadas por opción del menú (COD option menu, la última elegida). Nada más.
// De cada fila se leen solo `result` y `cod_opc_menu`, aquí, en memoria. El teléfono (ani), customer_id, conn_id y lo
// demás no se leen ni se guardan.
'use strict';

const MAX_OPCIONES_DIA = 60;
const SIN_OPCION = '(sin opción)';
const OTRO_VALOR = '(otro valor)';
const OTRAS = '(otras opciones)';

function crearTablas(db) {
  db.exec(`CREATE TABLE IF NOT EXISTS wolkvox_ivr_diario (
    campana TEXT NOT NULL,
    fecha TEXT NOT NULL,                 -- AAAA-MM-DD
    total INTEGER NOT NULL DEFAULT 0,    -- llamadas que entraron al IVR
    ok INTEGER NOT NULL DEFAULT 0,       -- result «OK»: pasó a la cola
    colgadas INTEGER NOT NULL DEFAULT 0, -- result «hang up»: colgó en el IVR
    actualizadoEn TEXT NOT NULL,
    PRIMARY KEY (campana, fecha)
  )`);
  db.exec(`CREATE TABLE IF NOT EXISTS wolkvox_ivr_opcion (
    campana TEXT NOT NULL,
    fecha TEXT NOT NULL,
    opcion TEXT NOT NULL,                -- COD option menu (la última opción elegida)
    llamadas INTEGER NOT NULL DEFAULT 0,
    PRIMARY KEY (campana, fecha, opcion)
  )`);
  // Respaldo del día antes de reemplazarlo (solo los mismos conteos, en JSON).
  db.exec(`CREATE TABLE IF NOT EXISTS wolkvox_ivr_respaldo (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    campana TEXT NOT NULL,
    fecha TEXT NOT NULL,
    datos TEXT NOT NULL,
    guardadoEn TEXT NOT NULL
  )`);
}

function _v(fila, clave) {
  for (const k of Object.keys(fila || {})) if (k.toLowerCase() === clave) return fila[k];
  return undefined;
}
function _tiene(fila, clave) {
  return Object.keys(fila || {}).some((k) => k.toLowerCase() === clave);
}
// «OK» / «hang up» sin importar mayúsculas, espacios ni guiones. Otro valor: solo cuenta en el total.
function tipoResultado(v) {
  const n = String(v == null ? '' : v).toUpperCase().replace(/[^A-Z]/g, '');
  if (n === 'OK') return 'ok';
  if (n === 'HANGUP') return 'colgada';
  return 'otro';
}
// La opción del menú, tal cual (recortada). Un valor con 6 o más dígitos seguidos o con «@» no es una opción del menú
// (podría ser un dato que marcó la persona): se cuenta como «(otro valor)», sin guardarlo.
function opcionMenu(v) {
  const s = String(v == null ? '' : v).replace(/\s+/g, ' ').trim();
  if (!s || s === '-' || s === '---') return SIN_OPCION;
  if (/\d{6,}/.test(s) || s.includes('@')) return OTRO_VALOR;
  return s.slice(0, 60);
}

// data: las filas de diagram_1 de UN día. -> { total, ok, colgadas, otros, opciones: [[opcion, n]] } o { error }.
function resumirDia(data) {
  const filas = Array.isArray(data) ? data : [];
  if (filas.length && !filas.some((r) => _tiene(r, 'result'))) return { error: 'sin la columna result' };
  const r = { total: 0, ok: 0, colgadas: 0, otros: 0 };
  const cnt = new Map();
  for (const fila of filas) {
    r.total++;
    const t = tipoResultado(_v(fila, 'result'));
    if (t === 'ok') r.ok++; else if (t === 'colgada') r.colgadas++; else r.otros++;
    const o = opcionMenu(_v(fila, 'cod_opc_menu'));
    cnt.set(o, (cnt.get(o) || 0) + 1);
  }
  let lista = [...cnt.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  if (lista.length > MAX_OPCIONES_DIA) {
    const resto = lista.slice(MAX_OPCIONES_DIA - 1).reduce((t, x) => t + x[1], 0);
    lista = lista.slice(0, MAX_OPCIONES_DIA - 1).concat([[OTRAS, resto]]);
  }
  r.opciones = lista;
  return r;
}

// Reemplaza el día (con respaldo de lo que había), en una transacción. Solo conteos.
function guardarDia(db, campana, fecha, r, ahora) {
  crearTablas(db);
  const cuando = (ahora instanceof Date ? ahora : new Date()).toISOString();
  db.transaction(() => {
    const antes = db.prepare('SELECT total, ok, colgadas FROM wolkvox_ivr_diario WHERE campana = ? AND fecha = ?').get(campana, fecha);
    if (antes) {
      const op = db.prepare('SELECT opcion, llamadas FROM wolkvox_ivr_opcion WHERE campana = ? AND fecha = ?').all(campana, fecha).map((x) => [x.opcion, x.llamadas]);
      db.prepare('INSERT INTO wolkvox_ivr_respaldo (campana, fecha, datos, guardadoEn) VALUES (?, ?, ?, ?)').run(campana, fecha, JSON.stringify(Object.assign({}, antes, { opciones: op })), cuando);
    }
    db.prepare(`INSERT INTO wolkvox_ivr_diario (campana, fecha, total, ok, colgadas, actualizadoEn) VALUES (?, ?, ?, ?, ?, ?)
      ON CONFLICT(campana, fecha) DO UPDATE SET total = excluded.total, ok = excluded.ok, colgadas = excluded.colgadas, actualizadoEn = excluded.actualizadoEn`)
      .run(campana, fecha, r.total, r.ok, r.colgadas, cuando);
    db.prepare('DELETE FROM wolkvox_ivr_opcion WHERE campana = ? AND fecha = ?').run(campana, fecha);
    const ins = db.prepare('INSERT INTO wolkvox_ivr_opcion (campana, fecha, opcion, llamadas) VALUES (?, ?, ?, ?)');
    for (const [o, n] of r.opciones) ins.run(campana, fecha, o, n);
  })();
}

// Para el tablero: { dias: [[día, total, ok, colgadas]], opciones: [[día, opción, llamadas]] }.
function datosTablero(db, campana) {
  crearTablas(db);
  return {
    dias: db.prepare('SELECT fecha, total, ok, colgadas FROM wolkvox_ivr_diario WHERE campana = ? ORDER BY fecha').all(campana).map((x) => [x.fecha, x.total, x.ok, x.colgadas]),
    opciones: db.prepare('SELECT fecha, opcion, llamadas FROM wolkvox_ivr_opcion WHERE campana = ? ORDER BY fecha, llamadas DESC').all(campana).map((x) => [x.fecha, x.opcion, x.llamadas]),
  };
}

module.exports = { crearTablas, tipoResultado, opcionMenu, resumirDia, guardarDia, datosTablero, SIN_OPCION, OTRO_VALOR, OTRAS, MAX_OPCIONES_DIA };
