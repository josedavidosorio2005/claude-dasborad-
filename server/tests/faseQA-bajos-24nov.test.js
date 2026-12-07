// faseQA-bajos-24nov.test.js — un bajo de la auditoría del 24/11 (pedido del usuario, 24/11): en modo demostración la
// franja de aviso tapaba la barra con «Cerrar» de las ventanas de módulo en pantalla completa (solo Talento humano tenía
// el ajuste). El otro (novedades en el Inventario anterior) se fue con él en P5.
'use strict';
process.env.NODE_ENV = 'test';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
test('franja de demostración: el ajuste cubre exactamente las ventanas de pantalla completa de styles.css', () => {
  const pub = path.join(__dirname, '..', '..', 'public');
  const js = fs.readFileSync(path.join(pub, 'js', 'state.js'), 'utf8');
  const css = fs.readFileSync(path.join(pub, 'css', 'styles.css'), 'utf8');
  const m = js.match(/SEED_DEMO_MODALES_PANTALLA_COMPLETA = ((?:'[^']*'\s*\+?\s*)+);/);
  assert.ok(m, 'lista en state.js');
  const lista = (s) => s.split(',').map((x) => x.trim()).filter(Boolean).sort();
  const deJs = lista(m[1].replace(/'\s*\+\s*'/g, '').replace(/'/g, ''));
  const regla = css.slice(css.indexOf('/* Fase 364 (B3): ventanas de módulo en pantalla completa'));
  const sel = regla.slice(regla.indexOf('#calidad-modal'), regla.indexOf('{', regla.indexOf('#calidad-modal')));
  assert.deepEqual(deJs, lista(sel));
  assert.ok(deJs.includes('#is-overlay > .modal'), 'Inventario');
  assert.match(js, /setProperty\('margin-top', topPx, 'important'\)/);
  assert.match(js, /removeProperty\('margin-top'\)/, 'sin demostración se quita el ajuste');
});
