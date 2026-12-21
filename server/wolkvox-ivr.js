// wolkvox-ivr.js — IVR de llamadas del ORLANT real desde Wolkvox `diagram_1` («Detalle de llamadas de IVR»).
// Autorización escrita del usuario (18/12/2026, definición de Jhojan para «Servicio Inbound»; CLAUDE.md):
//  - 1 consulta por día en la corrida de las 7:00 (módulo `ivr`), y el backfill de diciembre de 2026 con «Ejecutar ahora»;
//  - se guardan SOLO conteos por día: total que entró al IVR, «OK» (pasó a la cola), «hang up» (colgó en el IVR) y
//    cuántas llamadas por opción del menú (COD option menu, la última elegida). Nada más;
//  - OK escrito del usuario (21/12/2026): por opción, también cuántas dieron «OK» y cuántas «hang up», de la MISMA respuesta
//    (sin consultas nuevas), para que el abandono y el enrutamiento respondan al filtro de línea. Los días guardados antes no
//    lo tienen: quedan en NULL («sin dato»), nunca en 0;
//  - confirmado por Jhojan y autorizado por el usuario (21/12/2026): `result` solo trae «OK» y «hungup» (colgó en el IVR), y un
//    `dn_transfer` vacío = la llamada nunca pasó a un skill. Por opción se cuenta también cuántas traen `dn_transfer` (y de
//    esas, cuántas OK y cuántas hungup). El valor de `dn_transfer` no se guarda: solo si viene o no.
// De cada fila se leen solo `result`, `cod_opc_menu` y si `dn_transfer` está vacío, aquí, en memoria. El teléfono (ani),
// customer_id, conn_id y lo demás no se leen ni se guardan.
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
    colgadas INTEGER NOT NULL DEFAULT 0, -- result «hungup»: colgó en el IVR
    actualizadoEn TEXT NOT NULL,
    PRIMARY KEY (campana, fecha)
  )`);
  db.exec(`CREATE TABLE IF NOT EXISTS wolkvox_ivr_opcion (
    campana TEXT NOT NULL,
    fecha TEXT NOT NULL,
    opcion TEXT NOT NULL,                -- COD option menu (la última opción elegida)
    llamadas INTEGER NOT NULL DEFAULT 0,
    ok INTEGER,                          -- de esas, cuántas pasaron a la cola (NULL: guardado antes del 21/12/2026)
    colgadas INTEGER,                    -- y cuántas colgaron en el IVR (igual)
    conSkill INTEGER,                    -- cuántas traen dn_transfer: pasaron a un skill (NULL: sin dato)
    okConSkill INTEGER,                  -- de las OK, cuántas traen dn_transfer
    colgadasConSkill INTEGER,            -- de las hungup, cuántas traen dn_transfer
    PRIMARY KEY (campana, fecha, opcion)
  )`);
  const cols = db.prepare('PRAGMA table_info(wolkvox_ivr_opcion)').all().map((c) => c.name);
  for (const c of ['ok', 'colgadas', 'conSkill', 'okConSkill', 'colgadasConSkill']) if (!cols.includes(c)) db.exec(`ALTER TABLE wolkvox_ivr_opcion ADD COLUMN ${c} INTEGER`);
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
// «OK» / «hungup» (también «hang up») sin importar mayúsculas, espacios ni guiones. Otro valor: solo cuenta en el total.
function tipoResultado(v) {
  const n = String(v == null ? '' : v).toUpperCase().replace(/[^A-Z]/g, '');
  if (n === 'OK') return 'ok';
  if (n === 'HUNGUP' || n === 'HANGUP') return 'colgada';
  return 'otro';
}
// ¿La llamada pasó a un skill? Vacío, guiones, ceros o «null» = no.
function pasoASkill(v) {
  const s = String(v == null ? '' : v).trim();
  return !!s && !/^[-0\s]*$/.test(s) && !/^(null|none|undefined|n\/a)$/i.test(s);
}
// La opción del menú, tal cual (recortada). Un valor con 6 o más dígitos seguidos o con «@» no es una opción del menú
// (podría ser un dato que marcó la persona): se cuenta como «(otro valor)», sin guardarlo.
function opcionMenu(v) {
  const s = String(v == null ? '' : v).replace(/\s+/g, ' ').trim();
  if (!s || s === '-' || s === '---') return SIN_OPCION;
  if (/\d{6,}/.test(s) || s.includes('@')) return OTRO_VALOR;
  return s.slice(0, 60);
}

// data: las filas de diagram_1 de UN día. -> { total, ok, colgadas, otros, conSkill, okConSkill, colgadasConSkill, opciones:
// [[opcion, n, ok, colgadas, conSkill, okConSkill, colgadasConSkill]] } o { error }. Sin la columna dn_transfer: null, nunca 0.
function resumirDia(data) {
  const filas = Array.isArray(data) ? data : [];
  if (filas.length && !filas.some((r) => _tiene(r, 'result'))) return { error: 'sin la columna result' };
  const hayDn = filas.some((r) => _tiene(r, 'dn_transfer')), dn = (n) => (hayDn ? n : null);
  const r = { total: 0, ok: 0, colgadas: 0, otros: 0, conSkill: 0, okConSkill: 0, colgadasConSkill: 0 };
  const cnt = new Map();
  for (const fila of filas) {
    r.total++;
    const t = tipoResultado(_v(fila, 'result'));
    if (t === 'ok') r.ok++; else if (t === 'colgada') r.colgadas++; else r.otros++;
    const o = opcionMenu(_v(fila, 'cod_opc_menu'));
    const c = cnt.get(o) || cnt.set(o, [0, 0, 0, 0, 0, 0]).get(o);
    c[0]++; if (t === 'ok') c[1]++; else if (t === 'colgada') c[2]++;
    if (hayDn && pasoASkill(_v(fila, 'dn_transfer'))) {
      r.conSkill++; c[3]++;
      if (t === 'ok') { r.okConSkill++; c[4]++; } else if (t === 'colgada') { r.colgadasConSkill++; c[5]++; }
    }
  }
  let lista = [...cnt.entries()].map(([o, c]) => [o, ...c]).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  if (lista.length > MAX_OPCIONES_DIA) {
    const resto = lista.slice(MAX_OPCIONES_DIA - 1).reduce((t, x) => t.map((n, i) => n + x[i + 1]), [0, 0, 0, 0, 0, 0]);
    lista = lista.slice(0, MAX_OPCIONES_DIA - 1).concat([[OTRAS, ...resto]]);
  }
  r.opciones = lista.map((x) => [...x.slice(0, 4), dn(x[4]), dn(x[5]), dn(x[6])]);
  for (const k of ['conSkill', 'okConSkill', 'colgadasConSkill']) r[k] = dn(r[k]);
  return r;
}

// Reemplaza el día (con respaldo de lo que había), en una transacción. Solo conteos.
function guardarDia(db, campana, fecha, r, ahora) {
  crearTablas(db);
  const cuando = (ahora instanceof Date ? ahora : new Date()).toISOString();
  db.transaction(() => {
    const antes = db.prepare('SELECT total, ok, colgadas FROM wolkvox_ivr_diario WHERE campana = ? AND fecha = ?').get(campana, fecha);
    if (antes) {
      const op = db.prepare('SELECT opcion, llamadas, ok, colgadas, conSkill, okConSkill, colgadasConSkill FROM wolkvox_ivr_opcion WHERE campana = ? AND fecha = ?').all(campana, fecha).map((x) => [x.opcion, x.llamadas, x.ok, x.colgadas, x.conSkill, x.okConSkill, x.colgadasConSkill]);
      db.prepare('INSERT INTO wolkvox_ivr_respaldo (campana, fecha, datos, guardadoEn) VALUES (?, ?, ?, ?)').run(campana, fecha, JSON.stringify(Object.assign({}, antes, { opciones: op })), cuando);
    }
    db.prepare(`INSERT INTO wolkvox_ivr_diario (campana, fecha, total, ok, colgadas, actualizadoEn) VALUES (?, ?, ?, ?, ?, ?)
      ON CONFLICT(campana, fecha) DO UPDATE SET total = excluded.total, ok = excluded.ok, colgadas = excluded.colgadas, actualizadoEn = excluded.actualizadoEn`)
      .run(campana, fecha, r.total, r.ok, r.colgadas, cuando);
    db.prepare('DELETE FROM wolkvox_ivr_opcion WHERE campana = ? AND fecha = ?').run(campana, fecha);
    const ins = db.prepare('INSERT INTO wolkvox_ivr_opcion (campana, fecha, opcion, llamadas, ok, colgadas, conSkill, okConSkill, colgadasConSkill) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)');
    for (const [o, n, ...x] of r.opciones) ins.run(campana, fecha, o, n, ...[0, 1, 2, 3, 4].map((i) => (x[i] == null ? null : x[i])));
  })();
}

// Para el tablero: { dias: [[día, total, ok, colgadas]], opciones: [[día, opción, llamadas, ok, colgadas, conSkill, okConSkill,
// colgadasConSkill]] } (null: sin dato).
function datosTablero(db, campana) {
  crearTablas(db);
  return {
    dias: db.prepare('SELECT fecha, total, ok, colgadas FROM wolkvox_ivr_diario WHERE campana = ? ORDER BY fecha').all(campana).map((x) => [x.fecha, x.total, x.ok, x.colgadas]),
    opciones: db.prepare('SELECT fecha, opcion, llamadas, ok, colgadas, conSkill, okConSkill, colgadasConSkill FROM wolkvox_ivr_opcion WHERE campana = ? ORDER BY fecha, llamadas DESC').all(campana).map((x) => [x.fecha, x.opcion, x.llamadas, x.ok, x.colgadas, x.conSkill, x.okConSkill, x.colgadasConSkill]),
  };
}

module.exports = { crearTablas, pasoASkill, tipoResultado, opcionMenu, resumirDia, guardarDia, datosTablero, SIN_OPCION, OTRO_VALOR, OTRAS, MAX_OPCIONES_DIA };
