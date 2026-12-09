// faseAU12-aurora-aht-cdr.test.js — Fase AU12 (decisión escrita del usuario, 30/11/2026): en la réplica «CLINICA
// AURORA PRUEBAS API» el AHT del Flujo de llamadas sale de cdr_1 (promedio de time_seg de las llamadas de entrada
// contestadas, todas las del día, sin sumar constantes), en el mismo módulo cdr. La sub-pestaña AHT lo dice en su
// título. Nunca la Aurora real. Wolkvox FALSO, token y datos INVENTADOS.
'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { db } = require('./helpers');
const M = require('../wolkvox-modulos');
const D = require('../wolkvox-destinos');
const auto = require('../wolkvox-auto');
const dbMod = require('../db');

const R = 'CLINICA AURORA PRUEBAS API';
const AU = 'CLINICA AURORA';
const SK = 'LINEA DE ENTRADA';
const ENV = { NODE_ENV: 'test', WOLKVOX_AURORA_TOKEN: 'TOKEN-FALSO-AU12-no-es-real', WOLKVOX_AURORA_SERVIDOR: 'servidorfalsoau12' };
const TEL = '3005556677';
const ok = (cuerpo) => Promise.resolve({ status: 200, json: () => Promise.resolve(cuerpo) });
const flujo = (campana, fecha, skill, aht) => db.prepare("INSERT OR REPLACE INTO calidad_nivel_servicio_diario (campana, fecha, skillName, totalLlamadas, contestadas, ahtSegundos, createdAt) VALUES (?, ?, ?, 10, 9, ?, '2026-11-30T00:00:00Z')").run(campana, fecha, skill, aht == null ? null : aht);
const aht = (campana, fecha, skill) => (db.prepare('SELECT ahtSegundos a FROM calidad_nivel_servicio_diario WHERE campana = ? AND fecha = ? AND skillName = ?').get(campana, fecha, skill || SK) || {}).a;

auto.asegurarTablas(db);

function falso() {
  const f = { n: 0 };
  f.fetch = (url) => {
    f.n++;
    const ini = new URL(url).searchParams.get('date_ini').slice(0, 8);
    const c = (x) => Object.assign({ agent_id: '9', agent_name: 'AGENTE INVENTADO NO ELEGIDO', description_cod_act: 'CITA INVENTADA', skill_name: SK, skill_id: '4009', type_interaction: 'inbound', time_seg: '100', time_min: '2', hang_up: 'agent', date: '2026-08-03 08:00:00', telephone: TEL }, x);
    if (ini !== '20260801') return ok({ code: 200, msg: '0 records were found', data: [] });
    return ok({ code: 200, msg: '6 records were found', data: [
      c(), c({ time_seg: '201' }), c({ date: '2026-08-04 09:00:00', time_seg: '60' }),
      c({ type_interaction: 'outbound_ma', skill_name: '', time_seg: '999' }), c({ agent_name: '', time_seg: '999' }), c({ skill_name: 'AREA PATOLOGIA', time_seg: '999' }),
    ] });
  };
  return f;
}

test('destino: solo la réplica de Aurora saca el AHT del CDR', () => {
  assert.equal(D.DESTINOS.aurora_replica.ahtDesdeCdr, true);
  for (const k of Object.keys(D.DESTINOS)) if (k !== 'aurora_replica' && k !== 'orlant_replica' && k !== 'orlant_real' && k !== 'aurora_real' && !D.DESTINOS[k].sedeHlm) assert.ok(!D.DESTINOS[k].ahtDesdeCdr, k); // Fase AUR1: la Aurora real, como la réplica // Fase N12: ORLANT también
});

test('módulo cdr: AHT por día = promedio redondeado de time_seg de entrada contestadas (todas, sin filtro de agentes); un día sin CDR no se toca; la Aurora real no cambia', async () => {
  flujo(R, '2026-08-03', SK, null);
  flujo(R, '2026-08-04', SK, null);
  flujo(R, '2026-08-05', SK, 333); // sin llamadas en el CDR: se queda
  flujo(AU, '2026-08-03', SK, 218);
  const pausas = [];
  const r = await M.correrModulo('cdr', { db, env: ENV, ahora: new Date('2026-11-30T20:00:00Z'), mes: '2026-08', fetchImpl: falso().fetch, logEvent: () => {}, destino: 'aurora_replica', dormir: async (ms) => { pausas.push(ms); } });
  assert.deepEqual(pausas, [5000, 5000, 5000, 5000], '5 s entre los 5 tramos de cdr_1');
  assert.equal(aht(R, '2026-08-03'), 151, '(100 + 201) / 2 = 150,5 → 151');
  assert.equal(aht(R, '2026-08-04'), 60);
  assert.equal(aht(R, '2026-08-05'), 333, 'nunca se inventa');
  assert.equal(aht(AU, '2026-08-03'), 218, 'la Aurora real no cambia');
  assert.match(r.detalle, /2026-08: AHT desde el detalle de llamadas en 2 filas del Flujo \(3 llamadas de entrada contestadas, 2 días\), con respaldo/);
  assert.ok(!JSON.stringify(db.prepare('SELECT * FROM calidad_nivel_servicio_diario WHERE campana = ?').all(R)).includes(TEL), 'sin teléfonos');
});

test('helper: mismas reglas que el diagnóstico (salida, sin agente, otra skill, time_seg 0 y otro mes fuera)', () => {
  const d = [
    { agent_name: 'A', skill_name: SK, type_interaction: 'inbound', time_seg: '10', date: '2026-08-01 08:00:00' },
    { agent_name: 'A', skill_name: SK, type_interaction: 'inbound', time_seg: '0', date: '2026-08-01 08:00:00' },
    { agent_name: 'A', skill_name: SK, type_interaction: 'inbound', time_seg: '10', date: '2026-09-01 08:00:00' },
    { agent_name: 'A', skill_name: SK, type_interaction: 'out_pre', time_seg: '10', date: '2026-08-01 08:00:00' },
  ];
  const x = M.ahtDesdeCdr(d, '2026-08', [SK]);
  assert.deepEqual([...x.porDia.entries()], [['2026-08-01', { n: 1, s: 10 }]]);
  assert.equal(x.fuera, 3);
});

test('tablero: la sub-pestaña AHT de la réplica dice «calculado desde el detalle de llamadas»; la Aurora real no', () => {
  dbMod.tituloAhtDesdeCdrAuroraReplica();
  dbMod.tituloAhtDesdeCdrAuroraReplica(); // idempotente
  const lay = (c) => JSON.parse((db.prepare('SELECT layout FROM dashboards_config WHERE cliente = ?').get(c) || { layout: '{}' }).layout);
  const tr = (lay(R).tabs || []).find((t) => t.key === 'trafico');
  assert.ok(tr && tr.panels.length, 'la réplica tiene Tráfico de Llamadas');
  for (const p of tr.panels) assert.match(p.subtabsTitulos.aht, /calculado desde el detalle de llamadas/);
  const tra = (lay(AU).tabs || []).find((t) => t.key === 'trafico');
  if (tra) for (const p of tra.panels) assert.ok(!(p.subtabsTitulos && /detalle de llamadas/.test(p.subtabsTitulos.aht || '')));
  assert.match(dbMod.TITULO_AHT_DESDE_CDR, /calculado desde el detalle de llamadas/);
});
