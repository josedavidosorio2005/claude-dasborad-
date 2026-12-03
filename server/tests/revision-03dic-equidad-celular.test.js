// revision-03dic-equidad-celular.test.js — Revisión del 03/12/2026 (visto en producción a 375 px): en «Equidad
// profesionales» de ORLANT, con una sola columna (menos de 1100 px), la gráfica «Citas por profesional» (620 px de
// mínimo) estiraba las dos tarjetas de .grid2 más que la pantalla y .eq-app (overflow:hidden) las cortaba: el texto de
// «¿Cómo está el reparto?», su leyenda y el título de la gráfica quedaban a medias. Ahora las tarjetas de .grid2 se
// encogen (min-width:0) y la gráfica se desliza de lado dentro de la suya (#chart ya tenía overflow-x:auto). El CSS sale
// del generador (scripts/orlant/generar-equidad.js): el cambio vive ahí, como el de la Fase E11b en STA.
'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const RAIZ = path.join(__dirname, '..', '..');

test('Equidad en el celular: las tarjetas de .grid2 se encogen y la gráfica ancha se desliza dentro de la suya', () => {
  const css = fs.readFileSync(path.join(RAIZ, 'public', 'css', 'orlant-equidad-app.css'), 'utf8');
  assert.match(css, /\n\.grid2>\.card\{min-width:0\}\n/);
  // Lo que hace que se deslice en vez de cortarse sigue igual.
  assert.match(css, /\n#chart\{overflow-x:auto\}\n#chart svg\{min-width:620px\}\n/);
  assert.match(css, /@media\(max-width:1100px\)\{\.grid2\{grid-template-columns:1fr\}\}/);
  const gen = fs.readFileSync(path.join(RAIZ, 'scripts', 'orlant', 'generar-equidad.js'), 'utf8');
  assert.ok(gen.includes('.grid2>.card{min-width:0}'), 'el cambio vive en el generador');
  // La gráfica ancha sigue dentro de la única .grid2 (si el HTML de Edwin cambia, revisar la regla).
  const js = fs.readFileSync(path.join(RAIZ, 'public', 'js', 'orlant-equidad-app.js'), 'utf8');
  const g = js.indexOf('<div class="grid2">');
  assert.ok(g > 0 && js.indexOf('id="chart"', g) > g && js.split('class="grid2"').length === 2);
});
