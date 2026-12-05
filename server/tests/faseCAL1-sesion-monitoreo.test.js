// faseCAL1-sesion-monitoreo.test.js — Fase CAL1 (bug de Calidad, 01/12/2026): la sesión vence mientras llenan un
// monitoreo y al guardar sale «sesión expirada». Caso «token vencido al guardar»: el servidor responde 401 y no guarda;
// el navegador pide iniciar sesión otra vez y reintenta con lo mismo (se guarda UNA vez). Además: renovar la sesión
// antes de que venza (POST /auth/renovar) y la lógica del borrador local. Usuarios y datos INVENTADOS.
'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const jwt = require('jsonwebtoken');
const { request, app, db, tokenFor, MASTER_PASSWORD } = require('./helpers'); // primero: prepara el entorno de prueba
const config = require('../config');
const L = require('../../public/js/sesion-viva-logic.js');

const auth = (t) => ({ Authorization: 'Bearer ' + t });
const MES = require('../fecha-limites').fechaLimitesHoyColombia().slice(0, 7);
const RESP = Object.fromEntries(Array.from({ length: 17 }, (_, i) => [String(i + 1), 'SI']));
async function usuarioCalidad() {
  const admin = await tokenFor('admin', MASTER_PASSWORD);
  const user = 'cal1_' + Math.random().toString(36).slice(2, 7);
  const c = await request(app).post('/api/users').set(auth(admin)).send({ nombre: 'Calidad CAL1', user, password: 'ClaveCalidad123', rol: 'CALIDAD', perms: { Calidad: true, campana_ORLANT: true } });
  assert.equal(c.status, 201, JSON.stringify(c.body));
  return { user, id: c.body.id, token: await tokenFor(user, 'ClaveCalidad123') };
}
// El mismo token, ya vencido (misma firma y datos, exp en el pasado).
function vencido(token) {
  const p = jwt.decode(token);
  delete p.exp; delete p.iat;
  return jwt.sign(Object.assign(p, { iat: Math.floor(Date.now() / 1000) - 7200 }), config.jwtSecret, { algorithm: 'HS256', expiresIn: -60 });
}
const cuantos = (asesor) => db.prepare('SELECT COUNT(*) n FROM monitoreos WHERE asesor = ?').get(asesor).n;

test('token vencido al guardar: 401 sin guardar; tras iniciar sesión otra vez se reintenta con lo mismo y se guarda una vez', async () => {
  const u = await usuarioCalidad();
  const asesor = 'Asesor Inventado CAL1';
  const body = { campana: 'ORLANT', asesor, fecha: MES + '-01', answers: RESP, observaciones: 'observación inventada' };
  let token = vencido(u.token);
  const enviados = [];
  const enviar = async () => {
    enviados.push(JSON.stringify(body));
    const r = await request(app).post('/api/monitoreos').set(auth(token)).send(body);
    if (r.status >= 400) { const e = new Error(r.body.error); e.status = r.status; throw e; }
    return r.body;
  };
  let pidioLogin = 0;
  const reautenticar = async () => { pidioLogin++; token = await tokenFor(u.user, 'ClaveCalidad123'); return true; };
  const r = await L.svGuardarConReintento(enviar, reautenticar);
  assert.equal(pidioLogin, 1, 'pidió iniciar sesión una vez');
  assert.equal(enviados.length, 2);
  assert.equal(enviados[0], enviados[1], 'reintenta con lo mismo que estaba lleno');
  assert.equal(r.puntaje, 100);
  assert.equal(cuantos(asesor), 1, 'guardado una sola vez');
});

test('si cancela el inicio de sesión, no se guarda y el error 401 sube (el formulario y el borrador quedan)', async () => {
  const u = await usuarioCalidad();
  const asesor = 'Asesor Inventado CAL1 B';
  const token = vencido(u.token);
  const enviar = async () => { const r = await request(app).post('/api/monitoreos').set(auth(token)).send({ campana: 'ORLANT', asesor, fecha: MES + '-01', answers: RESP }); const e = new Error(r.body.error); e.status = r.status; throw e; };
  await assert.rejects(L.svGuardarConReintento(enviar, async () => false), (e) => e.status === 401);
  assert.equal(cuantos(asesor), 0);
  // Otro error (no 401) no pide iniciar sesión.
  let pidio = false;
  await assert.rejects(L.svGuardarConReintento(async () => { const e = new Error('x'); e.status = 400; throw e; }, async () => { pidio = true; return true; }), (e) => e.status === 400);
  assert.equal(pidio, false);
});

test('POST /auth/renovar: token válido → uno nuevo que sirve (el viejo queda revocado); vencido → 401', async () => {
  const u = await usuarioCalidad();
  const r = await request(app).post('/api/auth/renovar').set(auth(u.token));
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.ok(r.body.token && r.body.token !== u.token);
  assert.ok(L.svTokenExp(r.body.token) > Math.floor(Date.now() / 1000));
  const nuevo = await request(app).get('/api/calidad/plantillas').set(auth(r.body.token));
  assert.equal(nuevo.status, 200);
  const viejo = await request(app).post('/api/auth/renovar').set(auth(u.token));
  assert.equal(viejo.status, 401, 'el token viejo ya no renueva');
  const v = await request(app).post('/api/auth/renovar').set(auth(vencido(u.token)));
  assert.equal(v.status, 401, 'vencido no se renueva: hay que iniciar sesión');
  const admin = await tokenFor('admin', MASTER_PASSWORD);
  const ra = await request(app).post('/api/auth/renovar').set(auth(admin));
  assert.equal(ra.status, 200);
  assert.equal(jwt.decode(ra.body.token).isMasterAdmin, true);
});

test('lógica: renovar solo si vence pronto y hubo actividad; clave y vencimiento del borrador', () => {
  const ahora = Date.now();
  const exp = (min) => Math.floor((ahora + min * 60000) / 1000);
  assert.equal(L.svDebeRenovar(exp(10), ahora, ahora - 60000), true, 'vence en 10 min y hubo actividad');
  assert.equal(L.svDebeRenovar(exp(60), ahora, ahora), false, 'falta mucho');
  assert.equal(L.svDebeRenovar(exp(10), ahora, ahora - 3600000), false, 'sin actividad');
  assert.equal(L.svDebeRenovar(exp(-1), ahora, ahora), false, 'ya vencido: no se puede renovar');
  assert.equal(L.svTokenExp('no.es.jwt'), null);
  assert.equal(L.svClaveBorrador('u7', 'ORLANT', 3, null), 'cc2-borrador|u7|ORLANT|3|nuevo');
  assert.equal(L.svClaveBorrador('u7', 'ORLANT', 3, 12), 'cc2-borrador|u7|ORLANT|3|m12');
  assert.equal(L.svBorradorUtil({ guardadoEn: ahora, answers: { 1: 'SI' }, campos: {} }, ahora), true);
  assert.equal(L.svBorradorUtil({ guardadoEn: ahora, answers: {}, campos: { asesor: '' } }, ahora), false, 'vacío');
  assert.equal(L.svBorradorUtil({ guardadoEn: ahora - 8 * 86400000, answers: { 1: 'SI' } }, ahora), false, 'más de 7 días');
});
