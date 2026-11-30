// Fase INV7: en celular y tableta los botones flotantes del Inventario tienen su propia franja abajo y la ventana
// termina encima (no tapan controles al hacer scroll). En escritorio (> 1024 px) no cambia nada.
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const PUB = path.join(__dirname, '..', '..', 'public');
const css = fs.readFileSync(path.join(PUB, 'css', 'styles.css'), 'utf8');
const state = fs.readFileSync(path.join(PUB, 'js', 'state.js'), 'utf8');

function bloqueMedia(ancho) {
  const re = new RegExp('@media \\(max-width:' + ancho + 'px\\)\\{([\\s\\S]*?)\\r?\\n\\}', 'g');
  return [...css.matchAll(re)].map((m) => m[1]).join('\n');
}

test('hasta 1024 px: la ventana termina encima de la franja de los botones, con tokens de la paleta', () => {
  const b = bloqueMedia(1024);
  assert.match(b, /#activos-overlay\{background:var\(--c-bg\)\}/);
  assert.match(b, /#activos-overlay > \.modal\.modal-activos\{max-height:calc\(100dvh - 96px - var\(--seed-demo-alto, 0px\)\) !important;padding-bottom:24px;border-bottom:1px solid var\(--btn-suave-borde\)\}/);
  const m = bloqueMedia(760);
  assert.match(m, /#activos-overlay > \.modal\.modal-activos\{[^}]*max-height:calc\(100dvh - 76px - var\(--seed-demo-alto, 0px\)\) !important\}/);
  assert.ok(css.includes('--btn-suave-borde') && fs.readFileSync(path.join(PUB, 'css', 'paleta.css'), 'utf8').includes('--btn-suave-borde:'), 'el filo sale de paleta.css');
  // El escritorio sigue con su relleno de siempre fuera de las media queries.
  assert.ok(css.includes('#activos-overlay > .modal.modal-activos{padding-left:72px;padding-bottom:96px}'));
});

test('la franja «modo demo» publica su alto para que el límite la descuente', () => {
  assert.ok(state.includes("document.documentElement.style.setProperty('--seed-demo-alto', alto + 'px');"));
});
