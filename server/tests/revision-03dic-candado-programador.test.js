// revision-03dic-candado-programador.test.js — Revisión del 03/12/2026: el programador (00:05, 7:00, 13:00) y
// «Ejecutar ahora» comparten el candado: nunca corren a la vez, ni en un sentido ni en el otro, así que no pueden
// duplicar consultas ni filas. Y si la franja programada llega con «Ejecutar ahora» en curso, no se pierde: corre en
// cuanto se suelta el candado. Sin Wolkvox (las corridas se quedan detenidas en la lectura del interruptor).
'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { db } = require('./helpers');
const auto = require('../wolkvox-auto');

const SIETE = new Date('2026-11-03T12:01:00Z'); // 7:01 en Colombia: franja de las 7:00
const ENV = { NODE_ENV: 'test' };
const sinWolkvox = () => { throw new Error('no debe consultar Wolkvox'); };
const tic = () => new Promise((ok) => setImmediate(ok));
function detenido() {
  let soltar; const espera = new Promise((ok) => { soltar = ok; });
  return { leer: async () => { await espera; return false; }, soltar: () => soltar() };
}
const corridasDe = (franja) => db.prepare('SELECT COUNT(*) n FROM wolkvox_auto_corridas WHERE franja LIKE ?').get(franja + '%').n;

test('con la corrida programada en curso, «Ejecutar ahora» responde «ocupada» y no consulta', async () => {
  const d = detenido();
  const prog = auto.iniciar(db, { reloj: () => SIETE, leerInterruptor: d.leer, fetchImpl: sinWolkvox, env: ENV, cadaMs: 3600000 });
  try {
    const enCurso = prog.tick();
    await tic();
    const r = await auto.ejecutarAhora({ db, env: ENV, destino: 'orlant_real', modulo: 'ocupacion', mes: '2026-10', fetchImpl: sinWolkvox, leerInterruptor: async () => true, leerValor: async () => 'ocupacion' });
    assert.equal(r.estado, 'ocupada');
    d.soltar();
    await enCurso;
    const despues = await auto.ejecutarAhora({ db, env: ENV, destino: 'orlant_real', fetchImpl: sinWolkvox, leerInterruptor: async () => false });
    assert.equal(despues.estado, 'apagada', 'al terminar la programada el candado queda libre');
  } finally { prog.detener(); }
});

test('con «Ejecutar ahora» en curso, la franja programada espera (sin consultar ni reservarse) y corre al soltarse', async () => {
  const d = detenido();
  const manual = auto.ejecutarAhora({ db, env: ENV, destino: 'orlant_real', fetchImpl: sinWolkvox, leerInterruptor: d.leer });
  await tic();
  let leidasProg = 0;
  const prog = auto.iniciar(db, { reloj: () => SIETE, leerInterruptor: async () => { leidasProg++; return false; }, fetchImpl: sinWolkvox, env: ENV, cadaMs: 3600000 });
  try {
    const antes = corridasDe('2026-11-03 07');
    assert.equal(await prog.tick(), null);
    assert.equal(leidasProg, 0, 'el programador no arranca mientras corre «Ejecutar ahora»');
    assert.equal(corridasDe('2026-11-03 07'), antes, 'ni reserva la franja');
    d.soltar();
    assert.equal((await manual).estado, 'apagada');
    await prog.tick();
    assert.ok(leidasProg > 0, 'la franja de las 7:00 corre en cuanto se suelta el candado (no se pierde)');
  } finally { prog.detener(); }
});
