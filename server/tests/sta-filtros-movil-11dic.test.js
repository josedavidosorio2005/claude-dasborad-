// sta-filtros-movil-11dic.test.js — auditoría del ORLANT nuevo (11/12/2026): en la sección «STA», a 414 px o menos, los
// desplegables «Agente» y «Entidad» de la fila de filtros tomaban el ancho de su opción más larga (hasta 367 px en una
// pantalla de 320) y empujaban todo fuera de la pantalla. Arreglo: cada campo de la fila y su desplegable miden como
// mucho el 100 % de la tarjeta. En escritorio no cambia nada (los campos ya cabían).
'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..', '..');
const CSS = fs.readFileSync(path.join(ROOT, 'public', 'css', 'orlant-sta-app.css'), 'utf8');
const APP = fs.readFileSync(path.join(ROOT, 'public', 'js', 'orlant-sta-app.js'), 'utf8');
const GEN = fs.readFileSync(path.join(ROOT, 'scripts', 'orlant', 'generar-sta.js'), 'utf8');
const sinComentarios = CSS.replace(/\/\*[\s\S]*?\*\//g, '');

// Reglas (selector → declaraciones) del CSS, en orden; sirve para ver cuál gana entre dos con el mismo selector.
function reglas(selector) {
  const out = [];
  const re = /([^{}]+)\{([^{}]*)\}/g;
  let m;
  while ((m = re.exec(sinComentarios))) {
    if (m[1].split(',').map((s) => s.trim()).includes(selector)) out.push(m[2]);
  }
  return out;
}

test('los campos de la fila de filtros de STA nunca miden más que su tarjeta', () => {
  const f = reglas('.filtros-gr>.f').join(';');
  assert.match(f, /max-width:100%/);
  assert.match(f, /min-width:0/);
  const inp = reglas('.filtros-gr .inp').join(';');
  assert.match(inp, /max-width:100%/, 'el desplegable se ajusta al campo');
  assert.match(inp, /min-width:140px/, 'en escritorio sigue con su ancho mínimo de siempre');
});

test('la regla nueva va después del ancho mínimo (gana el tope del 100 %)', () => {
  const minimo = sinComentarios.indexOf('.filtros-gr .inp{min-width:140px}');
  const tope = sinComentarios.indexOf('.filtros-gr .inp{max-width:100%}');
  assert.ok(minimo !== -1 && tope > minimo);
});

test('la fila de filtros de STA sigue con sus desplegables «Agente» y «Entidad» dentro de .filtros-gr', () => {
  assert.match(APP, /card fila filtros-gr/);
  assert.match(APP, /<label class=\\"f\\">Agente<select class=\\"inp\\" id=\\"grAg\\"/);
  assert.match(APP, /<label class=\\"f\\">Entidad<select class=\\"inp\\" id=\\"grEnt\\"/);
});

test('la regla vive en el generador (el CSS de STA se genera y no se edita a mano)', () => {
  assert.match(GEN, /\.filtros-gr>\.f\{min-width:0;max-width:100%\}/);
  assert.match(GEN, /\.filtros-gr \.inp\{max-width:100%\}/);
});
