// s3-equidad-gerencia-14dic.test.js — revisión de seguridad del 11/12/2026 (S3): un usuario GERENCIA sin acceso a
// ORLANT no ve «Equidad profesionales» de ORLANT (ni /estado ni /hay). GERENCIA con ORLANT la sigue viendo.
// Datos INVENTADOS.
'use strict';
const { test, before } = require('node:test');
const assert = require('node:assert/strict');
const bcrypt = require('bcryptjs');
const { request, app, db, tokenFor, MASTER_PASSWORD } = require('./helpers');

const B = '/api/orlant/equidad';
const H = (t) => ({ Authorization: 'Bearer ' + t });
function crear(user, rol, perms) {
  db.prepare(`INSERT INTO users (nombre, user, rol, active, password_hash, perms, createdAt, debe_cambiar_password) VALUES (?,?,?,1,?,?,?,0)`)
    .run('Prueba ' + user, user, rol, bcrypt.hashSync('Clave#2026x', 4), JSON.stringify(perms), new Date().toISOString());
}
const tok = (u) => tokenFor(u, 'Clave#2026x');
let admin, gerOrl, gerOtro, gerNada;

before(async () => {
  admin = await tokenFor('admin', MASTER_PASSWORD);
  crear('s3_ger_orl', 'GERENCIA', { cliente_ORLANT: true });
  crear('s3_ger_mob', 'GERENCIA', { cliente_MOBILIZE: true });
  crear('s3_ger_nada', 'GERENCIA', {});
  [gerOrl, gerOtro, gerNada] = await Promise.all(['s3_ger_orl', 's3_ger_mob', 's3_ger_nada'].map(tok));
  await request(app).post(B + '/cargas/polizas').set(H(admin)).send({ mes: '2031-02', filas: [{ sede: 'S', esp: 'E', prof: 'DR INVENTADO', fecha: '2031-02-02', ent: 'ENT' }] });
});

test('GERENCIA con acceso a ORLANT ve la Equidad (estado y hay)', async () => {
  const e = await request(app).get(B + '/estado').set(H(gerOrl));
  assert.equal(e.status, 200);
  const h = await request(app).get(B + '/hay').set(H(gerOrl));
  assert.deepEqual([h.status, h.body.hay], [200, true]);
});

test('GERENCIA sin acceso a ORLANT no recibe las citas de ORLANT (403 en estado y en hay)', async () => {
  for (const t of [gerOtro, gerNada]) {
    assert.equal((await request(app).get(B + '/estado').set(H(t))).status, 403);
    assert.equal((await request(app).get(B + '/hay').set(H(t))).status, 403);
  }
});
