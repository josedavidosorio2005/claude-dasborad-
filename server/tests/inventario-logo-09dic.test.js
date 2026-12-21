// Pedido de Edwin (09/12/2026), Inventario de sistemas: sin la barra de arriba ni el texto de arriba del Panel general,
// con el título «Inventario Sistemas» y el logo de InConexion en un lugar visible. Regla nueva de Edwin: todos los
// módulos llevan el logo de la empresa (hecho en la v1.339.0). Respuestas del usuario: quitar la
// barra blanca y el texto «Resumen del inventario…»; logo oficial.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

const RAIZ = path.join(__dirname, '..', '..');
const PUB = path.join(RAIZ, 'public');
const leer = (...p) => fs.readFileSync(path.join(PUB, ...p), 'utf8');

test('Inventario: arriba, siempre visible, el logo oficial y el título «Inventario Sistemas»', () => {
  const html = leer('gestion-humana', 'inventario.html');
  assert.match(html, /<div class="sinco-col">\n<header class="sinco-marca"><img class="sinco-logo" src="\.\.\/img\/marca\/logo-horizontal-blanco\.png"[^>]*alt="InConexion"[^>]*><h1>Inventario Sistemas<\/h1><\/header>\n<main id="view"><\/main>\n<\/div>/);
  // El menú lateral también lleva el logo (en vez del dibujo y la palabra).
  assert.match(html, /<div class="brand"><div><img class="sinco-logo-menu" src="\.\.\/img\/marca\/logo-horizontal-blanco\.png"[^>]*><small>Inventario de activos TI<\/small><\/div><\/div>/);
  assert.ok(!/<b>InConexion<\/b>/.test(html));
});

test('Inventario: la tipografía de la marca y el diseño en el celular', () => {
  const css = leer('gestion-humana', 'inventario.css');
  assert.match(css, /\.sinco-marca h1\{margin:0;font-family:'Quicksand'/);
  assert.match(css, /\.sinco-col\{flex:1;min-width:0;display:flex;flex-direction:column/);
  assert.match(css, /@media \(max-width:768px\)\{\.sinco-marca\{padding:4px 8px 0\}/);
  assert.match(css, /\.hdesc:empty\{display:none\}/);
});

test('Inventario: el Panel general ya no lleva el texto de arriba (sus botones y filtros siguen)', () => {
  const app = leer('gestion-humana', 'inventario-app.js');
  assert.ok(!/Resumen del inventario de activos tecnológicos de InConexion/.test(app));
  assert.match(app, /header\('Panel general','',/);
  assert.match(app, /Registrar ingreso/);
});

test('SinCo: sin la barra de arriba ni su «×»; se sale con «Inicio» o «⌂ Menú principal»', () => {
  const idx = leer('index.html');
  const i = idx.indexOf('id="is-overlay"');
  const bloque = idx.slice(i, idx.indexOf('</div>\n</div>', i));
  assert.ok(!/th-barra|tk-cerrar|×/.test(bloque), bloque);
  assert.match(bloque, /<h3 id="is-title" class="sr-only">Inventario Sistemas<\/h3>/);
  const html = leer('gestion-humana', 'inventario.html');
  assert.match(html, /class="railbtn left home" data-onclick="volverMenu\(\)"/);
  assert.match(html, /<button class="home-btn" data-onclick="volverMenu\(\)"/);
});

test('el generador aplica los cambios (el HTML no se editó a mano)', () => {
  const g = fs.readFileSync(path.join(RAIZ, 'scripts', 'gestion-humana', 'generar-inventario.js'), 'utf8');
  assert.match(g, /<h1>Inventario Sistemas<\/h1>/);
  assert.match(g, /header\('Panel general','',/);
  assert.match(g, /CSS_MARCA/);
});

// 15/12/2026: los módulos sin logo se resolvieron en la v1.339.0 (`logo-modulos-09dic.test.js`). La lista salió de
// docs/pendientes.md en la limpieza del 15/12 y queda en la bitácora.
test('el logo en todos los módulos está en la bitácora y ya no figura en pendientes', () => {
  const p = fs.readFileSync(path.join(RAIZ, 'docs', 'pendientes.md'), 'utf8');
  assert.doesNotMatch(p, /Módulos sin el logo de InConexion/);
  const h = fs.readFileSync(path.join(RAIZ, 'docs', 'historico', 'progress-fases.md'), 'utf8');
  assert.match(h, /el logo de InConexion en todos los módulos \(v1\.339\.0\)/);
});
