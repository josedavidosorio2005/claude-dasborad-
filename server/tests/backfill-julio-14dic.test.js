// backfill-julio-14dic.test.js — backfill de julio de 2026 (autorización escrita del usuario, 14/12/2026; CLAUDE.md):
// «Ejecutar ahora» de un administrador puede llenar julio de 2026 del ORLANT real y de la Aurora real (lista cerrada
// D.BACKFILL), SOLO en las pestañas sin ninguna fila de julio; nunca toca una carga manual (ni el AHT de un Flujo
// manual). Junio de 2026 queda fuera (Wolkvox lo rechaza). Wolkvox FALSO y datos INVENTADOS.
'use strict';
const { test, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const { request, app, db, tokenFor, MASTER_PASSWORD } = require('./helpers');
const auto = require('../wolkvox-auto');
const D = require('../wolkvox-destinos');
const rutaWv = require('../routes/wolkvox');

const ENV = { NODE_ENV: 'test', WOLKVOX_ORLANT_TOKEN: 'TOKEN-FALSO-BACKFILL-no-es-real', WOLKVOX_ORLANT_SERVIDOR: 'servidorfalsobf', WOLKVOX_AURORA_TOKEN: 'TOKEN-FALSO-BACKFILL-AU-no-es-real', WOLKVOX_AURORA_SERVIDOR: 'servidorfalsobfau' };
process.env.WOLKVOX_ORLANT_TOKEN = ENV.WOLKVOX_ORLANT_TOKEN;
process.env.WOLKVOX_ORLANT_SERVIDOR = ENV.WOLKVOX_ORLANT_SERVIDOR;
const AHORA = new Date('2026-12-14T20:00:00Z');
const n = (sql, ...a) => db.prepare(sql).get(...a).n;
const ok = (c) => Promise.resolve({ status: 200, json: () => Promise.resolve(c) });
const s1 = (skill, rec, con) => ({ skill_name: skill, inbound_calls: String(rec), answer_calls: String(con), abandon_calls: String(rec - con), service_level_20seg: '80.0 %', asa: '7.0' });
function falso() {
  const f = { apis: [] };
  f.fetch = (url) => {
    const u = new URL(url); const api = u.searchParams.get('api'); const dia = u.searchParams.get('date_ini').slice(0, 8);
    const d = dia.slice(0, 4) + '-' + dia.slice(4, 6) + '-' + dia.slice(6, 8);
    f.apis.push(api);
    if (api === 'skill_1') return ok({ code: 200, msg: '2 records were found', data: [s1('CALL INBOUND ORLANT 3P', 10, 9), s1('WHATSAPP ORLANT 3P', 4, 4)] });
    if (api === 'skill_10') return ok({ code: 200, msg: '1 records were found', data: [{ skill_name: 'WHATSAPP ORLANT 3P', date: d + ' 09:10:00', answer_time: '95' }] });
    return ok({ code: 200, msg: '0 records were found', data: [] });
  };
  return f;
}
const cuenta = (apis) => apis.reduce((o, a) => { o[a] = (o[a] || 0) + 1; return o; }, {});
const correr = (f, extra) => auto.rellenarBackfill(Object.assign({
  db, destino: 'orlant_real', mes: '2026-07', modulo: 'todos', env: ENV, ahora: AHORA, fetchImpl: f.fetch, dormir: async () => {},
  leerInterruptor: async () => true, leerValor: async () => 'flujo,cdr,no_conectadas,whatsapp,whatsapp_nivel,ocupacion', logEvent: () => {}, actor: 'prueba',
}, extra || {}));
auto.asegurarTablas(db);
function limpiarJulio() {
  for (const t of ['calidad_nivel_servicio_diario', 'tipificaciones', 'llamadas_no_conectadas', 'whatsapp_tiempos']) db.prepare('DELETE FROM ' + t + " WHERE campana = 'ORLANT' AND substr(fecha, 1, 7) = '2026-07'").run();
  db.prepare("DELETE FROM trafico_whatsapp WHERE campana = 'ORLANT' AND substr(fechaInicio, 1, 7) = '2026-07'").run();
  db.prepare("DELETE FROM wolkvox_auto_corridas WHERE franja LIKE 'backfill %'").run();
}
beforeEach(limpiarJulio);

test('la lista cerrada: julio de 2026 del ORLANT real y de la Aurora real; ni junio, ni MOBILIZE, ni HLM', () => {
  assert.ok(D.backfillPermitido('orlant_real', '2026-07'));
  for (const m of ['flujo', 'cdr', 'no_conectadas', 'whatsapp', 'whatsapp_nivel', 'ocupacion', 'ocupacion_whatsapp']) assert.ok(D.backfillPermitido('orlant_real', '2026-07', m), m);
  assert.deepEqual(D.modulosBackfill('aurora_real', '2026-07').sort(), ['cdr', 'flujo', 'whatsapp', 'whatsapp_nivel']);
  assert.ok(!D.backfillPermitido('aurora_real', '2026-07', 'no_conectadas'));
  assert.ok(!D.backfillPermitido('orlant_real', '2026-06'), 'junio: Wolkvox lo rechaza');
  assert.ok(!D.backfillPermitido('real', '2026-07') && !D.backfillPermitido('hlm_castilla', '2026-07') && !D.backfillPermitido('orlant_replica', '2026-07'));
  // El corte de la consulta automática no cambia.
  assert.equal(D.DESTINOS.orlant_real.desdeMes, '2026-08');
  assert.deepEqual(auto.planDe({ mes: '2026-07', ahora: AHORA, destino: 'orlant_real' }), [], '«Ejecutar ahora» normal sigue sin julio');
  assert.equal(auto.planDe({ mes: '2026-07', ahora: AHORA, destino: 'orlant_real', backfill: 'cdr' })[0].dias.length, 31);
  assert.deepEqual(auto.planDe({ mes: '2026-06', ahora: AHORA, destino: 'orlant_real', backfill: 'cdr' }), []);
});

test('julio vacío: llena cada pestaña encendida, con las consultas esperadas', async () => {
  const f = falso();
  const r = await correr(f);
  assert.equal(r.estado, 'ok', r.detalle);
  assert.deepEqual(cuenta(f.apis), { skill_1: 31, cdr_1: 31, cdr_5: 1, skill_10: 1, chat_1: 2, agent_1: 31 });
  assert.equal(r.consultas, 97);
  assert.equal(n("SELECT COUNT(*) n FROM calidad_nivel_servicio_diario WHERE campana = 'ORLANT' AND substr(fecha, 1, 7) = '2026-07'"), 31);
  assert.equal(n("SELECT COUNT(*) n FROM whatsapp_tiempos WHERE campana = 'ORLANT' AND substr(fecha, 1, 7) = '2026-07'"), 1, 'skill_10: una consulta por mes');
  // Una vez por día y módulo: repetirlo hoy no consulta otra vez.
  const f2 = falso();
  await correr(f2);
  assert.deepEqual(f2.apis, []);
});

test('julio con carga manual: esas pestañas no se tocan (ni el AHT del Flujo manual) y quedan en el Historial', async () => {
  db.prepare("INSERT INTO calidad_nivel_servicio_diario (campana, fecha, skillName, totalLlamadas, contestadas, ahtSegundos, archivoNombre, cargadoPorNombre, createdAt) VALUES ('ORLANT', '2026-07-01', 'CALL INBOUND ORLANT 3P', 50, 45, 222, 'flujo-julio.xlsx', 'Prueba', '2026-07-02')").run();
  db.prepare("INSERT INTO tipificaciones (campana, canal, agente, fecha, tipificacion, skill, archivoNombre, cargadoPorNombre, createdAt) VALUES ('ORLANT', 'LLAMADAS', 'ASESORA INVENTADA', '2026-07-01 08:00:00', 'CITA', 'CALL INBOUND ORLANT 3P', 'tipif-julio.xlsx', 'Prueba', '2026-07-02')").run();
  const historial = [];
  const f = falso();
  const r = await correr(f, { logEvent: (_a, _t, _q, d) => historial.push(d) });
  assert.equal(r.estado, 'ok', r.detalle);
  const partes = Object.fromEntries(r.partes.map((p) => [p.modulo, p.estado]));
  assert.equal(partes.flujo, 'con_datos');
  assert.equal(partes.cdr, 'con_datos');
  assert.ok(!f.apis.includes('skill_1') && !f.apis.includes('cdr_1'), 'no consulta lo que no va a escribir');
  const fila = db.prepare("SELECT totalLlamadas t, ahtSegundos a, archivoNombre f FROM calidad_nivel_servicio_diario WHERE campana = 'ORLANT' AND substr(fecha, 1, 7) = '2026-07'").all();
  assert.deepEqual(fila, [{ t: 50, a: 222, f: 'flujo-julio.xlsx' }]);
  assert.equal(n("SELECT COUNT(*) n FROM tipificaciones WHERE campana = 'ORLANT' AND canal = 'LLAMADAS' AND substr(fecha, 1, 7) = '2026-07'"), 1);
  assert.ok(historial.some((h) => /Backfill \(mes 2026-07\) · ORLANT · flujo · ya tiene 1 filas/.test(h)), historial.join(' | '));
  assert.ok(f.apis.includes('skill_10'), 'las pestañas vacías sí se llenan');
});

test('si alguien carga algo a mano mientras se consulta, no se escribe encima', async () => {
  const f = falso();
  const fetchOrig = f.fetch;
  f.fetch = (url) => {
    if (new URL(url).searchParams.get('api') === 'skill_10') {
      db.prepare("INSERT INTO whatsapp_tiempos (campana, skill, fecha, hora, segundos, archivoNombre, cargadoPorNombre, createdAt) VALUES ('ORLANT', 'WHATSAPP ORLANT 3P', '2026-07-03', 9, 40, 'nivel-julio.xlsx', 'Prueba', '2026-07-04')").run();
    }
    return fetchOrig(url);
  };
  await correr(f, { modulo: 'whatsapp_nivel' });
  assert.deepEqual(db.prepare("SELECT segundos s, archivoNombre a FROM whatsapp_tiempos WHERE campana = 'ORLANT' AND substr(fecha, 1, 7) = '2026-07'").all(), [{ s: 40, a: 'nivel-julio.xlsx' }]);
});

test('apagado, junio o un módulo fuera de la lista: no consulta', async () => {
  const f = falso();
  assert.equal((await correr(f, { leerInterruptor: async () => false })).estado, 'apagada');
  assert.equal((await correr(f, { mes: '2026-06' })).estado, 'no_permitido');
  assert.equal((await correr(f, { destino: 'aurora_real', modulo: 'no_conectadas' })).estado, 'no_permitido');
  assert.deepEqual(f.apis, []);
});

test('ruta: julio por «Ejecutar ahora» va por el backfill; solo el administrador completo', async () => {
  if (!auto.planMes('2026-07')) return; // pasado julio de 2027 el mes ya no es de los últimos 12
  rutaWv._reiniciarEspera();
  const apis = [];
  app.locals.wolkvoxInterruptor = async () => true;
  app.locals.wolkvoxValor = async () => 'whatsapp_nivel';
  app.locals.wolkvoxDormir = async () => {};
  app.locals.wolkvoxFetch = (url) => { apis.push(new URL(url).searchParams.get('api')); return ok({ code: 200, msg: '0 records were found', data: [] }); };
  const admin = await tokenFor('admin', MASTER_PASSWORD);
  const r = await request(app).post('/api/wolkvox/auto/ejecutar').set({ Authorization: 'Bearer ' + admin }).send({ campana: 'ORLANT', mes: '2026-07', modulo: 'todos' });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.deepEqual(apis, ['skill_10'], 'solo lo encendido y vacío');
  assert.match(r.body.detalle, /flujo: apagado/);
});
