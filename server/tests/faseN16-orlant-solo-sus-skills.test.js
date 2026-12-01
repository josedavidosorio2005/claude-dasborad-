// faseN16-orlant-solo-sus-skills.test.js — Fase N16 (OK del usuario, 01/12/2026): en el ORLANT real la API de Wolkvox
// solo reemplaza las filas de SUS skills. Hallazgo real de la primera tanda de noviembre: el reemplazo del día borraba
// las filas manuales de «CANCELACIONES Y REPROGRAMACION» del Tráfico de llamadas. Ahora Cancelaciones, Tutelas y demás
// (filas, AHT) y los tiempos de WhatsApp de otras colas quedan intactos. Wolkvox FALSO y datos INVENTADOS.
'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { db } = require('./helpers');
const auto = require('../wolkvox-auto');
const ing = require('../wolkvox-ingesta');

const R = 'ORLANT';
const DIA = '2026-11-16';
const ENV = { NODE_ENV: 'test', WOLKVOX_ORLANT_TOKEN: 'TOKEN-FALSO-N16-no-es-real', WOLKVOX_ORLANT_SERVIDOR: 'servidorfalson16', WOLKVOX_ORLANT_AUTO_ACTIVO: '1', WOLKVOX_ORLANT_AUTO_MODULOS: 'flujo,cdr,whatsapp_nivel' };
const ok = (c) => Promise.resolve({ status: 200, json: () => Promise.resolve(c) });
auto.asegurarTablas(db);

const s1 = (skill, rec, con) => ({ skill_name: skill, inbound_calls: String(rec), answer_calls: String(con), abandon_calls: String(rec - con), service_level_20seg: '90.0 %', asa: '5.0' });
const cdr = (skill, seg, hora) => ({ agent_id: '1', agent_name: 'ASESORA N16', description_cod_act: 'CITA', skill_name: skill, skill_id: '9', type_interaction: 'inbound', date: DIA + ' ' + hora, time_seg: String(seg), time_min: 1, cod_act: '1', hang_up: 'agent' });
const falso = {
  fetch: (url) => {
    const api = new URL(url).searchParams.get('api');
    if (api === 'skill_1') return ok({ code: 200, msg: '2 records were found', data: [s1('CALL INBOUND ORLANT 3P', 20, 19), s1('CANCELACIONES Y REPROGRAMACION', 50, 50)] });
    if (api === 'cdr_1') return ok({ code: 200, msg: '2 records were found', data: [cdr('CALL INBOUND ORLANT 3P', 100, '09:00:00'), cdr('CANCELACIONES Y REPROGRAMACION', 300, '10:00:00')] });
    if (api === 'skill_10') return ok({ code: 200, msg: '1 records were found', data: [{ skill_name: 'WHATSAPP ORLANT 3P', date: DIA + ' 09:00:00', answer_time: '40' }] });
    return ok({ code: 200, msg: '0 records were found', data: [] });
  },
};
const fila = (skill, total, aht) => db.prepare("INSERT INTO calidad_nivel_servicio_diario (campana, fecha, skillName, totalLlamadas, contestadas, ahtSegundos, createdAt) VALUES (?, ?, ?, ?, ?, ?, '2026-11-17T00:00:00Z')").run(R, DIA, skill, total, total, aht);
const tiempo = (skill, seg) => db.prepare("INSERT INTO whatsapp_tiempos (campana, skill, fecha, hora, segundos, archivoNombre, cargadoPorNombre, createdAt) VALUES (?, ?, ?, 9, ?, 'manual', 'Prueba N16', 'x')").run(R, skill, DIA, seg);
const g = (skill) => db.prepare('SELECT totalLlamadas t, ahtSegundos a FROM calidad_nivel_servicio_diario WHERE campana = ? AND fecha = ? AND skillName = ?').get(R, DIA, skill);

test('la corrida del ORLANT real reemplaza solo sus skills: Cancelaciones y Tutelas (filas y AHT) y otras colas de tiempos quedan intactas', async () => {
  fila('CALL INBOUND ORLANT 3P', 7, 999);
  fila('CANCELACIONES Y REPROGRAMACION', 33, 82);
  fila('ATENCION TUTELAS', 1, null);
  tiempo('WHATSAPP ORLANT 3P', 999);
  tiempo('CONFIRMACIONES WHATSAPP', 55);
  // Fase N22: 17/11/2026 a las 7:00 de Colombia: corrida del día anterior (16/11).
  const p = auto.iniciar(db, { reloj: () => new Date('2026-11-17T12:00:00Z'), cadaMs: 3600 * 1000, env: ENV, fetchImpl: falso.fetch, logEvent: () => {}, dormir: async () => {} });
  try { await p.tick(); } finally { p.detener(); }
  assert.deepEqual(g('CALL INBOUND ORLANT 3P'), { t: 20, a: 100 }, 'la skill de Edwin: datos y AHT de la API');
  assert.deepEqual(g('CANCELACIONES Y REPROGRAMACION'), { t: 33, a: 82 }, 'Cancelaciones: la fila manual, sin tocar (ni el AHT)');
  assert.deepEqual(g('ATENCION TUTELAS'), { t: 1, a: null }, 'Tutelas: intacta');
  const ti = db.prepare('SELECT skill, segundos FROM whatsapp_tiempos WHERE campana = ? AND fecha = ? ORDER BY skill').all(R, DIA).map((r) => [r.skill, r.segundos]);
  assert.deepEqual(ti, [['CONFIRMACIONES WHATSAPP', 55], ['WHATSAPP ORLANT 3P', 40]], 'tiempos: solo la cola de la API se reemplaza');
});

test('sin `soloSkill` (MOBILIZE, réplicas) el reemplazo sigue siendo del rango completo', () => {
  const d = '2026-11-18';
  db.prepare("INSERT INTO calidad_nivel_servicio_diario (campana, fecha, skillName, totalLlamadas, contestadas, createdAt) VALUES ('MOBILIZE', ?, 'OTRA N16', 3, 3, 'x')").run(d);
  ing.reemplazarMesFlujo(db, { mes: '2026-11', desde: d, hasta: d, campana: 'MOBILIZE', cargadoPorNombre: 'Prueba N16', filas: [{ fecha: d, skillName: 'NUEVA N16', totalLlamadas: 2, contestadas: 2 }] });
  assert.equal(db.prepare("SELECT COUNT(*) n FROM calidad_nivel_servicio_diario WHERE campana = 'MOBILIZE' AND fecha = ? AND skillName = 'OTRA N16'").get(d).n, 0);
});

// Fase N18 (OK del usuario, 01/12/2026): un 404 de cdr_1 en un día cuenta como «sin registros» si las 3 skills de Edwin
// tienen 0 llamadas ese día (las manuales no cuentan). Hallazgo real: el 02/11 (festivo) paraba la recarga.
test('Fase N18: 404 de un día con 0 llamadas en las skills de Edwin (aunque haya Cancelaciones manuales) = sin registros; con llamadas, error', async () => {
  const M = require('../wolkvox-modulos');
  const d1 = '2026-11-02', d2 = '2026-11-03';
  db.prepare("INSERT INTO calidad_nivel_servicio_diario (campana, fecha, skillName, totalLlamadas, contestadas, createdAt) VALUES ('ORLANT', ?, 'CANCELACIONES Y REPROGRAMACION', 12, 12, 'x')").run(d1);
  db.prepare("INSERT INTO calidad_nivel_servicio_diario (campana, fecha, skillName, totalLlamadas, contestadas, createdAt) VALUES ('ORLANT', ?, 'CALL INBOUND ORLANT 3P', 40, 40, 'x')").run(d2);
  const no = () => Promise.resolve({ status: 404, json: () => Promise.resolve({ code: 404, msg: 'Not found' }) });
  const base = { db, env: ENV, ahora: new Date('2026-12-01T16:00:00Z'), mes: '2026-11', fetchImpl: no, logEvent: () => {}, destino: 'orlant_real', dormir: async () => {} };
  const r1 = await M.correrModulo('cdr', Object.assign({}, base, { desde: d1, hasta: d1, franja: 'prueba n18 a' }));
  assert.equal(r1.estado, 'ok', 'festivo: sin registros, sigue');
  const r2 = await M.correrModulo('cdr', Object.assign({}, base, { desde: d2, hasta: d2, franja: 'prueba n18 b' }));
  assert.equal(r2.estado, 'error', 'día con llamadas de Edwin: el 404 sigue siendo error');
  const err = () => Promise.resolve({ status: 403, json: () => Promise.resolve({}) });
  const r3 = await M.correrModulo('cdr', Object.assign({}, base, { fetchImpl: err, desde: d1, hasta: d1, franja: 'prueba n18 c' }));
  assert.equal(r3.estado, 'error', 'un 403 siempre para');
});

// Fase N20 (OK del usuario, 01/12/2026): el 404 «Validate dates entered» del CDR de UN día (festivos: 12/10 y 02/11) salta
// ese día; su tipificación manual se queda; los demás días se escriben; cualquier otro error sigue parando.
test('Fase N20: día con «Validate dates entered» se salta y conserva lo manual; otro 404 con llamadas sigue parando', async () => {
  const M = require('../wolkvox-modulos');
  const T = require('../tipificaciones');
  const [d1, d2, d3] = ['2026-10-11', '2026-10-12', '2026-10-13'];
  db.prepare("INSERT INTO calidad_nivel_servicio_diario (campana, fecha, skillName, totalLlamadas, contestadas, createdAt) VALUES ('ORLANT', ?, 'CALL INBOUND ORLANT GENERAL', 30, 30, 'x')").run(d2);
  const manual = [['ASESORA MANUAL N20', d2 + ' 10:00:00', 'CITA MANUAL', 'CALL INBOUND ORLANT GENERAL']];
  T.cargarTipificaciones(db, { campana: 'ORLANT', canal: 'LLAMADAS', archivoNombre: 'manual', cargadoPorNombre: 'Prueba N20', filas: manual.map((f) => { const o = new Array(T.CAMPOS_FILA ? T.CAMPOS_FILA.length : 12).fill(''); o[0] = f[0]; o[1] = f[1]; o[2] = f[2]; o[3] = f[3]; return o; }), desde: d2, hasta: d2 });
  const antesD2 = db.prepare("SELECT COUNT(*) n FROM tipificaciones WHERE campana = 'ORLANT' AND canal = 'LLAMADAS' AND substr(fecha,1,10) = ?").get(d2).n;
  assert.ok(antesD2 >= 1);
  const fetch = (url) => {
    const u = new URL(url); const dia = u.searchParams.get('date_ini').slice(0, 8); const f = dia.slice(0, 4) + '-' + dia.slice(4, 6) + '-' + dia.slice(6, 8);
    if (f === d2) return Promise.resolve({ status: 404, json: () => Promise.resolve({ code: 404, msg: 'Validate dates entered' }) });
    return Promise.resolve({ status: 200, json: () => Promise.resolve({ code: 200, msg: '1 records were found', data: [cdr('CALL INBOUND ORLANT GENERAL', 120, '09:00:00')].map((r) => Object.assign({}, r, { date: f + ' 09:00:00' })) }) });
  };
  const notas = [];
  const r = await M.correrModulo('cdr', { db, env: ENV, ahora: new Date('2026-12-01T16:00:00Z'), mes: '2026-10', desde: d1, hasta: d3, fetchImpl: fetch, logEvent: (a, b, c, det) => notas.push(det), destino: 'orlant_real', franja: 'prueba n20 a', dormir: async () => {} });
  assert.equal(r.estado, 'ok', r.detalle);
  assert.match(r.detalle, /día 12 saltados \(Wolkvox: «Validate dates entered»\)/);
  assert.equal(db.prepare("SELECT COUNT(*) n FROM tipificaciones WHERE campana = 'ORLANT' AND canal = 'LLAMADAS' AND substr(fecha,1,10) = ?").get(d2).n, antesD2, 'el festivo conserva lo manual');
  for (const d of [d1, d3]) assert.equal(db.prepare("SELECT COUNT(*) n FROM tipificaciones WHERE campana = 'ORLANT' AND canal = 'LLAMADAS' AND substr(fecha,1,10) = ? AND archivoNombre = 'API Wolkvox (cdr_1)'").get(d).n, 1, d);
  assert.ok(notas.some((x) => /saltados/.test(x)), 'queda en el Historial');
  // Otro 404 (mensaje distinto) en un día con llamadas de Edwin: para.
  const otro = () => Promise.resolve({ status: 404, json: () => Promise.resolve({ code: 404, msg: 'Otra cosa' }) });
  const r2 = await M.correrModulo('cdr', { db, env: ENV, ahora: new Date('2026-12-01T16:00:00Z'), mes: '2026-10', desde: d2, hasta: d2, fetchImpl: otro, logEvent: () => {}, destino: 'orlant_real', franja: 'prueba n20 b', dormir: async () => {} });
  assert.equal(r2.estado, 'error');
  assert.deepEqual(M.segmentosSin({ desde: '2026-10-01', hasta: '2026-10-05' }, ['2026-10-03']), [{ desde: '2026-10-01', hasta: '2026-10-02' }, { desde: '2026-10-04', hasta: '2026-10-05' }]);
});
