// s5-sesion-tope-14dic.test.js — revisión de seguridad del 11/12/2026 (S5):
//  - la sesión tiene un tope absoluto desde el inicio de sesión (SESION_MAX_HORAS, 12 h): /auth/renovar no pasa de ahí
//    y el token renovado vence a más tardar en ese tope;
//  - el token del administrador maestro queda ligado a su contraseña: si cambia (MASTER_ADMIN_PASSWORD_HASH nuevo y
//    reinicio), los tokens que tenía dejan de servir.
// Datos INVENTADOS.
'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');
const { request, app, db, tokenFor, MASTER_PASSWORD } = require('./helpers');
const config = require('../config');

const H = (t) => ({ Authorization: 'Bearer ' + t });
const ALG = { algorithm: 'HS256' };
const ahora = () => Math.floor(Date.now() / 1000);
const firmar = (payload, expSeg) => jwt.sign(payload, config.jwtSecret, { ...ALG, expiresIn: expSeg, jwtid: 'prueba-' + Math.random() });
const renovar = (t) => request(app).post('/api/auth/renovar').set(H(t));
const yo = (t) => request(app).get('/api/users').set(H(t));

function usuario() {
  const user = 's5_' + Math.random().toString(36).slice(2, 8);
  const id = db.prepare(`INSERT INTO users (nombre, user, rol, active, password_hash, perms, createdAt, debe_cambiar_password) VALUES (?,?,?,1,?,?,?,0)`)
    .run('Prueba ' + user, user, 'CALIDAD', bcrypt.hashSync('Clave#2026x', 4), '{"Calidad":true}', new Date().toISOString()).lastInsertRowid;
  return { id, user, row: db.prepare('SELECT * FROM users WHERE id = ?').get(id) };
}

test('el login trae auth_time y el tope de la sesión es de 12 h por defecto', async () => {
  assert.equal(config.sesionMaxHoras, 12);
  const u = usuario();
  const t = await tokenFor(u.user, 'Clave#2026x');
  const d = jwt.decode(t);
  assert.ok(Math.abs(d.auth_time - ahora()) <= 5, 'auth_time = momento del login');
  const r = await renovar(t);
  assert.equal(r.status, 200);
  assert.equal(jwt.decode(r.body.token).auth_time, d.auth_time, 'renovar conserva el inicio de sesión');
});

test('pasado el tope, /auth/renovar responde 403 y no entrega token', async () => {
  const u = usuario();
  const inicio = ahora() - 12 * 3600 - 60; // inició sesión hace 12 h y 1 min; su token actual sigue vivo
  const t = firmar({ isMasterAdmin: false, userId: u.id, rol: 'CALIDAD', tokenVersion: u.row.token_version, auth_time: inicio }, 600);
  assert.equal((await yo(t)).status, 200, 'el token actual sigue sirviendo hasta que vence');
  const r = await renovar(t);
  assert.equal(r.status, 403, JSON.stringify(r.body));
  assert.equal(r.body.codigo, 'SESION_MAXIMA');
  assert.equal(r.body.token, undefined);
});

test('el token renovado vence a más tardar en el tope (no 8 h más)', async () => {
  const u = usuario();
  const inicio = ahora() - 11 * 3600; // le queda 1 h de tope
  const t = firmar({ isMasterAdmin: false, userId: u.id, rol: 'CALIDAD', tokenVersion: u.row.token_version, auth_time: inicio }, 600);
  const r = await renovar(t);
  assert.equal(r.status, 200);
  const d = jwt.decode(r.body.token);
  assert.ok(d.exp <= inicio + 12 * 3600, 'vence en el tope');
  assert.equal(d.auth_time, inicio);
});

test('si el token nuevo no vencería después del actual (últimos minutos antes del tope), tampoco renueva', async () => {
  const u = usuario();
  const inicio = ahora() - 12 * 3600 + 300; // quedan 5 min de tope y el token actual ya vence justo en el tope
  const t = jwt.sign({ isMasterAdmin: false, userId: u.id, rol: 'CALIDAD', tokenVersion: u.row.token_version, auth_time: inicio, exp: inicio + 12 * 3600 }, config.jwtSecret, { ...ALG, jwtid: 'prueba-tope' });
  const r = await renovar(t);
  assert.equal(r.status, 403);
  assert.equal(r.body.codigo, 'SESION_MAXIMA');
});

test('el navegador no vuelve a pedir renovar con un token que ya llegó al tope', () => {
  const src = require('fs').readFileSync(require('path').join(__dirname, '..', '..', 'public', 'js', 'sesion-viva.js'), 'utf8');
  assert.match(src, /authToken === _sv\.tokenEnTope/);
  assert.match(src, /codigo === 'SESION_MAXIMA'\) _sv\.tokenEnTope = authToken/);
});

test('un token de antes (sin auth_time) cuenta el tope desde su emisión (iat): no se cierra ninguna sesión al desplegar', async () => {
  const u = usuario();
  const t = firmar({ isMasterAdmin: false, userId: u.id, rol: 'CALIDAD', tokenVersion: u.row.token_version }, 600);
  const r = await renovar(t);
  assert.equal(r.status, 200);
  const d = jwt.decode(r.body.token);
  assert.equal(d.auth_time, jwt.decode(t).iat);
  const viejo = firmar({ isMasterAdmin: false, userId: u.id, rol: 'CALIDAD', tokenVersion: u.row.token_version, iat: ahora() - 13 * 3600 }, 13 * 3600 + 600);
  assert.equal((await renovar(viejo)).status, 403);
});

test('admin maestro: su token lleva la huella de su contraseña; con otra contraseña deja de servir', async () => {
  const t = await tokenFor('admin', MASTER_PASSWORD);
  assert.equal((await yo(t)).status, 200);
  const d = jwt.decode(t);
  assert.match(String(d.mv), /^[0-9a-f]{16}$/, 'huella de 16 hex (HMAC, nunca el hash)');
  // Un token firmado con la huella de OTRA contraseña (como queda uno viejo después de cambiarla) ya no sirve.
  const otro = firmar({ isMasterAdmin: true, rol: 'ADMIN', mv: '0123456789abcdef', auth_time: ahora() }, 600);
  assert.equal((await yo(otro)).status, 401);
  assert.equal((await renovar(otro)).status, 401);
  // El renovado conserva la huella vigente.
  const r = await renovar(t);
  assert.equal(r.status, 200);
  assert.equal(jwt.decode(r.body.token).mv, d.mv);
});

test('admin maestro: un token de antes, sin huella, sirve hasta vencer y al renovarse queda con la huella', async () => {
  const sin = firmar({ isMasterAdmin: true, rol: 'ADMIN' }, 600);
  assert.equal((await yo(sin)).status, 200);
  const r = await renovar(sin);
  assert.equal(r.status, 200);
  assert.match(String(jwt.decode(r.body.token).mv), /^[0-9a-f]{16}$/);
});
