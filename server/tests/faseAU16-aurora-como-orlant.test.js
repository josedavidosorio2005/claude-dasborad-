// faseAU16-aurora-como-orlant.test.js — Fase AU16 (usuario, 01/12/2026, por escrito): la réplica «CLINICA AURORA PRUEBAS API»
// con lo aprendido en ORLANT (N15–N20): Nivel de servicio de WhatsApp desde skill_10 (ANSWER_TIME) por cola (WHATSAPP, sin
// Confirmaciones), chat_1 ya no escribe los tiempos, festivos del CDR («Validate dates entered») saltados aunque el tramo
// sea de 7 días, y la API solo reemplaza sus skills (Flujo y tiempos). Nunca el Aurora real. Wolkvox FALSO, datos INVENTADOS.
'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { db } = require('./helpers');
const auto = require('../wolkvox-auto');
const D = require('../wolkvox-destinos');
const M = require('../wolkvox-modulos');
const ing = require('../wolkvox-ingesta');

const R = 'CLINICA AURORA PRUEBAS API';
const ENV = { NODE_ENV: 'test', WOLKVOX_AURORA_TOKEN: 'TOKEN-FALSO-AU16-no-es-real', WOLKVOX_AURORA_SERVIDOR: 'servidorfalsoau16' };
const ok = (c) => Promise.resolve({ status: 200, json: () => Promise.resolve(c) });
const AHORA = new Date('2026-11-05T15:00:00Z');
auto.asegurarTablas(db);
const tiempo = (skill, fecha, seg) => db.prepare("INSERT INTO whatsapp_tiempos (campana, skill, fecha, hora, segundos, archivoNombre, cargadoPorNombre, createdAt) VALUES (?, ?, ?, 9, ?, 'x', 'Prueba AU16', 'x')").run(R, skill, fecha, seg);

test('destino: skill_10 permitido, colas de nivel = WHATSAPP sin Confirmaciones; festivos y solo sus skills', () => {
  const a = D.DESTINOS.aurora_replica;
  assert.equal(D.moduloPermitido(a, 'whatsapp_nivel'), true);
  assert.equal(a.colaNivelWa('WhatsApp'), true);
  assert.equal(a.colaNivelWa('CONFIRMACIONES WHATSAPP'), false);
  assert.equal(a.colaNivelWa('RECORDACIONES 3 DIAS'), false);
  assert.equal(a.colaNivelWa('WHATSAPP OTRA OPERACION'), false, 'solo los skills de Edwin');
  assert.equal(a.saltarDiaValidate, true);
  assert.equal(a.soloSkillFlujo('Línea de entrada'), true);
  assert.equal(a.soloSkillFlujo('AREA PATOLOGIA'), false);
  assert.equal(D.moduloPermitido(D.DESTINOS.real, 'whatsapp_nivel'), false, 'MOBILIZE no cambia');
});

test('Nivel de servicio de WhatsApp desde skill_10: ANSWER_TIME en segundos; reemplaza solo las colas de Aurora (también lo que dejó chat_1)', async () => {
  tiempo('CONFIRMACIONES WHATSAPP', '2026-10-06', 30); // lo dejó chat_1: se va
  tiempo('WHATSAPP', '2026-10-07', 999); // se reemplaza
  tiempo('OTRA COLA MANUAL', '2026-10-07', 55); // no es de la API: intacta
  const pedidos = [];
  const fetch = (url) => {
    const u = new URL(url); pedidos.push(u.searchParams.get('api'));
    return ok({ code: 200, msg: '3 records were found', data: [
      { skill_name: 'WHATSAPP', date: '2026-10-07 09:10:00', answer_time: '00:01:30', customer_phone: '3000000016' },
      { skill_name: 'CONFIRMACIONES WHATSAPP', date: '2026-10-07 09:20:00', answer_time: '20' },
      { skill_name: 'LINEA DE ENTRADA', date: '2026-10-07 09:30:00', answer_time: '12' },
    ] });
  };
  const r = await M.correrModulo('whatsapp_nivel', { db, env: ENV, ahora: AHORA, mes: '2026-10', fetchImpl: fetch, logEvent: () => {}, destino: 'aurora_replica', franja: 'prueba au16 nivel', dormir: async () => {} });
  assert.equal(r.estado, 'ok', r.detalle);
  assert.deepEqual(pedidos, ['skill_10'], 'una consulta, sin skill_7');
  const t = db.prepare("SELECT skill, segundos FROM whatsapp_tiempos WHERE campana = ? AND substr(fecha,1,7) = '2026-10' ORDER BY skill").all(R).map((x) => [x.skill, x.segundos]);
  assert.deepEqual(t, [['OTRA COLA MANUAL', 55], ['WHATSAPP', 90]]);
  assert.ok(!JSON.stringify(db.prepare('SELECT * FROM whatsapp_tiempos WHERE campana = ?').all(R)).includes('3000000016'));
  assert.equal(db.prepare("SELECT COUNT(*) n FROM whatsapp_tiempos WHERE campana = 'CLINICA AURORA'").get().n, 0, 'nunca el Aurora real');
});

test('CDR por tramos de 7 días: un 404 «Validate dates entered» parte el tramo en días y salta solo el festivo; otro error para', async () => {
  const festivo = '2026-10-12';
  const pedidos = [];
  const fetch = (url) => {
    const u = new URL(url); const ini = u.searchParams.get('date_ini').slice(0, 8), fin = u.searchParams.get('date_end').slice(0, 8);
    pedidos.push(ini + '-' + fin);
    const a = ini.slice(0, 4) + '-' + ini.slice(4, 6) + '-' + ini.slice(6, 8), b = fin.slice(0, 4) + '-' + fin.slice(4, 6) + '-' + fin.slice(6, 8);
    if (a <= festivo && festivo <= b) return Promise.resolve({ status: 404, json: () => Promise.resolve({ code: 404, msg: 'Validate dates entered' }) });
    return ok({ code: 200, msg: '0 records were found', data: [] });
  };
  const notas = [];
  const r = await M.correrModulo('cdr', { db, env: ENV, ahora: AHORA, mes: '2026-10', fetchImpl: fetch, logEvent: (a, b, c, d) => notas.push(d), destino: 'aurora_replica', franja: 'prueba au16 cdr', dormir: async () => {} });
  assert.equal(r.estado, 'ok', r.detalle);
  assert.match(r.detalle, /día 12 saltados \(Wolkvox: «Validate dates entered»\)/);
  assert.ok(notas.some((x) => /saltados/.test(x)), 'queda en el Historial');
  const unDia = pedidos.filter((p) => p.slice(0, 8) === p.slice(9));
  assert.ok(unDia.includes('20261012-20261012'), 'el festivo se pidió solo');
  assert.ok(unDia.length >= 2 && unDia.length <= 7, 'solo el tramo del festivo se parte: ' + pedidos.join(','));
  // Otro 404 (mensaje distinto): para.
  const otro = () => Promise.resolve({ status: 404, json: () => Promise.resolve({ code: 404, msg: 'Otra cosa' }) });
  const r2 = await M.correrModulo('cdr', { db, env: ENV, ahora: AHORA, mes: '2026-09', fetchImpl: otro, logEvent: () => {}, destino: 'aurora_replica', franja: 'prueba au16 cdr b', dormir: async () => {} });
  assert.equal(r2.estado, 'error');
});

test('chat_1 sigue con el Tráfico de WhatsApp pero ya no escribe los tiempos (los da skill_10)', async () => {
  const fetch = (url) => {
    const api = new URL(url).searchParams.get('api');
    if (api === 'skill_1') return ok({ code: 200, msg: '2 records were found', data: [
      { skill_id: '4009', skill_name: 'LINEA DE ENTRADA', inbound_calls: '10', answer_calls: '9', abandon_calls: '1', service_level_20seg: '90.0 %' },
      { skill_id: '50', skill_name: 'WHATSAPP', inbound_calls: '3', answer_calls: '3', abandon_calls: '0' }] });
    if (api === 'chat_1') return ok({ code: 200, msg: '1 records were found', data: [
      { conn_id: 'c1', channel: 'whatsapp', date: '2026-11-03 08:00:00', date_close: '2026-11-03 08:30:00', agent_id: '1', agent_name: 'AGENTE INVENTADO AU16', skill_id: '50', first_response_time: '30', cod_act: '7', description_cod_act: 'X', customer_phone: '3000000017' }] });
    return ok({ code: 200, msg: '0 records were found', data: [] });
  };
  const env = Object.assign({}, ENV, { WOLKVOX_AURORA_AUTO_ACTIVO: '1', WOLKVOX_AURORA_AUTO_MODULOS: 'flujo,whatsapp' });
  const p = auto.iniciar(db, { reloj: () => new Date('2026-11-06T12:05:00Z'), cadaMs: 3600 * 1000, env, fetchImpl: fetch, logEvent: () => {}, dormir: async () => {} });
  try { await p.tick(); } finally { p.detener(); }
  assert.ok(db.prepare("SELECT COUNT(*) n FROM trafico_whatsapp WHERE campana = ? AND substr(fechaInicio,1,7) = '2026-11'").get(R).n > 0, 'el tráfico sí');
  assert.equal(db.prepare("SELECT COUNT(*) n FROM whatsapp_tiempos WHERE campana = ? AND substr(fecha,1,7) = '2026-11'").get(R).n, 0, 'los tiempos no');
});

test('Flujo: la API solo reemplaza la skill de Aurora (LINEA DE ENTRADA); otra fila del mes queda', () => {
  const d = '2026-10-20';
  db.prepare("INSERT INTO calidad_nivel_servicio_diario (campana, fecha, skillName, totalLlamadas, contestadas, createdAt) VALUES (?, ?, 'OTRA LINEA MANUAL', 4, 4, 'x')").run(R, d);
  db.prepare("INSERT INTO calidad_nivel_servicio_diario (campana, fecha, skillName, totalLlamadas, contestadas, createdAt) VALUES (?, ?, 'LINEA DE ENTRADA', 1, 1, 'x')").run(R, d);
  ing.reemplazarMesFlujo(db, { mes: '2026-10', campana: R, cargadoPorNombre: 'Prueba AU16', archivoNombre: 'API', filas: [{ fecha: d, skillName: 'LINEA DE ENTRADA', totalLlamadas: 9, contestadas: 8 }], soloSkill: D.DESTINOS.aurora_replica.soloSkillFlujo });
  const g = (s) => db.prepare('SELECT totalLlamadas t FROM calidad_nivel_servicio_diario WHERE campana = ? AND fecha = ? AND skillName = ?').get(R, d, s);
  assert.deepEqual(g('LINEA DE ENTRADA'), { t: 9 });
  assert.deepEqual(g('OTRA LINEA MANUAL'), { t: 4 });
});
