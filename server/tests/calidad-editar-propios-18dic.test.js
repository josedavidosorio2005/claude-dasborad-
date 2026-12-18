// calidad-editar-propios-18dic.test.js — ticket #7 (pedido de Edwin, 17/12/2026): quien calificó un monitoreo puede editar
// SOLO los suyos (también el supervisor, no solo Calidad), con un máximo de 10 ediciones al mes por evaluadora y un contador
// visible. El antes y el después quedan en el Historial (sin los textos libres ni el teléfono). En SURA sigue bloqueado
// escribir cédula y teléfono. Reportes y el administrador, sin tope. Personas y monitoreos INVENTADOS.
'use strict';
const { test, before } = require('node:test');
const assert = require('node:assert/strict');
const { app, db, request, tokenFor, MASTER_PASSWORD } = require('./helpers');
const { fechaLimitesHoyColombia } = require('../fecha-limites');
const { CAMPOS_CALIDAD } = require('../calidad-campos');

const H = (t) => ({ Authorization: 'Bearer ' + t });
const CLAVE = 'ClavePrueba1234';
const HOY = fechaLimitesHoyColombia();
const MES = HOY.slice(0, 7);
const ITEMS = [
  { n: 1, cat: 'Apertura', label: 'Saluda con el guion inventado', weight: 40, critico: false },
  { n: 2, cat: 'Gestión', label: 'Ítem dos inventado', weight: 60, critico: false },
];
const CAMPOS = Object.keys(CAMPOS_CALIDAD).map((k) => ({ k, etiqueta: CAMPOS_CALIDAD[k].etiqueta }));

let admin, pl;
async function cuenta(rol, perms) {
  const user = 'e18_' + Math.random().toString(36).slice(2, 9);
  const r = await request(app).post('/api/users').set(H(admin)).send({ nombre: 'Cuenta Inventada ' + user, user, password: CLAVE, rol, perms });
  assert.equal(r.status, 201, JSON.stringify(r.body));
  return { id: r.body.id, token: await tokenFor(user, CLAVE) };
}
const crear = async (token, body = {}) => {
  const r = await request(app).post('/api/monitoreos').set(H(token)).send({ campana: 'SURA', plantillaId: pl, asesor: 'Asesor Inventado', fecha: HOY, canal: 'LLAMADA',
    answers: { 1: 'SI', 2: 'SI' }, extras: { placa: 'ABC123', tipoLlamada: 'Entrada', idAgente: 'A-1', idContacto: 'C-1', motivoTexto: 'Motivo inventado' }, ...body });
  assert.equal(r.status, 201, JSON.stringify(r.body));
  return r.body.id;
};
const editar = (token, id, body) => request(app).put('/api/monitoreos/' + id).set(H(token)).send(body);
const contador = async (token) => (await request(app).get('/api/monitoreos/ediciones-mes').set(H(token))).body;
const ultimoHistorial = (id) => db.prepare("SELECT * FROM historial WHERE accion = 'MONITOREO_EDIT' AND detalle LIKE ? ORDER BY id DESC LIMIT 1").get(`Monitoreo ${id} ·%`);

before(async () => {
  admin = await tokenFor('admin', MASTER_PASSWORD);
  pl = Number(db.prepare(`INSERT INTO calidad_plantillas (campana, nombre, principal, engine, items, activo, updatedAt, campos, version, completoObligatorio)
    VALUES ('SURA', 'Plantilla inventada ticket 7', 0, 'standard', ?, 1, ?, ?, 1, 0)`).run(JSON.stringify(ITEMS), new Date().toISOString(), JSON.stringify(CAMPOS)).lastInsertRowid);
});

test('el supervisor que calificó edita los suyos; no los de otra persona', async () => {
  const sup = await cuenta('SUPERVISOR', { campana_SURA: true, supervisa_SURA: true, ['plantilla_' + pl]: true });
  const otra = await cuenta('CALIDAD', { campana_SURA: true, ['plantilla_' + pl]: true });
  const mio = await crear(sup.token), ajeno = await crear(otra.token);
  assert.deepEqual(await contador(sup.token), { mes: MES, usadas: 0, maximo: 10 });
  const r = await editar(sup.token, mio, { answers: { 1: 'NO', 2: 'SI' }, observaciones: 'Texto corregido inventado' });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.deepEqual(r.body.ediciones, { mes: MES, usadas: 1, maximo: 10 });
  const r2 = await editar(sup.token, ajeno, { answers: { 1: 'NO', 2: 'NO' } });
  assert.equal(r2.status, 403);
  assert.equal(db.prepare('SELECT answers FROM monitoreos WHERE id = ?').get(ajeno).answers, JSON.stringify({ 1: 'SI', 2: 'SI' }), 'el ajeno no cambió');
  assert.equal((await contador(sup.token)).usadas, 1, 'un intento rechazado no cuenta');
});

test('el antes y el después quedan en el Historial, sin textos libres ni teléfono', async () => {
  const cal = await cuenta('CALIDAD', { campana_SURA: true, ['plantilla_' + pl]: true });
  const id = await crear(cal.token, { observaciones: 'Observación original inventada', telefono: '3001112233' });
  const r = await editar(cal.token, id, { answers: { 1: 'SI', 2: 'NO' }, observaciones: 'Observación nueva inventada', telefono: '3004445566' });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  const h = ultimoHistorial(id);
  assert.ok(h, 'quedó en el Historial');
  assert.match(h.detalle, /edición 1 de 10 del mes \(quien lo calificó\)/);
  assert.match(h.detalle, /Nota: 100 → 40/);
  assert.match(h.detalle, /Ítem «Ítem dos inventado»: SI → NO/);
  assert.match(h.detalle, /Observaciones: cambió el texto/);
  assert.match(h.detalle, /Teléfono: cambió/);
  assert.doesNotMatch(h.detalle, /Observación (nueva|original) inventada|3001112233|3004445566/);
});

test('máximo 10 ediciones al mes por evaluadora; la 11.ª se rechaza y no cambia nada', async () => {
  const cal = await cuenta('CALIDAD', { campana_SURA: true, ['plantilla_' + pl]: true });
  const ids = [await crear(cal.token), await crear(cal.token)];
  for (let i = 1; i <= 10; i++) {
    const r = await editar(cal.token, ids[i % 2], { answers: { 1: i % 2 ? 'NO' : 'SI', 2: 'SI' } });
    assert.equal(r.status, 200, 'edición ' + i + ': ' + JSON.stringify(r.body));
    assert.equal(r.body.ediciones.usadas, i);
  }
  const antes = db.prepare('SELECT answers, puntaje FROM monitoreos WHERE id = ?').get(ids[1]);
  const r = await editar(cal.token, ids[1], { answers: { 1: 'NO', 2: 'NO' } });
  assert.equal(r.status, 403);
  assert.match(r.body.error, /Ya usaste las 10 ediciones de monitoreos de este mes/);
  assert.deepEqual(db.prepare('SELECT answers, puntaje FROM monitoreos WHERE id = ?').get(ids[1]), antes);
  assert.deepEqual(await contador(cal.token), { mes: MES, usadas: 10, maximo: 10 });
  // «Cambiar fecha» no es una edición y sigue funcionando.
  const f = await request(app).put('/api/monitoreos/' + ids[0] + '/fecha').set(H(cal.token)).send({ fecha: HOY });
  assert.equal(f.status, 200, JSON.stringify(f.body));
  // Las ediciones de otro mes no cuentan para este.
  db.prepare("UPDATE calidad_ediciones SET mes = '2000-01' WHERE userId = ?").run(cal.id);
  assert.equal((await contador(cal.token)).usadas, 0);
  assert.equal((await editar(cal.token, ids[1], { answers: { 1: 'NO', 2: 'NO' } })).status, 200);
});

test('el administrador edita sin tope y su edición no cuenta para nadie', async () => {
  const cal = await cuenta('CALIDAD', { campana_SURA: true, ['plantilla_' + pl]: true });
  const id = await crear(cal.token);
  for (let i = 0; i < 12; i++) assert.equal((await editar(admin, id, { answers: { 1: i % 2 ? 'NO' : 'SI', 2: 'SI' } })).status, 200);
  assert.equal((await contador(cal.token)).usadas, 0);
  assert.doesNotMatch(ultimoHistorial(id).detalle, /edición \d+ de 10/);
});

test('en SURA sigue bloqueado escribir cédula o teléfono al editar, y el intento no cuenta', async () => {
  const sup = await cuenta('SUPERVISOR', { campana_SURA: true, supervisa_SURA: true, ['plantilla_' + pl]: true });
  const id = await crear(sup.token);
  const r = await editar(sup.token, id, { observaciones: 'Paciente con cédula 1.036.555.777 inventada' });
  assert.equal(r.status, 400, JSON.stringify(r.body));
  assert.equal((await contador(sup.token)).usadas, 0);
});

test('la pantalla: el supervisor que calificó ve «Editar» y el contador en la franja de edición', () => {
  const fs = require('fs');
  const path = require('path');
  const cc = fs.readFileSync(path.join(__dirname, '..', '..', 'public', 'js', 'calidad-calificar.js'), 'utf8');
  const cal = fs.readFileSync(path.join(__dirname, '..', '..', 'public', 'js', 'calidad.js'), 'utf8');
  assert.match(cc, /\(currentUser\.rol === 'CALIDAD' \|\| currentUser\.rol === 'SUPERVISOR'\) && m\.evaluadorUserId === currentUser\.id/);
  assert.match(cc, /' · Ediciones de este mes: ' \+ e\.usadas \+ ' de ' \+ e\.maximo/);
  assert.match(cal, /apiRequest\('GET','\/monitoreos\/ediciones-mes'\)/);
});
