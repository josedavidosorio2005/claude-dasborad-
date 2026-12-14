// s10-cargas-solo-clientes-con-acceso-14dic.test.js — revisión de seguridad del 11/12/2026 (S10): GET /dashboard/cargas
// mostraba los metadatos (archivo, quién cargó, periodo, cuántas filas) de las cargas de TODOS los clientes a cualquiera
// con cargarDatos (p. ej. un REPORTES sin acceso a ese cliente); solo el contenido se ocultaba (Fase 81). Decisión del
// usuario (14/12/2026): cada quien ve solo las cargas de los clientes a los que tiene acceso; el administrador completo,
// todas. Datos INVENTADOS.
'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { request, app, tokenFor, MASTER_PASSWORD } = require('./helpers');

const auth = (t) => ({ Authorization: 'Bearer ' + t });
async function crearUsuario(admin, rol, perms) {
  const user = 's10_' + Math.random().toString(36).slice(2, 8);
  const r = await request(app).post('/api/users').set(auth(admin)).send({ nombre: 'Persona Ficticia S10', user, password: 'ClaveS10#2026', rol, perms });
  assert.equal(r.status, 201, JSON.stringify(r.body));
  return tokenFor(user, 'ClaveS10#2026');
}
async function cargar(admin, cliente, seccion, periodo, filas) {
  const r = await request(app).post('/api/dashboard/cargas').set(auth(admin)).send({ cliente, seccion, cadencia: 'mensual', periodo, filas });
  assert.equal(r.status, 201, JSON.stringify(r.body));
  return r.body.id;
}

test('S10: con cargarDatos y sin acceso a un cliente, no ve ni la metadata de sus cargas; las de sus clientes, sí', async () => {
  const admin = await tokenFor('admin', MASTER_PASSWORD);
  const idMob = await cargar(admin, 'MOBILIZE', 'notas', '2025-03', [{ nota: 'inventada S10' }]);
  const idOrl = await cargar(admin, 'ORLANT', 'tipificacion', '2025-03', [{ linea: '3P', tipificacion: 'INVENTADA S10', cantidad: 1 }]);
  for (const rol of ['REPORTES', 'CALIDAD']) {
    const t = await crearUsuario(admin, rol, { cargarDatos: true, campana_ORLANT: true }); // sin MOBILIZE
    const todas = await request(app).get('/api/dashboard/cargas').set(auth(t));
    assert.equal(todas.status, 200, rol + ': ' + JSON.stringify(todas.body));
    assert.ok(!todas.body.some((c) => c.cliente === 'MOBILIZE'), rol + ': sin acceso a MOBILIZE, ninguna de sus cargas');
    const orl = todas.body.find((c) => c.id === idOrl);
    assert.ok(orl, rol + ': con acceso a ORLANT, sus cargas siguen');
    assert.equal(orl.filas.length, 1, rol + ': y con su contenido');
    for (const q of ['?cliente=MOBILIZE', '?cliente=MOBILIZE&seccion=notas']) {
      const r = await request(app).get('/api/dashboard/cargas' + q).set(auth(t));
      assert.equal(r.status, 200);
      assert.deepEqual(r.body, [], rol + ' ' + q);
    }
  }
  // El administrador completo sigue viendo las de todos.
  const adm = await request(app).get('/api/dashboard/cargas').set(auth(admin));
  assert.ok(adm.body.some((c) => c.id === idMob) && adm.body.some((c) => c.id === idOrl));
});

test('S10: quien no puede cargar sigue sin entrar (403), como antes', async () => {
  const admin = await tokenFor('admin', MASTER_PASSWORD);
  const t = await crearUsuario(admin, 'CLIENTES_DASH', { ClientesDash: true, cliente_ORLANT: true });
  assert.equal((await request(app).get('/api/dashboard/cargas').set(auth(t))).status, 403);
});
