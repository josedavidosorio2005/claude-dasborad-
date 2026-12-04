'use strict';
// edwin04dic-li-flujo-api.test.js — Pedido de Edwin (reunión del 04/12/2026, Aurora real), con autorización escrita del
// usuario: «Gestión líneas internas» › Flujo WhatsApp de entrada desde la API, SIN consultas nuevas: de la misma
// respuesta de skill_1 que ya pide el Flujo de la Aurora real, las skills que empiezan por «AREA», un registro por día y
// por área, leídas con el mismo lector de la carga manual (los botones de área siguen funcionando). Se enciende con
// «lineas_internas» en WOLKVOX_AURORA_REAL_MODULOS. Solo desde diciembre; noviembre (manual) no cambia.
// Token, servidor, skills y cifras INVENTADOS.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { db, app, request, tokenFor, MASTER_PASSWORD } = require('./helpers');
const auto = require('../wolkvox-auto');
const D = require('../wolkvox-destinos');
const LIA = require('../wolkvox-lineas-internas');
const LI = require('../../public/js/lineas-internas-logic.js');

const AU = 'CLINICA AURORA';
const SRV = 'servidorfalsoli04dic';
const ENV = { NODE_ENV: 'test', WOLKVOX_AURORA_TOKEN: 'TOKEN-FALSO-LI04-no-es-real', WOLKVOX_AURORA_SERVIDOR: SRV, WOLKVOX_AURORA_REAL_ACTIVO: '1' };
const conLista = (v) => Object.assign({}, ENV, { WOLKVOX_AURORA_REAL_MODULOS: v });

// skill_1 de un día: la línea de entrada, una cola de WhatsApp y tres áreas (una con tilde y minúsculas, una nueva).
function skill1(d) {
  const dia = Number(d.slice(8, 10));
  return { code: 200, msg: '6 records were found', data: [
    { skill_id: '4009', skill_name: 'LINEA DE ENTRADA', inbound_calls: '10', answer_calls: '9', abandon_calls: '1', service_level_20seg: '90.0 %', asa: '12.6' },
    { skill_id: '50', skill_name: 'WHATSAPP', inbound_calls: '5', answer_calls: '5', abandon_calls: '0' },
    { skill_id: '4165', skill_name: 'AREA FARMACIA', inbound_calls: String(6 + dia), answer_calls: '6', abandon_calls: String(dia), service_level_20seg: '85.5 %' },
    { skill_id: '4169', skill_name: 'Área Patología', inbound_calls: '3', answer_calls: '3', abandon_calls: '0', service_level_20seg: '100 %' },
    { skill_id: '4999', skill_name: 'AREA NUEVA FICTICIA', inbound_calls: '2', answer_calls: '1', abandon_calls: '1' },
    { skill_id: '4170', skill_name: 'AREA ENFERMERIA', inbound_calls: '0', answer_calls: '0', abandon_calls: '0' }, // sin llamadas: no entra
  ] };
}
function wolkvoxFalso() {
  const f = { log: [] };
  f.fetch = async (url) => {
    const u = new URL(url);
    const api = u.searchParams.get('api');
    const ini = u.searchParams.get('date_ini').slice(0, 8);
    f.log.push(api + ' ' + ini + '-' + u.searchParams.get('date_end').slice(0, 8));
    const d = ini.slice(0, 4) + '-' + ini.slice(4, 6) + '-' + ini.slice(6, 8);
    const cuerpo = api === 'skill_1' ? skill1(d) : { code: 200, msg: '0 records were found', data: [] };
    return { status: 200, json: () => Promise.resolve(cuerpo) };
  };
  return f;
}
async function tickEn(iso, env, f) {
  const p = auto.iniciar(db, { reloj: () => new Date(iso), cadaMs: 3600 * 1000, env, fetchImpl: f.fetch, logEvent: () => {}, dormir: async () => {} });
  try { await p.tick(); } finally { p.detener(); }
}
const li = (desde, hasta) => db.prepare('SELECT fecha, skill, total, contestadas, abandonadas, nivelServicio, archivoNombre FROM aurora_li_flujo WHERE campana = ? AND fecha BETWEEN ? AND ? ORDER BY fecha, skill').all(AU, desde, hasta);
const insManual = db.prepare(`INSERT INTO aurora_li_flujo (campana, mes, fecha, skill, total, contestadas, abandonadas, nivelServicio, archivoNombre, cargadoPorNombre, createdAt)
  VALUES (?, ?, ?, ?, ?, ?, ?, NULL, 'Carga manual inventada', 'Prueba LI04', '01/12/2026 08:00:00')`);

test('la Aurora real (y solo ella) tiene líneas internas; se encienden con «lineas_internas» en su lista', () => {
  assert.deepEqual({ ...D.DESTINOS.aurora_real.lineasInternas }, { prefijoFlujo: 'AREA' });
  for (const k of Object.keys(D.DESTINOS).filter((k) => k !== 'aurora_real')) assert.ok(!D.DESTINOS[k].lineasInternas, k);
  const d = D.DESTINOS.aurora_real;
  assert.equal(LIA.enLista(d, 'flujo,cdr,whatsapp,lineas_internas'), true);
  assert.equal(LIA.enLista(d, ' flujo , LINEAS_INTERNAS '), true);
  assert.equal(LIA.enLista(d, 'flujo,cdr,whatsapp,whatsapp_nivel'), false);
  assert.equal(LIA.enLista(d, undefined), false);
  assert.equal(LIA.enLista(D.DESTINOS.orlant_real, 'flujo,lineas_internas'), false, 'ORLANT no tiene líneas internas');
  // Las áreas: el nombre EMPIEZA por «AREA» (como palabra), sin distinguir mayúsculas ni tildes.
  for (const n of ['AREA FARMACIA', 'Área Patología', 'area enfermeria', '  AREA   REPORTES MEDICOS ']) assert.equal(LIA.esSkillArea(d, n), true, n);
  for (const n of ['LINEA DE ENTRADA', 'WHATSAPP', 'AREAS INVENTADAS', 'SUBAREA FICTICIA', '', null]) assert.equal(LIA.esSkillArea(d, n), false, String(n));
});

test('7:00 del 02/12 SIN «lineas_internas»: las mismas consultas de siempre y la pestaña no cambia', async () => {
  const f = wolkvoxFalso();
  await tickEn('2026-12-02T12:00:00Z', conLista('flujo'), f);
  assert.deepEqual(f.log, ['skill_1 20261201-20261201']);
  assert.deepEqual(li('2026-12-01', '2026-12-31'), []);
  db.prepare("DELETE FROM wolkvox_auto_corridas WHERE franja LIKE '2026-12-02 07%'").run();
});

test('7:00 del 02/12 CON «lineas_internas»: un registro por día y por área del mismo skill_1 (0 consultas nuevas); noviembre y los otros días no cambian', async () => {
  insManual.run(AU, '2026-11', '2026-11-28', '4165', 40, 38, 2); // noviembre: manual, no se toca
  insManual.run(AU, '2026-12', '2026-12-01', '4169', 99, 99, 0); // el mismo día que trae la API: se reemplaza
  insManual.run(AU, '2026-12', '2026-12-03', '4166', 7, 7, 0); // otro día de diciembre: se queda
  const noviembre = JSON.stringify(li('2026-11-01', '2026-11-30'));
  const f = wolkvoxFalso();
  await tickEn('2026-12-02T12:00:00Z', conLista('flujo,lineas_internas'), f);
  assert.deepEqual(f.log, ['skill_1 20261201-20261201'], 'la misma consulta de siempre: 0 nuevas');
  assert.deepEqual(li('2026-12-01', '2026-12-01').map((r) => [r.skill, r.total, r.contestadas, r.abandonadas, r.nivelServicio, r.archivoNombre]), [
    ['4165', 7, 6, 1, 85.5, 'API Wolkvox (skill_1)'],
    ['4169', 3, 3, 0, 100, 'API Wolkvox (skill_1)'],
    ['AREA NUEVA FICTICIA', 2, 1, 1, null, 'API Wolkvox (skill_1)'],
  ], 'áreas con la clave de la carga manual; una nueva sale con su nombre; la de 0 llamadas no entra');
  assert.deepEqual(li('2026-12-03', '2026-12-03').map((r) => [r.skill, r.total, r.archivoNombre]), [['4166', 7, 'Carga manual inventada']], 'otro día: igual');
  assert.equal(JSON.stringify(li('2026-11-01', '2026-11-30')), noviembre, 'noviembre: igual');
  // El Flujo de la Aurora real sigue solo con LINEA DE ENTRADA.
  assert.deepEqual(db.prepare("SELECT skillName FROM calidad_nivel_servicio_diario WHERE campana = ? AND fecha = '2026-12-01'").all(AU).map((r) => r.skillName), ['LINEA DE ENTRADA']);
  // Respaldo del mes antes de reemplazar (para «Deshacer»).
  assert.ok(db.prepare("SELECT COUNT(*) n FROM cargas_versiones WHERE tabla = 'aurora_li_flujo' AND campana = ? AND mes = '2026-12'").get(AU).n >= 1);
  // El Historial (registro de la corrida) dice qué escribió y los códigos de las áreas que vio skill_1.
  const det = db.prepare("SELECT detalle FROM wolkvox_auto_corridas WHERE franja LIKE '2026-12-02 07%aurora real%'").get().detalle;
  assert.match(det, /líneas internas \(Flujo WhatsApp de entrada\): 3 filas día-área \(12 recibidos, 3 áreas\), reemplazó 1, con respaldo/);
  assert.match(det, /áreas en Wolkvox: 4165 AREA FARMACIA, 4169 Área Patología, 4170 AREA ENFERMERIA, 4999 AREA NUEVA FICTICIA/);
});

test('los botones de área siguen funcionando con lo que guardó la API (ruta de datos de la pestaña)', async () => {
  const token = await tokenFor('admin', MASTER_PASSWORD);
  const r = await request(app).get('/api/calidad/aurora-li-flujo/datos').query({ campana: AU }).set('Authorization', 'Bearer ' + token);
  assert.equal(r.status, 200);
  const botones = LI.liBotonesFlujo(r.body.filas, ['2026-12']);
  const con = Object.fromEntries(botones.map((b) => [b.v, b.conDatos]));
  assert.equal(con['4165'], true, 'Área Farmacia');
  assert.equal(con['4169'], true, 'Área Patología');
  assert.equal(con['4166'], true, 'Área Programación (la carga manual del 03/12)');
  assert.equal(con['AREA NUEVA FICTICIA'], true, 'una área nueva sale como botón con su nombre');
  const farmacia = LI.liFlujoSerie(r.body.filas, ['2026-12'], '4165');
  assert.deepEqual(farmacia.puntos.map((p) => [p.etiqueta, p.total]), [['2026-12-01', 7]], 'una barra por día del área');
});

test('«Ejecutar ahora» (01/12 a ayer) con «lineas_internas»: días 1 a 3 sin consultas extra; sin la marca, nada', async () => {
  const base = {
    db, env: ENV, logEvent: () => {}, dormir: async () => {}, destino: D.DESTINOS.aurora_real, ahora: new Date('2026-12-04T15:00:00Z'),
    leerInterruptor: async (env, nombre) => nombre === 'WOLKVOX_AURORA_REAL_ACTIVO',
  };
  const sin = wolkvoxFalso();
  db.prepare("DELETE FROM aurora_li_flujo WHERE campana = ? AND fecha >= '2026-12-01'").run(AU);
  let r = await auto.ejecutarAhora(Object.assign({}, base, { fetchImpl: sin.fetch, leerValor: async () => 'flujo' }));
  assert.equal(r.estado, 'ok', r.detalle);
  assert.deepEqual(li('2026-12-01', '2026-12-31'), [], 'sin la marca no escribe');
  await new Promise((ok) => setTimeout(ok, 3));
  const con = wolkvoxFalso();
  r = await auto.ejecutarAhora(Object.assign({}, base, { fetchImpl: con.fetch, leerValor: async () => 'flujo,lineas_internas' }));
  assert.equal(r.estado, 'ok', r.detalle);
  assert.deepEqual(con.log, sin.log, 'las mismas consultas con y sin líneas internas');
  assert.deepEqual(con.log, ['skill_1 20261201-20261201', 'skill_1 20261202-20261202', 'skill_1 20261203-20261203']);
  assert.deepEqual(li('2026-12-01', '2026-12-31').filter((x) => x.skill === '4165').map((x) => [x.fecha, x.total, x.abandonadas]), [['2026-12-01', 7, 1], ['2026-12-02', 8, 2], ['2026-12-03', 9, 3]]);
  // «Ejecutar ahora» de un módulo suelto (todos) también lleva la marca al Flujo.
  await new Promise((ok) => setTimeout(ok, 3));
  db.prepare("DELETE FROM aurora_li_flujo WHERE campana = ? AND fecha >= '2026-12-01'").run(AU);
  r = await auto.ejecutarAhora(Object.assign({}, base, { fetchImpl: wolkvoxFalso().fetch, leerValor: async () => 'flujo,lineas_internas', modulo: 'todos' }));
  assert.equal(r.estado, 'ok', r.detalle);
  assert.equal(li('2026-12-01', '2026-12-31').length, 9, '3 días × 3 áreas');
});

test('el ORLANT real con «lineas_internas» en su lista no escribe líneas internas de Aurora', async () => {
  const antes = db.prepare('SELECT COUNT(*) n FROM aurora_li_flujo').get().n;
  const env = { NODE_ENV: 'test', WOLKVOX_ORLANT_TOKEN: 'TOKEN-FALSO-LI04-ORL', WOLKVOX_ORLANT_SERVIDOR: SRV, WOLKVOX_ORLANT_AUTO_ACTIVO: '1', WOLKVOX_ORLANT_AUTO_MODULOS: 'flujo,lineas_internas' };
  await tickEn('2026-12-03T12:00:00Z', env, wolkvoxFalso());
  assert.equal(db.prepare('SELECT COUNT(*) n FROM aurora_li_flujo').get().n, antes);
});
