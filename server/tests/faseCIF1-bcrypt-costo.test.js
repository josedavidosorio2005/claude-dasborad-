// faseCIF1-bcrypt-costo.test.js — contrasenas con bcrypt de costo 12 (05/12/2026):
// re-hash transparente al iniciar sesion, mismo tiempo en los intentos fallidos
// y tope de 72 bytes. Datos INVENTADOS.
'use strict';
const { test, before } = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
const { execFileSync } = require('child_process');
const bcrypt = require('bcryptjs');
const { request, app, db, tokenFor, MASTER_PASSWORD } = require('./helpers');
const contrasenas = require('../contrasenas');

const CLAVE = 'Clave#Inventada2026';
const hashDe = (u) => db.prepare('SELECT password_hash FROM users WHERE user = ?').get(u).password_hash;
let admin;

before(async () => {
  db.prepare(`INSERT INTO users (nombre, user, rol, active, password_hash, perms, createdAt, debe_cambiar_password) VALUES (?,?,?,1,?,?,?,0)`)
    .run('Persona Inventada CIF1', 'cif1_viejo', 'GERENCIA', bcrypt.hashSync(CLAVE, 4), '{}', new Date().toISOString());
  admin = await tokenFor('admin', MASTER_PASSWORD);
});

test('produccion usa costo 12 y 72 bytes de tope; necesitaRehash mira si el costo es otro', () => {
  assert.equal(contrasenas.COSTO_PRODUCCION, 12);
  assert.equal(contrasenas.BYTES_MAX, 72);
  assert.equal(contrasenas.COSTO, 10, 'en las pruebas se usa 10 para no volver lenta la suite');
  assert.ok(contrasenas.necesitaRehash(bcrypt.hashSync('x', 4)), 'costo menor');
  assert.ok(contrasenas.necesitaRehash(bcrypt.hashSync('x', contrasenas.COSTO + 1)), 'costo mayor (si algun dia se baja)');
  assert.ok(!contrasenas.necesitaRehash(bcrypt.hashSync('x', contrasenas.COSTO)));
  assert.ok(!contrasenas.necesitaRehash('no-es-un-hash'));
});

test('el relleno de un fallido con hash viejo suma el mismo trabajo que el costo actual', () => {
  const C = contrasenas.COSTO;
  assert.deepEqual(contrasenas.costosDeRelleno(C), []);
  assert.deepEqual(contrasenas.costosDeRelleno(C + 1), []);
  assert.deepEqual(contrasenas.costosDeRelleno(null), []);
  for (const k of [4, 8, C - 1]) {
    const relleno = contrasenas.costosDeRelleno(k);
    assert.equal(relleno[0], k);
    assert.equal(relleno.length, C - k);
    assert.equal(2 ** k + relleno.reduce((s, c) => s + 2 ** c, 0), 2 ** C, `costo ${k}`);
  }
});

test('compararIgualandoTiempo: acierta igual, y al fallar con hash viejo no cambia el resultado', async () => {
  const viejo = bcrypt.hashSync(CLAVE, 4);
  assert.equal(await contrasenas.compararIgualandoTiempo(CLAVE, viejo), true);
  assert.equal(await contrasenas.compararIgualandoTiempo('otra-clave-mala', viejo), false);
  assert.equal(await contrasenas.compararSinUsuario(CLAVE), false);
});

test('login correcto re-hashea un hash de costo viejo, sin cerrar sesiones', async () => {
  const antes = db.prepare('SELECT password_hash, token_version FROM users WHERE user = ?').get('cif1_viejo');
  assert.equal(bcrypt.getRounds(antes.password_hash), 4);
  const r = await request(app).post('/api/auth/login').send({ user: 'cif1_viejo', password: CLAVE });
  assert.equal(r.status, 200);
  const despues = db.prepare('SELECT password_hash, token_version FROM users WHERE user = ?').get('cif1_viejo');
  assert.equal(bcrypt.getRounds(despues.password_hash), contrasenas.COSTO);
  assert.ok(bcrypt.compareSync(CLAVE, despues.password_hash), 'la misma contrasena sigue sirviendo');
  assert.equal(despues.token_version, antes.token_version, 'las sesiones abiertas siguen');
  const r2 = await request(app).post('/api/auth/login').send({ user: 'cif1_viejo', password: CLAVE });
  assert.equal(r2.status, 200);
  assert.equal(hashDe('cif1_viejo'), despues.password_hash, 'no re-hashea otra vez');
});

test('login fallido (y usuario que no existe) no tocan el hash', async () => {
  db.prepare('UPDATE users SET password_hash = ? WHERE user = ?').run(bcrypt.hashSync(CLAVE, 4), 'cif1_viejo');
  const r = await request(app).post('/api/auth/login').send({ user: 'cif1_viejo', password: 'otra-clave-mala' });
  assert.equal(r.status, 401);
  assert.equal(bcrypt.getRounds(hashDe('cif1_viejo')), 4);
  const r2 = await request(app).post('/api/auth/login').send({ user: 'cif1_no_existe', password: 'otra-clave-mala' });
  assert.equal(r2.status, 401);
  assert.equal(r2.body.error, r.body.error, 'mismo mensaje generico');
});

test('crear usuario: mas de 72 bytes se rechaza con mensaje claro; 72 justos se aceptan con el costo actual', async () => {
  const H = { Authorization: 'Bearer ' + admin };
  const enie = await request(app).post('/api/users').set(H)
    .send({ nombre: 'Persona Inventada Larga', user: 'cif1_largo', password: 'ñ'.repeat(37), rol: 'GERENCIA' }); // 37 caracteres, 74 bytes
  assert.equal(enie.status, 400);
  assert.match(enie.body.error, /maximo 72 bytes/);
  const ascii = await request(app).post('/api/users').set(H)
    .send({ nombre: 'Persona Inventada Larga', user: 'cif1_largo', password: 'a'.repeat(73), rol: 'GERENCIA' });
  assert.equal(ascii.status, 400);
  assert.match(ascii.body.error, /72/);
  const ok = await request(app).post('/api/users').set(H)
    .send({ nombre: 'Persona Inventada Justa', user: 'cif1_justo', password: 'a'.repeat(72), rol: 'GERENCIA' });
  assert.equal(ok.status, 201, JSON.stringify(ok.body));
  assert.equal(bcrypt.getRounds(hashDe('cif1_justo')), contrasenas.COSTO);
});

test('cambiar contrasena (la propia y la de otro): mas de 72 bytes se rechaza; una valida queda con el costo actual', async () => {
  db.prepare('UPDATE users SET password_hash = ? WHERE user = ?').run(bcrypt.hashSync(CLAVE, 4), 'cif1_viejo');
  const tk = await tokenFor('cif1_viejo', CLAVE);
  const propia = await request(app).put('/api/auth/password').set({ Authorization: 'Bearer ' + tk })
    .send({ currentPassword: CLAVE, newPassword: 'é'.repeat(40) }); // 80 bytes
  assert.equal(propia.status, 400);
  assert.match(propia.body.error, /maximo 72 bytes/);
  const id = db.prepare('SELECT id FROM users WHERE user = ?').get('cif1_viejo').id;
  const H = { Authorization: 'Bearer ' + admin };
  const otro = await request(app).put(`/api/users/${id}/password`).set(H).send({ password: 'é'.repeat(40) });
  assert.equal(otro.status, 400);
  assert.match(otro.body.error, /maximo 72 bytes/);
  const bien = await request(app).put(`/api/users/${id}/password`).set(H).send({ password: 'Otra#Inventada2026' });
  assert.equal(bien.status, 200, JSON.stringify(bien.body));
  assert.equal(bcrypt.getRounds(hashDe('cif1_viejo')), contrasenas.COSTO);
});

test('la medida de bcrypt: costo y mediana (sin escribir nada); revisión S9: ya no sale en /api/health', async () => {
  const ms = await contrasenas.medirCosto(3);
  assert.equal(typeof ms, 'number');
  assert.equal(contrasenas.medida.muestras.length, 3);
  assert.equal(ms, [...contrasenas.medida.muestras].sort((a, b) => a - b)[1], 'la mediana');
  assert.equal(contrasenas.medida.costo, contrasenas.COSTO);
  assert.equal(contrasenas.medida.ms, ms);
  const r = await request(app).get('/api/health');
  assert.equal(r.status, 200);
  assert.equal(r.body.bcrypt, undefined);
});

test('hash-password.js genera hashes de costo 12 y rechaza mas de 72 bytes', () => {
  const script = path.join(__dirname, '..', 'hash-password.js');
  const h = execFileSync(process.execPath, [script, 'Clave#Inventada2026'], { encoding: 'utf8' }).trim();
  assert.equal(bcrypt.getRounds(h), contrasenas.COSTO_PRODUCCION);
  assert.ok(bcrypt.compareSync('Clave#Inventada2026', h));
  assert.throws(() => execFileSync(process.execPath, [script, 'ñ'.repeat(37)], { encoding: 'utf8', stdio: 'pipe' }));
});
