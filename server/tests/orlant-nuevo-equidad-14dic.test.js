// orlant-nuevo-equidad-14dic.test.js — pedido de Edwin (reunión del 14/12/2026): «Equidad profesionales» también en el
// ORLANT nuevo, con la misma visual y para los mismos roles, sin quitarla del ORLANT de siempre. Como la sección «STA»
// (orlant-nuevo-sta-11dic): la MISMA app de la pestaña de siempre (eqCrearApp + EQ_MARKUP en un Shadow DOM, con los
// datos de /orlant/equidad/estado) y solo aparece si /orlant/equidad/hay dice que hay citas y acceso (403 o
// { hay: false } a quien no tiene Equidad; esos permisos los prueban s3-equidad y la matriz de fase118). Sin rutas nuevas.
'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..', '..');
const PUB = path.join(ROOT, 'public');
const JS = fs.readFileSync(path.join(PUB, 'js', 'orlant-nuevo.js'), 'utf8');
const L = require('../../public/js/orlant-nuevo-logic.js');
Object.assign(global, L);
const ON = require('../../public/js/orlant-nuevo.js');

test('la sección «Equidad profesionales» va después de «STA y gestiones proactivas» y solo se muestra con acceso y citas', () => {
  assert.deepEqual(ON.ON_SECCIONES.slice(-2).map((x) => [x.key, x.label]), [['proactivas', 'STA y gestiones proactivas'], ['equidad', 'Equidad profesionales']]); // 23/12: la STA, con las otras gestiones
  const keys = (sta, eq) => ON.onSeccionesVisibles(sta, eq).map((x) => x.key).join(',');
  assert.equal(keys(true, true), 'inbound,servicio,outbound,agendas,calidad,proactivas,equidad');
  assert.equal(keys(false, true), 'inbound,servicio,outbound,agendas,calidad,equidad');
  assert.equal(keys(true, false), 'inbound,servicio,outbound,agendas,calidad,proactivas', 'sin acceso o sin citas');
  assert.equal(keys(null, null), 'inbound,servicio,outbound,agendas,calidad', 'mientras no responde');
  assert.equal(keys(true), 'inbound,servicio,outbound,agendas,calidad,proactivas', 'sin respuesta de Equidad no se muestra');
  assert.match(JS, /'<nav class="on-nav" aria-label="Secciones del tablero"><div class="on-nav-in">' \+ onMenuTogHtml\(_on\.menuPlegado\) \+ '<ul id="on-nav-lista">' \+ _onVisibles\(\)/);
  assert.match(JS, /function _onVisibles\(\) \{ return onSeccionesVisibles\(_on\.sta\.hay, _on\.eq\.hay, _on\.tot\.hay\); \}/);
});

test('usa la misma ruta y la misma app de la pestaña del ORLANT de siempre, sin rutas nuevas', () => {
  assert.match(JS, /apiRequest\('GET', '\/orlant\/equidad\/hay'\)\.then\(function \(r\) \{ return !!\(r && r\.hay === true\); \}, function \(\) \{ return false; \}\)/);
  assert.match(JS, /eqCrearApp\(root, \{ estado: _eqCargarEstado \}\)/);
  assert.match(JS, /root\.innerHTML = _eqHojaCss\(\) \+ EQ_MARKUP;/);
  assert.ok(!/\/orlant\/nuevo\/equidad/.test(JS), 'sin ruta propia');
  assert.ok(!/equidad/i.test(fs.readFileSync(path.join(ROOT, 'server', 'routes', 'orlant-nuevo.js'), 'utf8')), 'el servidor del nuevo no cambia');
  // Si quedó elegida y esta vez no hay acceso, vuelve a Tráfico inbound.
  assert.match(JS, /_on\.eq\.hay = eqHay; _onTrasHay\('eq'\);/); // lo decide _onTrasHay (orlant-nuevo-cache-15dic)
});

test('la app se monta una vez por apertura y se vuelve a enganchar al pintar', () => {
  assert.match(JS, /_on\.eq\.el = null; _on\.eq\.error = false;/, 'cada apertura la monta de nuevo');
  assert.match(JS, /if \(eqS\) onEquidadEnganchar\(\);/);
  assert.match(JS, /cont\.appendChild\(_on\.eq\.el\);/);
  assert.equal(ON.onEquidadHtml(), '<div class="on-eq" id="on-eq"></div>');
  ON._on.eq.error = true;
  assert.match(ON.onEquidadHtml(), /role="alert">No se pudo abrir Equidad profesionales\./);
  ON._on.eq.error = false;
});

test('no se quita del ORLANT de siempre: su pestaña, su panel y su exportación siguen igual', () => {
  const db = fs.readFileSync(path.join(ROOT, 'server', 'db.js'), 'utf8');
  assert.match(db, /runOnceMigration\('faseEQ_orlant_equidad_tab_v1', agregarEquidadOrlant\);/);
  const gd = fs.readFileSync(path.join(PUB, 'js', 'dashboard-generic.js'), 'utf8');
  assert.match(gd, /if\(p\.tipo === 'equidad_panel'\)\{ _equidadRenderPanel\(p, i\); return; \}/);
  const eq = fs.readFileSync(path.join(PUB, 'js', 'orlant-equidad.js'), 'utf8');
  assert.match(eq, /function equidadDestapar\(tabs\)/);
  assert.match(eq, /async function _equidadRenderPanel\(p, i\)/);
  const html = fs.readFileSync(path.join(PUB, 'index.html'), 'utf8');
  assert.ok(html.indexOf('js/orlant-equidad.js') > 0 && html.indexOf('js/orlant-equidad-app.js') > 0, 'la página del nuevo ya carga la app de Equidad');
});
