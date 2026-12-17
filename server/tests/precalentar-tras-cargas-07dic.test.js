'use strict';
// precalentar-tras-cargas-07dic.test.js — Primera apertura lenta de ORLANT (pedido del usuario, 07/12/2026): la caché
// de opciones (común a todos los usuarios) se precalienta en un hilo aparte, con una conexión de solo lectura,
// después del arranque y después de cada cambio de datos (cargas de Wolkvox o Excel), cuando los datos se quedan
// quietos. Solo se guarda si los datos no cambiaron mientras tanto. STA no lo dispara. Datos INVENTADOS.
const { test, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { EventEmitter } = require('events');
const { Worker } = require('worker_threads');
const { db, cleanup } = require('./helpers');
const { opcionesConCache, firmaDatos, guardarOpciones } = require('../cache-opciones');
const pre = require('../opciones-precalentar');

after(cleanup);

const esperar = (ms) => new Promise((ok) => setTimeout(ok, ms));
async function hasta(cond, maxMs = 4000) {
  const t0 = Date.now();
  while (!cond()) {
    if (Date.now() - t0 > maxMs) return false;
    await esperar(10);
  }
  return true;
}
let nFicticia = 0;
const subirVersion = () => db.prepare("INSERT INTO calidad_nivel_servicio_diario (campana, fecha, skillName, totalLlamadas, contestadas, llamadasAbandonadas, createdAt) VALUES ('ORLANT', '2026-12-06', ?, 1, 1, 0, 'x')").run('SKILL FICTICIA PRE ' + ++nFicticia);
const silencio = { log() {}, error() {} };
const HILO = path.join(__dirname, '..', 'opciones-precalentar-hilo.js');
// Desde la v1.359.3 el hilo manda primero, en mensajes aparte (`parcial`), las tareas que van primero (el ORLANT nuevo),
// y al final las demás: aquí se juntan como si fueran un solo mensaje (las firmas de los parciales, para revisarlas).
function recibirTodo(w) {
  return new Promise((ok, mal) => {
    const antes = [];
    const firmasParciales = [];
    const fallidas = [];
    w.on('message', (r) => {
      if (r.parcial) { antes.push(...r.pares); firmasParciales.push(r.firma); fallidas.push(...(r.fallidas || [])); return; }
      ok({ ...r, pares: antes.concat(r.pares), firmasParciales, fallidas });
    });
    w.once('error', mal);
  });
}

test('el hilo aparte calcula, en solo lectura, lo mismo que las rutas; se guarda solo si los datos siguen iguales', async () => {
  subirVersion();
  const r = await recibirTodo(new Worker(HILO, { workerData: { archivo: db.name } }));
  assert.equal(r.firma, firmaDatos(db), 'la versión de datos de su foto');
  for (const f of r.firmasParciales) assert.equal(f, r.firma, 'los mensajes aparte salen de la misma foto');
  assert.deepEqual(r.fallidas, []);
  const lista = pre.tareas(db);
  assert.equal(r.pares.length + r.errores, lista.length, 'todas las tareas de la lista');
  assert.ok(r.pares.length > 0);
  const porClave = new Map(r.pares);
  for (const t of lista) {
    if (porClave.has(t.clave)) assert.deepEqual(porClave.get(t.clave), t.calcular(), t.clave);
  }
  assert.ok(guardarOpciones(db, r.firma, r.pares) > 0, 'con la misma versión, se guardan');
  const [clave, valor] = r.pares[0];
  assert.deepEqual(opcionesConCache(db, clave, () => { throw new Error('no debía calcular: ya estaba precalentada'); }), valor);
  subirVersion();
  assert.equal(guardarOpciones(db, r.firma, r.pares), 0, 'si los datos cambiaron mientras tanto, no se guarda nada');
});

test('el hilo no carga db.js (no corre migraciones) y abre la base en solo lectura; server.js usa el precalentado nuevo', () => {
  const hilo = fs.readFileSync(HILO, 'utf8');
  assert.doesNotMatch(hilo, /require\(['"]\.\/db['"]\)/);
  assert.match(hilo, /readonly: true/);
  const server = fs.readFileSync(path.join(__dirname, '..', 'server.js'), 'utf8');
  assert.match(server, /require\('\.\/opciones-precalentar'\)\.precalentarCuandoHagaFalta\(db, \{ disco \}\)/);
});

function hiloFalso(lanzados, alCrear) {
  return () => {
    const w = new EventEmitter();
    w.terminate = async () => {};
    lanzados.push(w);
    const firma = firmaDatos(db);
    setTimeout(() => (alCrear ? alCrear(w, firma, lanzados.length) : w.emit('message', { firma, pares: [], errores: 0 })), 5);
    return w;
  };
}

test('corre al arrancar y después de cada cambio de datos, cuando se quedan quietos; sin cambios no corre; STA no lo dispara', async () => {
  const lanzados = [];
  const cancelar = pre.precalentarCuandoHagaFalta(db, { demoraMs: 0, cadaMs: 10, quietoMs: 300, log: silencio, crearHilo: hiloFalso(lanzados) });
  try {
    assert.ok(await hasta(() => lanzados.length === 1), 'al arrancar');
    await esperar(400);
    assert.equal(lanzados.length, 1, 'sin cambios de datos no vuelve a correr');
    subirVersion();
    await esperar(60);
    assert.equal(lanzados.length, 1, 'espera a que los datos se queden quietos (una carga escribe en ráfagas)');
    assert.ok(await hasta(() => lanzados.length === 2), 'después del cambio de datos');
    require('../orlant-sta').asegurarTablas(db);
    db.prepare("INSERT INTO sta_config (campana, tipis, efectivas, columnas, updatedAt) VALUES ('CAMPANA FICTICIA PRE', '[]', '[]', '[]', 'x')").run();
    await esperar(600);
    assert.equal(lanzados.length, 2, 'una escritura de STA no lo dispara');
  } finally {
    cancelar();
  }
});

test('si los datos cambian mientras el hilo calcula, no se guarda y se repite cuando se quedan quietos', async () => {
  const lanzados = [];
  const claveDe = (n) => JSON.stringify(['clave-ficticia-precalentar', n]);
  const alCrear = (w, firma, n) => {
    if (n === 1) subirVersion(); // una carga llega mientras calcula
    w.emit('message', { firma, pares: [[claveDe(n), { n }]], errores: 0 });
  };
  const cancelar = pre.precalentarCuandoHagaFalta(db, { demoraMs: 0, cadaMs: 10, quietoMs: 100, log: silencio, crearHilo: hiloFalso(lanzados, alCrear) });
  try {
    assert.ok(await hasta(() => lanzados.length === 2), 'se repite');
    await esperar(50);
    assert.deepEqual(opcionesConCache(db, claveDe(2), () => 'calculada'), { n: 2 }, 'la segunda sí se guardó');
    assert.equal(opcionesConCache(db, claveDe(1), () => 'calculada'), 'calculada', 'la primera no (datos viejos)');
    await esperar(300);
    assert.equal(lanzados.length, 2, 'y no sigue corriendo');
  } finally {
    cancelar();
  }
});

test('si el hilo falla, se registra y no se reintenta hasta el siguiente cambio de datos', async () => {
  const lanzados = [];
  const errores = [];
  const alCrear = (w) => w.emit('error', new Error('falla ficticia'));
  const log = { log() {}, error: (m) => errores.push(m) };
  const cancelar = pre.precalentarCuandoHagaFalta(db, { demoraMs: 0, cadaMs: 10, quietoMs: 100, log, crearHilo: hiloFalso(lanzados, alCrear) });
  try {
    assert.ok(await hasta(() => lanzados.length === 1));
    await esperar(400);
    assert.equal(lanzados.length, 1, 'sin reintentos en bucle');
    assert.match(errores.join(' '), /falla ficticia/);
    subirVersion();
    assert.ok(await hasta(() => lanzados.length === 2), 'con el siguiente cambio de datos, otra vez');
  } finally {
    cancelar();
  }
});
