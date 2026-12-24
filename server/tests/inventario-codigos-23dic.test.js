// inventario-codigos-23dic.test.js — 23/12/2026 (pedido del usuario): el código de cada activo del Inventario lo pone el
// servidor, consecutivo, sin repetidos y por rangos (server/inv-codigos.js e inventario-rangos.js). Datos INVENTADOS.
'use strict';
const { test, before, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const bcrypt = require('bcryptjs');
const { request, app, db, tokenFor, MASTER_PASSWORD } = require('./helpers');
const E = require('../inv-estado');
const C = require('../inv-codigos');
const R = require('../../public/gestion-humana/inventario-rangos.js');
const api = require('../../public/gestion-humana/inventario-api.js');
const G = require('../../scripts/gestion-humana/generar-inventario.js');

const H = (t) => ({ Authorization: 'Bearer ' + t });
const PUB = path.join(__dirname, '..', '..', 'public', 'gestion-humana');
const tk = {};
before(async () => {
  tk.admin = await tokenFor('admin', MASTER_PASSWORD);
  for (const [user, rol] of [['cod_sis', 'SISTEMAS'], ['cod_sup', 'SUPERVISOR'], ['cod_gh', 'GESTION_HUMANA']]) {
    db.prepare('INSERT INTO users (nombre, user, rol, active, password_hash, perms, createdAt, debe_cambiar_password) VALUES (?,?,?,1,?,?,?,0)')
      .run('Persona ' + user, user, rol, bcrypt.hashSync('Clave#2026x', 4), '{}', new Date().toISOString());
    tk[rol] = await tokenFor(user, 'Clave#2026x');
  }
});
beforeEach(() => { for (const t of E.TABLAS) db.exec('DELETE FROM ' + t); });

const leer = async () => { const s = (await request(app).get('/api/inv/estado').set(H(tk.SISTEMAS))).body.secciones, o = {}; for (const k in s) o[k] = { v: s[k].version, d: JSON.parse(s[k].valor) }; return o; };
const mandar = (cambios, extra, t) => request(app).put('/api/inv/estado').set(H(t || tk.SISTEMAS)).send(Object.assign({ cambios }, extra));
// Cambia secciones partiendo de lo que hay.
async function poner(nuevo, extra) {
  const hay = await leer(), cambios = {};
  for (const k in nuevo) cambios[k] = { valor: JSON.stringify(nuevo[k]), version: hay[k] ? hay[k].v : 0 };
  return mandar(cambios, extra);
}
const m = (id) => R.marca(id);

test('24/12/2026: las migraciones de las actas y de las operaciones corren solas; «Flamingo» y «Practicantes» no son campañas de SinCo', () => {
  for (const n of ['inv24dic_actas_mayor_v1', 'inv24dic_operaciones_flamingo_practicantes_v1']) assert.ok(db.prepare('SELECT 1 FROM schema_migrations WHERE name = ?').get(n), n);
  for (const [tabla, col] of [['clientes_registro', 'nombre'], ['dashboards_config', 'cliente'], ['users', 'perms']]) assert.equal(db.prepare(`SELECT COUNT(*) c FROM ${tabla} WHERE UPPER(${col}) LIKE '%FLAMINGO%' OR UPPER(${col}) LIKE '%PRACTICANTES%'`).get().c, 0, tabla);
});
// La app arranca de verdad (otro proceso) con una copia de la base de las pruebas en la que esa migración todavía no ha corrido.
test('24/12/2026: si las operaciones no se pudieran agregar, la app arranca igual y la lista queda como estaba', () => {
  const Database = require('better-sqlite3'), os = require('os'), { spawnSync } = require('child_process');
  const carpeta = fs.mkdtempSync(path.join(os.tmpdir(), 'inv-arranque-')), M = 'inv24dic_operaciones_flamingo_practicantes_v1';
  const arrancar = (nombre, antes) => {
    const ruta = path.join(carpeta, nombre + '.db'); fs.writeFileSync(ruta, db.serialize());
    let b = new Database(ruta); b.prepare('DELETE FROM schema_migrations WHERE name = ?').run(M);
    b.prepare("INSERT INTO inv_estado (seccion, valor, version, actualizadoAt) VALUES ('lists', ?, 7, '2026-12-23')").run(JSON.stringify({ operaciones: ['Infondo'], sedes: ['Jerico'] })); if (antes) b.exec(antes); b.close();
    const r = spawnSync(process.execPath, ['-e', "require('./db')"], { cwd: path.join(__dirname, '..'), env: Object.assign({}, process.env, { DB_PATH: ruta }), encoding: 'utf8' });
    assert.equal(r.status, 0, r.stderr);
    b = new Database(ruta); const f = b.prepare("SELECT valor, version FROM inv_estado WHERE seccion = 'lists'").get(), corrio = !!b.prepare('SELECT 1 FROM schema_migrations WHERE name = ?').get(M); b.close();
    return [JSON.parse(f.valor), f.version, corrio];
  };
  try {
    assert.deepEqual(arrancar('bien'), [{ operaciones: ['Infondo', 'Flamingo', 'Practicantes'], sedes: ['Jerico'] }, 8, true]);
    assert.deepEqual(arrancar('falla', "CREATE TRIGGER falla BEFORE UPDATE ON inv_estado BEGIN SELECT RAISE(ABORT, 'prueba'); END"), [{ operaciones: ['Infondo'], sedes: ['Jerico'] }, 7, true]);
  } finally { fs.rmSync(carpeta, { recursive: true, force: true }); }
});
const usar = (desde, hasta, rango) => { const p = db.prepare("INSERT INTO inv_codigos (codigo, rango, seccion, activoId, asignadoAt, hasta) VALUES (?,?,'portatil',?,'2026-12-23','2026-12-23')"); db.transaction(() => { for (let i = desde; i <= hasta; i++) p.run(i, rango, 'viejo' + i); })(); };
const resumen = async () => (await request(app).get('/api/inv/codigos').set(H(tk.SISTEMAS))).body;

test('los rangos son los del pedido, los dos últimos reservados, y cada tipo va al suyo', () => {
  assert.deepEqual(R.RANGOS.map((r) => [r.desde, r.hasta, !!r.reservado]), [[10001, 19999, false], [20001, 29999, false], [30001, 39999, false], [40001, 49999, false], [50001, 59999, false], [60001, 69999, false], [70001, 79999, false], [80001, 89999, true], [90001, 99999, true]]);
  const de = (k, t) => (R.rangoDe(k, t) || {}).desde;
  assert.deepEqual(['portatil', 'torre', 'monitor', 'diadema', 'teclado', 'mouse', 'admin'].map((k) => de(k)), [10001, 20001, 30001, 40001, 40001, 40001, 70001]);
  // Los administrables van por su tipo: los de red, con la telefonía (usuario, 23/12/2026).
  const adm = (t) => R.rangoDe('admin', null, t).desde;
  assert.deepEqual(['Switch', 'Router / Firewall', 'Access Point', ' switch '].map(adm), [50001, 50001, 50001, 50001]);
  assert.deepEqual(['Servidor', 'DVR / NVR', 'UPS', 'Otro', '', undefined].map(adm), Array(6).fill(70001));
  assert.equal(R.rangoDe('portatil', null, 'Switch').desde, 10001, 'solo cuenta en los administrables');
  assert.equal(de('tabc'), undefined, 'un tipo propio sin rango no tiene de dónde');
  assert.equal(de('tabc', [{ key: 'tabc', rango: 'mobiliario' }]), 60001);
  for (const x of ['libre', 'otros', 'no-existe', undefined]) assert.equal(R.rangoDe('tabc', [{ key: 'tabc', rango: x }]), null, 'de los reservados no se asigna');
});

test('el servidor pone el código que sigue, también en el historial, y los periféricos comparten consecutivo', async () => {
  const r = await poner({ portatil: [{ id: 'a', codigo: m('a'), nom: 'equipomed-' + m('a') }, { id: 'b', codigo: m('b') }], diadema: [{ id: 'd', codigodiadema: m('d') }], teclado: [{ id: 't', codigotcd: m('t') }], mouse: [{ id: 'x', codigomouse: m('x') }],
    admin: [{ id: 'ad', tipo: 'Servidor', codigo: m('ad') }, { id: 'sw', tipo: 'Switch', codigo: m('sw') }], tipos: [{ key: 'tcel', label: 'Celulares', one: 'celular', rango: 'telefonia' }], tcel: [{ id: 'c', codigo: m('c') }], log: [{ id: 'l1', codigo: m('a'), detalle: 'Se registró ' + m('a') }] });
  assert.equal(r.status, 200, r.body.error);
  assert.deepEqual(r.body.codigos, { a: '10001', b: '10002', d: '40001', t: '40002', x: '40003', ad: '70001', sw: '50001', c: '50002' }, 'los de red comparten el suyo con la telefonía');
  const g = await leer();
  assert.deepEqual([g.portatil.d[0], g.log.d[0]], [{ id: 'a', codigo: '10001', nom: 'equipomed-10001' }, { id: 'l1', codigo: '10001', detalle: 'Se registró 10001' }]);
  assert.ok(!JSON.stringify(g).includes('Por asignar'));
});

test('dos personas guardan a la vez: dos códigos distintos', async () => {
  await poner({ portatil: [] });
  const uno = { portatil: { valor: JSON.stringify([{ id: 'p1', codigo: m('p1') }]), version: 1 } }, dos = { portatil: { valor: JSON.stringify([{ id: 'p2', codigo: m('p2') }]), version: 1 } };
  const r = await Promise.all([mandar(uno), mandar(dos, {}, tk.admin)]);
  assert.deepEqual(r.map((x) => x.status).sort(), [200, 409], 'la segunda se entera y junta');
  // Con el puente del navegador (junta solo) y en secciones que comparten consecutivo.
  const cliente = (t) => { const a = api.crearAlmacen({ api: async (me, ru, b) => { const x = await request(app)[me.toLowerCase()]('/api' + ru).set(H(t)).send(b); if (x.status !== 200) throw Object.assign(new Error(x.body.error), { status: x.status, data: x.body }); return x.body; }, local: { getItem: () => null, setItem() {} }, yo: 'x', pintar() {}, esperaMs: 0, codigos(c) { a.puestos = Object.assign(a.puestos || {}, c); } }); return a; };
  const A = cliente(tk.SISTEMAS), B = cliente(tk.admin), S = (await request(app).get('/api/inv/estado').set(H(tk.admin))).body.secciones;
  A.cargar(S); B.cargar(S);
  const doc = (al, f) => { const d = JSON.parse(al.getItem(api.LLAVE)); f(d); al.setItem(api.LLAVE, JSON.stringify(d)); };
  doc(A, (d) => { d.portatil.push({ id: 'pa', codigo: m('pa') }); d.mouse = [{ id: 'ma', codigomouse: m('ma') }]; });
  doc(B, (d) => { d.portatil.push({ id: 'pb', codigo: m('pb') }); d.teclado = [{ id: 'tb', codigotcd: m('tb') }]; });
  const z = await Promise.all([A.guardarAhora(), B.guardarAhora()]);
  assert.deepEqual(z.map((x) => [x.ok, x.perdido]), [[true, false], [true, false]]);
  const todos = { ...A.puestos, ...B.puestos };
  assert.equal(new Set(Object.values(todos)).size, 4);
  assert.deepEqual(Object.values(todos).sort(), ['10002', '10003', '40001', '40002']);
  const g = await leer();
  assert.deepEqual(g.portatil.d.map((x) => x.codigo).sort(), ['10001', '10002', '10003']);
});

test('la base no admite el mismo código dos veces, ni dos vigentes para un activo', () => {
  const p = db.prepare("INSERT INTO inv_codigos (codigo, rango, seccion, activoId, asignadoAt) VALUES (?,'torres','torre',?,'x')");
  p.run(20001, 'a');
  assert.throws(() => p.run(20001, 'b'), /UNIQUE/);
  assert.throws(() => p.run(20002, 'a'), /UNIQUE/);
  assert.throws(() => p.run(5, 'c'), /CHECK/);
});

test('primero y último de cada rango; y el rango lleno no guarda nada ni pasa al siguiente', async () => {
  const casos = [['portatil', 'codigo'], ['torre', 'codigo'], ['monitor', 'codigom'], ['mouse', 'codigomouse'], ['tcel', 'codigo'], ['tmob', 'codigo'], ['admin', 'codigo']];
  const tipos = [{ key: 'tcel', label: 'Celulares', rango: 'telefonia' }, { key: 'tmob', label: 'Sillas', rango: 'mobiliario' }];
  assert.equal((await poner({ tipos })).status, 200);
  for (const [sk, k] of casos) {
    const rg = R.rangoDe(sk, tipos);
    assert.equal((await poner({ [sk]: [{ id: sk + '1', [k]: m(sk + '1') }] })).body.codigos[sk + '1'], String(rg.desde));
    usar(rg.desde + 1, rg.hasta - 1, rg.clave);
    const hay = (await leer())[sk].d;
    assert.equal((await poner({ [sk]: hay.concat({ id: sk + '2', [k]: m(sk + '2') }) })).body.codigos[sk + '2'], String(rg.hasta));
    const antes = (await leer())[sk];
    const r = await poner({ [sk]: antes.d.concat({ id: sk + '3', [k]: m(sk + '3') }), log: [{ id: 'no-queda' }] });
    assert.equal(r.status, 422);
    assert.match(r.body.error, /está lleno/);
    const g = await leer();
    assert.deepEqual([g[sk], g.log], [antes, undefined], 'no quedó nada a medias');
    const f = (await resumen()).rangos.find((x) => x.clave === rg.clave);
    assert.deepEqual([f.asignados, f.disponibles, f.siguiente, f.aviso], [9999, 0, null, true]);
  }
});

test('el aviso sale cuando queda menos del 5 %, no antes', async () => {
  usar(10001, 10001 + 9498, 'portatiles'); // 9.499 usados: quedan 500 de 9.999 (5,0005 %)
  const f = async () => (await resumen()).rangos[0];
  assert.deepEqual([(await f()).disponibles, (await f()).aviso], [500, false]);
  usar(19500, 19500, 'portatiles');
  assert.deepEqual([(await f()).disponibles, (await f()).aviso], [499, true]);
  assert.deepEqual((await resumen()).rangos.slice(7).map((r) => [r.reservado, r.siguiente, r.aviso]), [[true, null, false], [true, null, false]]);
});

test('un código usado no vuelve: retirado, eliminado o con todo borrado', async () => {
  await poner({ portatil: [{ id: 'a', codigo: m('a') }, { id: 'b', codigo: m('b') }] });
  await poner({ portatil: [{ id: 'a', codigo: '10001', estado: 'Dado de baja' }] }); // uno retirado y el otro eliminado
  assert.equal((await poner({ portatil: [{ id: 'a', codigo: '10001', estado: 'Dado de baja' }, { id: 'c', codigo: m('c') }] })).body.codigos.c, '10003');
  await poner({ portatil: [] }); // «Borrar todo»
  assert.equal((await poner({ portatil: [{ id: 'd', codigo: m('d') }] })).body.codigos.d, '10004');
  const r = await poner({ portatil: [{ id: 'd', codigo: '10004' }, { id: 'e', codigo: '10002' }] });
  assert.equal(r.status, 422);
  assert.match(r.body.error, /10002 ya se usó/);
});

test('editar no cambia el código, y no se puede escribir uno a mano fuera de su rango ni reservado', async () => {
  await poner({ torre: [{ id: 'a', codigo: m('a'), ram: '8 GB' }] });
  assert.equal((await poner({ torre: [{ id: 'a', codigo: '20001', ram: '16 GB' }] })).status, 200);
  assert.deepEqual((await leer()).torre.d, [{ id: 'a', codigo: '20001', ram: '16 GB' }]);
  assert.equal((await poner({ torre: [{ id: 'a', codigo: m('a') }] })).body.codigos.a, '20001', 'la marca no le da otro');
  const mal = async (x, re) => { const r = await poner({ torre: [{ id: 'a', codigo: '20001' }].concat(x) }); assert.equal(r.status, 422, JSON.stringify(x)); assert.match(r.body.error, re); };
  assert.match((await poner({ torre: [{ id: 'a', codigo: '20005' }] })).body.error, /no se puede cambiar/);
  await mal({ id: 'b', codigo: '10001' }, /no está en el rango/);
  await mal({ id: 'b', codigo: '80001' }, /rango reservado/);
  await mal({ id: 'b', codigo: '90001' }, /rango reservado/);
  await mal({ id: 'b', codigo: '020002' }, /no está en el rango/);
  await mal({ id: 'b', codigo: '' }, /./);
  await mal({ codigo: '20002' }, /identificador/);
  await mal({ id: 'a', codigo: '20001' }, /dos veces/);
  assert.equal((await leer()).torre.d.length, 1);
});

test('cambio de tipo: a otro rango, código nuevo y el anterior anotado; en el mismo rango lo conserva', async () => {
  await poner({ portatil: [{ id: 'a', codigo: m('a') }], mouse: [{ id: 'x', codigomouse: m('x') }] });
  const no = await poner({ portatil: [], torre: [{ id: 'a', codigo: '10001' }] });
  assert.match(no.body.error, /código nuevo/);
  const r = await poner({ portatil: [], torre: [{ id: 'a', codigo: m('a') }], log: [{ id: 'l', codigo: m('a'), detalle: 'Antes: portátil con el código 10001' }] });
  assert.deepEqual([r.status, r.body.codigos], [200, { a: '20001' }]);
  assert.deepEqual(db.prepare("SELECT codigo, hasta IS NULL AS vigente FROM inv_codigos WHERE activoId = 'a' ORDER BY codigo").all(), [{ codigo: 10001, vigente: 0 }, { codigo: 20001, vigente: 1 }]);
  assert.equal((await leer()).log.d[0].codigo, '20001');
  assert.equal((await poner({ mouse: [], teclado: [{ id: 'x', codigotcd: '40001' }] })).status, 200);
  assert.equal(db.prepare("SELECT seccion FROM inv_codigos WHERE activoId = 'x'").get().seccion, 'teclado');
  assert.equal((await poner({ portatil: [{ id: 'b', codigo: m('b') }] })).body.codigos.b, '10002', 'el 10001 no se reutiliza');
  // Una copia de antes del cambio lo devuelve a su código de entonces.
  assert.equal((await poner({ torre: [], portatil: [{ id: 'b', codigo: '10002' }, { id: 'a', codigo: '10001' }] })).status, 200);
  assert.deepEqual(db.prepare("SELECT codigo FROM inv_codigos WHERE activoId = 'a' AND hasta IS NULL").all(), [{ codigo: 10001 }]);
});

test('un tipo propio sin rango no recibe códigos hasta que lo elijan', async () => {
  const r = await poner({ tipos: [{ key: 'tcam', label: 'Cámaras' }], tcam: [{ id: 'c', codigo: m('c') }] });
  assert.equal(r.status, 422);
  assert.match(r.body.error, /todavía no tiene rango/);
  assert.equal((await poner({ tipos: [{ key: 'tcam', label: 'Cámaras', rango: 'telefonia' }], tcam: [{ id: 'c', codigo: m('c') }] })).body.codigos.c, '50001');
  assert.equal((await poner({ tipos: [{ key: 'tcam', label: 'Cámaras', rango: 'libre' }], tcam: [{ id: 'c', codigo: '50001' }, { id: 'c2', codigo: m('c2') }] })).status, 422, 'de un reservado no');
});

test('los que ya existían no se renumeran: conservan su código, aunque no cumpla o esté vacío', async () => {
  const guarda = db.prepare("INSERT INTO inv_estado (seccion, valor, version, actualizadoPor, actualizadoAt) VALUES (?,?,1,'','')");
  const viejos = { portatil: [{ id: 'v1', codigo: '10002' }, { id: 'v2', codigo: 'POR-7' }, { id: 'v3' }], torre: [{ id: 'v4', codigo: '20001' }, { id: 'v5', codigo: '20001' }] };
  for (const k in viejos) guarda.run(k, JSON.stringify(viejos[k]));
  assert.deepEqual(C.anotarExistentes(db, 'x'), { buenos: 1, previos: 4, historial: 0 });
  assert.deepEqual((await leer()).portatil.d, viejos.portatil, 'la migración no toca ningún activo');
  const r = await poner({ portatil: viejos.portatil.map((x) => ({ ...x, ram: '8 GB' })).concat({ id: 'n1', codigo: m('n1') }, { id: 'n2', codigo: m('n2') }), torre: viejos.torre });
  assert.equal(r.status, 200, r.body.error);
  assert.deepEqual((await leer()).portatil.d.map((x) => x.codigo), ['10002', 'POR-7', undefined, '10001', '10003'], 'lo nuevo salta el 10002, que ya está usado');
  assert.match((await poner({ portatil: [{ id: 'v2', codigo: 'POR-8' }] })).body.error, /no se puede cambiar/);
  // El 20001 lo tienen dos: no se le da a un tercero, ni por el formulario ni por Excel.
  assert.equal((await poner({ torre: viejos.torre.concat({ id: 'n3', codigo: m('n3') }) })).body.codigos.n3, '20002');
  for (const modo of ['agregar', 'combinar', 'reemplazar']) assert.match((await revisar([{ n: 0, seccion: 'torre', codigo: '20001' }], modo)).body.piezas[0].motivo, /20001 ya lo tiene otro equipo: Torre \(InConexion\)/, modo);
  assert.equal((await resumen()).rangos[1].asignados, 2, 'el repetido cuenta una vez');
});

test('los de antes que cambian de tipo conservan su código, salvo que esté repetido; una copia los devuelve a como estaban', async () => {
  const guarda = db.prepare("INSERT INTO inv_estado (seccion, valor, version, actualizadoPor, actualizadoAt) VALUES (?,?,1,'','')");
  const viejos = { monitor: [{ id: 'a', codigom: '10001' }, { id: 'b', codigom: 'M-2' }, { id: 'c', codigom: '10009' }], torre: [{ id: 'd', codigo: '10009' }] };
  for (const k in viejos) guarda.run(k, JSON.stringify(viejos[k]));
  assert.deepEqual(C.anotarExistentes(db, 'x'), { buenos: 0, previos: 4, historial: 0 });
  assert.equal((await poner({ portatil: [{ id: 'n', codigo: m('n') }] })).body.codigos.n, '10002', 'el 10001 es de un monitor de antes');
  const n = { id: 'n', codigo: '10002' };
  assert.equal((await poner({ monitor: viejos.monitor.slice(1), portatil: [n, { id: 'a', codigo: '10001' }] })).status, 200, 'ya estaba en ese rango: lo conserva');
  assert.equal(db.prepare('SELECT activoId FROM inv_codigos WHERE codigo = 10001').get().activoId, 'a');
  assert.match((await poner({ monitor: [viejos.monitor[1]], portatil: [n, { id: 'a', codigo: '10001' }, { id: 'c', codigo: '10009' }] })).body.error, /10009 ya se usó/, 'repetido: ese no');
  assert.equal((await poner({ monitor: [viejos.monitor[1]], portatil: [n, { id: 'a', codigo: '10001' }, { id: 'c', codigo: m('c') }] })).body.codigos.c, '10003');
  // El M-2 no es de ningún rango: lo conserva, aunque el navegador le pida uno nuevo.
  assert.equal((await poner({ monitor: [], portatil: [n, { id: 'a', codigo: '10001' }, { id: 'c', codigo: '10003' }, { id: 'b', codigo: m('b') }] })).body.codigos.b, 'M-2');
  // La copia de antes: los tres vuelven a ser monitores, con sus códigos de entonces; y se pueden volver a guardar.
  assert.equal((await poner({ ...viejos, portatil: [n] })).status, 200);
  assert.equal((await poner({ monitor: viejos.monitor.map((x) => ({ ...x, sede: 'Sede inventada' })) })).status, 200);
  assert.deepEqual((await leer()).monitor.d.map((x) => x.codigom), ['10001', 'M-2', '10009']);
  assert.equal((await poner({ portatil: [n, { id: 'z', codigo: m('z') }] })).body.codigos.z, '10004', 'los que soltaron no vuelven');
  // Otra vez a portátil: el 10001 vuelve a ser suyo.
  const z = { id: 'z', codigo: '10004' };
  assert.equal((await poner({ monitor: viejos.monitor.slice(1), portatil: [n, z, { id: 'a', codigo: '10001' }] })).status, 200);
  assert.deepEqual(db.prepare('SELECT seccion, activoId, hasta FROM inv_codigos WHERE codigo = 10001').get(), { seccion: 'portatil', activoId: 'a', hasta: null });
  // El 10009 lo tenían dos: si el otro ya no está, lo puede conservar.
  assert.equal((await poner({ torre: [], monitor: [viejos.monitor[1]], portatil: [n, z, { id: 'a', codigo: '10001' }, { id: 'c', codigo: '10009' }] })).status, 200);
});

test('los códigos de elementos eliminados antes de esta regla tampoco se reutilizan; una copia sí los devuelve, un Excel no', async () => {
  const guarda = db.prepare("INSERT INTO inv_estado (seccion, valor, version, actualizadoPor, actualizadoAt) VALUES (?,?,1,'','')");
  guarda.run('portatil', JSON.stringify([{ id: 'a', codigo: '10002' }]));
  guarda.run('log', JSON.stringify([{ id: 'l1', codigo: '10001', accion: 'Eliminación' }, { id: 'l2', codigo: 'POR-1' }, { id: 'l3', codigo: '10002' }, { id: 'l4', codigo: '20000' }, { id: 'l5', codigo: '10000' }, { id: 'l6', codigo: 30000 }]));
  guarda.run('actas', JSON.stringify([{ id: 'x', items: [{ codigo: '30001', eqCode: '10003' }] }]));
  db.prepare("INSERT INTO inv_respaldo (fecha, usuario, afectados, valor) VALUES ('x','',20,?)").run(JSON.stringify({ v: 2, mouse: [{ id: 'mm', codigomouse: '40001' }] }));
  assert.deepEqual(C.anotarExistentes(db, 'x'), { buenos: 1, previos: 0, historial: 4 }, 'los redondos (10000, 20000…) no son de ningún rango: ni cuentan ni la detienen');
  const a = { id: 'a', codigo: '10002' };
  assert.deepEqual((await poner({ portatil: [a, { id: 'n', codigo: m('n') }], monitor: [{ id: 'o', codigom: m('o') }], teclado: [{ id: 't', codigotcd: m('t') }] })).body.codigos, { n: '10004', o: '30002', t: '40002' });
  assert.match((await revisar([{ n: 0, seccion: 'portatil', codigo: '10001' }])).body.piezas[0].motivo, /ya se usó/);
  const n = { id: 'n', codigo: '10004' }, viejo = { id: 'viejo', codigo: '10001' }, carga = { archivo: 'x.xlsx', modo: 'agregar', filas: 1, cargadas: 1, rechazadas: 0, orden: [] };
  assert.equal((await poner({ portatil: [a, n, viejo] }, { carga })).status, 422);
  assert.equal((await poner({ portatil: [a, n, viejo] })).status, 200, 'al restaurar una copia, vuelve');
  assert.equal((await poner({ portatil: [a, n], torre: [{ id: 'viejo', codigo: m('viejo') }] })).status, 200);
  assert.match((await poner({ portatil: [a, n, { id: 'otro', codigo: '10001' }] })).body.error, /ya se usó/, 'ya tiene dueño: otro no lo toma');
});

// ── «Código anterior a los rangos» y equipos de red (decisión del usuario, 23/12/2026) ──
// Códigos inventados, con la misma forma que los de producción: cuatro cifras, fuera de todos los rangos.
const ANTERIORES = { portatil: [{ id: 'p1', codigo: '7111' }, { id: 'p2', codigo: '7222' }, { id: 'p3', codigo: '10001' }, { id: 'p4', codigo: '13333' }], admin: [{ id: 's1', tipo: 'Servidor', codigo: '5009' }] };
function conAnteriores() {
  const guarda = db.prepare("INSERT INTO inv_estado (seccion, valor, version, actualizadoPor, actualizadoAt) VALUES (?,?,1,'','')");
  for (const k in ANTERIORES) guarda.run(k, JSON.stringify(ANTERIORES[k]));
  assert.deepEqual(C.anotarExistentes(db, 'x'), { buenos: 2, previos: 3, historial: 0 });
}

test('un código anterior a los rangos: no se renumera al editar ni al cambiar el tipo, no cuenta en el consecutivo y es único', async () => {
  conAnteriores();
  const P = ANTERIORES.portatil, s1 = ANTERIORES.admin[0];
  assert.deepEqual(P.concat(s1).map((x) => R.esAnterior(x.tipo ? 'admin' : 'portatil', x)), [true, true, false, false, true]);
  const f = async (k) => (await resumen()).rangos.find((x) => x.clave === k);
  assert.deepEqual([(await f('portatiles')).asignados, (await f('portatiles')).siguiente, (await f('administrables')).asignados, (await f('administrables')).siguiente], [2, '10002', 0, '70001'], 'no cuentan');
  // Editar: con su código, o aunque el navegador pidiera uno nuevo.
  assert.equal((await poner({ portatil: P.map((x) => ({ ...x, ram: '8 GB' })), admin: [{ ...s1, marca: 'X' }] })).status, 200);
  assert.deepEqual((await poner({ portatil: P.map((x) => (x.id === 'p1' ? { ...x, codigo: m('p1') } : x)), admin: [{ ...s1, codigo: m('s1') }] })).body.codigos, { p1: '7111', s1: '5009' });
  assert.match((await poner({ portatil: P.map((x) => (x.id === 'p1' ? { ...x, codigo: '10002' } : x)) })).body.error, /no se puede cambiar/);
  // Cambiar el tipo: otra sección (portátil → torre) y, en los administrables, otro rango (servidor → switch) y de vuelta.
  assert.equal((await poner({ portatil: P.slice(1), torre: [{ id: 'p1', codigo: '7111' }] })).status, 200);
  assert.equal((await poner({ torre: [{ id: 'p1', codigo: '7111', ram: '16 GB' }] })).status, 200, 'y se puede volver a editar');
  assert.equal((await poner({ admin: [{ ...s1, tipo: 'Switch' }] })).status, 200);
  assert.ok(R.esAnterior('torre', { codigo: '7111' }) && R.esAnterior('admin', { tipo: 'Switch', codigo: '5009' }));
  assert.match((await poner({ portatil: P })).body.error, /dos veces/, 'no queda en dos tipos a la vez');
  assert.equal((await poner({ portatil: P, torre: [] })).status, 200, 'y vuelve');
  // Únicos: nadie más los puede tener, por ninguna entrada. Tampoco después de eliminarlos.
  for (const [k, x] of [['portatil', { id: 'otro', codigo: '7111' }], ['torre', { id: 'otro', codigo: '7111' }], ['admin', { id: 'otro', tipo: 'Servidor', codigo: '5009' }]]) assert.equal((await poner({ [k]: (ANTERIORES[k] || []).concat(x) })).status, 422, k);
  assert.match((await revisar([{ n: 0, seccion: 'portatil', codigo: '7111' }])).body.piezas[0].motivo, /no está en el rango/);
  await poner({ portatil: P.slice(1) });
  assert.equal((await poner({ portatil: P.slice(1).concat({ id: 'otro', codigo: '7111' }) })).status, 422);
  assert.equal((await poner({ portatil: P })).status, 200, 'una copia sí se lo devuelve a su dueño');
  assert.equal((await poner({ portatil: P.concat({ id: 'n', codigo: m('n') }) })).body.codigos.n, '10002');
  assert.equal(db.prepare('SELECT COUNT(*) c FROM inv_codigos WHERE codigo < 10001').get().c, 0);
});

test('equipos de red: nuevos en 50001; cambiar el tipo dentro del mismo rango conserva el código, y a otro rango pide uno nuevo', async () => {
  const a = (id, tipo, codigo) => ({ id, tipo, codigo: codigo || m(id) });
  const r = await poner({ admin: [a('sw', 'Switch'), a('sv', 'Servidor'), a('ro', 'Router / Firewall'), a('dv', 'DVR / NVR'), a('ap', 'Access Point'), a('up', 'UPS'), a('ot', 'Otro')] });
  assert.deepEqual(r.body.codigos, { sw: '50001', ro: '50002', ap: '50003', sv: '70001', dv: '70002', up: '70003', ot: '70004' });
  const dejar = (...x) => poner({ admin: x, log: [{ id: 'l' + x.length, codigo: x[0].codigo, detalle: 'codigo: “50001” → “' + x[0].codigo + '”' }] });
  assert.equal((await dejar(a('sw', 'Access Point', '50001'), a('sv', 'UPS', '70001'))).status, 200, 'mismo rango: el mismo código');
  assert.match((await dejar(a('sw', 'Servidor', '50001'), a('sv', 'UPS', '70001'))).body.error, /código nuevo/);
  assert.equal((await leer()).admin.d[0].tipo, 'Access Point', 'no quedó a medias');
  assert.deepEqual((await dejar(a('sw', 'Servidor'), a('sv', 'UPS', '70001'))).body.codigos, { sw: '70005' });
  assert.equal((await leer()).log.d[0].detalle, 'codigo: “50001” → “70005”', 'el anterior queda en el historial');
  assert.deepEqual((await dejar(a('sw', 'Switch'), a('sv', 'UPS', '70001'))).body.codigos, { sw: '50004' }, 'ni a él se le devuelve uno usado');
  assert.deepEqual(db.prepare("SELECT codigo, rango, hasta IS NULL AS vigente FROM inv_codigos WHERE activoId = 'sw' ORDER BY codigo").all(), [{ codigo: 50001, rango: 'telefonia', vigente: 0 }, { codigo: 50004, rango: 'telefonia', vigente: 1 }, { codigo: 70005, rango: 'administrables', vigente: 0 }]);
  assert.match((await poner({ admin: [a('sw', 'Switch', '50004'), a('z', 'Switch', '70009')] })).body.error, /70009 no está en el rango \(Telefonía, impresoras y red: 50001 a 59999\)/);
});

test('restaurar una copia de antes y otra de después, en cualquier orden, devuelve el código que decía cada una', async () => {
  // Dos de antes con un código que sí es de un rango, pero de otro tipo: al llegar a ese tipo queda en firme, y al salir de él piden uno nuevo.
  const A = { monitor: [{ id: 'a', codigom: '10006' }], admin: [{ id: 's', tipo: 'Switch', codigo: '70002' }] }, guarda = db.prepare("INSERT INTO inv_estado (seccion, valor, version, actualizadoPor, actualizadoAt) VALUES (?,?,1,'','')");
  for (const k in A) guarda.run(k, JSON.stringify(A[k]));
  assert.deepEqual(C.anotarExistentes(db, 'x'), { buenos: 0, previos: 2, historial: 0 });
  assert.equal((await poner({ monitor: [], portatil: [{ id: 'a', codigo: '10006' }], admin: [{ id: 's', tipo: 'Servidor', codigo: '70002' }] })).status, 200);
  assert.deepEqual((await poner({ portatil: [], monitor: [{ id: 'a', codigom: m('a') }], admin: [{ id: 's', tipo: 'Switch', codigo: m('s') }] })).body.codigos, { a: '30001', s: '50001' });
  const B = { monitor: [{ id: 'a', codigom: '30001' }], admin: [{ id: 's', tipo: 'Switch', codigo: '50001' }] };
  for (const copia of [A, B, A, B]) { const r = await poner(copia); assert.equal(r.status, 200, r.body.error); }
  assert.deepEqual([(await leer()).monitor.d, (await leer()).admin.d], [B.monitor, B.admin]);
  // Y por Excel tampoco se le cambia el tipo a otro rango.
  assert.match((await revisar([{ n: 0, seccion: 'admin', codigo: '50001', tipo: 'Servidor' }], 'combinar')).body.piezas[0].motivo, /edítalo en la plataforma/);
});

test('Excel con equipos administrables: cada fila toma el rango de su tipo; cambiarle el tipo a otro rango no se hace por Excel', async () => {
  await poner({ admin: [{ id: 'sw', tipo: 'Switch', codigo: m('sw') }, { id: 'sv', tipo: 'Servidor', codigo: m('sv') }] });
  const p = (n, codigo, tipo) => ({ n, seccion: 'admin', codigo, tipo });
  const r = (await revisar([p(0, '', 'Router / Firewall'), p(1, '', 'UPS'), p(2, '50010', 'Switch'), p(3, '70010', 'Switch'), p(4, '50011', 'Servidor'), p(5, ''), p(6, '50001', 'Switch')])).body.piezas;
  assert.deepEqual(r.map((x) => x.codigo || null), ['50002', '70002', '50010', null, null, '70003', null]);
  assert.match(r[3].motivo, /70010 no está en el rango \(Telefonía/); assert.match(r[4].motivo, /50011 no está en el rango \(Equipos Administrables/); assert.match(r[6].motivo, /ya lo tiene otro equipo: Switch \(InConexion\)/);
  const c = (await revisar([p(0, '50001', 'Access Point'), p(1, '70001', 'Switch'), p(2, '70001')].map((x, n) => ({ ...x, n })).slice(0, 2), 'combinar')).body.piezas;
  assert.deepEqual(c[0], { codigo: '50001', id: 'sw' });
  assert.match(c[1].motivo, /edítalo en la plataforma/);
  assert.deepEqual((await revisar([p(0, '70001')], 'combinar')).body.piezas, [{ codigo: '70001', id: 'sv' }], 'si la fila no dice el tipo, queda como estaba');
  assert.equal((await request(app).post('/api/inv/codigos/revisar').set(H(tk.SISTEMAS)).send({ piezas: [{ n: 0, seccion: 'admin', tipo: 5 }], modo: 'agregar' })).status, 400);
  // Un servidor con un código anterior a los rangos: al combinar es él, aunque la fila le cambie el tipo.
  for (const t of E.TABLAS) db.exec('DELETE FROM ' + t);
  conAnteriores();
  assert.deepEqual((await revisar([p(0, '5009', 'Switch'), { n: 1, seccion: 'portatil', codigo: '7111' }], 'combinar')).body.piezas, [{ codigo: '5009', id: 's1' }, { codigo: '7111', id: 'p1' }]);
});

test('la marca de un activo no le sirve a otro: así no se copia un código', async () => {
  assert.equal((await poner({ portatil: [{ id: 'a', codigo: m('a') }] })).body.codigos.a, '10001');
  assert.match((await poner({ portatil: [{ id: 'a', codigo: '10001' }, { id: 'b', codigo: m('a') }] })).body.error, /es de otro activo/);
  assert.equal((await leer()).portatil.d.length, 1);
});

test('un mismo activo no puede quedar en dos tipos a la vez', async () => {
  await poner({ mouse: [{ id: 'x', codigomouse: m('x') }] });
  assert.match((await poner({ teclado: [{ id: 'x', codigotcd: '40001' }] })).body.error, /dos veces/);
  assert.equal((await poner({ mouse: [], teclado: [{ id: 'x', codigotcd: '40001' }] })).status, 200);
  assert.equal((await poner({ teclado: [] })).status, 200);
  assert.equal((await poner({ mouse: [{ id: 'x', codigomouse: '40001' }] })).status, 200, 'si ya no está en el otro, sí');
});

test('al azar (semilla fija): después de cada paso ningún código se repite, se reutiliza ni sale de su rango', () => {
  let z = 20261223; const azar = (n) => { z = (z * 1103515245 + 12345) % 2147483648; return Math.floor((z / 2147483648) * n); }, uno = (l) => l[azar(l.length)];
  const TIPOS = [{ key: 'tcel', label: 'Celulares', rango: 'telefonia' }, { key: 'tsil', label: 'Sillas', rango: 'mobiliario' }], SK = [...Object.keys(R.DE_TIPO), 'tcel', 'tsil'];
  const ADM = ['Servidor', 'Switch', 'DVR / NVR', 'Router / Firewall', 'Access Point', 'UPS', 'Otro'], conTipo = (sk) => (sk === 'admin' ? { tipo: uno(ADM) } : {});
  const guarda = db.prepare("INSERT INTO inv_estado (seccion, valor, version, actualizadoPor, actualizadoAt) VALUES (?,?,1,'','')");
  const viejos = { tipos: TIPOS, portatil: [{ id: 'v1', codigo: '10002' }, { id: 'v2', codigo: '10004' }, { id: 'v3', codigo: '10004' }, { id: 'v4', codigo: 'POR-7' }, { id: 'v5' }], monitor: [{ id: 'v6', codigom: '10006' }, { id: 'v7', codigom: '30002' }], torre: [{ id: 'v8', codigo: '7333' }], admin: [{ id: 'v9', tipo: 'Servidor', codigo: '5009' }, { id: 'v10', tipo: 'Switch', codigo: '70002' }], log: [{ id: 'l', codigo: '20003' }] };
  for (const k in viejos) guarda.run(k, JSON.stringify(viejos[k]));
  C.anotarExistentes(db, 'x');
  const estado = () => { const o = {}; for (const [k, s] of Object.entries(E.leerTodo(db))) o[k] = { v: s.version, d: JSON.parse(s.valor), t: s.valor }; return o; };
  const duenos = new Map([['20003', '?']]), previos = new Map(Object.entries({ v2: '10004', v3: '10004', v4: 'POR-7', v5: '', v6: '10006', v8: '7333', v9: '5009', v10: '70002' })), movidos = new Set(), copias = [], cargasHechas = [], cuenta = {};
  let sig = 0, filasAntes = 0;
  const cods = (D) => SK.flatMap((sk) => ((D[sk] || {}).d || []).map((x) => ({ sk, id: x.id, tipo: x.tipo, c: String(x[R.llave(sk)] || '') })));
  const guardar = (nuevo, extra) => { const H = estado(), cambios = {}; for (const k in nuevo) cambios[k] = { valor: JSON.stringify(nuevo[k]), version: H[k] ? H[k].v : 0 }; return Object.keys(cambios).length ? E.guardar(db, { cambios, ...extra }, 'x') : { status: 200 }; };
  const lista = (H, k) => (H[k] ? JSON.parse(H[k].t) : []);
  for (let paso = 0; paso < 600; paso++) {
    const H = estado(), que = paso % 150 === 149 ? 'borrar' : uno(['nuevo', 'nuevo', 'nuevo', 'nuevo', 'nuevo', 'editar', 'eliminar', 'tipo', 'tipo', 'admTipo', 'excel', 'revertir', 'copia', 'mal']), sk = uno(SK), ls = lista(H, sk), k = R.llave(sk);
    let r = null, rechazo = false;
    if (que === 'nuevo') { const id = 'n' + ++sig; r = guardar({ [sk]: ls.concat({ id, [k]: m(id), ...conTipo(sk) }), log: [{ id: 'l' + sig, codigo: m(id) }].concat(lista(H, 'log')).slice(0, 30) }); }
    if (que === 'editar' && ls.length) { const x = uno(ls); x.nota = 'n' + paso; r = guardar({ [sk]: ls }); }
    if (que === 'eliminar' && ls.length) { const x = uno(ls); r = guardar({ [sk]: ls.filter((y) => y !== x) }); }
    if (que === 'borrar') r = guardar(Object.fromEntries(SK.filter((x) => H[x]).map((x) => [x, []])));
    if (que === 'tipo' && ls.length) { // como lo hace la pantalla (invHacerCambio); a veces pide uno nuevo sin que toque
      const x = (azar(2) && ls.find((y) => previos.has(y.id))) || uno(ls), a = uno(SK.filter((y) => y !== sk)), t = conTipo(a), rg = R.rangoDe(a, TIPOS, t.tipo), c = String(x[k] || ''), rep = cods(H).some((y) => y.id !== x.id && y.c === c);
      const conserva = !rep && (R.enRango(c, rg) || R.esAnterior(sk, x, TIPOS));
      r = guardar({ [sk]: ls.filter((y) => y !== x), [a]: lista(H, a).concat({ id: x.id, [R.llave(a)]: !conserva || !azar(4) ? m(x.id) : c, ...t }) });
      if (conserva) assert.equal(cods(estado()).find((y) => y.id === x.id).c, c, 'conserva el que tenía');
      if (conserva && previos.get(x.id) === c) movidos.add(x.id);
    }
    if (que === 'admTipo') { // como el formulario de los administrables (codigoAdm)
      const L = lista(H, 'admin'), x = uno(L);
      if (x) { const de = R.rangoDe('admin', TIPOS, x.tipo), c = x.codigo, antes = R.esAnterior('admin', x); Object.assign(x, conTipo('admin')); const otro = R.rangoDe('admin', TIPOS, x.tipo) !== de && !antes; if (otro || (antes && !azar(3))) x.codigo = m(x.id); r = guardar({ admin: L }); assert.equal(cods(estado()).find((y) => y.id === x.id).c === c, !otro); }
    }
    if (que === 'excel') {
      const modo = uno(['agregar', 'agregar', 'combinar']), piezas = Array.from({ length: 1 + azar(8) }, (_, n) => ({ n, seccion: sk, ...conTipo(sk) })), rg = R.rangoDe(sk, TIPOS);
      piezas.forEach((p) => Object.assign(p, { codigo: uno(['', '', '', String(rg.desde + azar(40)), String(rg.desde + azar(40)), '85000', 'X-1', ls.length ? String(uno(ls)[k] || '') : '']) }));
      const v = C.revisar(db, piezas, modo), nuevas = [], orden = [], L = ls;
      v.forEach((p, n) => { const t = piezas[n].tipo ? { tipo: piezas[n].tipo } : {}; if (!p.codigo) { assert.ok(p.motivo); return; } if (p.id) { Object.assign(L.find((y) => y.id === p.id), { nota: 'x' + paso, ...t }); return; } const id = 'n' + ++sig; if (p.nuevo) orden.push(id); nuevas.push({ id, [k]: p.nuevo ? m(id) : p.codigo, va: p.codigo, ...t }); });
      const buenas = v.filter((p) => p.codigo).length, va = Object.fromEntries(nuevas.map((x) => [x.id, x.va])); nuevas.forEach((x) => { delete x.va; });
      if (buenas) { r = guardar({ [sk]: L.concat(nuevas) }, { carga: { archivo: 'x', modo, filas: v.length, cargadas: buenas, rechazadas: v.length - buenas, orden } }); assert.equal(r.status, 200, r.error); cargasHechas.push(r.carga); for (const x of cods(estado())) if (va[x.id]) assert.equal(x.c, va[x.id], 'el de la vista previa'); }
    }
    if (que === 'revertir' && cargasHechas.length) { r = E.revertirCarga(db, cargasHechas.pop(), 'x'); assert.ok([200, 409].includes(r.status)); if (r.status === 409) { assert.match(r.error, /No se puede revertir/); rechazo = true; } }
    if (que === 'copia' && copias.length) { const D = uno(copias), nuevo = {}; for (const x of SK) { const t = D[x] ? D[x].t : '[]'; if (t !== (H[x] ? H[x].t : '[]')) nuevo[x] = JSON.parse(t); } r = guardar(nuevo); assert.equal(r.status, 200, 'una copia propia siempre vuelve: ' + r.error); }
    if (que === 'mal') { const otro = uno(cods(H).filter((x) => x.c && x.sk !== sk).concat({ c: '95000' })); r = guardar({ [sk]: ls.concat({ id: 'malo' + paso, [k]: otro.c, ...conTipo(sk) }) }); rechazo = true; assert.equal(r.status, 422, otro.c); }
    if (!r) continue;
    if (!rechazo) assert.equal(r.status, 200, que + ' ' + sk + ': ' + r.error);
    cuenta[que] = (cuenta[que] || 0) + 1;
    const D = estado(), hoy = cods(D), vistos = new Map();
    if (rechazo) assert.deepEqual(D, H, 'un rechazo no deja nada');
    assert.ok(!JSON.stringify(D).includes('Por asignar'));
    for (const x of hoy) {
      const deAntes = previos.get(x.id) === x.c;
      if (deAntes) { if (x.c) assert.ok(!vistos.has(x.c) || previos.has(vistos.get(x.c)), 'el de antes solo se repite con otro de antes'); vistos.set(x.c, x.id); continue; }
      assert.ok(R.enRango(x.c, R.rangoDe(x.sk, TIPOS, x.tipo)), que + ': ' + JSON.stringify(x));
      assert.ok(!vistos.has(x.c), 'repetido ' + x.c); vistos.set(x.c, x.id);
      if (duenos.has(x.c)) assert.equal(duenos.get(x.c), x.id, 'reutilizado ' + x.c); else duenos.set(x.c, x.id);
    }
    const filas = db.prepare('SELECT COUNT(*) c FROM inv_codigos').get().c; assert.ok(filas >= filasAntes, 'nunca se borra un código'); filasAntes = filas;
    if (paso % 25 === 0) copias.push(D);
  }
  assert.ok(Object.keys(cuenta).length === 10 && Object.values(cuenta).every((x) => x >= 4), JSON.stringify(cuenta));
  assert.ok(movidos.size >= 3, 'los de antes también cambiaron de tipo: ' + movidos.size);
  assert.ok(C.resumen(db).every((x) => x.asignados + x.disponibles === 9999));
});

// ── Excel ──
const revisar = (piezas, modo) => request(app).post('/api/inv/codigos/revisar').set(H(tk.SISTEMAS)).send({ piezas, modo: modo || 'agregar' });

test('Excel: vacíos en el orden de las filas, repetidos y fuera de rango rechazados con motivo, y no escribe nada', async () => {
  await poner({ portatil: [{ id: 'a', codigo: m('a') }, { id: 'b', codigo: m('b') }] });
  await poner({ portatil: [{ id: 'a', codigo: '10001' }] }); // el 10002 ya se usó
  const p = (n, seccion, codigo) => ({ n, seccion, codigo });
  const filas = [p(0, 'portatil', ''), p(1, 'portatil', '10003'), p(2, 'portatil', '10001'), p(3, 'portatil', '10002'), p(4, 'portatil', '10050'), p(5, 'portatil', '10050'), p(6, 'portatil', '20001'), p(7, 'portatil', '85000'), p(8, 'portatil', 'POR-1'), p(9, 'portatil', ''),
    p(10, 'mouse', ''), p(11, 'teclado', ''), p(12, 'portatil', ''), p(12, 'mouse', '10')]; // la 12 trae dos elementos y uno está mal
  const antes = db.prepare('SELECT COUNT(*) c FROM inv_codigos').get().c;
  const r = (await revisar(filas)).body.piezas;
  assert.deepEqual(r.map((x) => x.codigo || null), ['10004', '10003', null, null, null, null, null, null, null, '10005', '40001', '40002', null, null]);
  const mot = r.map((x) => x.motivo || '');
  assert.match(mot[2], /ya lo tiene otro equipo: Portátil/); assert.match(mot[3], /ya se usó en un equipo que ya no está/); assert.match(mot[4], /repetido en el archivo/); assert.match(mot[5], /repetido en el archivo/);
  assert.match(mot[6], /no está en el rango/); assert.match(mot[7], /reservado/); assert.match(mot[8], /POR-1 no está/); assert.match(mot[13], /no está en el rango/);
  assert.equal(db.prepare('SELECT COUNT(*) c FROM inv_codigos').get().c, antes);
  assert.deepEqual((await revisar([p(0, 'portatil', '10001')], 'combinar')).body.piezas, [{ codigo: '10001', id: 'a' }], 'al combinar, es ese mismo activo');
  assert.ok((await revisar([p(0, 'torre', '10001')], 'combinar')).body.piezas[0].motivo, 'de otro tipo, no');
  for (const b of [{}, { piezas: [{ n: 0, seccion: 'users' }], modo: 'agregar' }, { piezas: [], modo: 'x' }]) assert.equal((await request(app).post('/api/inv/codigos/revisar').set(H(tk.SISTEMAS)).send(b)).status, 400);
});

test('una carga de 500 filas: 500 = cargadas + rechazadas, y se revierte sin reutilizar los códigos', async () => {
  await poner({ torre: [{ id: 'mia', codigo: m('mia'), ram: '8 GB' }], agentes: [{ id: 'ag', nombre: 'Persona Inventada' }] });
  const filas = Array.from({ length: 500 }, (_, i) => ({ n: i, seccion: 'torre', codigo: i % 100 === 0 ? '10' : '' }));
  const r = (await revisar(filas)).body.piezas, buenas = r.filter((x) => x.codigo);
  assert.deepEqual([buenas.length, r.length - buenas.length], [495, 5]);
  assert.deepEqual([buenas[0].codigo, buenas[494].codigo], ['20002', '20496']);
  // En desorden dentro de la lista: manda el orden de las filas.
  const nuevas = buenas.map((x, i) => ({ id: 'n' + i, codigo: m('n' + i) })), orden = nuevas.map((x) => x.id);
  const g0 = await poner({ torre: [{ id: 'mia', codigo: '20001', ram: '16 GB' }].concat(nuevas.slice().reverse()), log: [{ id: 'l' }] }, { carga: { archivo: 'inventado.xlsx', modo: 'agregar', filas: 500, cargadas: 495, rechazadas: 5, orden } });
  assert.equal(g0.status, 200, g0.body.error);
  assert.deepEqual([g0.body.codigos.n0, g0.body.codigos.n494], ['20002', '20496'], 'los mismos de la vista previa');
  const c = (await resumen()).cargas;
  assert.deepEqual([c.length, c[0].filas, c[0].cargadas, c[0].rechazadas, c[0].archivo, c[0].revertidaAt, 'cambios' in c[0]], [1, 500, 495, 5, 'inventado.xlsx', null, false]);
  const rev = (t, id) => request(app).post(`/api/inv/cargas/${id}/revertir`).set(H(t || tk.SISTEMAS)).send({});
  assert.equal((await rev(null, 999999)).status, 404);
  assert.equal((await rev(null, c[0].id)).status, 200);
  const g = await leer();
  assert.deepEqual(g.torre.d, [{ id: 'mia', codigo: '20001', ram: '8 GB' }], 'lo que cambió vuelve a como estaba');
  assert.equal(g.log.d[0].accion, 'Carga de Excel revertida');
  assert.deepEqual([(await rev(null, c[0].id)).status, !!(await resumen()).cargas[0].revertidaAt], [409, true], 'una sola vez');
  assert.equal((await poner({ torre: g.torre.d.concat({ id: 'z', codigo: m('z') }) })).body.codigos.z, '20497');
});

test('revertir: si después cambiaron algo de la carga no quita nada; lo que llega solo de Gestión humana no cuenta', async () => {
  const carga = { archivo: 'x.xlsx', modo: 'agregar', filas: 2, cargadas: 2, rechazadas: 0, orden: ['a', 'b'] };
  await poner({ mouse: [{ id: 'a', codigomouse: m('a'), agenteId: 'ag', persona: 'P' }, { id: 'b', codigomouse: m('b') }], agentes: [{ id: 'ag', nombre: 'P' }] }, { carga });
  const id = (await resumen()).cargas[0].id, rev = () => request(app).post(`/api/inv/cargas/${id}/revertir`).set(H(tk.admin)).send({});
  await poner({ mouse: [{ id: 'a', codigomouse: '40001', agenteId: 'ag', persona: 'P2', operacion: 'Otra' }, { id: 'b', codigomouse: '40002', estado: 'Malo' }] });
  const r = await rev();
  assert.deepEqual([r.status, /1 elemento.*40002/.test(r.body.error)], [409, true], r.body.error);
  assert.equal((await leer()).mouse.d.length, 2);
  await poner({ mouse: [{ id: 'a', codigomouse: '40001', agenteId: 'ag', persona: 'P2', operacion: 'Otra' }, { id: 'b', codigomouse: '40002' }], agentes: [{ id: 'ag', nombre: 'P2' }] });
  assert.equal((await rev()).status, 200);
  const g = await leer();
  assert.deepEqual([g.mouse.d, g.agentes.d], [[], [{ id: 'ag', nombre: 'P2' }]], 'la persona que cambió después se deja');
});

test('«Reemplazar todo» y «Restaurar» cumplen las mismas reglas y no reinician el consecutivo', async () => {
  await poner({ monitor: [{ id: 'a', codigom: m('a') }, { id: 'b', codigom: m('b') }] });
  const copia = (await leer()).monitor.d;
  const r = await poner({ monitor: [{ id: 'c', codigom: m('c') }] }, { carga: { archivo: 'r.xlsx', modo: 'reemplazar', filas: 1, cargadas: 1, rechazadas: 0, orden: ['c'] } });
  assert.equal(r.body.codigos.c, '30003');
  assert.equal((await poner({ monitor: copia })).status, 200, 'una copia propia vuelve con sus códigos');
  assert.match((await poner({ monitor: copia.concat({ id: 'ajeno', codigom: '0012' }) })).body.error, /no está en el rango/);
  assert.equal((await poner({ monitor: copia.concat({ id: 'z', codigom: m('z') }) })).body.codigos.z, '30004');
});

test('permisos: los de hoy, revisados en el servidor', async () => {
  for (const [t, s] of [[tk.SUPERVISOR, 403], [tk.GESTION_HUMANA, 403]]) {
    assert.equal((await request(app).get('/api/inv/codigos').set(H(t))).status, s);
    assert.equal((await request(app).post('/api/inv/codigos/revisar').set(H(t)).send({ piezas: [], modo: 'agregar' })).status, s);
    assert.equal((await request(app).post('/api/inv/cargas/1/revertir').set(H(t)).send({})).status, s);
  }
  assert.equal((await request(app).get('/api/inv/codigos')).status, 401);
  assert.equal((await request(app).get('/api/inv/codigos').set(H(tk.admin))).status, 200);
  for (const carga of [{}, { modo: 'agregar', filas: 3, cargadas: 1, rechazadas: 1, orden: [] }]) assert.equal((await poner({ torre: [] }, { carga })).status, 400, 'las filas tienen que cuadrar');
});

test('una carga sin red no queda a medias; y si el servidor sí la guardó pero no llegó la respuesta, no se pierde ni se duplica', async () => {
  for (const llego of [false, true]) {
    db.exec('DELETE FROM inv_estado; DELETE FROM inv_codigos; DELETE FROM inv_cargas');
    const avisos = []; let corte = false, pantalla = null;
    const api_ = async (me, ru, b) => {
      if (corte && me === 'PUT' && !llego) throw new Error('Failed to fetch');
      const x = await request(app)[me.toLowerCase()]('/api' + ru).set(H(tk.SISTEMAS)).send(b);
      if (corte && me === 'PUT') throw new Error('Failed to fetch');
      if (x.status !== 200) throw Object.assign(new Error(x.body.error), { status: x.status, data: x.body });
      return x.body;
    };
    const a = api.crearAlmacen({ api: api_, local: { getItem: () => null, setItem() {} }, yo: 'x', pintar: (d) => { pantalla = JSON.parse(d); }, alAviso: (...x) => avisos.push(x), codigos() {}, esperaMs: 60000 });
    a.cargar({});
    a.setItem(api.LLAVE, JSON.stringify({ torre: [{ id: 'antes', codigo: m('antes') }] }));
    assert.equal((await a.guardarAhora()).ok, true);
    corte = true;
    a.setItem(api.LLAVE, JSON.stringify({ torre: [{ id: 'antes', codigo: '20001' }, { id: 'x1', codigo: m('x1') }] }));
    const carga = { archivo: 'a.xlsx', modo: 'agregar', filas: 1, cargadas: 1, rechazadas: 0, orden: ['x1'] };
    assert.deepEqual(await a.guardarAhora(carga), { ok: false, perdido: true, carga: null });
    assert.deepEqual([pantalla.torre, avisos.at(-1)], [[{ id: 'antes', codigo: '20001' }], ['codigo', api.TEXTOS.carga]]);
    assert.equal(a.hayPendientes(), false, 'no se reintenta sola');
    corte = false;
    a.setItem(api.LLAVE, JSON.stringify({ torre: [{ id: 'antes', codigo: '20001', sede: 'Otra' }] }));
    assert.equal((await a.guardarAhora()).ok, true);
    assert.deepEqual((await leer()).torre.d.map((x) => x.id + x.codigo + (x.sede || '')), llego ? ['antes20001Otra', 'x120002'] : ['antes20001Otra'], llego ? 'la que sí llegó sigue' : 'no quedó nada');
    assert.equal(db.prepare('SELECT COUNT(*) c FROM inv_cargas').get().c, llego ? 1 : 0, 'y se puede revertir');
  }
});

test('una carga que el servidor rechaza sin guardar nada: dice por qué; si no se sabe si llegó, pide mirar antes de repetirla', async () => {
  for (const [status, texto] of [[413, api.TEXTOS.cargaNo + 'Muy grande.'], [502, api.TEXTOS.carga]]) {
    const avisos = [], a = api.crearAlmacen({ api: async () => { throw Object.assign(new Error('Muy grande.'), { status }); }, local: { getItem: () => null, setItem() {} }, yo: 'x', pintar() {}, alAviso: (...x) => avisos.push(x), esperaMs: 60000 });
    a.cargar({});
    a.setItem(api.LLAVE, JSON.stringify({ torre: [{ id: 'n', codigo: m('n') }] }));
    assert.deepEqual(await a.guardarAhora({ archivo: 'a.xlsx', modo: 'agregar', filas: 1, cargadas: 1, rechazadas: 0, orden: ['n'] }), { ok: false, perdido: true, carga: null });
    assert.deepEqual(avisos.at(-1), ['codigo', texto]);
  }
  // Un cambio de antes que no se pudo guardar no se lleva por delante: la carga ni empieza (se guarda primero, sin carga).
  const cod = fs.readFileSync(path.join(__dirname, '..', '..', 'public', 'gestion-humana', 'inventario-codigos.js'), 'utf8');
  assert.equal(cod.split('if (!await alDia()) return;').length, 3, 'al cargar y al revertir');
});

test('en la pantalla: si el servidor no acepta el código, se ve el motivo y vuelve lo que hay en SinCo', async () => {
  const avisos = [], pintado = [];
  const a = api.crearAlmacen({ api: async (me) => { if (me === 'PUT') throw Object.assign(new Error('El rango está lleno.'), { status: 422, data: {} }); return { secciones: { torre: { valor: '[{"id":"s"}]', version: 3 } } }; }, local: { getItem: () => null, setItem() {} }, yo: 'x', pintar: (d) => pintado.push(JSON.parse(d)), alAviso: (...x) => avisos.push(x), esperaMs: 0 });
  a.cargar({});
  a.setItem(api.LLAVE, JSON.stringify({ torre: [{ id: 'n', codigo: m('n') }] }));
  assert.deepEqual(await a.guardarAhora(), { ok: false, perdido: true, carga: null });
  assert.deepEqual([pintado[0].torre, avisos[0][0], avisos[0][1]], [[{ id: 's' }], 'codigo', api.TEXTOS.codigo + 'El rango está lleno.']);
  assert.equal(a.hayPendientes(), false);
});

// ── Lo generado ──
test('el generador: cada cambio está una sola vez en lo que se sirve, y ya no se escribe ni se repite un código', () => {
  const lee = (f) => fs.readFileSync(path.join(PUB, f), 'utf8').replace(/\r\n/g, '\n'), js = lee('inventario-app.js'), html = lee('inventario.html');
  for (const [antes, despues] of G.CODIGOS) {
    if (despues) assert.equal(js.split(despues).length - 1, 1, despues.slice(0, 70));
    if (!despues.includes(antes)) assert.ok(!js.includes(antes), antes.slice(0, 70));
  }
  assert.ok(js.includes(G.EXCEL[2]));
  // El código y el serial de cada tipo, en Libres, Asignados, En reparación y Malos.
  const ini = js.indexOf('const cval='), cval = new Function('S', 'isEq', 'tipoL', 'eqName', 'itemComp', 'cap', 'realV', js.slice(ini, js.indexOf('\nfunction comboRows', ini)) + '\nreturn cval;')(
    Object.fromEntries(['torre', 'monitor', 'teclado', 'mouse', 'diadema'].map((k) => [k, { key: R.llave(k) }])), () => true, String, () => '', null, String, (v) => !!v);
  for (const [sk, ser] of [['torre', 'serialt'], ['monitor', 'serialm'], ['teclado', 'serialtcd'], ['mouse', 'serialmouse'], ['diadema', 'serialdiadema']]) {
    const x = { sk, r: { [R.llave(sk)]: 'C-' + sk, [ser]: 'S-' + sk } };
    assert.deepEqual([cval(x, 'codigo'), cval(x, 'serial')], ['C-' + sk, 'S-' + sk]);
  }
  assert.ok(html.includes(G.GUIONES) && lee('inventario.css').includes(G.CSS_CODIGOS.trim()));
  assert.ok(!js.includes('Ya existe un ${esc(s.one)} con el código'));
  assert.match(lee('inventario-api.js'), /'inventario-app\.js', 'inventario-gh\.js', 'inventario-codigos\.js'/);
  assert.ok(!/\son[a-z]+=["'`]/.test(lee('inventario-codigos.js')), 'sin manejadores en línea (CSP)');
});
