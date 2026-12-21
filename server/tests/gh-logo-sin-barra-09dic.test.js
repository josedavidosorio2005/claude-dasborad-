// Pedido de Edwin (09/12/2026), Talento humano: sin el encabezado repetido «InConexion · Gestión Humana», con el logo
// oficial de InConexion (public/img/marca) y la tipografía de la marca, y sin la barra de arriba con su «×» (repetía
// «⌂ Menú principal», que es la salida). Respuestas del usuario: quitar barra y X; logo oficial.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

const PUB = path.join(__dirname, '..', '..', 'public');
const leer = (...p) => fs.readFileSync(path.join(PUB, ...p), 'utf8');

test('Talento humano: logo oficial arriba del menú, con su texto alternativo y el nombre del módulo', () => {
  const html = leer('gestion-humana', 'talento-humano.html');
  assert.match(html, /<div class="brand"><img class="brand-logo" src="\.\.\/img\/marca\/logo-horizontal-blanco\.png"[^>]*alt="InConexion"[^>]*><span>Módulo de Gestión Humana<\/span><\/div>/);
  assert.ok(!/<b>InConexion<\/b>/.test(html), 'el texto «InConexion» se cambió por el logo');
  for (const f of ['logo-horizontal-blanco.png', 'logo-horizontal-blanco@2x.png']) assert.ok(fs.existsSync(path.join(PUB, 'img', 'marca', f)), f);
});

test('Talento humano: la tipografía de la marca (Quicksand, la de SinCo) en el nombre del módulo', () => {
  const css = leer('gestion-humana', 'talento-humano.css');
  assert.match(css, /@font-face\{font-family:'Quicksand'[^}]*url\('\.\.\/fonts\/quicksand-latin-500\.woff2'\)/);
  assert.match(css, /\.brand span\{font-family:'Quicksand'/);
  assert.ok(fs.existsSync(path.join(PUB, 'fonts', 'quicksand-latin-500.woff2')));
});

test('Talento humano: el Panel ya no repite «InConexion · Gestión Humana»', () => {
  const app = leer('gestion-humana', 'talento-humano-app.js');
  assert.ok(!/InConexion · Gestión Humana/.test(app));
  assert.match(app, /Panel de talento humano/, 'el título del Panel sigue');
});

test('SinCo: sin la barra de arriba ni su «×»; la salida es «⌂ Menú principal»', () => {
  const idx = leer('index.html');
  const i = idx.indexOf('id="th-overlay"');
  const bloque = idx.slice(i, idx.indexOf('</div>\n</div>', i));
  assert.ok(!/th-barra|tk-cerrar|×/.test(bloque), bloque);
  assert.match(bloque, /<h3 id="th-title" class="sr-only">Talento humano<\/h3>/, 'el diálogo conserva su nombre para el lector de pantalla');
  assert.match(leer('gestion-humana', 'talento-humano.html'), /<button class="home-btn" data-onclick="volverMenu\(\)"[^>]*>⌂ Menú principal<\/button>/);
  assert.match(leer('gestion-humana', 'talento-humano-app.js'), /window\.parent\.talentoHumanoCerrar\(\)/);
});

test('el generador aplica los tres cambios (no se editó el HTML a mano)', () => {
  const g = fs.readFileSync(path.join(__dirname, '..', '..', 'scripts', 'gestion-humana', 'generar-talento-humano.js'), 'utf8');
  assert.match(g, /class="brand-logo" src="\.\.\/img\/marca\/logo-horizontal-blanco\.png"/);
  assert.match(g, /<div class="eyebrow">InConexion · Gestión Humana<\/div>', ''\)/);
  assert.match(g, /CSS_MARCA/);
});
