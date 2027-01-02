// usuarios-dos-administradores-2ene.test.js — 2/1/2027 (punto 55, pedido del usuario). Dos administradores con la misma cuenta abierta: el segundo
// ya no guarda encima del primero. Lo decide el servidor (cuentas-version.js); la pantalla dice quién la cambió y cuándo, deja cargar la versión
// actual y no pierde lo que se había escrito. Todas las cuentas son INVENTADAS.
'use strict';
const { test, before } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const vm = require('node:vm');
const { request, app, db, tokenFor, MASTER_PASSWORD } = require('./helpers');
const { versionCuenta, cambioDesde, cuandoTexto } = require('../cuentas-version');

const H = (t) => ({ Authorization: 'Bearer ' + t });
const PW = 'Clave#Inventada27';
const fila = (id) => db.prepare('SELECT * FROM users WHERE id = ?').get(id);
const perms = (id) => JSON.parse(fila(id).perms);
const eventos = (user) => db.prepare('SELECT accion FROM historial WHERE username = ? ORDER BY id').pluck().all(user);
const cambia = (metodo, ruta, t, cuerpo) => request(app)[metodo]('/api/users/' + ruta).set(H(t)).send(cuerpo);
let maestro, ana, beto, aux, n = 0;

// Una cuenta nueva, como la ve cada administrador en su lista.
async function cuenta(datos = {}) {
  const user = 'dosadm_' + ++n;
  const r = await request(app).post('/api/users').set(H(maestro)).send({ nombre: 'Persona Inventada', user, password: PW, rol: 'CALIDAD', perms: { Calidad: true, campana_ORLANT: true }, ...datos });
  assert.equal(r.status, 201, JSON.stringify(r.body));
  return r.body;
}
const ve = async (id, t) => (await request(app).get('/api/users').set(H(t))).body.find((u) => u.id === id);

before(async () => {
  maestro = await tokenFor('admin', MASTER_PASSWORD);
  await cuenta({ nombre: 'Ana Ejemplo', user: 'dosadm_ana', rol: 'ADMIN', perms: { isAdmin: true } });
  await cuenta({ nombre: 'Beto Ejemplo', user: 'dosadm_beto', rol: 'ADMIN', perms: { isAdmin: true } });
  await cuenta({ nombre: 'Auxiliar Ejemplo', user: 'dosadm_aux', rol: 'AUX_ADMIN', perms: { editarUsuarios: true, gestionPermisos: true, suspenderUsuarios: true, eliminarUsuarios: true, role_CALIDAD: true, campana_ORLANT: true } });
  [ana, beto, aux] = [await tokenFor('dosadm_ana', PW), await tokenFor('dosadm_beto', PW), await tokenFor('dosadm_aux', PW)];
});

// ── El servidor ──
test('el segundo que guarda no pisa al primero: 409, quién la cambió, cuándo y la cuenta como está ahora', async () => {
  const c = await cuenta(), deAna = await ve(c.id, ana), deBeto = await ve(c.id, beto);
  assert.equal(deAna.version, deBeto.version);
  const uno = await cambia('put', c.id, beto, { nombre: deBeto.nombre, user: deBeto.user, rol: 'CALIDAD', perms: { Calidad: true, campana_ORLANT: true, campana_MOBILIZE: true }, version: deBeto.version });
  assert.equal(uno.status, 200, JSON.stringify(uno.body));
  const antes = fila(c.id), dos = await cambia('put', c.id, ana, { nombre: 'Nombre De Ana', user: deAna.user, rol: 'CALIDAD', perms: deAna.perms, version: deAna.version });
  assert.equal(dos.status, 409);
  assert.match(dos.body.error, /^Beto Ejemplo cambió esta cuenta hoy a las? \d{1,2}:\d\d [ap]\. m\. No se guardó nada\.$/);
  assert.deepEqual([dos.body.codigo, dos.body.cambio.por, dos.body.actual.perms.campana_MOBILIZE, dos.body.actual.version], ['CUENTA_CAMBIADA', 'Beto Ejemplo', true, uno.body.version]);
  assert.deepEqual(fila(c.id), antes, 'no cambió ni un dato');
  assert.deepEqual(eventos(c.user), ['CREADO', 'EDITADO'], 'lo que no se guardó no queda en el Historial');
  // Con la versión actual, sí: lo de Beto se conserva y lo de Ana entra.
  const tres = await cambia('put', c.id, ana, { nombre: 'Nombre De Ana', user: deAna.user, rol: 'CALIDAD', perms: dos.body.actual.perms, version: dos.body.actual.version });
  assert.equal(tres.status, 200);
  assert.deepEqual([tres.body.nombre, perms(c.id).campana_MOBILIZE], ['Nombre De Ana', true]);
});

test('los dos a la vez, mientras se cifra la contraseña: guarda uno solo, entero', async () => {
  for (let i = 0; i < 4; i++) {
    const c = await cuenta(), v = c.version;
    const rs = await Promise.all([
      cambia('put', c.id, ana, { nombre: 'Queda Ana', password: PW + 'a', perms: { Calidad: true, campana_ORLANT: true }, version: v }),
      cambia('put', c.id, beto, { nombre: 'Queda Beto', password: PW + 'b', perms: { Calidad: true, campana_MOBILIZE: true }, version: v }),
    ]);
    assert.deepEqual(rs.map((r) => r.status).sort(), [200, 409]);
    const gano = rs[0].status === 200 ? ['Queda Ana', true, undefined, 'a'] : ['Queda Beto', undefined, true, 'b'], p = perms(c.id);
    assert.deepEqual([fila(c.id).nombre, p.campana_ORLANT, p.campana_MOBILIZE], gano.slice(0, 3), 'sin mezclar lo de los dos');
    assert.equal((await request(app).post('/api/auth/login').send({ user: c.user, password: PW + gano[3] })).status, 200);
    assert.equal(fila(c.id).cambiada_por, gano[0] === 'Queda Ana' ? 'Ana Ejemplo' : 'Beto Ejemplo');
  }
});

test('dos cuentas distintas renombradas a la vez al mismo usuario: una se guarda y la otra dice que ya existe', async () => {
  const a = await cuenta(), b = await cuenta();
  const rs = await Promise.all([a, b].map((c, i) => cambia('put', c.id, [ana, beto][i], { user: 'dosadm_mismo', password: PW + 'x', version: c.version })));
  assert.deepEqual(rs.map((r) => r.status).sort(), [200, 409]);
  assert.equal(rs.find((r) => r.status === 409).body.error, 'Ese usuario ya existe');
});

test('permisos, suspender y eliminar siguen la misma regla; dos personas suspendiendo a la vez ya no la vuelven a activar', async () => {
  const c = await cuenta(), v = c.version;
  const s = await Promise.all([ana, beto].map((t) => cambia('put', c.id + '/active', t, { version: v })));
  assert.deepEqual(s.map((r) => r.status).sort(), [200, 409]);
  assert.equal(fila(c.id).active, 0, 'queda suspendida');
  for (const [metodo, ruta, cuerpo] of [['put', '/perms', { perms: { Calidad: false } }], ['put', '/active', {}], ['delete', '', {}]]) {
    const r = await cambia(metodo, c.id + ruta, ana, { ...cuerpo, version: v });
    assert.deepEqual([r.status, r.body.codigo, r.body.actual.active], [409, 'CUENTA_CAMBIADA', false], metodo + ruta);
  }
  assert.deepEqual([perms(c.id).Calidad, fila(c.id).active], [true, 0]);
  // Cada respuesta trae la versión nueva: quien hizo el cambio sigue sin volver a cargar la lista.
  const quien = s[0].status === 200 ? [s[0], ana] : [s[1], beto];
  const p = await cambia('put', c.id + '/perms', quien[1], { perms: { Calidad: true, campana_MOBILIZE: true }, version: quien[0].body.version });
  const act = await cambia('put', c.id + '/active', quien[1], { version: p.body.version });
  assert.deepEqual([p.status, act.status, act.body.active], [200, 200, true]);
  assert.equal((await cambia('delete', String(c.id), quien[1], { version: act.body.version })).status, 200);
  assert.equal((await cambia('put', c.id, ana, { nombre: 'X', version: v })).status, 404, 'ya no existe');
});

test('sin decir qué versión se vio no se guarda nada: una página abierta desde antes de este cambio', async () => {
  const c = await cuenta(), antes = fila(c.id);
  for (const [metodo, ruta, cuerpo] of [['put', '', { nombre: 'X' }], ['put', '', { nombre: 'X', version: '' }], ['put', '/perms', { perms: {} }], ['put', '/active', {}], ['put', '/active', undefined], ['delete', '', undefined]]) {
    const r = await cambia(metodo, c.id + ruta, ana, cuerpo);
    assert.deepEqual([r.status, r.body.codigo, r.body.actual], [428, 'SIN_VERSION', undefined], metodo + ruta);
    assert.match(r.body.error, /^Recarga la página/);
  }
  assert.equal((await cambia('put', c.id, ana, { nombre: 'X', version: 'inventada' })).status, 409);
  assert.equal((await cambia('put', c.id, ana, { version: c.version })).status, 400, 'solo la versión: nada que actualizar');
  assert.deepEqual(fila(c.id), antes);
});

test('una contraseña puesta por otro administrador también avisa; lo que hace la propia persona, no', async () => {
  const c = await cuenta();
  const clave = await cambia('put', c.id + '/password', beto, { password: PW + '2' });
  assert.deepEqual([clave.status, clave.body.cuenta.version === c.version], [200, false]);
  const r = await cambia('put', c.id, ana, { nombre: 'X', version: c.version });
  assert.deepEqual([r.status, r.body.cambio.por, JSON.stringify(r.body).includes('password')], [409, 'Beto Ejemplo', false]);
  // La persona entra y cambia su propia contraseña: no es otro administrador, y guardar el nombre no la pisa.
  const t = (await request(app).post('/api/auth/login').send({ user: c.user, password: PW + '2' })).body.token;
  assert.equal((await request(app).put('/api/auth/password').set(H(t)).send({ currentPassword: PW + '2', newPassword: PW + '3' })).status, 200);
  const ok = await cambia('put', c.id, ana, { nombre: 'Nombre Nuevo', version: clave.body.cuenta.version });
  assert.equal(ok.status, 200, JSON.stringify(ok.body));
  // Ese botón no compara versiones, así que devuelve la cuenta entera: si Beto cambió algo antes, Ana recibe la versión nueva CON lo de Beto.
  const d = await cuenta(); await cambia('put', d.id + '/perms', beto, { perms: { Calidad: true, campana_MOBILIZE: true }, version: d.version });
  const r2 = (await cambia('put', d.id + '/password', ana, { password: PW + '4' })).body.cuenta;
  assert.deepEqual([r2.perms.campana_MOBILIZE, r2.version], [true, versionCuenta(fila(d.id))]);
});

test('guardar sin cambiar nada no le avisa a nadie; un ajuste de la plataforma sí, sin culpar a nadie', async () => {
  const c = await cuenta();
  const igual = await cambia('put', c.id, beto, { nombre: c.nombre, user: c.user, rol: c.rol, perms: { ...c.perms, campana_MOBILIZE: false, Gerencia: false, cargarDatos: false }, version: c.version });
  assert.deepEqual([igual.status, igual.body.version, fila(c.id).cambiada_at], [200, c.version, null]);
  db.prepare('UPDATE users SET perms = ? WHERE id = ?').run(JSON.stringify({ Calidad: true }), c.id); // como lo haría una migración
  const r = await cambia('put', c.id, ana, { nombre: 'X', version: c.version });
  assert.deepEqual([r.status, r.body.cambio, r.body.error], [409, null, 'Esta cuenta cambió desde que la abriste. No se guardó nada.']);
});

test('el módulo del rol: si no está, la pantalla lo muestra encendido, así que apagarlo sí es un cambio', async () => {
  const base = { nombre: 'N', user: 'u', rol: 'CALIDAD', active: 1, asesorCampana: null }, v = (p) => versionCuenta({ ...base, perms: JSON.stringify(p) });
  assert.equal(v({}), v({ Calidad: true })); assert.notEqual(v({}), v({ Calidad: false }));
  assert.equal(v({ Calidad: true, b: false }), v({ Calidad: true })); assert.equal(v({ a_1: true, Calidad: true }), v({ Calidad: true, a_1: true }));
});

test('el permiso se revisa antes: a quien no puede manejar la cuenta no se le muestra nada de ella', async () => {
  const jefe = await cuenta({ rol: 'ADMIN', perms: { isAdmin: true } }), c = await cuenta();
  for (const [metodo, ruta] of [['put', ''], ['put', '/perms'], ['put', '/active'], ['delete', '']]) {
    for (const version of [undefined, 'vieja', jefe.version]) {
      const r = await cambia(metodo, jefe.id + ruta, aux, { nombre: 'X', perms: {}, version });
      assert.deepEqual([r.status, r.body.actual], [403, undefined], metodo + ruta);
    }
  }
  const r = await cambia('put', c.id, aux, { nombre: 'X', version: 'vieja' });
  assert.deepEqual([r.status, 'lastLogin' in r.body.actual], [409, false], 'el último ingreso, solo para el administrador completo');
  const suya = await tokenFor(c.user, PW), pide = async (q, t) => (await request(app).get('/api/users' + q).set(H(t))).body, lista = await pide('', suya);
  assert.ok(lista.length && lista.every((u) => !('version' in u)), 'quien no administra usuarios no la recibe');
  // Una sola cuenta, con las reglas de la lista.
  assert.deepEqual([(await pide('?id=' + c.id, ana)).map((u) => u.id), (await pide('?id=' + jefe.id, suya)).length, (await pide('?id=' + c.id, suya)).map((u) => 'version' in u), (await pide('?id=999999', ana)).length], [[c.id], 0, [false], 0]);
  assert.equal((await pide('?id=1%20OR%201=1', ana)).length, (await pide('', ana)).length);
});

test('quien solo puede suspender o eliminar también trae la versión, y ni así ve los permisos ajenos', async () => {
  const asesora = await cuenta({ rol: 'ASESOR', perms: {}, asesorCampana: 'ORLANT' });
  for (const puede of ['suspenderUsuarios', 'eliminarUsuarios']) {
    const a = await cuenta({ rol: 'AUX_ADMIN', perms: { [puede]: true, role_ASESOR: true, campana_ORLANT: true } }), t = await tokenFor(a.user, PW), suya = await ve(asesora.id, t);
    const campos = ['active', 'asesorCampana', 'id', 'nombre', 'perms', 'rol', 'version'];
    assert.deepEqual([Object.keys(suya).sort(), suya.perms], [campos, {}]);
    await cambia('put', asesora.id + '/password', beto, { password: PW + puede.length });
    const [metodo, ruta] = puede === 'suspenderUsuarios' ? ['put', '/active'] : ['delete', ''], r = await cambia(metodo, asesora.id + ruta, t, { version: suya.version });
    assert.deepEqual([r.status, Object.keys(r.body.actual).sort(), r.body.actual.perms], [409, campos, {}], 'la respuesta trae lo mismo que su lista');
    assert.equal((await cambia(metodo, asesora.id + ruta, t, { version: r.body.actual.version })).status, 200);
  }
});

test('cuándo, en hora de Colombia', () => {
  const ahora = new Date('2027-01-02T20:00:00Z');
  assert.deepEqual(['2027-01-02T15:05:30Z', '2027-01-02T18:20:00Z', '2027-01-02T04:59:00Z', '2027-01-02T05:00:00Z', '2027-01-02T17:00:00Z'].map((x) => cuandoTexto(x, ahora)),
    ['hoy a las 10:05 a. m.', 'hoy a la 1:20 p. m.', 'el 01/01/2027 a las 11:59 p. m.', 'hoy a las 12:00 a. m.', 'hoy a las 12:00 p. m.']);
  assert.equal(cambioDesde({ cambiada_at: null }, 'x.y'), null);
});

// ── La pantalla, con un DOM mínimo ──
const PUB = path.join(__dirname, '..', '..', 'public', 'js'), copia = (x) => JSON.parse(JSON.stringify(x));
function pantalla(usuarios, servidor, alAbrir) {
  const els = {}, casillas = {}, avisos = [], enviados = [], oye = {}; let foco = null;
  const el = (id) => (els[id] = els[id] || { id, value: '', textContent: '', innerHTML: '', checked: false, disabled: false, hidden: false, style: {}, dataset: {}, classList: { c: new Set(), add(x) { this.c.add(x); }, remove(x) { this.c.delete(x); }, toggle() {}, contains(x) { return this.c.has(x); } },
    addEventListener(ev, f) { (oye[id + ' ' + ev] = oye[id + ' ' + ev] || []).push(f); }, focus() { foco = id; }, closest: () => null, setAttribute() {}, querySelector: () => null,
    querySelectorAll() { const out = []; for (const m of els[id].innerHTML.matchAll(/<input type="checkbox" data-(cliente|campana)="([^"]+)" (checked)?/g)) out.push({ dataset: { [m[1]]: m[2] }, checked: casillas[m[1] + '_' + m[2]] ?? !!m[3] }); return out; } });
  const sb = { console, document: { getElementById: el, querySelectorAll: () => [], querySelector: () => null, addEventListener() {} }, setTimeout, clearTimeout, localStorage: { getItem: () => null, setItem() {} },
    esc: (x) => String(x == null ? '' : x).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])),
    apiRequest: async (m, u, b) => { if (m === 'GET') return alAbrir ? alAbrir(u) : [{ version: (sb.users.find((x) => u.endsWith('id=' + x.id)) || {}).version }]; enviados.push([m, u, copia(b)]); return servidor(m, u, copia(b), enviados.length); }, withButtonLoading: (b, t, f) => f() };
  sb.window = sb; sb.addEventListener = () => {}; vm.createContext(sb);
  for (const f of ['registro-clientes', 'constants', 'state', 'perfil-supervisor-logic', 'usuario-regla-logic', 'centro-cargas-logic', 'dashboards-logic', 'ui-core', 'usuarios-version-logic', 'roles-perms', 'users']) vm.runInContext(fs.readFileSync(path.join(PUB, f + '.js'), 'utf8'), sb, { filename: f });
  vm.runInContext('CLIENTES_LIST = ["ORLANT","SURA"]; CAMPANAS_CALIDAD = ["ORLANT","MOBILIZE"]; PASSWORD_MIN = 8; contrasenaMuyLarga = function () { return false; }; currentUser = { rol: "ADMIN", isMasterAdmin: true, perms: { isAdmin: true } }; renderUsers = function () {}; renderRoles = function () {}; updateStats = function () {}; RL.CALIDAD = "CALIDAD"; RL.REPORTES = "REPORTES";', sb);
  sb.showToast = (t, tipo) => avisos.push([t, tipo]); // después de cargar: ui-core.js trae la de verdad
  sb.users = usuarios.map((u) => { sb.ensurePerms(u); return u; });
  const aviso = () => el('mu-aviso').innerHTML.replace(/<li>/g, '\n· ').replace(/<\/p>/g, '\n').replace(/<[^>]+>/g, '').replace(/&quot;/g, '"').trim();
  return { sb, el, casillas, avisos, enviados, aviso, foco: () => foco, escribe: () => oye['modal-user input'].forEach((f) => f({ target: {} })), abierta: () => el('modal-user').classList.c.has('show') };
}
const suya = (mas) => ({ id: 45, nombre: 'Persona Inventada', user: 'persona_inv', rol: 'CALIDAD', active: true, version: 'v1', perms: { Calidad: true, campana_ORLANT: true }, ...mas });
const error = (status, data) => Object.assign(new Error(data.error), { status, data });
const choque = (actual) => error(409, { codigo: 'CUENTA_CAMBIADA', error: 'Beto Ejemplo cambió esta cuenta hoy a las 10:05 a. m. No se guardó nada.', cambio: { por: 'Beto Ejemplo' }, actual });

test('pantalla: dice quién la cambió, qué cambió y qué había escrito; la ventana sigue abierta y nada se pierde', async () => {
  const actual = suya({ version: 'v2', nombre: 'Persona <b>Otra</b>', perms: { Calidad: true, campana_ORLANT: true, cargarDatos: true } });
  const p = pantalla([suya()], (m, u, b) => { if (b.version === 'v1') throw choque(copia(actual)); return { ...copia(actual), ...b, version: 'v3' }; });
  p.sb.openEditModal(45); p.el('mu-user').value = 'usuario_nuevo'; p.el('mu-pass').value = 'Inventada#9'; p.casillas.campana_MOBILIZE = true; p.casillas.campana_ORLANT = false;
  await p.sb.saveUserModal();
  assert.equal(p.enviados[0][2].version, 'v1');
  assert.equal(p.aviso(), ['Beto Ejemplo cambió esta cuenta hoy a las 10:05 a. m. No se guardó nada.', 'Lo que cambió', '', '· Nombre: Persona &lt;b&gt;Otra&lt;/b&gt;', '· Ahora tiene: Puede cargar datos operativosLo que tú escribiste', '', '· Usuario: usuario_nuevo', '· Marcaste: Calidad de MOBILIZE', '· Quitaste: Calidad de ORLANT', '· Contraseña: la que escribiste sigue en su casillaCargar la versión actual'].join('\n'));
  assert.ok(!p.aviso().includes('Inventada#9'), 'la contraseña no se muestra');
  assert.deepEqual([p.abierta(), p.el('mu-aviso').hidden, p.foco(), p.el('mu-user').value, p.el('mu-pass').value], [true, false, 'mu-aviso', 'usuario_nuevo', 'Inventada#9']);
  // Guardar otra vez sin cargar la actual no la pisa: sigue mandando la versión que vio.
  await p.sb.saveUserModal(); assert.equal(p.enviados[1][2].version, 'v1');
  // Cargar la versión actual: los datos de ahora en la ventana, y lo que había escrito sigue a la vista.
  p.casillas.campana_MOBILIZE = undefined; p.casillas.campana_ORLANT = undefined; p.sb.muCargarActual();
  assert.deepEqual([p.el('mu-nombre').value, p.el('mu-user').value, p.el('mu-cargar-datos').checked, p.el('mu-pass').value], ['Persona <b>Otra</b>', 'persona_inv', true, 'Inventada#9']);
  assert.match(p.aviso(), /^Ya ves la cuenta como está ahora\.\nLo que habías escrito\n[^]*Usuario: usuario_nuevo\n· Habías marcado: Calidad de MOBILIZE\n· Habías quitado: Calidad de ORLANT/);
  p.el('mu-user').value = 'usuario_nuevo'; await p.sb.saveUserModal();
  const u = p.enviados[2][2]; assert.deepEqual([u.version, u.user, u.perms.cargarDatos], ['v2', 'usuario_nuevo', true], 'guarda sobre la actual, con lo que hizo la otra persona');
  assert.deepEqual([p.abierta(), p.sb.users[0].version], [false, 'v3']);
  p.sb.openEditModal(45); assert.equal(p.el('mu-aviso').hidden, true, 'la próxima vez abre sin aviso');
});

test('pantalla: al abrir pide la cuenta como está ahora, aunque la lista lleve horas abierta; si ya se escribió algo, no lo borra', async () => {
  const ahora = suya({ version: 'v2', nombre: 'Nombre De Ahora' }), espera = () => new Promise((r) => setTimeout(r, 5)), pedidas = [];
  const abre = async (trae, antes = () => {}) => { const p = pantalla([suya()], () => ({}), async (u) => { if (!u.startsWith('/users')) return []; pedidas.push(u); await espera(); return trae(); }); p.sb.openEditModal(45); antes(p); await espera(); await espera(); await espera(); await espera(); return p; };
  const p = await abre(() => [copia(ahora)]);
  assert.deepEqual([p.el('mu-nombre').value, p.sb.users[0].version, p.el('mu-aviso').hidden, p.avisos], ['Nombre De Ahora', 'v2', true, []]);
  assert.deepEqual(pedidas, ['/users?id=45', '/users?id=45'], 'la segunda ya es la misma y ahí para');
  const q = await abre(() => [copia(ahora)], (x) => { x.el('mu-nombre').value = 'Lo que escribí'; x.escribe(); });
  assert.deepEqual([q.el('mu-nombre').value, q.sb.users[0].version], ['Lo que escribí', 'v1']);
  const r = await abre(() => []); assert.deepEqual([r.aviso(), r.sb.users.length], ['Esa cuenta ya no existe: otra persona la eliminó. No se guardó nada.', 0]);
  const s = await abre(() => { throw new Error('sin conexión'); }); assert.deepEqual([s.el('mu-nombre').value, s.abierta(), s.avisos], ['Persona Inventada', true, []], 'sin conexión queda como estaba');
  const t = await abre(() => [copia(ahora)], (x) => x.sb.closeUserModal()); assert.equal(t.abierta(), false, 'si ya la cerró, no se vuelve a abrir');
});

test('pantalla: si la otra persona la eliminó, lo dice y la quita de la lista; cualquier otro error sigue igual', async () => {
  const p = pantalla([suya()], () => { throw error(404, { error: 'Usuario no encontrado' }); });
  p.sb.openEditModal(45); await p.sb.saveUserModal();
  assert.deepEqual([p.aviso(), p.sb.users.length, p.abierta()], ['Esa cuenta ya no existe: otra persona la eliminó. No se guardó nada.', 0, true]);
  const q = pantalla([suya()], () => { throw error(409, { error: 'Ese usuario ya existe' }); });
  q.sb.openEditModal(45); await q.sb.saveUserModal();
  assert.deepEqual([q.avisos, q.el('mu-aviso').hidden, q.sb.users.length], [[['Ese usuario ya existe', 'error']], true, 1]);
});

test('pantalla: suspender, cambiar la contraseña y eliminar mandan la versión y se quedan con la nueva', async () => {
  let v = 1; const p = pantalla([suya()], (m, u, b) => { if (b.version && b.version !== 'v' + v) throw choque(suya({ version: 'v' + v, active: false })); ++v; return u.endsWith('/password') ? { ok: true, cuenta: suya({ version: 'v' + v, perms: { Calidad: true, cargarDatos: true } }) } : { ok: true, active: false, version: 'v' + v }; });
  p.el('pass-id').value = '45'; p.el('pass-new').value = p.el('pass-confirm').value = 'Inventada#9'; p.el('pass-new').parentNode = p.el('pass-confirm').parentNode = { querySelector: () => ({}) };
  p.sb.limpiarModalPass = () => {}; await p.sb.savePass(); assert.equal(p.sb.users[0].perms.cargarDatos, true, 'con la versión nueva llega también lo que otra persona había cambiado'); await p.sb.toggleActive(45);
  assert.deepEqual(p.enviados.map((e) => [e[1], e[2].version]), [['/users/45/password', undefined], ['/users/45/active', 'v2']]);
  v = 9; await p.sb.toggleActive(45);
  assert.deepEqual([p.avisos.at(-1)[1], p.sb.users[0].active, p.sb.users[0].version], ['error', false, 'v9'], 'no la vuelve a activar: muestra cómo está');
  p.el('delete-id').value = '45'; await p.sb.confirmDelete(); assert.deepEqual([p.enviados.at(-1).slice(0, 2), p.enviados.at(-1)[2].version, p.sb.users.length], [['DELETE', '/users/45'], 'v9', 0]);
});

test('Permisos: dos clics seguidos van en fila y no chocan entre sí; si otra persona la cambió, no se guarda ninguno de los que faltaban', async () => {
  let v = 1, activos = 0, max = 0; const llega = async (m, u, b) => { max = Math.max(max, ++activos); await new Promise((r) => setTimeout(r, 15)); activos--; if (b.version !== 'v' + v) throw choque(suya({ version: 'v' + v, perms: { Calidad: true } })); return { ok: true, version: 'v' + ++v }; };
  const p = pantalla([suya({ rol: 'CLIENTES_DASH', perms: {} })], llega), u = p.sb.users[0], toca = (k) => p.sb.togglePerm({ dataset: { uid: '45', key: k, role: 'CLIENTES_DASH' }, checked: true });
  toca('cliente_ORLANT'); toca('cliente_SURA'); await p.sb.persistPerms(u, 'otro', 'Activado');
  assert.deepEqual([max, p.enviados.map((e) => e[2].version), p.avisos.map((a) => a[1])], [1, ['v1', 'v2', 'v3'], [undefined, undefined, undefined]]);
  v = 7; toca('cliente_ORLANT'); await p.sb.persistPerms(u, 'SURA', 'Activado');
  assert.equal(p.enviados.length, 4, 'tras el choque no manda los que faltaban');
  assert.deepEqual(p.avisos.at(-1), ['Beto Ejemplo cambió esta cuenta hoy a las 10:05 a. m. No se guardó nada. Quedó sin hacer: ORLANT, SURA.', 'error']);
  assert.deepEqual([p.sb.users[0] === u, p.sb.users[0].version], [false, 'v7'], 'la tabla sigue con la cuenta actual');
});

test('el aviso usa el nombre que cada permiso tiene en pantalla y no se alarga con un cambio de rol', () => {
  const L = require('../../public/js/usuarios-version-logic');
  assert.deepEqual(['cliente_SURA', 'role_ASESOR', 'cargar_salida', 'plantilla_3', 'cargarDatos', 'Gerencia', 'otra'].map((k) => L.usuariosPermisoNombre(k, { role_ASESOR: 'ASESOR', cargar_salida: 'Salida', plantilla_3: 'ORLANT — Ventas', Gerencia: 'Módulo GERENCIA' })),
    ['Cliente SURA', 'Maneja el rol ASESOR', 'Cargar Salida', 'Plantilla ORLANT — Ventas', 'Puede cargar datos operativos', 'Módulo GERENCIA', 'otra']);
  const doce = Array.from({ length: 12 }, (_, i) => 'P' + i); assert.equal(L.usuariosLista(doce), doce.slice(0, 8).join(', ') + ' y 4 más'); assert.equal(L.usuariosLista(doce.slice(0, 9)).split(', ').length, 9);
  const d = L.usuariosDiferencias({ nombre: 'A', active: true, perms: { x: false } }, { nombre: 'A', active: false, asesorCampana: 'ORLANT', perms: {} }, {});
  assert.deepEqual([d.campos.map((c) => c.dato + ' ' + c.antes + '>' + c.despues), d.dio, d.quito, d.hay], [['Campaña >ORLANT', 'Estado Activo>Suspendido'], [], [], true]);
  const index = fs.readFileSync(path.join(PUB, '..', 'index.html'), 'utf8');
  assert.ok(index.indexOf('js/usuarios-version-logic.js') > 0 && index.indexOf('js/usuarios-version-logic.js') < index.indexOf('js/users.js'));
  assert.match(index, /id="mu-aviso" role="alert" tabindex="-1" hidden/);
});
