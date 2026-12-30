// tickets-soporte-foto.js — 30/12/2026 (pedido del usuario): la foto de un pedido de soporte. Reglas:
//   - va al bucket S3 PRIVADO de las actas, bajo actas/soporte/ (el permiso del servidor solo cubre actas/*, docs/actas-firmadas-s3.md). La sube y
//     la entrega el servidor, nunca un enlace público, y solo a quien puede ver el pedido (tickets-soporte.js, puedeVer);
//   - una por pedido, de hasta 5 MB, JPG, PNG o WEBP: el tipo se mira en el contenido, no en el nombre;
//   - la manda quien lo pidió, después de crear el pedido: si la foto falla, el pedido ya le llegó a Sistemas y se intenta otra vez;
//   - al borrar el pedido deja de entregarse. El objeto queda en S3 (el permiso no incluye borrar), como en las actas.
'use strict';

const crypto = require('crypto');
const { tipoDe, limpiarNombre } = require('./gh-archivos');
const { bucket, cliente } = require('./inv-archivos');

const MAX_BYTES = 5 * 1024 * 1024;
const PREFIJO = 'actas/soporte/';
const EXT = ['jpg', 'png', 'webp'];
const POR_DIA = 20;
const UN_RATO = 2 * 60 * 1000;
// El cupo se aparta antes de subir (el servidor es un solo proceso): con varias a la vez nadie se pasa del tope ni quedan archivos sueltos en S3. Se
// suelta al terminar, también si falla; si S3 no contesta nunca, a los dos minutos.
const subiendo = new Map(); // pedido → { quien, hasta }

function leer(b) {
  const b64 = b.datos;
  if (!/^[A-Za-z0-9+/]+={0,2}$/.test(b64)) return { status: 400, error: 'La foto no es válida' };
  const buf = Buffer.from(b64, 'base64');
  if (buf.length > MAX_BYTES) return { status: 413, error: 'La foto pesa más de 5 MB' };
  const t = tipoDe(buf);
  if (!t || !EXT.includes(t.ext)) return { status: 400, error: 'La foto debe ser JPG, PNG o WEBP' };
  return { buf, tipo: t };
}
const deTicket = (db, id) => db.prepare('SELECT * FROM tickets_soporte_fotos WHERE ticketId = ?').get(id) || null;

// quien = la clave de la cuenta (tickets-soporte.js). alGuardar anota el movimiento, en la misma transacción.
async function subir(db, id, cuerpo, quien, alGuardar, opts) {
  const env = (opts && opts.env) || process.env, b = bucket(env);
  if (!b) return { status: 503, error: 'Todavía no está configurado dónde se guardan las fotos. Descríbelo en un comentario.' };
  const r = leer(cuerpo);
  if (r.error) return r;
  const sha = crypto.createHash('sha256').update(r.buf).digest('hex');
  const ya = () => { const f = deTicket(db, id); return !f ? null : f.sha256 === sha ? { status: 200 } : { status: 409, error: 'Este pedido ya tiene una foto' }; }; // el mismo envío, tras un corte
  if (ya()) return ya();
  for (const [k, x] of subiendo) if (x.hasta <= Date.now()) subiendo.delete(k);
  if (subiendo.has(id)) return { status: 409, error: 'Ya se está subiendo una foto a este pedido. Espera un momento.' };
  const desde = new Date(Date.now() - 24 * 3600 * 1000).toISOString();
  if (db.prepare('SELECT COUNT(*) n FROM tickets_soporte_fotos WHERE subidoPor = ? AND subidoAt >= ?').get(quien, desde).n + [...subiendo.values()].filter((x) => x.quien === quien).length >= POR_DIA) return { status: 429, error: 'Llegaste al máximo de ' + POR_DIA + ' fotos en 24 horas' };
  const cupo = { quien, hasta: Date.now() + UN_RATO };
  subiendo.set(id, cupo);
  try {
    const key = PREFIJO + id + '-' + crypto.randomBytes(12).toString('hex') + '.' + r.tipo.ext;
    const { PutObjectCommand } = require('@aws-sdk/client-s3');
    await ((opts && opts.cliente) || cliente(env)).send(new PutObjectCommand({ Bucket: b, Key: key, Body: r.buf, ContentType: r.tipo.mime, ServerSideEncryption: 'AES256' }));
    if (ya()) return ya();
    if (!db.prepare('SELECT 1 FROM tickets_soporte WHERE ticketId = ?').get(id)) return { status: 404, error: 'Pedido no encontrado' }; // o lo borraron
    db.transaction(() => {
      db.prepare('INSERT INTO tickets_soporte_fotos (ticketId, nombre, mime, bytes, sha256, s3Key, subidoPor, subidoAt) VALUES (?,?,?,?,?,?,?,?)')
        .run(id, limpiarNombre(cuerpo.nombre), r.tipo.mime, r.buf.length, sha, key, quien, new Date().toISOString());
      alGuardar();
    })();
    return { status: 201 };
  } finally { if (subiendo.get(id) === cupo) subiendo.delete(id); }
}

async function entregar(db, id, opts) {
  const env = (opts && opts.env) || process.env, f = deTicket(db, id), b = bucket(env);
  if (!f) return { status: 404, error: 'Este pedido no tiene foto' };
  if (!b) return { status: 503, error: 'Todavía no está configurado dónde se guardan las fotos' };
  const { GetObjectCommand } = require('@aws-sdk/client-s3');
  const out = await ((opts && opts.cliente) || cliente(env)).send(new GetObjectCommand({ Bucket: b, Key: f.s3Key }));
  const buf = Buffer.from(await out.Body.transformToByteArray());
  // Si en S3 cambió el archivo, no se entrega.
  if (crypto.createHash('sha256').update(buf).digest('hex') !== f.sha256) return { status: 502, error: 'La foto guardada no coincide con la que se subió' };
  return { status: 200, buf, mime: f.mime, ext: EXT.find((e) => f.s3Key.endsWith('.' + e)) };
}

module.exports = { MAX_BYTES, POR_DIA, PREFIJO, subir, entregar };
