// faseN15-orlant-real-api.test.js — Fase N15 (decisión de Edwin, 01/12/2026, por escrito del usuario; CLAUDE.md): la
// API de Wolkvox va DIRECTO al ORLANT real. Fuentes de Edwin: Flujo y Tráfico de WhatsApp de skill_1 (reporte 3),
// nivel de servicio de WhatsApp de skill_10 (ANSWER_TIME), Tipificación de llamadas de cdr_1 y de WhatsApp de chat_1;
// sin filtro de agentes; al primer 403 se para y no se insiste en el día. Wolkvox FALSO y datos INVENTADOS.
'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { db } = require('./helpers');
const auto = require('../wolkvox-auto');
const M = require('../wolkvox-modulos');
const D = require('../wolkvox-destinos');

const R = 'ORLANT';
const ENV = { NODE_ENV: 'test', WOLKVOX_ORLANT_TOKEN: 'TOKEN-FALSO-N15-no-es-real', WOLKVOX_ORLANT_SERVIDOR: 'servidorfalson15', WOLKVOX_ORLANT_AUTO_ACTIVO: '1', WOLKVOX_ORLANT_AUTO_MODULOS: 'flujo,cdr,whatsapp,whatsapp_nivel' };
const ok = (c) => Promise.resolve({ status: 200, json: () => Promise.resolve(c) });
const n = (sql, ...a) => db.prepare(sql).get(...a).n;
auto.asegurarTablas(db);

const s1 = (skill, rec, con) => ({ skill_name: skill, inbound_calls: String(rec), answer_calls: String(con), abandon_calls: String(rec - con), service_level_20seg: '80.0 %', asa: '7.0' });
function falso(opc) {
  const f = { apis: [] };
  f.fetch = (url) => {
    const u = new URL(url); const api = u.searchParams.get('api'); const dia = u.searchParams.get('date_ini').slice(0, 8);
    const d = dia.slice(0, 4) + '-' + dia.slice(4, 6) + '-' + dia.slice(6, 8);
    f.apis.push(api);
    if (opc && opc.prohibido === api) return Promise.resolve({ status: 403, json: () => Promise.resolve({}) });
    if (api === 'skill_1') return ok({ code: 200, msg: '6 records were found', data: [
      s1('CALL INBOUND ORLANT 3P', 10, 9), s1('CALL INBOUND ORLANT GENERAL', 8, 8), s1('REGIMEN ESPECIALES', 4, 3), s1('OTRA SKILL INVENTADA', 5, 5),
      s1('CONFIRMACIONES', 6, 6), s1('WHATSAPP ORLANT 3P', 12, 11)] });
    if (api === 'skill_10') return ok({ code: 200, msg: '3 records were found', data: [
      { skill_name: 'WHATSAPP ORLANT 3P', date: d + ' 09:10:00', answer_time: '95', telephone: '3000000015' },
      { skill_name: 'CONFIRMACIONES WHATSAPP', date: d + ' 09:20:00', answer_time: '30' },
      { skill_name: 'CALL INBOUND ORLANT 3P', date: d + ' 09:30:00', answer_time: '12' }] });
    if (api === 'chat_1') return ok({ code: 200, msg: '2 records were found', data: [
      { agent_name: 'ASESORA N15 A', date: d + ' 08:00:00', date_close: d + ' 08:05:00', description_cod_act: 'CITA ASIGNADA', skill_id: '4400', skill_name: 'WHATSAPP ORLANT 3P', cod_act: '1', channel: 'whatsapp', customer_phone: '3000000099', customer_name: 'CLIENTE INVENTADO N15' },
      { agent_name: 'ASESORA N15 B', date: d + ' 11:00:00', date_close: d + ' 11:02:00', description_cod_act: 'RECORDATORIO', skill_id: '0', skill_name: '', cod_act: '2', channel: 'whatsapp' }] });
    return ok({ code: 200, msg: '0 records were found', data: [] });
  };
  return f;
}
async function tick(ahora, f, env) {
  const p = auto.iniciar(db, { reloj: () => ahora, cadaMs: 3600 * 1000, env: env || ENV, fetchImpl: f.fetch, logEvent: () => {}, dormir: async () => {} });
  try { return await p.tick(); } finally { p.detener(); }
}

test('filtros de Edwin: skills de llamadas, colas de tráfico de WhatsApp (con Confirmaciones) y de nivel de servicio (sin)', () => {
  assert.ok(D.skillFlujoOrlant('CALL INBOUND ORLANT 3P') && D.skillFlujoOrlant('call inbound orlant general') && D.skillFlujoOrlant('REGIMEN ESPECIALES') && D.skillFlujoOrlant('Régimen especial'));
  assert.ok(!D.skillFlujoOrlant('CANCELACIONES Y REPROGRAMACION') && !D.skillFlujoOrlant('WHATSAPP ORLANT 3P'));
  assert.ok(D.colaTraficoWaOrlant('CONFIRMACIONES') && D.colaTraficoWaOrlant('WhatsApp Foniatria') && !D.colaTraficoWaOrlant('CALL INBOUND ORLANT 3P'));
  assert.ok(D.colaNivelWaOrlant('WHATSAPP ORLANT 3P') && !D.colaNivelWaOrlant('CONFIRMACIONES WHATSAPP') && !D.colaNivelWaOrlant('CONFIRMACIONES'));
  const o = D.DESTINOS.orlant_real;
  assert.equal(o.campana, 'ORLANT'); assert.equal(o.interna, false); assert.equal(o.desdeMes, '2026-08'); // Fase N19: desde agosto de 2026
  assert.equal(D.DESTINOS.real.desdeMes, '2026-11', 'MOBILIZE no cambia');
  assert.deepEqual(D.recortarPlan(o, [{ mes: '2026-07', dias: [] }, { mes: '2026-08', dias: [] }]).map((x) => x.mes), ['2026-08'], 'julio y antes: manual');
  assert.equal(D.moduloPermitido(o, 'flujo_hora'), false, 'nunca skill_7');
  assert.equal(o.interruptor, 'WOLKVOX_ORLANT_AUTO_ACTIVO');
  assert.equal(D.destinoAuto('ORLANT'), o);
  assert.equal(D.destinoAuto('SURA'), null);
});

test('corrida de las 7:00 (Fase N22: el día anterior) en el ORLANT real: Flujo (3 skills), Tráfico de WhatsApp de skill_1, tipificación de llamadas y de chats, nivel de servicio de skill_10', async () => {
  const f = falso();
  await tick(new Date('2026-11-11T12:00:00Z'), f);
  assert.deepEqual(f.apis, ['skill_1', 'cdr_1', 'skill_10', 'chat_1'], 'un día, sin skill_7');
  const skills = db.prepare("SELECT skillName FROM calidad_nivel_servicio_diario WHERE campana = ? AND fecha = '2026-11-10' ORDER BY skillName").all(R).map((r) => r.skillName);
  assert.deepEqual(skills, ['CALL INBOUND ORLANT 3P', 'CALL INBOUND ORLANT GENERAL', 'REGIMEN ESPECIALES']);
  const wa = db.prepare("SELECT colaWhatsapp c, totalWhatsapp t, contestados k, abandonados a, serviceLevel20secPct sl FROM trafico_whatsapp WHERE campana = ? AND fechaInicio = '2026-11-10' ORDER BY colaWhatsapp").all(R);
  assert.deepEqual(wa.map((x) => [x.c, x.t, x.k, x.a]), [['CONFIRMACIONES', 6, 6, 0], ['WHATSAPP ORLANT 3P', 12, 11, 1]]);
  assert.ok(wa.every((x) => x.sl !== null));
  const ti = db.prepare("SELECT skill, segundos FROM whatsapp_tiempos WHERE campana = ? AND fecha = '2026-11-10'").all(R);
  assert.deepEqual(ti.map((x) => [x.skill, x.segundos]), [['WHATSAPP ORLANT 3P', 95]], 'solo WHATSAPP sin Confirmaciones; ANSWER_TIME en segundos');
  assert.equal(n("SELECT COUNT(*) n FROM tipificaciones WHERE campana = ? AND canal = 'WHATSAPP' AND fecha LIKE '2026-11-10%'", R), 2, 'todos los chats y todos los agentes');
  const txt = JSON.stringify(db.prepare('SELECT * FROM tipificaciones WHERE campana = ?').all(R)) + JSON.stringify(db.prepare('SELECT * FROM whatsapp_tiempos WHERE campana = ?').all(R));
  for (const x of ['3000000099', 'CLIENTE INVENTADO N15', '3000000015']) assert.ok(!txt.includes(x), x);
  // La réplica no se toca.
  assert.equal(n("SELECT COUNT(*) n FROM calidad_nivel_servicio_diario WHERE campana = 'ORLANT PRUEBAS API' AND fecha = '2026-11-10'"), 0);
});

test('al primer 403 se para (sin los demás reportes) y no se vuelve a consultar ese día; «Ejecutar ahora» tampoco', async () => {
  const f = falso({ prohibido: 'skill_1' });
  await tick(new Date('2026-11-13T12:00:00Z'), f);
  assert.deepEqual(f.apis, ['skill_1'], 'nada después del 403');
  const f2 = falso();
  await tick(new Date('2026-11-13T12:40:00Z'), f2);
  assert.deepEqual(f2.apis, [], 'el mismo día no insiste');
  const r = await auto.ejecutarAhora({ db, env: ENV, ahora: new Date('2026-11-13T18:00:00Z'), fetchImpl: f2.fetch, logEvent: () => {}, destino: 'orlant_real', mes: '2026-10', leerInterruptor: async () => true, leerValor: async () => 'flujo' });
  assert.equal(r.estado, 'bloqueada_403');
  assert.deepEqual(f2.apis, []);
  const f3 = falso();
  await tick(new Date('2026-11-14T12:00:00Z'), f3);
  assert.ok(f3.apis.length > 0, 'al día siguiente vuelve a correr');
});

test('«Ejecutar ahora» por tandas: solo días del mes cerrado pedido, y solo esos días se reemplazan', async () => {
  assert.equal(auto.planTanda('2026-11', '2026-11-01', '2026-11-07', new Date('2026-12-01T15:00:00Z'))[0].dias.length, 7);
  assert.equal(auto.planTanda('2026-11', '2026-11-07', '2026-11-01', new Date('2026-12-01T15:00:00Z')), null);
  assert.equal(auto.planTanda('2026-11', '2026-10-30', '2026-11-02', new Date('2026-12-01T15:00:00Z')), null);
  assert.equal(auto.planTanda('2026-12', '2026-12-01', '2026-12-01', new Date('2026-12-01T15:00:00Z')), null, 'mes en curso: no');
  db.prepare("INSERT INTO calidad_nivel_servicio_diario (campana, fecha, skillName, totalLlamadas, contestadas, createdAt) VALUES (?, '2026-11-20', 'CALL INBOUND ORLANT 3P', 99, 99, '2026-11-21T00:00:00Z')").run(R);
  const f = falso();
  const r = await auto.ejecutarAhora({ db, env: ENV, ahora: new Date('2026-12-01T15:00:00Z'), fetchImpl: f.fetch, logEvent: () => {}, destino: 'orlant_real', mes: '2026-11', desde: '2026-11-03', hasta: '2026-11-04', modulo: 'todos', leerInterruptor: async () => true, leerValor: async () => 'flujo,cdr', dormir: async () => {} });
  assert.equal(r.estado, 'ok', JSON.stringify(r.partes));
  assert.deepEqual(f.apis, ['skill_1', 'skill_1', 'cdr_1', 'cdr_1'], 'un skill_1 por día; Fase N17: el CDR también, un día por consulta');
  assert.equal(n("SELECT COUNT(*) n FROM calidad_nivel_servicio_diario WHERE campana = ? AND fecha IN ('2026-11-03', '2026-11-04')", R), 6);
  assert.equal(n("SELECT totalLlamadas n FROM calidad_nivel_servicio_diario WHERE campana = ? AND fecha = '2026-11-20'", R), 99, 'fuera de la tanda: carga manual intacta');
});

test('lector de skill_10: ANSWER_TIME en segundos o HH:MM:SS; sin fecha o sin tiempo no entra', () => {
  const t = M.tiemposNivelWhatsapp([
    { skill_name: 'WHATSAPP ORLANT GENERAL', date: '2026-11-05 10:00:00', answer_time: '0:02:05' },
    { skill_name: 'WHATSAPP ORLANT GENERAL', date: '2026-11-05 10:00:00', answer_time: '' },
    { skill_name: 'WHATSAPP ORLANT GENERAL', answer_time: '30' },
    { skill_name: 'CONFIRMACIONES', date: '2026-11-05 10:00:00', answer_time: '30' },
  ], D.colaNivelWaOrlant);
  assert.deepEqual(t.filas, [['WHATSAPP ORLANT GENERAL', '2026-11-05', 10, 125]]);
  assert.equal(t.otras, 1); assert.equal(t.sinDato, 2);
});

// Fase N17 (OK del usuario, 01/12/2026): el cdr_1 de 7 días del ORLANT real pasó los 30 s; ahora un día por consulta.
test('Fase N17: el CDR del ORLANT real va de un día por consulta (cada consulta con el mismo día de inicio y fin)', async () => {
  assert.equal(D.DESTINOS.orlant_real.cdrDiasPorConsulta, 1);
  const dias = [];
  const f = { fetch: (url) => { const u = new URL(url); if (u.searchParams.get('api') === 'cdr_1') dias.push(u.searchParams.get('date_ini').slice(0, 8) + '-' + u.searchParams.get('date_end').slice(0, 8)); return ok({ code: 200, msg: '0 records were found', data: [] }); } };
  const r = await M.correrModulo('cdr', { db, env: ENV, ahora: new Date('2026-12-01T16:00:00Z'), mes: '2026-11', desde: '2026-11-09', hasta: '2026-11-11', fetchImpl: f.fetch, logEvent: () => {}, destino: 'orlant_real', franja: 'prueba n17', dormir: async () => {} });
  assert.equal(r.consultas, 3);
  assert.deepEqual(dias, ['20261109-20261109', '20261110-20261110', '20261111-20261111']);
});
