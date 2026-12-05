// faseDT7-errores-proceso.test.js — Errores sin capturar (decisión del usuario, 05/12/2026): un rechazo de promesa
// se anota con detalle y el servidor sigue; una excepción se anota y el proceso sale con código 1 (Docker lo
// reinicia). Solo start() los instala: cargar la app (como hacen las pruebas) no. Datos INVENTADOS.
'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
const net = require('net');
const util = require('util');
const { EventEmitter } = require('events');
const { spawnSync } = require('child_process');
const { instalarManejadoresProceso, detalle } = require('../errores-proceso');

const MODULO = path.join(__dirname, '..', 'errores-proceso.js');
const HELPERS = path.join(__dirname, 'helpers.js');
const SERVER = path.join(__dirname, '..', 'server.js');

function procesoFalso() {
  const proc = new EventEmitter();
  const lineas = [];
  const salidas = [];
  instalarManejadoresProceso({ proc, log: (...p) => lineas.push(p.join(' ')), salir: (c) => salidas.push(c) });
  return { proc, lineas, salidas };
}
const correr = (codigo, args = [], env = process.env) =>
  spawnSync(process.execPath, ['-e', codigo, ...args], { encoding: 'utf8', timeout: 30000, env });

test('rechazo sin capturar: se anota con detalle (pila incluida) y no sale', () => {
  const { proc, lineas, salidas } = procesoFalso();
  proc.emit('unhandledRejection', new Error('rechazo inventado'));
  proc.emit('unhandledRejection', 'texto inventado');
  proc.emit('unhandledRejection', { codigo: 'X1' });
  assert.deepEqual(salidas, [], 'el servidor sigue');
  assert.equal(lineas.length, 3);
  assert.match(lineas[0], /^\[proceso\] Promesa rechazada sin capturar; el servidor sigue: Error: rechazo inventado/);
  assert.match(lineas[0], /\n\s+at /, 'con la pila');
  assert.match(lineas[1], /texto inventado/);
  assert.match(lineas[2], /codigo: 'X1'/);
});

test('excepción sin capturar: se anota con detalle y sale con código 1, aunque falle el registro', () => {
  const { proc, lineas, salidas } = procesoFalso();
  const e = new TypeError('excepcion inventada');
  e.code = 'E_INVENTADO';
  proc.emit('uncaughtException', e, 'uncaughtException');
  assert.deepEqual(salidas, [1]);
  assert.match(lineas[0], /^\[proceso\] Excepción sin capturar \(uncaughtException\); el proceso sale con código 1/);
  assert.match(lineas[0], /TypeError: excepcion inventada/);
  assert.match(lineas[0], /E_INVENTADO/);

  const proc2 = new EventEmitter();
  const salidas2 = [];
  instalarManejadoresProceso({ proc: proc2, log: () => { throw new Error('registro roto'); }, salir: (c) => salidas2.push(c) });
  assert.throws(() => proc2.emit('uncaughtException', new Error('x'), 'uncaughtException'), /registro roto/);
  assert.deepEqual(salidas2, [1], 'sale igual');
});

test('se instala una sola vez por proceso, y el detalle nunca falla', () => {
  const proc = new EventEmitter();
  const a = instalarManejadoresProceso({ proc, log() {}, salir() {} });
  const b = instalarManejadoresProceso({ proc, log() {}, salir() {} });
  assert.equal(a, b);
  assert.equal(proc.listenerCount('unhandledRejection'), 1);
  assert.equal(proc.listenerCount('uncaughtException'), 1);
  const raro = { [util.inspect.custom]() { throw new RangeError('no se deja mostrar'); } };
  assert.equal(detalle(raro), '(no se pudo mostrar el error: RangeError)');
});

test('proceso real: sin manejador, Node tumba el proceso con un rechazo; con él, sigue', () => {
  const sin = correr("Promise.reject(new Error('rechazo inventado')); setTimeout(() => console.log('SIGUE'), 200);");
  assert.equal(sin.status, 1, 'así se comportaba el servidor antes');
  assert.ok(!sin.stdout.includes('SIGUE'));

  const con = correr("require(process.argv[1]).instalarManejadoresProceso(); Promise.reject(new Error('rechazo inventado')); " +
    "setTimeout(() => console.log('SIGUE'), 200);", [MODULO]);
  assert.equal(con.status, 0, con.stderr);
  assert.match(con.stdout, /SIGUE/);
  assert.match(con.stderr, /\[proceso\] Promesa rechazada sin capturar; el servidor sigue: Error: rechazo inventado/);
});

test('proceso real: una excepción sin capturar se anota y el proceso sale con código 1', () => {
  const r = correr("require(process.argv[1]).instalarManejadoresProceso(); " +
    "setTimeout(() => { throw new Error('excepcion inventada'); }, 10); setTimeout(() => console.log('NO DEBERIA'), 500);", [MODULO]);
  assert.equal(r.status, 1);
  assert.ok(!r.stdout.includes('NO DEBERIA'));
  assert.match(r.stderr, /\[proceso\] Excepción sin capturar \(uncaughtException\); el proceso sale con código 1/);
  assert.match(r.stderr, /Error: excepcion inventada/);
});

test('start() los instala; cargar la app (como las pruebas) no', async () => {
  assert.equal(process.__manejadoresInconexion, undefined, 'este proceso de prueba no los tiene');
  const puerto = await new Promise((ok) => { const s = net.createServer().listen(0, () => { const p = s.address().port; s.close(() => ok(p)); }); });
  const r = correr(
    "require(process.argv[1]); const s = require(process.argv[2]); const antes = !!process.__manejadoresInconexion; " +
    'const srv = s.start(); srv.on(\'listening\', () => { console.log(\'RES \' + JSON.stringify({ antes, despues: !!process.__manejadoresInconexion, ' +
    "r: process.listenerCount('unhandledRejection'), e: process.listenerCount('uncaughtException') })); process.exit(0); });",
    [HELPERS, SERVER], Object.assign({}, process.env, { PORT: String(puerto) }));
  assert.equal(r.status, 0, r.stderr);
  const linea = r.stdout.split('\n').find((l) => l.startsWith('RES '));
  assert.ok(linea, r.stdout);
  assert.deepEqual(JSON.parse(linea.slice(4)), { antes: false, despues: true, r: 1, e: 1 });
});
