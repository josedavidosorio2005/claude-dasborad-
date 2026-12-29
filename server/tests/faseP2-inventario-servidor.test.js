// faseP2-inventario-servidor.test.js — P2 de docs/plan-gh-sistemas-desde-cero.md (07/12/2026): el Inventario de Edwin
// guarda en el servidor (/api/inv/estado) por secciones con versión, dos personas a la vez sin pisarse, una copia antes
// de un cambio grande, bitácora sin contenido y las actas firmadas en S3 privado. Datos SINTÉTICOS y S3 FALSO.
'use strict';
const { test, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const bcrypt = require('bcryptjs');
const { request, app, db, tokenFor, MASTER_PASSWORD } = require('./helpers');
const E = require('../inv-estado');
const AR = require('../inv-archivos');
const api = require('../../public/gestion-humana/inventario-api.js');

const H = (t) => ({ Authorization: 'Bearer ' + t });
const PUB = path.join(__dirname, '..', '..', 'public');
const tk = {};
function crear(user, rol) {
  db.prepare(`INSERT INTO users (nombre, user, rol, active, password_hash, perms, createdAt, debe_cambiar_password) VALUES (?,?,?,1,?,?,?,0)`)
    .run('Persona ' + user, user, rol, bcrypt.hashSync('Clave#2026x', 4), '{}', new Date().toISOString());
  return tokenFor(user, 'Clave#2026x');
}
const guardado = new Map();
const llamadas = [];
let s3Falla = false;
const s3Falso = { send: async (cmd) => {
  const n = cmd.constructor.name, i = cmd.input;
  if (s3Falla) throw Object.assign(new Error('secreto interno'), { name: 'AccessDenied' });
  llamadas.push({ n, i });
  if (n === 'PutObjectCommand') { guardado.set(i.Key, i.Body); return {}; }
  if (n === 'GetObjectCommand') { const b = guardado.get(i.Key); return { Body: { transformToByteArray: async () => new Uint8Array(b) } }; }
  throw new Error('comando inesperado: ' + n);
} };
before(async () => {
  delete process.env.ACTAS_S3_BUCKET;
  app.locals.invS3Cliente = s3Falso;
  tk.admin = await tokenFor('admin', MASTER_PASSWORD);
  tk.sis = await crear('p2_sis', 'SISTEMAS');
  for (const r of ['GESTION_HUMANA', 'GERENCIA', 'AUX_ADMIN', 'SUPERVISOR', 'CALIDAD', 'REPORTES', 'ASESOR']) tk[r] = await crear('p2_' + r.toLowerCase(), r);
});
after(() => { delete app.locals.invS3Cliente; delete process.env.ACTAS_S3_BUCKET; });
beforeEach(() => { for (const t of E.TABLAS) db.exec('DELETE FROM ' + t); llamadas.length = 0; s3Falla = false; });

const leer = (t) => request(app).get('/api/inv/estado').set(H(t));
const poner = (t, cambios) => request(app).put('/api/inv/estado').set(H(t)).send({ cambios });
const sec = (valor, version) => ({ valor: typeof valor === 'string' ? valor : JSON.stringify(valor), version: version || 0 });
const torres = (n, extra) => Array.from({ length: n }, (_, i) => Object.assign({ id: 'tor' + i, codigo: String(20001 + i), serial: 'INVENTADO-' + i }, extra));

// ── El servidor ──
test('permisos: el administrador y SISTEMAS; nadie más', async () => {
  for (const t of [tk.admin, tk.sis]) assert.equal((await leer(t)).status, 200);
  for (const r of ['GESTION_HUMANA', 'GERENCIA', 'AUX_ADMIN', 'SUPERVISOR', 'CALIDAD', 'REPORTES', 'ASESOR']) {
    assert.equal((await leer(tk[r])).status, 403, r);
    assert.equal((await poner(tk[r], { torre: sec([]) })).status, 403, r);
    assert.equal((await request(app).post('/api/inv/archivos').set(H(tk[r])).send({ id: 'f1' })).status, 403, r);
    assert.equal((await request(app).get('/api/inv/archivos/f1').set(H(tk[r]))).status, 403, r);
    assert.equal((await request(app).delete('/api/inv/archivos/f1').set(H(tk[r]))).status, 403, r);
  }
  for (const ruta of ['bitacora', 'respaldos', 'respaldos/1']) {
    assert.equal((await request(app).get('/api/inv/' + ruta).set(H(tk.sis))).status, 403, ruta + ': solo el administrador');
    assert.equal((await request(app).get('/api/inv/' + ruta)).status, 401);
  }
  assert.equal((await request(app).get('/api/inv/estado')).status, 401);
  assert.equal((await request(app).put('/api/inv/estado').send({ cambios: { torre: sec([]) } })).status, 401);
});

test('guardar: varias secciones a la vez, cada una con su versión, y sin caché', async () => {
  const vacio = await leer(tk.sis);
  assert.deepEqual(vacio.body, { secciones: {}, gh: { rev: 0, empleados: [], vac: [], nov: [] }, yo: 'p2_sis', actasActivas: false, descargarActa: true });
  assert.equal(vacio.headers['cache-control'], 'no-store');
  let r = await poner(tk.sis, { torre: sec(torres(2)), log: sec([{ id: 'l1' }]), lists: sec({ sedes: ['Medellin'] }) });
  assert.deepEqual([r.status, r.body], [200, { versiones: { torre: 1, log: 1, lists: 1 } }]);
  r = await poner(tk.admin, { torre: sec(torres(3), 1), tabc1234: sec([]) });
  assert.deepEqual([r.status, r.body], [200, { versiones: { torre: 2, tabc1234: 1 } }]);
  const g = await leer(tk.sis);
  assert.deepEqual(Object.keys(g.body.secciones).sort(), ['lists', 'log', 'tabc1234', 'torre']);
  assert.equal(JSON.parse(g.body.secciones.torre.valor).length, 3);
  // Si nadie ha guardado, no manda todo otra vez.
  assert.deepEqual((await request(app).get('/api/inv/estado?rev=5.0').set(H(tk.sis))).body, { igual: true });
  assert.ok((await request(app).get('/api/inv/estado?rev=4.0').set(H(tk.sis))).body.secciones);
});

test('guardar: si otra persona guardó antes UNA sección, 409 con lo que hay y no se guarda NADA', async () => {
  await poner(tk.admin, { torre: sec(torres(1)), asig: sec([]) });
  await poner(tk.admin, { torre: sec(torres(5), 1) });
  const r = await poner(tk.sis, { torre: sec(torres(9), 1), asig: sec([{ id: 'a1' }], 1), actas: sec([{ id: 'ac1' }]) });
  assert.equal(r.status, 409);
  assert.deepEqual(Object.keys(r.body.secciones), ['torre'], 'solo la que chocó');
  assert.equal(r.body.secciones.torre.version, 2);
  assert.equal(JSON.parse(r.body.secciones.torre.valor).length, 5);
  const g = (await leer(tk.sis)).body.secciones;
  assert.deepEqual([JSON.parse(g.torre.valor).length, g.asig.valor, g.actas], [5, '[]', undefined]);
  // Una sección que todavía no existe: versión 0; con otra, choca con «vacía».
  assert.deepEqual((await poner(tk.sis, { mouse: sec([], 4) })).body.secciones, { mouse: { valor: '[]', version: 0 } });
});

test('guardar: solo las secciones del Inventario, con su forma, su tamaño y códigos internos válidos', async () => {
  const malos = [undefined, [], {}, { gh_estado: sec([]) }, { inconexion_gh_empleados_v1: sec([]) }, { user: sec([]) }, { v: sec([]) }, { __proto__x: sec([]) }, { Torre: sec([]) },
    { torre: { valor: '[]' } }, { torre: { valor: '[]', version: -1 } }, { torre: { valor: '[]', version: 1.5 } }, { torre: { valor: [], version: 0 } }, { torre: null },
    { torre: sec('{no es json') }, { torre: sec('{}') }, { lists: sec('[]') }, { torre: sec('"x"') }, { torre: sec('null') },
    { torre: sec([{ id: 'x"><img src=x onerror=1>' }]) }, { tipos: sec([{ key: 'tabc', icon: '<b>' }]) }, { lists: sec({ '<b>': [] }) }];
  for (const c of malos) assert.equal((await poner(tk.admin, c)).status, 400, JSON.stringify(c));
  assert.equal((await request(app).put('/api/inv/estado').set(H(tk.admin)).send({ cambios: JSON.parse('{"__proto__":{"valor":"[]","version":0}}') })).status, 400);
  // Los textos que escriben las personas sí pueden traer cualquier cosa: la app los pinta con esc().
  assert.equal((await poner(tk.admin, { torre: sec([{ id: 't1', codigo: '20001', serial: '<b>"x"</b>', persona: "O'Hara & Cía" }]) })).status, 200);
  assert.equal((await poner(tk.admin, { log: sec([{ id: 'l1', detalle: 'x'.repeat(E.MAX_BYTES) }]) })).status, 413);
  assert.deepEqual(Object.keys((await leer(tk.admin)).body.secciones), ['torre']);
});

test('antes de un cambio grande queda una copia, con la forma de la copia .json de Edwin, y el Historial lo dice', async () => {
  await poner(tk.admin, { torre: sec(torres(30)), agentes: sec([{ id: 'ag1', nombre: 'Persona Inventada' }]) });
  await poner(tk.sis, { torre: sec(torres(30).map((t, i) => (i < 5 ? Object.assign(t, { estado: 'Malo' }) : t)).concat({ id: 'nueva', codigo: '20031' }), 1) });
  assert.deepEqual((await request(app).get('/api/inv/respaldos').set(H(tk.admin))).body, [], 'el trabajo de todos los días no');
  const r = await poner(tk.sis, { torre: sec([], 2), agentes: sec([], 1) }); // «Borrar todo»
  assert.deepEqual(r.body, { versiones: { torre: 3, agentes: 2 } });
  const lista = (await request(app).get('/api/inv/respaldos').set(H(tk.admin))).body;
  assert.equal(lista.length, 1);
  assert.equal(lista[0].afectados, 32);
  const copia = (await request(app).get('/api/inv/respaldos/' + lista[0].id).set(H(tk.admin))).body;
  assert.deepEqual([copia.v, copia.torre.length, copia.agentes[0].nombre], [2, 31, 'Persona Inventada']);
  api.revisarCopia(copia); // se puede volver a cargar con «Restaurar copia»
  for (const x of ['999', '0', 'x', '1;']) assert.equal((await request(app).get('/api/inv/respaldos/' + x).set(H(tk.admin))).status, 404, x);
  const h = db.prepare("SELECT actor, detalle FROM historial WHERE accion = 'INVENTARIO_CAMBIO_GRANDE' ORDER BY ts DESC").get();
  assert.match(h.actor, /p2_sis/);
  assert.match(h.detalle, /^32 registros/);
});

test('bitácora: quién, cuándo y cuántos registros — nunca el contenido', async () => {
  await poner(tk.sis, { torre: sec(torres(2)) });
  await poner(tk.sis, { torre: sec(torres(1), 1), lists: sec({ sedes: ['Sede Inventada'] }) });
  const b = (await request(app).get('/api/inv/bitacora').set(H(tk.admin))).body;
  assert.deepEqual(b.map((x) => x.secciones), [{ torre: { version: 2, antes: 2, ahora: 1 }, lists: { version: 1, antes: 0, ahora: 1 } }, { torre: { version: 1, antes: 0, ahora: 2 } }]);
  assert.match(b[0].usuario, /p2_sis/);
  assert.ok(b[0].bytes > 0 && b[0].fecha);
  assert.ok(!/INVENTADO|Inventada/.test(JSON.stringify(b)));
});

test('guardar en el Inventario no vacía la caché de los tableros ni toca las tablas del inventario de antes', async () => {
  const n = () => db.prepare('SELECT n FROM datos_version').get().n;
  const cuenta = () => ['activos', 'activos_agentes', 'activos_actas', 'gh_estado'].map((t) => db.prepare('SELECT COUNT(*) c FROM ' + t).get().c);
  const antes = [n(), cuenta()];
  assert.equal((await poner(tk.sis, { torre: sec(torres(2)) })).status, 200);
  assert.deepEqual([n(), cuenta()], antes);
  assert.deepEqual(db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name LIKE 'inv\\_%' ESCAPE '\\' ORDER BY 1").all().map((x) => x.name).filter((x) => !/^inventario/.test(x)), [...E.TABLAS].sort());
});

// ── Las actas firmadas ──
const PDF = Buffer.concat([Buffer.from('%PDF-1.4\n'), Buffer.alloc(300, 32), Buffer.from('\n%%EOF')]);
const subir = (t, b) => request(app).post('/api/inv/archivos').set(H(t)).send(b);
const bajar = (id) => request(app).get('/api/inv/archivos/' + id).set(H(tk.sis));
const acta = (id, x) => Object.assign({ id, nombre: 'Acta Persona Inventada.pdf', base64: PDF.toString('base64') }, x);

test('actas firmadas: apagado sin el bucket; encendido va a S3 privado, cifrado, bajo actas/ y sin el nombre del archivo', async () => {
  assert.equal((await subir(tk.sis, acta('f1'))).status, 503);
  assert.equal(llamadas.length, 0);
  process.env.ACTAS_S3_BUCKET = 'bucket-de-prueba';
  assert.equal((await leer(tk.sis)).body.actasActivas, true);
  const r = await subir(tk.sis, acta('f1'));
  assert.deepEqual([r.status, r.body.id, r.body.name, r.body.size], [201, 'f1', 'Acta Persona Inventada.pdf', PDF.length]);
  const p = llamadas[0].i;
  assert.deepEqual([p.Bucket, p.ServerSideEncryption, p.ContentType], ['bucket-de-prueba', 'AES256', 'application/pdf']);
  assert.match(p.Key, /^actas\/inventario\/f1-\d+\.pdf$/, 'bajo actas/: lo único que deja el permiso del servidor');
  const g = await bajar('f1');
  assert.deepEqual([g.status, g.body.name, Buffer.from(g.body.base64, 'base64').equals(PDF)], [200, 'Acta Persona Inventada.pdf', true]);
  // Al «Restaurar copia» se sube otra vez: la que ya está no se repite; la borrada revive.
  assert.equal((await subir(tk.sis, acta('f1'))).status, 200);
  assert.equal(llamadas.filter((l) => l.n === 'PutObjectCommand').length, 1);
  assert.deepEqual((await request(app).delete('/api/inv/archivos/f1').set(H(tk.sis))).body, { borrado: true });
  assert.deepEqual((await request(app).delete('/api/inv/archivos/f1').set(H(tk.sis))).body, { borrado: false });
  assert.equal((await bajar('f1')).status, 404);
  assert.equal((await subir(tk.sis, acta('f1'))).status, 201);
  assert.equal((await bajar('f1')).status, 200);
  const b = (await request(app).get('/api/inv/bitacora').set(H(tk.admin))).body;
  assert.deepEqual(b.map((x) => Object.keys(x.secciones)[0]), ['acta:subida', 'acta:borrada', 'acta:subida']);
  assert.ok(!JSON.stringify(b).includes('Inventada.pdf'));
});

test('actas firmadas: solo PDF de verdad, hasta 8 MB, y un error de S3 no cuenta nada interno', async () => {
  process.env.ACTAS_S3_BUCKET = 'bucket-de-prueba';
  for (const x of [{ base64: Buffer.from('<html><script>1</script>').toString('base64') }, { base64: '' }, { base64: 'no base64!' }, { base64: 5 }, { id: '../x' }, { id: '' }, { id: 5 }]) {
    assert.equal((await subir(tk.sis, acta('f9', x))).status, 400, JSON.stringify(x).slice(0, 60));
  }
  const grande = Buffer.concat([PDF, Buffer.alloc(AR.MAX_BYTES)]);
  assert.equal((await subir(tk.sis, acta('f9', { base64: grande.toString('base64') }))).status, 413);
  assert.equal((await subir(tk.sis, acta('f10', { base64: Buffer.concat([PDF, Buffer.alloc(AR.MAX_BYTES - PDF.length)]).toString('base64') }))).status, 201, 'justo 8 MB');
  assert.equal((await bajar('..%2Fx')).status, 400);
  s3Falla = true;
  const r = await subir(tk.sis, acta('f11'));
  assert.deepEqual([r.status, r.body], [502, { error: 'No se pudo guardar el acta firmada. Intenta de nuevo.' }]);
  assert.equal(db.prepare("SELECT COUNT(*) c FROM inv_archivos WHERE id = 'f11'").get().c, 0);
  assert.equal((await bajar('f10')).status, 502);
});

// ── Dos personas a la vez ──
const J = JSON.stringify;
const u = (b, m, s) => { const r = api.unir(J(b), J(m), J(s)); return r === null ? null : JSON.parse(r); };
const A = { id: 'a', x: 1 }, B = { id: 'b', x: 1 }, A2 = { id: 'a', x: 2 }, B2 = { id: 'b', x: 2 }, N = { id: 'n' }, O = { id: 'o' };

test('unir: lo de cada persona queda; si las dos cambiaron lo mismo, no se adivina', () => {
  assert.deepEqual(u([A, B], [A2, B], [A, B2]), [A2, B2], 'cada una cambió un registro');
  assert.deepEqual(u([A], [N, A], [O, A]), [N, O, A], 'las dos agregaron al inicio (historial, actas)');
  assert.deepEqual(u([A], [A, N], [A, O]), [A, O, N], 'las dos agregaron al final (elementos)');
  assert.deepEqual(u([], [N], [O]), [N, O]);
  assert.deepEqual(u([A, B], [B], [A, B, O]), [B, O], 'una quitó y la otra agregó');
  assert.deepEqual(u([A, B], [A], [B]), [], 'cada una quitó uno');
  assert.deepEqual(u([A, B], [B], [B]), [B], 'las dos quitaron el mismo');
  assert.deepEqual(u([A], [A2], [A2]), [A2], 'el mismo cambio');
  assert.equal(u([A], [A2], [{ id: 'a', x: 3 }]), null, 'las dos cambiaron el mismo registro');
  assert.equal(u([A], [], [A2]), null, 'una quitó el que la otra cambió');
  assert.equal(u([A], [A2], []), null, 'y al revés');
  assert.deepEqual(u([{ key: 'tx', l: 1 }], [{ key: 'tx', l: 2 }], [{ key: 'tx', l: 1 }, { key: 'ty' }]), [{ key: 'tx', l: 2 }, { key: 'ty' }], 'los tipos llevan key');
  assert.deepEqual(u({ a: [1], b: [1] }, { a: [2], b: [1] }, { a: [1], b: [3], c: [4] }), { a: [2], b: [3], c: [4] }, 'las listas, por nombre');
  assert.equal(u({ a: [1] }, { a: [2] }, { a: [3] }), null);
  assert.equal(u([A, A], [A, A, N], [A, A, O]), null, 'códigos repetidos: no se adivina');
  assert.equal(u([{ x: 1 }], [{ x: 2 }], [{ x: 3 }]), null, 'sin código: no se adivina');
  assert.deepEqual(u([{ x: 1 }], [{ x: 2 }], [{ x: 1 }]), [{ x: 2 }], 'solo cambió una persona: no hace falta unir');
});

// Un servidor de mentira que guarda como el de verdad, y una «app» que hace lo que hace el código de Edwin.
function mundo() {
  const s = { secciones: {}, pedidos: [], caido: false };
  s.api = (m, ruta, cuerpo) => {
    s.pedidos.push([m, ruta, cuerpo && Object.keys(cuerpo.cambios)]);
    if (s.caido) return Promise.reject(new Error('sin red'));
    if (m === 'GET') {
      const rev = Object.values(s.secciones).reduce((n, x) => n + x.version, 0);
      return Promise.resolve(ruta === '/inv/estado?rev=' + rev + '.0' ? { igual: true } : JSON.parse(J({ secciones: s.secciones })));
    }
    const choques = {};
    for (const [k, c] of Object.entries(cuerpo.cambios)) { const f = s.secciones[k] || { valor: api.vacio(k), version: 0 }; if (f.version !== c.version) choques[k] = f; }
    if (Object.keys(choques).length) return Promise.reject(Object.assign(new Error('409'), { status: 409, data: { secciones: choques } }));
    const versiones = {};
    for (const [k, c] of Object.entries(cuerpo.cambios)) { s.secciones[k] = { valor: c.valor, version: c.version + 1 }; versiones[k] = c.version + 1; }
    return Promise.resolve({ versiones });
  };
  s.de = (k) => JSON.parse(s.secciones[k].valor);
  s.persona = (yo, local) => {
    const p = { avisos: [], pintadas: 0, ocupada: false, DB: { v: 2, torre: [], log: [], agentes: [], lists: {}, user: '', lastBackup: '' } };
    const nav = local || {};
    p.alm = api.crearAlmacen({ api: s.api, yo, esperaMs: 1, local: { getItem: (k) => (k in nav ? nav[k] : null), setItem: (k, v) => { nav[k] = v; } },
      ocupada: () => p.ocupada, alAviso: (t, x) => p.avisos.push([t, x]), pintar: (d) => { p.pintadas += 1; p.DB = Object.assign(p.DB, JSON.parse(d)); } });
    p.alm.cargar(JSON.parse(J(s.secciones)));
    const d = p.alm.getItem(api.LLAVE);
    if (d) Object.assign(p.DB, JSON.parse(d));
    p.nav = nav;
    p.hacer = (fn) => { fn(p.DB); p.alm.setItem(api.LLAVE, J(p.DB)); };
    p.quieto = async () => { for (let i = 0; i < 40 && p.alm.hayPendientes() && !s.caido; i++) await new Promise((r) => setTimeout(r, 3)); await p.alm.vaciar(); };
    return p;
  };
  return s;
}
const mov = (id) => (d) => { d.log.unshift({ id }); };

test('INV_STORE: manda solo lo que cambió, junta los guardados seguidos y no gasta nada sin cambios', async () => {
  const s = mundo(); const p = s.persona('ana');
  p.hacer(() => {});
  await p.quieto();
  assert.deepEqual(s.pedidos, [], 'abrir no guarda nada');
  p.hacer((d) => { d.torre.push({ id: 't1' }); }); p.hacer(mov('l1')); // save() dos veces seguidas
  await p.quieto();
  assert.deepEqual(s.pedidos, [['PUT', '/inv/estado', ['torre', 'log']]]);
  assert.deepEqual([s.de('torre'), s.de('log')], [[{ id: 't1' }], [{ id: 'l1' }]]);
  p.hacer(mov('l2')); await p.quieto();
  assert.deepEqual(s.pedidos.at(-1), ['PUT', '/inv/estado', ['log']]);
  // Un tipo propio que se elimina queda vacío.
  p.hacer((d) => { d.tabc1234 = [{ id: 'c1' }]; }); await p.quieto();
  p.hacer((d) => { delete d.tabc1234; }); await p.quieto();
  assert.deepEqual(s.de('tabc1234'), []);
});

test('INV_STORE: «Usuario» y «Última copia» son de cada persona; lo de Gestión humana no se toca', async () => {
  const s = mundo(); const nav = {}; const p = s.persona('ana', nav);
  p.hacer((d) => { d.user = 'Sistemas - Ana'; d.lastBackup = '2026-12-07T10:00'; }); await p.quieto();
  assert.deepEqual(s.pedidos, [], 'no van al servidor');
  assert.equal(s.persona('ana', nav).DB.user, 'Sistemas - Ana', 'vuelve a entrar');
  assert.equal(s.persona('luis', nav).DB.user, '', 'otra cuenta en el mismo computador');
  p.alm.setItem(api.PREFERENCIA, '{"x":1}');
  assert.equal(p.alm.getItem(api.PREFERENCIA), '{"x":1}');
  p.alm.setItem('inconexion_gh_empleados_v1', '[1]');
  assert.equal(p.alm.getItem('inconexion_gh_empleados_v1'), null);
  assert.deepEqual(Object.keys(nav).sort(), [api.PREFERENCIA, api.LLAVE + '_persona_ana'].sort());
  assert.ok(!J(nav).includes('torre'), 'los datos nunca quedan en el navegador');
  const roto = api.crearAlmacen({ api: s.api, local: { getItem() { throw new Error('bloqueado'); }, setItem() { throw new Error('bloqueado'); } } });
  roto.setItem(api.PREFERENCIA, 'x'); assert.equal(roto.getItem(api.PREFERENCIA), null);
});

test('INV_STORE: dos personas a la vez guardan sin pisarse, y cada una termina viendo lo de la otra', async () => {
  const s = mundo(); const ana = s.persona('ana');
  ana.hacer((d) => { d.torre.push({ id: 't1', estado: 'Libre' }, { id: 't2', estado: 'Libre' }); }); await ana.quieto();
  const luis = s.persona('luis');
  ana.hacer((d) => { d.torre[0].estado = 'Asignado'; mov('ana1')(d); }); await ana.quieto();
  luis.hacer((d) => { d.torre[1].estado = 'Malo'; d.torre.push({ id: 't3' }); mov('luis1')(d); }); await luis.quieto();
  assert.deepEqual(s.de('torre'), [{ id: 't1', estado: 'Asignado' }, { id: 't2', estado: 'Malo' }, { id: 't3' }]);
  assert.deepEqual(s.de('log').map((x) => x.id), ['luis1', 'ana1']);
  assert.deepEqual(luis.DB.torre, s.de('torre'), 'Luis ya ve lo de Ana');
  assert.deepEqual(luis.avisos.filter((a) => a[0] !== 'guardado'), [], 'sin molestar a nadie');
  await ana.alm.revisar(); // Ana vuelve a la ventana
  assert.deepEqual(ana.DB.torre, s.de('torre'));
});

test('INV_STORE: si las dos cambian el MISMO elemento, gana la que guardó primero y a la otra se le avisa', async () => {
  const s = mundo(); const ana = s.persona('ana');
  ana.hacer((d) => { d.torre.push({ id: 't1', estado: 'Libre' }); }); await ana.quieto();
  const luis = s.persona('luis');
  ana.hacer((d) => { d.torre[0].estado = 'Asignado'; mov('ana1')(d); }); await ana.quieto();
  luis.hacer((d) => { d.torre[0].estado = 'Malo'; mov('luis1')(d); }); await luis.quieto();
  assert.deepEqual([s.de('torre'), s.de('log')], [[{ id: 't1', estado: 'Asignado' }], [{ id: 'ana1' }]], 'de lo de Luis no quedó ni el movimiento en el historial');
  assert.deepEqual([luis.DB.torre, luis.DB.log], [s.de('torre'), s.de('log')]);
  assert.deepEqual(luis.avisos.at(-1), ['choque', api.TEXTOS.choque]);
  luis.hacer((d) => { d.torre[0].estado = 'Libre'; }); await luis.quieto(); // y puede seguir trabajando
  assert.equal(s.de('torre')[0].estado, 'Libre');
});

test('INV_STORE: con una ventana abierta o un PDF subiendo no se cambia la pantalla, y lo que haga igual se junta', async () => {
  const s = mundo(); const ana = s.persona('ana');
  ana.hacer((d) => { d.torre.push({ id: 't1' }); }); await ana.quieto();
  const luis = s.persona('luis');
  ana.hacer((d) => { d.torre.push({ id: 'deAna' }); }); await ana.quieto();
  luis.ocupada = true;
  luis.hacer((d) => { d.torre.push({ id: 'deLuis1' }); }); await luis.quieto();
  assert.equal(luis.pintadas, 0);
  assert.deepEqual(luis.DB.torre.map((t) => t.id), ['t1', 'deLuis1'], 'su pantalla no ha cambiado');
  luis.hacer((d) => { d.torre.push({ id: 'deLuis2' }); d.torre[0].estado = 'Malo'; }); await luis.quieto();
  assert.deepEqual(s.de('torre').map((t) => t.id).sort(), ['deAna', 'deLuis1', 'deLuis2', 't1'], 'lo de Ana no se perdió');
  luis.ocupada = false;
  luis.hacer(mov('l1')); await luis.quieto();
  assert.deepEqual(luis.DB.torre, s.de('torre'), 'al quedar libre, ya lo ve');
  // Subiendo un PDF.
  ana.hacer((d) => { d.agentes.push({ id: 'ag1' }); }); await ana.alm.revisar(); await ana.quieto();
  let termina; const pintadas = luis.pintadas;
  luis.alm.subida(new Promise((ok) => { termina = ok; }));
  await luis.alm.revisar();
  assert.equal(luis.pintadas, pintadas);
  termina(); await new Promise((r) => setTimeout(r, 5));
});

test('INV_STORE: sin red avisa, no insiste en bucle y guarda con el próximo cambio, al volver o al cerrar', async () => {
  const s = mundo(); const p = s.persona('ana');
  s.caido = true;
  p.hacer((d) => { d.torre.push({ id: 't1' }); });
  await new Promise((r) => setTimeout(r, 25));
  assert.equal(s.pedidos.length, 1, 'una sola vez');
  assert.equal(p.avisos.at(-1)[0], 'error');
  assert.match(p.avisos.at(-1)[1], /^No se pudo guardar en SinCo\..* sin red$/);
  assert.equal(p.alm.hayPendientes(), true);
  s.caido = false;
  await p.alm.revisar();
  assert.deepEqual(s.de('torre'), [{ id: 't1' }]);
  assert.deepEqual(p.avisos.at(-1), ['guardado', '']);
  assert.equal(p.alm.hayPendientes(), false);
  s.caido = true; p.hacer((d) => { d.torre.push({ id: 't2' }); }); await new Promise((r) => setTimeout(r, 25));
  s.caido = false; await p.alm.vaciar();
  assert.equal(s.de('torre').length, 2);
});

test('INV_STORE: al cerrar, lo pendiente sale en ese mismo instante (la sesión puede cerrarse enseguida)', () => {
  const s = mundo(); const p = s.persona('ana');
  p.hacer((d) => { d.torre.push({ id: 't1' }); });
  p.alm.vaciar();
  assert.equal(s.pedidos.length, 1);
});

// ── Lo generado y SinCo ──
test('lo generado: ya dice la verdad sobre dónde guarda, y toma lo que guardó otra persona con su propio código', () => {
  const appJs = fs.readFileSync(path.join(PUB, 'gestion-humana', 'inventario-app.js'), 'utf8');
  const gh = fs.readFileSync(path.join(PUB, 'gestion-humana', 'inventario-gh.js'), 'utf8');
  assert.equal((appJs.match(/Los datos se guardan en SinCo/g) || []).length, 2);
  assert.doesNotMatch(appJs + gh, /todavía no guarda|se guardan solo en este navegador|viven en este navegador|15 MB/);
  assert.ok(appJs.includes("window.addEventListener('storage',e=>{if(e.key===LS&&e.newValue){try{DB=Object.assign(blankDB(),JSON.parse(e.newValue));applyCustom();render()}catch(err){}}});"));
  assert.ok(appJs.includes('if(file.size>8*1024*1024)') && gh.includes('máximo 8 MB'));
  assert.ok(appJs.includes("toast('No se pudo guardar el acta firmada: '+e.message,true)"));
  assert.ok(appJs.includes("const LS='" + api.LLAVE + "'"));
  // Cada sección del documento vacío de Edwin se guarda, menos lo que es de cada persona.
  const claves = [...appJs.match(/function blankDB\(\)\{return\{(.*?)\}\}/)[1].matchAll(/(?:^|,)(\w+):/g)].map((m) => m[1]).filter((k) => !['v', 'user', 'lastBackup'].includes(k));
  assert.deepEqual(claves.filter((k) => !api.LISTAS.includes(k) && !api.OBJETOS.includes(k)), []);
  assert.equal(claves.length, api.LISTAS.length + api.OBJETOS.length);
  assert.ok(appJs.includes("t.key='t'+uid().slice(-7)") && api.esSeccion('tabc1234'), 'los tipos propios');
  for (const k of ['v', 'user', 'lastBackup', '_files', 'mesa', 'constructor', '__proto__', '']) assert.equal(api.esSeccion(k), false, k);
});

test('SinCo: al cerrar manda lo pendiente antes de descargar la ventana', async () => {
  const src = fs.readFileSync(path.join(PUB, 'js', 'inventario-sistemas.js'), 'utf8');
  const pasos = [];
  const hijos = [];
  const padre = { insertBefore: (n) => { hijos.unshift(n); n.parentNode = padre; }, removeChild: (x) => { hijos.splice(hijos.indexOf(x), 1); pasos.push('descargada'); } };
  let guardo;
  const fr = { id: 'is-frame', src: 'x', style: {}, parentNode: padre, contentWindow: { INV_STORE: { vaciar: () => { pasos.push('guarda'); return new Promise((ok) => { guardo = ok; }); }, hayPendientes: () => true } },
    cloneNode: () => ({ id: 'is-frame', style: {}, removeAttribute() { this.sinSrc = true; } }) };
  hijos.push(fr);
  const ctx = { closeModal: () => pasos.push('cierra'), showToast: (t) => pasos.push(t), document: { getElementById: () => hijos.find((x) => x.id === 'is-frame') } };
  require('vm').runInNewContext(src + '\ninventarioSistemasCerrar();', ctx);
  assert.deepEqual(pasos, ['cierra', 'guarda']);
  assert.deepEqual([hijos.length, hijos[0].sinSrc, fr.id], [2, true, ''], 'ya hay otra ventana lista por si la abren');
  guardo(); await new Promise((r) => setTimeout(r, 5));
  assert.deepEqual(pasos.slice(2), ['No se pudo guardar lo último del Inventario. Ábrelo y revísalo.', 'descargada']);
  assert.deepEqual(hijos.map((x) => x.id), ['is-frame']);
});
