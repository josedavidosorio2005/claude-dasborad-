// faseOC2-ocupacion-conectados.test.js — Fase OC2 (OK del usuario, 02/12/2026): la ocupación de ORLANT cuenta solo los
// días en que el asesor estuvo conectado (tiempo de conexión > 0) y nunca la cuenta «Pruebas»; y un diagnóstico de UNA
// consulta de agent_1 del mes completo (sin guardar) para comparar con el informe de Wolkvox. Datos INVENTADOS.
'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { request, app, db, tokenFor, MASTER_PASSWORD } = require('./helpers');
const L = require('../../public/js/trafico-logic.js');
const OC = require('../ocupacion');

test('OC2: solo días conectados (conexión > 0) y sin «Pruebas»; sin el dato de conexión, cuenta', () => {
  const f = [
    { fecha: '2026-11-01', agente: 'A', ocupacion: 0, loginSeg: 0 }, // domingo sin conexión: no cuenta
    { fecha: '2026-11-02', agente: 'A', ocupacion: 40, loginSeg: 28800 },
    { fecha: '2026-11-03', agente: 'A', ocupacion: 20, loginSeg: 28800 },
    { fecha: '2026-11-02', agente: 'Pruebas', ocupacion: 0, loginSeg: 100 },
    { fecha: '2026-11-02', agente: ' PRUEBA ', ocupacion: 90, loginSeg: 100 },
  ];
  const a = L.ocupacionAgregar(f, { granularidad: 'mes' });
  assert.equal(a.promedio, 30, '(40 + 20) / 2; antes daba 20 con el domingo en 0');
  assert.deepEqual(a.porAsesor, [{ agente: 'A', dias: 2, promedio: 30 }]);
  assert.equal(L.ocupacionCuenta({ agente: 'Pruebas', loginSeg: 5 }), false);
  assert.equal(L.ocupacionCuenta({ agente: 'ASESORA', loginSeg: 0 }), false);
});

test('OC2: el tablero por asesor da el promedio simple, el de días conectados y el ponderado por conexión', () => {
  OC.cargarDia(db, { campana: 'ORLANT', fecha: '2026-10-05', filas: [{ agenteId: '1', agente: 'ASESORA OC2', ocupacion: 50, loginSeg: 3600 }] });
  OC.cargarDia(db, { campana: 'ORLANT', fecha: '2026-10-06', filas: [{ agenteId: '1', agente: 'ASESORA OC2', ocupacion: 20, loginSeg: 7200 }] });
  OC.cargarDia(db, { campana: 'ORLANT', fecha: '2026-10-07', filas: [{ agenteId: '1', agente: 'ASESORA OC2', ocupacion: 0, loginSeg: 0 }] });
  assert.deepEqual(OC.tableroPorAsesor(db, 'ORLANT', '2026-10')['ASESORA OC2'], { dias: 3, diasConectado: 2, simple: 23.3, conectado: 35, ponderado: 30, tablero: 30 }); // Fase OC3: el tablero pondera
});

test('OC2: diagnóstico = UNA consulta de agent_1 del mes completo, sin guardar y sin la cédula; solo el ORLANT real', async () => {
  const pedidos = [];
  Object.assign(process.env, { WOLKVOX_ORLANT_TOKEN: 'TOKEN-FALSO-OC2-no-es-real', WOLKVOX_ORLANT_SERVIDOR: 'servidorfalsooc2' });
  app.locals.wolkvoxFetch = (url) => { const u = new URL(url); pedidos.push([u.searchParams.get('api'), u.searchParams.get('date_ini').slice(0, 8), u.searchParams.get('date_end').slice(0, 8)]); return Promise.resolve({ status: 200, json: () => Promise.resolve({ code: 200, msg: '1 records were found', data: [{ agent_name: 'ASESORA OC2', agent_dni: '1000000777', occupancy: '31.5 %', login_time: '03:00:00', inbound_time: '00:45:00', acw_time: '00:10:00' }] }) }); };
  try {
    const admin = await tokenFor('admin', MASTER_PASSWORD);
    const antes = db.prepare('SELECT COUNT(*) n FROM wolkvox_ocupacion').get().n;
    const r = await request(app).post('/api/wolkvox/diagnostico-ocupacion').set({ Authorization: 'Bearer ' + admin }).send({ campana: 'ORLANT', mes: '2026-10' });
    assert.equal(r.status, 200, JSON.stringify(r.body));
    assert.deepEqual(pedidos, [['agent_1', '20261001', '20261031']]);
    const a = r.body.asesores[0];
    assert.deepEqual([a.agente, a.occupancy, a.loginSeg, a.inboundSeg, a.acwSeg], ['ASESORA OC2', 31.5, 10800, 2700, 600]);
    assert.equal(a.tablero.ponderado, 30);
    assert.ok(!JSON.stringify(r.body).includes('1000000777'), 'sin la cédula');
    assert.equal(db.prepare('SELECT COUNT(*) n FROM wolkvox_ocupacion').get().n, antes, 'no guarda nada');
    assert.equal((await request(app).post('/api/wolkvox/diagnostico-ocupacion').set({ Authorization: 'Bearer ' + admin }).send({ campana: 'ORLANT', mes: '2026-10' })).status, 429, 'una vez cada 2 min');
    assert.equal((await request(app).post('/api/wolkvox/diagnostico-ocupacion').set({ Authorization: 'Bearer ' + admin }).send({ campana: 'MOBILIZE', mes: '2026-10' })).status, 400);
    assert.equal(pedidos.length, 1, 'nunca más de una consulta');
  } finally {
    delete app.locals.wolkvoxFetch; delete process.env.WOLKVOX_ORLANT_TOKEN; delete process.env.WOLKVOX_ORLANT_SERVIDOR;
  }
});
