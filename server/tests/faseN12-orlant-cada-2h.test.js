// faseN12-orlant-cada-2h.test.js — Fase N12 (OK escrito del usuario, 30/11/2026): la réplica «ORLANT PRUEBAS API» corre
// cada 2 horas, día por día (hoy; a las 00:05, ayer), sin skill_7, con 5 s entre consultas; solo reemplaza ESE día;
// espera = ASA de skill_1 y AHT desde cdr_1 por día y skill. Wolkvox FALSO y datos INVENTADOS.
'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { db } = require('./helpers');
const auto = require('../wolkvox-auto');
const D = require('../wolkvox-destinos');

const R = 'ORLANT'; // Fase N15 (Edwin, 01/12/2026): el reloj de la N12 corre ahora en el ORLANT real
const SK = 'CALL INBOUND ORLANT GENERAL';
const ENV = { NODE_ENV: 'test', WOLKVOX_ORLANT_TOKEN: 'TOKEN-FALSO-N12-no-es-real', WOLKVOX_ORLANT_SERVIDOR: 'servidorfalson12', WOLKVOX_ORLANT_AUTO_ACTIVO: '1', WOLKVOX_ORLANT_AUTO_MODULOS: 'flujo,cdr,flujo_hora' };
const ok = (c) => Promise.resolve({ status: 200, json: () => Promise.resolve(c) });
auto.asegurarTablas(db);

function falso() {
  const f = { apis: [] };
  f.fetch = (url) => {
    const u = new URL(url); const api = u.searchParams.get('api'); const dia = u.searchParams.get('date_ini').slice(0, 8);
    f.apis.push(api + ':' + dia);
    const d = dia.slice(0, 4) + '-' + dia.slice(4, 6) + '-' + dia.slice(6, 8);
    if (api === 'skill_1') return ok({ code: 200, msg: '1 records were found', data: [{ skill_name: SK, inbound_calls: '10', answer_calls: '9', abandon_calls: '1', service_level_20seg: '90.0 %', asa: '12.7' }] });
    if (api === 'cdr_1') return ok({ code: 200, msg: '2 records were found', data: [
      { agent_id: '1', agent_name: 'ASESORA N12', description_cod_act: 'CITA', skill_name: SK, skill_id: '9', type_interaction: 'inbound', date: d + ' 09:00:00', time_seg: '100', time_min: 2, cod_act: '1', hang_up: 'agent' },
      { agent_id: '1', agent_name: 'ASESORA N12', description_cod_act: 'CITA', skill_name: SK, skill_id: '9', type_interaction: 'inbound', date: d + ' 10:00:00', time_seg: '201', time_min: 4, cod_act: '1', hang_up: 'agent' }] });
    return ok({ code: 200, msg: '0 records were found', data: [] });
  };
  return f;
}
async function tick(ahora, f, pausas) {
  const p = auto.iniciar(db, { reloj: () => ahora, cadaMs: 3600 * 1000, env: ENV, fetchImpl: f.fetch, logEvent: () => {}, dormir: async (ms) => { pausas.push(ms); } });
  try { return await p.tick(); } finally { p.detener(); }
}

test('destino y reloj: ORLANT a las 7:00 con el día anterior (Fase N22), sin skill_7; MOBILIZE y Aurora con sus franjas de siempre', () => {
  const o = D.DESTINOS.orlant_real;
  assert.equal(D.moduloPermitido(o, 'flujo_hora'), false);
  assert.equal(o.esperaEntreConsultasMs, 5000);
  assert.deepEqual(auto.HORAS_CADA_2H, [0, 2, 4, 6, 8, 10, 12, 14, 16, 18, 20, 22]);
  assert.deepEqual(auto.HORAS_COLOMBIA, [0, 7, 13]);
  assert.deepEqual([...o.horasProgramadas], [7], 'Fase N22: una corrida al día, 7:00');
  assert.equal(o.diaAnterior, true);
  assert.deepEqual(auto.estado(db, {}, 'orlant_real').horariosColombia, ['07:00'], 'el panel muestra 7:00');
  assert.deepEqual(auto.planDia(new Date('2026-11-10T12:00:00Z'), true).map((x) => x.dias), [['2026-11-09']], 'Fase N22: 7:00 = ayer completo');
  assert.deepEqual(auto.planDia(new Date('2026-11-10T05:05:00Z')).map((x) => x.dias), [['2026-11-09']], '00:05: ayer');
  assert.deepEqual(auto.planDia(new Date('2026-11-10T15:00:00Z')).map((x) => x.dias), [['2026-11-10']], '10:00: hoy');
  assert.deepEqual(auto.planDia(new Date('2026-12-01T05:05:00Z'))[0], { mes: '2026-11', dias: ['2026-11-30'], desde: '2026-11-30', hasta: '2026-11-30' }, 'cambio de mes');
});

test('corrida de las 7:00 (Fase N22): solo AYER, 5 s entre consultas, sin skill_7; reemplaza solo ese día; espera = ASA; AHT por skill desde cdr_1', async () => {
  const fila = (fecha, aht) => db.prepare("INSERT OR REPLACE INTO calidad_nivel_servicio_diario (campana, fecha, skillName, totalLlamadas, contestadas, ahtSegundos, createdAt) VALUES (?, ?, ?, 5, 5, ?, '2026-11-01T00:00:00Z')").run(R, fecha, SK, aht);
  fila('2026-11-09', 333);
  const f = falso(); const pausas = [];
  await tick(new Date('2026-11-11T12:01:00Z'), f, pausas);
  assert.deepEqual(f.apis, ['skill_1:20261110', 'cdr_1:20261110'], 'el día anterior, sin skill_7');
  assert.deepEqual(pausas, [5000], '5 s entre consultas');
  const g = (fecha) => db.prepare('SELECT totalLlamadas t, waitTimeSegundos w, ahtSegundos a FROM calidad_nivel_servicio_diario WHERE campana = ? AND fecha = ? AND skillName = ?').get(R, fecha, SK);
  assert.deepEqual(g('2026-11-10'), { t: 10, w: 12, a: 151 }, 'espera = ASA truncado; AHT (100 + 201) / 2');
  assert.deepEqual(g('2026-11-09'), { t: 5, w: null, a: 333 }, 'el día anterior no se toca');
  assert.equal(db.prepare("SELECT COUNT(*) n FROM tipificaciones WHERE campana = ? AND fecha LIKE '2026-11-10%'").get(R).n, 2);
  // La misma franja otra vez (reinicio por deploy dentro de la hora): no repite. Y a las 10:00 ya no corre.
  const f2 = falso();
  await tick(new Date('2026-11-11T12:30:00Z'), f2, []);
  await tick(new Date('2026-11-11T15:00:00Z'), f2, []);
  assert.deepEqual(f2.apis, [], 'una sola corrida al día');
  assert.equal(db.prepare("SELECT COUNT(*) n FROM tipificaciones WHERE campana = ? AND fecha LIKE '2026-11-10%'").get(R).n, 2);
  assert.equal(db.prepare("SELECT COUNT(*) n FROM calidad_nivel_servicio_diario WHERE campana = ? AND fecha = '2026-11-10'").get(R).n, 1);
});

test('Fase N22: a las 00:05, 10:00 y 13:00 el ORLANT real no corre (solo a las 7:00)', async () => {
  const f = falso();
  for (const t of ['2026-11-12T05:06:00Z', '2026-11-12T15:00:00Z', '2026-11-12T18:00:00Z']) await tick(new Date(t), f, []);
  assert.deepEqual(f.apis, []);
});
