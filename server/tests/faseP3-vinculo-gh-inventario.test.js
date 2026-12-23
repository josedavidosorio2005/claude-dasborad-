// faseP3-vinculo-gh-inventario.test.js — P3 de docs/plan-gh-sistemas-desde-cero.md (07/12/2026): el vínculo entre
// Talento humano y el Inventario de Edwin, por el servidor, con lo mínimo y en solo lectura. Lo principal: el aviso del
// retiro, que siempre decía «sin elementos pendientes en Sistemas». Corre el código real de Edwin con datos SINTÉTICOS.
'use strict';
const { test, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const bcrypt = require('bcryptjs');
const { request, app, db, tokenFor, MASTER_PASSWORD } = require('./helpers');
const V = require('../inv-vinculo');
const inv = require('../../public/gestion-humana/inventario-api.js');
const th = require('../../public/gestion-humana/talento-humano-api.js');

const RANGOS = require('../../public/gestion-humana/inventario-rangos.js');
const H = (t) => ({ Authorization: 'Bearer ' + t });
const K = 'inconexion_gh_empleados_v1';
const PUB = path.join(__dirname, '..', '..', 'public', 'gestion-humana');
const TH = fs.readFileSync(path.join(PUB, 'talento-humano-app.js'), 'utf8');
const IGH = fs.readFileSync(path.join(PUB, 'inventario-gh.js'), 'utf8');
const tramo = (s, a, b) => { const i = s.indexOf(a), j = s.indexOf(b, i); assert.ok(i >= 0 && j > i, 'no encontré ' + a); return s.slice(i, j); };
const dia = (n) => { const d = new Date(new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Bogota' }).format(new Date()) + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };

const tk = {};
function crear(user, rol) {
  db.prepare(`INSERT INTO users (nombre, user, rol, active, password_hash, perms, createdAt, debe_cambiar_password) VALUES (?,?,?,1,?,?,?,0)`)
    .run('Persona ' + user, user, rol, bcrypt.hashSync('Clave#2026x', 4), '{}', new Date().toISOString());
  return tokenFor(user, 'Clave#2026x');
}
before(async () => {
  delete process.env.GH_ROL_ACTIVO;
  tk.admin = await tokenFor('admin', MASTER_PASSWORD);
  for (const r of ['SISTEMAS', 'GESTION_HUMANA', 'GERENCIA', 'AUX_ADMIN', 'SUPERVISOR', 'ASESOR']) tk[r] = await crear('p3_' + r.toLowerCase(), r);
});
after(() => { delete process.env.GH_ROL_ACTIVO; });
beforeEach(() => { db.exec('DELETE FROM inv_estado; DELETE FROM inv_codigos_previos; DELETE FROM gh_estado;'); });

const gh = (clave, valor) => { const f = db.prepare('SELECT version FROM gh_estado WHERE clave = ?').get(clave); return request(app).put('/api/gh/estado/' + clave).set(H(tk.admin)).send({ valor: JSON.stringify(valor), version: f ? f.version : 0 }).expect(200); };
// Los elementos de estas pruebas llevan códigos de antes de los rangos (23/12/2026): quedan anotados como existentes.
const previos = (o) => { for (const sk of RANGOS.seccionesDe(o)) for (const r of o[sk] || []) db.prepare('INSERT OR IGNORE INTO inv_codigos_previos VALUES (?,?,?)').run(sk, r.id, r[RANGOS.llave(sk)] || ''); };
const guardarInv = (o) => { previos(o); return request(app).put('/api/inv/estado').set(H(tk.admin)).send({ copia: true, cambios: Object.fromEntries(Object.entries(o).map(([k, v]) => [k, { valor: JSON.stringify(v), version: 0 }])) }).expect(200); }; // como una copia: ya vienen entregados
const deInventario = async (t) => (await request(app).get('/api/inv/estado').set(H(t || tk.SISTEMAS)).expect(200)).body.gh;
const deTH = async () => (await request(app).get('/api/gh/inventario').set(H(tk.admin)).expect(200)).body.inventario;

// Una ficha como las de Talento humano, con todo lo que NO debe salir de Gestión humana.
const SECRETOS = { salario: 'SECRETO-salario', eps: 'SECRETO-eps', arl: 'SECRETO', afp: 'SECRETO', emNombre: 'SECRETO-contacto', emTel: 'SECRETO', correo: 'SECRETO@x.y', direccion: 'SECRETO', fNac: 'SECRETO', motivoRetiro: 'SECRETO', obsRetiro: 'SECRETO', recontratable: 'SECRETO', log: [{ detalle: 'SECRETO' }], adjRetiro: [{ name: 'SECRETO.pdf' }] };
const ficha = (id, x) => Object.assign({ id, nombre: 'Persona ' + id, numId: '1.000.' + id, centro: 'Campaña Inventada', cargo: 'Agente', sede: 'Medellin', estado: 'Activo', celular: '300-' + id }, SECRETOS, x);

// ── Inventario ← Gestión humana ──
test('Inventario ← Gestión humana: solo lo que su código usa; nada privado', async () => {
  await gh(K, [ficha('e1'), ficha('e2', { estado: 'Retirado', fRetiro: '2026-12-01' })]);
  await gh(K + '_vac', [{ id: 'v1', empId: 'e1', tipo: 'Disfrute', fIni: dia(0), fFin: dia(5), obs: 'SECRETO', valor: 'SECRETO' }]);
  await gh(K + '_nov', [{ id: 'n1', empId: 'e1', tipo: 'SECRETO-incapacidad', dx: 'SECRETO-diagnóstico', fIni: dia(0), fFin: dia(2), adj: [{ name: 'SECRETO' }] }]);
  await gh(K + '_aus', [{ id: 'a1', cedula: 'SECRETO' }]);
  const r = await request(app).get('/api/inv/estado').set(H(tk.SISTEMAS)).expect(200);
  assert.ok(!JSON.stringify(r.body).includes('SECRETO'));
  assert.equal(r.headers['cache-control'], 'no-store');
  assert.deepEqual(r.body.gh, {
    rev: 3,
    empleados: [
      { id: 'e1', nombre: 'Persona e1', numId: '1.000.e1', centro: 'Campaña Inventada', cargo: 'Agente', sede: 'Medellin', estado: 'Activo', celular: '300-e1' },
      { id: 'e2', nombre: 'Persona e2', numId: '1.000.e2', centro: 'Campaña Inventada', cargo: 'Agente', sede: 'Medellin', estado: 'Retirado', fRetiro: '2026-12-01' },
    ],
    vac: [{ empId: 'e1', tipo: 'Disfrute', fIni: dia(0), fFin: dia(5) }],
    nov: [{ empId: 'e1', fIni: dia(0), fFin: dia(2) }],
  });
});

test('Inventario ← Gestión humana: sin ausencias pasadas, anuladas, pagadas en dinero ni de quien ya se fue', async () => {
  await gh(K, [ficha('e1'), ficha('e2', { estado: 'Retirado', fRetiro: dia(-1) })]);
  const v = (x) => Object.assign({ empId: 'e1', tipo: 'Disfrute', fIni: dia(-3), fFin: dia(0) }, x);
  await gh(K + '_vac', [v(), v({ fFin: dia(-1) }), v({ anulada: true }), v({ tipo: 'Compensadas en dinero' }), v({ empId: 'e2' }), v({ empId: 'nadie' }), v({ fIni: '' }), v({ fIni: dia(3), fFin: '' }), null, 5]);
  await gh(K + '_nov', [v({ fFin: dia(-1) }), v({ anulada: 1 })]);
  const g = await deInventario();
  assert.deepEqual(g.vac.map((x) => [x.fIni, x.fFin]), [[dia(-3), dia(0)], [dia(3), '']]);
  assert.deepEqual(g.nov, []);
});

test('Inventario ← Gestión humana: un dato dañado no tumba el Inventario, y los códigos siempre sirven', async () => {
  await gh(K, [null, 'x', {}, { id: '', nombre: 'Sin código' }, { id: 'raro"><b>', nombre: { x: 1 }, numId: 5 }, ficha('e1')]);
  await gh(K + '_vac', { no: 'es una lista' });
  await gh(K + '_nov', [{ empId: 'raro"><b>', fIni: dia(0), fFin: dia(1) }]);
  const g = await deInventario();
  assert.deepEqual(g.empleados.map((e) => [e.nombre, e.numId]), [['', '5'], ['Persona e1', '1.000.e1']]);
  const raro = g.empleados[0].id;
  assert.match(raro, /^x[0-9a-f]{24}$/);
  assert.equal(g.nov[0].empId, raro, 'sus novedades siguen siendo suyas');
  inv.revisarCopia({ agentes: [{ id: 'gh-' + raro, ghId: raro }] }); // el servidor lo acepta al guardar
  assert.deepEqual(g.vac, []);
});

test('Inventario: se entera de lo nuevo de Gestión humana sin pedir todo cada vez', async () => {
  await guardarInv({ torre: [{ id: 't1' }] });
  const con = (rev) => request(app).get('/api/inv/estado?rev=' + rev).set(H(tk.SISTEMAS));
  assert.deepEqual((await con('1.0')).body, { igual: true });
  await gh(K, [ficha('e1')]);
  assert.equal((await con('1.0')).body.gh.empleados.length, 1);
  assert.deepEqual((await con('1.1')).body, { igual: true });
  await gh(K + '_cfg', { x: 1 }); // lo que el Inventario no usa no cuenta
  assert.deepEqual((await con('1.1')).body, { igual: true });
  // Y el adaptador lo pide así, y lo entrega con las llaves de siempre.
  const pedidos = [];
  let respuesta = { igual: true };
  const s = inv.crearAlmacen({ api: (m, r) => { pedidos.push(r); return Promise.resolve(respuesta); }, pintar() {} });
  assert.equal(s.getItem(K), null);
  s.cargar({ torre: { valor: '[]', version: 4 } }, { rev: 7, empleados: [{ id: 'e1' }], vac: [], nov: [] });
  assert.deepEqual([s.getItem(K), s.getItem(K + '_vac'), s.getItem(K + '_nov'), s.getItem(K + '_aus')], ['[{"id":"e1"}]', '[]', '[]', null]);
  s.setItem(K, '[]');
  assert.equal(s.getItem(K), '[{"id":"e1"}]', 'el Inventario no escribe en Gestión humana');
  respuesta = { secciones: {}, gh: { rev: 8, empleados: [{ id: 'e1', estado: 'Retirado' }], vac: [], nov: [] } };
  await s.revisar();
  assert.deepEqual(pedidos, ['/inv/estado?rev=4.7']);
  assert.equal(JSON.parse(s.getItem(K))[0].estado, 'Retirado');
});

test('Inventario, con el código de Edwin: sabe quién se retiró, quién está ausente y quién se va a ausentar', async () => {
  await gh(K, [ficha('1', { estado: 'Retirado', fRetiro: '2026-12-01' }), ficha('2'), ficha('3'), ficha('4'), ficha('5')]);
  await gh(K + '_vac', [{ empId: '2', tipo: 'Disfrute', fIni: dia(-1), fFin: dia(4) }, { empId: '4', tipo: 'Disfrute', fIni: dia(3), fFin: dia(9) }]);
  await gh(K + '_nov', [{ empId: '3', tipo: 'Incapacidad', fIni: dia(-1), fFin: dia(4) }]);
  const s = inv.crearAlmacen({ api() {} });
  s.cargar({}, await deInventario());
  const norm = (x) => String(x).toLowerCase().trim();
  const ctx = { INV_STORE: s, norm, window: {} };
  vm.createContext(ctx);
  vm.runInContext(tramo(IGH, "const GHK='", '// --- buscador del formulario').replace('window.GH=', 'var GH=window.GH='), ctx);
  const GH = ctx.window.GH, de = (n) => GH.deAgente({ cedula: '1000' + n, nombre: 'x' });
  assert.equal(GH.activos().length, 4);
  assert.deepEqual([GH.estadoHoy(de(1)).t, GH.estadoHoy(de(2)).t, GH.estadoHoy(de(3)).t, GH.estadoHoy(de(5))], ['retiro', 'vac', 'nov', null]);
  assert.match(GH.estadoHoy(de(1)).txt, /01\/12\/2026/);
  assert.match(GH.estadoHoy(de(3)).txt, /^Ausente hasta/, 'sin decir que es una incapacidad');
  assert.match(GH.proxima(de(4), 7).txt, /^Sale a vacaciones/);
});

test('Inventario: si 2 personas abren a la vez, el agente que sale de Gestión humana no queda repetido', async () => {
  await gh(K, [ficha('e1'), ficha('e2', { estado: 'Retirado' })]);
  const s = inv.crearAlmacen({ api() {} });
  s.cargar({}, await deInventario());
  const abrir = (hora) => {
    const ctx = { GH: { todos: () => JSON.parse(s.getItem(K)) }, DB: { agentes: [] }, ced_: (c) => String(c || '').replace(/[^0-9A-Za-z]/g, ''), cleanCed: (c) => c, nowLocal: () => hora, equiposDe: () => [], save() {}, uid: () => { throw new Error('al azar no'); } };
    vm.createContext(ctx);
    vm.runInContext(tramo(IGH, 'function syncGH(){', 'window.syncGH=syncGH') + 'syncGH();', ctx);
    return JSON.stringify(ctx.DB.agentes);
  };
  const ana = abrir('2026-12-07T10:00'), luis = abrir('2026-12-07T10:01');
  assert.deepEqual(JSON.parse(ana).map((a) => [a.id, a.ghId, a.cedula]), [['gh-e1', 'e1', '1000e1']], 'el retirado sin equipos no entra');
  assert.equal(JSON.parse(inv.unir('[]', luis, ana)).length, 1);
});

// ── Gestión humana ← Inventario ──
test('Gestión humana ← Inventario: permisos como Talento humano', async () => {
  const pide = (t) => request(app).get('/api/gh/inventario').set(H(t));
  assert.equal((await request(app).get('/api/gh/inventario')).status, 401);
  assert.equal((await pide(tk.admin)).status, 200);
  for (const r of ['SISTEMAS', 'GESTION_HUMANA', 'GERENCIA', 'AUX_ADMIN', 'SUPERVISOR', 'ASESOR']) assert.equal((await pide(tk[r])).status, 403, r);
  process.env.GH_ROL_ACTIVO = '1';
  const r = await pide(tk.GESTION_HUMANA);
  assert.deepEqual([r.status, r.body, r.headers['cache-control']], [200, { inventario: { agentes: [] } }, 'no-store']);
  assert.equal((await pide(tk.SISTEMAS)).status, 403);
  assert.equal((await request(app).get('/api/inv/estado').set(H(tk.GESTION_HUMANA))).status, 403, 'Gestión humana no entra al Inventario completo');
  delete process.env.GH_ROL_ACTIVO;
});

const ELEMENTOS = {
  agentes: [{ id: 'ag1', nombre: 'Persona e1', cedula: '1000e1', telefono: 'SECRETO', notas: 'SECRETO' }, { id: 'ag2', nombre: 'Persona e2', cedula: '1000e2' }],
  torre: [{ id: 't1', codigo: 'T-01', agenteId: 'ag1', serial: 'SECRETO', valor: 'SECRETO', observaciones: 'SECRETO', persona: 'Persona e1' }, { id: 't2', codigo: 'T-02' }, { id: 't3', codigo: 'T-03', agenteId: 'ya-no-existe' }],
  monitor: [{ id: 'm1', codigom: 'M-01', agenteId: 'ag1' }, { id: 'm2', codigom: 'M-02', agenteId: 'ag1', equipoId: 't1' }],
  diadema: [{ id: 'd1', codigodiadema: 'D-01', agenteId: 'ag1' }],
  mouse: [{ id: 'x1', serial: 'SECRETO', agenteId: 'ag1' }],
  tipos: [{ key: 'tabc1234', label: 'Celulares', one: 'celular' }, { key: 'tzzz9999', label: 'Torre', one: 'torre' }, { key: 'log', label: 'Malo', one: 'malo' }],
  tabc1234: [{ id: 'c1', codigo: 'CEL-01', agenteId: 'ag1' }],
  tzzz9999: [{ id: 'z1', codigo: 'Z-01', agenteId: 'ag1' }],
  asig: [{ id: 'as1', agenteId: 'ag1', obs: 'SECRETO' }],
  firmas: [{ id: 'f1', agenteId: 'ag1', fileId: 'SECRETO' }],
  actas: [{ id: 'ac1', agenteId: 'ag1', obs: 'SECRETO' }],
  log: [{ id: 'l1', agenteId: 'ag1', detalle: 'SECRETO' }],
  admin: [{ id: 'ad1', agenteId: 'ag1', clave: 'SECRETO' }],
};

test('Gestión humana ← Inventario: qué tiene cada agente, solo tipo y código', async () => {
  await guardarInv(ELEMENTOS);
  const i = await deTH();
  assert.ok(!JSON.stringify(i).includes('SECRETO'));
  assert.deepEqual(i, {
    agentes: [{ id: 'ag1', cedula: '1000e1', nombre: 'Persona e1' }, { id: 'ag2', cedula: '1000e2', nombre: 'Persona e2' }],
    torre: [{ agenteId: 'ag1', codigo: 'T-01' }],
    monitor: [{ agenteId: 'ag1', codigo: 'M-01' }],
    diadema: [{ agenteId: 'ag1', codigo: 'D-01' }],
    mouse: [{ agenteId: 'ag1', codigo: '' }],
    celular: [{ agenteId: 'ag1', codigo: 'CEL-01' }], // un tipo propio, con su nombre
    tzzz9999: [{ agenteId: 'ag1', codigo: 'Z-01' }], // su nombre ya es de otro: no lo pisa
  });
});

// Su código de verdad: equiposSistemas y el aviso después de registrar el retiro.
function avisoDeRetiro(inventario, e) {
  const almacen = th.ghCrearAlmacen({ api: () => Promise.reject(new Error('no')), local: { getItem: () => JSON.stringify(ELEMENTOS) } });
  almacen.ponerInventario(inventario);
  let caja = null;
  const ctx = { GH_STORE: almacen, esc: (x) => String(x), confirmBox: (titulo, html, boton) => { caja = { titulo, html, boton }; } };
  vm.createContext(ctx);
  vm.runInContext(tramo(TH, 'function equiposSistemas(e){', 'let RET=null;') + '\nalertaPendientesSistemas(e0,{})'.replace('e0', JSON.stringify(e)), ctx);
  return caja;
}

test('el error del retiro: la persona con equipos ya NO sale «sin elementos pendientes en Sistemas»', async () => {
  // Lo que pasaba: el Inventario nunca estaba en el navegador de Gestión humana.
  assert.equal(avisoDeRetiro(null, ficha('e1')).titulo, '✓ Sin elementos pendientes en Sistemas');
  await guardarInv(ELEMENTOS);
  const a = avisoDeRetiro(await deTH(), ficha('e1'));
  assert.equal(a.titulo, '⚠ Elementos pendientes por devolver a Sistemas');
  assert.match(a.html, /aún tiene <b>6 elemento\(s\)<\/b>/);
  for (const t of ['Torre</b> · T-01', 'Monitor</b> · M-01', 'Diadema</b> · D-01', 'Mouse</b>', 'Celular</b> · CEL-01']) assert.ok(a.html.includes(t), t);
  assert.equal(a.boton, '📋 Copiar recordatorio');
  // Quien de verdad no tiene nada, y quien no está en el Inventario.
  assert.equal(avisoDeRetiro(await deTH(), ficha('e2')).titulo, '✓ Sin elementos pendientes en Sistemas');
  assert.equal(avisoDeRetiro(await deTH(), ficha('e9')).titulo, '✓ Sin elementos pendientes en Sistemas');
});

test('el retiro, completo: Gestión humana lo registra y Sistemas ve la alerta', async () => {
  await gh(K, [ficha('e1'), ficha('e2')]);
  await guardarInv(ELEMENTOS);
  assert.equal(avisoDeRetiro(await deTH(), ficha('e1')).titulo, '⚠ Elementos pendientes por devolver a Sistemas');
  await gh(K, [ficha('e1', { estado: 'Retirado', fRetiro: dia(0) }), ficha('e2')]);
  const e = (await deInventario()).empleados.find((x) => x.id === 'e1');
  assert.deepEqual([e.estado, e.fRetiro, e.celular], ['Retirado', dia(0), undefined]);
});

test('Talento humano: lee el Inventario justo antes del retiro; si no puede, no lo abre (para no decir algo falso)', async () => {
  const pasos = [];
  const abrir = th.ghRetirarConInventario(function (...a) { pasos.push(['abre', ...a]); }, () => { pasos.push(['lee']); return Promise.resolve(); }, (t) => pasos.push(['avisa', t]));
  await Promise.all([abrir('e1', true, false), abrir('e1', true, false)]); // doble clic
  assert.deepEqual(pasos, [['lee'], ['abre', 'e1', true, false]]);
  pasos.length = 0;
  let falla = true;
  const otra = th.ghRetirarConInventario(() => pasos.push('abre'), () => (falla ? Promise.reject(new Error('sin red')) : Promise.resolve()), (t) => pasos.push(t));
  await otra('e1');
  assert.deepEqual(pasos, [th.GH_TEXTOS.inventario]);
  falla = false;
  await otra('e1');
  assert.equal(pasos.at(-1), 'abre', 'después sí');
});

test('Talento humano: no escribe en el Inventario, y ya no lo busca en el navegador', () => {
  const local = { v: {}, getItem: (k) => local.v[k] || null, setItem: (k, x) => { local.v[k] = x; }, removeItem: (k) => { delete local.v[k]; } };
  local.v[th.GH_INVENTARIO] = 'viejo';
  const a = th.ghCrearAlmacen({ api: () => { throw new Error('no debe guardar'); }, local, esperaMs: 0 });
  assert.equal(a.getItem(th.GH_INVENTARIO), null);
  a.ponerInventario({ agentes: [] });
  a.setItem(th.GH_INVENTARIO, '{"x":1}'); a.removeItem(th.GH_INVENTARIO);
  assert.equal(a.getItem(th.GH_INVENTARIO), '{"agentes":[]}');
  assert.equal(local.v[th.GH_INVENTARIO], 'viejo');
  assert.equal(a.hayPendientes(), false);
  assert.equal(th.GH_INVENTARIO, inv.LLAVE, 'la misma llave en los dos módulos');
  assert.ok(TH.includes("GH_STORE.getItem('" + th.GH_INVENTARIO + "')"), 'su función la lee de ahí');
  assert.deepEqual(V.CLAVES_GH, [K, K + '_vac', K + '_nov']);
});

test('Talento humano: al abrir lee los dos; sin el Inventario abre igual', async () => {
  const src = fs.readFileSync(path.join(PUB, 'talento-humano-api.js'), 'utf8');
  const abrir = async (responde) => {
    const cargados = [], rutas = [];
    const win = { localStorage: { getItem: () => null }, toast() {}, retirar() {}, parent: { document: { getElementById: () => null }, apiRequest: (m, r) => { rutas.push(r); return responde(r); } } };
    vm.runInNewContext(src, { window: win, document: { getElementById: () => null, createElement: () => ({}), body: { appendChild: (x) => cargados.push(x) } }, location: { search: '' }, setTimeout, clearTimeout });
    await new Promise((r) => setTimeout(r, 5));
    const antes = win.retirar;
    if (cargados[0]) cargados[0].onload();
    return { rutas, app: cargados.map((x) => x.src), envuelto: win.retirar !== antes, inventario: win.GH_STORE && win.GH_STORE.getItem(th.GH_INVENTARIO) };
  };
  const bien = await abrir((r) => Promise.resolve(r === '/gh/inventario' ? { inventario: { agentes: [] } } : { claves: {} }));
  assert.deepEqual(bien, { rutas: ['/gh/estado', '/gh/inventario'], app: ['talento-humano-app.js'], envuelto: true, inventario: '{"agentes":[]}' });
  const sin = await abrir((r) => (r === '/gh/inventario' ? Promise.reject(new Error('x')) : Promise.resolve({ claves: {} })));
  assert.deepEqual([sin.app, sin.envuelto, sin.inventario], [['talento-humano-app.js'], true, null]);
  const nada = await abrir(() => Promise.reject(Object.assign(new Error('x'), { status: 403 })));
  assert.deepEqual(nada.app, []);
});
