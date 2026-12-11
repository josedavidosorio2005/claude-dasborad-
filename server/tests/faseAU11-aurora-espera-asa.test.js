// faseAU11-aurora-espera-asa.test.js — Fase AU11 (usuario, 30/11/2026): en la réplica «CLINICA AURORA PRUEBAS API» la
// espera del Flujo de llamadas es el ASA de skill_1 sin decimales (truncado), como la Aurora real (114 de 114 días
// iguales en jul–nov). La migración completa los meses ya cargados. Nunca la Aurora real ni otra campaña.
// Wolkvox FALSO, token y datos INVENTADOS.
'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { db } = require('./helpers');
// Retiro del 04/12/2026: la réplica quedó oculta para todos (`activo = 0` en su fila del registro). Esta prueba es de
// su panel: la vuelve a mostrar con ese único valor, como lo haría la migración que la devuelva.
require('./helpers').db.prepare("UPDATE clientes_registro SET activo = 1 WHERE nombre = 'CLINICA AURORA PRUEBAS API'").run();
const auto = require('../wolkvox-auto');
const D = require('../wolkvox-destinos');
const dbMod = require('../db');

const R = 'CLINICA AURORA PRUEBAS API';
const AU = 'CLINICA AURORA';
const SK = 'LINEA DE ENTRADA';
const ENV = { NODE_ENV: 'test', WOLKVOX_AURORA_TOKEN: 'TOKEN-FALSO-AU11-no-es-real', WOLKVOX_AURORA_SERVIDOR: 'servidorfalsoau11', WOLKVOX_AURORA_AUTO_ACTIVO: '1', WOLKVOX_AURORA_AUTO_MODULOS: 'flujo' };
const ok = (cuerpo) => Promise.resolve({ status: 200, json: () => Promise.resolve(cuerpo) });
const fila = (campana, fecha) => db.prepare('SELECT asaSegundos, waitTimeSegundos FROM calidad_nivel_servicio_diario WHERE campana = ? AND fecha = ? AND skillName = ?').get(campana, fecha, SK);

auto.asegurarTablas(db);

test('destino: solo la réplica de Aurora saca la espera del ASA', () => {
  assert.equal(D.DESTINOS.aurora_replica.esperaDesdeAsa, true);
  for (const k of Object.keys(D.DESTINOS)) if (k !== 'aurora_replica' && k !== 'orlant_replica' && k !== 'orlant_real' && k !== 'aurora_real' && !D.DESTINOS[k].sedeHlm) assert.ok(!D.DESTINOS[k].esperaDesdeAsa, k); // Fase AUR1: la Aurora real, como la réplica // Fase N12: ORLANT también
});

test('Flujo de skill_1: la espera es el ASA truncado; sin ASA no se inventa', async () => {
  const f = { n: 0 };
  f.fetch = (url) => {
    f.n++;
    const dia = new URL(url).searchParams.get('date_ini').slice(0, 8);
    const asa = dia === '20261102' ? undefined : '57.6';
    return ok({ code: 200, msg: '1 records were found', data: [Object.assign({ skill_id: '4009', skill_name: SK, inbound_calls: '10', answer_calls: '9', abandon_calls: '1', service_level_20seg: '90.0 %' }, asa ? { asa } : {})] });
  };
  // 05/11/2026 07:05 Colombia → pide del 1 al 4 de noviembre
  const p = auto.iniciar(db, { reloj: () => new Date('2026-11-05T12:05:00Z'), cadaMs: 3600 * 1000, env: ENV, fetchImpl: f.fetch, logEvent: () => {} });
  try { await p.tick(); } finally { p.detener(); }
  assert.ok(f.n >= 4, 'consultó los días');
  assert.deepEqual(fila(R, '2026-11-01'), { asaSegundos: 57.6, waitTimeSegundos: 57 });
  assert.deepEqual(fila(R, '2026-11-02'), { asaSegundos: null, waitTimeSegundos: null }, 'sin ASA, sin espera inventada');
  assert.equal(fila(AU, '2026-11-01'), undefined, 'la Aurora real no se toca');
});

test('migración: completa la espera de la réplica desde el ASA; la Aurora real y otras campañas no cambian', () => {
  const ins = db.prepare("INSERT OR REPLACE INTO calidad_nivel_servicio_diario (campana, fecha, skillName, totalLlamadas, contestadas, asaSegundos, waitTimeSegundos, createdAt) VALUES (?, ?, ?, 10, 9, ?, ?, '2026-11-30T00:00:00Z')");
  ins.run(R, '2026-07-01', SK, 30.49, null);
  ins.run(R, '2026-07-02', SK, null, null);
  ins.run(AU, '2026-07-01', SK, 30.49, 77);
  ins.run('MOBILIZE', '2026-07-01', SK, 18.14, null);
  dbMod.esperaDesdeAsaAuroraReplica();
  dbMod.esperaDesdeAsaAuroraReplica(); // idempotente
  assert.deepEqual(fila(R, '2026-07-01'), { asaSegundos: 30.49, waitTimeSegundos: 30 });
  assert.deepEqual(fila(R, '2026-07-02'), { asaSegundos: null, waitTimeSegundos: null });
  assert.deepEqual(fila(AU, '2026-07-01'), { asaSegundos: 30.49, waitTimeSegundos: 77 });
  assert.deepEqual(fila('MOBILIZE', '2026-07-01'), { asaSegundos: 18.14, waitTimeSegundos: null });
});

// ── Diagnóstico del AHT con cdr_1 (autorización escrita del usuario, 30/11/2026): en memoria, sin guardar ──
const M = require('../wolkvox-modulos');
const { app, request, tokenFor, MASTER_PASSWORD } = require('./helpers');
const TEL = '3001112233', CLIENTE = 'PACIENTE INVENTADO AU11';
function cdrFalso() {
  const f = { urls: [] };
  f.fetch = (url) => {
    f.urls.push(url);
    const u = new URL(url);
    const ini = u.searchParams.get('date_ini').slice(0, 8);
    const c = (x) => Object.assign({ agent_name: 'AGENTE INVENTADO', skill_name: SK, type_interaction: 'inbound', time_seg: '100', date: '2026-10-01 08:00:00', telephone: TEL, customer_id: CLIENTE }, x);
    if (ini !== '20261001') return ok({ code: 200, msg: '0 records were found', data: [] });
    return ok({ code: 200, msg: '6 records were found', data: [
      c(), c({ time_seg: '200' }), c({ date: '2026-10-02 09:00:00', time_seg: '61' }),
      c({ type_interaction: 'outbound_ma', time_seg: '999' }), c({ agent_name: '', time_seg: '999' }), c({ skill_name: 'AREA PATOLOGIA', time_seg: '999' }),
    ] });
  };
  return f;
}

test('diagnóstico AHT: promedio de time_seg por día solo de entrada contestadas de la skill del Flujo; 5 s entre consultas; nada se guarda', async () => {
  const antes = ['tipificaciones', 'calidad_nivel_servicio_diario'].map((t) => db.prepare('SELECT COUNT(*) n FROM ' + t).get().n);
  const pausas = [];
  const f = cdrFalso();
  const r = await M.diagnosticoAhtCdr({ db, env: ENV, ahora: new Date('2026-11-30T20:00:00Z'), mes: '2026-10', destino: 'aurora_replica', fetchImpl: f.fetch, dormir: async (ms) => { pausas.push(ms); } });
  assert.equal(r.consultas, 5, '31 días en tramos de 7');
  assert.deepEqual(pausas, [5000, 5000, 5000, 5000]);
  assert.deepEqual(r.porDia, [{ dia: '2026-10-01', llamadas: 2, promedioSeg: 150 }, { dia: '2026-10-02', llamadas: 1, promedioSeg: 61 }]);
  assert.equal(r.fuera, 3);
  assert.equal(r.promedioMesSeg, 120);
  assert.ok(!JSON.stringify(r).includes(TEL) && !JSON.stringify(r).includes(CLIENTE), 'sin datos sensibles');
  assert.deepEqual(['tipificaciones', 'calidad_nivel_servicio_diario'].map((t) => db.prepare('SELECT COUNT(*) n FROM ' + t).get().n), antes, 'no guarda nada');
  await assert.rejects(M.diagnosticoAhtCdr({ db, env: ENV, ahora: new Date('2026-11-30T20:00:00Z'), mes: '2026-10', destino: 'orlant_replica', fetchImpl: f.fetch }), /solo es para la réplica de Aurora/);
});

test('ruta diagnóstico AHT: solo el administrador y solo la réplica de Aurora', async () => {
  const admin = await tokenFor('admin', MASTER_PASSWORD);
  Object.assign(process.env, { WOLKVOX_AURORA_TOKEN: ENV.WOLKVOX_AURORA_TOKEN, WOLKVOX_AURORA_SERVIDOR: ENV.WOLKVOX_AURORA_SERVIDOR });
  const f = cdrFalso();
  app.locals.wolkvoxFetch = f.fetch;
  app.locals.wolkvoxDormir = async () => {};
  try {
    const malo = await request(app).post('/api/wolkvox/diagnostico-aht').set({ Authorization: 'Bearer ' + admin }).send({ campana: AU, mes: '2026-10' });
    // Fase AUR1: la Aurora real ya tiene conexión (antes 404), pero el diagnóstico del AHT sigue siendo solo de la réplica.
    assert.equal(malo.status, 400, 'la Aurora real no tiene el diagnóstico del AHT');
    assert.match(malo.body.error, /solo es para la réplica de Aurora/);
    const r = await request(app).post('/api/wolkvox/diagnostico-aht').set({ Authorization: 'Bearer ' + admin }).send({ campana: R, mes: '2026-10' });
    assert.equal(r.status, 200, JSON.stringify(r.body));
    assert.equal(r.body.llamadas, 3);
    const otra = await request(app).post('/api/wolkvox/diagnostico-aht').set({ Authorization: 'Bearer ' + admin }).send({ campana: R, mes: '2026-10' });
    assert.equal(otra.status, 429, 'una vez cada 2 min');
  } finally {
    delete app.locals.wolkvoxFetch; delete app.locals.wolkvoxDormir;
    delete process.env.WOLKVOX_AURORA_TOKEN; delete process.env.WOLKVOX_AURORA_SERVIDOR;
  }
});
