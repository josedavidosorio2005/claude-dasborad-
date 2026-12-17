'use strict';
// auditoria-calidad-17dic.test.js — Auditoría del 17/12/2026: en la pestaña Calidad, Escape cierra la lista «Mes» o «Asesor»
// que esté abierta (y solo eso), y con las listas cerradas sigue cerrando la ventana de detalle.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

test('Escape cierra la lista abierta, le devuelve el foco y no llega al tablero', () => {
  const texto = fs.readFileSync(path.join(__dirname, '..', '..', 'public', 'js', 'calidad-panel.js'), 'utf8');
  const i = texto.indexOf("document.addEventListener('keydown'");
  const bloque = texto.slice(i, texto.indexOf('}, true);', i) + 9);
  let oir, pick = null, cerradas = 0;
  const ov = { hidden: false };
  const document = { addEventListener: (t, f, captura) => { assert.equal(captura, true); oir = f; }, getElementById: () => ov, querySelector: () => pick };
  new Function('document', '_cmpCerrarTodo', bloque)(document, () => { cerradas++; });
  const tecla = (key) => { const e = { key, frenado: 0, stopPropagation() { e.frenado++; }, preventDefault() {} }; oir(e); return e.frenado; };
  const lista = (visible) => { const p = { open: true, foco: 0, getClientRects: () => (visible ? [1] : []), querySelector: () => ({ focus() { p.foco++; } }) }; return p; };

  pick = lista(true);
  assert.equal(tecla('a'), 0);
  assert.equal(pick.open, true);
  assert.equal(tecla('Escape'), 1);
  assert.deepEqual([pick.open, pick.foco, cerradas], [false, 1, 0]);
  pick = lista(false); // quedó abierta en un tablero que ya no se ve: no se come el Escape de lo que está encima
  tecla('Escape');
  assert.deepEqual([pick.open, cerradas], [true, 1]);
  pick = null; ov.hidden = true;
  assert.equal(tecla('Escape'), 0);
});
