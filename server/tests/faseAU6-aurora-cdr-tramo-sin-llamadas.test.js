// faseAU6-aurora-cdr-tramo-sin-llamadas.test.js — Fase AU6 (30/11/2026, OK del usuario): en la réplica de Aurora el
// cdr_1 va por tramos de 7 días. El 30/11 el último tramo quedó en el domingo 29/11 (sin llamadas) y Wolkvox respondió
// 404 con un mensaje que SIN_REGISTROS no reconoce: el mes entero quedaba sin cambios en cada corrida.
// Ahora, SOLO si: destino por tramos + 404 + el Flujo de la campaña tiene filas ese mes + ninguna llamada en el Flujo
// de los días del tramo → ese tramo cuenta como «sin registros». Cualquier otro caso sigue siendo error (todo o nada).
// Wolkvox FALSO, token y datos INVENTADOS. Nunca el Aurora real.
'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { db } = require('./helpers');
const M = require('../wolkvox-modulos');
const D = require('../wolkvox-destinos');
const wv = require('../wolkvox');
const auto = require('../wolkvox-auto');
const AG = require('../wolkvox-agentes');

const R = 'CLINICA AURORA PRUEBAS API';
const AU = 'CLINICA AURORA';
const ENV = { NODE_ENV: 'test', WOLKVOX_AURORA_TOKEN: 'TOKEN-FALSO-AU6-no-es-real', WOLKVOX_AURORA_SERVIDOR: 'servidorfalsoau6' };
const UNO = 'AGENTE INVENTADO AU6';
const ok = (cuerpo) => Promise.resolve({ status: 200, json: () => Promise.resolve(cuerpo) });
const n = (sql, ...a) => db.prepare(sql).get(...a).n;
const dia = (s) => s.slice(0, 4) + '-' + s.slice(4, 6) + '-' + s.slice(6, 8);

// Wolkvox falso: cdr_1 devuelve una llamada en el primer día del tramo; el tramo que empieza en `dia404` responde 404
// (con un mensaje que SIN_REGISTROS no reconoce) y el que empieza en `dia500` responde 500.
function falso({ dia404, dia500 } = {}) {
  const f = { tramos: [] };
  f.fetch = (url) => {
    const u = new URL(url);
    if (u.searchParams.get('api') !== 'cdr_1') return ok({ code: 200, msg: '0 records were found', data: [] });
    const desde = dia(u.searchParams.get('date_ini')), hasta = dia(u.searchParams.get('date_end'));
    f.tramos.push([desde, hasta]);
    if (desde === dia404) return Promise.resolve({ status: 404, json: () => Promise.resolve({ code: 404, msg: 'Mensaje inventado de Wolkvox' }) });
    if (desde === dia500) return Promise.resolve({ status: 500, json: () => Promise.resolve({ code: 500, msg: 'error inventado' }) });
    return ok({ code: 200, msg: '1 records were found', data: [{ agent_id: '1', agent_name: UNO, description_cod_act: 'CITA INVENTADA', skill_name: 'LINEA DE ENTRADA', skill_id: '4009', telephone: '3000000000', customer_id: 'PACIENTE INVENTADO', comment: 'NOTA INVENTADA', type_interaction: 'inbound', date: desde + ' 10:00:00', time_min: 1, time_seg: 60, cod_act: '1', hang_up: 'agent' }] });
  };
  return f;
}
// Deuda técnica (05/12/2026): `dormir` falso, sin la espera real de 5 s entre consultas.
const correr = (f, mes) => M.correrModulo('cdr', { db, env: ENV, ahora: new Date('2026-11-30T20:00:00Z'), mes, fetchImpl: f.fetch, logEvent: () => {}, destino: 'aurora_replica', dormir: async () => {} });
const llamadas = (mes) => n("SELECT COUNT(*) n FROM tipificaciones WHERE campana = ? AND canal = 'LLAMADAS' AND substr(fecha, 1, 7) = ?", R, mes);
// Flujo inventado de la réplica: una fila con llamadas en cada uno de esos días.
function flujo(dias) {
  const ins = db.prepare("INSERT OR REPLACE INTO calidad_nivel_servicio_diario (campana, fecha, skillName, totalLlamadas, contestadas, createdAt) VALUES (?, ?, 'LINEA DE ENTRADA', 40, 38, '2026-11-30T00:00:00Z')");
  for (const d of dias) ins.run(R, d);
}
const diasDe = (mes, desde, hasta) => Array.from({ length: hasta - desde + 1 }, (_, i) => mes + '-' + String(desde + i).padStart(2, '0'));

auto.asegurarTablas(db);
AG.guardar(db, R, { incluidos: [], agregar: [UNO] }, 'prueba');

test('septiembre: el último tramo (29–30) sin llamadas en el Flujo responde 404 → cuenta como vacío y el mes se escribe', async () => {
  flujo(diasDe('2026-09', 1, 28)); // 29 y 30 sin llamadas
  const f = falso({ dia404: '2026-09-29' });
  const r = await correr(f, '2026-09');
  assert.equal(r.estado, 'ok', r.detalle);
  assert.equal(r.consultas, 5);
  assert.equal(f.tramos.length, 5);
  assert.equal(llamadas('2026-09'), 4, 'una llamada por cada tramo con datos');
  assert.match(r.detalle, /2026-09: tramo 29–30 sin llamadas en el Flujo \(404 de Wolkvox = sin registros\)/);
  const txt = JSON.stringify(db.prepare('SELECT * FROM tipificaciones WHERE campana = ?').all(R));
  for (const x of ['3000000000', 'PACIENTE INVENTADO', 'NOTA INVENTADA']) assert.ok(!txt.includes(x), x);
});

test('404 en un tramo CON llamadas en el Flujo sigue siendo error: el mes queda como estaba', async () => {
  const antes = llamadas('2026-09');
  const f = falso({ dia404: '2026-09-08' }); // 8–14 tiene llamadas en el Flujo
  const r = await correr(f, '2026-09');
  assert.equal(r.estado, 'error');
  assert.equal(f.tramos.length, 2, 'se detiene en la primera falla, sin reintento');
  assert.equal(llamadas('2026-09'), antes);
  assert.match(r.detalle, /sin cambios, sin reintento/);
});

test('404 en un mes SIN Flujo cargado sigue siendo error (no se puede saber si había llamadas)', async () => {
  const f = falso({ dia404: '2026-08-29' }); // agosto: ninguna fila de Flujo de la réplica
  const r = await correr(f, '2026-08');
  assert.equal(r.estado, 'error');
  assert.equal(llamadas('2026-08'), 0);
});

test('un 500 en un tramo sin llamadas sigue siendo error (solo el 404 cuenta como vacío)', async () => {
  const antes = llamadas('2026-09');
  const f = falso({ dia500: '2026-09-29' });
  const r = await correr(f, '2026-09');
  assert.equal(r.estado, 'error');
  assert.equal(llamadas('2026-09'), antes);
});

test('la regla solo aplica a destinos por tramos y solo a WolkvoxError 404; nunca el Aurora real', () => {
  const e404 = new wv.WolkvoxError('http', 'inventado', 404);
  const tramo = ['2026-09-29', '2026-09-30'];
  assert.equal(M.tramoCdrSinLlamadas(db, D.DESTINOS.aurora_replica, '2026-09', tramo, e404), true);
  for (const k of ['real', 'orlant_replica']) assert.equal(M.tramoCdrSinLlamadas(db, D.DESTINOS[k], '2026-09', tramo, e404), false, k + ': una consulta por mes, sin la regla');
  assert.equal(M.tramoCdrSinLlamadas(db, D.DESTINOS.aurora_replica, '2026-09', tramo, new wv.WolkvoxError('http', 'inventado', 500)), false);
  assert.equal(M.tramoCdrSinLlamadas(db, D.DESTINOS.aurora_replica, '2026-09', tramo, new Error('otro')), false);
  assert.equal(M.tramoCdrSinLlamadas(db, D.DESTINOS.aurora_replica, '2026-09', ['2026-09-01', '2026-09-07'], e404), false, 'con llamadas');
  assert.equal(n('SELECT COUNT(*) n FROM tipificaciones WHERE campana = ?', AU), 0);
});
