// revision-02dic-etiqueta-tanda.test.js — Revisión de bugs (02/12/2026). «Ejecutar ahora» por tandas del ORLANT real:
// si se pide hasta un día que no existe (2026-09-31), la corrida usa los días reales (hasta el 30), pero el Historial
// repetía «2026-09-31». La etiqueta ahora dice los días reales de la tanda. Wolkvox FALSO y datos INVENTADOS.
'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { db } = require('./helpers');
const auto = require('../wolkvox-auto');

const ENV = { NODE_ENV: 'test', WOLKVOX_ORLANT_TOKEN: 'TOKEN-FALSO-REV02-no-es-real', WOLKVOX_ORLANT_SERVIDOR: 'servidorfalsorev02', WOLKVOX_ORLANT_AUTO_ACTIVO: '1', WOLKVOX_ORLANT_AUTO_MODULOS: 'flujo' };
auto.asegurarTablas(db);

test('Revisión 02/12: la tanda con un día inexistente sale en el Historial con sus días reales', async () => {
  const dias = [];
  const fetch = (url) => {
    dias.push(new URL(url).searchParams.get('date_ini').slice(0, 8));
    return Promise.resolve({ status: 200, json: () => Promise.resolve({ code: 200, msg: '0 records were found', data: [] }) });
  };
  const eventos = [];
  const logEvent = (accion, obj, quien, detalle) => eventos.push(String(detalle || ''));
  const r = await auto.ejecutarAhora({ db, env: ENV, ahora: new Date('2026-12-02T15:00:00Z'), fetchImpl: fetch, logEvent, destino: 'orlant_real', mes: '2026-09', desde: '2026-09-29', hasta: '2026-09-31', modulo: 'todos', leerInterruptor: async () => true, leerValor: async () => 'flujo', dormir: async () => {} });
  assert.ok(r && r.estado !== 'ocupada', 'la corrida se hizo');
  assert.deepEqual([...new Set(dias)], ['20260929', '20260930'], 'solo se consultan los días que existen');
  const texto = eventos.join(' | ');
  assert.match(texto, /2026-09-29 a 2026-09-30/, 'el Historial dice los días reales');
  assert.doesNotMatch(texto, /2026-09-31/, 'nunca un día que no existe');
});
