// s4-centro-cargas-hlm-padre-14dic.test.js — revisión de seguridad del 11/12/2026 (S4): en el Centro de cargas,
// «Eliminar mes» y «Deshacer» en el padre de un cliente con sedes (Hospital La María, «Datos anteriores», de solo
// lectura desde la Fase 354b) solo los hace el administrador completo. Quien carga datos y tiene acceso al padre
// recibe 403 y no se toca nada; en una sede sigue pudiendo. Datos INVENTADOS.
'use strict';
const { test, before } = require('node:test');
const assert = require('node:assert/strict');
const bcrypt = require('bcryptjs');
const { request, app, db, tokenFor, MASTER_PASSWORD } = require('./helpers');
const { cargarTipificaciones } = require('../tipificaciones');

const H = (t) => ({ Authorization: 'Bearer ' + t });
const HLM = 'HOSPITAL LA MARIA';
const S33 = 'HOSPITAL LA MARIA - SEDE 33';
const MES = '2031-03';
function crear(user, rol, perms) {
  db.prepare(`INSERT INTO users (nombre, user, rol, active, password_hash, perms, createdAt, debe_cambiar_password) VALUES (?,?,?,1,?,?,?,0)`)
    .run('Prueba ' + user, user, rol, bcrypt.hashSync('Clave#2026x', 4), JSON.stringify(perms), new Date().toISOString());
  return tokenFor(user, 'Clave#2026x');
}
const subir = (campana, agente) => cargarTipificaciones(db, {
  campana, canal: 'LLAMADAS', archivoNombre: 's4.xlsx', cargadoPorNombre: 'Prueba S4',
  filas: [[agente, MES + '-04', null, null, 'Consulta', 'SKILL S4', null, null, null, null, null]],
});
const filas = (campana) => db.prepare("SELECT COUNT(*) AS n FROM tipificaciones WHERE campana = ? AND canal = 'LLAMADAS' AND substr(fecha,1,7) = ?").get(campana, MES).n;
const borrar = (t, campana) => request(app).delete('/api/centro-cargas/' + encodeURIComponent(campana) + '/tipificacion_llamadas/' + MES).set(H(t));
let admin, rep;

before(async () => {
  admin = await tokenFor('admin', MASTER_PASSWORD);
  // Carga datos (cargarDatos) y tiene acceso al padre y a la Sede 33.
  rep = await crear('s4_rep', 'REPORTES', { cargarDatos: true, Calidad: true, ['campana_' + HLM]: true, ['cliente_' + HLM]: true, ['campana_' + S33]: true, ['cliente_' + S33]: true });
});

test('quien no es admin no elimina un mes del padre con sedes (403, no se borra nada)', async () => {
  subir(HLM, 'Asesor S4 padre');
  assert.equal(filas(HLM), 1);
  const r = await borrar(rep, HLM);
  assert.equal(r.status, 403, JSON.stringify(r.body));
  assert.equal(filas(HLM), 1, 'un 403 no borra nada');
});

test('quien no es admin no deshace en el padre con sedes (403); el admin sí', async () => {
  // El admin elimina el mes (queda la versión para Deshacer).
  const e = await borrar(admin, HLM);
  assert.equal(e.status, 200, JSON.stringify(e.body));
  assert.equal(filas(HLM), 0);
  const v = db.prepare("SELECT id FROM cargas_versiones WHERE campana = ? AND carga = 'tipificacion_llamadas' AND mes = ? ORDER BY id DESC").get(HLM, MES);
  assert.ok(v, 'versión guardada');
  const r = await request(app).post('/api/centro-cargas/versiones/' + v.id + '/deshacer').set(H(rep));
  assert.equal(r.status, 403, JSON.stringify(r.body));
  assert.equal(filas(HLM), 0, 'un 403 no restaura nada');
  const ok = await request(app).post('/api/centro-cargas/versiones/' + v.id + '/deshacer').set(H(admin));
  assert.equal(ok.status, 200, JSON.stringify(ok.body));
  assert.equal(filas(HLM), 1);
});

test('en una sede, quien carga datos sigue eliminando y deshaciendo', async () => {
  subir(S33, 'Asesor S4 sede');
  const e = await borrar(rep, S33);
  assert.equal(e.status, 200, JSON.stringify(e.body));
  assert.equal(filas(S33), 0);
  const v = db.prepare("SELECT id FROM cargas_versiones WHERE campana = ? AND carga = 'tipificacion_llamadas' AND mes = ? ORDER BY id DESC").get(S33, MES);
  const d = await request(app).post('/api/centro-cargas/versiones/' + v.id + '/deshacer').set(H(rep));
  assert.equal(d.status, 200, JSON.stringify(d.body));
  assert.equal(filas(S33), 1);
});
