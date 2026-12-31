// inv-archivos.js — P2 de docs/plan-gh-sistemas-desde-cero.md (07/12/2026): las actas firmadas (PDF) del Inventario de
// Edwin, que en su HTML quedaban en el navegador, van al bucket S3 PRIVADO de las actas (ACTAS_S3_BUCKET, el mismo del
// inventario de antes). El servidor sube y entrega el archivo, nunca un enlace público; la clave en S3 no lleva el
// nombre del archivo. Va bajo actas/, que es lo único que el permiso del servidor deja tocar en ese bucket
// (docs/actas-firmadas-s3.md).
//
// Apagado mientras no exista ACTAS_S3_BUCKET: subir responde 503. Borrar = se marca y no se vuelve a entregar; el
// objeto queda en S3 (el permiso no incluye s3:DeleteObject). Si se vuelve a subir el mismo (al «Restaurar copia»),
// revive, como en su HTML.
'use strict';

const { limpiarNombre, MAX_BYTES } = require('./gh-archivos');
const { anotar } = require('./inv-estado');
const { alterado } = require('./firmas');

const PREFIJO = 'actas/inventario/';

function crearTablas(db) {
  db.exec(`
CREATE TABLE IF NOT EXISTS inv_archivos (
  id TEXT PRIMARY KEY,
  nombre TEXT NOT NULL,
  bytes INTEGER NOT NULL,
  s3Key TEXT NOT NULL,
  subidoPor TEXT NOT NULL DEFAULT '',
  subidoAt TEXT NOT NULL,
  borradoPor TEXT,
  borradoAt TEXT
);
`);
}

function bucket(env) {
  const b = (env || process.env).ACTAS_S3_BUCKET;
  return typeof b === 'string' && /^[a-z0-9][a-z0-9.-]{2,62}$/.test(b.trim()) ? b.trim() : null;
}
function _cliente(env) {
  env = env || process.env;
  const { S3Client } = require('@aws-sdk/client-s3');
  return new S3Client({ region: env.AWS_REGION || env.AWS_DEFAULT_REGION || 'us-east-1' });
}

const idValido = (v) => typeof v === 'string' && /^[A-Za-z0-9_-]{1,64}$/.test(v);

// Valida el cuerpo { id, nombre, base64 } → { buf } o { error }. PDF por el contenido, no por la extensión.
function leer(b) {
  b = b || {};
  if (!idValido(b.id)) return { error: 'Identificador de archivo no válido' };
  const b64 = b.base64;
  if (typeof b64 !== 'string' || !b64.length || !/^[A-Za-z0-9+/]+={0,2}$/.test(b64)) return { error: 'El archivo no es válido' };
  if (b64.length > Math.ceil(MAX_BYTES / 3) * 4) return { status: 413, error: 'El PDF pesa más de 8 MB' };
  const buf = Buffer.from(b64, 'base64');
  if (buf.length > MAX_BYTES) return { status: 413, error: 'El PDF pesa más de 8 MB' };
  if (buf.subarray(0, 5).toString('latin1') !== '%PDF-') return { error: 'El archivo no es un PDF' };
  return { buf };
}

function meta(f) { return { id: f.id, name: f.nombre, size: f.bytes, subidoAt: f.subidoAt }; }

async function subir(db, cuerpo, quien, opts) {
  const env = (opts && opts.env) || process.env;
  const b = bucket(env);
  if (!b) return { status: 503, error: 'Falta configurar dónde se guardan las actas firmadas (S3). Pídeselo al administrador.' };
  const r = leer(cuerpo);
  if (r.error) return { status: r.status || 400, error: r.error };
  const una = db.prepare('SELECT * FROM inv_archivos WHERE id = ?');
  const ya = una.get(cuerpo.id);
  if (ya && !ya.borradoAt) return { status: 200, archivo: meta(ya) }; // p. ej. al restaurar una copia
  const key = PREFIJO + cuerpo.id + '-' + Date.now() + '.pdf';
  const { PutObjectCommand } = require('@aws-sdk/client-s3');
  const cliente = (opts && opts.cliente) || _cliente(env);
  await cliente.send(new PutObjectCommand({ Bucket: b, Key: key, Body: r.buf, ContentType: 'application/pdf', ServerSideEncryption: 'AES256' }));
  db.prepare(`INSERT INTO inv_archivos (id, nombre, bytes, s3Key, subidoPor, subidoAt) VALUES (?,?,?,?,?,?)
    ON CONFLICT(id) DO UPDATE SET nombre = excluded.nombre, bytes = excluded.bytes, s3Key = excluded.s3Key, subidoPor = excluded.subidoPor, subidoAt = excluded.subidoAt, borradoPor = NULL, borradoAt = NULL`)
    .run(cuerpo.id, limpiarNombre(cuerpo.nombre || 'acta.pdf'), r.buf.length, key, quien || '', new Date().toISOString());
  anotar(db, 'acta:subida', quien, r.buf.length);
  return { status: 201, archivo: meta(una.get(cuerpo.id)) };
}

async function leerArchivo(db, id, opts) {
  const env = (opts && opts.env) || process.env;
  if (!idValido(id)) return { status: 400, error: 'Identificador de archivo no válido' };
  const f = db.prepare('SELECT * FROM inv_archivos WHERE id = ? AND borradoAt IS NULL').get(id);
  if (!f) return { status: 404, error: 'No se encontró el acta firmada' };
  const b = bucket(env);
  if (!b) return { status: 503, error: 'Falta configurar dónde se guardan las actas firmadas (S3).' };
  const { GetObjectCommand } = require('@aws-sdk/client-s3');
  const cliente = (opts && opts.cliente) || _cliente(env);
  const out = await cliente.send(new GetObjectCommand({ Bucket: b, Key: f.s3Key }));
  const buf = Buffer.from(await out.Body.transformToByteArray());
  const no = alterado(db, id, buf); // las firmadas en SinCo (31/12/2026)
  if (no) return { status: 409, error: no };
  return { status: 200, archivo: Object.assign(meta(f), { base64: buf.toString('base64') }) };
}

function borrar(db, id, quien) {
  if (!idValido(id)) return { status: 400, error: 'Identificador de archivo no válido' };
  const n = db.prepare('UPDATE inv_archivos SET borradoPor = ?, borradoAt = ? WHERE id = ? AND borradoAt IS NULL').run(quien || '', new Date().toISOString(), id).changes;
  if (n) anotar(db, 'acta:borrada', quien, 0);
  return { status: 200, borrado: n > 0 };
}

module.exports = { MAX_BYTES, PREFIJO, crearTablas, bucket, cliente: _cliente, leer, subir, leerArchivo, borrar };
