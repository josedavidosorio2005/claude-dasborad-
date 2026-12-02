// faseE1-orlant-sin-filtro-linea.test.js — Fase E1 (Edwin, reunión 02/12/2026): ORLANT real, Tipificación de llamadas
// y de WhatsApp SIN el filtro «Línea (General / 3P)» (Salida General / 3P / sin clasificar): al aplicarlo, los datos
// desaparecían. Siguen las tarjetas por línea y «Clasificación de asesores».
'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const s = fs.readFileSync(path.join(__dirname, '..', '..', 'public', 'js', 'tipificacion.js'), 'utf8');

test('Fase E1: Tipificación ya no dibuja el filtro de línea ni sus opciones', () => {
  assert.ok(!s.includes('tipif-f-linea-'), 'sin el select de línea en ninguna mitad');
  assert.ok(!s.includes("'Salida General'"), 'sin las opciones Salida General / 3P / sin clasificar');
  assert.ok(!s.includes('_tipificacionLineaOptionsHtml'), 'sin la función de opciones');
});
test('Fase E1: sin el select, el pedido nunca lleva linea (los datos no desaparecen)', () => {
  // El lector devuelve '' cuando el elemento no existe, y el pedido solo agrega linea si tiene valor.
  assert.ok(s.includes("function v(id){ var el = document.getElementById(id); return el ? el.value.trim() : ''; }"));
  assert.ok(s.includes("if(deCanal.linea) params.set('linea', deCanal.linea);"));
});
test('Fase E1: siguen las tarjetas por línea y la Clasificación de asesores', () => {
  assert.ok(s.includes("id=\"tipif-lineas-'+i+'-'+c.canal+'\""));
  assert.ok(s.includes('Clasificación de asesores</button>'));
});
