// inventario-soportes-24dic.test.js — 24/12/2026 (pedido de Jhojan): los soportes de cada equipo del Inventario de sistemas. El servidor
// (inv-soportes.js) y la pantalla (inventario-soportes.js, con las funciones de Edwin). Datos y archivos INVENTADOS y S3 FALSO.
'use strict';
const { test, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const bcrypt = require('bcryptjs');
const { request, app, db, tokenFor, MASTER_PASSWORD } = require('./helpers');
const E = require('../inv-estado');
const SO = require('../inv-soportes');
const API = require('../../public/gestion-humana/inventario-api.js');

const H = (t) => ({ Authorization: 'Bearer ' + t });
const PUB = path.join(__dirname, '..', '..', 'public', 'gestion-humana');
const HOY = new Date(Date.now() - 5 * 3600000).toISOString().slice(0, 10); // la fecha de Colombia
const tk = {}, cubo = new Map(), pedidos = [];
let falla = false, puerta = null; // `puerta`: una promesa que hace esperar al almacén
const crear = (user, rol, perms) => {
  db.prepare('INSERT INTO users (nombre, user, rol, active, password_hash, perms, createdAt, debe_cambiar_password) VALUES (?,?,?,1,?,?,?,0)').run('Persona ' + user, user, rol, bcrypt.hashSync('Clave#2026x', 4), JSON.stringify(perms || {}), new Date().toISOString());
  return tokenFor(user, 'Clave#2026x');
};
const s3Falso = { send: async (cmd) => {
  const n = cmd.constructor.name, i = cmd.input;
  pedidos.push({ n, i });
  if (falla) throw Object.assign(new Error('secreto interno del cubo'), { name: 'AccessDenied' });
  if (n === 'PutObjectCommand') { await puerta; cubo.set(i.Key, i.Body); return {}; }
  if (n === 'GetObjectCommand') return { Body: { transformToByteArray: async () => new Uint8Array(cubo.get(i.Key)) } };
  throw new Error('comando inesperado: ' + n);
} };
const ROLES = ['GESTION_HUMANA', 'GERENCIA', 'AUX_ADMIN', 'SUPERVISOR', 'CALIDAD', 'REPORTES', 'ASESOR', 'CLIENTES_DASH'];
before(async () => {
  app.locals.invS3Cliente = s3Falso;
  tk.admin = await tokenFor('admin', MASTER_PASSWORD);
  tk.sis = await crear('sop_sis', 'SISTEMAS'); tk.sis2 = await crear('sop_sis2', 'SISTEMAS');
  for (const r of ROLES) tk[r] = await crear('sop_' + r.toLowerCase(), r, { Inventario: true, cargarDatos: true });
});
after(() => { delete app.locals.invS3Cliente; delete process.env.ACTAS_S3_BUCKET; });
beforeEach(() => { for (const t of E.TABLAS) db.exec('DELETE FROM ' + t); cubo.clear(); pedidos.length = 0; falla = false; puerta = null; process.env.ACTAS_S3_BUCKET = 'cubo-inventado'; });

// ── Archivos inventados ──
const PDF = Buffer.from('%PDF-1.4 ficha inventada'), JPG = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.from('foto inventada')]);
const PNG = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.from('captura inventada')]);
const HEIC = (marca) => Buffer.concat([Buffer.from([0, 0, 0, 24]), Buffer.from('ftyp' + marca), Buffer.alloc(40, 7)]);
// ── Equipos inventados ──
const portatil = (id, codigo, x) => ({ id, codigo, marcap: 'LENOVO', modelop: 'T14', estado: 'Libre', propiedad: 'Alcom', ...x });
const guardar = async (cambios, extra) => {
  const hay = E.leerTodo(db), r = await request(app).put('/api/inv/estado').set(H(tk.sis)).send({ ...extra, cambios: Object.fromEntries(Object.entries(cambios).map(([k, v]) => [k, { valor: JSON.stringify(v), version: hay[k] ? hay[k].version : 0 }])) });
  assert.equal(r.status, 200, r.text);
  return r.body;
};
let sigue = 0;
const cuerpo = (x) => ({ id: 's' + (sigue += 1), equipoId: 'p1', tipo: 'recibido', fecha: '2026-11-05', observacion: 'Entrega inventada', nombre: 'ficha.pdf', base64: PDF.toString('base64'), ...x });
const subir = (x, t = tk.sis) => request(app).post('/api/inv/soportes').set(H(t)).send(cuerpo(x));
const lista = async (t = tk.sis) => (await request(app).get('/api/inv/soportes').set(H(t))).body.soportes;

// ── El servidor ──
test('permisos: solo quien tiene acceso al Inventario (administrador y Sistemas) ve, sube, descarga o elimina', async () => {
  await guardar({ portatil: [portatil('p1', 'ALC-1')] });
  const { body: s } = await subir({}, tk.sis);
  for (const t of [tk.admin, tk.sis, tk.sis2]) {
    const l = await request(app).get('/api/inv/soportes').set(H(t)), a = await request(app).get('/api/inv/soportes/' + s.id).set(H(t));
    assert.deepEqual([l.status, l.body.soportes.length, l.body.activos, l.headers['cache-control'], a.status, a.headers['cache-control']], [200, 1, true, 'no-store', 200, 'no-store']);
  }
  pedidos.length = 0;
  for (const r of ROLES.concat('')) {
    const con = (q) => (r ? q.set(H(tk[r])) : q), no = r ? 403 : 401;
    assert.equal((await con(request(app).get('/api/inv/soportes'))).status, no, r + ': la lista');
    assert.equal((await con(request(app).get('/api/inv/soportes/' + s.id))).status, no, r + ': el archivo');
    assert.equal((await con(request(app).post('/api/inv/soportes')).send(cuerpo())).status, no, r + ': subir');
    assert.equal((await con(request(app).delete('/api/inv/soportes/' + s.id))).status, no, r + ': eliminar');
  }
  assert.equal(pedidos.length, 0, 'ni una petición al almacén');
  assert.equal((await lista()).filter((x) => !x.borradoAt).length, 1);
});

test('subir: PDF, JPG y PNG; el código y el equipo los pone el servidor; privado, cifrado y sin nombres en la clave', async () => {
  await guardar({ portatil: [portatil('p1', 'ALC-1')], admin: [{ id: 'a1', tipo: 'Servidor', codigo: 'SRV-9', marca: 'DELL', modelo: 'R450', estado: 'Activo', propiedad: 'Alcom' }] });
  const r = await subir({ codigo: 'OTRO', equipo: 'Otro', seccion: 'mouse', subidoPor: 'otra persona', nombre: '../<b>ficha</b> "1".pdf', observacion: '  Con   cargador ' });
  assert.equal(r.status, 201, r.text);
  const { subidoAt, id, ...s } = r.body;
  assert.ok(id && Math.abs(Date.now() - Date.parse(subidoAt)) < 60000);
  assert.deepEqual(s, { equipoId: 'p1', actual: 'p1', seccion: 'portatil', codigo: 'ALC-1', equipo: 'Portátil LENOVO T14 (Alcom)', tipo: 'recibido', fecha: '2026-11-05', observacion: 'Con cargador',
    nombre: '.. b ficha b 1 .pdf', mime: 'application/pdf', bytes: PDF.length, subidoPor: s.subidoPor });
  assert.match(s.subidoPor, /sop_sis/, 'quién lo subió sale de la sesión');
  const j = await subir({ base64: JPG.toString('base64'), nombre: 'foto.pdf', tipo: 'devuelto', fecha: HOY }), p = await subir({ base64: PNG.toString('base64'), nombre: 'captura', tipo: 'novedad', equipoId: 'a1' });
  assert.deepEqual([j.body.mime, p.body.mime, p.body.seccion, p.body.codigo, p.body.equipo], ['image/jpeg', 'image/png', 'admin', 'SRV-9', 'Servidor DELL R450 (Alcom)'], 'el tipo sale del contenido, no del nombre');
  const puestos = pedidos.filter((x) => x.n === 'PutObjectCommand').map((x) => x.i);
  assert.deepEqual(puestos.map((i) => [i.Bucket, i.ContentType, i.ServerSideEncryption, i.ACL]), [['cubo-inventado', 'application/pdf', 'AES256', undefined], ['cubo-inventado', 'image/jpeg', 'AES256', undefined], ['cubo-inventado', 'image/png', 'AES256', undefined]]);
  for (const i of puestos) assert.match(i.Key, /^actas\/inventario\/soportes\/s\d+-\d+\.(pdf|jpg|png)$/, 'bajo actas/, lo único que deja tocar el permiso del servidor');
  const crudo = (await request(app).get('/api/inv/soportes').set(H(tk.sis))).text;
  assert.ok(!/s3Key|sha256|actas\/inventario|cubo-inventado/.test(crudo), 'nunca dice dónde está guardado');
  // Se entrega tal cual se subió, con su tipo.
  const a = await request(app).get('/api/inv/soportes/' + j.body.id).set(H(tk.sis2));
  assert.deepEqual([a.body.mime, a.body.nombre, Buffer.compare(Buffer.from(a.body.base64, 'base64'), JPG)], ['image/jpeg', 'foto.pdf', 0]);
});

test('no se guarda lo que no es: tipo real, tamaño, fecha, observación y equipo', async () => {
  await guardar({ portatil: [portatil('p1', 'ALC-1')] });
  const b = (x) => Buffer.from(x).toString('base64'), manana = new Date(Date.now() - 5 * 3600000 + 86400000).toISOString().slice(0, 10);
  const malos = [
    [{ base64: b('<html><script>1</script></html>') }, 400, /Solo se guardan archivos PDF, JPG o PNG/], [{ base64: b('PK\u0003\u0004 un docx inventado') }, 400, /Solo se guardan/], [{ base64: b('RIFF1234WEBP inventado') }, 400, /Solo se guardan/],
    [{ base64: b('<svg xmlns="http://www.w3.org/2000/svg" onload="1"/>') }, 400, /Solo se guardan/], [{ base64: '' }, 400, /no es válido/], [{ base64: undefined }, 400, /no es válido/], [{ base64: 'no es base64!' }, 400, /no es válido/],
    ...['heic', 'heix', 'hevc', 'mif1', 'msf1'].map((m) => [{ base64: HEIC(m).toString('base64'), nombre: 'IMG_1.jpg' }, 400, /HEIC \(iPhone\).*Súbela desde el iPhone.*JPG/]),
    [{ tipo: 'factura' }, 400, /Elige el tipo/], [{ tipo: '__proto__' }, 400, /Elige el tipo/], [{ tipo: ['recibido'] }, 400, /Elige el tipo/], [{ tipo: undefined }, 400, /Elige el tipo/],
    [{ fecha: '2026-02-31' }, 400, /no es válida/], [{ fecha: '05/11/2026' }, 400, /no es válida/], [{ fecha: '' }, 400, /no es válida/], [{ fecha: undefined }, 400, /no es válida/], [{ fecha: '0202-11-05' }, 400, /no es válida/], [{ fecha: ['2026-11-05'] }, 400, /no es válida/],
    [{ fecha: manana }, 400, /no puede ser posterior a hoy/], [{ observacion: 'x'.repeat(501) }, 400, /muy larga/], [{ observacion: { a: 1 } }, 400, /observación no es válida/],
    [{ equipoId: 'no-esta' }, 404, /ya no está en el Inventario/], [{ equipoId: '../x' }, 400, /Identificador/], [{ equipoId: undefined }, 400, /Identificador/], [{ id: 'a b' }, 400, /Identificador/], [{ id: undefined }, 400, /Identificador/],
  ];
  for (const [x, status, error] of malos) { const r = await subir(x); assert.equal(r.status, status, JSON.stringify(x).slice(0, 80) + ' → ' + r.text); assert.match(r.body.error, error); }
  const lleno = Buffer.concat([PDF, Buffer.alloc(SO.MAX_BYTES - PDF.length, 32)]), pasado = Buffer.concat([lleno, Buffer.from(' ')]);
  const g = await subir({ base64: pasado.toString('base64') });
  assert.deepEqual([g.status, g.body.error], [413, 'El archivo pesa más de 8 MB']);
  assert.equal((await subir({ base64: 'A'.repeat(13 * 1024 * 1024) })).status, 413);
  assert.deepEqual([pedidos.length, (await lista()).length], [0, 0], 'nada llegó al almacén ni quedó en la base');
  assert.equal((await subir({ base64: lleno.toString('base64') })).status, 201, 'uno de 8 MB justos sí');
  assert.equal((await subir({ fecha: HOY, observacion: 'x'.repeat(500), base64: JPG.toString('base64') })).status, 201);
  assert.equal((await subir({ observacion: undefined, base64: PNG.toString('base64') })).body.observacion, '');
});

test('un envío repetido no deja dos: ni al reintentar tras un corte, ni el mismo archivo en el mismo equipo', async () => {
  await guardar({ portatil: [portatil('p1', 'ALC-1'), portatil('p2', 'ALC-2')] });
  assert.equal((await subir({ id: 'rep' })).status, 201);
  const otra = await subir({ id: 'rep' });
  assert.deepEqual([otra.status, otra.body.id, pedidos.length], [200, 'rep', 1], 'el mismo envío: ya estaba');
  assert.equal((await subir({ id: 'rep', base64: JPG.toString('base64') })).status, 409, 'el mismo identificador con otro archivo, no');
  assert.equal((await subir({ id: 'rep', equipoId: 'p2' })).status, 409, 'ni en otro equipo');
  const dos = await subir({});
  assert.deepEqual([dos.status, dos.body.error], [409, 'Ese archivo ya está en los soportes de este equipo']);
  assert.equal((await subir({ equipoId: 'p2' })).status, 201, 'una misma hoja puede ser de dos equipos');
  // Dos a la vez: los dos llegan al almacén antes de que el primero quede en la base.
  let abrir_; puerta = new Promise((ok) => { abrir_ = ok; }); pedidos.length = 0;
  const a_la_vez = Promise.all([subir({ id: 'vez', base64: PNG.toString('base64') }), subir({ id: 'vez', base64: PNG.toString('base64') })]);
  for (let i = 0; i < 400 && pedidos.length < 2; i++) await new Promise((r) => setTimeout(r, 5));
  assert.equal(pedidos.length, 2); abrir_(); puerta = null;
  const [x, y] = await a_la_vez;
  assert.deepEqual([[x.status, y.status].sort(), (await lista()).filter((s) => s.id === 'vez').length], [[200, 201], 1], 'queda uno');
  await request(app).delete('/api/inv/soportes/rep').set(H(tk.sis));
  assert.equal((await subir({ id: 'rep' })).status, 409, 'uno eliminado no revive');
  assert.equal((await subir({})).status, 201, 'pero el archivo se puede volver a subir');
});

test('eliminar: queda quién y cuándo, el archivo ya no se entrega y la bitácora no dice el contenido', async () => {
  await guardar({ portatil: [portatil('p1', 'ALC-1')] });
  const { body: s } = await subir({ nombre: 'nombre inventado.pdf', observacion: 'algo inventado' });
  const r = await request(app).delete('/api/inv/soportes/' + s.id).set(H(tk.sis2));
  assert.deepEqual([r.status, r.body], [200, { borrado: true }]);
  const [f] = await lista();
  assert.match(f.borradoPor, /sop_sis2/); assert.ok(Math.abs(Date.now() - Date.parse(f.borradoAt)) < 60000);
  assert.equal((await request(app).get('/api/inv/soportes/' + s.id).set(H(tk.admin))).status, 404);
  assert.deepEqual((await request(app).delete('/api/inv/soportes/' + s.id).set(H(tk.sis))).body, { borrado: false }, 'dos veces: no cambia quién fue');
  assert.match((await lista())[0].borradoPor, /sop_sis2/);
  for (const m of ['get', 'delete']) assert.equal((await request(app)[m]('/api/inv/soportes/no-existe').set(H(tk.sis))).status, 404);
  const bit = db.prepare("SELECT usuario, secciones FROM inv_bitacora WHERE secciones LIKE '%soporte%' ORDER BY id").all();
  assert.deepEqual(bit.map((x) => x.secciones), ['{"soporte:subido":{}}', '{"soporte:borrado":{}}']);
  assert.deepEqual(bit.map((x) => /sop_sis2/.test(x.usuario)), [false, true]);
  assert.ok(!JSON.stringify(db.prepare('SELECT * FROM inv_bitacora').all()).includes('inventad'), 'sin nombres de archivo ni observaciones');
  assert.ok(!pedidos.some((x) => !['PutObjectCommand', 'GetObjectCommand'].includes(x.n)), 'en el almacén nunca se borra');
});

test('si el almacén falla no queda nada a medias, y sin configurar se dice', async (t) => {
  await guardar({ portatil: [portatil('p1', 'ALC-1')] });
  const { body: s } = await subir({}), consola = [];
  t.mock.method(console, 'error', (...a) => consola.push(a.join(' ')));
  falla = true;
  const a = await subir({ base64: JPG.toString('base64') }), g = await request(app).get('/api/inv/soportes/' + s.id).set(H(tk.sis));
  assert.deepEqual([a.status, a.body.error, g.status, g.body.error], [502, 'No se pudo guardar el soporte. Intenta de nuevo.', 502, 'No se pudo traer el soporte. Intenta de nuevo.']);
  assert.equal((await lista()).length, 1);
  assert.deepEqual(consola, ['[inv] no se pudo guardar en S3: AccessDenied', '[inv] no se pudo traer en S3: AccessDenied'], 'sin el detalle del error');
  falla = false; delete process.env.ACTAS_S3_BUCKET;
  assert.deepEqual([(await subir({ base64: JPG.toString('base64') })).status, (await request(app).get('/api/inv/soportes/' + s.id).set(H(tk.sis))).status], [503, 503]);
  assert.equal((await request(app).get('/api/inv/soportes').set(H(tk.sis))).body.activos, false);
});

test('«Restaurar copia», «Borrar todo», «Revertir carga» y un Excel no tocan los soportes, y cada uno sigue en su equipo', async () => {
  const P = [portatil('p1', 'ALC-1'), portatil('p2', 'ALC-2')], M = [{ id: 'm1', codigom: '30001', marcam: 'LG', estado: 'Libre', propiedad: 'InConexion' }];
  await guardar({ portatil: P, monitor: M });
  await subir({ id: 'uno' }); await subir({ id: 'dos', equipoId: 'p2' }); await subir({ id: 'tres', equipoId: 'm1' });
  const foto = () => JSON.stringify(db.prepare('SELECT * FROM inv_soportes ORDER BY id').all()), antes = foto();
  const de = async () => Object.fromEntries((await lista()).map((s) => [s.id, s.actual]));
  assert.deepEqual(await de(), { uno: 'p1', dos: 'p2', tres: 'm1' });
  // Borrar todo: siguen, y dicen que su equipo ya no está.
  await guardar({ portatil: [], monitor: [] });
  assert.deepEqual([await de(), foto() === antes], [{ uno: null, dos: null, tres: null }, true]);
  assert.equal((await request(app).get('/api/inv/soportes/uno').set(H(tk.sis))).status, 200, 'y se siguen consultando');
  // Restaurar la copia: vuelven con su equipo.
  await guardar({ portatil: P, monitor: M }, { copia: true });
  assert.deepEqual([await de(), foto() === antes], [{ uno: 'p1', dos: 'p2', tres: 'm1' }, true]);
  // Una carga de Excel que combina y agrega, y se revierte.
  const carga = { archivo: 'inventado.xlsx', modo: 'combinar', filas: 2, cargadas: 2, rechazadas: 0, orden: [] };
  const r = await guardar({ portatil: [{ ...P[0], modelop: 'T14 G2' }, P[1], portatil('p3', 'ALC-3')] }, { carga });
  await subir({ id: 'cuatro', equipoId: 'p3' });
  const conCuatro = foto(), v = await request(app).post('/api/inv/cargas/' + r.carga + '/revertir').set(H(tk.sis)).send({});
  assert.equal(v.status, 200, v.text);
  assert.deepEqual([await de(), foto() === conCuatro], [{ uno: 'p1', dos: 'p2', tres: 'm1', cuatro: null }, true], 'el del equipo que trajo la carga se conserva');
  // Un Excel que reemplaza todo: el equipo de un proveedor vuelve a entrar con otro identificador interno y el mismo código.
  await guardar({ portatil: [portatil('nuevo1', 'alc-1'), portatil('nuevo9', 'ALC-9')], monitor: [] }, { carga: { ...carga, modo: 'reemplazar' } });
  assert.deepEqual([await de(), foto() === conCuatro], [{ uno: 'nuevo1', dos: null, tres: null, cuatro: null }, true], 'es el mismo equipo: trae pegado ese código');
});

test('cada soporte sigue a su equipo aunque cambie de código o de tipo, y nunca se lo queda otro', async () => {
  await guardar({ portatil: [portatil('p1', 'ALC-1'), portatil('p2', 'ALC-2')] });
  await subir({ id: 'uno' });
  await guardar({ portatil: [portatil('p1', 'ALC-77'), portatil('p2', 'ALC-2')] });
  assert.deepEqual([(await lista())[0].actual, (await lista())[0].codigo], ['p1', 'ALC-1'], 'recuerda el código que tenía ese día');
  // Con el código viejo en otro equipo: sigue siendo del suyo mientras exista.
  await guardar({ portatil: [portatil('p1', 'ALC-77'), portatil('p2', 'ALC-1')] });
  assert.equal((await lista())[0].actual, 'p1');
  // Se eliminó. El código que se le corrigió hoy lo tiene otro: no es el suyo.
  await guardar({ portatil: [portatil('p2', 'ALC-1')] });
  assert.equal((await lista())[0].actual, null);
  // Volvió a entrar con el último código que tuvo.
  await guardar({ portatil: [portatil('p2', 'ALC-1'), portatil('otra-vez', 'ALC-77')] });
  assert.equal((await lista())[0].actual, 'otra-vez');
  // Dos con el mismo código (los de antes): no se adivina cuál es.
  const P = db.prepare("SELECT valor FROM inv_estado WHERE seccion = 'portatil'").pluck().get(), pon = (v) => db.prepare("UPDATE inv_estado SET valor = ? WHERE seccion = 'portatil'").run(v);
  pon(JSON.stringify([portatil('x1', 'ALC-77'), portatil('x2', 'alc-77')])); assert.equal((await lista())[0].actual, null);
  pon(JSON.stringify([portatil('x2', 'alc-77'), portatil('p1', 'ALC-77')])); assert.equal((await lista())[0].actual, 'p1', 'el suyo está: manda el identificador'); pon(P);
  // El mismo código en otro tipo de equipo no es el mismo equipo.
  await guardar({ portatil: [], monitor: [{ id: 'm1', codigom: 'ALC-77', marcam: 'LG', estado: 'Libre', propiedad: 'Alcom' }] });
  assert.equal((await lista())[0].actual, null);
  // Cambió de tipo: mismo identificador, sigue siendo él.
  await guardar({ torre: [{ id: 'p1', codigo: 'ALC-1', marcat: 'HP', estado: 'Libre', propiedad: 'Alcom' }], monitor: [] });
  assert.equal((await lista())[0].actual, 'p1');
});

// ── La pantalla ── Corre los archivos que se sirven, con una pantalla simulada: cada selector es una caja que guarda lo que se escribe.
const GUIONES = ['inventario-rangos.js', 'inventario-app.js', 'inventario-gh.js', 'inventario-codigos.js', 'inventario-soportes.js'].map((f) => new vm.Script(fs.readFileSync(path.join(PUB, f), 'utf8'), { filename: f }));
const espera = async (n = 12) => { for (let i = 0; i < n; i++) await new Promise((r) => setImmediate(r)); };
function caja(sel) {
  const clases = new Set(sel === '#modal' || sel === '#ask' ? ['hide'] : []), oye = {};
  const c = { sel, innerHTML: '', textContent: '', value: '', checked: false, disabled: false, readOnly: false, dataset: {}, options: [], files: [], style: {}, junto: '', isConnected: true, oye,
    classList: { add: (x) => clases.add(x), remove: (x) => clases.delete(x), toggle: (x, si) => (si ? clases.add(x) : clases.delete(x)), contains: (x) => clases.has(x) }, querySelector: () => null, querySelectorAll: () => [], closest: () => caja('padre'),
    insertAdjacentHTML(_, h) { c.junto += h; }, appendChild() {}, prepend() {}, remove() {}, setAttribute() {}, removeAttribute() {}, addEventListener: (t, f) => { (oye[t] = oye[t] || []).push(f); }, focus() {}, click() {} };
  return c;
}
// `red`: api(método, ruta, cuerpo) → Promise. `guarda`: lo que responde el almacén al guardar ya mismo. Lo que esté en `faltan` no está en la pantalla ($ da null). La sección «Soportes» y «Adjuntar
// soporte» están si lo último que se pintó en la ventana las trae (y dejan de estar cuando la ventana muestra otra cosa).
function abrir(datos, red, guarda) {
  const cajas = {}, avisos = [], faltan = new Set(['#sopNuevo .sop-form', '#sopTipo', '#i_fecharet', '#mbody input[name=stSel]']), nada = () => {};
  const PUESTOS = { '#sopMov': 'id="sopMov"', '#sopSec': 'id="sopSec"' };
  const el = (sel) => {
    const v = cajas['#mbody'];
    if (PUESTOS[sel] && !(v && v.junto.includes(PUESTOS[sel]))) return null;
    return faltan.has(sel) ? null : (cajas[sel] = cajas[sel] || caja(sel));
  };
  let pintado = '';
  cajas['#mbody'] = Object.defineProperty(caja('#mbody'), 'innerHTML', { get: () => pintado, set: (h) => { pintado = h; cajas['#mbody'].junto = ''; for (const s of Object.keys(PUESTOS)) if (cajas[s]) { cajas[s].isConnected = false; delete cajas[s]; } } });
  const guardado = { inventario_activos_inconexion_v1: JSON.stringify({ v: 2, ...datos }) }, orden = [];
  const soportes = API.crearSoportes({ api: (m, r, c) => { orden.push(m + ' ' + r); return red(m, r, c); }, aBase64: async (b) => Buffer.from(await b.arrayBuffer()).toString('base64'), subida: (p) => p, guardarAhora: async () => { orden.push('guarda'); return guarda || { ok: true }; } });
  const ctx = vm.createContext({ console, setTimeout: () => 0, clearTimeout: nada, addEventListener: nada, dispatchEvent: nada, NodeFilter: {}, scrollTo: nada, print: nada, innerWidth: 1440, innerHeight: 900, Uint8Array, FileReader: class { readAsDataURL() { this.result = 'data:x'; this.onload(); } },
    Image: class { set src(v) { setImmediate(() => this.onerror()); } }, navigator: { userAgent: 'prueba', platform: 'Win32', maxTouchPoints: 0 }, location: { hash: '', href: 'http://localhost/' }, history: { replaceState: nada }, Blob, URL: { createObjectURL: () => 'blob:x', revokeObjectURL: nada }, Event: class {},
    open: () => ({ close() { orden.push('cierra la pestaña'); } }),
    document: { createTreeWalker: () => ({ nextNode: () => false }), body: caja('body'), head: caja('head'), addEventListener: nada, getElementById: (id) => el('#' + id), querySelector: el, querySelectorAll: () => [], createElement: () => caja('nuevo') },
    INV_STORE: { getItem: (k) => (k in guardado ? guardado[k] : null), setItem: (k, v) => { guardado[k] = String(v); } },
    SINCO_INV: { CONFIRMAR: {}, revisarCopia: nada, archivos: () => ({ put: async () => {}, get: async () => null, del: async () => {} }), soportes, codigos: { leer: async () => ({ rangos: [], cargas: [] }), guardarAhora: async () => ({ ok: true }) } } });
  ctx.window = vm.runInContext('globalThis', ctx);
  for (const g of GUIONES) g.runInContext(ctx);
  const run = (js) => vm.runInContext(js, ctx);
  ctx.avisar = (m) => avisos.push(m); run('toast=(m)=>avisar(m)');
  return { run, el, avisos, orden, poner: (...s) => s.forEach((x) => faltan.delete(x)), dato: () => JSON.parse(guardado.inventario_activos_inconexion_v1),
    // Abre «Adjuntar soporte» en la ventana que esté abierta y elige archivos.
    async elegir(...fs_) { el('#sopFile').onchange({ target: { files: fs_, value: 'x' } }); await espera(); } };
}
const archivo = (nombre, buf) => Object.assign(new Blob([buf]), { name: nombre });
const DATOS = { portatil: [portatil('p1', 'ALC-1', { sede: 'Medellin' })], admin: [{ id: 'a1', tipo: 'Servidor', codigo: 'SRV-9', estado: 'Activo', propiedad: 'Alcom' }], log: [] };
const fila = (x) => ({ id: 's1', equipoId: 'p1', actual: 'p1', seccion: 'portatil', codigo: 'ALC-1', equipo: 'Portátil LENOVO T14 (Alcom)', tipo: 'recibido', fecha: '2026-11-05', observacion: 'Con <i>cargador</i>', nombre: 'ficha <1>.pdf', mime: 'application/pdf', bytes: 2048, subidoPor: 'Ana <b>', subidoAt: '2026-12-24T15:00:00.000Z', ...x });

test('pantalla: los mismos tipos del servidor, y la sección de la ficha con todo pasado por esc()', async () => {
  const src = fs.readFileSync(path.join(PUB, 'inventario-soportes.js'), 'utf8');
  assert.deepEqual(new Function('return ' + /const TIPOS = (\{[^}]*\})/.exec(src)[1])(), { ...SO.TIPOS });
  assert.ok(!/\son[a-z]+=["'`]/.test(src), 'sin manejadores en línea (CSP)');
  assert.ok(/'inventario-codigos\.js', 'inventario-soportes\.js'\]/.test(fs.readFileSync(path.join(PUB, 'inventario-api.js'), 'utf8')), 'se carga al final');
  const a = abrir(DATOS, async () => ({ soportes: [fila(), fila({ id: 's2', tipo: 'devuelto', observacion: '', equipoId: 'viejo', actual: 'p1' }), fila({ id: 's3', equipoId: 'p2', actual: 'p2' }), fila({ id: 's4', borradoAt: '2026-12-24T16:00:00.000Z' })], activos: true }));
  a.run("openDetail('portatil','p1')"); a.el('#sopSec').dataset.id = 'p1'; await espera();
  assert.match(a.el('#mbody').junto, /<fieldset id="sopSec" data-id="p1">/);
  const h = a.el('#sopLista').innerHTML;
  assert.equal(a.el('#sopTitulo').textContent, 'Soportes (2)', 'los suyos, también los del equipo que volvió a entrar; ni los de otro ni los eliminados');
  for (const t of ['Recibido del proveedor', 'Devuelto al proveedor', '05/11/2026', 'Con &lt;i&gt;cargador&lt;/i&gt;', 'ficha &lt;1&gt;.pdf', 'Ana &lt;b&gt;', '2 KB']) assert.ok(h.includes(t), t);
  assert.match(a.el('#sopNuevo').innerHTML, /data-act="sopAbrir"/);
  // Si el almacén no está configurado, lo dice en vez de ofrecer subir.
  const b = abrir(DATOS, async () => ({ soportes: [], activos: false }));
  b.run("openDetail('portatil','p1')"); b.el('#sopSec').dataset.id = 'p1'; await espera();
  assert.match(b.el('#sopNuevo').innerHTML, /Falta configurar/);
});

test('pantalla: lo que no sirve se avisa al elegirlo, y una foto HEIC explica qué hacer', async () => {
  const a = abrir(DATOS, async () => ({ soportes: [], activos: true }));
  a.poner('#sopTipo');
  a.run("admEstadoEq('a1')");
  await a.elegir(archivo('ficha.pdf', PDF), archivo('foto.jpg', JPG), archivo('IMG_1.HEIC', HEIC('heic')), archivo('pagina.pdf', '<html>'), archivo('grande.pdf', Buffer.concat([PDF, Buffer.alloc(9 * 1024 * 1024)])));
  const malos = a.el('#sopNota').innerHTML;
  assert.equal((a.el('#sopEleg').innerHTML.match(/<li>/g) || []).length, 2);
  for (const t of ['«IMG_1.HEIC» es una foto del iPhone (formato HEIC)', 'Súbela desde el iPhone, que la convierte sola, o guárdala como JPG', '«pagina.pdf» no es un PDF, JPG ni PNG', '«grande.pdf» pesa 9 MB y el máximo es 8 MB']) assert.ok(malos.includes(t), t + ' en ' + malos);
});

test('pantalla: al dar de baja con un archivo, primero queda el estado y después se sube; si falla, el estado queda igual', async () => {
  for (const cae of [false, true]) {
    const subidos = [], a = abrir(DATOS, async (m, r, c) => { if (m !== 'POST') return { soportes: [], activos: true }; if (cae) throw new Error('No se pudo guardar el soporte. Intenta de nuevo.'); subidos.push(c); return { ...fila(), ...c, base64: undefined }; });
    a.poner('#sopTipo', '#mbody input[name=stSel]');
    a.el('input[name=stSel]:checked').value = 'Libre'; a.run("openEstado('portatil','p1')"); assert.match(a.el('#mbody').junto, /value="novedad" selected/);
    a.el('input[name=stSel]:checked').value = 'Dado de baja'; a.run("openEstado('portatil','p1','Dado de baja')"); assert.match(a.el('#mbody').junto, /value="devuelto" selected/, 'al dar de baja se propone «Devuelto al proveedor»');
    a.el('#sopTipo').value = 'devuelto'; a.el('#sopFecha').value = '2026-12-01'; a.el('#sopObs').value = ' Se devolvió ';
    await a.elegir(archivo('devolucion.pdf', PDF), archivo('foto.png', PNG));
    // Sin el motivo no se registra ni se sube nada: la ventana sigue abierta con lo elegido.
    a.el('#stMot').value = ''; a.orden.length = 0; await a.run("doEstado('portatil','p1')"); await espera();
    assert.deepEqual([a.dato().portatil[0].estado, a.orden, a.run("$('#modal').classList.contains('hide')")], ['Libre', [], false]);
    a.el('#stMot').value = 'Devuelto a Alcom'; await a.run("doEstado('portatil','p1')"); await espera();
    const D = a.dato();
    assert.deepEqual([D.portatil[0].estado, D.portatil[0].motivo], ['Dado de baja', 'Devuelto a Alcom']);
    assert.deepEqual(a.orden.slice(0, 3), ['guarda', 'POST /inv/soportes', 'POST /inv/soportes'], 'el equipo guardado primero, y un archivo por envío');
    const suyos = D.log.filter((l) => l.accion === 'Soporte subido');
    if (cae) {
      assert.equal(suyos.length, 0);
      assert.match(a.el('#sopEstado').textContent, /^Lo demás quedó guardado, pero «devolucion\.pdf» no se subió: No se pudo guardar el soporte\. Intenta de nuevo\. «foto\.png» no se subió.*Súbelo desde la ficha del equipo/);
    } else {
      assert.deepEqual(subidos.map((c) => [c.equipoId, c.tipo, c.fecha, c.observacion, c.nombre, Buffer.from(c.base64, 'base64').equals(c.nombre === 'foto.png' ? PNG : PDF)]), [['p1', 'devuelto', '2026-12-01', 'Se devolvió', 'devolucion.pdf', true], ['p1', 'devuelto', '2026-12-01', 'Se devolvió', 'foto.png', true]]);
      assert.deepEqual(suyos.map((l) => [l.codigo, l.tipo, l.detalle]), [['ALC-1', 'portátil', 'Devuelto al proveedor · 01/12/2026 · foto.png · Se devolvió'], ['ALC-1', 'portátil', 'Devuelto al proveedor · 01/12/2026 · devolucion.pdf · Se devolvió']], 'queda en el historial del equipo');
      assert.ok(a.avisos.includes('2 soportes guardados.'));
    }
  }
});

test('pantalla: adjuntar es opcional; una fecha futura avisa antes de registrar, y dos clics no registran dos veces', async () => {
  const a = abrir(DATOS, async (m, r, c) => (m === 'POST' ? { ...fila({ seccion: 'admin', codigo: 'SRV-9', actual: 'a1' }), ...c } : { soportes: [], activos: true }));
  a.poner('#sopTipo'); a.run("admEstadoEq('a1')");
  a.el('input[name=adst]:checked').value = 'Dado de baja'; a.el('#adstObs').value = 'Se devolvió'; a.orden.length = 0;
  await a.elegir(archivo('ficha.pdf', PDF)); a.el('#sopFecha').value = '2099-01-01';
  await a.run("doAdmEstado('a1')"); await espera();
  assert.deepEqual([a.dato().admin[0].estado, a.avisos.at(-1), a.orden], ['Activo', 'La fecha de la ficha no puede ser posterior a hoy.', []]);
  a.el('#sopFecha').value = HOY;
  await Promise.all([a.run("doAdmEstado('a1')"), a.run("doAdmEstado('a1')")]); await espera();
  const D = a.dato();
  assert.deepEqual([D.admin[0].estado, D.log.filter((l) => l.accion === 'Cambio de estado').length, a.orden.filter((x) => x.startsWith('POST')).length], ['Dado de baja', 1, 1]);
  assert.deepEqual(D.log.filter((l) => l.accion === 'Soporte subido').map((l) => [l.tipo, l.codigo]), [['administrable', 'SRV-9']]);
  // Si el cambio no llegó al servidor, no se sube nada y no se dice que quedó guardado.
  const c = abrir(DATOS, async () => ({ soportes: [], activos: true }), { ok: false });
  c.poner('#sopTipo'); c.run("admEstadoEq('a1')"); c.el('input[name=adst]:checked').value = 'Dado de baja'; c.el('#adstObs').value = 'Se devolvió'; await c.elegir(archivo('ficha.pdf', PDF)); c.el('#sopFecha').value = HOY; c.orden.length = 0;
  await c.run("doAdmEstado('a1')"); await espera();
  assert.deepEqual(c.orden, ['guarda']);
  assert.match(c.el('#sopEstado').textContent, /^No se pudo guardar el cambio en el servidor, y los archivos no se subieron/);
  // Sin archivos: como siempre, y nada va al servidor.
  const b = abrir(DATOS, async () => ({ soportes: [], activos: true }));
  b.poner('#sopTipo'); b.run("admEstadoEq('a1')"); b.el('input[name=adst]:checked').value = 'Fuera de servicio'; b.el('#adstObs').value = 'No enciende'; b.orden.length = 0;
  await b.run("doAdmEstado('a1')"); await espera();
  assert.deepEqual([b.dato().admin[0].estado, b.orden], ['Fuera de servicio', []]);
});

test('pantalla: eliminar pide confirmación y queda en el Historial; la vista muestra también los de equipos que ya no están', async () => {
  let yaNoEsta = false, hay = [fila(), fila({ id: 's9', equipoId: 'ido', actual: null, codigo: 'ALC-9', tipo: 'devuelto', nombre: 'devolucion.pdf' })];
  const a = abrir({ ...DATOS, log: [{ id: 'l9', ts: '2026-12-01T10:00', accion: 'Eliminación', tipo: 'portátil', codigo: 'ALC-9', detalle: 'inventado' }] }, async (m, r) => {
    if (m === 'DELETE') { hay = hay.map((s) => (r.endsWith(s.id) ? { ...s, borradoPor: 'Persona inventada', borradoAt: '2026-12-24T16:00:00.000Z' } : s)); return { borrado: !yaNoEsta }; }
    return { soportes: hay, activos: true };
  });
  a.run("go('soportes')"); await espera();
  const t = () => a.el('#sopw').innerHTML.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ');
  assert.equal(a.el('#sopc').textContent, '2 soportes');
  assert.match(t(), /ALC-9 Portátil LENOVO T14 \(Alcom\) · ya no está en el Inventario Devuelto al proveedor/);
  a.el('#sopfVer').onchange({ target: { value: 'fuera' } }); assert.ok(!t().includes('ficha') && t().includes('devolucion.pdf'));
  a.el('#sopfVer').onchange({ target: { value: '' } }); a.el('#sopq').oninput({ target: { value: 'alc-9' } }); assert.equal(a.el('#sopc').textContent, 'Un soporte');
  a.el('#sopq').oninput({ target: { value: '' } });
  // Lo que quedó de un equipo que ya no está: sus soportes y su historial.
  a.run("sopEq=ACT.sopEquipo;sopEq('s9')");
  assert.match(a.el('#mbody').innerHTML, /ya no está en el Inventario[\s\S]*devolucion\.pdf[\s\S]*Eliminación[\s\S]*inventado/);
  a.run('closeModal()'); a.orden.length = 0;
  a.run('ask=async()=>false'); await a.run("ACT.sopEliminar('s1')"); assert.deepEqual([a.orden, a.dato().log.length], [[], 1], 'si dice que no, nada');
  a.run('ask=async(m)=>{PREGUNTA=m;return true}'); await a.run("ACT.sopEliminar('s1')"); await espera();
  assert.match(a.run('PREGUNTA'), /¿Eliminar el soporte <b>ficha &lt;1&gt;\.pdf<\/b> \(Recibido del proveedor, 05\/11\/2026\).*Queda anotado quién lo eliminó/);
  assert.deepEqual(a.orden, ['DELETE /inv/soportes/s1', 'GET /inv/soportes']);
  assert.deepEqual([a.dato().log[0].accion, a.dato().log[0].codigo], ['Soporte eliminado', 'ALC-1']);
  assert.equal(a.el('#sopc').textContent, 'Un soporte');
  a.el('#sopfVer').onchange({ target: { value: 'eliminados' } }); assert.match(t(), /Persona inventada/);
  // Con la lista vieja: otra persona ya lo eliminó, y el Historial no dice que fue esta.
  yaNoEsta = true; const movs = a.dato().log.length; await a.run("ACT.sopEliminar('s9')"); await espera();
  assert.deepEqual([a.dato().log.length, a.avisos.at(-1)], [movs, 'Otra persona ya lo había eliminado.']);
});

test('al cerrar el Inventario se espera lo que esté subiendo, y un archivo solo se abre como PDF o imagen', async () => {
  const src = fs.readFileSync(path.join(PUB, '..', 'js', 'inventario-sistemas.js'), 'utf8'), pasos = [], hijos = [];
  const padre = { insertBefore: (n) => { hijos.unshift(n); n.parentNode = padre; }, removeChild: (x) => { hijos.splice(hijos.indexOf(x), 1); pasos.push('descargada'); } };
  let termino;
  const fr = { id: 'is-frame', style: {}, parentNode: padre, cloneNode: () => ({ style: {}, removeAttribute() {} }), contentWindow: { INV_SOP: { listo: () => { pasos.push('sube'); return new Promise((ok) => { termino = ok; }); } }, INV_STORE: { vaciar: async () => { pasos.push('guarda'); }, hayPendientes: () => false } } };
  hijos.push(fr);
  vm.runInNewContext(src + '\ninventarioSistemasCerrar();', { closeModal() {}, showToast() {}, document: { getElementById: () => fr } });
  await espera(); assert.deepEqual(pasos, ['guarda', 'sube'], 'todavía no se descarga');
  termino(); await espera(); assert.deepEqual(pasos, ['guarda', 'sube', 'guarda', 'descargada'], 'guarda también lo que anotó al terminar');
  const tipos = []; for (const t of ['image/png', 'image/jpeg', 'application/pdf', 'text/html', 'image/svg+xml', undefined]) tipos.push((await API.dataABlob('data:;base64,' + PDF.toString('base64'), t)).type);
  assert.deepEqual(tipos, ['image/png', 'image/jpeg', 'application/pdf', 'application/pdf', 'application/pdf', 'application/pdf']);
});
