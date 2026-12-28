// inv-soportes.js — 24/12/2026 (pedido de Jhojan): los soportes de cada equipo del Inventario de sistemas: la ficha técnica con la que
// el proveedor lo entrega o se le devuelve, y cualquier otro archivo. Reglas:
//   - el archivo va al mismo bucket S3 PRIVADO de las actas firmadas (inv-archivos.js), bajo actas/inventario/soportes/: es lo único
//     que el permiso del servidor deja tocar (docs/actas-firmadas-s3.md). Lo sube y lo entrega el servidor, nunca un enlace público;
//   - el tipo se mira en el contenido, no en el nombre: PDF, JPG o PNG, de hasta 8 MB;
//   - `inv_soportes` es aparte del documento del Inventario (inv_estado): «Restaurar copia», «Revertir carga», un Excel o «Borrar todo»
//     no la tocan. Cada soporte recuerda el equipo como estaba (tipo, código, marca), por si después se da de baja o se elimina;
//   - es del equipo con ese identificador. Si ya no existe, del que hoy tiene en ese tipo su código: uno del sistema (no se reutilizan) o el
//     último del proveedor (lo trae pegado el equipo, inv-codigos.js), así que es el mismo que volvió a entrar;
//   - eliminar = se marca quién y cuándo, y no se vuelve a entregar. El objeto queda en S3 (el permiso no incluye borrar).
'use strict';

const crypto = require('crypto');
const { tipoDe, limpiarNombre, MAX_BYTES } = require('./gh-archivos');
const { bucket, cliente, PREFIJO: ACTAS } = require('./inv-archivos');
const { anotar, leerTodo } = require('./inv-estado');
const R = require('../public/gestion-humana/inventario-rangos.js');

const PREFIJO = ACTAS + 'soportes/';
const TIPOS = Object.freeze({ recibido: 'Recibido del proveedor', devuelto: 'Devuelto al proveedor', novedad: 'Novedad', otro: 'Otro' }); // los mismos de inventario-soportes.js
const EXT = ['pdf', 'jpg', 'png'];
const MAX_OBS = 500;

function crearTablas(db) {
  db.exec(`
CREATE TABLE IF NOT EXISTS inv_soportes (
  id TEXT PRIMARY KEY,
  equipoId TEXT NOT NULL,
  seccion TEXT NOT NULL,
  codigo TEXT NOT NULL DEFAULT '',
  equipo TEXT NOT NULL DEFAULT '',
  tipo TEXT NOT NULL,
  fecha TEXT NOT NULL,
  observacion TEXT NOT NULL DEFAULT '',
  nombre TEXT NOT NULL,
  mime TEXT NOT NULL,
  bytes INTEGER NOT NULL,
  sha256 TEXT NOT NULL,
  s3Key TEXT NOT NULL,
  subidoPor TEXT NOT NULL DEFAULT '',
  subidoAt TEXT NOT NULL,
  borradoPor TEXT,
  borradoAt TEXT
);
`);
}

const texto = (v) => (v === null || v === undefined ? '' : String(v).trim());
const idValido = (v) => typeof v === 'string' && /^[\w.:-]{1,80}$/.test(v);
const hoyBogota = () => new Date(Date.now() - 5 * 3600000).toISOString().slice(0, 10);
// Una fecha que existe, no de después de hoy (un año mal escrito). Las de antes sí: es la de la ficha, no la del día en que se sube.
function fechaMala(f) {
  const d = typeof f === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(f) ? new Date(f + 'T00:00:00Z') : null;
  if (!d || Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== f || f < '2000-01-01') return 'La fecha de la ficha no es válida';
  return f > hoyBogota() ? 'La fecha de la ficha no puede ser posterior a hoy' : '';
}
// Una foto del iPhone sin convertir: contenedor «ftyp» con una marca HEIC/HEIF.
const esHeic = (b) => b.subarray(4, 8).toString('latin1') === 'ftyp' && /^(hei[cxms]|hev[cxms]|mif1|msf1)$/.test(b.subarray(8, 12).toString('latin1'));

// Valida el cuerpo { id, equipoId, tipo, fecha, observacion, nombre, base64 } → { buf, tipo, obs } o { error }.
function leer(b) {
  b = b || {};
  if (!idValido(b.id) || !idValido(b.equipoId)) return { error: 'Identificador no válido' };
  if (typeof b.tipo !== 'string' || !Object.prototype.hasOwnProperty.call(TIPOS, b.tipo)) return { error: 'Elige el tipo de soporte' };
  const mala = fechaMala(b.fecha);
  if (mala) return { error: mala };
  if (b.observacion !== undefined && typeof b.observacion !== 'string') return { error: 'La observación no es válida' };
  const obs = texto(b.observacion).replace(/\s+/g, ' ');
  if (obs.length > MAX_OBS) return { error: 'La observación es muy larga (máximo ' + MAX_OBS + ' letras)' };
  const b64 = b.base64;
  if (typeof b64 !== 'string' || !b64.length || !/^[A-Za-z0-9+/]+={0,2}$/.test(b64)) return { error: 'El archivo no es válido' };
  const buf = Buffer.from(b64, 'base64');
  if (buf.length > MAX_BYTES) return { status: 413, error: 'El archivo pesa más de 8 MB' };
  if (esHeic(buf)) return { error: 'La foto está en formato HEIC (iPhone) y no se puede guardar así. Súbela desde el iPhone, que la convierte sola, o guárdala como JPG' };
  const t = tipoDe(buf);
  if (!t || !EXT.includes(t.ext)) return { error: 'Solo se guardan archivos PDF, JPG o PNG' };
  return { buf, tipo: t, obs };
}

// Los equipos que hay hoy: por identificador y por tipo y código (null: lo tienen varios de antes, y no se adivina).
function equipos(db) {
  const D = {}, porId = new Map(), porCodigo = new Map();
  for (const [k, s] of Object.entries(leerTodo(db))) { try { D[k] = JSON.parse(s.valor); } catch (e) { /* sección ilegible: no se toca */ } }
  for (const sk of R.seccionesDe(D)) for (const r of Array.isArray(D[sk]) ? D[sk] : []) {
    if (!r || !r.id) continue;
    const id = String(r.id), codigo = texto(r[R.llave(sk)]), k = sk + '|' + R.clave(codigo);
    porId.set(id, { id, seccion: sk, codigo: R.esMarca(codigo) ? '' : codigo, equipo: R.nombreDe(sk, r, D.tipos) });
    if (codigo) porCodigo.set(k, porCodigo.has(k) ? null : id);
  }
  return { porId, porCodigo };
}

const meta = (f, actual) => ({ id: f.id, equipoId: f.equipoId, actual, seccion: f.seccion, codigo: f.codigo, equipo: f.equipo, tipo: f.tipo, fecha: f.fecha, observacion: f.observacion,
  nombre: f.nombre, mime: f.mime, bytes: f.bytes, subidoPor: f.subidoPor, subidoAt: f.subidoAt, ...(f.borradoAt ? { borradoPor: f.borradoPor, borradoAt: f.borradoAt } : {}) });

// Todos, sin los archivos y con el equipo que hoy es el suyo (`actual`; null: ya no está en el Inventario). También los eliminados, con
// quién y cuándo. El código pudo cambiar después de subirlo: por eso se busca con los que tuvo ese equipo (inv-codigos.js) y, si no hay
// registro, con el de ese día. Uno del proveedor que se corrigió no sirve: hoy puede ser de otro.
function listar(db) {
  const hay = equipos(db), tuvo = db.prepare('SELECT seccion, codigo FROM inv_codigos WHERE activoId = @id UNION ALL SELECT * FROM (SELECT seccion, codigo FROM inv_codigos_proveedor WHERE activoId = @id ORDER BY id DESC LIMIT 1)');
  const actual = (f) => {
    if (hay.porId.has(f.equipoId)) return f.equipoId;
    const suyos = tuvo.all({ id: f.equipoId });
    for (const c of suyos.length ? suyos : [f]) { const id = c.codigo && hay.porCodigo.get(c.seccion + '|' + R.clave(c.codigo)); if (id) return id; }
    return null;
  };
  return db.prepare('SELECT * FROM inv_soportes ORDER BY fecha DESC, subidoAt DESC').all().map((f) => meta(f, actual(f)));
}

async function subir(db, cuerpo, quien, opts) {
  const env = (opts && opts.env) || process.env, b = bucket(env);
  if (!b) return { status: 503, error: 'Falta configurar dónde se guardan los archivos (S3). Pídeselo al administrador.' };
  const r = leer(cuerpo);
  if (r.error) return { status: r.status || 400, error: r.error };
  const sha = crypto.createHash('sha256').update(r.buf).digest('hex'), uno = db.prepare('SELECT * FROM inv_soportes WHERE id = ?');
  const ya = (f) => (f.sha256 === sha && f.equipoId === cuerpo.equipoId && !f.borradoAt ? { status: 200, soporte: meta(f, f.equipoId) } : { status: 409, error: 'Ese envío ya se usó. Elige el archivo otra vez.' }); // se reintentó tras un corte
  if (uno.get(cuerpo.id)) return ya(uno.get(cuerpo.id));
  const eq = equipos(db).porId.get(cuerpo.equipoId);
  if (!eq) return { status: 404, error: 'Ese equipo ya no está en el Inventario. Recarga la página.' };
  const repetido = () => (db.prepare('SELECT 1 FROM inv_soportes WHERE equipoId = ? AND sha256 = ? AND borradoAt IS NULL').get(eq.id, sha) ? { status: 409, error: 'Ese archivo ya está en los soportes de este equipo' } : null);
  if (repetido()) return repetido();
  const key = PREFIJO + cuerpo.id + '-' + Date.now() + '.' + r.tipo.ext; // sin el nombre del archivo ni el código del equipo
  const { PutObjectCommand } = require('@aws-sdk/client-s3');
  await ((opts && opts.cliente) || cliente(env)).send(new PutObjectCommand({ Bucket: b, Key: key, Body: r.buf, ContentType: r.tipo.mime, ServerSideEncryption: 'AES256' }));
  // Mientras subía pudo quedar guardado: el mismo envío dos veces a la vez, o el mismo archivo por otra persona.
  if (uno.get(cuerpo.id)) return ya(uno.get(cuerpo.id));
  if (repetido()) return repetido();
  db.prepare('INSERT INTO inv_soportes (id, equipoId, seccion, codigo, equipo, tipo, fecha, observacion, nombre, mime, bytes, sha256, s3Key, subidoPor, subidoAt) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)')
    .run(cuerpo.id, eq.id, eq.seccion, eq.codigo, eq.equipo, cuerpo.tipo, cuerpo.fecha, r.obs, limpiarNombre(cuerpo.nombre), r.tipo.mime, r.buf.length, sha, key, quien || '', new Date().toISOString());
  anotar(db, 'soporte:subido', quien, r.buf.length);
  return { status: 201, soporte: meta(uno.get(cuerpo.id), eq.id) };
}

async function leerArchivo(db, id, opts) {
  const env = (opts && opts.env) || process.env, b = bucket(env);
  const f = idValido(id) ? db.prepare('SELECT * FROM inv_soportes WHERE id = ? AND borradoAt IS NULL').get(id) : null;
  if (!f) return { status: 404, error: 'No se encontró ese soporte' };
  if (!b) return { status: 503, error: 'Falta configurar dónde se guardan los archivos (S3).' };
  const { GetObjectCommand } = require('@aws-sdk/client-s3');
  const out = await ((opts && opts.cliente) || cliente(env)).send(new GetObjectCommand({ Bucket: b, Key: f.s3Key }));
  return { status: 200, archivo: { nombre: f.nombre, mime: f.mime, base64: Buffer.from(await out.Body.transformToByteArray()).toString('base64') } };
}

function borrar(db, id, quien) {
  const f = idValido(id) ? db.prepare('SELECT borradoAt FROM inv_soportes WHERE id = ?').get(id) : null;
  if (!f) return { status: 404, error: 'No se encontró ese soporte' };
  if (f.borradoAt) return { status: 200, borrado: false };
  db.transaction(() => {
    db.prepare('UPDATE inv_soportes SET borradoPor = ?, borradoAt = ? WHERE id = ?').run(quien || '', new Date().toISOString(), id);
    anotar(db, 'soporte:borrado', quien, 0);
  })();
  return { status: 200, borrado: true };
}

module.exports = { PREFIJO, TIPOS, MAX_BYTES, MAX_OBS, crearTablas, listar, subir, leerArchivo, borrar };
