// s6-login-maestro-tope-14dic.test.js — revisión de seguridad del 11/12/2026 (S6): el administrador maestro tiene un
// tope GLOBAL de intentos fallidos (todas las IP juntas). Para que nadie lo deje fuera a propósito (Fase 180), el tope no
// aplica desde una «IP de confianza»: una desde la que el maestro inició sesión con éxito en los últimos días
// (Historial, LOGIN_OK). El primer bloqueo de la ventana queda en el Historial. Baja los límites ANTES de cargar
// helpers/config y simula IP con X-Forwarded-For (patrón de fase178-login-por-usuario).
process.env.LOGIN_MAESTRO_MAX = '4';
process.env.LOGIN_MAESTRO_WINDOW_MS = String(60 * 60 * 1000);
process.env.LOGIN_RATE_LIMIT_MAX = '3'; // el de IP + usuario sigue igual
process.env.TRUST_PROXY = '1';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { request, app, db, SEED, MASTER_PASSWORD } = require('./helpers');

const login = (user, password, ip) => request(app).post('/api/auth/login').set('X-Forwarded-For', ip).send({ user, password });
const bloqueos = () => db.prepare(`SELECT * FROM historial WHERE accion = 'LOGIN_BLOQUEADO' AND username = 'admin'`).all();
const IP_OFICINA = '10.60.0.1';

test('el maestro inicia sesión desde su IP de siempre (queda como IP de confianza)', async () => {
  assert.equal((await login('admin', MASTER_PASSWORD, IP_OFICINA)).status, 200);
});

test('muchas IP nuevas contra el maestro: pasado el tope global responde 429, aunque la contraseña sea la correcta', async () => {
  for (let i = 0; i < 4; i++) {
    const r = await login('admin', 'mala-' + i, `10.61.0.${i + 1}`);
    assert.equal(r.status, 401, `intento ${i + 1}`);
  }
  const bloqueado = await login('admin', 'mala-x', '10.61.1.1');
  assert.equal(bloqueado.status, 429);
  assert.match(bloqueado.body.error, /Demasiados intentos/);
  assert.equal((await login('admin', MASTER_PASSWORD, '10.61.2.1')).status, 429, 'desde una IP nueva, ni la correcta');
});

test('el bloqueo queda UNA vez en el Historial, sin la contraseña', async () => {
  await login('admin', 'mala-y', '10.61.3.1');
  const b = bloqueos();
  assert.equal(b.length, 1);
  assert.match(b[0].detalle, /administrador maestro/);
  assert.ok(!/mala/.test(JSON.stringify(b)), 'nunca la contraseña probada');
});

test('desde su IP de confianza el maestro sigue entrando (nadie lo deja fuera)', async () => {
  assert.equal((await login('admin', MASTER_PASSWORD, IP_OFICINA)).status, 200);
});

test('las demás cuentas no se ven afectadas', async () => {
  assert.equal((await login('crodriguez', SEED.crodriguez, '10.62.0.1')).status, 200);
});
