// inv-enlace.js — 30/12/2026 (decisión del usuario; docs/pendientes.md, punto 68): qué cuenta de SinCo es de cada persona del Inventario. Reglas:
//   - lo confirma Sistemas o el administrador, una sola vez por persona. NUNCA sale del nombre: aquí se dice qué cuentas se parecen, y nada más;
//   - una persona, una cuenta; una cuenta, una persona. Nadie confirma ni quita la suya: lo hace otra persona de Sistemas o el administrador;
//   - se guarda con la huella de los dos lados: el documento de la persona (o su nombre, si no lo tiene) y el nombre de la cuenta. Si uno cambia, el
//     enlace deja de valer hasta que lo confirmen otra vez: una cuenta que pasa a otra persona no hereda lo de la anterior;
//   - quitarlo pide un motivo. Confirmar y quitar quedan en el Historial (routes/inv-estado.js).
// Lo usan «¿Cuál de tus equipos?» de Soporte (tickets-soporte.js) y la firma de actas. Se resuelve siempre aquí: el navegador nunca dice quién es alguien.
'use strict';

const crypto = require('crypto');
const EMPLEADOS = require('./empleados');
const { paraTalentoHumano } = require('./inv-vinculo');

// Si se borra la cuenta, su enlace se va con ella.
function crearTablas(db) {
  db.exec(`
CREATE TABLE IF NOT EXISTS inv_enlaces (
  personaId TEXT PRIMARY KEY,
  cuentaId INTEGER NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
  huella TEXT NOT NULL,
  confirmadoPor TEXT NOT NULL,
  confirmadoAt TEXT NOT NULL
);
`);
}

// Las palabras de un nombre: sin tildes, sin mayúsculas y sin importar el orden («PEREZ ANA» y «Ana Pérez»).
const palabras = (n) => String(n || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().split(/[^a-z0-9]+/).filter(Boolean).sort();
const documento = (c) => String(c || '').replace(/[^0-9A-Za-z]/g, '').toUpperCase();
const quienEs = (p) => (documento(p.cedula) ? 'd:' + documento(p.cedula) : 'n:' + palabras(p.nombre).join(' '));
const huella = (persona, cuenta) => crypto.createHash('sha256').update(JSON.stringify([persona.id, quienEs(persona), cuenta.id, palabras(cuenta.nombre).join(' ')])).digest('hex');

const NADIE = { nombre: 'alguien que ya no está en el Inventario' };
const personas = (db) => paraTalentoHumano(db).agentes;
const cuentaDe = (db, id) => db.prepare('SELECT id, nombre, user, rol, active, asesorCampana FROM users WHERE id = ?').get(id);
const sirve = (c) => !!c && !!c.active && EMPLEADOS.has(c.rol);
// ¿Sigue valiendo? La persona y la cuenta existen, y son las mismas que se confirmaron.
const vale = (e, persona, cuenta) => !!e && !!persona && sirve(cuenta) && e.huella === huella(persona, cuenta);
const mia = (actor, cuentaId) => actor.id !== null && actor.id !== undefined && actor.id === cuentaId;

// La persona del Inventario que es esta cuenta, o null. El administrador maestro no tiene cuenta y no es ninguna.
function personaDe(db, actor) {
  if (!actor || actor.id === null || actor.id === undefined) return null;
  const e = db.prepare('SELECT * FROM inv_enlaces WHERE cuentaId = ?').get(actor.id);
  if (!e) return null;
  return vale(e, personas(db).find((p) => p.id === e.personaId), cuentaDe(db, actor.id)) ? e.personaId : null;
}

// La cuenta de una persona del Inventario, o null si nadie la ha confirmado o dejó de valer. `enActa` (su nombre y su documento, como quedaron en el
// acta) tiene que ser la misma persona.
function cuentaDePersona(db, personaId, enActa, P) {
  const e = db.prepare('SELECT * FROM inv_enlaces WHERE personaId = ?').get(personaId);
  if (!e) return null;
  const persona = (P || personas(db)).find((p) => p.id === personaId), c = cuentaDe(db, e.cuentaId);
  return vale(e, persona, c) && quienEs(persona) === quienEs(enActa) ? c : null;
}

// Las personas que hoy tienen su usuario confirmado: a ellas se les puede pedir una firma.
function confirmadas(db) {
  const P = new Map(personas(db).map((p) => [p.id, p]));
  return db.prepare('SELECT * FROM inv_enlaces').all().filter((e) => vale(e, P.get(e.personaId), cuentaDe(db, e.cuentaId))).map((e) => e.personaId);
}

// Lo que ve quien confirma. `parecidas`: las cuentas libres que comparten con la persona dos palabras o más y ninguna sobra; es una ayuda para buscar.
function listar(db, actor) {
  const { agentes, ...equipos } = paraTalentoHumano(db), n = {};
  for (const l of Object.values(equipos)) for (const r of l) n[r.agenteId] = (n[r.agenteId] || 0) + 1;
  const todas = db.prepare('SELECT id, nombre, user, rol, active, asesorCampana FROM users ORDER BY nombre COLLATE NOCASE').all(), C = new Map(todas.map((c) => [c.id, c]));
  const E = new Map(db.prepare('SELECT * FROM inv_enlaces').all().map((e) => [e.personaId, e])), P = new Map(agentes.map((a) => [a.id, a]));
  const ocupadas = new Set([...E.values()].filter((e) => vale(e, P.get(e.personaId), C.get(e.cuentaId))).map((e) => e.cuentaId));
  const libres = todas.filter((c) => sirve(c) && !ocupadas.has(c.id)).map((c) => ({ c, w: palabras(c.nombre) }));
  const parecidas = (a) => { const w = palabras(a.nombre); return libres.filter((x) => { const [corta, larga] = x.w.length < w.length ? [x.w, w] : [w, x.w]; return corta.length > 1 && corta.every((p) => larga.includes(p)); }).map((x) => x.c.id); };
  return {
    personas: agentes.map((a) => {
      const e = E.get(a.id), c = e && C.get(e.cuentaId), ok = vale(e, a, c);
      return { id: a.id, nombre: a.nombre, cedula: a.cedula, elementos: n[a.id] || 0, parecidas: ok ? [] : parecidas(a),
        enlace: e ? { cuentaId: e.cuentaId, usuario: c.user, nombre: c.nombre, vale: ok, activa: !!c.active, por: e.confirmadoPor, cuando: e.confirmadoAt, mia: mia(actor, e.cuentaId) } : null };
    }),
    cuentas: libres.map(({ c }) => ({ id: c.id, usuario: c.user, nombre: c.nombre, rol: c.rol, campana: c.rol === 'ASESOR' ? c.asesorCampana || '' : '', mia: mia(actor, c.id) })),
  };
}

// → { status, error } o { status, persona, cuenta, antes, soltada }.
function confirmar(db, actor, personaId, cuentaId, quien, ahora) {
  const P = personas(db), persona = P.find((p) => p.id === personaId), cuenta = cuentaDe(db, cuentaId);
  if (!persona) return { status: 404, error: 'Esa persona no está en el Inventario' };
  if (!sirve(cuenta)) return { status: 400, error: 'Elige la cuenta activa de un empleado' };
  if (mia(actor, cuentaId)) return { status: 403, error: 'Tu propia cuenta la confirma otra persona de Sistemas o el administrador' };
  const suyo = db.prepare('SELECT * FROM inv_enlaces WHERE personaId = ?').get(personaId), ajeno = db.prepare('SELECT * FROM inv_enlaces WHERE cuentaId = ? AND personaId != ?').get(cuentaId, personaId);
  if (suyo && vale(suyo, persona, cuentaDe(db, suyo.cuentaId))) return suyo.cuentaId === cuentaId ? { status: 200, repetido: true, persona, cuenta } : { status: 409, error: 'Esta persona ya tiene su usuario confirmado. Para cambiarlo, primero quítalo.' };
  if (suyo && mia(actor, suyo.cuentaId)) return { status: 403, error: 'El tuyo lo cambia otra persona de Sistemas o el administrador' };
  const otra = ajeno && P.find((p) => p.id === ajeno.personaId);
  if (ajeno && vale(ajeno, otra, cuenta)) return { status: 409, error: 'Esa cuenta ya es de otra persona: ' + otra.nombre };
  db.transaction(() => {
    db.prepare('DELETE FROM inv_enlaces WHERE personaId = ? OR cuentaId = ?').run(personaId, cuentaId);
    db.prepare('INSERT INTO inv_enlaces (personaId, cuentaId, huella, confirmadoPor, confirmadoAt) VALUES (?,?,?,?,?)').run(personaId, cuentaId, huella(persona, cuenta), quien, ahora);
  })();
  // Lo que se reemplazó porque ya no valía: la cuenta que tenía esta persona, o la persona que tenía esta cuenta.
  return { status: 201, persona, cuenta, antes: suyo && suyo.cuentaId !== cuentaId ? cuentaDe(db, suyo.cuentaId) : null, soltada: ajeno ? otra || NADIE : null };
}

function quitar(db, actor, personaId, motivo) {
  const e = db.prepare('SELECT * FROM inv_enlaces WHERE personaId = ?').get(personaId);
  if (!e) return { status: 404, error: 'Esta persona no tiene un usuario confirmado' };
  if (mia(actor, e.cuentaId)) return { status: 403, error: 'El tuyo lo quita otra persona de Sistemas o el administrador' };
  if (!motivo) return { status: 400, error: 'Escribe por qué se quita' };
  db.prepare('DELETE FROM inv_enlaces WHERE personaId = ?').run(personaId);
  return { status: 200, persona: personas(db).find((p) => p.id === personaId) || NADIE, cuenta: cuentaDe(db, e.cuentaId) };
}

module.exports = { crearTablas, personas, personaDe, cuentaDePersona, confirmadas, listar, confirmar, quitar };
