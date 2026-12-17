// respaldo-mensual-17dic.test.js — retención decidida por el usuario (17/12/2026): diarios 90 días y uno mensual 24 meses. El
// respaldo del día 1 se sube además a db-backups-mensual/, con el mismo cifrado. Sin red: se intercepta S3Client.send.
'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { S3Client } = require('@aws-sdk/client-s3');
const { subirRespaldo } = require('../scripts/backup');
const RAIZ = path.join(__dirname, '..', '..');

// Sube un archivo inventado con ese nombre. `falla`: prefijo que S3 rechaza, como si faltara el permiso.
async function subir(nombre, { falla = '', bucket = 'bucket-inventado' } = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'respaldo-'));
  const archivo = path.join(dir, nombre);
  fs.writeFileSync(archivo, 'datos inventados');
  const envio = S3Client.prototype.send, log = console.log, error = console.error, antes = process.env.BACKUP_S3_BUCKET;
  const puts = [], errores = [];
  S3Client.prototype.send = async ({ input }) => {
    let cuerpo = ''; for await (const t of input.Body) cuerpo += t;
    if (falla && input.Key.startsWith(falla)) throw new Error('AccessDenied');
    puts.push({ key: input.Key, cifrado: input.ServerSideEncryption, cuerpo });
    return {};
  };
  console.log = () => {}; console.error = (m) => errores.push(m);
  if (bucket) process.env.BACKUP_S3_BUCKET = bucket; else delete process.env.BACKUP_S3_BUCKET;
  try { return { ok: await subirRespaldo(archivo), puts, errores }; } finally {
    S3Client.prototype.send = envio; console.log = log; console.error = error;
    if (antes === undefined) delete process.env.BACKUP_S3_BUCKET; else process.env.BACKUP_S3_BUCKET = antes;
    fs.rmSync(dir, { recursive: true, force: true });
  }
}
const put = (key) => ({ key, cifrado: 'AES256', cuerpo: 'datos inventados' });

test('el día 1 se sube completo a los dos prefijos, con AES256', async () => {
  const n = 'inconexion-20270101-031512.db';
  assert.deepEqual(await subir(n), { ok: true, puts: [put('db-backups/' + n), put('db-backups-mensual/' + n)], errores: [] });
});

test('los demás días, solo el diario (tampoco el 11, el 21, el 31)', async () => {
  for (const f of ['20270102', '20270111', '20270121', '20270131', '20261210']) {
    const n = `inconexion-${f}-010101.db`;
    assert.deepEqual((await subir(n)).puts, [put('db-backups/' + n)], f);
  }
});

test('si falta el permiso del mensual, el diario queda y el fallo se avisa con la frase que busca «Salud del servidor»', async () => {
  const n = 'inconexion-20270101-031512.db';
  const r = await subir(n, { falla: 'db-backups-mensual/' });
  assert.equal(r.ok, false);
  assert.deepEqual(r.puts, [put('db-backups/' + n)]);
  assert.deepEqual(r.errores, ['[backup] Fallo la subida a S3 (copia mensual): AccessDenied']);
  assert.ok(fs.readFileSync(path.join(RAIZ, '.github', 'workflows', 'salud-servidor.yml'), 'utf8').includes("grep -q '\\[backup\\] Fallo la subida a S3'"));
});

test('si falla el diario, el mensual se intenta igual; sin bucket no sube nada y no es un fallo', async () => {
  const n = 'inconexion-20270201-031512.db';
  const r = await subir(n, { falla: 'db-backups/' });
  assert.equal(r.ok, false);
  assert.deepEqual(r.puts, [put('db-backups-mensual/' + n)]);
  assert.deepEqual(await subir(n, { bucket: '' }), { ok: true, puts: [], errores: [] });
});

test('la plantilla del permiso de la instancia cubre los dos prefijos, solo para subir', () => {
  const s = JSON.parse(fs.readFileSync(path.join(RAIZ, 'deploy', 'iam-policy-instance.json'), 'utf8')).Statement.find((x) => x.Sid === 'SubirBackupsAS3');
  assert.deepEqual(s.Action, ['s3:PutObject']);
  assert.deepEqual(s.Resource.map((r) => r.split('/').slice(1).join('/')), ['db-backups/*', 'db-backups-mensual/*']);
});
