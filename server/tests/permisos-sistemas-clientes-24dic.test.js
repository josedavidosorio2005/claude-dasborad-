// permisos-sistemas-clientes-24dic.test.js — Una cuenta SISTEMAS ve los tableros de los clientes que se le marquen, solo para consultar
// (pedido del usuario, 24/12/2026). «Dashboard Clientes» solo abría la lista: ninguna pantalla de Administración ofrecía los clientes a
// ese rol. Con cuentas INVENTADAS:
//  - con todos los clientes marcados ve los mismos que el administrador, también Infondo y Clínica Bivett; los pilotos siguen siendo
//    solo del administrador;
//  - TODA ruta que escribe (se recorren todas, sin la validación del cuerpo) le responde 403, y no cambia ni una fila;
//  - es de la cuenta y no del rol: otra cuenta SISTEMAS sin clientes sigue igual, y las dos conservan el Inventario y su malla;
//  - las dos pantallas (Usuarios y Permisos) ofrecen los clientes a SISTEMAS, y la casilla de cargar datos se ve y no queda marcada sola.
'use strict';
const { test, before } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
// Muchas rutas validan el cuerpo antes que el permiso: con `saltar`, cada escritura llega a su permiso.
const V = require('../validation');
const validar = V.validate;
let saltar = false;
V.validate = (...a) => { const real = validar(...a); return (req, res, next) => (saltar ? next() : real(req, res, next)); };
const { request, app, db, tokenFor, MASTER_PASSWORD, conVersion } = require('./helpers');

const JS = path.join(__dirname, '..', '..', 'public', 'js');
const leer = (f) => fs.readFileSync(path.join(JS, f), 'utf8');
const H = (t) => ({ Authorization: 'Bearer ' + t });
const PW = 'Clave#2026x';
const CLIENTES = db.prepare('SELECT nombre FROM clientes_registro WHERE activo = 1').all().map((r) => r.nombre).filter((c) => !require('../clientes-registro').esCampanaInterna(db, c));
const todos = (v) => Object.fromEntries(CLIENTES.map((c) => ['cliente_' + c, v]));
const get = (u, t) => request(app).get('/api' + u).set(H(t));
const q = encodeURIComponent;
let admin, idVe, idOtra, ve, otra;

before(async () => {
  admin = await tokenFor('admin', MASTER_PASSWORD);
  const crear = async (user, perms) => {
    const r = await request(app).post('/api/users').set(H(admin)).send({ nombre: 'Persona ' + user, user, password: PW, rol: 'SISTEMAS', perms });
    assert.equal(r.status, 201, JSON.stringify(r.body)); return r.body.id;
  };
  // Como quedan guardadas las dos cuentas: la que consulta y administra la malla del equipo, y la otra del equipo, sin clientes.
  idVe = await crear('psc_ve', { ClientesDash: true, mallaAdminSistemas: true });
  idOtra = await crear('psc_otra', { Inventario: true, mallaEquipoSistemas: true });
  const r = await request(app).put('/api/users/' + idVe).set(H(admin)).send(conVersion(idVe, { nombre: 'Persona psc_ve', user: 'psc_ve', rol: 'SISTEMAS', perms: { ClientesDash: true, mallaAdminSistemas: true, cargarDatos: false, ...todos(true) } }));
  assert.equal(r.status, 200, JSON.stringify(r.body));
  [ve, otra] = [await tokenFor('psc_ve', PW), await tokenFor('psc_otra', PW)];
});

test('ve los tableros de todos los clientes, también Infondo y Clínica Bivett; los pilotos, no', async () => {
  const mio = (await get('/dashboard/clientes', ve)).body, suyo = (await get('/dashboard/clientes', admin)).body;
  assert.deepEqual(mio.listaClientes.slice().sort(), CLIENTES.slice().sort());
  assert.deepEqual(mio.clientes, suyo.clientes.filter((c) => CLIENTES.includes(c)));
  assert.deepEqual([mio.tableros.slice().sort(), mio.piloto], [['CLINICA BIVETT', 'INFONDO'], []]);
  assert.ok(mio.clientes.length >= 6);
  for (const c of mio.clientes) assert.equal((await get('/dashboard/' + q(c), ve)).status, 200, c);
  for (const b of ['infondo', 'bivett']) for (const x of ['datos', 'calidad']) assert.equal((await get(`/${b}/nuevo/${x}`, ve)).status, 200, b + ' ' + x);
  assert.equal((await get('/orlant/nuevo/datos', ve)).status, 200);
  assert.equal((await get('/sura-televentas/SURA/resumen', ve)).body.puedeEditar, false);
  for (const p of ['aurora', 'hlm-castilla', 'hlm-sede33', 'mobilize']) for (const x of ['datos', 'calidad']) assert.equal((await get(`/${p}/nuevo/${x}`, ve)).status, 403, 'piloto ' + p);
});

test('no recibe lo que es de otros: teléfonos, cédulas de SURA, la gestión de ORLANT, el Historial ni los permisos ajenos', async () => {
  db.prepare("INSERT INTO monitoreos (campana, asesor, fecha, mes, canal, idLlamada, telefono, codificacion, evaluador, answers, puntaje, fallos, createdAt) VALUES ('ORLANT','ASESORA INVENTADA','2026-12-01','2026-12','LLAMADA','L1','3000000000','COD','Evaluadora','{}',90,'[]','x')").run();
  const m = (await get('/monitoreos?campana=ORLANT', ve)).body;
  assert.ok(m.length && m.every((x) => !('telefono' in x)));
  assert.equal((await get('/sura-televentas/SURA/bases/ventas/2026-10/archivo', ve)).status, 403);
  for (const u of ['/orlant/sta/estado', '/orlant/sta/estado?vista=cliente', '/orlant/sta/resumen', '/orlant/gestion/inasistencia/estado', '/orlant/correo/estado', '/orlant/totales/hay', '/orlant/equidad/estado', '/historial', '/dashboard/cargas', '/centro-cargas/estado?campana=ORLANT']) {
    assert.ok([403, 404].includes((await get(u, ve)).status), u);
  }
  assert.deepEqual((await get('/users', ve)).body.map((u) => [u.id, u.perms]), [[idVe, {}]]);
});

// Todas las rutas del servidor, como en fase118-matriz-acceso.test.js.
function escrituras() {
  const out = new Set(), andar = (pila) => pila.forEach((l) => {
    if (l.route) Object.keys(l.route.methods).filter((m) => l.route.methods[m] && m !== 'get').forEach((m) => out.add(m.toUpperCase() + ' ' + l.route.path));
    else if (l.name === 'router' && l.handle.stack) andar(l.handle.stack);
  });
  andar((app.router || app._router).stack); return [...out];
}
// Lo único que escribe esta cuenta: su sesión, los tickets de todos, el Inventario (por su rol), la malla de su equipo (abajo) y lo que ella misma tiene por firmar (lo ajeno es 404: firmas-30dic.test.js).
const SUYAS = [/^POST \/api\/csp-informe$/, /^(POST|PUT) \/auth\//, /^POST \/admin\/ver-como\/fin$/, /^POST \/monitoreos\/mios\/abierto$/, /^PUT \/monitoreos\/:id\/visto$/, /\/tickets\b/, /\/inv\//, /\/malla\//, /^POST \/firmas\//];
const TABLAS = db.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'").pluck().all().filter((t) => !['tokens_revocados', 'historial', 'login_intentos'].includes(t));
const cuentas = () => Object.fromEntries(TABLAS.map((t) => [t, db.prepare(`SELECT COUNT(*) FROM "${t}"`).pluck().get()]));

test('el servidor le rechaza cargar, editar y borrar, en todos los clientes y en todas las rutas', async () => {
  const mon = Object.fromEntries(CLIENTES.map((c) => [c, Number(db.prepare("INSERT INTO monitoreos (campana, asesor, fecha, mes, canal, codificacion, evaluador, answers, puntaje, fallos, createdAt) VALUES (?,'ASESORA INVENTADA','2026-12-01','2026-12','LLAMADA','COD','Evaluadora','{}',90,'[]','x')").run(c).lastInsertRowid)]));
  const err = Number(db.prepare("INSERT INTO errores_agendamiento (campana, mes, asesor, cantidad, observacion, creadoPorNombre, creadoEn) VALUES ('CLINICA AURORA','2026-12','ASESORA INVENTADA',1,'','x','x')").run().lastInsertRowid);
  const rutas = escrituras().filter((r) => !SUYAS.some((s) => s.test(r))), antes = cuentas(), malas = []; let n = 0;
  assert.ok(rutas.length > 130, 'recorre las rutas que escriben (' + rutas.length + ')');
  saltar = true;
  try {
    for (const r of rutas) for (const c of ['ORLANT', 'MOBILIZE', 'CLINICA AURORA', 'SURA', 'INFONDO', 'HOSPITAL LA MARIA - CASTILLA']) {
      const [metodo, ruta] = r.split(' '), id = /\/errores\//.test(ruta) ? err : mon[c];
      const u = '/api' + ruta.replace(/:cliente\b|:campana\b/g, q(c)).replace(':modulo', 'inasistencia').replace(':tipo', 'ventas').replace(':mes', '2026-12').replace(/:[a-zA-Z]+/g, String(id));
      const x = await request(app)[metodo.toLowerCase()](u + '?campana=' + q(c) + '&cliente=' + q(c)).set(H(ve)).send({ campana: c, cliente: c }); n++;
      // El tablero de SURA solo existe en SURA: en los demás, 404 antes de mirar el permiso.
      if (x.status !== 403 && !(x.status === 404 && ruta.startsWith('/sura-televentas/') && c !== 'SURA')) malas.push(`${r} ${c}: ${x.status}`);
    }
  } finally { saltar = false; }
  assert.deepEqual(malas, [], n + ' escrituras');
  assert.deepEqual(cuentas(), antes, 'no cambió ni una fila');
});

test('conserva el Inventario y la malla del «Equipo Sistemas», y de esa malla no pasa a la de una campaña', async () => {
  assert.equal((await get('/inv/estado', ve)).status, 200);
  assert.deepEqual((await get('/malla/campanas', ve)).body.campanas.map((c) => [c.nombre, c.puedeEditar]), [['Equipo Sistemas', true]]);
  const grupo = (campana) => ({ campana, semana: '2026-12-28', nombre: 'Grupo inventado', horario: { lun: { in: '07:00', out: '16:00' } } });
  assert.equal((await request(app).post('/api/malla/grupos').set(H(ve)).send(grupo('ORLANT'))).status, 403);
  assert.equal((await get('/malla?campana=ORLANT&semana=2026-12-28', ve)).status, 403);
});

test('es de la cuenta, no del rol: la otra cuenta SISTEMAS sigue igual, sin clientes', async () => {
  const r = (await get('/dashboard/clientes', otra)).body;
  assert.deepEqual([r.clientes, r.listaClientes, r.tableros, r.piloto], [[], [], [], []]);
  for (const u of ['/dashboard/ORLANT', '/infondo/nuevo/datos', '/bivett/nuevo/datos', '/orlant/nuevo/datos', '/monitoreos?campana=ORLANT']) assert.equal((await get(u, otra)).status, 403, u);
  const p = JSON.parse(db.prepare('SELECT perms FROM users WHERE id = ?').get(idOtra).perms);
  assert.deepEqual([p.Inventario, p.mallaEquipoSistemas, Object.keys(p).filter((k) => /^(cliente|campana)_/.test(k) && p[k])], [true, true, []]);
  assert.equal((await get('/inv/estado', otra)).status, 200);
});

// ── Las dos pantallas de Administración, con un DOM mínimo ──
function pantalla(usuarios) {
  const els = {}, el = (id) => (els[id] = els[id] || { id, value: '', textContent: '', innerHTML: '', checked: false, disabled: false, style: {}, dataset: {}, classList: { add() {}, remove() {}, toggle(c, v) { els[id].oculto = v; }, contains: () => false }, addEventListener() {},
    querySelectorAll(sel) { const re = /<input type="checkbox" data-(cliente|campana)="([^"]+)" (checked)?/g, out = []; let m; while (/data-(cliente|campana)/.test(sel) && (m = re.exec(els[id].innerHTML))) out.push({ dataset: { [m[1]]: m[2] }, checked: els[id].todo === true || !!m[3] }); return out; } });
  const enviados = [], sb = { console, document: { getElementById: el, querySelectorAll: () => [], querySelector: () => null, addEventListener() {} }, setTimeout, clearTimeout, showToast() {}, esc: (s) => String(s), fetch() {}, localStorage: { getItem: () => null, setItem() {} },
    apiRequest: async (m, u, b) => { enviados.push([m, u, JSON.parse(JSON.stringify(b))]); return Object.assign({ id: 45 }, JSON.parse(JSON.stringify(b))); }, withButtonLoading: (b, t, f) => f() };
  sb.window = sb; sb.addEventListener = () => {}; vm.createContext(sb);
  for (const f of ['registro-clientes.js', 'constants.js', 'state.js', 'perfil-supervisor-logic.js', 'usuario-regla-logic.js', 'centro-cargas-logic.js', 'dashboards-logic.js', 'ui-core.js', 'roles-perms.js', 'users.js']) vm.runInContext(leer(f), sb, { filename: f });
  vm.runInContext('CLIENTES_LIST = ' + JSON.stringify(['ORLANT', 'SURA', 'INFONDO']) + '; CAMPANAS_CALIDAD = ["ORLANT"]; PASSWORD_MIN = 8; contrasenaMuyLarga = function () { return false; }; currentUser = { rol: "ADMIN", isMasterAdmin: true, perms: { isAdmin: true } }; closeUserModal = renderUsers = renderRoles = function () {};', sb);
  sb.users = usuarios.map((u) => { sb.ensurePerms(u); return u; });
  return { sb, el, enviados };
}
const cuenta = (id, perms) => ({ id, nombre: 'Persona Inventada', user: 'persona_inv', rol: 'SISTEMAS', active: true, perms });

test('Usuarios › Editar: SISTEMAS trae «Acceso a clientes», y guardar conserva lo demás', async () => {
  const { sb, el, enviados } = pantalla([cuenta(45, { ClientesDash: false, Inventario: true, mallaAdminSistemas: true, cargarDatos: true })]);
  sb.openEditModal(45);
  assert.deepEqual([el('mu-client-perms').style.display, el('mu-client-sis-ayuda').style.display, el('mu-campaign-perms').style.display], ['block', 'block', 'none']);
  assert.equal((el('mu-client-perm-grid').innerHTML.match(/data-cliente=/g) || []).length, 3);
  el('mu-client-perm-grid').todo = true; el('mu-cargar-datos').checked = false; el('mu-malla-sis-admin').checked = true;
  await sb.saveUserModal();
  const p = enviados[0][2].perms;
  assert.deepEqual([enviados[0][0], enviados[0][1]], ['PUT', '/users/45']);
  assert.deepEqual([p.cliente_ORLANT, p.cliente_SURA, p.cliente_INFONDO, p.ClientesDash, p.cargarDatos, p.Inventario, p.mallaAdminSistemas, p.Calidad, p.Gerencia], [true, true, true, true, false, true, true, false, false]);
  // Sin ninguno marcado se puede guardar (no es una cuenta de cliente), y no se le prende nada.
  const s = pantalla([cuenta(43, { Inventario: true, mallaEquipoSistemas: true })]); s.sb.openEditModal(43); s.el('mu-malla-sis-equipo').checked = true; await s.sb.saveUserModal();
  const o = s.enviados[0][2].perms; assert.deepEqual([o.ClientesDash, o.cliente_ORLANT, o.Inventario, o.mallaEquipoSistemas], [false, false, true, true]);
});

test('«Puede cargar datos operativos» se ve en todos los roles (menos SUPERVISOR) y no queda marcada al pasar por REPORTES', async () => {
  assert.match(leer('../css/styles.css'), /\.client-perms-section\{[^}]*display:none/, 'por eso cada sección se enciende a mano');
  const { sb, el, enviados } = pantalla([cuenta(45, { ClientesDash: true, cargarDatos: true })]);
  const estado = (rol) => { el('mu-rol').value = rol; sb.onRolChange(); const c = el('mu-cargar-datos'); return [el('mu-cargar-datos-section').style.display, c.checked, c.disabled]; };
  sb.openCreateModal();
  assert.deepEqual(estado('CALIDAD'), ['block', false, false]);
  assert.deepEqual(estado('REPORTES'), ['block', true, true], 'REPORTES siempre carga');
  assert.deepEqual(estado('ASESOR'), ['block', false, false]);
  estado('REPORTES'); assert.equal(estado('SUPERVISOR')[0], 'none', 'el supervisor carga lo de sus clientes, por su propia lista');
  estado('REPORTES'); assert.deepEqual(estado('SISTEMAS'), ['block', false, false]);
  Object.entries({ 'mu-nombre': 'Persona Nueva', 'mu-user': 'persona_nueva', 'mu-pass': PW }).forEach(([k, v]) => { el(k).value = v; }); await sb.saveUserModal();
  assert.deepEqual([enviados[0][0], enviados[0][1], !!enviados[0][2].perms.cargarDatos], ['POST', '/users', false], 'la cuenta nueva no queda cargando');
  // Al editar se ve como está guardada, y se puede quitar.
  sb.openEditModal(45); assert.deepEqual([el('mu-cargar-datos-section').style.display, el('mu-cargar-datos').checked, el('mu-cargar-datos').disabled], ['block', true, false]);
});

test('haber abierto antes una cuenta REPORTES no le quita «cargar datos» a la siguiente', async () => {
  const de = (id, rol, perms) => Object.assign(cuenta(id, perms), { rol });
  for (const rol of ['GERENCIA', 'CALIDAD', 'AUX_ADMIN', 'SISTEMAS']) for (const tiene of [true, false]) {
    const { sb, el, enviados } = pantalla([de(1, 'REPORTES', { cargarDatos: true }), de(45, rol, { ClientesDash: true, cargarDatos: tiene })]), c = el('mu-cargar-datos');
    for (const g of ['client', 'campaign']) el('mu-' + g + '-perm-grid').todo = true; // GERENCIA y CALIDAD no se guardan sin ninguno
    sb.openEditModal(1); assert.deepEqual([c.checked, c.disabled], [true, true], 'REPORTES siempre carga');
    sb.openEditModal(45); assert.deepEqual([c.checked, c.disabled], [tiene, false], rol);
    await sb.saveUserModal(); assert.equal(enviados.length, 1, rol); assert.equal(enviados[0][2].perms.cargarDatos, tiene, rol + ' al guardar');
    sb.openEditModal(1); assert.deepEqual([c.checked, c.disabled], [true, true]);
  }
});

test('Permisos › SISTEMAS: una columna por cliente, de cada persona; otros roles siguen igual', () => {
  const { sb, el } = pantalla([cuenta(45, { ClientesDash: true }), cuenta(43, {})]);
  assert.deepEqual([sb.users[1].perms.cliente_SURA, sb.users[1].perms.ClientesDash], [false, false], 'sin marcar es «no», nunca «sí»');
  const nueva = sb.buildPerms('SISTEMAS', { ORLANT: true, SURA: false }, null);
  assert.deepEqual([nueva.cliente_ORLANT, nueva.cliente_SURA, nueva.cliente_INFONDO, nueva.Calidad], [true, false, false, false], 'al crear, solo los marcados');
  const claves = (rol) => { sb.renderPermTable(rol, ''); return [...new Set((el('perm-tbody').innerHTML.match(/data-uid="45" data-key="[^"]+"/g) || []).map((x) => x.replace(/.*data-key="|"$/g, '')))]; };
  assert.deepEqual(claves('SISTEMAS').filter((k) => k.startsWith('cliente_')), ['cliente_ORLANT', 'cliente_SURA', 'cliente_INFONDO']);
  sb.openRoleDetail('SISTEMAS'); assert.match(el('detail-subtitle').textContent, /salen los clientes que marques/);
  sb.openRoleDetail('CALIDAD'); assert.equal(el('detail-subtitle').textContent, 'Activa o desactiva el acceso a cada módulo del dashboard.');
  assert.deepEqual(['CLIENTES_DASH', 'GERENCIA', 'SISTEMAS', 'CALIDAD', 'INVENTARIO', 'REPORTES', 'SUPERVISOR'].map((r) => [sb.permsConClientes(r), sb.eligeClientes(r)]),
    [[true, true], [false, true], [true, true], [false, false], [false, false], [false, false], [false, false]]);
});
