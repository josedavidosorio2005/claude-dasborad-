// calidad-masiva-sin-calificar-19dic.test.js — 19/12/2026 (pendiente #3 de la auditoría del 17–18/12): la carga masiva
// de Calidad rechaza, como el formulario, los monitoreos con ítems sin calificar cuando la plantilla exige el monitoreo
// completo. Todo o nada: no se guarda ninguna fila, y la respuesta dice la fila del Excel y el ítem. Una plantilla sin
// esa regla sigue igual. Datos y plantillas INVENTADOS.
'use strict';
const { test, before } = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
const { request, app, db, tokenFor, MASTER_PASSWORD } = require('./helpers');

const auth = (t) => ({ Authorization: `Bearer ${t}` });
const hoy = require('../fecha-limites').fechaLimitesHoyColombia();
const ITEMS = [
  { n: 1, cat: 'A', label: 'Saludo inventado', weight: 40, critico: false },
  { n: 2, cat: 'B', label: 'Cierre inventado', weight: 60, critico: false },
];
let admin, completaId, libreId;

const ins = (nombre, completo) => Number(db.prepare(
  'INSERT INTO calidad_plantillas (campana, nombre, principal, engine, items, activo, updatedAt, completoObligatorio) VALUES (?, ?, 0, ?, ?, 1, ?, ?)'
).run('MOBILIZE', nombre, 'standard', JSON.stringify(ITEMS), new Date().toISOString(), completo).lastInsertRowid);
const bulk = (plantillaId, filas) => request(app).post('/api/monitoreos/bulk').set(auth(admin))
  .send({ campana: 'MOBILIZE', plantillaId, archivoNombre: 'inventado.xlsx', filas });
const cuenta = (prefijo) => db.prepare('SELECT COUNT(*) n FROM monitoreos WHERE idLlamada LIKE ?').get(prefijo + '%').n;

before(async () => {
  admin = await tokenFor('admin', MASTER_PASSWORD);
  completaId = ins('MOBILIZE completa inventada 19dic', 1);
  libreId = ins('MOBILIZE libre inventada 19dic', 0);
});

test('plantilla con monitoreo completo: una fila con un ítem sin calificar rechaza toda la carga, con fila e ítem', async () => {
  const r = await bulk(completaId, [
    { asesor: 'Asesor Inventado Uno', fecha: hoy, canal: 'LLAMADA', idLlamada: '1919001', answers: { 1: 'SI', 2: 'NO' }, filaExcel: 6 },
    { asesor: 'Asesor Inventado Dos', fecha: hoy, canal: 'LLAMADA', idLlamada: '1919002', answers: { 1: 'SI' }, filaExcel: 7 },
  ]);
  assert.equal(r.status, 400, JSON.stringify(r.body));
  assert.equal(cuenta('191900'), 0, 'todo o nada: tampoco se guardó la fila completa');
  assert.deepEqual(r.body.filasSinCalificar, [{ fila: 7, asesor: 'Asesor Inventado Dos', fecha: hoy, items: [{ n: 2, label: 'Cierre inventado' }] }]);
  assert.match(r.body.error, /Faltan ítems por calificar en 1 monitoreo\(s\); no se guardó ninguno/);
  assert.match(r.body.error, /Fila 7 \(Asesor Inventado Dos, .+\): 2\. Cierre inventado/);
});

test('sin filaExcel (otro cliente de la API): la fila es la posición + 2, como los avisos de siempre', async () => {
  const r = await bulk(completaId, [{ asesor: 'Asesor Inventado Uno', fecha: hoy, canal: 'LLAMADA', idLlamada: '1919003', answers: { 2: 'NO' } }]);
  assert.equal(r.status, 400);
  assert.equal(r.body.filasSinCalificar[0].fila, 2);
  assert.deepEqual(r.body.filasSinCalificar[0].items.map((x) => x.n), [1]);
});

test('N/A cuenta como calificado; con todo calificado se guarda, y filaExcel no se guarda en el monitoreo', async () => {
  const r = await bulk(completaId, [{ asesor: 'Asesor Inventado Uno', fecha: hoy, canal: 'LLAMADA', idLlamada: '1919004', answers: { 1: 'N/A', 2: 'SI' }, filaExcel: 5 }]);
  assert.equal(r.status, 201, JSON.stringify(r.body));
  assert.equal(r.body.insertadas, 1);
  const m = db.prepare("SELECT * FROM monitoreos WHERE idLlamada = '1919004'").get();
  assert.ok(m && !('filaExcel' in m));
});

test('plantilla sin la regla: la fila incompleta se sigue guardando, como antes', async () => {
  const r = await bulk(libreId, [{ asesor: 'Asesor Inventado Uno', fecha: hoy, canal: 'LLAMADA', idLlamada: '1919005', answers: { 1: 'SI' } }]);
  assert.equal(r.status, 201, JSON.stringify(r.body));
  assert.equal(cuenta('1919005'), 1);
});

test('la pantalla arma un aviso general y uno por fila con sus ítems', () => {
  const L = require(path.join(__dirname, '..', '..', 'public', 'js', 'calidad-carga-masiva-logic.js'));
  const av = L.cmAvisosSinCalificar([{ fila: 7, asesor: 'Asesor Inventado Dos', fecha: '2026-12-18', items: [{ n: 2, label: 'Cierre inventado' }] }]);
  assert.equal(av.length, 2);
  assert.match(av[0], /No se guardó ningún monitoreo/);
  assert.equal(av[1], 'Fila 7 (Asesor Inventado Dos, 2026-12-18): sin calificar 2. Cierre inventado.');
  assert.deepEqual(L.cmAvisosSinCalificar([]), []);
});

test('el parser del navegador manda la fila del Excel en cada monitoreo', () => {
  const L = require(path.join(__dirname, '..', '..', 'public', 'js', 'calidad-carga-masiva-logic.js'));
  const items = [{ n: 1, label: 'Saludo inventado' }, { n: 2, label: 'Cierre inventado' }];
  const aoa = [['ASESOR', 'FECHA', 'ID LLAMADA', 'Saludo inventado', 'Cierre inventado'], ['Asesor Inventado Uno', '2026-12-18', '1919006', 'SI', 'NO']];
  const r = L.cmParseRows(aoa, items);
  assert.ok(!r.error, r.error);
  assert.equal(r.filas[0].filaExcel, 2);
});
