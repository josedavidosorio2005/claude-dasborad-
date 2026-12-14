// orlant-nuevo-menu-14dic.test.js — pedido de Edwin (reunión del 14/12/2026): el menú lateral del ORLANT nuevo se
// puede plegar y desplegar como el de los otros tableros (gd-menu-lateral.js): un botón arriba del menú («« » para
// ocultarlo y «» Menú» para mostrarlo), la misma preferencia guardada (gd-menu-plegado) y solo desde 901 px (en 900 px o
// menos el menú va arriba, como siempre). Al plegarlo, el tablero usa el ancho que queda.
'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

const PUB = path.join(__dirname, '..', '..', 'public');
const JS = fs.readFileSync(path.join(PUB, 'js', 'orlant-nuevo.js'), 'utf8');
const CSS = fs.readFileSync(path.join(PUB, 'css', 'orlant-nuevo.css'), 'utf8');
const L = require('../../public/js/orlant-nuevo-logic.js');
Object.assign(global, { ON_CE: L.ON_CE, onFmtP: L.onFmtP });
const ON = require('../../public/js/orlant-nuevo.js');

test('el botón dice lo que hace y a qué lista controla, abierto y plegado (como el de los otros tableros)', () => {
  const abierto = ON.onMenuTogHtml(false), plegado = ON.onMenuTogHtml(true);
  for (const h of [abierto, plegado]) {
    assert.match(h, /^<button type="button" class="on-nav-tog" data-on-accion="menu" aria-controls="on-nav-lista" /);
  }
  assert.match(abierto, /aria-expanded="true" aria-label="Ocultar el menú"><span aria-hidden="true">«<\/span><\/button>$/);
  assert.match(plegado, /aria-expanded="false" aria-label="Mostrar el menú"><span aria-hidden="true">»<\/span> <span class="on-nav-tog-txt">Menú<\/span><\/button>$/);
  // Mismos textos que gd-menu-lateral.js.
  const gd = fs.readFileSync(path.join(PUB, 'js', 'gd-menu-lateral.js'), 'utf8');
  assert.match(gd, /plegar \? 'Mostrar el menú' : 'Ocultar el menú'/);
});

test('el botón va arriba de la lista de secciones y el plegado se marca en el contenedor', () => {
  assert.match(JS, /'<nav class="on-nav" aria-label="Secciones del tablero"><div class="on-nav-in">' \+ onMenuTogHtml\(_on\.menuPlegado\) \+ '<ul id="on-nav-lista">' \+ onSeccionesVisibles\(_on\.sta\.hay, _on\.eq\.hay\)/);
  assert.match(JS, /'<div class="on-layout' \+ \(_on\.menuPlegado \? ' on-menu-plegado' : ''\) \+ '">' \+ nav/);
  assert.match(JS, /case 'menu': \{/);
  assert.match(JS, /_on\.menuPlegado = !_on\.menuPlegado; _onMenuGuardar\(_on\.menuPlegado\);/);
  assert.match(JS, /_onFocoDe\('\[data-on-accion="menu"\]'\)/, 'el foco vuelve al botón');
  assert.match(JS, /_on\.menuPlegado = _onMenuPlegadoGuardado\(\);/, 'al abrir, la preferencia guardada');
});

test('la preferencia es la misma de los otros tableros (gd-menu-plegado) y sin almacenamiento no falla', () => {
  const gd = require('../../public/js/gd-menu-lateral.js');
  assert.ok(gd, 'gd-menu-lateral.js se carga');
  const src = fs.readFileSync(path.join(PUB, 'js', 'gd-menu-lateral.js'), 'utf8');
  assert.match(src, /var GD_MENU_CLAVE_PLEGADO = 'gd-menu-plegado';/);
  assert.match(JS, /var ON_MENU_CLAVE = 'gd-menu-plegado';/);
  const guardado = {};
  global.localStorage = { getItem: (k) => (k in guardado ? guardado[k] : null), setItem: (k, v) => { guardado[k] = String(v); } };
  try {
    assert.equal(ON._onMenuPlegadoGuardado(), false, 'sin preferencia, abierto');
    ON._onMenuGuardar(true);
    assert.equal(guardado['gd-menu-plegado'], '1');
    assert.equal(ON._onMenuPlegadoGuardado(), true);
    ON._onMenuGuardar(false);
    assert.equal(guardado['gd-menu-plegado'], '0');
    assert.equal(ON._onMenuPlegadoGuardado(), false);
    global.localStorage = { getItem() { throw new Error('bloqueado'); }, setItem() { throw new Error('bloqueado'); } };
    assert.equal(ON._onMenuPlegadoGuardado(), false);
    assert.doesNotThrow(() => ON._onMenuGuardar(true));
  } finally {
    delete global.localStorage;
  }
});

test('CSS: plegado oculta solo la lista desde 901 px; en 900 px o menos, el menú de arriba de siempre y sin botón', () => {
  assert.match(CSS, /\.on-layout\.on-menu-plegado\{grid-template-columns:auto minmax\(0,1fr\);\}/);
  assert.match(CSS, /\.on-layout\.on-menu-plegado \.on-nav ul\{display:none;\}/);
  assert.match(CSS, /\.on-nav-in\{position:sticky;top:var\(--on-cab,76px\);/, 'el botón y la lista se quedan pegados bajo el encabezado');
  const m900 = CSS.slice(CSS.indexOf('@media (max-width:900px){'));
  const bloque = m900.slice(0, m900.indexOf('\n}'));
  assert.match(bloque, /\.on-nav-tog\{display:none;\}/);
  assert.match(bloque, /\.on-nav-in\{position:static;padding:0;\}/);
  assert.match(bloque, /\.on-layout\.on-menu-plegado\{grid-template-columns:minmax\(0,1fr\);\}/);
  assert.match(bloque, /\.on-layout\.on-menu-plegado \.on-nav ul\{display:flex;\}/);
  assert.match(CSS, /\.on-nav-tog:focus-visible/, 'foco visible como los demás botones');
});

test('las gráficas toman el ancho que deja el menú (abierto 230 px, plegado lo que mida)', () => {
  assert.match(JS, /var nav = host\.querySelector\('\.on-nav'\), menu = nav && nav\.offsetWidth \? nav\.offsetWidth : \(_on\.menuPlegado \? ON_MENU_PLEGADO_ANCHO : 230\);/);
  assert.match(JS, /return Math\.min\(1520, w - menu\) - 102;/);
});
