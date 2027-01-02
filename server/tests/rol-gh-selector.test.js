// rol-gh-selector.test.js — 16/12/2026: el selector de rol de «Crear usuario» / «Editar usuario» no tenía
// GESTION_HUMANA, así que editar una cuenta de ese rol desde Administración mandaba el rol vacío y el servidor
// respondía «Rol invalido». Ahora el selector trae todos los roles que acepta el servidor. Datos SINTETICOS.
'use strict';
const { test, before } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { request, app, tokenFor, MASTER_PASSWORD, conVersion } = require('./helpers');
const { ROLES } = require('../validation');

const H = (t) => ({ Authorization: 'Bearer ' + t });
const PUBLIC = path.join(__dirname, '..', '..', 'public');
let admin, idGh;

function opcionesDelSelector() {
  const index = fs.readFileSync(path.join(PUBLIC, 'index.html'), 'utf8');
  const ini = index.indexOf('<select id="mu-rol"');
  assert.ok(ini > 0, 'no se encontró el selector de rol');
  const sel = index.slice(ini, index.indexOf('</select>', ini));
  return Array.from(sel.matchAll(/<option value="([A-Z_]+)">/g), (m) => m[1]);
}

before(async () => {
  admin = await tokenFor('admin', MASTER_PASSWORD);
  const r = await request(app).post('/api/users').set(H(admin))
    .send({ nombre: 'Persona Ficticia GH', user: 'ficticia_gh', password: 'Clave#FicticiaGH1', rol: 'GESTION_HUMANA', perms: {} });
  assert.equal(r.status, 201, JSON.stringify(r.body));
  idGh = r.body.id;
});

test('el selector de rol del formulario de usuario tiene GESTION_HUMANA', () => {
  assert.ok(opcionesDelSelector().includes('GESTION_HUMANA'));
});

test('el selector trae exactamente los roles que acepta el servidor (y los de ALL_ROLES)', () => {
  const opciones = opcionesDelSelector();
  assert.deepEqual([...opciones].sort(), [...ROLES].sort());
  const src = fs.readFileSync(path.join(PUBLIC, 'js', 'constants.js'), 'utf8');
  const bloque = src.slice(src.indexOf('var ALL_ROLES = ['), src.indexOf('];', src.indexOf('var ALL_ROLES = [')));
  const allRoles = Array.from(bloque.matchAll(/key:'([A-Z_]+)'/g), (m) => m[1]);
  assert.deepEqual([...opciones].sort(), [...allRoles].sort());
});

test('editar una cuenta de Gestión humana como lo hace el formulario guarda el nombre y conserva el rol', async () => {
  const r = await request(app).put('/api/users/' + idGh).set(H(admin))
    .send(conVersion(idGh, { nombre: 'Persona Ficticia GH Completa', user: 'ficticia_gh2', rol: 'GESTION_HUMANA', perms: { Calidad: false, Gerencia: false, ClientesDash: false, cargarDatos: false } }));
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.equal(r.body.nombre, 'Persona Ficticia GH Completa');
  assert.equal(r.body.user, 'ficticia_gh2');
  assert.equal(r.body.rol, 'GESTION_HUMANA');
  assert.deepEqual(Object.keys(r.body.perms).filter((k) => r.body.perms[k] === true), []);
  // Con el rol vacío (lo que mandaba el formulario antes) el servidor lo rechaza sin cambiar nada.
  const malo = await request(app).put('/api/users/' + idGh).set(H(admin)).send(conVersion(idGh, { nombre: 'Otro', rol: '' }));
  assert.equal(malo.status, 400);
  const u = (await request(app).get('/api/users').set(H(admin))).body.find((x) => x.id === idGh);
  assert.equal(u.nombre, 'Persona Ficticia GH Completa');
});
