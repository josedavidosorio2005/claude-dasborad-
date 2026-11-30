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

// Fase AU9: skill_7 va un día por consulta: el falso devuelve solo las filas del día pedido (`extra`: filas que se
// cuelan en la respuesta de ese día; `dia404`: días que responden 404; `diaNoJson`: día que responde algo no JSON).
function falso(filas, { extra = {}, dia404 = [], diaNoJson = null } = {}) {
  const f = { apis: [], urls: [], dias: [] };
  f.fetch = (url) => {
    const u = new URL(url);
    const dia = u.searchParams.get('date_ini').slice(0, 8);
    f.apis.push(u.searchParams.get('api')); f.urls.push(url); f.dias.push(dia);
    if (dia404.includes(dia)) return Promise.resolve({ status: 404, json: () => Promise.resolve({ code: 404, msg: 'Mensaje inventado' }) });
    if (dia === diaNoJson) return Promise.resolve({ status: 200, json: () => Promise.reject(new Error('no es JSON')) });
    const del = filas.filter((x) => x.date === dia).concat(extra[dia] || []);
    return ok({ code: 200, msg: del.length + ' records were found', data: del });
  };
  return f;
}
const pausas = [];
const dormir = async (ms) => { pausas.push(ms); }; // Fase AU10: sin esperar de verdad en las pruebas
const correr = (f, mes, destino) => M.correrModulo('flujo_hora', { db, env: ENV, ahora: new Date('2026-11-30T20:00:00Z'), mes, fetchImpl: f.fetch, logEvent: () => {}, destino: destino || 'aurora_replica', dormir });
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
  assert.equal(r.consultas, 30, 'Fase AU9: un día por consulta (septiembre, 30 días)');
  assert.ok(f.apis.every((a) => a === 'skill_7'));
  assert.equal(f.urls.filter((u) => new URL(u).searchParams.get('date_ini').slice(0, 8) !== new URL(u).searchParams.get('date_end').slice(0, 8)).length, 0, 'cada consulta es de un solo día');
  assert.deepEqual(ahtDe(R, '2026-09-03', SK), { ahtSegundos: 180, waitTimeSegundos: null }); // (120·3+360·1)/4; AU11: la espera sale del ASA, no de skill_7
  assert.deepEqual(ahtDe(R, '2026-09-04', SK), { ahtSegundos: 240, waitTimeSegundos: null });
  assert.equal(db.prepare('SELECT COUNT(*) n FROM flujo_hora WHERE campana = ?').get(R).n, 0, 'no escribe flujo por hora');
  assert.match(r.detalle, /2026-09: 3 filas día-hora de la skill del Flujo \(1 de otras skills fuera\), AHT en 2 filas del Flujo, sin flujo por hora, con respaldo/);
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
  assert.deepEqual(ahtDe(R, '2026-10-05', SK), { ahtSegundos: 60, waitTimeSegundos: null });
  assert.deepEqual(ahtDe(AU, '2026-10-05', SK), { ahtSegundos: null, waitTimeSegundos: null }, 'el Aurora real no cambia');
});

test('una fila fuera del mes pedido: error y sin cambios', async () => {
  const antes = ahtDe(R, '2026-09-03', SK);
  const f = falso([fila('20260903', 8, SK, 1, 1, 0, { aht: '0:9:0' })], { extra: { 20260903: [fila('20261001', 8, SK, 1, 1, 0)] } });
  const r = await correr(f, '2026-09');
  assert.equal(r.estado, 'error');
  assert.match(r.detalle, /1 filas fuera del rango pedido, sin cambios/);
  assert.deepEqual(ahtDe(R, '2026-09-03', SK), antes);
});

// ── Fase AU9 (ampliación escrita de la AU7-autorización, 30/11/2026): skill_7 un día por consulta ──
test('AU9: un 404 en un día SIN llamadas en el Flujo se salta; el mes se escribe', async () => {
  flujo(R, '2026-08-10', SK);
  const f = falso([fila('20260810', 9, SK, 3, 3, 0, { aht: '0:5:0', wait_time: '0:0:12' })], { dia404: ['20260816'] }); // 16/08: sin Flujo
  const r = await correr(f, '2026-08');
  assert.equal(r.estado, 'ok', r.detalle);
  assert.equal(r.consultas, 31);
  assert.match(r.detalle, /2026-08: 1 días sin llamadas en el Flujo \(404 de Wolkvox = sin registros\)/);
  assert.deepEqual(ahtDe(R, '2026-08-10', SK), { ahtSegundos: 300, waitTimeSegundos: null });
});

test('AU9: un 404 en un día CON llamadas es error y el mes queda igual', async () => {
  flujo(R, '2026-07-07', SK);
  const f = falso([fila('20260707', 9, SK, 3, 3, 0, { aht: '0:7:0' })], { dia404: ['20260707'] });
  const r = await correr(f, '2026-07');
  assert.equal(r.estado, 'error');
  assert.equal(f.dias.length, 7, 'se detiene en el primer día que falla, sin reintento');
  assert.deepEqual(ahtDe(R, '2026-07-07', SK), { ahtSegundos: null, waitTimeSegundos: null });
});

test('AU9: solo la réplica de Aurora va día por día; el tope cuenta 31 consultas por mes', () => {
  assert.equal(D.DESTINOS.aurora_replica.skill7PorDia, true);
  for (const k of ['real', 'orlant_replica']) assert.ok(!D.DESTINOS[k].skill7PorDia, k);
  const src = require('fs').readFileSync(require('path').join(__dirname, '..', 'wolkvox-modulos.js'), 'utf8');
  assert.ok(src.includes("nombre === 'flujo_hora' && dest.skill7PorDia ? 31 * (1 + ((dest.skill7ReintentosMs || []).length))"));
});

test('AU10/AU11: 5 s entre las consultas de días seguidos (no antes del primero)', async () => {
  assert.equal(D.DESTINOS.aurora_replica.skill7EsperaMs, 5000); // AU11: mínimo 5 s (pedido del usuario)
  pausas.length = 0;
  const f = falso([]);
  const r = await correr(f, '2026-06');
  assert.equal(r.consultas, 30);
  assert.equal(pausas.length, 29);
  assert.ok(pausas.every((ms) => ms === 5000));
});


// ── Fase AU10 (usuario, 30/11/2026, dentro de la AU7-autorización): reintentos y «sin dato skill_7» ──
function falsoNoJson(filas, fallos) {
  // fallos: { 'AAAAMMDD': n } → ese día responde algo no JSON las primeras n veces (Infinity = siempre)
  const f = falso(filas);
  const base = f.fetch;
  const vistos = {};
  f.fetch = (url) => {
    const dia = new URL(url).searchParams.get('date_ini').slice(0, 8);
    vistos[dia] = (vistos[dia] || 0) + 1;
    if (fallos[dia] && vistos[dia] <= fallos[dia]) { f.dias.push(dia); return Promise.resolve({ status: 200, json: () => Promise.reject(new Error('no es JSON')) }); }
    return base(url);
  };
  return f;
}

test('AU10: un día que no es JSON se reintenta con 5, 15 y 30 s y, si responde, entra al mes', async () => {
  assert.deepEqual([...D.DESTINOS.aurora_replica.skill7ReintentosMs], [5000, 15000, 30000]);
  flujo(R, '2026-05-05', SK);
  pausas.length = 0;
  const f = falsoNoJson([fila('20260505', 9, SK, 3, 3, 0, { aht: '0:4:0', wait_time: '0:0:20' })], { '20260505': 2 });
  const r = await correr(f, '2026-05');
  assert.equal(r.estado, 'ok', r.detalle);
  assert.equal(r.consultas, 33);
  assert.deepEqual(pausas.slice(0, 7), [5000, 5000, 5000, 5000, 5000, 15000, 5000], 'días 1–4 con 5 s; el 5 se reintenta a los 5 y 15 s');
  assert.deepEqual(ahtDe(R, '2026-05-05', SK), { ahtSegundos: 240, waitTimeSegundos: null });
});

test('AU10: si sigue sin ser JSON tras 3 reintentos, ese día queda «sin dato skill_7» y el mes se guarda con los demás', async () => {
  flujo(R, '2026-04-03', SK);
  flujo(R, '2026-04-06', SK);
  db.prepare('UPDATE calidad_nivel_servicio_diario SET ahtSegundos = 111, waitTimeSegundos = 9 WHERE campana = ? AND fecha = ?').run(R, '2026-04-06');
  pausas.length = 0;
  const f = falsoNoJson([fila('20260403', 9, SK, 3, 3, 0, { aht: '0:2:0', wait_time: '0:0:05' }), fila('20260406', 9, SK, 3, 3, 0, { aht: '0:9:0' })], { '20260406': Infinity, '20260415': Infinity });
  const r = await correr(f, '2026-04');
  assert.equal(r.estado, 'parcial', r.detalle);
  assert.equal(r.consultas, 30 + 6);
  assert.deepEqual(r.diasSinDato, ['2026-04-06', '2026-04-15']);
  assert.match(r.detalle, /2026-04: sin dato skill_7 en 2 días \(06, 15; no es JSON tras 3 reintentos; su AHT y espera no se tocan\)/);
  assert.deepEqual(ahtDe(R, '2026-04-03', SK), { ahtSegundos: 120, waitTimeSegundos: null }, 'los demás días se guardan');
  assert.deepEqual(ahtDe(R, '2026-04-06', SK), { ahtSegundos: 111, waitTimeSegundos: 9 }, 'el día sin dato no se toca ni se inventa');
});

test('AU10: otros errores (404 con llamadas, tope) no se reintentan', async () => {
  flujo(R, '2026-03-02', SK);
  const f = falso([], { dia404: ['20260302'] });
  const r = await correr(f, '2026-03');
  assert.equal(r.estado, 'error');
  assert.equal(f.dias.length, 2);
  for (const k of ['real', 'orlant_replica']) assert.ok(!D.DESTINOS[k].skill7ReintentosMs, k);
});
