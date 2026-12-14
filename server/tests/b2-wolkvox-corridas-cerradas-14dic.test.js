// b2-wolkvox-corridas-cerradas-14dic.test.js — revisión del 11/12/2026 (B2): una corrida (Flujo) o un módulo que se cae
// con un error que no es de Wolkvox ya no queda en «corriendo» para siempre: queda en «error», con detalle (campaña y
// código del error, nunca datos) y en el Historial, y el error se sigue lanzando. Al arrancar el programador, las
// corridas que quedaron «corriendo» (un reinicio por deploy a mitad de corrida) se cierran igual. Se simula con un `env`
// cuyo token lanza al leerse (después de abrir la corrida). Sin red y sin consultar Wolkvox. Datos INVENTADOS.
'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { db } = require('./helpers');
const auto = require('../wolkvox-auto');
const M = require('../wolkvox-modulos');

const ENV = new Proxy({ NODE_ENV: 'test' }, {
  get(t, k) {
    if (k === 'WOLKVOX_MOBILIZE_TOKEN') throw new TypeError('falla simulada (no es de Wolkvox)');
    return t[k];
  },
});
const fila = (franja) => db.prepare('SELECT estado, fin, detalle FROM wolkvox_auto_corridas WHERE franja = ?').get(franja);
const AHORA = new Date('2026-12-15T12:00:00Z');
auto.asegurarTablas(db);

test('Flujo: la corrida que se cae queda en «error», con detalle y en el Historial (y el error sigue)', async () => {
  const historial = [];
  const logEvent = (accion, _t, _a, detalle) => historial.push({ accion, detalle });
  await assert.rejects(
    auto.correrUnaVez({ db, env: ENV, ahora: AHORA, franja: 'b2 prueba flujo real', destino: 'real', logEvent, fetchImpl: () => { throw new Error('no debe consultar'); } }),
    TypeError,
  );
  const f = fila('b2 prueba flujo real');
  assert.equal(f.estado, 'error');
  assert.ok(f.fin, 'con hora de fin');
  assert.match(f.detalle, /^MOBILIZE · skill_1 · error interno \(TypeError\)/);
  assert.ok(!/falla simulada/.test(f.detalle), 'solo el código, nunca el mensaje');
  assert.ok(historial.some((h) => h.accion === 'WOLKVOX_AUTO' && /error interno/.test(h.detalle)));
});

test('módulo: el que se cae queda en «error», con detalle y en el Historial (y el error sigue)', async () => {
  const historial = [];
  const logEvent = (accion, _t, _a, detalle) => historial.push({ accion, detalle });
  await assert.rejects(
    M.correrModulo('cdr', { db, env: ENV, ahora: AHORA, franja: 'b2 prueba mod real', destino: 'real', logEvent, fetchImpl: () => { throw new Error('no debe consultar'); } }),
    TypeError,
  );
  const f = fila('b2 prueba mod real cdr');
  assert.equal(f.estado, 'error');
  assert.ok(f.fin);
  assert.match(f.detalle, /^MOBILIZE · cdr \(cdr_1\) · error interno \(TypeError\)/);
  assert.ok(historial.some((h) => h.accion === 'WOLKVOX_MODULO' && /error interno/.test(h.detalle)));
});

test('al arrancar, las corridas que quedaron «corriendo» se cierran en «error» y quedan en el Historial', () => {
  const ins = db.prepare('INSERT INTO wolkvox_auto_corridas (franja, inicio, estado) VALUES (?, ?, ?)');
  ins.run('2026-12-14 07 orlant real', '2026-12-14T12:00:01.000Z', 'corriendo');
  ins.run('2026-12-14 07 orlant real cdr', '2026-12-14T12:00:09.000Z', 'corriendo');
  ins.run('2026-12-14 13 real', '2026-12-14T18:00:01.000Z', 'corriendo');
  const historial = [];
  const p = auto.iniciar(db, { cadaMs: 3600 * 1000, logEvent: (accion, _t, _a, detalle) => historial.push({ accion, detalle }) });
  p.detener();
  for (const [franja, campana] of [['2026-12-14 07 orlant real', 'ORLANT'], ['2026-12-14 07 orlant real cdr', 'ORLANT'], ['2026-12-14 13 real', 'MOBILIZE']]) {
    const f = fila(franja);
    assert.equal(f.estado, 'error', franja);
    assert.ok(f.fin, franja);
    assert.ok(f.detalle.startsWith(campana + ' · '), franja + ': ' + f.detalle);
    assert.match(f.detalle, /se reinició/);
  }
  assert.equal(historial.filter((h) => /se reinició/.test(h.detalle)).length, 3);
  assert.equal(db.prepare("SELECT COUNT(*) n FROM wolkvox_auto_corridas WHERE estado = 'corriendo'").get().n, 0);
});
