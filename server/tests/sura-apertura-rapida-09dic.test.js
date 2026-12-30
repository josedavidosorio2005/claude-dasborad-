// sura-apertura-rapida-09dic.test.js — 09/12/2026 (lentitud de SURA). Al abrir Televentas el tablero se dibujaba DOS
// veces seguidas (cargar() y luego anio() con el mismo año), cada número creaba su propio Intl.NumberFormat y «Detalle
// de ventas» leía el filtro de campaña una vez por registro de la base inicial. Misma vista, menos trabajo. Todo va por
// el generador (scripts/sura/generar-televentas.js), así regenerar desde el HTML de Edwin no lo pierde.
'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

const RAIZ = path.join(__dirname, '..', '..');
const APP = fs.readFileSync(path.join(RAIZ, 'public/js/sura-televentas-app.js'), 'utf8');
const GEN = fs.readFileSync(path.join(RAIZ, 'scripts/sura/generar-televentas.js'), 'utf8');

test('el tablero publicado trae los tres cambios', () => {
  assert.ok(APP.includes('const NFCO=new Intl.NumberFormat("es-CO"),fmt=n=>NFCO.format(Math.round(n));'), 'un solo formateador');
  assert.equal(APP.split('new Intl.NumberFormat').length - 1, 1, 'ningún formateador por número');
  assert.ok(!APP.includes('$("cf").value&&camp.get(id)!==$("cf").value'), 'drawDvIni ya no lee el filtro por registro');
  assert.ok(!APP.includes('$("cf").value&&cp!==$("cf").value'), 'drawIni ya no lee el filtro por registro');
  assert.equal(APP.split('const CFV=$("cf").value;').length - 1, 2, 'el filtro se lee una vez en drawDvIni y en drawIni');
  assert.ok(APP.includes('const poner=D=>{PINTADO=null;'), 'cargar() empieza a dibujar sin año dibujado'); // 30/12/2026: justo antes de cambiar lo que se ve
  assert.ok(APP.includes('agFixDB();renderMonths();renderEst();renderIni();refresh();PINTADO=YEAR;'), 'cargar() anota el año dibujado');
  assert.ok(APP.includes('let PINTADO = null;'));
});

test('el generador lleva los mismos cambios (regenerar no los borra)', () => {
  for (const s of [
    'const NFCO=new Intl.NumberFormat(\\"es-CO\\")', "X('function drawDvIni(){\\n  const ks=MKF()", "X('function drawIni(){\\n  const ks=MKF()",
    'if(CFV&&camp.get(id)!==CFV)return;', 'if(CFV&&cp!==CFV)return;', 'PINTADO=null;const R=stvLimpiarTexto', 'refresh();PINTADO=YEAR;',
    'let PINTADO = null;', 'if(n!==YEAR||PINTADO!==n){YEAR=n;renderMonths();renderEst();renderIni();refresh();PINTADO=n}',
  ]) assert.ok(GEN.includes(s.replace(/\\"/g, '"')) || GEN.includes(s), 'falta en el generador: ' + s.slice(0, 60));
});

// Ejecuta el anio() publicado con un tablero de mentira que cuenta los dibujos.
function anioDePrueba() {
  const i = APP.indexOf('function anio(a){');
  const codigo = 'let YEAR=2026,PINTADO=null;const cuenta={todo:0,metas:0};' +
    'function renderMonths(){cuenta.todo++}function renderEst(){}function renderIni(){}function refresh(){}' +
    'function renderMetas(){cuenta.metas++}function renderMetaA(){}' +
    APP.slice(i, APP.indexOf('\n', i)) +
    '\nreturn {anio,cuenta,pintado:(a)=>{PINTADO=a},year:()=>YEAR};';
  return new Function(codigo)();
}

test('anio(): con el año que ya está dibujado no vuelve a dibujar todo, pero sí pinta las metas', () => {
  const t = anioDePrueba();
  t.pintado(2026); // lo que deja cargar() al terminar
  assert.equal(t.anio(2026), 2026);
  assert.deepEqual(t.cuenta, { todo: 0, metas: 1 }, 'mismo año: solo metas (antes dibujaba todo otra vez)');
  assert.equal(t.anio('2025'), 2025);
  assert.deepEqual(t.cuenta, { todo: 1, metas: 2 }, 'otro año: dibuja todo');
  t.anio(2025);
  assert.deepEqual(t.cuenta, { todo: 1, metas: 3 });
  t.anio(2026);
  assert.deepEqual(t.cuenta, { todo: 2, metas: 4 }, 'volver al año anterior también dibuja todo');
  assert.equal(t.anio(), 2026, 'sin argumento: devuelve el año');
  assert.equal(t.anio('x'), 2026, 'año no válido: no cambia nada');
  assert.deepEqual(t.cuenta, { todo: 2, metas: 4 });
});

test('anio(): si cargar() no terminó (PINTADO vacío), dibuja todo aunque el año sea el mismo', () => {
  const t = anioDePrueba();
  t.anio(2026);
  assert.deepEqual(t.cuenta, { todo: 1, metas: 1 });
  t.anio(2026);
  assert.deepEqual(t.cuenta, { todo: 1, metas: 2 }, 'ya quedó dibujado con 2026');
});

test('el formateador único da exactamente el mismo texto que el de antes', () => {
  const NFCO = new Intl.NumberFormat('es-CO');
  const nuevo = (n) => NFCO.format(Math.round(n));
  const viejo = (n) => new Intl.NumberFormat('es-CO').format(Math.round(n));
  for (const n of [0, -0, 1, 7.5, -7.5, 999, 1000, 12087, 1234567.89, -98765.4, 1e12, NaN, Infinity, 0.49, 2.5]) {
    assert.equal(nuevo(n), viejo(n), String(n));
  }
});
