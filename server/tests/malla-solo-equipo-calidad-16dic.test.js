// malla-solo-equipo-calidad-16dic.test.js — Pedido del usuario (16/12/2026): en la Malla de turnos, UNA cuenta (no su
// rol) ve y edita solo «Equipo Calidad». Es un permiso de la cuenta (`mallaSoloCalidad`) que solo quita acceso:
//  - las campañas no las ve ni las cambia, tampoco con la dirección directa de un grupo, una novedad o un ajuste;
//  - los festivos y los tipos de excepción, que cambian la malla de todas, tampoco los cambia;
//  - los demás administradores siguen igual, y se pone o se quita en Administración › Usuarios › Editar.
// La migración se la pone a la cuenta id 40. Datos SINTÉTICOS.
'use strict';
const { test, before } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const bcrypt = require('bcryptjs');
const { request, app, db, tokenFor, conVersion, MASTER_PASSWORD } = require('./helpers');
const M = require('../malla');
const P = require('../puntualidad');
const { mallaSoloCalidadCuenta } = require('../db');

const REPO = path.join(__dirname, '..', '..');
const leer = (r) => fs.readFileSync(path.join(REPO, r), 'utf8');
const H = (t) => ({ Authorization: 'Bearer ' + t });
const EQ = 'Equipo Calidad';
const S = '2030-01-07', S2 = '2030-01-14';
const DIA = { entrada: '07:00', salida: '16:00' };
const HOR = { 1: DIA, 2: DIA, 3: DIA, 4: DIA, 5: DIA, 6: null, 7: null };
function crear(user, rol, perms, camp, idFijo) {
  const r = db.prepare('INSERT INTO users (id, nombre, user, rol, active, password_hash, perms, createdAt, debe_cambiar_password, asesorCampana) VALUES (?,?,?,?,1,?,?,?,0,?)')
    .run(idFijo || null, 'Persona ' + user, user, rol, bcrypt.hashSync('Clave#2026x', 4), JSON.stringify(perms), new Date().toISOString(), camp || null);
  return Number(r.lastInsertRowid);
}
const id = {}, tk = {};
const pedir = (metodo, url, t, cuerpo) => { const r = request(app)[metodo.toLowerCase()]('/api' + url).set(H(t)); return cuerpo === undefined ? r : r.send(cuerpo); };
const TABLAS = db.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name LIKE 'malla%' ORDER BY name").all().map((r) => r.name);
const foto = () => Object.fromEntries(TABLAS.map((t) => [t, db.prepare('SELECT * FROM ' + t + ' ORDER BY rowid').all()]));
let gOrlant, novOrlant, ajOrlant, serieOrlant;

before(async () => {
  id.solo = crear('ms_solo', 'ADMIN', { isAdmin: true, mallaSoloCalidad: true });
  id.libre = crear('ms_libre', 'ADMIN', { isAdmin: true });
  id.sup = crear('ms_sup', 'SUPERVISOR', { supervisa_ORLANT: true, mallaSoloCalidad: true });
  id.cal = crear('ms_cal', 'CALIDAD', { Calidad: true, campana_ORLANT: true });
  id.ase = crear('ms_ase', 'ASESOR', {}, 'ORLANT');
  tk.master = await tokenFor('admin', MASTER_PASSWORD);
  for (const u of ['solo', 'libre', 'sup', 'cal']) tk[u] = await tokenFor('ms_' + u, 'Clave#2026x');
  // Malla de ORLANT: un grupo con su asesora, una novedad, un horario especial y una repetición.
  gOrlant = (await pedir('POST', '/malla/grupos', tk.master, { campana: 'ORLANT', semana: S, nombre: 'Mañana inventada', horario: HOR })).body.grupo;
  assert.equal((await pedir('PUT', '/malla/grupos/' + gOrlant.id + '/asesoras', tk.master, { asesoras: [id.ase] })).status, 200);
  const n = await pedir('POST', '/malla/novedades', tk.master, { campana: 'ORLANT', asesorId: id.ase, semana: S, fecha: S, texto: 'Novedad inventada' });
  assert.equal(n.status, 201, JSON.stringify(n.body)); novOrlant = n.body.novedad.id;
  const a = await pedir('PUT', '/malla/ajustes', tk.master, { campana: 'ORLANT', asesorId: id.ase, semana: S, dias: [1, 2], entrada: '09:00', salida: '15:00', repetirHasta: '2030-01-15' });
  assert.equal(a.status, 200, JSON.stringify(a.body));
  ajOrlant = db.prepare('SELECT id FROM malla_ajustes WHERE campana = ? ORDER BY id DESC').get('ORLANT').id;
  serieOrlant = a.body.serie;
  assert.ok(serieOrlant);
});

test('la cuenta restringida solo tiene «Equipo Calidad»; los demás administradores siguen viendo todo', async () => {
  const r = await pedir('GET', '/malla/campanas', tk.solo);
  assert.equal(r.status, 200);
  assert.deepEqual(r.body.campanas, [{ nombre: EQ, puedeEditar: true, puntualidad: false }]);
  for (const t of ['master', 'libre']) {
    const nombres = (await pedir('GET', '/malla/campanas', tk[t])).body.campanas.map((c) => c.nombre);
    assert.ok(nombres.length > 2 && nombres.includes('ORLANT') && nombres.includes('MOBILIZE') && nombres.includes(EQ), t);
    const o = await pedir('GET', '/malla?campana=ORLANT&semana=' + S, tk[t]);
    assert.deepEqual([o.status, o.body.puedeEditar, o.body.puedeAdministrarFestivos, o.body.grupos.length], [200, true, true, 1], t);
  }
});

test('campañas: no las ve ni las cambia por ninguna ruta, y nada cambia en la base', async () => {
  const antes = foto(), hist = db.prepare('SELECT COUNT(*) n FROM historial').get().n;
  const todas = (await pedir('GET', '/malla/campanas', tk.master)).body.campanas.map((c) => c.nombre).filter((c) => c !== EQ);
  for (const c of todas) {
    const q = encodeURIComponent(c);
    assert.equal((await pedir('GET', '/malla?campana=' + q + '&semana=' + S, tk.solo)).status, 403, c);
    assert.equal((await pedir('POST', '/malla/grupos', tk.solo, { campana: c, semana: S, nombre: 'Intruso', horario: HOR })).status, 403, c);
    assert.equal((await pedir('POST', '/malla/copiar', tk.solo, { campana: c, desde: S, hasta: S2, reemplazar: true })).status, 403, c);
    assert.equal((await pedir('POST', '/malla/novedades', tk.solo, { campana: c, asesorId: id.ase, semana: S, texto: 'x' })).status, 403, c);
    assert.equal((await pedir('PUT', '/malla/ajustes', tk.solo, { campana: c, asesorId: id.ase, semana: S, dias: [1], descanso: true })).status, 403, c);
    assert.equal((await pedir('GET', '/malla/horarios?campana=' + q, tk.solo)).body.disponible, false, c);
    assert.deepEqual([M.puedeLeer({ rol: 'ADMIN', perms: { mallaSoloCalidad: true } }, c), M.puedeEditar({ rol: 'ADMIN', perms: { mallaSoloCalidad: true } }, c)], [false, false], c);
  }
  // Con la dirección directa: 404, como cualquier malla ajena (no dice si existe).
  for (const [m, u, b] of [['PUT', '/malla/grupos/' + gOrlant.id, { nombre: 'Otro' }], ['DELETE', '/malla/grupos/' + gOrlant.id], ['PUT', '/malla/grupos/' + gOrlant.id + '/asesoras', { asesoras: [] }],
    ['DELETE', '/malla/novedades/' + novOrlant], ['DELETE', '/malla/ajustes/' + ajOrlant], ['DELETE', '/malla/ajustes/serie/' + serieOrlant]]) {
    assert.equal((await pedir(m, u, tk.solo, b)).status, 404, m + ' ' + u);
  }
  // Puntualidad y carga de horarios de las campañas que la tienen.
  for (const c of P.campanasConPuntualidad()) {
    const q = encodeURIComponent(c);
    assert.equal((await pedir('GET', '/malla/puntualidad?campana=' + q + '&semana=' + S, tk.solo)).status, 403, c);
    assert.equal((await pedir('GET', '/malla/agentes?campana=' + q, tk.solo)).status, 403, c);
    assert.equal((await pedir('PUT', '/malla/agentes/1', tk.solo, { campana: c, userId: null })).status, 403, c);
    assert.equal((await pedir('POST', '/malla/excepciones', tk.solo, { campana: c, userId: id.ase, desde: S, tipo: 'permiso' })).status, 403, c);
    assert.equal((await pedir('POST', '/malla/horarios/carga', tk.solo, { campana: c, mes: '2030-01', archivoNombre: 'x.xlsx', filas: [] })).status, 403, c);
  }
  assert.deepEqual(foto(), antes, 'las tablas de la malla quedan idénticas');
  assert.equal(db.prepare('SELECT COUNT(*) n FROM historial').get().n, hist);
});

test('festivos y tipos de excepción (cambian la malla de todas): los lee, no los cambia', async () => {
  const antes = foto();
  const f = await pedir('GET', '/malla/festivos?anio=2030', tk.solo);
  assert.deepEqual([f.status, f.body.puedeAdministrar], [200, false]);
  const t = await pedir('GET', '/malla/tipos-excepcion', tk.solo);
  assert.deepEqual([t.status, t.body.puedeAdministrar], [200, false]);
  for (const [m, u, b] of [['POST', '/malla/festivos', { fecha: '2030-03-05', nombre: 'Día inventado' }], ['DELETE', '/malla/festivos/2030-01-01'],
    ['POST', '/malla/tipos-excepcion', { nombre: 'Tipo inventado' }], ['PUT', '/malla/tipos-excepcion/permiso', { activo: false }]]) {
    const r = await pedir(m, u, tk.solo, b);
    assert.equal(r.status, 403, m + ' ' + u);
    assert.equal(r.body.error, 'Tu usuario solo edita la malla de «Equipo Calidad»');
  }
  assert.deepEqual(foto(), antes);
  // Los demás administradores los siguen cambiando.
  assert.equal((await pedir('POST', '/malla/festivos', tk.libre, { fecha: '2030-03-05', nombre: 'Día inventado' })).status, 201);
  assert.equal((await pedir('DELETE', '/malla/festivos/2030-03-05', tk.libre)).status, 200);
});

test('«Equipo Calidad»: la cuenta restringida lo arma completo', async () => {
  const g = await pedir('POST', '/malla/grupos', tk.solo, { campana: EQ, semana: S, nombre: 'Calidad mañana', horario: HOR });
  assert.equal(g.status, 201, JSON.stringify(g.body));
  const gid = g.body.grupo.id;
  assert.equal((await pedir('PUT', '/malla/grupos/' + gid + '/asesoras', tk.solo, { asesoras: [id.cal] })).status, 200);
  assert.equal((await pedir('PUT', '/malla/grupos/' + gid, tk.solo, { nombre: 'Calidad tarde' })).status, 200);
  const n = await pedir('POST', '/malla/novedades', tk.solo, { campana: EQ, asesorId: id.cal, semana: S, fecha: S, texto: 'Novedad inventada' });
  assert.equal(n.status, 201, JSON.stringify(n.body));
  assert.equal((await pedir('DELETE', '/malla/novedades/' + n.body.novedad.id, tk.solo)).status, 200);
  assert.equal((await pedir('PUT', '/malla/ajustes', tk.solo, { campana: EQ, asesorId: id.cal, semana: S, dias: [1], entrada: '09:00', salida: '15:00' })).status, 200);
  const v = await pedir('GET', '/malla?campana=' + encodeURIComponent(EQ) + '&semana=' + S, tk.solo);
  assert.deepEqual([v.status, v.body.puedeEditar, v.body.puedeAdministrarFestivos], [200, true, false], 'edita el equipo; los festivos, no');
  assert.deepEqual([v.body.grupos.length, v.body.grupos[0].nombre, v.body.grupos[0].asesoras.length, v.body.ajustes.length], [1, 'Calidad tarde', 1, 1]);
  assert.equal((await pedir('DELETE', '/malla/ajustes/' + v.body.ajustes[0].id, tk.solo)).status, 200);
  const c = await pedir('POST', '/malla/copiar', tk.solo, { campana: EQ, desde: S, hasta: S2 });
  assert.deepEqual([c.status, c.body.asesoras], [200, 1]);
  assert.equal((await pedir('DELETE', '/malla/grupos/' + gid, tk.solo)).status, 200);
});

test('es de la persona: se pone y se quita en «Editar usuario», nadie se la quita a sí mismo y con otro rol no da acceso', async () => {
  const campanas = async (t) => (await pedir('GET', '/malla/campanas', t)).body.campanas.map((c) => c.nombre);
  // Ella misma no puede quitársela, ni por la edición del usuario ni por los permisos.
  assert.equal((await pedir('PUT', '/users/' + id.solo, tk.solo, conVersion(id.solo, { perms: { isAdmin: true } }))).status, 403);
  assert.equal((await pedir('PUT', '/users/' + id.solo + '/perms', tk.solo, conVersion(id.solo, { perms: { isAdmin: true, mallaSoloCalidad: false } }))).status, 403);
  assert.deepEqual(await campanas(tk.solo), [EQ]);
  // Otro administrador se la pone y se la quita a otra cuenta: vale en la siguiente petición, sin volver a entrar.
  const poner = (v) => pedir('PUT', '/users/' + id.libre, tk.master, conVersion(id.libre, { nombre: 'Persona ms_libre', user: 'ms_libre', rol: 'ADMIN', perms: { isAdmin: true, mallaSoloCalidad: v } }));
  assert.equal((await poner(true)).status, 200);
  assert.deepEqual(await campanas(tk.libre), [EQ]);
  assert.equal((await poner(false)).status, 200);
  assert.ok((await campanas(tk.libre)).includes('ORLANT'));
  // Con otro rol solo quita: un supervisor con la marca no ve su campaña ni gana el equipo.
  assert.deepEqual(await campanas(tk.sup), []);
  assert.equal((await pedir('GET', '/malla?campana=' + encodeURIComponent(EQ) + '&semana=' + S, tk.sup)).status, 403);
  assert.equal(M.soloEquipoCalidad({ rol: 'ADMIN', perms: {} }), false);
  assert.equal(M.soloEquipoCalidad(null), false);
});

test('migración: solo la cuenta id 40 y solo si es administrador; conserva sus otros permisos y queda en el Historial', () => {
  const perms = () => JSON.parse(db.prepare('SELECT perms FROM users WHERE id = 40').get().perms);
  const otros = () => db.prepare('SELECT id, nombre, user, rol, active, perms, token_version FROM users WHERE id <> 40 ORDER BY id').all();
  const hist = () => db.prepare("SELECT nombre, rol, actor, detalle FROM historial WHERE detalle LIKE 'Malla de turnos: solo%'").all();
  assert.ok(db.prepare("SELECT 1 FROM schema_migrations WHERE name = 'malla16dic_solo_calidad_cuenta_v1'").get());
  db.prepare('DELETE FROM users WHERE id = 40').run();
  const a = otros(), m = foto();
  mallaSoloCalidadCuenta(); // sin la cuenta: no hace nada
  assert.equal(hist().length, 0);
  crear('ms_cuarenta', 'SUPERVISOR', { supervisa_ORLANT: true }, null, 40);
  mallaSoloCalidadCuenta(); // no es administrador: tampoco
  assert.deepEqual(perms(), { supervisa_ORLANT: true });
  db.prepare("UPDATE users SET rol = 'ADMIN', perms = ? WHERE id = 40").run(JSON.stringify({ isAdmin: true, cargarDatos: true }));
  mallaSoloCalidadCuenta(); mallaSoloCalidadCuenta();
  assert.deepEqual(perms(), { isAdmin: true, cargarDatos: true, mallaSoloCalidad: true });
  assert.deepEqual(hist(), [{ nombre: 'Persona ms_cuarenta', rol: 'ADMIN', actor: 'Actualización de la plataforma (@despliegue)', detalle: 'Malla de turnos: solo «Equipo Calidad»' }]);
  assert.deepEqual(otros(), a, 'ninguna otra cuenta cambia');
  assert.deepEqual(foto(), m, 'ningún horario cambia');
  db.prepare('DELETE FROM users WHERE id = 40').run();
});

test('formulario de usuario: la casilla sale solo para ADMIN, se guarda y se apaga al cambiar de rol', () => {
  const html = leer('public/index.html'), js = leer('public/js/users.js');
  assert.match(html, /id="mu-malla-section" style="display:none">[\s\S]{0,400}<input type="checkbox" id="mu-malla-solo-calidad" aria-describedby="mu-malla-ayuda"> Malla de turnos: solo «Equipo Calidad»/);
  const ini = js.indexOf('function syncMallaSolo('), src = js.slice(ini, js.indexOf('\n}\n', js.indexOf('function aplicarMallaSolo(')) + 2);
  const sec = { style: {} }, cb = { checked: false };
  const ctx = { document: { getElementById: (i) => ({ 'mu-malla-section': sec, 'mu-malla-solo-calidad': cb }[i] || null) } };
  vm.runInNewContext(src, ctx);
  ctx.syncMallaSolo('ADMIN', { isAdmin: true, mallaSoloCalidad: true });
  assert.deepEqual([sec.style.display, cb.checked], ['block', true]);
  assert.equal(ctx.aplicarMallaSolo({ isAdmin: true }, 'ADMIN').mallaSoloCalidad, true);
  assert.equal(ctx.aplicarMallaSolo({ mallaSoloCalidad: true }, 'SUPERVISOR').mallaSoloCalidad, false, 'otro rol: se apaga');
  ctx.syncMallaSolo('ADMIN', { isAdmin: true });
  assert.deepEqual([sec.style.display, cb.checked], ['block', false]);
  assert.equal('mallaSoloCalidad' in ctx.aplicarMallaSolo({ isAdmin: true }, 'ADMIN'), false, 'sin marcar no agrega nada');
  assert.equal(ctx.aplicarMallaSolo({ mallaSoloCalidad: true }, 'ADMIN').mallaSoloCalidad, false, 'al desmarcar se apaga');
  for (const r of ['SUPERVISOR', 'REPORTES', 'CALIDAD', 'AUX_ADMIN']) { ctx.syncMallaSolo(r, { mallaSoloCalidad: true }); assert.deepEqual([sec.style.display, cb.checked], ['none', false], r); }
  // Los dos caminos de guardar (crear y editar) y los dos de abrir la usan.
  assert.equal(js.split('aplicarMallaSolo(').length - 1, 3);
  assert.equal(js.split('syncMallaSolo(').length - 1, 3);
});

test('guardiana: las rutas de la malla deciden con server/malla.js, no con el rol a secas', () => {
  const src = leer('server/routes/malla.js').split(/\r?\n/).filter((l) => !/^\s*\/\//.test(l)).join('\n');
  assert.ok(!/isFullAdmin/.test(src), 'una ruta de la malla con isFullAdmin se saltaría la restricción por usuario: usar M.administra');
});
