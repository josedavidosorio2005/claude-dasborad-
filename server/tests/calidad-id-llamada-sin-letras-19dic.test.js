// calidad-id-llamada-sin-letras-19dic.test.js — 19/12/2026 (pendiente #8 de la auditoría del 17–18/12, decisión del
// usuario): el «ID de la llamada» de Calidad no lleva letras, en todas las campañas menos SASCHA FITNESS (usa correos y
// códigos). Al crear, al editar (solo si cambia: lo viejo se sigue editando) y en la carga masiva (todo o nada, con la
// fila y sin repetir el valor). Datos y plantillas INVENTADOS.
'use strict';
const { test, before } = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
const { request, app, db, tokenFor, MASTER_PASSWORD } = require('./helpers');
const L = require('../calidad-id-llamada');

const auth = (t) => ({ Authorization: `Bearer ${t}` });
const hoy = require('../fecha-limites').fechaLimitesHoyColombia();
const TODO_SI = Object.fromEntries(Array.from({ length: 17 }, (_, i) => [String(i + 1), 'SI']));
const ITEMS = [{ n: 1, cat: 'A', label: 'Ítem inventado', weight: 100, critico: false }];
let admin, mobilizeId;

const ins = (campana, nombre) => Number(db.prepare(
  'INSERT INTO calidad_plantillas (campana, nombre, principal, engine, items, activo, updatedAt) VALUES (?, ?, 0, ?, ?, 1, ?)'
).run(campana, nombre, 'standard', JSON.stringify(ITEMS), new Date().toISOString()).lastInsertRowid);
const crear = (idLlamada) => request(app).post('/api/monitoreos').set(auth(admin))
  .send({ campana: 'ORLANT', asesor: 'Asesor Inventado Id', fecha: hoy, canal: 'LLAMADA', idLlamada, answers: TODO_SI });
const editar = (id, body) => request(app).put('/api/monitoreos/' + id).set(auth(admin)).send(body);

before(async () => {
  admin = await tokenFor('admin', MASTER_PASSWORD);
  mobilizeId = ins('MOBILIZE', 'MOBILIZE id inventada 19dic');
});

test('la regla: sin letras (también con tilde o ñ); números con separadores sí; vacío sí; SASCHA FITNESS admite letras', () => {
  assert.equal(L.errorIdLlamada('HOSPITAL LA MARIA - CASTILLA', 'Nombre Inventado (1) 12.34'), L.MENSAJE);
  assert.equal(L.errorIdLlamada('ORLANT', 'ñ123'), L.MENSAJE);
  assert.equal(L.errorIdLlamada('ORLANT', 'É'), L.MENSAJE);
  for (const v of ['1919', '1.234.567.890', '12.34_5', '1-2-3', '123 456', '', null, undefined]) assert.equal(L.errorIdLlamada('ORLANT', v), null, String(v));
  assert.equal(L.errorIdLlamada('SASCHA FITNESS', 'correo.inventado@ejemplo.co'), null);
  assert.equal(L.errorIdLlamada(' sascha fitness ', 'abc123'), null);
});

test('crear: con letras, 400 y nada guardado; con números y puntos, se guarda', async () => {
  const antes = db.prepare('SELECT COUNT(*) n FROM monitoreos').get().n;
  const r = await crear('Asesor Inventado');
  assert.equal(r.status, 400);
  assert.equal(r.body.error, L.MENSAJE);
  assert.equal(db.prepare('SELECT COUNT(*) n FROM monitoreos').get().n, antes);
  const ok = await crear('1.919.001');
  assert.equal(ok.status, 201, JSON.stringify(ok.body));
});

test('editar: un monitoreo viejo con letras se sigue editando; cambiar el ID a uno con letras no', async () => {
  const c = await crear('1919002');
  assert.equal(c.status, 201, JSON.stringify(c.body));
  db.prepare("UPDATE monitoreos SET idLlamada = 'Texto Inventado 1919' WHERE id = ?").run(c.body.id); // como un registro de antes
  assert.equal((await editar(c.body.id, { asesor: 'Asesor Inventado Id Dos' })).status, 200, 'sin tocar el ID');
  assert.equal((await editar(c.body.id, { idLlamada: 'Texto Inventado 1919' })).status, 200, 'el mismo ID de siempre');
  const mal = await editar(c.body.id, { idLlamada: 'Otro Texto 1919' });
  assert.equal(mal.status, 400);
  assert.equal(mal.body.error, L.MENSAJE);
  const bien = await editar(c.body.id, { idLlamada: '1919-002' });
  assert.equal(bien.status, 200, JSON.stringify(bien.body));
  assert.equal(db.prepare('SELECT idLlamada FROM monitoreos WHERE id = ?').get(c.body.id).idLlamada, '1919-002');
});

test('carga masiva: una fila con letras en el ID rechaza toda la carga, con la fila y sin repetir el valor', async () => {
  const r = await request(app).post('/api/monitoreos/bulk').set(auth(admin)).send({ campana: 'MOBILIZE', plantillaId: mobilizeId, filas: [
    { asesor: 'Asesor Inventado Uno', fecha: hoy, canal: 'LLAMADA', idLlamada: '1919101', answers: { 1: 'SI' }, filaExcel: 5 },
    { asesor: 'Asesor Inventado Dos', fecha: hoy, canal: 'LLAMADA', idLlamada: 'Valor Secreto Inventado', answers: { 1: 'SI' }, filaExcel: 6 },
  ] });
  assert.equal(r.status, 400, JSON.stringify(r.body));
  assert.deepEqual(r.body.filasIdConLetras, [{ fila: 6, asesor: 'Asesor Inventado Dos', fecha: hoy }]);
  assert.deepEqual(r.body.filasSinCalificar, []);
  assert.match(r.body.error, /El ID de la llamada tiene letras en 1 monitoreo\(s\); no se guardó ninguno\. Fila 6 /);
  assert.doesNotMatch(JSON.stringify(r.body), /Valor Secreto/);
  assert.equal(db.prepare("SELECT COUNT(*) n FROM monitoreos WHERE idLlamada = '1919101'").get().n, 0, 'todo o nada');
});

test('carga masiva: ítems sin calificar y letras en el ID a la vez, los dos en el mismo rechazo', async () => {
  const completa = Number(db.prepare(
    'INSERT INTO calidad_plantillas (campana, nombre, principal, engine, items, activo, updatedAt, completoObligatorio) VALUES (?, ?, 0, ?, ?, 1, ?, 1)'
  ).run('MOBILIZE', 'MOBILIZE completa id 19dic', 'standard', JSON.stringify([...ITEMS, { n: 2, cat: 'B', label: 'Otro inventado', weight: 0, critico: false }]), new Date().toISOString()).lastInsertRowid);
  const r = await request(app).post('/api/monitoreos/bulk').set(auth(admin)).send({ campana: 'MOBILIZE', plantillaId: completa, filas: [
    { asesor: 'Asesor Inventado Uno', fecha: hoy, canal: 'LLAMADA', idLlamada: 'abc', answers: { 1: 'SI' }, filaExcel: 3 },
  ] });
  assert.equal(r.status, 400);
  assert.equal(r.body.filasSinCalificar.length, 1);
  assert.equal(r.body.filasIdConLetras.length, 1);
  assert.match(r.body.error, /^Faltan ítems por calificar en 1 monitoreo\(s\) y el ID de la llamada tiene letras en 1 monitoreo\(s\); no se guardó ninguno\./);
});

test('la pantalla arma los avisos de la carga sin el valor del ID', () => {
  const C = require(path.join(__dirname, '..', '..', 'public', 'js', 'calidad-carga-masiva-logic.js'));
  const av = C.cmAvisosIdConLetras([{ fila: 6, asesor: 'Asesor Inventado Dos', fecha: '2026-12-18' }]);
  assert.equal(av.length, 2);
  assert.match(av[0], /el ID de la llamada no puede llevar letras/);
  assert.equal(av[1], 'Fila 6 (Asesor Inventado Dos, 2026-12-18): ID de la llamada con letras.');
  assert.deepEqual(C.cmAvisosIdConLetras([]), []);
});
