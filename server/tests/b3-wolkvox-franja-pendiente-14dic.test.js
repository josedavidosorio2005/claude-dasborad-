// b3-wolkvox-franja-pendiente-14dic.test.js — revisión del 11/12/2026 (B3): si la franja de las 7:00 llega mientras
// corre un «Ejecutar ahora» largo, ya no se pierde sin rastro. Queda pendiente y corre al liberarse (el mismo día de
// Colombia), con aviso en el Historial. Si para entonces ya cambió el día, queda «saltada» en el Historial. Los
// interruptores se leen de un stub que responde «apagado»: no se consulta Wolkvox ni se escribe nada. Datos INVENTADOS.
'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { db } = require('./helpers');
const auto = require('../wolkvox-auto');

function diferido() { let ok; const promesa = new Promise((r) => { ok = r; }); return { promesa, ok }; }
// Un «Ejecutar ahora» del ORLANT real que se queda esperando su interruptor (así el programador está ocupado).
function ejecutarAhoraLargo() {
  const d = diferido();
  const corrida = auto.ejecutarAhora({ db, destino: 'orlant_real', env: { NODE_ENV: 'test' }, leerInterruptor: () => d.promesa });
  return { soltar: async () => { d.ok(false); return corrida; } };
}
function programador(reloj, leidos, historial) {
  return auto.iniciar(db, {
    reloj: () => reloj.ahora, cadaMs: 3600 * 1000, env: { NODE_ENV: 'test' }, dormir: async () => {},
    leerInterruptor: async (_env, nombre) => { leidos.push(nombre); return false; },
    fetchImpl: () => { throw new Error('no debe consultar'); },
    logEvent: (_a, _t, _q, detalle) => historial.push(detalle),
  });
}
auto.asegurarTablas(db);

test('la franja de las 7:00 que llega con un «Ejecutar ahora» en curso corre al liberarse (mismo día) y lo avisa', async () => {
  const reloj = { ahora: new Date('2026-12-15T12:00:00Z') }; // 7:00 de Colombia
  const leidos = [], historial = [];
  const p = programador(reloj, leidos, historial);
  try {
    const largo = ejecutarAhoraLargo();
    assert.equal(await p.tick(), null);
    assert.deepEqual(leidos, [], 'ocupado: no corre nada a las 7:00');
    assert.equal((await largo.soltar()).estado, 'apagada');
    reloj.ahora = new Date('2026-12-15T13:10:00Z'); // 8:10: la hora de la franja ya pasó
    await p.tick();
    assert.ok(leidos.includes('WOLKVOX_ORLANT_AUTO_ACTIVO'), 'corrió la franja de las 7:00 del ORLANT real: ' + leidos.join(','));
    assert.ok(leidos.includes('WOLKVOX_REAL_ACTIVO'), 'y la del reloj de siempre (MOBILIZE real)');
    assert.ok(historial.some((h) => /2026-12-15 07/.test(h) && /tarde/.test(h)), 'queda en el Historial que corrió tarde');
    // Una sola vez: el minuto siguiente no la repite.
    const antes = leidos.length;
    reloj.ahora = new Date('2026-12-15T13:11:00Z');
    await p.tick();
    assert.equal(leidos.length, antes);
  } finally { p.detener(); }
});

test('si al liberarse ya cambió el día, la franja no corre y queda «saltada» en el Historial', async () => {
  const reloj = { ahora: new Date('2026-12-16T12:00:00Z') }; // 16/12, 7:00 de Colombia
  const leidos = [], historial = [];
  const p = programador(reloj, leidos, historial);
  try {
    const largo = ejecutarAhoraLargo();
    await p.tick();
    await largo.soltar();
    reloj.ahora = new Date('2026-12-17T08:00:00Z'); // 17/12, 3:00 de Colombia (ninguna franja)
    await p.tick();
    assert.deepEqual(leidos, [], 'no corre la franja de otro día');
    assert.ok(historial.some((h) => /2026-12-16 07/.test(h) && /saltada/.test(h)), historial.join(' | '));
  } finally { p.detener(); }
});
