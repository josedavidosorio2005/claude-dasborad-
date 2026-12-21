// orlant-tablero-tarjeta-18dic.test.js — pedido de Edwin (17/12/2026): quitar del inicio la tarjeta «ORLANT · Tablero nuevo»
// para todos los roles, de forma reversible y sin borrar nada. A ORLANT se sigue entrando por su tablero (botón «Nuevo»).
'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const JS = path.join(__dirname, '..', '..', 'public', 'js');
const leer = (f) => fs.readFileSync(path.join(JS, f), 'utf8');

// Pinta el inicio con dashboards-core.js y devuelve el HTML de la grilla.
function inicio(esAdmin, interruptor) {
  const grid = { innerHTML: '', classList: { toggle() {} }, querySelector: () => null, insertAdjacentHTML(_d, h) { this.innerHTML += h; } };
  const ctx = {
    document: { getElementById: (id) => (id === 'dash-grid' ? grid : null) },
    console,
  };
  vm.createContext(ctx);
  vm.runInContext(leer('orlant-tablero.js').split('if (typeof module')[0], ctx);
  if (interruptor !== undefined) vm.runInContext('ORLANT_TABLERO_TARJETA_EN_INICIO = ' + interruptor + ';', ctx);
  return vm.runInContext(`orlantTableroVeTarjeta(${esAdmin})`, ctx);
}

test('la tarjeta no sale en el inicio para nadie, tampoco el administrador completo', () => {
  assert.equal(inicio(true), false);
  assert.equal(inicio(false), false);
});

test('es reversible: con el interruptor en true vuelve a salir solo al administrador completo', () => {
  assert.equal(inicio(true, true), true);
  assert.equal(inicio(false, true), false);
});

test('no se borra nada: la vista, su apertura y el botón «Nuevo» de ORLANT siguen', () => {
  const ot = leer('orlant-tablero.js');
  assert.match(ot, /async function openOrlantTablero\(\)/);
  assert.match(leer('dashboards-core.js'), /orlantTableroVeTarjeta\(isFullAdmin\(\)\)/);
  assert.match(leer('orlant-nuevo.js'), /Botón «Nuevo» en la cabecera del tablero: solo en las campañas con ficha\. En ORLANT, quien abre el tablero/);
  assert.ok(fs.existsSync(path.join(__dirname, '..', 'routes', 'orlant-tablero.js')));
});
