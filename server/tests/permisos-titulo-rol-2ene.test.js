// permisos-titulo-rol-2ene.test.js — 2/1/2027: en Permisos, al abrir un rol, el título mostraba «&#129309; DASHBOARD CLIENTES» en vez del ícono.
// Los íconos están escritos como código HTML (constants.js) y el título los ponía como texto.
'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs'), path = require('path'), vm = require('vm');

// Lo que lee la persona: sin etiquetas y con cada código ya convertido en su ícono.
const seVe = (html) => html.replace(/<[^>]+>/g, '').replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n))).replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
// Un elemento que, como el navegador, escapa lo que le llega por textContent.
function elemento() {
  let html = ''; const clases = new Set();
  return {
    style: {}, value: '', dataset: {}, addEventListener() {}, setAttribute() {}, querySelector: () => null, querySelectorAll: () => [],
    classList: { add: (c) => clases.add(c), remove: (c) => clases.delete(c), contains: (c) => clases.has(c), toggle: (c, si) => (si ? clases.add(c) : clases.delete(c)) },
    get innerHTML() { return html; }, set innerHTML(v) { html = String(v); },
    get textContent() { return seVe(html); }, set textContent(v) { html = String(v).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); },
  };
}
function permisos() {
  const els = {}, el = (id) => (els[id] = els[id] || elemento());
  const sb = { console, setTimeout, clearTimeout, document: { getElementById: el, querySelector: () => null, querySelectorAll: () => [], addEventListener() {}, createElement: elemento } };
  sb.window = sb; sb.addEventListener = () => {}; vm.createContext(sb);
  for (const f of ['esc', 'registro-clientes', 'constants', 'state', 'dashboards-logic', 'roles-perms']) vm.runInContext(fs.readFileSync(path.join(__dirname, '..', '..', 'public', 'js', f + '.js'), 'utf8'), sb, { filename: f });
  vm.runInContext('users = []; isFullAdmin = function () { return true; }; can = canAccessRole = function () { return true; }; showToast = function () {}; renderPermTable = renderAuxPerms = function () {};', sb);
  return { sb, el, roles: JSON.parse(vm.runInContext('JSON.stringify(ALL_ROLES)', sb)) };
}

test('Permisos: al abrir cualquier rol, el título muestra su ícono y su nombre, nunca el código', () => {
  const { sb, el, roles } = permisos(); assert.ok(roles.length >= 9);
  for (const r of roles) {
    sb.openRoleDetail(r.key); const t = el('detail-title');
    assert.equal(t.textContent, String.fromCodePoint(Number(/^&#(\d+);$/.exec(r.icon)[1])) + ' ' + r.label, r.key);
    assert.doesNotMatch(t.textContent, /&#|\d{5}/, r.key);
    assert.equal(t.innerHTML.replace(/<span aria-hidden="true">.*?<\/span> /, ''), r.label, r.key + ': el lector de pantalla dice solo el nombre del rol');
  }
});

test('Permisos: el ícono del título es el mismo de la tarjeta del rol', () => {
  const { sb, el, roles } = permisos(); sb.renderRoles('');
  const tarjetas = el('roles-grid').innerHTML;
  for (const r of roles) { sb.openRoleDetail(r.key); assert.ok(tarjetas.includes('<div class="role-icon">' + r.icon + '</div><div class="role-name">' + r.label + '</div>'), r.key); assert.ok(el('detail-title').innerHTML.includes('>' + r.icon + '<'), r.key); }
});
