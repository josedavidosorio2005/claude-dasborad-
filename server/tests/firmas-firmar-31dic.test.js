// firmas-firmar-31dic.test.js — 31/12/2026 (docs/pendientes.md, punto 68): firmar un acta dentro de SinCo. Personas, elementos y firmas INVENTADOS; S3 falso.
//  - firma solo la persona a la que se le pidió, con su sesión, después de decir que la leyó; en blanco no se puede;
//  - el PDF lo arma el servidor, con la firma, el nombre, la fecha y la hora de Colombia, y guarda su huella: si alguien cambia el archivo, no se entrega;
//  - doble clic o internet cortado: una sola firma; si algo falla o el acta cambia mientras tanto, no queda a medias;
//  - al quedar firmada vale lo mismo que subirla a mano: en un cambio, lo que recibe; «Una sola acta con todo» cierra las que cubre; y ya no se edita.
'use strict';
const { test, before, beforeEach, after } = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const { request, app, db, tokenFor, MASTER_PASSWORD } = require('./helpers');
const E = require('../inv-estado');
const { firmaProblema } = require('../../public/js/firmas-logic.js');

const H = (t) => ({ Authorization: 'Bearer ' + t }), ids = {}, tk = {}, s3 = new Map();
const sha = (b) => crypto.createHash('sha256').update(b).digest('hex');
// Una firma cualquiera: dos rayas largas y un punto. Los números, fáciles de buscar después.
const TRAZOS = [[20.5, 60.5, 70.5, 20.5, 120.5, 70.5, 180.5, 30.5], [25.5, 80.5, 175.5, 78.5], [190.5, 82.5]];
let intentos = 0; const intento = () => 'intento-de-prueba-' + String(++intentos).padStart(4, '0');
let alGuardar = null; // lo que pasa mientras el PDF sube
const CLIENTE = { send: async (c) => {
  if (c.constructor.name === 'GetObjectCommand') return { Body: { transformToByteArray: async () => s3.get(c.input.Key) } };
  if (alGuardar) await alGuardar();
  s3.set(c.input.Key, Buffer.from(c.input.Body)); return {};
} };
function cuenta(user, nombre, rol) {
  ids[user] = Number(db.prepare('INSERT INTO users (nombre, user, rol, active, password_hash, perms, createdAt, debe_cambiar_password, asesorCampana) VALUES (?,?,?,1,?,?,?,0,?)')
    .run(nombre, 'ff_' + user, rol, bcrypt.hashSync('Clave#2026x', 4), '{}', new Date().toISOString(), rol === 'ASESOR' ? 'MOBILIZE' : null).lastInsertRowid);
}
const seccion = (k) => { const f = db.prepare('SELECT valor FROM inv_estado WHERE seccion = ?').get(k); return f ? JSON.parse(f.valor) : []; };
const pon = (k, v) => db.prepare('INSERT INTO inv_estado (seccion, valor, version, actualizadoPor, actualizadoAt) VALUES (?,?,1,?,?) ON CONFLICT(seccion) DO UPDATE SET valor = excluded.valor, version = version + 1').run(k, JSON.stringify(v), 'prueba', '2026-12-31T00:00:00Z');
const PERSONAS = [{ id: 'a1', cedula: '1000000001', nombre: 'PEREZ PRUEBA ANA' }, { id: 'a2', cedula: '1000000002', nombre: 'Beatriz Gómez Prueba' }];
const item = (n, dir = '', comp = 'equipo') => ({ key: 'm' + n + ':' + comp, elem: comp === 'equipo' ? 'Monitor' : 'Mouse', codigo: '3000' + n, desc: 'MARCA MODELO ' + n, serial: 'SER' + n, eqCode: '3000' + n, comp, dir });
const acta = (id, n, persona, mas) => ({ id, numero: 'ACT-2026-000' + n, tipo: 'entrega', fecha: '2026-12-30', agenteId: persona, ...(({ nombre, cedula }) => ({ nombre, cedula }))(PERSONAS.find((p) => p.id === persona)), operacion: 'MOBILIZE', sede: 'Jericó', entrega: 'Técnico Inventado', obs: 'Puesto 12', motivo: '', items: [item(n)], creada: '2026-12-30T10:00', generada: true, generadaEn: '2026-12-30T10:01', firmada: null, ...mas });
const ACTAS = () => [
  acta('u', 9, 'a1', { todo: true, cubre: ['ac1', 'ac2', 'ac3'], items: [item(1), item(2)] }), acta('ac5', 5, 'a1', { items: [item(5)] }), acta('ac4', 4, 'a1', { tipo: 'devolucion' }),
  acta('ca', 6, 'a1', { tipo: 'cambio', items: [item(6, 'devuelve'), item(7, 'recibe'), item(7, 'recibe', 'mouse')] }), acta('ac3', 3, 'a1', { firmada: { fileId: 'papel', fileName: 'papel.pdf', size: 1, fecha: '2026-12-29T08:00' } }), acta('ac2', 2, 'a1'), acta('ac1', 1, 'a1'), acta('b1', 8, 'a2')];
before(async () => {
  cuenta('ana', 'Ana Pérez Prueba', 'ASESOR'); cuenta('bea', 'Beatriz Gómez Prueba', 'CALIDAD'); cuenta('sis', 'Simón Inventado Paz', 'SISTEMAS'); cuenta('cli', 'Cliente Inventado', 'CLIENTES_DASH');
  for (const u of Object.keys(ids)) tk[u] = await tokenFor('ff_' + u, 'Clave#2026x');
  tk.maestro = await tokenFor('admin', MASTER_PASSWORD); app.locals.invS3Cliente = CLIENTE;
});
after(() => { delete process.env.ACTAS_S3_BUCKET; delete app.locals.invS3Cliente; });
beforeEach(async () => {
  process.env.ACTAS_S3_BUCKET = 'prueba'; alGuardar = null; s3.clear();
  for (const t of ['firmas_pedidos', ...E.TABLAS]) db.exec('DELETE FROM ' + t); db.exec("DELETE FROM historial WHERE accion LIKE 'INVENTARIO_%'");
  pon('agentes', PERSONAS); pon('actas', ACTAS());
  for (const [p, u] of [['a1', 'ana'], ['a2', 'bea']]) await request(app).put('/api/inv/enlaces/' + p).set(H(tk.sis)).send({ cuentaId: ids[u] }).expect(201);
});
const pide = async (id) => (await request(app).post('/api/inv/actas/' + id + '/firma').set(H(tk.sis)).send({}).expect(201)).body.firmas[id].id;
const firma = (u, id, mas) => request(app).post('/api/firmas/' + id + '/firmar').set(H(tk[u])).send({ leido: true, intento: intento(), trazos: TRAZOS, ...mas });
const mias = async (u) => (await request(app).get('/api/firmas').set(H(tk[u])).expect(200)).body;
const una = (id) => seccion('actas').find((a) => a.id === id);
const vivos = () => db.prepare('SELECT id FROM inv_archivos WHERE borradoAt IS NULL').all().map((x) => x.id);
const historial = () => db.prepare("SELECT detalle FROM historial WHERE accion = 'INVENTARIO_FIRMA' AND detalle LIKE 'Firmó%'").all().map((x) => x.detalle);
const enColombia = () => new Date(Date.now() - 5 * 3600000).toISOString().slice(0, 16);
// Lo que dice el PDF (sin comprimir): cada texto, con sus letras de siempre.
const dice = (buf) => [...buf.toString('latin1').matchAll(/\(((?:\\.|[^\\)])*)\) Tj/g)].map((m) => m[1].replace(/\\([()\\])/g, '$1'));

test('firmar: el servidor arma el PDF con la firma, el nombre, la fecha y la hora de Colombia, y el acta queda firmada como al subirla a mano', async () => {
  const id = await pide('ac1'); db.exec("UPDATE firmas_pedidos SET pedidoAt = '2026-12-30T15:04:00.000Z'"); const antes = enColombia(), r = await firma('ana', id); assert.equal(r.status, 200, r.body.error); const despues = enColombia();
  assert.deepEqual([r.body.firmas, r.body.firmadas.map((f) => [f.id, f.titulo])], [[], [[id, 'Acta de entrega ACT-2026-0001']]]);
  const a = una('ac1'), [clave, buf] = [...s3][0]; assert.equal(s3.size, 1); assert.match(clave, /^actas\/inventario\/firma-[0-9a-f]{24}-\d+\.pdf$/, 'privado, y la clave no dice de quién es');
  assert.ok(a.firmada.fecha >= antes && a.firmada.fecha <= despues, 'la hora es la de Colombia'); assert.deepEqual({ ...a.firmada, fileId: '', size: 0, fecha: '' }, { fileId: '', fileName: 'ACT-2026-0001_Entrega_PEREZ_PRUEBA_ANA_firmada.pdf', size: 0, fecha: '', sinco: true, nota: 'Firmada en SinCo' });
  assert.deepEqual([vivos(), a.firmada.size], [[a.firmada.fileId], buf.length]);
  assert.deepEqual(seccion('firmas').map((f) => [f.agenteId, f.itemKey, f.fileId, f.actaId, f.fecha]), [['a1', 'm1:equipo', a.firmada.fileId, 'ac1', a.firmada.fecha]]);
  assert.deepEqual([seccion('log')[0]].map((l) => [l.usuario, l.accion, l.codigo, l.detalle]), [['Ana Pérez Prueba (@ff_ana)', 'Acta firmada en SinCo', '1000000001', 'ACT-2026-0001 · 1 elemento(s)']]); assert.deepEqual(historial(), ['Firmó en SinCo: Acta de entrega ACT-2026-0001']);
  const T = dice(buf), [f, h] = a.firmada.fecha.split('T'), cuando = f.split('-').reverse().join('/') + ' ' + h; assert.equal(buf.subarray(0, 5).toString(), '%PDF-');
  for (const t of ['ACT-2026-0001', 'Firmada en SinCo', 'Nombre: PEREZ PRUEBA ANA', 'C.C.: 1000000001', `Fecha: ${cuando} (hora de Colombia)`, 'Fecha: 30/12/2026 10:04 (hora de Colombia)', 'Firmada en SinCo con el usuario ff_ana', 'SER1']) assert.ok(T.includes(t), t);
  assert.ok(T.some((t) => t.startsWith('Pid') && t.endsWith(' (@ff_sis)')), 'y quién la pidió'); assert.ok(!T.some((t) => /____/.test(t)), 'sin espacios por llenar');
  // Lo que se dibujó solo está en el PDF: no queda en la base, ni para usarlo en otra acta.
  const base = JSON.stringify([db.prepare('SELECT * FROM firmas_pedidos').all(), db.prepare('SELECT * FROM inv_estado').all(), db.prepare('SELECT * FROM historial').all()]); assert.ok(!/120\.5|175\.5|trazos/.test(base));
  const p = db.prepare('SELECT * FROM firmas_pedidos').get(); assert.deepEqual([p.estado, p.archivo, p.archivoHuella, p.cerradoPor], ['firmada', a.firmada.fileId, sha(buf), 'Ana Pérez Prueba (@ff_ana)']);
  assert.equal((await request(app).post('/api/inv/actas/ac1/firma').set(H(tk.sis)).send({})).status, 409, 'ya no se le puede pedir otra vez');
});

test('la firma dibujada queda sobre la línea de la persona, entera y sin deformarse', async () => {
  const ACTA = require('../../public/gestion-humana/inventario-acta.js'), { jsPDF } = require('../../public/js/vendor/jspdf-4.2.1.umd.min.js');
  for (const [w, h] of [[300, 120], [900, 60], [40, 200], [1100, 500], [200, 60]]) {
    const L = [], C = [], rayas = []; const F = function (o) { const d = new jsPDF(o), { lines, line, circle } = d; d.lines = (p, x, y, ...z) => { if (p[0][1]) L.push([p, x, y]); return lines.call(d, p, x, y, ...z); }; d.line = (...p) => { if (p[1] === p[3] && p[2] - p[0] < 90 && p[2] - p[0] > 60) rayas.push(p); return line.apply(d, p); }; d.circle = (...p) => { C.push(p); return circle.apply(d, p); }; return d; };
    ACTA.dibujar(F, acta('x', 1, 'a1'), { firma: { trazos: [[0, 0, w, h], [w, 0, 0, h], [w / 2, h / 2]], usuario: 'ana', cuando: '2026-12-31T08:05', pidio: 'Sistemas', pidioCuando: '2026-12-31T08:00' } });
    const [x0, y0, x1] = rayas.at(-1), X = L.flatMap(([p, x]) => [x, x + p[0][0]]), Y = L.flatMap(([p, , y]) => [y, y + p[0][1]]), an = Math.max(...X) - Math.min(...X), al = Math.max(...Y) - Math.min(...Y);
    assert.deepEqual([L.length, C.length], [2, 1], 'las dos rayas y el punto'); assert.ok(Math.min(...X) >= x0 && Math.max(...X) <= x1 && Math.max(...Y) <= y0 && Math.min(...Y) >= y0 - 18, `${w}×${h}: dentro de su espacio`);
    assert.ok(Math.abs(an / al - w / h) < 0.01, 'misma proporción'); assert.ok(Math.abs(an - w * Math.min(64 / w, 16 / h, 0.16)) < 0.01, `${w}×${h}: del tamaño con que se vio, y más pequeña solo si no cabe`); assert.ok(Math.abs((Math.min(...X) + Math.max(...X)) / 2 - (x0 + x1) / 2) < 0.01, 'centrada');
  }
});

test('en blanco, con un punto, con una raya corta, sin decir que la leyó o con datos raros no se firma nada', async () => {
  const id = await pide('ac1'), raro = [[], [[5, 5]], [[0, 0, 25, 3]], [[0, 0, 40, 0]], [[1, 2, 3]], [['a', 'b']], 'x', null, [[0, 0, 1e9, 5]], Array.from({ length: 151 }, () => [0, 0, 90, 90]), [Array.from({ length: 12002 }, (_, i) => i % 300)]];
  for (const t of raro) { const r = await firma('ana', id, { trazos: t }); assert.equal(r.status, 400, JSON.stringify(t).slice(0, 40)); assert.ok(r.body.error.length > 10); }
  for (const mas of [{ leido: false }, { leido: undefined }, { intento: 'corto' }, { intento: undefined }, { nombre: 'Otra' }]) assert.equal((await firma('ana', id, mas)).status, 400, JSON.stringify(mas));
  assert.match((await firma('ana', id, { leido: false })).body.error, /Marca la casilla/); assert.match((await firma('ana', id, { trazos: [] })).body.error, /Falta tu firma/); assert.match((await firma('ana', id, { trazos: [[5, 5]] })).body.error, /solo un punto/);
  assert.deepEqual([s3.size, una('ac1').firmada, (await mias('ana')).firmas.length], [0, null, 1]);
  assert.equal(firmaProblema(TRAZOS), ''); assert.equal(firmaProblema([[10, 50, 60, 10, 90, 60]]), '', 'una firma corta de verdad sirve');
});

test('cada quien firma solo lo suyo: ni Sistemas, ni el administrador, ni otra persona, ni un cliente, ni desde «Ver como»', async () => {
  const id = await pide('ac1'); tk.comoAna = (await request(app).post('/api/admin/ver-como/' + ids.ana).set(H(tk.maestro)).send({})).body.token;
  for (const [u, s] of [['bea', 404], ['sis', 404], ['maestro', 404], ['cli', 403], ['comoAna', 403]]) { const r = await firma(u, id); assert.equal(r.status, s, u); assert.ok(!JSON.stringify(r.body).includes('ACT-')); }
  assert.equal((await request(app).post('/api/firmas/' + id + '/firmar').send({ leido: true, intento: intento(), trazos: TRAZOS })).status, 401); assert.equal((await firma('ana', 'no-existe')).status, 404);
  assert.deepEqual([s3.size, una('ac1').firmada], [0, null]);
  await firma('ana', id).expect(200); const pdf = (u) => request(app).get('/api/firmas/' + id + '/pdf').set(H(tk[u]));
  for (const [u, s] of [['bea', 404], ['sis', 404], ['maestro', 404], ['cli', 403]]) assert.equal((await pdf(u)).status, s, 'la copia: ' + u);
  const r = await pdf('ana'); assert.deepEqual([r.status, r.body.nombre, r.headers['cache-control']], [200, una('ac1').firmada.fileName, 'no-store']); assert.ok(Buffer.from(r.body.base64, 'base64').equals([...s3.values()][0]));
  assert.equal((await request(app).get('/api/firmas/' + await pide('ac2') + '/pdf').set(H(tk.ana))).status, 404, 'sin firmar no hay copia');
});

test('doble clic y reintento por internet cortado: una sola firma, un solo PDF y la misma respuesta; con otra firma, ya está firmada', async () => {
  const id = await pide('ac1'), i = intento(); let suelta; alGuardar = () => new Promise((ok) => { suelta = ok; setTimeout(ok, 400); });
  const [a, b, c] = await Promise.all([firma('ana', id, { intento: i }), firma('ana', id, { intento: i }), firma('ana', id)]); assert.ok(suelta);
  assert.deepEqual([a.status, b.status, c.status].sort(), [200, 200, 409], 'mientras se guarda'); assert.deepEqual([a, b, c].filter((r) => r.status === 200).map((r) => r.body.firmadas.length), [1, 1]);
  const d = await firma('ana', id, { intento: i }); assert.deepEqual([d.status, d.body.firmadas.length], [200, 1], 'la respuesta no llegó y se vuelve a mandar');
  const e = await firma('ana', id); assert.deepEqual([e.status, e.body.error], [409, 'Ya firmaste este documento']);
  assert.deepEqual([s3.size, vivos().length, seccion('firmas').length, seccion('log').length, historial().length], [1, 1, 1, 1, 1]);
  const no = await request(app).post('/api/firmas/' + id + '/desacuerdo').set(H(tk.ana)).send({ motivo: 'tarde' }); assert.equal(no.status, 409);
});

test('si el archivo no se puede guardar, nada queda a medias y se puede volver a firmar', async () => {
  const id = await pide('ac1'), i = intento(); alGuardar = () => { throw new Error('sin red'); };
  const r = await firma('ana', id, { intento: i }); assert.equal(r.status, 502); assert.match(r.body.error, /No se perdió/); assert.deepEqual([una('ac1').firmada, vivos(), (await mias('ana')).firmas.length, historial()], [null, [], 1, []]);
  delete process.env.ACTAS_S3_BUCKET; alGuardar = null; const n = await firma('ana', id, { intento: i }); assert.equal(n.status, 503); assert.match(n.body.error, /Avísale a Sistemas/);
  process.env.ACTAS_S3_BUCKET = 'prueba'; assert.equal((await firma('ana', id, { intento: i })).status, 200);
});

test('si el acta cambia, se elimina, se firma en papel o se anula el pedido mientras el PDF sube, no se firma y el PDF se descarta', async () => {
  const cambia = (f) => () => pon('actas', seccion('actas').flatMap((a) => (a.id === 'ac1' ? f(a) : [a])));
  const casos = { cambió: cambia((a) => [{ ...a, obs: 'otra cosa' }]), eliminada: cambia(() => []), 'en papel': cambia((a) => [{ ...a, firmada: { fileId: 'p' } }]), anulado: () => request(app).post('/api/inv/actas/ac1/firma/anular').set(H(tk.sis)).send({ motivo: 'La firma en papel' }).then(() => {}),
    'no está de acuerdo': () => {} };
  for (const [caso, f] of Object.entries(casos)) {
    pon('actas', ACTAS()); db.exec('DELETE FROM firmas_pedidos'); const id = await pide('ac1'); let no = null;
    alGuardar = caso === 'no está de acuerdo' ? async () => { no = (await request(app).post('/api/firmas/' + id + '/desacuerdo').set(H(tk.ana)).send({ motivo: 'no' })).status; } : f;
    const r = await firma('ana', id); alGuardar = null; if (caso === 'no está de acuerdo') { assert.deepEqual([no, r.status], [409, 200], 'no se cruzan'); continue; }
    assert.equal(r.status, 409, caso); assert.match(r.body.error, /cambió o se anuló/); assert.deepEqual([vivos(), seccion('firmas'), historial()], [[], [], []], caso); const a = una('ac1'); assert.ok(!a || !a.firmada || !a.firmada.sinco, caso);
  }
});

test('un cambio: el PDF firmado queda solo en lo que la persona recibe', async () => {
  await firma('ana', await pide('ca')).expect(200); assert.deepEqual(seccion('firmas').map((f) => f.itemKey), ['m7:equipo', 'm7:mouse']); assert.equal(seccion('log')[0].detalle, 'ACT-2026-0006 · 2 elemento(s)');
});

test('«Una sola acta con todo»: quien firma lee las actas que reúne y, al firmar, se cierran las que siguen pendientes; las demás no cambian', async () => {
  const id = await pide('u'), d = (await request(app).get('/api/firmas/' + id).set(H(tk.ana))).body.documento;
  assert.deepEqual(d.secciones.at(-1), { titulo: 'Actas de entrega que reúne', nota: 'Con tu firma quedan firmadas también estas:', filas: [1, 2, 3].map((n) => ({ titulo: 'ACT-2026-000' + n, detalle: '30/12/2026' })) });
  assert.equal(d.casilla, 'Leí y recibí estos elementos'); await firma('ana', id).expect(200);
  const u = una('u'); for (const n of ['ac1', 'ac2']) assert.deepEqual([una(n).firmada.fileId, una(n).firmada.con, una(n).firmada.nota, una(n).numero], [u.firmada.fileId, 'u', 'Firmada con el acta N.º ACT-2026-0009', 'ACT-2026-000' + n[2]]);
  assert.equal(una('ac3').firmada.fileId, 'papel', 'la que ya estaba firmada en papel sigue con su archivo'); for (const n of ['ac4', 'ac5', 'ca', 'b1']) assert.equal(una(n).firmada, null, n);
  assert.match(seccion('log')[0].detalle, /ACT-2026-0009 · 2 elemento\(s\) · cierra ACT-2026-0001, ACT-2026-0002/); assert.deepEqual(historial(), ['Firmó en SinCo: Acta de entrega ACT-2026-0009. Con ella quedaron firmadas ACT-2026-0001, ACT-2026-0002']);
  // Si antes de firmar se elimina una de las que reúne, lo que leyó ya no es lo que dice la hoja: se pide otra vez.
  pon('actas', ACTAS()); db.exec('DELETE FROM firmas_pedidos'); const otro = await pide('u'); pon('actas', ACTAS().filter((a) => a.id !== 'ac2')); assert.equal((await firma('ana', otro)).status, 409);
});

test('la devolución dice «devolví», y un acta de cambio separa lo que devuelve de lo que recibe', async () => {
  const lee = async (a) => (await request(app).get('/api/firmas/' + await pide(a)).set(H(tk.ana))).body.documento, d = await lee('ac4'), c = await lee('ca');
  assert.deepEqual([d.casilla, d.secciones.map((s) => s.titulo)], ['Leí y devolví estos elementos', ['Elementos que devuelves']]); assert.match(d.texto, /hace devolución de los elementos/);
  assert.deepEqual(c.secciones.map((s) => [s.titulo, s.filas.map((f) => f.titulo)]), [['Elementos que devuelves', ['Monitor · 30006']], ['Elementos que recibes', ['Monitor · 30007', 'Mouse · 30007']]]); assert.match(c.secciones[1].filas[1].detalle, /Del equipo 30007/);
});

test('una firmada en SinCo no se edita: ni lo que dice ni su archivo. Quitarle la firma o eliminarla sigue igual', async () => {
  await firma('ana', await pide('ac1')).expect(200);
  const guarda = (f, mas) => { const v = db.prepare("SELECT valor, version FROM inv_estado WHERE seccion = 'actas'").get(); return request(app).put('/api/inv/estado').set(H(tk.sis)).send({ ...mas, cambios: { actas: { version: v.version, valor: JSON.stringify(JSON.parse(v.valor).flatMap((a) => (a.id === 'ac1' ? f(a) : [a]))) } } }); };
  for (const f of [(a) => [{ ...a, obs: 'cambiada' }], (a) => [{ ...a, fecha: '2026-01-01' }], (a) => [{ ...a, items: [] }], (a) => [{ ...a, agenteId: 'a2' }], (a) => [{ ...a, firmada: { ...a.firmada, fileId: 'otro' } }], (a) => [{ ...a, firmada: { ...a.firmada, sinco: undefined } }]]) { const r = await guarda(f); assert.equal(r.status, 422); assert.match(r.body.error, /ACT-2026-0001 ya está firmada en SinCo/); }
  assert.equal(una('ac1').obs, 'Puesto 12'); await guarda((a) => [{ ...a, tecnico: '' }]).expect(200);
  await guarda((a) => [{ ...a, obs: 'como en la copia' }], { copia: true }).expect(200); assert.equal(una('ac1').obs, 'como en la copia', '«Restaurar copia» vuelve a lo que había');
  await guarda((a) => [{ ...a, firmada: null }]).expect(200); assert.equal((await request(app).get('/api/inv/firmas').set(H(tk.sis))).body.firmas.ac1.estado, 'firmada'); assert.match(await pide('ac1'), /^[A-Za-z0-9_-]{22}$/, 'sin la firma, se le puede pedir otra vez');
  await firma('ana', (await mias('ana')).firmas[0].id).expect(200); await guarda(() => []).expect(200);
});

test('si alguien cambia el PDF guardado, no se entrega: ni a Sistemas ni a quien firmó', async () => {
  const id = await pide('ac1'); await firma('ana', id).expect(200); const f = una('ac1').firmada.fileId, trae = () => request(app).get('/api/inv/archivos/' + f).set(H(tk.sis)), suya = () => request(app).get('/api/firmas/' + id + '/pdf').set(H(tk.ana));
  assert.deepEqual([(await trae()).status, (await suya()).status], [200, 200]);
  const k = [...s3.keys()][0], otro = Buffer.from(s3.get(k)); otro[otro.length - 20] ^= 1; s3.set(k, otro);
  for (const r of [await trae(), await suya()]) { assert.equal(r.status, 409); assert.match(r.body.error, /no es el que se firmó/); assert.equal(r.body.base64, undefined); }
  // Los que se suben a mano no tienen huella: siguen como siempre.
  const b64 = Buffer.from('%PDF-1.4 papel').toString('base64'); await request(app).post('/api/inv/archivos').set(H(tk.sis)).send({ id: 'papel1', nombre: 'papel.pdf', base64: b64 }).expect(201); assert.equal((await request(app).get('/api/inv/archivos/papel1').set(H(tk.sis))).status, 200);
});
