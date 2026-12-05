// faseCIF2-respaldo-cifrado-s3.test.js — el respaldo de la base que sube
// scripts/backup.js pide cifrado del lado de S3 (AES256), igual que las actas.
// Sin red: se intercepta S3Client.send. Archivo y bucket INVENTADOS.
'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { S3Client } = require('@aws-sdk/client-s3');
const { parametrosSubida, uploadToS3 } = require('../scripts/backup');

test('parametrosSubida pide ServerSideEncryption AES256', () => {
  const p = parametrosSubida('bucket-inventado', 'db-backups/x.db', __filename);
  p.Body.on('error', () => {}).destroy();
  assert.equal(p.ServerSideEncryption, 'AES256');
  assert.equal(p.ContentType, 'application/x-sqlite3');
});

test('uploadToS3 manda el PutObject con AES256 (y no corre main al importarse)', async () => {
  const tmp = path.join(os.tmpdir(), `respaldo-inventado-${process.pid}.db`);
  fs.writeFileSync(tmp, 'datos inventados');
  const original = S3Client.prototype.send;
  const enviados = [];
  S3Client.prototype.send = async function (cmd) {
    enviados.push(cmd);
    for await (const _ of cmd.input.Body) { /* se lee entero, como lo haria S3 */ }
    return {};
  };
  const antes = process.env.BACKUP_S3_BUCKET;
  process.env.BACKUP_S3_BUCKET = 'bucket-inventado';
  try {
    const uri = await uploadToS3(tmp);
    assert.equal(uri, `s3://bucket-inventado/db-backups/${path.basename(tmp)}`);
    assert.equal(enviados.length, 1);
    assert.equal(enviados[0].constructor.name, 'PutObjectCommand');
    assert.equal(enviados[0].input.ServerSideEncryption, 'AES256');
  } finally {
    S3Client.prototype.send = original;
    if (antes === undefined) delete process.env.BACKUP_S3_BUCKET; else process.env.BACKUP_S3_BUCKET = antes;
    fs.rmSync(tmp, { force: true });
  }
});
