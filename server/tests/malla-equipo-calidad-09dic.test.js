// malla-equipo-calidad-09dic.test.js — pedido de Edwin (09/12/2026): la malla de turnos del equipo de Calidad.
// «Equipo Calidad» es un grupo más de la malla: sus integrantes son los usuarios activos con rol CALIDAD, la arma el
// administrador y cada persona de Calidad ve solo su turno. Las mallas de las campañas no cambian. Datos SINTÉTICOS.
'use strict';
const { test, before } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const bcrypt = require('bcryptjs');
const { request, app, db, tokenFor, MASTER_PASSWORD } = require('./helpers');
const L = require('../../public/js/malla-logic.js');
const M = require('../malla');
const DL = require('../../public/js/dashboards-logic.js');
const { fechaLimitesHoyColombia } = require('../fecha-limites');

const H = (t) => ({ Authorization: 'Bearer ' + t });
const EQ = 'Equipo Calidad';
const HOY = L.mallaLunesDe(fechaLimitesHoyColombia());
const S = '2030-01-07'; // lejos de «hoy» (la prueba de «Mi malla» usa la semana actual)
const HOR = { 1: { entrada: '07:00', salida: '16:00' }, 2: { entrada: '07:00', salida: '16:00' }, 3: { entrada: '07:00', salida: '16:00' }, 4: { entrada: '07:00', salida: '16:00' }, 5: { entrada: '07:00', salida: '16:00' }, 6: { entrada: '08:00', salida: '12:00' }, 7: null };
function crear(user, rol, perms, camp, activo) {
  const r = db.prepare(`INSERT INTO users (nombre, user, rol, active, password_hash, perms, createdAt, debe_cambiar_password, asesorCampana) VALUES (?,?,?,?,?,?,?,0,?)`)
    .run('Persona ' + user, user, rol, activo === 0 ? 0 : 1, bcrypt.hashSync('Clave#2026x', 4), JSON.stringify(perms), new Date().toISOString(), camp || null);
  return Number(r.lastInsertRowid);
}
const id = {}, tk = {};
before(async () => {
  id.c1 = crear('mc_cal1', 'CALIDAD', { Calidad: true, campana_ORLANT: true });
  id.c2 = crear('mc_cal2', 'CALIDAD', { Calidad: true, campana_MOBILIZE: true });
  id.cx = crear('mc_calx', 'CALIDAD', { Calidad: true }, null, 0); // inactiva
  id.a1 = crear('mc_ase1', 'ASESOR', {}, 'ORLANT');
  crear('mc_sup', 'SUPERVISOR', { supervisa_ORLANT: true });
  crear('mc_rep', 'REPORTES', { Calidad: true, campana_ORLANT: true });
  tk.master = await tokenFor('admin', MASTER_PASSWORD);
  for (const u of ['cal1', 'cal2', 'ase1', 'sup', 'rep']) tk[u] = await tokenFor('mc_' + u, 'Clave#2026x');
});

test('el administrador ve «Equipo Calidad» al final de sus campañas; los demás no', async () => {
  const r = await request(app).get('/api/malla/campanas').set(H(tk.master));
  assert.equal(r.status, 200);
  const nombres = r.body.campanas.map((c) => c.nombre);
  assert.equal(nombres[nombres.length - 1], EQ);
  assert.ok(nombres.includes('ORLANT'), 'las campañas siguen');
  assert.equal(r.body.campanas.find((c) => c.nombre === EQ).puedeEditar, true);
  for (const k of ['sup', 'rep', 'cal1', 'ase1']) {
    const x = await request(app).get('/api/malla/campanas').set(H(tk[k]));
    assert.ok(!x.body.campanas.some((c) => c.nombre === EQ), k);
  }
});

test('sus integrantes son las personas activas con rol CALIDAD (no asesoras ni inactivas)', async () => {
  const r = await request(app).get('/api/malla?campana=' + encodeURIComponent(EQ) + '&semana=' + S).set(H(tk.master));
  assert.equal(r.status, 200);
  const ids = r.body.asesoras.map((a) => a.id);
  assert.ok(ids.includes(id.c1) && ids.includes(id.c2));
  assert.ok(!ids.includes(id.cx) && !ids.includes(id.a1));
  assert.equal(r.body.puedeEditar, true);
  for (const k of ['sup', 'rep', 'cal1', 'ase1']) assert.equal((await request(app).get('/api/malla?campana=' + encodeURIComponent(EQ) + '&semana=' + S).set(H(tk[k]))).status, 403, k);
});

test('el administrador arma la malla del equipo; nadie más puede', async () => {
  const g = await request(app).post('/api/malla/grupos').set(H(tk.master)).send({ campana: EQ, semana: S, nombre: 'Mañana', horario: HOR });
  assert.equal(g.status, 201, JSON.stringify(g.body));
  const a = await request(app).put('/api/malla/grupos/' + g.body.grupo.id + '/asesoras').set(H(tk.master)).send({ asesoras: [id.c1] });
  assert.equal(a.status, 200, JSON.stringify(a.body));
  assert.deepEqual(a.body.grupo.asesoras.map((x) => x.id), [id.c1]);
  // Una asesora de campaña no entra al equipo.
  assert.equal((await request(app).put('/api/malla/grupos/' + g.body.grupo.id + '/asesoras').set(H(tk.master)).send({ asesoras: [id.a1] })).status, 400);
  for (const k of ['sup', 'rep', 'cal1']) {
    assert.equal((await request(app).post('/api/malla/grupos').set(H(tk[k])).send({ campana: EQ, semana: S, nombre: 'X' + k, horario: HOR })).status, 403, k);
  }
  // Copiar la semana al siguiente lunes también funciona.
  const c = await request(app).post('/api/malla/copiar').set(H(tk.master)).send({ campana: EQ, desde: S, hasta: L.mallaSumarSemanas(S, 1) });
  assert.equal(c.status, 200, JSON.stringify(c.body));
  assert.equal(c.body.asesoras, 1);
});

test('cada persona de Calidad ve solo su turno en «Mi malla»', async () => {
  const g = await request(app).post('/api/malla/grupos').set(H(tk.master)).send({ campana: EQ, semana: HOY, nombre: 'Tarde', horario: { 1: { entrada: '13:00', salida: '21:00' } } });
  assert.equal(g.status, 201);
  await request(app).put('/api/malla/grupos/' + g.body.grupo.id + '/asesoras').set(H(tk.master)).send({ asesoras: [id.c2] });
  const m2 = await request(app).get('/api/malla/mia').set(H(tk.cal2));
  assert.equal(m2.status, 200);
  assert.equal(m2.body.campana, EQ);
  assert.equal(m2.body.semanas[0].turno.grupo, 'Tarde');
  assert.equal(m2.body.semanas[0].turno.horario[1].entrada, '13:00');
  const m1 = await request(app).get('/api/malla/mia').set(H(tk.cal1));
  assert.equal(m1.body.semanas[0].turno, null, 'cal1 no está en la semana actual');
  assert.ok(!JSON.stringify(m1.body).includes('Persona mc_cal2'), 'no ve a nadie más');
});

test('las mallas de las campañas no cambian: la asesora sigue viendo la de su campaña', async () => {
  const g = await request(app).post('/api/malla/grupos').set(H(tk.master)).send({ campana: 'ORLANT', semana: HOY, nombre: 'Equipo A 09dic', horario: HOR });
  assert.equal(g.status, 201);
  await request(app).put('/api/malla/grupos/' + g.body.grupo.id + '/asesoras').set(H(tk.master)).send({ asesoras: [id.a1] });
  const m = await request(app).get('/api/malla/mia').set(H(tk.ase1));
  assert.equal(m.body.campana, 'ORLANT');
  assert.equal(m.body.semanas[0].turno.grupo, 'Equipo A 09dic');
  // El supervisor de ORLANT sigue editando su campaña y no ve el equipo.
  assert.equal(M.puedeEditar({ rol: 'SUPERVISOR', perms: { supervisa_ORLANT: true, campana_ORLANT: true } }, EQ), false);
  assert.equal(M.puedeLeer({ rol: 'REPORTES', perms: { campana_ORLANT: true } }, EQ), false);
  // Una persona de Calidad no tiene asesoras en la lista de ninguna campaña.
  assert.ok(!M.asesorasDe(db, 'ORLANT').some((a) => a.id === id.c1));
});

test('pantalla: tarjeta «Mi malla» para Calidad, botón en su módulo y ventana propia', () => {
  const keys = (r, a) => DL.dashTarjetasEntrada(r, a, false).map((t) => t.key);
  assert.ok(keys('CALIDAD', false).includes('mimalla'));
  assert.equal(DL.dashTarjetasEntrada('CALIDAD', false, false).find((t) => t.key === 'mimalla').accion, 'mallaMiaAbrir');
  for (const r of ['ASESOR', 'SUPERVISOR', 'REPORTES', 'GERENCIA']) assert.ok(!keys(r, false).includes('mimalla'), r);
  assert.ok(!keys('ADMIN', true).includes('mimalla'));
  const html = fs.readFileSync(path.join(__dirname, '..', '..', 'public', 'index.html'), 'utf8');
  assert.match(html, /id="modal-malla-mia"[\s\S]{0,1500}id="malla-mia-calidad"/);
  assert.match(html, /id="cal-btn-mi-malla" data-onclick="mallaMiaAbrir\(\)">Mi malla<\/button>/);
  const js = fs.readFileSync(path.join(__dirname, '..', '..', 'public', 'js', 'malla.js'), 'utf8');
  assert.match(js, /async function mallaMiaAbrir\(\)/);
  const cal = fs.readFileSync(path.join(__dirname, '..', '..', 'public', 'js', 'calidad.js'), 'utf8');
  assert.match(cal, /cal-btn-mi-malla[\s\S]{0,200}currentUser\.rol === 'CALIDAD'/);
});
