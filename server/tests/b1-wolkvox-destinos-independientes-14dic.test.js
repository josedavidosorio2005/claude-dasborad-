// b1-wolkvox-destinos-independientes-14dic.test.js — revisión del 11/12/2026 (B1): en la corrida automática, un error
// que no es de Wolkvox en un destino (base ocupada, disco lleno, un fallo del código) ya no cancela los destinos que
// siguen. Se simula con un `env` cuyo token del MOBILIZE real lanza al leerse (después de abrir su corrida): el ORLANT
// real, que va después a las 7:00, igual se intenta. Sin red: ORLANT no tiene token en el `env` (queda «omitida»), y
// nunca se consulta Wolkvox. Datos INVENTADOS.
'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { db } = require('./helpers');
const auto = require('../wolkvox-auto');

const AHORA = new Date('2026-12-15T12:00:00Z'); // 7:00 de Colombia
const BASE = { NODE_ENV: 'test', WOLKVOX_REAL_ACTIVO: '1', WOLKVOX_REAL_MODULOS: '', WOLKVOX_ORLANT_AUTO_ACTIVO: '1', WOLKVOX_ORLANT_AUTO_MODULOS: 'flujo' };
const ENV = new Proxy(BASE, {
  get(t, k) {
    if (k === 'WOLKVOX_MOBILIZE_TOKEN') throw new TypeError('falla simulada (no es de Wolkvox)');
    return t[k];
  },
});
const fila = (franja) => db.prepare('SELECT estado, detalle FROM wolkvox_auto_corridas WHERE franja = ?').get(franja);

test('un error que no es de Wolkvox en el MOBILIZE real no cancela el ORLANT real de la misma franja', async () => {
  auto.asegurarTablas(db);
  const historial = [];
  const fetchs = [];
  const p = auto.iniciar(db, {
    reloj: () => AHORA, cadaMs: 3600 * 1000, env: ENV, dormir: async () => {},
    fetchImpl: (url) => { fetchs.push(url); throw new Error('no debe consultar'); },
    logEvent: (accion, _t, _a, detalle) => historial.push(accion + ' ' + detalle),
  });
  try { await p.tick(); } finally { p.detener(); }
  assert.ok(fila('2026-12-15 07 real'), 'el MOBILIZE real abrió su corrida (y falló)');
  const orl = fila('2026-12-15 07 orlant real');
  assert.ok(orl, 'el ORLANT real se intentó después de la falla del MOBILIZE real');
  assert.equal(orl.estado, 'omitida');
  assert.match(orl.detalle, /falta el token/);
  assert.equal(fetchs.length, 0, 'nunca se consultó Wolkvox');
  assert.ok(historial.some((h) => /MOBILIZE/.test(h) && /error interno/.test(h) && /siguió con los siguientes/.test(h)), 'la falla queda en el Historial');
});
