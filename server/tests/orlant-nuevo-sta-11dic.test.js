// orlant-nuevo-sta-11dic.test.js — pedido de Edwin (11/12/2026): sección «STA» en el ORLANT nuevo con el dashboard STA
// que el cliente ve hoy en el ORLANT de siempre (pestaña «Gestión de la base STA»): la MISMA app (staMontarCliente,
// vista «cliente»), así que mismos datos, permisos y fórmulas. Como allá, solo aparece si /orlant/sta/hay dice que hay
// casos (quien no tiene permiso de STA recibe 403 y no la ve; los permisos de /orlant/sta/* los prueba la matriz de
// fase118-matriz-acceso). «Gestión STA» y el HTML de Edwin no se tocan.
'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

const PUB = path.join(__dirname, '..', '..', 'public');
const JS = fs.readFileSync(path.join(PUB, 'js', 'orlant-nuevo.js'), 'utf8');
const L = require('../../public/js/orlant-nuevo-logic.js');
Object.assign(global, { ON_CE: L.ON_CE, onFmtP: L.onFmtP });
const ON = require('../../public/js/orlant-nuevo.js');

test('la sección STA va después de Calidad (y antes de Equidad, 14/12) y solo se muestra cuando el servidor dijo que hay base STA', () => {
  assert.deepEqual(ON.ON_SECCIONES.slice(4, 5).map((x) => [x.key, x.label]), [['sta', 'STA']]);
  const keys = (hay) => ON.onSeccionesVisibles(hay).map((x) => x.key).join(',');
  assert.equal(keys(true), 'inbound,servicio,outbound,agendas,calidad,sta');
  assert.equal(keys(false), 'inbound,servicio,outbound,agendas,calidad', 'sin casos o con 403');
  assert.equal(keys(null), 'inbound,servicio,outbound,agendas,calidad', 'mientras no responde');
  assert.match(JS, /'<nav class="on-nav" aria-label="Secciones del tablero"><div class="on-nav-in">' \+ onMenuTogHtml\(_on\.menuPlegado\) \+ '<ul id="on-nav-lista">' \+ onSeccionesVisibles\(_on\.sta\.hay, _on\.eq\.hay\)/);
});

test('usa la misma app y la misma ruta del STA del ORLANT de siempre (vista cliente), sin rutas nuevas', () => {
  assert.match(JS, /apiRequest\('GET', '\/orlant\/sta\/hay'\)\.then\(function \(r\) \{ return !!\(r && r\.hay === true\); \}, function \(\) \{ return false; \}\)/);
  assert.match(JS, /staMontarCliente\(el\)/);
  assert.ok(!/\/orlant\/nuevo\/sta/.test(JS), 'sin ruta propia');
  const sta = fs.readFileSync(path.join(PUB, 'js', 'orlant-sta.js'), 'utf8');
  assert.match(sta, /var app = staCrearApp\(root, _staApi\('cliente'\)/, 'la vista cliente (solo «Gráficas»)');
  assert.ok(!/orlant\/sta|orlant-sta/.test(fs.readFileSync(path.join(__dirname, '..', 'routes', 'orlant-nuevo.js'), 'utf8')), 'el servidor del nuevo no cambia');
  // Si la sección quedó elegida y esta vez no hay STA, vuelve a Tráfico inbound.
  assert.match(JS, /if \(_on\.seccion === 'sta' && !staHay\) _on\.seccion = 'inbound';/);
});

test('la app se monta una vez por apertura y se vuelve a enganchar al pintar (no se pierde con filtros ni tema)', () => {
  assert.match(JS, /_on\.sta\.el = null; _on\.sta\.error = false;/, 'cada apertura la monta de nuevo');
  assert.match(JS, /if \(sta\) onStaEnganchar\(\);/);
  assert.match(JS, /cont\.appendChild\(_on\.sta\.el\);/);
  assert.equal(ON.onStaHtml(), '<div class="on-sta" id="on-sta"></div>');
  ON._on.sta.error = true;
  assert.match(ON.onStaHtml(), /role="alert">No se pudo leer la base STA\./);
  ON._on.sta.error = false;
});

