// s2-usuarios-delegados-14dic.test.js — revisión de seguridad del 11/12/2026 (S2): quien gestiona usuarios sin ser
// administrador completo solo asigna los roles que tiene delegados (role_<ROL>, como la pantalla: canAccessRole) y
// solo da permisos que él mismo tiene; GESTION_HUMANA, SISTEMAS y REPORTES, solo el admin completo. El módulo propio
// del rol (ROLE_DEFAULT) va con el rol, y cargar_<m> lo da quien tiene cargarDatos. El administrador completo no
// cambia. Datos INVENTADOS.
'use strict';
const { test, before } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const bcrypt = require('bcryptjs');
const { request, app, db, tokenFor, MASTER_PASSWORD, conVersion } = require('./helpers');

const H = (t) => ({ Authorization: 'Bearer ' + t });
const CLAVE = 'Clave#2026x';
function crear(user, rol, perms) {
  return db.prepare(`INSERT INTO users (nombre, user, rol, active, password_hash, perms, createdAt, debe_cambiar_password) VALUES (?,?,?,1,?,?,?,0)`)
    .run('Prueba ' + user, user, rol, bcrypt.hashSync(CLAVE, 4), JSON.stringify(perms), new Date().toISOString()).lastInsertRowid;
}
let admin, aux, idCalidad, idGh;
const nuevo = (user, rol, perms) => ({ nombre: 'Prueba ' + user, user, password: 'Otra#Clave2026', rol, perms });

before(async () => {
  admin = await tokenFor('admin', MASTER_PASSWORD);
  // Un auxiliar con gestión de usuarios y SOLO el rol CALIDAD delegado, con acceso a la campaña ORLANT.
  crear('s2_aux', 'AUX_ADMIN', {
    crearUsuarios: true, editarUsuarios: true, gestionPermisos: true, cambiarPassword: true, suspenderUsuarios: true,
    eliminarUsuarios: true, role_CALIDAD: true, campana_ORLANT: true,
  });
  aux = await tokenFor('s2_aux', CLAVE);
  idCalidad = crear('s2_cal', 'CALIDAD', { Calidad: true, campana_ORLANT: true });
  idGh = crear('s2_gh', 'GESTION_HUMANA', { GestionHumana: true });
});

test('con el rol delegado, crea un CALIDAD con su módulo y una campaña que él tiene', async () => {
  const r = await request(app).post('/api/users').set(H(aux)).send(nuevo('s2_ok', 'CALIDAD', { Calidad: true, campana_ORLANT: true }));
  assert.equal(r.status, 201, JSON.stringify(r.body));
});

test('no crea usuarios de un rol que no tiene delegado (GESTION_HUMANA, SISTEMAS, REPORTES)', async () => {
  for (const rol of ['GESTION_HUMANA', 'SISTEMAS', 'REPORTES']) {
    const r = await request(app).post('/api/users').set(H(aux)).send(nuevo('s2_' + rol.toLowerCase(), rol, {}));
    assert.equal(r.status, 403, rol + ': ' + JSON.stringify(r.body));
  }
});

test('GESTION_HUMANA, SISTEMAS y REPORTES, solo el admin completo, aunque el gestor tenga el rol delegado', async () => {
  crear('s2_aux2', 'AUX_ADMIN', { crearUsuarios: true, role_GESTION_HUMANA: true, role_SISTEMAS: true, role_REPORTES: true, campana_ORLANT: true, cargarDatos: true });
  const aux2 = await tokenFor('s2_aux2', CLAVE);
  for (const [rol, perms] of [['GESTION_HUMANA', { GestionHumana: true }], ['SISTEMAS', {}], ['REPORTES', { Calidad: true, campana_ORLANT: true }]]) {
    const r = await request(app).post('/api/users').set(H(aux2)).send(nuevo('s2_d' + rol.toLowerCase(), rol, perms));
    assert.equal(r.status, 403, rol);
  }
});

test('no da permisos de módulo que él no tiene (Gerencia, Inventario, cargarDatos, role_X)', async () => {
  for (const extra of [{ Gerencia: true }, { Inventario: true }, { cargarDatos: true }, { role_GESTION_HUMANA: true }]) {
    const r = await request(app).post('/api/users').set(H(aux)).send(nuevo('s2_x' + Object.keys(extra)[0].toLowerCase(), 'CALIDAD', { Calidad: true, ...extra }));
    assert.equal(r.status, 403, JSON.stringify(extra));
  }
  const p = await request(app).put('/api/users/' + idCalidad + '/perms').set(H(aux)).send(conVersion(idCalidad, { perms: { Calidad: true, campana_ORLANT: true, Inventario: true } }));
  assert.equal(p.status, 403);
  const e = await request(app).put('/api/users/' + idCalidad).set(H(aux)).send(conVersion(idCalidad, { perms: { Calidad: true, campana_ORLANT: true, Gerencia: true } }));
  assert.equal(e.status, 403);
});

test('no cambia el rol de un usuario a uno que no tiene delegado', async () => {
  const r = await request(app).put('/api/users/' + idCalidad).set(H(aux)).send(conVersion(idCalidad, { rol: 'SISTEMAS' }));
  assert.equal(r.status, 403);
  assert.equal(db.prepare('SELECT rol FROM users WHERE id = ?').get(idCalidad).rol, 'CALIDAD');
});

test('no toca usuarios de un rol que no tiene delegado (contraseña, permisos, suspender, borrar)', async () => {
  assert.equal((await request(app).put('/api/users/' + idGh + '/password').set(H(aux)).send({ password: 'Nueva#Clave2026' })).status, 403);
  assert.equal((await request(app).put('/api/users/' + idGh + '/perms').set(H(aux)).send(conVersion(idGh, { perms: { GestionHumana: true } }))).status, 403);
  assert.equal((await request(app).put('/api/users/' + idGh + '/active').set(H(aux)).send(conVersion(idGh))).status, 403);
  assert.equal((await request(app).delete('/api/users/' + idGh).set(H(aux)).send(conVersion(idGh))).status, 403);
  assert.equal(db.prepare('SELECT active FROM users WHERE id = ?').get(idGh).active, 1);
});

test('quitar permisos y editar sin tocarlos sigue funcionando', async () => {
  const r = await request(app).put('/api/users/' + idCalidad + '/perms').set(H(aux)).send(conVersion(idCalidad, { perms: { Calidad: true, campana_ORLANT: false } }));
  assert.equal(r.status, 200, JSON.stringify(r.body));
  const e = await request(app).put('/api/users/' + idCalidad).set(H(aux)).send(conVersion(idCalidad, { nombre: 'Prueba renombrada' }));
  assert.equal(e.status, 200, JSON.stringify(e.body));
});

test('el administrador completo sigue pudiendo todo', async () => {
  const r = await request(app).post('/api/users').set(H(admin)).send(nuevo('s2_admin_gh', 'GESTION_HUMANA', { GestionHumana: true, Inventario: true }));
  assert.equal(r.status, 201);
});

test('ROLE_DEFAULT del servidor es el mismo de la pantalla (public/js/constants.js)', () => {
  const src = fs.readFileSync(path.join(__dirname, '..', '..', 'public', 'js', 'constants.js'), 'utf8');
  const m = /var ROLE_DEFAULT = (\{[^}]*\});/.exec(src);
  assert.ok(m, 'ROLE_DEFAULT en constants.js');
  const front = Function('return ' + m[1])();
  assert.deepEqual(require('../routes/usuarios').ROLE_DEFAULT, front);
});
