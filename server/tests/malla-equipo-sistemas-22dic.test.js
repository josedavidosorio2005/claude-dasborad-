// malla-equipo-sistemas-22dic.test.js — Pedido del usuario (22/12/2026): «Equipo Sistemas» en la Malla de turnos, con las
// reglas de «Equipo Calidad» pero por CUENTA y no por el rol SISTEMAS:
//  - quien lo administra (`mallaAdminSistemas`) arma ese equipo y ninguna otra malla, ni los festivos;
//  - quien es del equipo (`mallaEquipoSistemas`) solo ve su turno en «Mi malla»; si es ADMIN, conserva lo demás;
//  - otra cuenta SISTEMAS sin marcas no ve nada. La migración marca las cuentas 43, 44 y 45. Datos SINTÉTICOS.
'use strict';
const { test, before } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const bcrypt = require('bcryptjs');
const { request, app, db, tokenFor, conVersion, MASTER_PASSWORD } = require('./helpers');
const L = require('../../public/js/malla-logic.js');
const DL = require('../../public/js/dashboards-logic.js');
const { fechaLimitesHoyColombia } = require('../fecha-limites');
const { mallaEquipoSistemasCuentas } = require('../db');

const leer = (r) => fs.readFileSync(path.join(__dirname, '..', '..', r), 'utf8');
const EQ = 'Equipo Sistemas', CAL = 'Equipo Calidad', HOY = L.mallaLunesDe(fechaLimitesHoyColombia()), S = '2030-01-07', S2 = '2030-01-14';
const DIA = { entrada: '07:00', salida: '16:00' }, HOR = { 1: DIA, 2: DIA, 3: DIA, 4: DIA, 5: DIA, 6: null, 7: null };
function crear(user, rol, perms, mas) {
  const o = mas || {};
  return Number(db.prepare('INSERT INTO users (id, nombre, user, rol, active, password_hash, perms, createdAt, debe_cambiar_password, asesorCampana) VALUES (?,?,?,?,?,?,?,?,0,?)')
    .run(o.id || null, 'Persona ' + user, user, rol, o.inactiva ? 0 : 1, bcrypt.hashSync('Clave#2026x', 4), JSON.stringify(perms), new Date().toISOString(), o.camp || null).lastInsertRowid);
}
const id = {}, tk = {};
const pedir = (m, url, t, cuerpo) => { const r = request(app)[m.toLowerCase()]('/api' + url).set({ Authorization: 'Bearer ' + tk[t] }); return cuerpo === undefined ? r : r.send(cuerpo); };
const q = encodeURIComponent, TABLAS = db.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name LIKE 'malla%' ORDER BY name").all().map((r) => r.name);
const foto = () => Object.fromEntries(TABLAS.map((t) => [t, db.prepare('SELECT * FROM ' + t + ' ORDER BY rowid').all()]));
const campanas = async (t) => (await pedir('GET', '/malla/campanas', t)).body.campanas.map((c) => c.nombre);

before(async () => {
  id.jefe = crear('sis_jefe', 'SISTEMAS', { Inventario: true, mallaAdminSistemas: true });
  id.uno = crear('sis_uno', 'SISTEMAS', { Inventario: true, mallaEquipoSistemas: true });
  id.dos = crear('sis_dos', 'ADMIN', { isAdmin: true, mallaEquipoSistemas: true });
  id.otro = crear('sis_otro', 'SISTEMAS', { Inventario: true });
  id.solo = crear('sis_solo', 'ADMIN', { isAdmin: true, mallaSoloCalidad: true });
  id.inac = crear('sis_inac', 'SISTEMAS', { mallaEquipoSistemas: true }, { inactiva: true });
  id.ase = crear('sis_ase', 'ASESOR', { mallaEquipoSistemas: true }, { camp: 'ORLANT' }); // la marca no cuenta: ya tiene su malla
  id.cal = crear('sis_cal', 'CALIDAD', { Calidad: true, mallaEquipoSistemas: true });
  id.sup = crear('sis_sup', 'SUPERVISOR', { supervisa_ORLANT: true });
  tk.master = await tokenFor('admin', MASTER_PASSWORD);
  for (const u of ['jefe', 'uno', 'dos', 'otro', 'solo', 'ase', 'cal', 'sup']) tk[u] = await tokenFor('sis_' + u, 'Clave#2026x');
});

test('quién ve la malla del equipo: quien la administra solo esa; el administrador, todas; los demás, no', async () => {
  assert.deepEqual((await pedir('GET', '/malla/campanas', 'jefe')).body.campanas, [{ nombre: EQ, puedeEditar: true, puntualidad: false }]);
  for (const t of ['master', 'dos']) {
    const n = await campanas(t);
    assert.ok(n.includes('ORLANT') && n.includes('MOBILIZE'), t);
    assert.deepEqual(n.slice(-2), [EQ, CAL], t + ': los dos equipos al final');
  }
  assert.deepEqual(await campanas('solo'), [CAL], 'la cuenta limitada a «Equipo Calidad» sigue igual');
  assert.deepEqual(await campanas('sup'), ['ORLANT']);
  for (const t of ['uno', 'otro', 'cal', 'ase']) assert.deepEqual(await campanas(t), [], t);
  for (const t of ['uno', 'otro', 'cal', 'ase', 'sup', 'solo']) {
    assert.equal((await pedir('GET', '/malla?campana=' + q(EQ) + '&semana=' + S, t)).status, 403, t);
    assert.equal((await pedir('POST', '/malla/grupos', t, { campana: EQ, semana: S, nombre: 'Intruso', horario: HOR })).status, 403, t);
  }
});

test('sus integrantes son las cuentas activas marcadas, no todo el rol SISTEMAS', async () => {
  const r = await pedir('GET', '/malla?campana=' + q(EQ) + '&semana=' + S, 'jefe');
  assert.equal(r.status, 200);
  assert.deepEqual(r.body.asesoras.map((a) => a.id).sort((a, b) => a - b), [id.uno, id.dos].sort((a, b) => a - b));
  assert.deepEqual(Object.keys(r.body.asesoras[0]).sort(), ['id', 'nombre'], 'ni el rol ni los permisos');
  assert.deepEqual([r.body.puedeEditar, r.body.puedeAdministrarFestivos, r.body.grupos.length], [true, false, 0]);
});

test('quien administra arma el equipo completo, y queda en el Historial', async () => {
  const g = await pedir('POST', '/malla/grupos', 'jefe', { campana: EQ, semana: S, nombre: 'Sistemas mañana', horario: HOR });
  assert.equal(g.status, 201, JSON.stringify(g.body));
  const u = '/malla/grupos/' + g.body.grupo.id;
  assert.equal((await pedir('PUT', u + '/asesoras', 'jefe', { asesoras: [id.uno, id.dos] })).status, 200);
  for (const x of ['otro', 'inac', 'ase', 'cal', 'jefe']) assert.equal((await pedir('PUT', u + '/asesoras', 'jefe', { asesoras: [id[x]] })).status, 400, x);
  assert.equal((await pedir('PUT', u, 'jefe', { nombre: 'Sistemas tarde' })).status, 200);
  const n = await pedir('POST', '/malla/novedades', 'jefe', { campana: EQ, asesorId: id.uno, semana: S, fecha: S, texto: 'Novedad inventada' });
  assert.equal(n.status, 201, JSON.stringify(n.body));
  assert.equal((await pedir('PUT', '/malla/ajustes', 'jefe', { campana: EQ, asesorId: id.dos, semana: S, dias: [1], entrada: '09:00', salida: '15:00' })).status, 200);
  const c = await pedir('POST', '/malla/copiar', 'jefe', { campana: EQ, desde: S, hasta: S2 });
  assert.deepEqual([c.status, c.body.asesoras], [200, 2]);
  assert.ok(db.prepare("SELECT 1 FROM historial WHERE accion = 'MALLA_GRUPO_CREADO' AND rol = ? AND actor LIKE '%sis_jefe%'").get(EQ));
  for (const [m, url, b] of [['PUT', u, { nombre: 'X' }], ['DELETE', u], ['DELETE', '/malla/novedades/' + n.body.novedad.id]]) assert.equal((await pedir(m, url, 'uno', b)).status, 404, m + ' ' + url);
  assert.equal((await pedir('DELETE', '/malla/novedades/' + n.body.novedad.id, 'jefe')).status, 200);
  assert.equal((await pedir('DELETE', u, 'jefe')).status, 200);
});

test('las otras mallas: quien administra el equipo no las ve ni las cambia, tampoco con la dirección directa', async () => {
  const grupos = {};
  for (const c of ['ORLANT', CAL]) grupos[c] = (await pedir('POST', '/malla/grupos', 'master', { campana: c, semana: S, nombre: 'Ajeno', horario: HOR })).body.grupo.id;
  const antes = foto(), todas = (await campanas('master')).filter((c) => c !== EQ);
  assert.ok(todas.includes(CAL));
  for (const t of ['jefe', 'uno']) {
    for (const c of todas) {
      assert.equal((await pedir('GET', '/malla?campana=' + q(c) + '&semana=' + S, t)).status, 403, c);
      assert.equal((await pedir('POST', '/malla/grupos', t, { campana: c, semana: S, nombre: 'Intruso', horario: HOR })).status, 403, c);
      assert.equal((await pedir('POST', '/malla/copiar', t, { campana: c, desde: S, hasta: S2, reemplazar: true })).status, 403, c);
      assert.equal((await pedir('PUT', '/malla/ajustes', t, { campana: c, asesorId: id.ase, semana: S, dias: [1], descanso: true })).status, 403, c);
    }
    for (const g of Object.values(grupos)) assert.equal((await pedir('DELETE', '/malla/grupos/' + g, t)).status, 404);
    assert.equal((await pedir('POST', '/malla/festivos', t, { fecha: '2030-03-05', nombre: 'Día inventado' })).status, 403);
    assert.equal((await pedir('POST', '/malla/tipos-excepcion', t, { nombre: 'Tipo inventado' })).status, 403);
  }
  assert.deepEqual(foto(), antes);
});

test('«Mi malla»: cada persona del equipo ve solo su turno; el ADMIN también y conserva sus permisos', async () => {
  const g = await pedir('POST', '/malla/grupos', 'jefe', { campana: EQ, semana: HOY, nombre: 'Turno inventado', horario: HOR });
  await pedir('PUT', '/malla/grupos/' + g.body.grupo.id + '/asesoras', 'jefe', { asesoras: [id.uno, id.dos] });
  for (const t of ['uno', 'dos']) {
    const m = (await pedir('GET', '/malla/mia', t)).body;
    assert.deepEqual([m.campana, m.semanas[0].turno.grupo, m.semanas[0].turno.horario[1].entrada, m.semanas[1].turno], [EQ, 'Turno inventado', '07:00', null], t);
    assert.ok(!JSON.stringify(m).includes('Persona'), 'no trae a nadie más');
  }
  for (const t of ['jefe', 'otro', 'solo', 'sup']) assert.deepEqual((await pedir('GET', '/malla/mia', t)).body, { semanas: [] }, t);
  assert.equal((await pedir('GET', '/malla/mia', 'ase')).body.campana, 'ORLANT');
  assert.equal((await pedir('GET', '/malla/mia', 'cal')).body.campana, CAL);
  assert.equal((await pedir('GET', '/historial', 'dos')).status, 200, 'sigue siendo administrador');
});

test('se marca y se quita en «Editar usuario»: vale en la siguiente petición, y nadie se la pone a sí mismo', async () => {
  const poner = (t, u, p) => pedir('PUT', '/users/' + id[u], t, conVersion(id[u], { perms: p }));
  for (const t of ['jefe', 'uno', 'otro']) assert.equal((await poner(t, t, { mallaAdminSistemas: true })).status, 403, t);
  assert.equal((await poner('jefe', 'otro', { mallaEquipoSistemas: true })).status, 403, 'administrar la malla no da gestión de usuarios');
  assert.equal((await poner('master', 'otro', { Inventario: true, mallaAdminSistemas: true })).status, 200);
  assert.deepEqual(await campanas('otro'), [EQ]);
  assert.equal((await poner('master', 'otro', { Inventario: true, mallaAdminSistemas: false })).status, 200);
  assert.deepEqual(await campanas('otro'), []);
});

test('migración: solo las cuentas 43, 44 y 45, con su rol; conserva sus permisos, no crea turnos y se puede repetir', () => {
  assert.ok(db.prepare("SELECT 1 FROM schema_migrations WHERE name = 'malla22dic_equipo_sistemas_v1'").get());
  db.prepare('DELETE FROM users WHERE id IN (43, 44, 45)').run();
  const otros = () => db.prepare('SELECT * FROM users WHERE id NOT IN (43, 44, 45) ORDER BY id').all(), perms = (i) => JSON.parse(db.prepare('SELECT perms FROM users WHERE id = ?').get(i).perms);
  const hist = () => db.prepare("SELECT nombre, detalle FROM historial WHERE detalle LIKE 'Malla de turnos: %«Equipo Sistemas»' ORDER BY id").all();
  const a = otros(), m = foto();
  mallaEquipoSistemasCuentas();
  assert.equal(hist().length, 0);
  crear('sis_c43', 'SISTEMAS', { Inventario: true }, { id: 43 }); crear('sis_c44', 'ADMIN', { isAdmin: true, Calidad: true }, { id: 44 }); crear('sis_c45', 'SUPERVISOR', {}, { id: 45 });
  mallaEquipoSistemasCuentas();
  assert.deepEqual(perms(45), {}, 'con otro rol no se marca');
  db.prepare("UPDATE users SET rol = 'SISTEMAS', perms = '{\"Inventario\":true}' WHERE id = 45").run();
  mallaEquipoSistemasCuentas(); mallaEquipoSistemasCuentas();
  assert.deepEqual([perms(43), perms(44), perms(45)], [{ Inventario: true, mallaEquipoSistemas: true }, { isAdmin: true, Calidad: true, mallaEquipoSistemas: true }, { Inventario: true, mallaAdminSistemas: true }]);
  assert.deepEqual(hist().map((h) => h.nombre), ['Persona sis_c43', 'Persona sis_c44', 'Persona sis_c45']);
  assert.deepEqual([otros(), foto()], [a, m], 'ni otras cuentas ni ningún horario');
  db.prepare('DELETE FROM users WHERE id IN (43, 44, 45)').run();
});

test('pantalla: las tarjetas de cada quien, y cómo se llama a la gente del equipo', () => {
  const keys = (r, a, m) => DL.dashTarjetasEntrada(r, a, false, false, m).map((t) => t.key).filter((k) => /malla/.test(k));
  assert.deepEqual(keys('SISTEMAS', false, { administra: true }), ['malla']);
  assert.deepEqual(keys('SISTEMAS', false, { equipo: true }), ['mimalla']);
  assert.deepEqual(keys('ADMIN', true, { equipo: true }), ['malla', 'mimalla']);
  for (const m of [undefined, {}]) assert.deepEqual([keys('SISTEMAS', false, m), keys('ADMIN', true, m), keys('CALIDAD', false, m)], [[], ['malla'], ['mimalla']]);
  assert.deepEqual(keys('CALIDAD', false, { equipo: true }), ['mimalla'], 'una sola tarjeta');
  assert.match(leer('public/js/dashboards-core.js'), /administra: pu\.mallaAdminSistemas===true, equipo: pu\.mallaEquipoSistemas===true/);
  const src = leer('public/js/malla-cal.js'), ini = src.indexOf('function mallaCalQuien('), ctx = {};
  vm.runInNewContext(src.slice(ini, src.indexOf('\n}', ini) + 2), ctx);
  assert.deepEqual([EQ, CAL, 'ORLANT'].map(ctx.mallaCalQuien), ['Personas de Sistemas', 'Personas de Calidad', 'Personas']);
});

test('formulario de usuario: las casillas salen para SISTEMAS y ADMIN, se guardan y se apagan al cambiar de rol', () => {
  const html = leer('public/index.html'), js = leer('public/js/users.js').replace(/\r\n/g, '\n');
  for (const i of ['mu-malla-sis-section', 'mu-malla-sis-admin-fila', 'mu-malla-sis-equipo', 'mu-malla-sis-admin']) assert.equal(html.split('id="' + i + '"').length, 2, i);
  const ini = js.indexOf('var MALLA_SISTEMAS_CASILLAS'), el = {};
  for (const i of ['section', 'admin-fila', 'equipo', 'admin']) el['mu-malla-sis-' + i] = { style: {}, checked: false };
  const ctx = { document: { getElementById: (i) => el[i] || null } };
  vm.runInNewContext(js.slice(ini, js.indexOf('\n}\n', js.indexOf('function aplicarMallaSistemas(')) + 2), ctx);
  const ver = () => ['section', 'admin-fila'].map((i) => el['mu-malla-sis-' + i].style.display).concat(['equipo', 'admin'].map((i) => el['mu-malla-sis-' + i].checked));
  const P = { mallaEquipoSistemas: true, mallaAdminSistemas: true };
  ctx.syncMallaSistemas('SISTEMAS', P); assert.deepEqual(ver(), ['block', 'flex', true, true]);
  assert.deepEqual({ ...ctx.aplicarMallaSistemas({ Inventario: true }, 'SISTEMAS') }, { Inventario: true, ...P });
  assert.deepEqual({ ...ctx.aplicarMallaSistemas({ ...P }, 'SUPERVISOR') }, { mallaEquipoSistemas: false, mallaAdminSistemas: false });
  ctx.syncMallaSistemas('ADMIN', P); assert.deepEqual(ver(), ['block', 'none', true, false]);
  ctx.syncMallaSistemas('REPORTES', P); assert.deepEqual(ver(), ['none', 'none', false, false]);
  assert.deepEqual({ ...ctx.aplicarMallaSistemas({}, 'SISTEMAS') }, {}, 'sin marcar no agrega nada');
  assert.equal(js.split('syncMallaSistemas(').length - 1, 3);
  assert.equal(js.split('aplicarMallaSistemas(').length - 1, 3);
});
