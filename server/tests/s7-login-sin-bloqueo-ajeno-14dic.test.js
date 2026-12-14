// s7-login-sin-bloqueo-ajeno-14dic.test.js — revisión de seguridad del 11/12/2026 (S7): los intentos fallidos de otros
// (desde IP nuevas) ya no dejan al dueño fuera de su cuenta. El tope por usuario (Fase 178) no aplica desde una «IP de
// confianza» de esa cuenta (donde inició sesión con éxito en los últimos días, S6); desde IP nuevas sigue igual, así que
// no se abre la fuerza bruta. Baja los límites ANTES de cargar helpers/config y simula IP con X-Forwarded-For.
process.env.LOGIN_RATE_LIMIT_USUARIO_MAX = '5';
process.env.LOGIN_RATE_LIMIT_USUARIO_WINDOW_MS = String(60 * 60 * 1000);
process.env.LOGIN_RATE_LIMIT_MAX = '3';
process.env.TRUST_PROXY = '1';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { request, app, db, SEED } = require('./helpers');

const login = (user, password, ip) => request(app).post('/api/auth/login').set('X-Forwarded-For', ip).send({ user, password });
const bloqueos = (user) => db.prepare(`SELECT COUNT(*) AS n FROM historial WHERE accion = 'LOGIN_BLOQUEADO' AND username = ?`).get(user).n;
const IP_DUENA = '10.70.0.1';

test('la dueña inicia sesión desde su equipo de siempre', async () => {
  assert.equal((await login('crodriguez', SEED.crodriguez, IP_DUENA)).status, 200);
});

test('otros fallan desde IP nuevas hasta el tope: desde IP nuevas queda bloqueada (la fuerza bruta sigue con tope)', async () => {
  for (let i = 0; i < 5; i++) assert.equal((await login('crodriguez', 'mala-' + i, `10.71.0.${i + 1}`)).status, 401);
  assert.equal((await login('crodriguez', SEED.crodriguez, '10.71.1.1')).status, 429, 'desde una IP nueva, ni la correcta');
  assert.equal((await login('CRODRIGUEZ', 'mala-z', '10.71.2.1')).status, 429, 'mayúsculas: la misma cuenta');
  assert.equal(bloqueos('crodriguez'), 1, 'el bloqueo queda una vez en el Historial');
});

test('la dueña sigue entrando desde su IP de confianza (no la dejan fuera)', async () => {
  assert.equal((await login('crodriguez', SEED.crodriguez, IP_DUENA)).status, 200);
});

test('IPv6: una dirección nueva de la MISMA red (/56) también es de confianza; otra red, no', async () => {
  assert.equal((await login('mlopez', SEED.mlopez, '2001:db8:5:1::10')).status, 200);
  for (let i = 0; i < 5; i++) assert.equal((await login('mlopez', 'mala-' + i, `10.72.0.${i + 1}`)).status, 401);
  assert.equal((await login('mlopez', SEED.mlopez, '2001:db8:5:1:abcd::99')).status, 200, 'misma /56');
  assert.equal((await login('mlopez', SEED.mlopez, '2001:db8:9::1')).status, 429, 'otra red');
});

test('desde su IP de confianza sigue el límite por IP + usuario (no se abre la fuerza bruta)', async () => {
  for (let i = 0; i < 3; i++) assert.equal((await login('crodriguez', 'mala-ip-' + i, IP_DUENA)).status, 401);
  assert.equal((await login('crodriguez', SEED.crodriguez, IP_DUENA)).status, 429);
});
