// festivo-sin-contestadas-09dic.test.js — revisión del 09/12/2026. El 08/12 (festivo) la corrida de las 7:00 marcó
// «error http 404» en cdr_5 y skill_10 del ORLANT real y en skill_10 de la Aurora real. Ese día hubo llamadas pero
// ninguna contestada y ningún WhatsApp contestado: no había nada que traer. Ahora ese 404 de UN día sin nada contestado
// cuenta como «sin registros» (sin escribir nada). Con algo contestado, en un tramo de varios días o con un 403, sigue
// siendo error. Wolkvox FALSO y datos INVENTADOS.
'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { db } = require('./helpers');
const auto = require('../wolkvox-auto');
const M = require('../wolkvox-modulos');
const D = require('../wolkvox-destinos');

auto.asegurarTablas(db);
const ENV = {
  NODE_ENV: 'test',
  WOLKVOX_ORLANT_TOKEN: 'TOKEN-FALSO-09DIC-no-es-real', WOLKVOX_ORLANT_SERVIDOR: 'servidorfalso09dic',
  WOLKVOX_ORLANT_AUTO_ACTIVO: '1', WOLKVOX_ORLANT_AUTO_MODULOS: 'flujo,cdr,no_conectadas,whatsapp,whatsapp_nivel',
  WOLKVOX_AURORA_TOKEN: 'TOKEN-FALSO-09DIC-AURORA-no-es-real', WOLKVOX_AURORA_SERVIDOR: 'servidorfalso09dica',
  WOLKVOX_AURORA_REAL_ACTIVO: '1', WOLKVOX_AURORA_REAL_MODULOS: 'flujo,cdr,whatsapp,whatsapp_nivel',
};
const O = 'ORLANT', A = 'CLINICA AURORA';
if (!db.prepare('SELECT 1 FROM clientes_registro WHERE nombre = ?').get(A)) {
  const cols = db.prepare('PRAGMA table_info(clientes_registro)').all().map((c) => c.name);
  const fila = { nombre: A, createdAt: '2026-12-09T00:00:00Z', creadoEn: '2026-12-09T00:00:00Z' };
  const usar = Object.keys(fila).filter((k) => cols.includes(k));
  db.prepare('INSERT INTO clientes_registro (' + usar.join(', ') + ') VALUES (' + usar.map(() => '?').join(', ') + ')').run(...usar.map((k) => fila[k]));
}
let llamadasWolkvox = 0;
const respuesta = (status) => () => { llamadasWolkvox++; return Promise.resolve({ status, json: () => Promise.resolve({ code: status, msg: 'Not found' }) }); };
const flujo = (campana, dia, skill, total, cont) => db.prepare("INSERT INTO calidad_nivel_servicio_diario (campana, fecha, skillName, totalLlamadas, contestadas, createdAt) VALUES (?, ?, ?, ?, ?, 'x')").run(campana, dia, skill, total, cont);
const wa = (campana, dia, cola, total, cont) => db.prepare("INSERT INTO trafico_whatsapp (campana, colaWhatsapp, fechaInicio, fechaFin, totalWhatsapp, contestados, createdAt) VALUES (?, ?, ?, ?, ?, ?, 'x')").run(campana, cola, dia, dia, total, cont);
let n = 0;
// Un día: la corrida programada de las 7:00 (12:00 UTC) del día siguiente, que pide el día anterior (Fase N22).
// Con `hasta`: «Ejecutar ahora» por una tanda de días de un mes cerrado.
const correr = (modulo, destino, desde, hasta, fetchImpl) => {
  const manana = new Date(new Date(desde + 'T12:00:00Z').getTime() + 86400000);
  const plan = hasta ? { mes: desde.slice(0, 7), desde, hasta, ahora: new Date('2026-12-09T15:00:00Z') } : { programada: true, ahora: manana };
  return M.correrModulo(modulo, Object.assign({
    db, env: ENV, fetchImpl: fetchImpl || respuesta(404), logEvent: () => {}, destino, dormir: async () => {}, franja: 'prueba 09dic ' + (++n),
  }, plan));
};

test('ORLANT real, festivo con llamadas y WhatsApp sin contestar: el 404 de cdr_5 y skill_10 = sin registros, sin escribir', async () => {
  const dia = '2026-12-08';
  flujo(O, dia, 'CALL INBOUND ORLANT GENERAL', 2, 0);
  flujo(O, dia, 'CALL INBOUND ORLANT 3P', 3, 0);
  flujo(O, dia, 'CANCELACIONES Y REPROGRAMACION', 4, 4); // manual: no cuenta (como la Fase N18)
  wa(O, dia, 'WHATSAPP ORLANT 3P', 10, 0);
  db.prepare("INSERT INTO whatsapp_tiempos (campana, skill, fecha, hora, segundos, archivoNombre, cargadoPorNombre, createdAt) VALUES (?, 'WHATSAPP ORLANT 3P', ?, 9, 30, 'manual', 'Prueba 09dic', 'x')").run(O, dia);
  const antes = db.prepare('SELECT COUNT(*) n FROM whatsapp_tiempos WHERE campana = ? AND fecha = ?').get(O, dia).n;
  const r1 = await correr('no_conectadas', 'orlant_real', dia);
  assert.equal(r1.estado, 'ok', r1.detalle);
  assert.match(r1.detalle, /día 08 sin llamadas ni WhatsApp contestados \(festivo o sin atención\): Wolkvox respondió 404, sin cambios/);
  const r2 = await correr('whatsapp_nivel', 'orlant_real', dia);
  assert.equal(r2.estado, 'ok', r2.detalle);
  assert.match(r2.detalle, /día 08 sin llamadas ni WhatsApp contestados/);
  assert.equal(db.prepare('SELECT COUNT(*) n FROM whatsapp_tiempos WHERE campana = ? AND fecha = ?').get(O, dia).n, antes, 'no borra ni escribe tiempos');
  assert.equal(db.prepare("SELECT COUNT(*) n FROM llamadas_no_conectadas WHERE campana = ? AND substr(fecha,1,10) = ?").get(O, dia).n, 0);
});

test('Aurora real, festivo (3 llamadas, 0 contestadas, sin WhatsApp guardado aún): el 404 de skill_10 = sin registros', async () => {
  const dia = '2026-12-08';
  flujo(A, dia, 'LINEA DE ENTRADA', 3, 0);
  const r = await correr('whatsapp_nivel', D.DESTINOS.aurora_real, dia);
  assert.equal(r.estado, 'ok', r.detalle);
  assert.match(r.detalle, /día 08 sin llamadas ni WhatsApp contestados/);
});

test('con una sola llamada contestada, o con WhatsApp contestados, el 404 sigue siendo error', async () => {
  flujo(O, '2026-12-03', 'CALL INBOUND ORLANT 3P', 10, 1);
  assert.equal((await correr('no_conectadas', 'orlant_real', '2026-12-03')).estado, 'error');
  assert.equal((await correr('whatsapp_nivel', 'orlant_real', '2026-12-03')).estado, 'error');
  flujo(O, '2026-12-04', 'CALL INBOUND ORLANT 3P', 5, 0);
  wa(O, '2026-12-04', 'WHATSAPP ORLANT GENERAL', 6, 2);
  assert.equal((await correr('whatsapp_nivel', 'orlant_real', '2026-12-04')).estado, 'error', 'WhatsApp contestados ese día');
  assert.equal((await correr('no_conectadas', 'orlant_real', '2026-12-04')).estado, 'error');
});

test('en un tramo de varios días o con un 403: sigue siendo error', async () => {
  // (Un día sin ninguna fila del Flujo ya contaba como «sin registros» desde la Fase N12: no cambia.)
  // Tramo de varios días («Ejecutar ahora»): aunque los días no tengan contestadas, la regla es solo para UN día.
  flujo(O, '2026-11-05', 'CALL INBOUND ORLANT 3P', 2, 0);
  flujo(O, '2026-11-06', 'CALL INBOUND ORLANT 3P', 1, 0);
  assert.equal((await correr('no_conectadas', 'orlant_real', '2026-11-05', '2026-11-06')).estado, 'error');
  // Un 403 siempre para, aunque el día no tenga contestadas.
  assert.equal((await correr('whatsapp_nivel', 'orlant_real', '2026-12-08', null, respuesta(403))).estado, 'error');
});

test('cdr_1 no cambia: un 404 que no es «Validate dates entered» en un día sin contestadas (pero con llamadas) sigue siendo error', async () => {
  flujo(O, '2026-11-30', 'CALL INBOUND ORLANT 3P', 2, 0);
  const r = await correr('cdr', 'orlant_real', '2026-11-30', '2026-11-30');
  assert.equal(r.estado, 'error', r.detalle);
  assert.ok(llamadasWolkvox > 0);
});
