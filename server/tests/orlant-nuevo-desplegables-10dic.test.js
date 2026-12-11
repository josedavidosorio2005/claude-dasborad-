// orlant-nuevo-desplegables-10dic.test.js — revisión del 10/12/2026: un desplegable del ORLANT nuevo (Línea, Mes, Meses y
// Asesor de Calidad) que quedó abierto seguía abierto al volver a abrir el tablero. Ahora se cierra al cerrar el tablero,
// al cambiar de sección y al tocar fuera; abierto, sigue abierto mientras se marcan varias casillas.
'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const ON = require('../../public/js/orlant-nuevo.js');
const src = fs.readFileSync(path.join(__dirname, '..', '..', 'public', 'js', 'orlant-nuevo.js'), 'utf8');
const cuerpo = (nombre) => { const i = src.indexOf('function ' + nombre + '('); return src.slice(i, src.indexOf('\n}', i)); };

test('onCerrarDesplegables: cierra todos, o todos menos el que se está usando', () => {
  ON._on.abiertos = { lineas: true, meses: true, calases: true };
  ON.onCerrarDesplegables('meses');
  assert.deepEqual(ON._on.abiertos, { lineas: false, meses: true, calases: false });
  ON.onCerrarDesplegables();
  assert.deepEqual(ON._on.abiertos, { lineas: false, meses: false, calases: false });
});

test('se cierran al cerrar el tablero, al cambiar de sección y al tocar fuera', () => {
  assert.match(cuerpo('closeOrlantNuevo'), /onCerrarDesplegables\(\)/);
  const ev = cuerpo('_onEventos');
  assert.match(ev, /if \(ds\.onSeccion\) \{\s*onCerrarDesplegables\(\);/);
  assert.match(ev, /addEventListener\('click', function \(ev\) \{\s*var dd = [^;]*closest\('details\.on-dd'\)[^;]*;\s*onCerrarDesplegables\(dd \? dd\.dataset\.onDd : undefined\);/);
});
