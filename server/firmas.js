// firmas.js — 30/12/2026 (docs/pendientes.md, punto 68): pedirle a alguien que firme un documento dentro de SinCo. Pieza aparte: no sabe nada del
// Inventario; cada módulo (hoy, inv-firmas.js) dice qué documento es, cómo está ahora y qué cuenta lo firma (`registrar`). Reglas:
//   - un pedido abierto por documento. Su número es al azar (128 bits): será el del QR, y no dice nada de nadie;
//   - se guarda copia de lo que se va a firmar, con su huella: eso lee la persona y eso firma. Cada vez que se usa se compara con el documento de
//     ahora: si cambió, se eliminó, ya se firmó en papel o ya no es de esa cuenta, el pedido no sirve y hay que pedirlo otra vez;
//   - solo lo abre la cuenta a la que se le pidió. Para las demás, también Sistemas y el administrador, no existe;
//   - uno cerrado no se vuelve a abrir.
// Falta (docs/pendientes.md): firmar y armar el PDF.
'use strict';

const crypto = require('crypto');

const TABLAS = Object.freeze(['firmas_pedidos']); // ninguna respuesta en caché las lee (db.js)
function crearTablas(db) {
  db.exec(`
CREATE TABLE IF NOT EXISTS firmas_pedidos (
  id TEXT PRIMARY KEY,
  modulo TEXT NOT NULL,
  ref TEXT NOT NULL,
  titulo TEXT NOT NULL,
  cuentaId INTEGER NOT NULL,
  firmante TEXT NOT NULL,
  contenido TEXT NOT NULL,
  huella TEXT NOT NULL,
  estado TEXT NOT NULL DEFAULT 'pendiente' CHECK (estado IN ('pendiente', 'firmada', 'desacuerdo', 'anulada')),
  pedidoPor TEXT NOT NULL,
  pedidoAt TEXT NOT NULL,
  motivo TEXT,
  cerradoPor TEXT,
  cerradoAt TEXT
);
CREATE UNIQUE INDEX IF NOT EXISTS idx_firmas_una_abierta ON firmas_pedidos (modulo, ref) WHERE estado = 'pendiente';
CREATE INDEX IF NOT EXISTS idx_firmas_cuenta ON firmas_pedidos (cuentaId, estado);
`);
}

// actual(db, ref, memo) → { cuenta: { id, nombre }, titulo, contenido } o { no: 'por qué no se puede firmar' }. `memo` dura una sola consulta: ahí deja lo
// que ya leyó, para no releerlo por cada pedido de una lista.
const MODULOS = new Map();
const registrar = (modulo, actual) => { MODULOS.set(modulo, actual); };
const huella = (contenido) => crypto.createHash('sha256').update(JSON.stringify(contenido)).digest('hex');

// Por qué ya no sirve un pedido abierto, o ''.
function porque(db, p, memo) {
  const actual = MODULOS.get(p.modulo), d = actual ? actual(db, p.ref, memo || {}) : { no: 'Este documento ya no se firma aquí' };
  if (d.no) return d.no;
  if (d.cuenta.id !== p.cuentaId) return 'Cambió el usuario de esta persona';
  return huella(d.contenido) === p.huella ? '' : 'El documento cambió después de pedir la firma';
}
const abierto = (db, modulo, ref) => db.prepare("SELECT * FROM firmas_pedidos WHERE modulo = ? AND ref = ? AND estado = 'pendiente'").get(modulo, ref);
const cerrar = (db, id, estado, motivo, quien, ahora) => db.prepare("UPDATE firmas_pedidos SET estado = ?, motivo = ?, cerradoPor = ?, cerradoAt = ? WHERE id = ? AND estado = 'pendiente'").run(estado, motivo, quien, ahora, id).changes === 1;

// → { status, error } o { status, pedido }. Pedirlo dos veces es el mismo pedido.
function pedir(db, modulo, ref, quien, ahora) {
  const d = MODULOS.get(modulo)(db, ref, {});
  if (d.no) return { status: d.status || 409, error: d.no };
  const h = huella(d.contenido), ya = abierto(db, modulo, ref);
  if (ya && ya.huella === h && ya.cuentaId === d.cuenta.id) return { status: 200, pedido: ya };
  const id = crypto.randomBytes(16).toString('base64url');
  db.transaction(() => {
    if (ya) cerrar(db, ya.id, 'anulada', porque(db, ya), quien, ahora);
    db.prepare('INSERT INTO firmas_pedidos (id, modulo, ref, titulo, cuentaId, firmante, contenido, huella, pedidoPor, pedidoAt) VALUES (?,?,?,?,?,?,?,?,?,?)')
      .run(id, modulo, ref, d.titulo, d.cuenta.id, d.cuenta.nombre, JSON.stringify(d.contenido), h, quien, ahora);
  })();
  return { status: 201, pedido: abierto(db, modulo, ref) };
}

function anular(db, modulo, ref, motivo, quien, ahora) {
  const p = abierto(db, modulo, ref);
  return p && cerrar(db, p.id, 'anulada', motivo, quien, ahora) ? { status: 200, pedido: p } : { status: 404, error: 'Este documento no tiene una firma pedida' };
}

// ── Para quien los pidió ── El último pedido de cada documento, por su `ref`. Sin el contenido.
function estados(db, modulo) {
  const r = {}, memo = {};
  for (const p of db.prepare('SELECT * FROM firmas_pedidos WHERE modulo = ? ORDER BY rowid').all(modulo)) r[p.ref] = p;
  for (const [ref, p] of Object.entries(r)) {
    const no = p.estado === 'pendiente' ? porque(db, p, memo) : '';
    r[ref] = { id: p.id, estado: no ? 'anulada' : p.estado, motivo: no || p.motivo || '', firmante: p.firmante, pedidoPor: p.pedidoPor, pedidoAt: p.pedidoAt, cerradoAt: p.cerradoAt };
  }
  return r;
}

// ── Para quien firma ── La persona sale siempre de la sesión.
const conCuenta = (actor) => !!actor && Number.isInteger(actor.id);
const corto = (p) => ({ id: p.id, modulo: p.modulo, titulo: p.titulo, pedidoPor: p.pedidoPor, pedidoAt: p.pedidoAt });
function mias(db, actor) {
  const memo = {};
  return conCuenta(actor) ? db.prepare("SELECT * FROM firmas_pedidos WHERE cuentaId = ? AND estado = 'pendiente' ORDER BY rowid DESC").all(actor.id).filter((p) => !porque(db, p, memo)).map(corto) : [];
}
const mio = (db, actor, id) => (conCuenta(actor) ? db.prepare('SELECT * FROM firmas_pedidos WHERE id = ? AND cuentaId = ?').get(String(id), actor.id) : null);
const NO_EXISTE = { status: 404, error: 'No tienes ese documento por firmar' };
const YA_NO = 'Este documento cambió o se anuló, y ya no se firma aquí. Si hace falta, te lo vuelven a pedir.'; // el porqué lo ve quien lo pidió

// Uno que ya no sirve se abre para decirlo, sin el contenido.
function abrir(db, actor, id) {
  const p = mio(db, actor, id);
  if (!p) return NO_EXISTE;
  const no = p.estado === 'pendiente' ? porque(db, p) : '';
  return { status: 200, pedido: { ...corto(p), estado: no ? 'anulada' : p.estado, motivo: no || p.estado === 'anulada' ? YA_NO : p.motivo || '', cerradoAt: p.cerradoAt, contenido: no || p.estado === 'anulada' ? null : JSON.parse(p.contenido) } };
}

function enDesacuerdo(db, actor, id, motivo, quien, ahora) {
  const p = mio(db, actor, id);
  if (!p) return NO_EXISTE;
  if (p.estado === 'pendiente' ? porque(db, p) : p.estado === 'anulada') return { status: 409, error: YA_NO };
  return cerrar(db, p.id, 'desacuerdo', motivo, quien, ahora) ? { status: 200, pedido: p } : { status: 409, error: 'Este pedido ya se cerró' };
}

module.exports = { TABLAS, crearTablas, registrar, pedir, anular, estados, mias, abrir, enDesacuerdo };
