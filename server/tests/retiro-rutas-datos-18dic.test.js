'use strict';
// retiro-rutas-datos-18dic.test.js — auditoría del 18/12/2026 (#11, pedido del usuario): la réplica retirada «CLINICA AURORA
// PRUEBAS API» (`activo = 0`) ya no sale en ninguna lista ni abre su tablero, pero sus rutas de datos respondían al
// administrador si escribía su nombre a mano. Ahora las funciones de acceso (campaignAccess, canEvaluateCampaign,
// canVerCalidadEncuestas, canManageMonitoreos, canLoadCampaign) la niegan a todos. No se borra nada; con `activo = 1`
// vuelve a abrir. La Aurora real no cambia. Datos INVENTADOS.
const { test, after } = require('node:test');
const assert = require('node:assert/strict');
const { app, db, request, cleanup, tokenFor, MASTER_PASSWORD } = require('./helpers');
const auth = require('../auth');

after(cleanup);
const R = 'CLINICA AURORA PRUEBAS API', AU = 'CLINICA AURORA';
const H = (t) => ({ Authorization: 'Bearer ' + t });
const RUTAS = ['/api/monitoreos', '/api/monitoreos/total', '/api/calidad/trafico/whatsapp', '/api/calidad/codificaciones', '/api/metas/cumplimiento', '/api/calidad/meta-nota'];
const activo = (v) => db.prepare('UPDATE clientes_registro SET activo = ? WHERE nombre = ?').run(v, R);
const contarFilas = () => db.prepare('SELECT COUNT(*) n FROM monitoreos WHERE campana = ?').get(R).n;

test('la réplica retirada: el administrador ya no lee sus datos por ninguna ruta (403); la Aurora real responde 200', async () => {
  assert.equal(db.prepare('SELECT activo FROM clientes_registro WHERE nombre = ?').get(R).activo, 0, 'retirada por la migración del 04/12');
  db.prepare("INSERT INTO monitoreos (campana, asesor, fecha, mes, puntaje, evaluador, answers, createdAt) VALUES (?, 'Asesora Inventada', '2031-03-01', '2031-03', 90, 'Evaluador Inventado', '{}', '2031-03-01 10:00:00')").run(R);
  const admin = await tokenFor('admin', MASTER_PASSWORD);
  for (const ruta of RUTAS) {
    const r = await request(app).get(ruta).query({ campana: R }).set(H(admin));
    assert.equal(r.status, 403, ruta + ' ' + JSON.stringify(r.body));
    const ok = await request(app).get(ruta).query({ campana: AU }).set(H(admin));
    assert.equal(ok.status, 200, ruta + ' (Aurora real) ' + JSON.stringify(ok.body));
  }
  const actor = { isMasterAdmin: true, rol: 'ADMIN', perms: {} };
  for (const f of ['campaignAccess', 'canEvaluateCampaign', 'canVerCalidadEncuestas', 'canManageMonitoreos', 'canLoadCampaign']) {
    assert.equal(auth[f](actor, R), false, f + ' en la retirada');
    assert.equal(auth[f](actor, AU), true, f + ' en la Aurora real');
  }
});

test('tampoco se escribe en ella; y no se borró nada', async () => {
  const admin = await tokenFor('admin', MASTER_PASSWORD);
  const antes = contarFilas();
  const r = await request(app).post('/api/monitoreos').set(H(admin)).send({ campana: R, asesor: 'Asesora Inventada', fecha: '2031-03-02', puntaje: 80, items: {} });
  assert.ok([400, 403].includes(r.status), String(r.status));
  assert.equal(contarFilas(), antes, 'sus monitoreos siguen ahí, sin uno nuevo');
  assert.ok(antes >= 1);
});

test('con activo = 1 vuelve a abrir (un solo valor), como dice el retiro del 04/12', async () => {
  const admin = await tokenFor('admin', MASTER_PASSWORD);
  activo(1);
  try {
    const r = await request(app).get('/api/monitoreos').query({ campana: R }).set(H(admin));
    assert.equal(r.status, 200);
  } finally { activo(0); }
});
