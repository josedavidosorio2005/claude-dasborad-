'use strict';
// 15/12/2026 (pedido del usuario): en el celular la X que cierra la Malla queda fija arriba (sticky) mientras se hace
// scroll, en el mismo lugar de antes. Escritorio sin cambios.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');

const css = fs.readFileSync(path.join(__dirname, '..', '..', 'public', 'css', 'styles.css'), 'utf8');
const html = fs.readFileSync(path.join(__dirname, '..', '..', 'public', 'index.html'), 'utf8');

test('celular (≤600 px): la X de la Malla es sticky arriba, con fondo propio y sin empujar el contenido', () => {
  const m = css.match(/@media \(max-width:600px\)\{\s*\.modal-malla \.tk-cerrar\{([^}]*)\}\s*\}/);
  assert.ok(m, 'regla de la X dentro de @media (max-width:600px)');
  const r = m[1];
  assert.match(r, /position:sticky/);
  assert.match(r, /top:8px/);
  assert.match(r, /margin:-12px -2px -32px auto/, 'mismo lugar de antes (padding 22/12): -12 + 44 - 32 = 0, no ocupa alto');
  assert.match(r, /background:var\(--c-surface\)/, 'se lee encima del calendario');
  assert.match(r, /z-index:\d+/);
});

test('la regla del celular va después de la de escritorio (gana en el celular) y escritorio sigue igual', () => {
  const base = css.indexOf('.modal-malla .tk-cerrar{position:absolute;top:10px;right:10px;');
  const movil = css.indexOf('.modal-malla .tk-cerrar{position:sticky');
  assert.ok(base > -1 && movil > base);
  assert.equal((css.match(/\.modal-malla \.tk-cerrar\{position:sticky/g) || []).length, 1);
});

test('la X es el primer hijo del contenedor con scroll de la Malla (sticky necesita estar dentro de él)', () => {
  assert.match(html, /<div class="modal modal-malla">\s*<button class="tk-cerrar" type="button" onclick="mallaCerrar\(\)" aria-label="Cerrar">/);
});
