// faseAU7-aurora-aht-espera.test.js — Fase AU7 (AU7-autorización, escrita del usuario, 30/11/2026): la réplica
// «CLINICA AURORA PRUEBAS API» usa skill_7 (módulo flujo_hora, una consulta al mes) SOLO para el AHT y el tiempo de
// espera del Flujo de llamadas: solo las skills del Flujo de Edwin y SIN escribir la tabla de flujo por hora.
// El Aurora real sigue excluido. Wolkvox FALSO, token y datos INVENTADOS.
'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { db } = require('./helpers');
const M = require('../wolkvox-modulos');
const D = require('../wolkvox-destinos');
const auto = require('../wolkvox-auto');

const R = 'CLINICA AURORA PRUEBAS API';
const AU = 'CLINICA AURORA';
const SK = 'LINEA DE ENTRADA';
const ENV = { NODE_ENV: 'test', WOLKVOX_AURORA_TOKEN: 'TOKEN-FALSO-AU7-no-es-real', WOLKVOX_AURORA_SERVIDOR: 'servidorfalsoau7' };
const ok = (cuerpo) => Promise.resolve({ status: 200, json: () => Promise.resolve(cuerpo) });
const fila = (date, hour, skill, inb, ans, ab, extra) => ({ date, hour, skill_id: '5', skill_name: skill, inbound_calls: String(inb), answer_calls: String(ans), abandon_calls: String(ab), wait_time: '0:0:10', aht: '0:3:0', service_level_20seg: '90 %', ...extra });

function falso(filas) {
  const f = { apis: [], urls: [] };
  f.fetch = (url) => {
    const u = new URL(url);
    f.apis.push(u.searchParams.get('api')); f.urls.push(url);
    return ok({ code: 200, msg: filas.length + ' records were found', data: filas });
  };
  return f;
}
const correr = (f, mes, destino) => M.correrModulo('flujo_hora', { db, env: ENV, ahora: new Date('2026-11-30T20:00:00Z'), mes, fetchImpl: f.fetch, logEvent: () => {}, destino: destino || 'aurora_replica' });
function flujo(campana, fecha, skill) {
  db.prepare("INSERT OR REPLACE INTO calidad_nivel_servicio_diario (campana, fecha, skillName, totalLlamadas, contestadas, createdAt) VALUES (?, ?, ?, 40, 38, '2026-11-30T00:00:00Z')").run(campana, fecha, skill);
}
const ahtDe = (campana, fecha, skill) => db.prepare('SELECT ahtSegundos, waitTimeSegundos FROM calidad_nivel_servicio_diario WHERE campana = ? AND fecha = ? AND skillName = ?').get(campana, fecha, skill);

auto.asegurarTablas(db);

test('destino: flujo_hora permitido solo en la réplica de Aurora y solo para AHT/espera; nunca el Aurora real', () => {
  const d = D.DESTINOS.aurora_replica;
  assert.equal(D.moduloPermitido(d, 'flujo_hora'), true);
  assert.equal(d.flujoHoraSoloAht, true);
  assert.equal(D.destinoInterno(AU), null, 'el Aurora real no es destino');
  for (const k of ['real', 'orlant_replica']) assert.ok(!D.DESTINOS[k].flujoHoraSoloAht, k + ' sigue con el flujo por hora completo');
});

test('septiembre: 1 consulta; AHT y espera ponderados solo de la skill del Flujo; sin tabla de flujo por hora', async () => {
  flujo(R, '2026-09-03', SK);
  flujo(R, '2026-09-04', SK);
  const f = falso([
    fila('20260903', 8, SK, 4, 3, 1, { aht: '0:2:0', wait_time: '0:0:20' }),
    fila('20260903', 9, SK, 1, 1, 0, { aht: '0:6:0', wait_time: '0:0:5' }),
    fila('20260904', 10, SK, 2, 2, 0, { aht: '0:4:0', wait_time: '0:0:30' }),
    fila('20260903', 8, 'LINEA INTERNA INVENTADA', 50, 50, 0, { aht: '0:59:0', wait_time: '0:9:0' }),
  ]);
  const r = await correr(f, '2026-09');
  assert.equal(r.estado, 'ok', r.detalle);
  assert.equal(r.consultas, 1, 'una consulta al mes');
  assert.deepEqual(f.apis, ['skill_7']);
  assert.deepEqual(ahtDe(R, '2026-09-03', SK), { ahtSegundos: 180, waitTimeSegundos: 17 }); // (120·3+360·1)/4; (20·4+5·1)/5
  assert.deepEqual(ahtDe(R, '2026-09-04', SK), { ahtSegundos: 240, waitTimeSegundos: 30 });
  assert.equal(db.prepare('SELECT COUNT(*) n FROM flujo_hora WHERE campana = ?').get(R).n, 0, 'no escribe flujo por hora');
  assert.match(r.detalle, /2026-09: 3 filas día-hora de la skill del Flujo \(1 de otras skills fuera\), AHT\/espera en 2 filas del Flujo, sin flujo por hora, con respaldo/);
});

test('solo otras skills: sin cambios; nunca toca el Flujo del Aurora real', async () => {
  flujo(AU, '2026-10-05', SK);
  flujo(R, '2026-10-05', SK);
  const f = falso([fila('20261005', 8, 'OTRA SKILL INVENTADA', 5, 5, 0)]);
  const r = await correr(f, '2026-10');
  assert.equal(r.estado, 'ok', r.detalle);
  assert.match(r.detalle, /1 filas de otras skills fuera; ninguna del Flujo, sin cambios/);
  assert.deepEqual(ahtDe(R, '2026-10-05', SK), { ahtSegundos: null, waitTimeSegundos: null });
  const f2 = falso([fila('20261005', 8, SK, 5, 5, 0, { aht: '0:1:0', wait_time: '0:0:2' })]);
  const r2 = await correr(f2, '2026-10');
  assert.equal(r2.estado, 'ok', r2.detalle);
  assert.deepEqual(ahtDe(R, '2026-10-05', SK), { ahtSegundos: 60, waitTimeSegundos: 2 });
  assert.deepEqual(ahtDe(AU, '2026-10-05', SK), { ahtSegundos: null, waitTimeSegundos: null }, 'el Aurora real no cambia');
});

test('una fila fuera del mes pedido: error y sin cambios', async () => {
  const antes = ahtDe(R, '2026-09-03', SK);
  const f = falso([fila('20260903', 8, SK, 1, 1, 0, { aht: '0:9:0' }), fila('20261001', 8, SK, 1, 1, 0)]);
  const r = await correr(f, '2026-09');
  assert.equal(r.estado, 'error');
  assert.match(r.detalle, /1 filas fuera del rango pedido, sin cambios/);
  assert.deepEqual(ahtDe(R, '2026-09-03', SK), antes);
});
