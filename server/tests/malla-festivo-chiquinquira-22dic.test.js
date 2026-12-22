// malla-festivo-chiquinquira-22dic.test.js — pedido del usuario (22/12/2026): el festivo de la Virgen de Chiquinquirá (Ley 2578 de
// 2026: 9 de julio, que pasa al lunes; demandada en la Corte), solo el 13/07/2026 y el 12/07/2027, y fácil de quitar. Personas y
// grupos INVENTADOS.
'use strict';
const { test, before } = require('node:test');
const assert = require('node:assert/strict');
const bcrypt = require('bcryptjs');
const { request, app, db, tokenFor, MASTER_PASSWORD } = require('./helpers');
const { R } = require('./fixture-campana-ejemplo-malla');
require('./fixture-campana-ejemplo-malla').montar();
const L = require('../../public/js/malla-logic.js'), M = require('../malla'), C = require('../malla-casos');

const H = (t) => ({ Authorization: 'Bearer ' + t }), DIAS = ['2026-07-13', '2027-07-12'], T = { entrada: '08:00', salida: '17:00' };
const HOR = { 1: T, 2: T, 3: T, 4: T, 5: T, 6: null, 7: null };
const tk = {}, id = {};
const quitar = (t, f) => request(app).delete('/api/malla/festivos/' + f).set(H(t));
const poner = (t, b) => request(app).post('/api/malla/festivos').set(H(t)).send(b);
const deAnio = async (t, a) => (await request(app).get('/api/malla/festivos?anio=' + a).set(H(t))).body.festivos;
before(async () => {
  const crear = (user, rol, perms, camp) => Number(db.prepare('INSERT INTO users (nombre, user, rol, active, password_hash, perms, createdAt, debe_cambiar_password, asesorCampana) VALUES (?,?,?,1,?,?,?,0,?)')
    .run('Persona Inventada ' + user, user, rol, bcrypt.hashSync('Clave#2026x', 4), JSON.stringify(perms), new Date().toISOString(), camp || null).lastInsertRowid);
  id.a = crear('chi_a', 'ASESOR', {}, 'MOBILIZE'); crear('chi_sup', 'SUPERVISOR', { supervisa_MOBILIZE: true });
  tk.adm = await tokenFor('admin', MASTER_PASSWORD); tk.sup = await tokenFor('chi_sup', 'Clave#2026x');
  for (const [i, dia] of DIAS.entries()) { // un grupo por semana: el primero descansa en los festivos; el segundo trabaja con otro horario
    const g = await request(app).post('/api/malla/grupos').set(H(tk.adm)).send({ campana: R, semana: dia, nombre: 'Grupo Inventado', horario: i ? Object.assign({ festivo: { entrada: '09:00', salida: '13:00' } }, HOR) : HOR });
    assert.equal(g.status, 201, JSON.stringify(g.body));
    assert.equal((await request(app).put('/api/malla/grupos/' + g.body.grupo.id + '/asesoras').set(H(tk.adm)).send({ asesoras: [id.a] })).status, 200);
  }
});

test('sale solo en sus dos fechas, que son lunes, y no mueve ningún otro festivo', () => {
  const de = (a) => L.mallaFestivosColombia(a).filter((f) => f.nombre === 'Virgen de Chiquinquirá').map((f) => f.fecha);
  assert.deepEqual([2024, 2025, 2026, 2027, 2028].map(de), [[], [], [DIAS[0]], [DIAS[1]], []]);
  for (const d of DIAS) assert.equal(L.mallaEsLunes(d), true, d);
  assert.deepEqual([2025, 2026, 2027, 2028].map((a) => L.mallaFestivosColombia(a).length), [18, 19, 19, 18]);
  for (const a of [2026, 2027]) { const f = L.mallaFestivosColombia(a).map((x) => x.fecha); assert.deepEqual(f, [...new Set(f)].sort(), 'en orden y sin repetir'); }
});

test('la semana de la malla: ese lunes descansa, o usa el horario de festivo del grupo; los otros días no cambian', () => {
  const uno = M.turnoDe(db, id.a, R, DIAS[0]), dos = M.turnoDe(db, id.a, R, DIAS[1]);
  assert.deepEqual([uno.horario[1], uno.festivos], [null, { 1: 'Virgen de Chiquinquirá' }]);
  assert.deepEqual([dos.horario[1].entrada, dos.horario[1].salida, dos.festivos], ['09:00', '13:00', { 1: 'Virgen de Chiquinquirá' }]);
  for (const t of [uno, dos]) for (const n of [2, 3, 4, 5]) assert.deepEqual([t.horario[n].entrada, t.horario[n].salida], ['08:00', '17:00']);
});

test('fácil de quitar: el administrador lo quita por fecha y ese lunes vuelve a ser normal en la malla y en las gráficas por día', async () => {
  assert.equal((await quitar(tk.sup, DIAS[1])).status, 403, 'solo el administrador');
  assert.ok(C.festivosGraficas(db, '2026-12-22').includes(DIAS[1]));
  assert.equal((await quitar(tk.adm, DIAS[1])).status, 200);
  assert.ok(!(await deAnio(tk.sup, 2027)).some((f) => f.fecha === DIAS[1]));
  assert.equal((await deAnio(tk.adm, 2027)).find((f) => f.fecha === DIAS[1]).quitado, true, 'el administrador lo ve quitado, para poder devolverlo');
  assert.ok(!C.festivosGraficas(db, '2026-12-22').includes(DIAS[1])); assert.deepEqual(C.festivosEnRango(db, DIAS[1], DIAS[1]), {});
  const t = M.turnoDe(db, id.a, R, DIAS[1]); assert.deepEqual([t.horario[1].entrada, t.horario[1].salida, t.festivos], ['08:00', '17:00', {}]);
  assert.ok((await deAnio(tk.sup, 2026)).some((f) => f.fecha === DIAS[0]), 'el de 2026 sigue: se quitan uno por uno');
  const v = await poner(tk.adm, { fecha: DIAS[1] }); assert.deepEqual([v.status, v.body.restaurado], [201, true]);
  assert.equal(M.turnoDe(db, id.a, R, DIAS[1]).horario[1].entrada, '09:00');
});

test('si alguien ya lo había puesto a mano no sale dos veces, y también se puede quitar y devolver', async () => {
  db.prepare("INSERT INTO malla_festivos_ajuste (fecha, nombre, accion, creadoPor, createdAt) VALUES (?, 'Puesto a mano', 'agregar', 'x', 'x')").run(DIAS[0]);
  assert.deepEqual((await deAnio(tk.adm, 2026)).filter((f) => f.fecha === DIAS[0]), [{ fecha: DIAS[0], nombre: 'Virgen de Chiquinquirá', origen: 'ley', quitado: false }]);
  assert.equal((await quitar(tk.adm, DIAS[0])).status, 200); assert.ok(!(await deAnio(tk.sup, 2026)).some((f) => f.fecha === DIAS[0]));
  assert.equal((await poner(tk.adm, { fecha: DIAS[0] })).status, 201); assert.ok((await deAnio(tk.sup, 2026)).some((f) => f.fecha === DIAS[0]));
  // Y al revés: un ajuste «quitar» que quedó de un festivo que ya no está en la lista no impide agregarlo a mano.
  db.prepare("INSERT INTO malla_festivos_ajuste (fecha, nombre, accion, creadoPor, createdAt) VALUES ('2028-07-10', 'Ya no está', 'quitar', 'x', 'x')").run();
  assert.equal((await poner(tk.adm, { fecha: '2028-07-10', nombre: 'Festivo inventado' })).status, 201);
  assert.ok((await deAnio(tk.sup, 2028)).some((f) => f.fecha === '2028-07-10' && f.origen === 'manual'));
  assert.equal((await poner(tk.adm, { fecha: '2028-07-10', nombre: 'Otra vez' })).status, 409);
});
