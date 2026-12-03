// faseOC1-orlant-ocupacion.test.js — Fase OC1 (Edwin, 02/12/2026; autorizado por escrito por el usuario): ocupación de
// llamadas de ORLANT desde Wolkvox agent_1 («Agentes › 1. Agente tiempo por estado»), un día por consulta, 5 s entre
// consultas, al primer error se para; botón «Ocupación» en Tráfico de llamadas y recuadro «Promedio ocupación
// llamadas». Wolkvox FALSO y datos INVENTADOS.
'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { request, app, db, tokenFor, MASTER_PASSWORD } = require('./helpers');
const OC = require('../ocupacion');
const M = require('../wolkvox-modulos');
const D = require('../wolkvox-destinos');
const L = require('../../public/js/trafico-logic.js');
const auto = require('../wolkvox-auto');

const ENV = { NODE_ENV: 'test', WOLKVOX_ORLANT_TOKEN: 'TOKEN-FALSO-OC1-no-es-real', WOLKVOX_ORLANT_SERVIDOR: 'servidorfalsooc1', WOLKVOX_ORLANT_AUTO_ACTIVO: '1', WOLKVOX_ORLANT_AUTO_MODULOS: 'ocupacion' };
const fila = (nombre, occ, extra) => Object.assign({ agent_id: '7' + nombre.length, agent_name: nombre, agent_dni: '1000000' + nombre.length, occupancy: occ, login_time: '08:00:00', ready_time: '01:00:00' }, extra || {});
auto.asegurarTablas(db);

test('OC1: agent_1 → % de ocupación por asesor, sin la cédula; acepta «85.3 %», 85.3 y fracción', () => {
  const a = OC.filasDeAgent1([fila('ASESORA UNO', '85.3 %'), fila('ASESOR DOS', '70,5 %'), fila('', '50 %'), fila('ASESORA TRES', 'x')]);
  assert.deepEqual(a.filas.map((f) => [f.agente, f.ocupacion, f.loginSeg]), [['ASESORA UNO', 85.3, 28800], ['ASESOR DOS', 70.5, 28800]]);
  assert.equal(a.sinDato, 2);
  assert.ok(!JSON.stringify(a).includes('1000000'), 'nunca la cédula');
  assert.deepEqual(OC.filasDeAgent1([fila('A', 0.853), fila('B', 0.5)]).filas.map((f) => f.ocupacion), [85.3, 50]);
  assert.deepEqual(OC.filasDeAgent1([fila('A', 85.3), fila('B', 0.5)]).filas.map((f) => f.ocupacion), [85.3, 0.5]);
  assert.ok(OC.filasDeAgent1([{ agent_name: 'A' }]).error, 'sin la columna occupancy es error');
});

test('OC1: el módulo pide un día por consulta (agent_1), 5 s entre días, y guarda por día con respaldo', async () => {
  const pedidos = []; const esperas = [];
  const fetch = (url) => {
    const u = new URL(url); pedidos.push([u.searchParams.get('api'), u.searchParams.get('date_ini').slice(0, 8), u.searchParams.get('date_end').slice(0, 8)]);
    return Promise.resolve({ status: 200, json: () => Promise.resolve({ code: 200, msg: '2 records were found', data: [fila('ASESORA UNO', '80 %'), fila('ASESOR DOS', '60 %')] }) });
  };
  const r = await M.correrModulo('ocupacion', { db, env: ENV, ahora: new Date('2026-12-02T15:00:00Z'), mes: '2026-11', desde: '2026-11-03', hasta: '2026-11-05', fetchImpl: fetch, logEvent: () => {}, destino: 'orlant_real', franja: 'prueba oc1', dormir: async (ms) => { esperas.push(ms); } });
  assert.equal(r.estado, 'ok', r.detalle);
  assert.deepEqual(pedidos, [['agent_1', '20261103', '20261103'], ['agent_1', '20261104', '20261104'], ['agent_1', '20261105', '20261105']]);
  assert.deepEqual(esperas, [5000, 5000]);
  assert.equal(db.prepare("SELECT COUNT(*) n FROM wolkvox_ocupacion WHERE campana = 'ORLANT' AND fecha BETWEEN '2026-11-03' AND '2026-11-05'").get().n, 6);
  // Repetir el día reemplaza (no duplica) y deja respaldo.
  await M.correrModulo('ocupacion', { db, env: ENV, ahora: new Date('2026-12-02T15:00:00Z'), mes: '2026-11', desde: '2026-11-03', hasta: '2026-11-03', fetchImpl: fetch, logEvent: () => {}, destino: 'orlant_real', franja: 'prueba oc1 b', dormir: async () => {} });
  assert.equal(db.prepare("SELECT COUNT(*) n FROM wolkvox_ocupacion WHERE campana = 'ORLANT' AND fecha = '2026-11-03'").get().n, 2);
  assert.ok(db.prepare("SELECT COUNT(*) n FROM wolkvox_ocupacion_respaldo WHERE fecha = '2026-11-03'").get().n >= 2);
});

test('OC1: al primer 403 se para (sin reintentos ni más días)', async () => {
  const pedidos = [];
  const fetch = (url) => { pedidos.push(new URL(url).searchParams.get('date_ini').slice(0, 8)); return Promise.resolve({ status: 403, json: () => Promise.resolve({}) }); };
  const r = await M.correrModulo('ocupacion', { db, env: ENV, ahora: new Date('2026-12-02T15:00:00Z'), mes: '2026-10', desde: '2026-10-01', hasta: '2026-10-05', fetchImpl: fetch, logEvent: () => {}, destino: 'orlant_real', franja: 'prueba oc1 403', dormir: async () => {} });
  assert.equal(pedidos.length, 1);
  assert.equal(r.estado, 'error');
});

test('OC1: solo el ORLANT real tiene el módulo; las réplicas y MOBILIZE no', () => {
  assert.ok(D.moduloPermitido(D.DESTINOS.orlant_real, 'ocupacion'));
  for (const k of ['real', 'orlant_replica', 'aurora_replica']) assert.ok(!D.moduloPermitido(D.DESTINOS[k], 'ocupacion'), k);
  assert.throws(() => OC.cargarDia(db, { campana: 'MOBILIZE', fecha: '2026-11-03', filas: [] }));
});

test('OC1: GET /calidad/ocupacion devuelve la serie (con sesión) y otra campaña nada', async () => {
  const t = await tokenFor('admin', MASTER_PASSWORD);
  const r = await request(app).get('/api/calidad/ocupacion?campana=ORLANT').set('Authorization', 'Bearer ' + t);
  assert.equal(r.status, 200);
  assert.ok(r.body.some((f) => f.agente === 'ASESORA UNO' && f.ocupacion === 80));
  assert.ok(!JSON.stringify(r.body).includes('1000000'));
  assert.equal((await request(app).get('/api/calidad/ocupacion?campana=ORLANT')).status, 401);
  assert.deepEqual((await request(app).get('/api/calidad/ocupacion?campana=MOBILIZE').set('Authorization', 'Bearer ' + t)).body, []);
});

test('OC1: promedio simple por período y por asesor, respetando desde/hasta y meses', () => {
  const f = [{ fecha: '2026-11-03', agente: 'B', ocupacion: 80 }, { fecha: '2026-11-04', agente: 'A', ocupacion: 60 }, { fecha: '2026-10-03', agente: 'A', ocupacion: 40 }];
  const a = L.ocupacionAgregar(f, { granularidad: 'mes' });
  assert.deepEqual(a.serie, [{ periodo: '2026-10', promedio: 40, n: 1 }, { periodo: '2026-11', promedio: 70, n: 2 }]);
  assert.equal(a.promedio, 60);
  assert.deepEqual(L.ocupacionAgregar(f, { meses: ['2026-11'], granularidad: 'dia' }).porAsesor, [{ agente: 'A', dias: 1, promedio: 60 }, { agente: 'B', dias: 1, promedio: 80 }]);
  assert.equal(L.ocupacionAgregar(f, { desde: '2026-11-04', hasta: '2026-11-30' }).promedio, 60);
  assert.equal(L.ocupacionAgregar([], {}).promedio, null);
});

test('OC1: pantalla: «Ocupación» después de «Flujo de Llamadas» (solo ORLANT) y recuadro al final de las tarjetas', () => {
  const T = fs.readFileSync(path.join(__dirname, '..', '..', 'public', 'js', 'trafico.js'), 'utf8');
  assert.ok(T.includes("var TRAFICO_CAMPANAS_OCUPACION = ['ORLANT'];"));
  assert.ok(T.includes("l.splice(k + 1, 0, { key: 'ocupacion', label: 'Ocupación' });"), 'justo después de resumen');
  assert.ok(T.includes('Promedio ocupación llamadas'));
  assert.ok(T.includes("kpisEl.insertAdjacentHTML('beforeend'"), 'después de las tarjetas que ya están');
  assert.ok(T.includes("meses: mesesTarj || []") && T.includes("meses: _gdMeses().slice()"), 'respeta el filtro de meses (OC6: en la sub-pestaña, solo ese filtro)');
});
