// orlant-nuevo-sin-nombre-14dic.test.js — pedido de Edwin (reunión del 14/12/2026): en el ORLANT nuevo se quita el
// nombre «ORLANT» que estaba junto al logo del cliente (el logo ya lo dice: quedaba duplicado). El <h2 id="on-title">
// se queda solo para lectores de pantalla (sr-only): la ventana sigue con nombre accesible (aria-labelledby).
'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

const PUB = path.join(__dirname, '..', '..', 'public');
const HTML = fs.readFileSync(path.join(PUB, 'index.html'), 'utf8');
const CAB = HTML.slice(HTML.indexOf('id="on-overlay"'), HTML.indexOf('id="on-host"'));

test('junto al logo ya no se ve el nombre: el título queda solo para lectores de pantalla', () => {
  assert.match(CAB, /<h2 id="on-title" class="sr-only">ORLANT<\/h2>/);
  assert.match(CAB, /<img id="on-cliente-logo" class="gd-cliente-logo" src="img\/clientes\/orlant-logo\.png"[^>]* alt="Orlant"/, 'el logo sigue, con su texto alternativo');
  const visibles = CAB.replace(/<h2 id="on-title" class="sr-only">ORLANT<\/h2>/, '').replace(/<!--[\s\S]*?-->/g, '').replace(/alt="[^"]*"/g, '');
  assert.ok(!/>\s*ORLANT\s*</.test(visibles), 'ningún otro texto «ORLANT» visible en el encabezado');
});

test('la ventana sigue con nombre accesible y la prueba del orden del encabezado sigue valiendo', () => {
  assert.match(HTML, /<div role="dialog" aria-modal="true" aria-labelledby="on-title" id="on-overlay">/);
  const css = fs.readFileSync(path.join(PUB, 'css', 'styles.css'), 'utf8');
  assert.match(css, /\.sr-only\{position:absolute;width:1px;height:1px;/);
  const izq = CAB.indexOf('class="on-cab-izq"'), der = CAB.indexOf('class="gd-header-derecha"');
  const enIzq = CAB.slice(izq, der);
  const orden = ['id="on-cliente-logo"', 'id="on-title"', 'id="on-ultima-act"'].map((x) => enIzq.indexOf(x));
  assert.ok(orden.every((i) => i > 0) && orden[0] < orden[1] && orden[1] < orden[2]);
});
