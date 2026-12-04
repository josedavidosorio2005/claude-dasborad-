'use strict';
// revision-03dic-sura-tipificaciones-movil.test.js — hallazgo de la revisión del 03/12/2026, arreglado el 04/12:
// en SURA › Tipificaciones, «Resultados por cantidad» en el celular (375 px) cortaba los nombres con «…» y la barra
// quedaba en 0 px: la regla de Edwin `#rc .bar` pide 120 px de nombre + la barra + 120 px de cifra y no cabe.
// En 600 px o menos, ahora el nombre va completo arriba y la barra con su cifra debajo; en escritorio no cambia.
// La regla va en el generador (scripts/sura/generar-televentas.js) y en el CSS publicado: la Fase 360 compara los dos,
// byte a byte, con el HTML de Edwin (solo en local, con STV_HTML_EDWIN).
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

const RAIZ = path.join(__dirname, '..', '..');
const leer = (...p) => fs.readFileSync(path.join(RAIZ, ...p), 'utf8');
const ORIGINAL = '#rc .bar{grid-template-columns:minmax(120px,260px) 1fr 120px}';
const REGLA = '@media(max-width:600px){#rc .bar{grid-template-columns:minmax(0,1fr) auto;grid-template-areas:"n n" "t v";row-gap:4px}' +
  '#rc .bar .n{grid-area:n;white-space:normal;overflow-wrap:anywhere}#rc .bar .t{grid-area:t}#rc .bar .v{grid-area:v}}';

test('CSS publicado: la regla del celular está una sola vez y DESPUÉS de la de Edwin (la pisa; el escritorio sigue igual)', () => {
  const css = leer('public', 'css', 'sura-televentas-app.css');
  const o = css.indexOf(ORIGINAL);
  const n = css.indexOf(REGLA);
  assert.ok(o !== -1, 'la regla de Edwin sigue');
  assert.ok(n > o, 'la del celular va después');
  assert.equal(css.split(REGLA).length - 1, 1);
});

test('la regla: solo en 600 px o menos; el nombre en su propia fila, sin «…»; la barra toma el ancho que sobra', () => {
  const m = REGLA.match(/^@media\(max-width:(\d+)px\)\{(.*)\}$/);
  assert.ok(m);
  assert.equal(m[1], '600', '768 px y más, como siempre');
  assert.match(m[2], /#rc \.bar\{grid-template-columns:minmax\(0,1fr\) auto;grid-template-areas:"n n" "t v"/, 'antes la barra quedaba en 0 px');
  assert.match(m[2], /#rc \.bar \.n\{grid-area:n;white-space:normal;overflow-wrap:anywhere\}/, 'nombres largos con «_» parten línea');
  assert.match(m[2], /#rc \.bar \.t\{grid-area:t\}#rc \.bar \.v\{grid-area:v\}/);
  // Las áreas corresponden a lo que pinta bars(): nombre (.n), barra (.t) y cifra (.v).
  const app = leer('public', 'js', 'sura-televentas-app.js');
  assert.ok(app.includes('<span class="n" title="${esc(x.n)}">${esc(x.n)}</span><span class="t">'));
  assert.ok(app.includes('<span class="v">${f(x[key])}</span></div>'));
  assert.ok(app.includes('bars($("rc"),L,"v",false,'), 'la gráfica de Tipificaciones usa bars() en #rc');
});

test('el generador produce la misma regla, al final del bloque de estilos (después de la Fase 293)', () => {
  const g = leer('scripts', 'sura', 'generar-televentas.js');
  assert.ok(g.includes('.agrid{grid-template-columns:repeat(auto-fill,minmax(min(300px,100%),1fr))}\n/* Revision del 03/12'), 'después de la Fase 293');
  assert.ok(g.includes(REGLA + '\n`;'), 'cierra el bloque');
});
