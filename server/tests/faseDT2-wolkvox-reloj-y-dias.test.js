// faseDT2-wolkvox-reloj-y-dias.test.js — 05/12/2026, día de deuda técnica (fallas).
//
// 1) El programador de la consulta automática leía la base (¿ya corrió esta franja?) fuera de su try: si esa lectura
//    fallaba, la promesa quedaba rechazada sin capturar y Node 24 cerraba el servidor. Ahora responde null, lo anota
//    y la franja se vuelve a revisar al minuto siguiente; el intervalo tampoco deja promesas sin capturar.
// 2) El Historial de ORLANT contaba «días» del AHT como día × skill (un día con 3 skills decía «3 días»).
'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { db } = require('./helpers');
const auto = require('../wolkvox-auto');
const M = require('../wolkvox-modulos');

// La base real, salvo que la consulta «¿ya corrió esta franja?» falla las primeras `fallas` veces.
function dbQueFalla(real, fallas) {
  const estado = { consultas: 0 };
  const proxy = new Proxy(real, {
    get(t, k) {
      if (k === 'prepare') {
        return (sql) => {
          if (/FROM wolkvox_auto_corridas WHERE franja = \?/.test(sql)) {
            estado.consultas++;
            if (fallas > 0) { fallas--; throw Object.assign(new Error('database is locked'), { name: 'SqliteError', code: 'SQLITE_BUSY' }); }
          }
          return t.prepare(sql);
        };
      }
      const v = t[k];
      return typeof v === 'function' ? v.bind(t) : v;
    },
  });
  return { proxy, estado };
}

async function conConsolaCapturada(fn) {
  const errores = [];
  const orig = console.error;
  console.error = (...a) => errores.push(a.join(' '));
  try { await fn(errores); } finally { console.error = orig; }
  return errores;
}

test('DT2: si la base falla al revisar la franja, tick responde null, lo anota y reintenta al minuto siguiente', async () => {
  const { proxy, estado } = dbQueFalla(db, 1);
  const ahora = new Date('2026-12-05T12:01:00Z'); // 7:01 en Colombia: franja de las 7:00
  const p = auto.iniciar(proxy, { env: {}, reloj: () => ahora, leerInterruptor: async () => false, cadaMs: 3600 * 1000 });
  try {
    const errores = await conConsolaCapturada(async () => {
      assert.equal(await p.tick(), null); // antes: la promesa se rechazaba
    });
    assert.equal(estado.consultas, 1);
    assert.equal(errores.length, 1);
    assert.match(errores[0], /no se pudo revisar la franja \(SqliteError\); se reintenta en el próximo minuto/);
    assert.doesNotMatch(errores[0], /locked/, 'solo el nombre del error, nunca el mensaje');
    // El minuto siguiente vuelve a revisar la misma franja (no quedó marcada como revisada).
    assert.equal(await p.tick(), null); // apagada: no corre ni deja rastro
    assert.equal(estado.consultas, 2);
    // Ya revisada: no vuelve a consultar la base en la misma franja.
    assert.equal(await p.tick(), null);
    assert.equal(estado.consultas, 2);
  } finally {
    p.detener();
  }
});

test('DT2: el intervalo nunca deja una promesa rechazada sin capturar', async () => {
  const rechazos = [];
  const alRechazo = (e) => rechazos.push(e);
  process.on('unhandledRejection', alRechazo);
  let p;
  try {
    const errores = await conConsolaCapturada(async () => {
      p = auto.iniciar(db, { env: {}, reloj: () => { throw Object.assign(new Error('reloj roto'), { name: 'RelojError' }); }, leerInterruptor: async () => false, cadaMs: 5 });
      await new Promise((ok) => setTimeout(ok, 60));
      p.detener();
      await new Promise((ok) => setTimeout(ok, 10));
    });
    assert.equal(rechazos.length, 0);
    assert.ok(errores.length >= 1);
    assert.ok(errores.every((x) => /\[wolkvox-auto\] error al revisar la franja \(RelojError\)/.test(x)), errores.join(' | '));
  } finally {
    if (p) p.detener();
    process.removeListener('unhandledRejection', alRechazo);
  }
});

test('DT2: el AHT cuenta días distintos (ORLANT: clave día|skill; Aurora: día)', () => {
  const orlant = new Map([['2026-12-04|CALL INBOUND ORLANT 3P', { n: 3, s: 600 }], ['2026-12-04|CALL INBOUND ORLANT GENERAL', { n: 2, s: 400 }], ['2026-12-04|REGIMEN ESPECIALES', { n: 1, s: 100 }]]);
  assert.equal(M.diasDeAht(orlant), 1);
  orlant.set('2026-12-05|REGIMEN ESPECIALES', { n: 1, s: 90 });
  assert.equal(M.diasDeAht(orlant), 2);
  assert.equal(M.diasDeAht(new Map([['2026-08-03', { n: 1, s: 1 }], ['2026-08-04', { n: 2, s: 2 }]])), 2);
  assert.equal(M.diasDeAht(new Map()), 0);
});
