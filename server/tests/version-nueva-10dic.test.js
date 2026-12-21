// version-nueva-10dic.test.js — 10/12/2026 (Edwin, ADMIN, no veía el botón «Nuevo» de ORLANT, ni en su cuenta ni en
// la del cliente). El botón no depende del rol: solo de que el tablero sea ORLANT. Ahora se pinta apenas se abre el
// tablero (sin esperar los datos) y una pestaña que quedó de un deploy viejo recibe un aviso fijo para recargar.
'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const PUB = path.join(__dirname, '..', '..', 'public');
const V = require(path.join(PUB, 'js', 'version-nueva.js'));
Object.assign(global, require('../../public/js/orlant-nuevo-logic.js')); // 21/12: la ficha de cada campaña vive ahí
const ON = require(path.join(PUB, 'js', 'orlant-nuevo.js'));
const leer = (f) => fs.readFileSync(path.join(PUB, f), 'utf8');

test('versionNuevaEsVieja: solo con los dos BUILD_ID y distintos', () => {
  assert.equal(V.versionNuevaEsVieja('100', '200'), true);
  assert.equal(V.versionNuevaEsVieja('200', '200'), false);
  for (const [a, b] of [[undefined, '200'], ['100', undefined], ['', '200'], ['100', ''], [null, null], [100, '200']]) {
    assert.equal(V.versionNuevaEsVieja(a, b), false, JSON.stringify([a, b]));
  }
});

test('botón «Nuevo»: depende solo del cliente ORLANT, nunca del rol', () => {
  const clases = new Set(['hidden']);
  const boton = { classList: { toggle: (c, on) => { if (on) clases.add(c); else clases.delete(c); } } };
  global.document = { getElementById: (id) => (id === 'gd-nuevo-btn' ? boton : null) };
  try {
    for (const usuario of [null, { rol: 'ADMIN', id: 40 }, { rol: 'CLIENTES_DASH' }, { rol: 'SUPERVISOR' }]) {
      global.currentUser = usuario;
      ON.onPintarBotonNuevo('ORLANT');
      assert.equal(clases.has('hidden'), false, JSON.stringify(usuario));
      ON.onPintarBotonNuevo('MOBILIZE');
      assert.equal(clases.has('hidden'), true);
    }
  } finally { delete global.document; delete global.currentUser; }
  assert.doesNotMatch(String(ON.onPintarBotonNuevo), /rol|isFullAdmin|currentUser|perm/);
});

test('openGenericDashboard pinta «Nuevo» y revisa la versión ANTES de esperar los datos del tablero', () => {
  const s = leer('js/dashboard-generic.js');
  const ini = s.indexOf('async function openGenericDashboard(');
  const cuerpo = s.slice(ini, s.indexOf('\n}', ini));
  const iBoton = cuerpo.indexOf('onPintarBotonNuevo(cliente)');
  const iVersion = cuerpo.indexOf('versionNuevaRevisar()');
  const iBoot = cuerpo.indexOf('await _gdBootstrap()');
  assert.ok(iBoton !== -1 && iVersion !== -1 && iBoot !== -1);
  assert.ok(iBoton < iBoot && iVersion < iBoot);
});

test('index.html carga version-nueva.js; el aviso no se puede cerrar y pide recargar', () => {
  assert.match(leer('index.html'), /<script src="js\/version-nueva\.js"><\/script>/);
  const js = leer('js/version-nueva.js');
  assert.match(js, /cache: 'no-store'/);
  assert.match(js, /role', 'alert'/);
  assert.match(js, /location\.reload\(\)/);
  assert.doesNotMatch(js, /innerHTML/, 'el texto va con textContent');
  assert.match(leer('index.html'), /<link rel="stylesheet" href="css\/version-nueva\.css">/);
  assert.match(leer('css/version-nueva.css'), /\.version-nueva-aviso\{position:fixed;[^}]*z-index:var\(--z-toast\)/);
});
