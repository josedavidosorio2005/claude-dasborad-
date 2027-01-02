// firmas.js — 30/12/2026 (docs/pendientes.md, punto 68): pedirle a alguien que firme un documento dentro de SinCo, y firmarlo. Pieza aparte: no sabe
// nada del Inventario; cada módulo (hoy, inv-firmas.js) dice qué documento es, cómo se lee, cómo sale en PDF y dónde se guarda (`registrar`). Reglas:
//   - un pedido abierto por documento. Su número es al azar (128 bits): es el del QR, y no dice nada de nadie;
//   - se guarda copia de lo que se va a firmar, con su huella: eso lee la persona y eso firma. Cada vez que se usa se compara con el documento de
//     ahora: si cambió, se eliminó, ya se firmó en papel o ya no es de esa cuenta, el pedido no sirve y hay que pedirlo otra vez;
//   - solo lo abre y lo firma la cuenta a la que se le pidió. Para las demás, también Sistemas y el administrador, no existe;
//   - uno cerrado no se vuelve a abrir;
//   - al firmar, el PDF se arma aquí, con la firma, la fecha y la hora de Colombia, y se guarda su huella: si alguien cambia el archivo, no se entrega.
//     Lo que se dibujó solo queda en ese PDF: no se guarda aparte ni sirve para otro documento.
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
  cerradoAt TEXT,
  archivo TEXT,
  archivoHuella TEXT,
  intento TEXT
);
CREATE UNIQUE INDEX IF NOT EXISTS idx_firmas_una_abierta ON firmas_pedidos (modulo, ref) WHERE estado = 'pendiente';
CREATE INDEX IF NOT EXISTS idx_firmas_cuenta ON firmas_pedidos (cuentaId, estado);
CREATE INDEX IF NOT EXISTS idx_firmas_archivo ON firmas_pedidos (archivo) WHERE archivo IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_firmas_documento ON firmas_pedidos (modulo, ref);
`);
}

// Lo que cada módulo dice de sus documentos:
//   actual(db, ref, memo) → { cuenta: { id, nombre }, titulo, contenido } o { no: 'por qué no se puede firmar' }. `memo` dura una sola consulta: ahí deja
//     lo que ya leyó, para no releerlo por cada pedido de una lista;
//   lectura(contenido) → lo que lee la persona: { datos: [[rótulo, valor]], secciones: [{ titulo, nota, filas: [{ titulo, detalle }] }], observaciones, texto, casilla };
//   pdf(contenido, firma) → { nombre, buf }, con la firma puesta;
//   archivos → { subir(db, { id, nombre, buf }, quien, opts), leer(db, id, opts), borrar(db, id, quien) }, en almacenamiento privado;
//   firmada(db, ref, archivo, quien, hora) → deja firmado el documento, en la misma transacción que cierra el pedido, y dice qué se anota en el Historial;
//   atiende(actor) → a quién se le avisa cuando alguien no está de acuerdo.
const MODULOS = new Map();
const registrar = (modulo, m) => { MODULOS.set(modulo, m); };
const sha256 = (x) => crypto.createHash('sha256').update(x).digest('hex');
const huella = (contenido) => sha256(JSON.stringify(contenido));
const enColombia = (iso) => new Date(Date.parse(iso) - 5 * 3600000).toISOString().slice(0, 16);

// Por qué ya no sirve un pedido abierto, o ''.
function porque(db, p, memo) {
  const m = MODULOS.get(p.modulo), d = m ? m.actual(db, p.ref, memo || {}) : { no: 'Este documento ya no se firma aquí' };
  if (d.no) return d.no;
  if (d.cuenta.id !== p.cuentaId) return 'Cambió el usuario de esta persona';
  return huella(d.contenido) === p.huella ? '' : 'El documento cambió después de pedir la firma';
}
const abierto = (db, modulo, ref) => db.prepare("SELECT * FROM firmas_pedidos WHERE modulo = ? AND ref = ? AND estado = 'pendiente'").get(modulo, ref);
const cerrar = (db, id, estado, motivo, quien, ahora) => db.prepare("UPDATE firmas_pedidos SET estado = ?, motivo = ?, cerradoPor = ?, cerradoAt = ? WHERE id = ? AND estado = 'pendiente'").run(estado, motivo, quien, ahora, id).changes === 1;

// → { status, error } o { status, pedido }. Pedirlo dos veces es el mismo pedido.
function pedir(db, modulo, ref, quien, ahora) {
  const d = MODULOS.get(modulo).actual(db, ref, {});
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
function pendientes(db, actor) {
  const memo = {};
  return conCuenta(actor) ? db.prepare("SELECT * FROM firmas_pedidos WHERE cuentaId = ? AND estado = 'pendiente' ORDER BY rowid DESC").all(actor.id).filter((p) => !porque(db, p, memo)) : [];
}
const mias = (db, actor) => pendientes(db, actor).map(corto);
// Las que ya firmó, para volver a bajar su copia: las últimas 30.
const firmadas = (db, actor) => (conCuenta(actor) ? db.prepare("SELECT * FROM firmas_pedidos WHERE cuentaId = ? AND estado = 'firmada' ORDER BY cerradoAt DESC LIMIT 30").all(actor.id) : []).map((p) => ({ id: p.id, titulo: p.titulo, cerradoAt: p.cerradoAt }));

// ── Para la campana ── Cuántos hay y la hora del más nuevo: con un número que crece, la pantalla sabe si llegó algo.
const resumen = (L, campo) => ({ n: L.length, ultimo: L.reduce((u, p) => Math.max(u, Date.parse(p[campo])), 0) });
// Lo que alguien no quiso firmar y sigue igual: hasta que se corrija, se vuelva a pedir o se firme en papel.
function sinAcuerdo(db, modulo) {
  const memo = {};
  return db.prepare("SELECT * FROM firmas_pedidos p WHERE modulo = ? AND estado = 'desacuerdo' AND rowid = (SELECT MAX(rowid) FROM firmas_pedidos WHERE modulo = p.modulo AND ref = p.ref)").all(modulo).filter((p) => !porque(db, p, memo));
}
function avisos(db, actor) {
  const suyos = [...MODULOS].filter(([, m]) => m.atiende(actor)).map(([modulo]) => modulo);
  const f = conCuenta(actor) ? db.prepare("SELECT COUNT(*) AS n FROM firmas_pedidos WHERE cuentaId = ? AND estado = 'firmada'").get(actor.id).n : 0;
  return { mias: resumen(pendientes(db, actor), 'pedidoAt'), firmadas: f, ...(suyos.length ? { sinAcuerdo: resumen(suyos.flatMap((m) => sinAcuerdo(db, m)), 'cerradoAt') } : {}) };
}

const mio = (db, actor, id) => (conCuenta(actor) ? db.prepare('SELECT * FROM firmas_pedidos WHERE id = ? AND cuentaId = ?').get(String(id), actor.id) : null);
const NO_EXISTE = { status: 404, error: 'No tienes ese documento por firmar' };
const YA_NO = 'Este documento cambió o se anuló, y ya no se firma aquí. Si hace falta, te lo vuelven a pedir.'; // el porqué lo ve quien lo pidió

// Uno que ya no sirve se abre para decirlo, sin el contenido.
function abrir(db, actor, id) {
  const p = mio(db, actor, id);
  if (!p) return NO_EXISTE;
  const no = p.estado === 'pendiente' ? porque(db, p) : '', fuera = !!no || p.estado === 'anulada';
  return { status: 200, pedido: { ...corto(p), estado: no ? 'anulada' : p.estado, motivo: fuera ? YA_NO : p.motivo || '', cerradoAt: p.cerradoAt, documento: fuera ? null : MODULOS.get(p.modulo).lectura(JSON.parse(p.contenido)) } };
}

function enDesacuerdo(db, actor, id, motivo, quien, ahora) {
  const p = mio(db, actor, id);
  if (!p) return NO_EXISTE;
  if (EN_CURSO.has(p.id)) return { status: 409, error: GUARDANDO };
  if (p.estado === 'pendiente' ? porque(db, p) : p.estado === 'anulada') return { status: 409, error: YA_NO };
  return cerrar(db, p.id, 'desacuerdo', motivo, quien, ahora) ? { status: 200, pedido: p } : { status: 409, error: 'Este pedido ya se cerró' };
}

// ── Firmar ──
// Lo que se está firmando ahora mismo, por pedido. Basta con la memoria (el servidor es un solo proceso), y al cerrar lo vuelve a mirar la base.
// `intento` lo inventa la pantalla para cada firma: con el mismo, un doble clic o un reintento porque se cortó el internet terminan en la misma
// firma y contestan igual; con otro, ya está firmado.
const EN_CURSO = new Map(), GUARDANDO = 'Esta firma ya se está guardando', CAMBIO = new Error('cambió');
async function firmar(db, actor, id, firma, quien, ahora, opts) {
  const p = mio(db, actor, id);
  if (!p) return NO_EXISTE;
  const repetida = (r) => (r.error ? r : { ...r, repetida: true }), va = EN_CURSO.get(p.id);
  if (va) return va.intento === firma.intento ? repetida(await va.promesa) : { status: 409, error: GUARDANDO };
  if (p.estado === 'firmada') return p.intento === firma.intento ? { status: 200, pedido: p, repetida: true } : { status: 409, error: 'Ya firmaste este documento' };
  if (p.estado !== 'pendiente') return { status: 409, error: p.estado === 'anulada' ? YA_NO : 'Este pedido ya se cerró' };
  if (porque(db, p)) return { status: 409, error: YA_NO };
  const promesa = guardarFirma(db, p, actor, firma, quien, ahora, opts).finally(() => EN_CURSO.delete(p.id));
  EN_CURSO.set(p.id, { intento: firma.intento, promesa });
  return promesa;
}
// Primero el PDF; después, todo o nada: el documento queda firmado y el pedido cerrado, o no cambia nada. Si algo cambió mientras se subía, no se firma.
async function guardarFirma(db, p, actor, { trazos, intento }, quien, ahora, opts) {
  const m = MODULOS.get(p.modulo), hora = enColombia(ahora);
  const { nombre, buf } = m.pdf(JSON.parse(p.contenido), { trazos, usuario: actor.user, cuando: hora, pidio: p.pedidoPor, pidioCuando: enColombia(p.pedidoAt) });
  const s = await m.archivos.subir(db, { id: 'firma-' + crypto.randomBytes(12).toString('hex'), nombre, buf }, quien, opts);
  if (s.error) return { status: s.status, error: s.status === 503 ? 'Por ahora no se puede guardar tu firma. Avísale a Sistemas.' : s.error };
  try {
    const nota = db.transaction(() => {
      const si = !porque(db, p) && db.prepare("UPDATE firmas_pedidos SET estado = 'firmada', cerradoPor = ?, cerradoAt = ?, archivo = ?, archivoHuella = ?, intento = ? WHERE id = ? AND estado = 'pendiente'")
        .run(quien, ahora, s.archivo.id, sha256(buf), intento, p.id).changes === 1;
      if (!si) throw CAMBIO;
      return m.firmada(db, p.ref, s.archivo, quien, hora);
    })();
    return { status: 200, pedido: p, nota };
  } catch (e) {
    m.archivos.borrar(db, s.archivo.id, quien);
    if (e === CAMBIO) return { status: 409, error: YA_NO };
    throw e;
  }
}
// La copia de quien firmó.
function copia(db, actor, id, opts) {
  const p = mio(db, actor, id);
  return p && p.estado === 'firmada' ? MODULOS.get(p.modulo).archivos.leer(db, p.archivo, opts) : NO_EXISTE;
}
// ¿Es el PDF que se firmó? '' si sí, o si ese archivo no se firmó en SinCo.
function alterado(db, archivo, buf) {
  const p = db.prepare('SELECT archivoHuella FROM firmas_pedidos WHERE archivo = ?').get(archivo);
  return p && p.archivoHuella !== sha256(buf) ? 'Este PDF no es el que se firmó: cambió después de la firma. Avísale al administrador.' : '';
}

module.exports = { TABLAS, crearTablas, registrar, pedir, anular, estados, mias, firmadas, avisos, abrir, enDesacuerdo, firmar, copia, alterado };
