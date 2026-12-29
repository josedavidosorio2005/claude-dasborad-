// faseSTA16-regresar-texto.test.js — Fase STA16 (pedido de Edwin, 30/11/2026): en Gestionados, el botón
// «Regresar todos» confundía. Ahora dice «Regresar a disponibles (<codificación> · <n>)», se actualiza al cambiar la
// codificación y se desactiva sin codificación o sin casos; «Regresar marcados (n)» siempre con su número. La
// confirmación se mantiene. Todo por el generador (scripts/orlant/generar-sta.js), nunca el HTML de Edwin.
// Datos INVENTADOS.
'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

const RAIZ = path.join(__dirname, '..', '..');
const GEN = fs.readFileSync(path.join(RAIZ, 'scripts', 'orlant', 'generar-sta.js'), 'utf8');
const APP = fs.readFileSync(path.join(RAIZ, 'public', 'js', 'orlant-sta-app.js'), 'utf8');

function funcionDe(src, nombre) {
  const i = src.indexOf('function ' + nombre + '(');
  assert.ok(i >= 0, nombre);
  let j = src.indexOf('\n}', i);
  return src.slice(i, j + 2);
}

test('marcado: selector con onchange, botón con id y texto nuevo; «Regresar todos» ya no está', () => {
  assert.ok(APP.includes('id=\\"gsRegTi\\" data-onchange=\\"STAapp.pintarRegTiBtn()\\"'));
  assert.ok(APP.includes('id=\\"gsRegTiBtn\\" data-onclick=\\"STAapp.regresarPorTipi()\\" disabled>Regresar a disponibles<'));
  assert.ok(!APP.includes('>Regresar todos<'));
  assert.ok(APP.includes('>Regresar marcados (0)<'));
  assert.ok(/pintarGestSup[\s\S]*\$\('gsRegTi'\)\.value=vr; pintarRegTiBtn\(\);/.test(APP), 'se repinta al pintar Gestionados');
  assert.ok(GEN.includes('function pintarRegTiBtn(){'), 'el cambio vive en el generador');
  // La confirmación sigue en regresarPorTipi.
  assert.match(funcionDe(APP, 'regresarPorTipi'), /await confirmar\(/);
});

test('pintarRegTiBtn: texto con codificación y número; desactivado sin codificación o sin casos', () => {
  const el = { gsRegTi: { value: '' }, gsRegTiBtn: { textContent: '', disabled: false } };
  const S = { casos: {
    a: { _estado: 'gestionado', _tipi: 'Cirugía' }, b: { _estado: 'gestionado', _tipi: 'Cirugía' },
    c: { _estado: 'pendiente', _tipi: 'Cirugía' }, d: { _estado: 'gestionado', _tipi: 'No contesta' },
  } };
  // Fase E5: el conteo sale de gestParaRegresar (codificación y, si se elige, servicio).
  // Fase E12: y del rango de fecha de gestión (aquí sin las casillas de fecha: sin rango).
  const f = new Function('$', 'S', ['rangoRegresar', 'enRangoRegresar', 'rangoRegresarTxt', 'gestParaRegresar', 'pintarRegSelBtn', 'explicarRegresar', 'pintarRegTiBtn'] /* Fase E13: + pintarRegSelBtn; 28/12/2026: + explicarRegresar */.map((n) => funcionDe(APP, n)).join('\n') + '\nreturn pintarRegTiBtn;')((id) => el[id], S);
  f();
  assert.deepEqual([el.gsRegTiBtn.textContent, el.gsRegTiBtn.disabled], ['Regresar a disponibles', true]);
  el.gsRegTi.value = 'Cirugía'; f();
  assert.deepEqual([el.gsRegTiBtn.textContent, el.gsRegTiBtn.disabled], ['Regresar a disponibles (Cirugía · 2)', false]);
  el.gsRegTi.value = 'Agenda inventada'; f();
  assert.deepEqual([el.gsRegTiBtn.textContent, el.gsRegTiBtn.disabled], ['Regresar a disponibles (Agenda inventada · 0)', true]);
});
