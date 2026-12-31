// sesion-recargar-31dic.test.js — 31/12/2026 (pedido del usuario): «Recargar ahora» conserva la misma sesión, con su misma hora de vencimiento, y nada más
// cambia: quien cierra sesión, cierra la pestaña o deja vencer el tiempo vuelve a escribir la contraseña. Lo del servidor es el pase de un solo uso
// (server/pase-recarga.js); lo de la página está en sesion-recargar-pantalla-31dic.test.js. Datos INVENTADOS.
'use strict';
const { test, after, mock } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');
const { request, app, db, login, tokenFor, MASTER_PASSWORD, cleanup } = require('./helpers');
const config = require('../config');
const { PASE_SEGUNDOS } = require('../pase-recarga');

after(cleanup);

const CLAVE = 'Clave#2026x';
const con = (t) => ({ Authorization: 'Bearer ' + t });
const pedir = (t) => request(app).post('/api/auth/pase').set(con(t));
const retomar = (pase) => request(app).post('/api/auth/retomar').set({ Authorization: 'Pase ' + pase });
const sirve = async (t) => (await request(app).get('/api/users').set(con(t))).status === 200;
const pase = async (t) => { const r = await pedir(t); assert.equal(r.status, 200, JSON.stringify(r.body)); return r.body.pase; };

let n = 0;
function usuario(rol = 'CALIDAD', perms = { Calidad: true }) {
  const user = 'recarga' + (++n);
  const id = db.prepare('INSERT INTO users (nombre, user, rol, active, password_hash, perms, createdAt, debe_cambiar_password) VALUES (?,?,?,1,?,?,?,0)')
    .run('Persona ' + n, user, rol, bcrypt.hashSync(CLAVE, 4), JSON.stringify(perms), '2026-12-31').lastInsertRowid;
  return { id, user, cambia: (sql, ...v) => db.prepare(`UPDATE users SET ${sql} WHERE id = ?`).run(...v, id) };
}

// Adelanta el reloj del servidor mientras corre `f`.
async function enSegundos(seg, f) {
  mock.timers.enable({ apis: ['Date'], now: Date.now() + seg * 1000 });
  try { return await f(); } finally { mock.timers.reset(); }
}

test('devuelve la misma sesión, con su misma hora de vencimiento: no la alarga ni abre otra', async () => {
  const u = usuario('SUPERVISOR', { supervisa_ORLANT: true }), entrada = await login(u.user, CLAVE), antes = jwt.decode(entrada.body.token);
  const eventos = db.prepare('SELECT COUNT(*) n FROM historial').get().n, ultimo = db.prepare('SELECT last_login_at u FROM users WHERE id = ?').get(u.id).u;
  const r = await enSegundos(20, async () => retomar(await pase(entrada.body.token)));
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.equal(r.body.token, entrada.body.token, 'es el mismo token, letra por letra');
  assert.deepEqual([jwt.decode(r.body.token).exp, jwt.decode(r.body.token).auth_time, jwt.decode(r.body.token).jti], [antes.exp, antes.auth_time, antes.jti]);
  assert.deepEqual(r.body.user, entrada.body.user, 'la página recibe lo mismo que al ingresar');
  assert.equal(r.body.user.perms.cliente_ORLANT, true, 'con los permisos que le da su perfil');
  assert.ok(await sirve(r.body.token));
  assert.equal(db.prepare('SELECT COUNT(*) n FROM historial').get().n, eventos, 'no es un ingreso: no queda como tal en el Historial');
  assert.equal(db.prepare('SELECT last_login_at u FROM users WHERE id = ?').get(u.id).u, ultimo, 'ni cambia el «Último ingreso»');
});

test('recargar muchas veces no mueve la hora de vencimiento, y al llegar pide la contraseña', async () => {
  const u = usuario(), t = (await login(u.user, CLAVE)).body.token, vence = jwt.decode(t).exp;
  let actual = t;
  for (const min of [10, 25, 40, 55]) actual = await enSegundos(min * 60, async () => (await retomar(await pase(actual))).body.token);
  assert.equal(jwt.decode(actual).exp, vence);
  await enSegundos(vence - Date.now() / 1000 + 1, async () => assert.equal((await pedir(actual)).status, 401, 'vencida: ya no hay pase'));
});

test('el pase sirve una sola vez', async () => {
  const u = usuario(), t = (await login(u.user, CLAVE)).body.token, p = await pase(t);
  assert.equal((await retomar(p)).status, 200);
  const otra = await retomar(p);
  assert.deepEqual([otra.status, otra.body], [401, { error: 'No autenticado' }], 'quien lo tuviera después no entra');
  const dos = await pase(t), juntos = await Promise.all([retomar(dos), retomar(dos), retomar(dos)]);
  assert.deepEqual(juntos.map((r) => r.status).sort(), [200, 401, 401], 'a la vez, tampoco');
});

test('el pase vence en segundos', async () => {
  assert.equal(PASE_SEGUNDOS, 30);
  const u = usuario(), t = (await login(u.user, CLAVE)).body.token;
  assert.equal((await pedir(t)).body.segundos, 30);
  const p = await pase(t);
  await enSegundos(31, async () => assert.equal((await retomar(p)).status, 401));
  assert.equal((await retomar(p)).status, 401, 'presentarlo tarde también lo gasta');
  const q = await pase(t);
  await enSegundos(20, async () => assert.equal((await retomar(q)).status, 200));
});

test('un pase inventado, vacío o de otra clase no abre nada', async () => {
  const u = usuario(), t = (await login(u.user, CLAVE)).body.token, p = await pase(t);
  for (const h of [undefined, '', 'Pase', 'Pase ', 'Pase inventado', 'Pase undefined', 'Pase ' + t, 'Pase ' + p.slice(0, -1), 'pase ' + p, 'Bearer ' + p, 'Bearer ' + t, p]) {
    const r = await request(app).post('/api/auth/retomar').set(h === undefined ? {} : { Authorization: h });
    assert.deepEqual([r.status, r.body], [401, { error: 'No autenticado' }], String(h).slice(0, 14));
  }
  assert.equal((await request(app).post('/api/auth/retomar').send({ pase: p })).status, 401, 'en el cuerpo tampoco: sin sesión no se lee');
  assert.equal((await retomar(p)).status, 200, 'y ninguno de esos intentos gastó el verdadero');
  assert.equal((await request(app).post('/api/auth/pase')).status, 401, 'sin sesión no hay pase');
});

test('pedir otro deja sin valor el anterior; el de otra sesión, de la misma cuenta o de otra, no se toca', async () => {
  const u = usuario(), v = usuario();
  const casa = (await login(u.user, CLAVE)).body.token, oficina = (await login(u.user, CLAVE)).body.token, otro = (await login(v.user, CLAVE)).body.token;
  const viejo = await pase(casa), deOficina = await pase(oficina), deOtro = await pase(otro), nuevo = await pase(casa);
  assert.equal((await retomar(viejo)).status, 401);
  assert.equal((await retomar(nuevo)).body.token, casa);
  assert.equal((await retomar(deOficina)).body.token, oficina);
  const r = await retomar(deOtro);
  assert.deepEqual([r.body.token, r.body.user.id], [otro, v.id], 'cada pase devuelve solo su sesión');
});

test('si cierra sesión, el pase que quedara sin usar no sirve', async () => {
  const u = usuario(), t = (await login(u.user, CLAVE)).body.token, p = await pase(t);
  assert.equal((await request(app).post('/api/auth/logout').set(con(t))).status, 200);
  const r = await retomar(p);
  assert.deepEqual([r.status, r.body.token], [401, undefined]);
  assert.equal(await sirve(t), false);
});

test('si la sesión se vence en el camino, pide la contraseña aunque el pase esté a tiempo', async () => {
  const u = usuario(), row = db.prepare('SELECT * FROM users WHERE id = ?').get(u.id);
  const corta = jwt.sign({ isMasterAdmin: false, userId: u.id, rol: row.rol, tokenVersion: row.token_version }, config.jwtSecret, { algorithm: 'HS256', expiresIn: 10, jwtid: 'corta' });
  const p = await pase(corta);
  await enSegundos(15, async () => assert.equal((await retomar(p)).status, 401));
});

test('suspendida, borrada o con la contraseña cambiada: igual que cualquier petición de hoy', async () => {
  const casos = {
    suspendida: [(u) => u.cambia('active = 0'), 403],
    borrada: [(u) => db.prepare('DELETE FROM users WHERE id = ?').run(u.id), 401],
    'con la contraseña cambiada': [(u) => u.cambia('token_version = token_version + 1'), 401],
    'con un cambio de contraseña pendiente': [(u) => u.cambia('debe_cambiar_password = 1'), 403],
  };
  for (const [caso, [pasa, status]] of Object.entries(casos)) {
    const u = usuario(), t = (await login(u.user, CLAVE)).body.token, p = await pase(t);
    pasa(u);
    const r = await retomar(p), pide = await pedir(t), hoy = await request(app).get('/api/users').set(con(t));
    assert.deepEqual([r.status, r.body.token, r.body.user], [status, undefined, undefined], caso);
    assert.deepEqual([pide.status, pide.body.pase], [status, undefined], caso + ': tampoco hay pase');
    assert.deepEqual([hoy.status, hoy.body], [r.status, r.body], caso + ': la misma respuesta que en las demás rutas');
  }
});

test('si le cambiaron el rol o los permisos, vuelve con los de ahora', async () => {
  const u = usuario('SUPERVISOR', { supervisa_ORLANT: true }), t = (await login(u.user, CLAVE)).body.token, p = await pase(t);
  u.cambia('rol = ?, perms = ?, nombre = ?', 'CALIDAD', JSON.stringify({ Calidad: true, campana_MOBILIZE: true }), 'Otro nombre');
  const r = await retomar(p), nuevo = await login(u.user, CLAVE);
  assert.equal(r.status, 200);
  assert.deepEqual([r.body.user.rol, r.body.user.nombre, r.body.user.perms.campana_MOBILIZE, r.body.user.perms.cliente_ORLANT], ['CALIDAD', 'Otro nombre', true, undefined]);
  assert.deepEqual(r.body.user.perms, nuevo.body.user.perms, 'los mismos que recibiría si ingresara de nuevo');
});

test('el administrador maestro también, y con su contraseña cambiada en el servidor, no', async () => {
  const entrada = await login('admin', MASTER_PASSWORD), r = await retomar(await pase(entrada.body.token));
  assert.deepEqual([r.status, r.body.token, r.body.user], [200, entrada.body.token, entrada.body.user]);
  const de = jwt.decode(entrada.body.token), otra = jwt.sign({ ...de, jti: 'otra', mv: '0000000000000000' }, config.jwtSecret, { algorithm: 'HS256' });
  assert.equal((await pedir(otra)).status, 401);
});

test('con «Ver como» no hay pase: esa vista no se lleva a otra página', async () => {
  const u = usuario('CLIENTES_DASH', { cliente_ORLANT: true }), admin = await tokenFor('admin', MASTER_PASSWORD);
  const vista = await request(app).post('/api/admin/ver-como/' + u.id).set(con(admin)).send({});
  assert.equal(vista.status, 200, JSON.stringify(vista.body));
  const r = await pedir(vista.body.token);
  assert.deepEqual([r.status, r.body.codigo, r.body.pase], [403, 'SOLO_LECTURA_VER_COMO', undefined]);
  assert.equal((await retomar(await pase(admin))).body.token, admin, 'la suya, sí');
});

test('el pase no queda guardado en la base ni en los archivos, y la respuesta no se guarda en el navegador', async () => {
  const u = usuario(), t = (await login(u.user, CLAVE)).body.token, r = await pedir(t);
  assert.match(r.body.pase, /^[\w-]{43}$/, '256 bits al azar');
  assert.equal(r.headers['cache-control'], 'no-store');
  for (const f of ['', '-wal']) if (fs.existsSync(config.dbPath + f)) assert.equal(fs.readFileSync(config.dbPath + f).includes(r.body.pase), false, 'base' + f);
  assert.doesNotMatch(fs.readFileSync(require.resolve('../pase-recarga'), 'utf8'), /require\('\.|console\.|writeFile/, 'solo en memoria');
  const vuelta = await retomar(r.body.pase);
  assert.deepEqual([vuelta.status, vuelta.headers['cache-control']], [200, 'no-store']);
});
