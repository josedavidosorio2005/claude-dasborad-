// faseN22-orlant-7am-dia-anterior.test.js — Fase N22 (revisión de Edwin, 01/12/2026): el ORLANT real corre una sola vez
// al día, a las 7:00, con el día ANTERIOR completo (antes cada 2 horas con el día actual); Aurora y MOBILIZE no cambian.
// «Probar» muestra también el ID de cada skill. Wolkvox FALSO y datos INVENTADOS.
'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { db } = require('./helpers');
const auto = require('../wolkvox-auto');
const D = require('../wolkvox-destinos');
const wv = require('../wolkvox');

const ENV = { NODE_ENV: 'test', WOLKVOX_ORLANT_TOKEN: 'TOKEN-FALSO-N22-no-es-real', WOLKVOX_ORLANT_SERVIDOR: 'servidorfalson22', WOLKVOX_ORLANT_AUTO_ACTIVO: '1', WOLKVOX_ORLANT_AUTO_MODULOS: 'flujo' };
const ok = (c) => Promise.resolve({ status: 200, json: () => Promise.resolve(c) });
auto.asegurarTablas(db);

test('ORLANT real: solo a las 7:00 y con el día anterior; Aurora conserva 00:05, 7:00 y 13:00', async () => {
  const pedidos = [];
  const fetch = (url) => { const u = new URL(url); pedidos.push(u.searchParams.get('api') + ':' + u.searchParams.get('date_ini').slice(0, 8)); return ok({ code: 200, msg: '0 records were found', data: [] }); };
  const correr = async (iso) => { const p = auto.iniciar(db, { reloj: () => new Date(iso), cadaMs: 3600 * 1000, env: ENV, fetchImpl: fetch, logEvent: () => {}, dormir: async () => {} }); try { await p.tick(); } finally { p.detener(); } };
  for (const iso of ['2026-12-02T05:06:00Z', '2026-12-02T07:00:00Z', '2026-12-02T15:00:00Z', '2026-12-02T18:00:00Z', '2026-12-02T21:00:00Z']) await correr(iso);
  assert.deepEqual(pedidos, [], '00:05, 2:00, 10:00, 13:00 y 16:00: nada');
  await correr('2026-12-02T12:02:00Z');
  assert.deepEqual(pedidos, ['skill_1:20261201'], '7:00 del 02/12: el 01/12 completo');
  await correr('2026-12-02T12:40:00Z');
  assert.deepEqual(pedidos, ['skill_1:20261201'], 'la misma franja no se repite');
  assert.deepEqual(auto.estado(db, {}, 'orlant_real').horariosColombia, ['07:00']);
  assert.deepEqual(auto.estado(db, {}, 'aurora_replica').horariosColombia, ['00:05', '07:00', '13:00']);
  assert.equal(D.DESTINOS.aurora_replica.diaAnterior, undefined);
});

test('«Probar»: ID y nombre de cada skill, sin valores', () => {
  const r = wv.skillsConId({ data: [{ skill_id: '12', skill_name: 'CALL INBOUND ORLANT 3P', inbound_calls: '99' }, { skill_id: 3, skill_name: 'REGIMEN ESPECIALES' }, { skill_id: '12', skill_name: 'CALL INBOUND ORLANT 3P' }, { skill_name: 'SIN ID' }, null, { skill_id: '1' }] });
  assert.deepEqual(r, ['? · SIN ID', '3 · REGIMEN ESPECIALES', '12 · CALL INBOUND ORLANT 3P']);
  assert.ok(!JSON.stringify(r).includes('99'));
});
