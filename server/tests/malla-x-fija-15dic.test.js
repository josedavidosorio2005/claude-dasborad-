'use strict';
// 15/12/2026 (pedido del usuario): en el celular la X que cierra la Malla queda fija arriba mientras se hace scroll, en el
// mismo lugar de antes (`fixed`: la ventana ocupa toda la pantalla desde 0,0). Escritorio sin cambios.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');

const css = fs.readFileSync(path.join(__dirname, '..', '..', 'public', 'css', 'styles.css'), 'utf8');
const html = fs.readFileSync(path.join(__dirname, '..', '..', 'public', 'index.html'), 'utf8');

test('celular (≤600 px): la X de la Malla queda fija arriba, donde estaba, con fondo propio', () => {
  const m = css.match(/@media \(max-width:600px\)\{\s*#modal-malla \.tk-cerrar\{([^}]*)\}\s*\}/);
  assert.ok(m, 'regla de la X dentro de @media (max-width:600px)');
  const r = m[1];
  assert.match(r, /position:fixed/);
  assert.match(r, /top:10px/);
  assert.match(r, /right:10px/, 'mismo lugar de antes (absolute top/right 10 px en una ventana a pantalla completa)');
  assert.match(r, /background:var\(--c-surface\)/, 'se lee encima del calendario');
  assert.match(r, /z-index:var\(--z-sticky-header\)/);
  assert.doesNotMatch(r, /margin/, 'fuera del flujo, como antes: no mueve el contenido');
});

test('la regla del celular va después de la de escritorio (gana en el celular) y escritorio sigue igual', () => {
  const base = css.indexOf('.modal-malla .tk-cerrar{position:absolute;top:10px;right:10px;');
  const movil = css.indexOf('#modal-malla .tk-cerrar{position:fixed');
  assert.ok(base > -1 && movil > base);
  assert.equal((css.match(/\.tk-cerrar\{position:fixed/g) || []).length, 1, 'solo la Malla: «Mi malla» no llega a los bordes de la pantalla');
});

test('la X sigue siendo el primer hijo de la ventana de la Malla', () => {
  assert.match(html, /<div class="modal modal-malla">\s*<button class="tk-cerrar" type="button" data-onclick="mallaCerrar\(\)" aria-label="Cerrar">/);
});
