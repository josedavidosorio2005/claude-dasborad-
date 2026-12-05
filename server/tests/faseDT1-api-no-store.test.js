// faseDT1-api-no-store.test.js — 05/12/2026, día de deuda técnica (seguridad).
//
// Ninguna respuesta de /api se guarda en el navegador por defecto (equipos compartidos del call center):
// `Cache-Control: no-store` en las respuestas con datos (Historial, alertas de seguridad, centro de cargas, estado de
// Wolkvox), en la salud, en el login y en los errores (401 sin sesión, 404 de la API). Una ruta con política propia la
// conserva: la ocupación de Tráfico de Llamadas sigue con «private, no-cache».
'use strict';
const os = require('os');
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const request = require('supertest');

function setEnvDefault(key, value) {
  if (process.env[key] === undefined || process.env[key] === '') process.env[key] = value;
}
const tmpDb = path.join(os.tmpdir(), `inconexion-test-dt1-${process.pid}-${crypto.randomBytes(6).toString('hex')}.db`);
setEnvDefault('NODE_ENV', 'test');
setEnvDefault('JWT_SECRET', crypto.randomBytes(48).toString('hex'));
setEnvDefault('JWT_EXPIRES_IN', '1h');
setEnvDefault('MASTER_ADMIN_USER', 'admin');
const MASTER_PASSWORD = 'MasterDT1#2026';
setEnvDefault('MASTER_ADMIN_PASSWORD_HASH', bcrypt.hashSync(MASTER_PASSWORD, 10));
setEnvDefault('DB_PATH', tmpDb);
setEnvDefault('TRUST_PROXY', 'false');
setEnvDefault('RATE_LIMIT_MAX', '1000000');
setEnvDefault('LOGIN_RATE_LIMIT_MAX', '1000000');

const { createApp } = require('../server');
const db = require('../db');

let app;
let token;
let login;
before(async () => {
  app = createApp();
  login = await request(app).post('/api/auth/login').send({ user: 'admin', password: MASTER_PASSWORD });
  assert.equal(login.status, 200);
  token = login.body.token;
  assert.ok(token);
});
after(() => {
  try { db.closeDb(); } catch (_) {}
  for (const suffix of ['', '-wal', '-shm']) {
    try { fs.unlinkSync(tmpDb + suffix); } catch (_) {}
  }
});

test('DT1: el login (POST) responde con no-store', () => {
  assert.equal(login.headers['cache-control'], 'no-store');
});

test('DT1: rutas con datos sensibles responden con no-store', async () => {
  for (const ruta of ['/api/historial', '/api/seguridad/alertas', '/api/centro-cargas/ORLANT', '/api/wolkvox/estado?campana=ORLANT']) {
    const r = await request(app).get(ruta).set('Authorization', 'Bearer ' + token);
    assert.equal(r.status, 200, ruta);
    assert.equal(r.headers['cache-control'], 'no-store', ruta);
  }
});

test('DT1: salud, 401 sin sesión y 404 de la API también con no-store', async () => {
  const salud = await request(app).get('/api/health');
  assert.equal(salud.status, 200);
  assert.equal(salud.headers['cache-control'], 'no-store');
  const sinSesion = await request(app).get('/api/historial');
  assert.equal(sinSesion.status, 401);
  assert.equal(sinSesion.headers['cache-control'], 'no-store');
  const noExiste = await request(app).get('/api/no-existe-dt1').set('Authorization', 'Bearer ' + token);
  assert.equal(noExiste.status, 404);
  assert.equal(noExiste.headers['cache-control'], 'no-store');
});

test('DT1: una ruta con política propia la conserva (ocupación: «private, no-cache»)', async () => {
  const r = await request(app).get('/api/calidad/ocupacion?campana=ORLANT').set('Authorization', 'Bearer ' + token);
  assert.equal(r.status, 200);
  assert.equal(r.headers['cache-control'], 'private, no-cache');
});

test('DT1: los archivos de la página (fuera de /api) no cambian su caché', async () => {
  const r = await request(app).get('/js/api.js');
  assert.equal(r.status, 200);
  assert.notEqual(r.headers['cache-control'], 'no-store');
});
