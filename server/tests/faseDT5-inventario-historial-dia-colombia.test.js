// faseDT5-inventario-historial-dia-colombia.test.js — 05/12/2026, día de deuda técnica (fallas). Datos INVENTADOS.
//
// El historial de Inventario guarda `fecha` en UTC (toISOString) y la pantalla la muestra en hora de Colombia, pero el
// filtro «desde / hasta» comparaba el día en UTC: una acción a las 20:00 del 05/12 (01:00 UTC del 06/12) no salía al
// filtrar el 05/12 y sí al filtrar el 06/12. Ahora el día va de 00:00 a 24:00 de Colombia, como el Historial general.
'use strict';
const { test, before } = require('node:test');
const assert = require('node:assert/strict');
const bcrypt = require('bcryptjs');
const { request, app, db, tokenFor } = require('./helpers');
const { completar } = require('./helpers-activos');
const A = require('../activos');

const ACCION = 'Prueba DT5 (inventada)';
const BORDES = [
  '2026-12-05T04:59:59.999Z', // 04/12 23:59:59.999 en Colombia
  '2026-12-05T05:00:00.000Z', // 05/12 00:00 en Colombia
  '2026-12-06T01:00:00.000Z', // 05/12 20:00 en Colombia (después de las 19:00: en UTC ya es el 06/12)
  '2026-12-06T05:00:00.000Z', // 06/12 00:00 en Colombia
];
const fechas = (q) => A.historialGeneral(db, Object.assign({ ambito: 'sistemas', accion: ACCION }, q)).historial.map((h) => h.fecha);

before(async () => {
  db.prepare('INSERT INTO users (nombre, user, rol, active, password_hash, perms, createdAt, debe_cambiar_password) VALUES (?,?,?,1,?,?,?,0)')
    .run('Persona Inventada dt5', 'dt5_sis', 'SISTEMAS', bcrypt.hashSync('Clave#2026x', 4), '{}', new Date().toISOString());
  const tk = await tokenFor('dt5_sis', 'Clave#2026x');
  const r = await request(app).post('/api/activos').set({ Authorization: 'Bearer ' + tk }).send(completar({ tipo: 'TORRE', codigo: 'DT5-INVENTADO-1' }));
  assert.equal(r.status, 201, JSON.stringify(r.body));
  const id = db.prepare("SELECT id FROM activos WHERE codigo = 'DT5-INVENTADO-1'").get().id;
  const ins = db.prepare('INSERT INTO activos_historial (activoId, ts, fecha, accion, estadoAntes, estadoDespues, motivo, quien) VALUES (?,?,?,?,?,?,?,?)');
  for (const iso of BORDES) ins.run(id, Date.parse(iso), iso, ACCION, null, null, 'DT5', 'Persona Inventada dt5');
});

test('DT5: un día del filtro va de 00:00 a 24:00 de Colombia (también la acción de las 20:00)', () => {
  assert.deepEqual(fechas({ desde: '2026-12-05', hasta: '2026-12-05' }), ['2026-12-06T01:00:00.000Z', '2026-12-05T05:00:00.000Z']);
  assert.deepEqual(fechas({ desde: '2026-12-06', hasta: '2026-12-06' }), ['2026-12-06T05:00:00.000Z']);
  assert.deepEqual(fechas({ desde: '2026-12-04', hasta: '2026-12-04' }), ['2026-12-05T04:59:59.999Z']);
});

test('DT5: «desde» y «hasta» sueltos usan los mismos bordes', () => {
  assert.deepEqual(fechas({ desde: '2026-12-06' }), ['2026-12-06T05:00:00.000Z']);
  assert.deepEqual(fechas({ hasta: '2026-12-04' }), ['2026-12-05T04:59:59.999Z']);
  assert.equal(fechas({}).length, 4);
});

test('DT5: una fecha que no existe no filtra ni rompe (31/02 no pasa al 03/03)', () => {
  assert.equal(fechas({ desde: '2026-02-31' }).length, 4);
  assert.equal(fechas({ hasta: '2026-13-01' }).length, 4);
});
