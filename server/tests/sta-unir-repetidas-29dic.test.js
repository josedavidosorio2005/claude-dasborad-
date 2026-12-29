// sta-unir-repetidas-29dic.test.js — Unir autorizaciones repetidas y cambiar la entidad de un caso de Gestión STA (decisión de Edwin, 29/12/2026).
// La misma autorización en dos casos, uno con los ceros de adelante y otro sin ellos. Con datos INVENTADOS:
//  - se queda el que tiene los ceros, con todas las gestiones y citas de los dos; no se pierde ninguna;
//  - «Revisar» no escribe; unir exige motivo, la firma de la revisión y un respaldo completo; todo o nada;
//  - el otro queda retirado con «Unido a …» y las cargas ya no lo toman por un caso aparte;
//  - «Revertir» deja los dos como estaban, y lo que se hizo después se queda en el que se quedó;
//  - la entidad: cambia solo ese dato y una carga no la devuelve;
//  - solo el administrador completo.
// La parte del navegador corre la app PUBLICADA completa, con un DOM mínimo, contra la ruta real (sta-app-dom.js).
'use strict';
const { test, before } = require('node:test');
const assert = require('node:assert/strict');
const bcrypt = require('bcryptjs');
const { request, app, db, tokenFor, MASTER_PASSWORD } = require('./helpers');
const eliminarCarga = require('./sta-eliminar');
const { subirCarga } = require('./carga-revisada');
const STA = require('../orlant-sta');
const UNIR = require('../orlant-sta-unir');
const ruta = require('../routes/orlant-sta');
const { montar, XLSX } = require('./sta-app-dom');

const H = (t) => ({ Authorization: 'Bearer ' + t }), B = '/api/orlant/sta', COL = 'Numero Autorizacion';
const ok = (r, que) => { assert.equal(r.status, 200, (que || '') + ' ' + JSON.stringify(r.body).slice(0, 300)); return r.body; };
const real = (n) => '000' + n, POR = 'Prueba Inventada';
const fila = (n, mas) => Object.assign({ 'Fecha Ingreso Sta': '2026-11-10 08:00:00', Entidad: 'ENTIDAD UNO', [COL]: n, Estado: 'En proceso', 'Descripcion Cups': 'CUPS INVENTADO', 'Fecha Autorizacion': '2026-11-01 00:00:00', 'Fecha Expiracion': '2026-12-31 00:00:00', Servicio: 'SERVICIO INVENTADO' }, mas);
let admin, sup, cli, ger, sis, tA, tB, idA, idB;
// Desde la v1.424.0 una carga no crea el segundo: los repetidos son de antes, así que aquí entran directo a la tabla.
const meter = (n, mas, fecha) => { db.prepare("INSERT INTO sta_casos (campana, numero, datos, cargaId, cargaFecha, estado) VALUES ('ORLANT', ?, ?, 1, ?, 'pendiente')").run(n, JSON.stringify(fila(n, mas)), fecha || '2026-11-23 08:00:00'); return n; };
const enCol = (f) => new Date(Date.parse(f.replace(' ', 'T') + 'Z') + 5 * 3600e3); // esa hora de Colombia
// Una gestión de una asesora en esa fecha. Si el caso ya estaba gestionado, el supervisor lo regresa antes.
function gestionar(n, quien, fecha, tipi, mas) {
  const r = caso(n), rell = r.rell && JSON.parse(r.rell);
  if (r.estado === 'gestionado' && !(rell && rell.estado === 'pendiente' && r.agenteId === quien)) STA.regresarGestionados(db, { numeros: [n], por: POR });
  if (caso(n).estado === 'pendiente') db.prepare('UPDATE sta_casos SET agenteId = ?, asignado = ? WHERE numero = ?').run(quien, fecha.slice(0, 10) + ' 07:00:00', n);
  return STA.codificar(db, quien, n, Object.assign({ tipi, obs: 'obs ' + n + ' ' + fecha }, tipi === 'Agendado' ? { citas: 1 } : {}, mas), enCol(fecha));
}
// Un cambio de Estado de antes del 28/12 (desde ese día, «Actualizar estado» y las cargas dejan aparte un número repetido).
function cambiarEstado(n, a, fecha) {
  const r = caso(n), d = JSON.parse(r.datos), e = STA.efectoEstado(r, a) || r;
  db.prepare('UPDATE sta_casos SET datos = ?, hist = ?, estado = ?, agenteId = ?, asignado = ?, rell = ? WHERE id = ?')
    .run(JSON.stringify(Object.assign({}, d, { Estado: a })), JSON.stringify(l(r.hist).concat([{ fecha, de: d.Estado, a, origen: 'actualizar', por: POR }])), e.estado, e.agenteId, e.asignado, e.rell || null, r.id);
}
const caso = (n) => db.prepare("SELECT * FROM sta_casos WHERE campana = 'ORLANT' AND numero = ?").get(n), porId = (id) => db.prepare('SELECT * FROM sta_casos WHERE id = ?').get(id);
const gest = (n) => db.prepare('SELECT * FROM sta_gestiones WHERE numero = ? ORDER BY fg, id').all(n);
const estadoDe = (n) => JSON.parse(caso(n).datos).Estado, l = (t) => (t ? JSON.parse(t) : []);
const tabla = (t) => db.prepare(`SELECT * FROM ${t} ORDER BY id`).all();
const casosYGestiones = () => ({ casos: tabla('sta_casos'), gestiones: tabla('sta_gestiones') });
const foto = () => Object.assign(casosYGestiones(), { retiros: tabla('sta_retiros'), uniones: tabla('sta_uniones'), movs: tabla('sta_movimientos'), config: db.prepare('SELECT * FROM sta_config').all(), historial: db.prepare('SELECT COUNT(*) n FROM historial').get().n });
const historial = (accion) => db.prepare('SELECT detalle, actor FROM historial WHERE accion = ? ORDER BY id DESC').get(accion);
const unir = (cuerpo, t) => request(app).post(B + '/uniones').set(H(t || admin)).send(Object.assign({ motivo: 'Es la misma autorización (inventado)' }, cuerpo));
const pareja = (corto, mas) => Object.assign({ seVa: corto, queda: real(corto) }, mas);
const lista = async () => ok(await request(app).get(B + '/uniones').set(H(admin)));
async function hacer(corto) { const v = ok(await unir(pareja(corto, { dryRun: true }))); return ok(await unir(pareja(corto, { firma: v.firma }))); }
const revertir = (id, cuerpo, t) => request(app).post(B + '/uniones/' + id + '/revertir').set(H(t || admin)).send(cuerpo || {});
const cargar = async (filas, nombre) => ok(await subirCarga(B + '/cargas', H(sup), { archivo: nombre || 'base inventada.xlsx', columnas: STA.CAMPOS, filas }), nombre);
const respaldos = [];
const respaldar = async (carpeta) => { respaldos.push(carpeta); return 'respaldo-inventado.db'; };
ruta.respaldar = respaldar;

before(async () => {
  STA.asegurarTablas(db);
  const crear = (user, nombre, rol, perms, camp) => Number(db.prepare('INSERT INTO users (nombre, user, rol, active, password_hash, perms, asesorCampana, createdAt, debe_cambiar_password) VALUES (?,?,?,1,?,?,?,?,0)')
    .run(nombre, user, rol, bcrypt.hashSync('Clave#2026x', 4), JSON.stringify(perms), camp || null, new Date().toISOString()).lastInsertRowid);
  crear('uni_sup', 'Líder Inventada Uni', 'SUPERVISOR', { campana_ORLANT: true, cliente_ORLANT: true });
  crear('uni_cli', 'Cliente Inventado Uni', 'CLIENTES_DASH', { ClientesDash: true, cliente_ORLANT: true });
  crear('uni_ger', 'Gerencia Inventada Uni', 'GERENCIA', { cliente_ORLANT: true, campana_ORLANT: true });
  crear('uni_sis', 'Sistemas Inventado Uni', 'SISTEMAS', { ClientesDash: true, cargarDatos: true, cliente_ORLANT: true, campana_ORLANT: true });
  idA = crear('uni_a', 'Asesora Inventada Uni A', 'ASESOR', { campana_ORLANT: true }, 'ORLANT'); idB = crear('uni_b', 'Asesora Inventada Uni B', 'ASESOR', { campana_ORLANT: true }, 'ORLANT');
  admin = await tokenFor('admin', MASTER_PASSWORD);
  [sup, cli, ger, sis, tA, tB] = await Promise.all(['uni_sup', 'uni_cli', 'uni_ger', 'uni_sis', 'uni_a', 'uni_b'].map((u) => tokenFor(u, 'Clave#2026x')));
  await cargar([fila('932-1234567890'), fila('5550001', { Entidad: 'ENTIDAD DOS' }), fila('5550002')], 'primera.xlsx'); // no tienen nada que ver
});

// Como los dos casos reales: uno con 3 gestiones contra 2 de la misma asesora, y otro con el Estado cambiado solo en el que no tiene los ceros.
const UNO = '7800001', DOS = '7800002';
const antes = {};
test('las parejas repetidas: qué hay en cada una y por qué no se puede, si no se puede', async () => {
  meter(UNO); meter(real(UNO), {}, '2026-11-27 08:00:00');
  gestionar(UNO, idA, '2026-11-24 09:29:00', 'No contesta'); gestionar(real(UNO), idA, '2026-12-01 15:14:00', 'Rechaza'); gestionar(UNO, idA, '2026-12-01 15:17:00', 'No contesta');
  gestionar(real(UNO), idA, '2026-12-07 17:15:00', 'Rechaza'); gestionar(UNO, idA, '2026-12-23 07:05:00', 'Rechaza');
  meter(DOS); meter(real(DOS)); gestionar(real(DOS), idB, '2026-11-23 14:15:00', 'Ya agendado'); gestionar(DOS, idA, '2026-11-25 11:25:00', 'Ya agendado');
  cambiarEstado(DOS, 'Anulada', '2026-12-03 16:34:00');
  meter('7800003'); meter(real('7800003')); gestionar('7800003', idA, '2026-12-02 10:00:00', 'No contesta'); // el otro sigue pendiente
  for (const n of ['7800004', '07800004', '0007800004']) { meter(n); gestionar(n, idA, '2026-12-02 11:00:00', 'No contesta'); }
  Object.assign(antes, foto());
  const L = await lista(); assert.deepEqual(L.uniones, []);
  assert.deepEqual(L.repetidas.map((p) => [p.seVa, p.queda, p.porQueNo]), [[UNO, real(UNO), ''], [DOS, real(DOS), ''], ['7800003', '0007800003', 'Solo se unen dos casos ya gestionados: 0007800003 no lo está'], ['7800004', '0007800004', 'Este número está en 3 casos: solo se unen de a dos']]);
  assert.deepEqual(L.repetidas[0].casos.map((c) => [c.numero, c.gestiones, c.asesora, c.ultima.fg]), [[UNO, 3, 'Asesora Inventada Uni A', '2026-12-23 07:05:00'], [real(UNO), 2, 'Asesora Inventada Uni A', '2026-12-07 17:15:00']]);
  assert.deepEqual(foto(), antes, 'mirar no cambia nada');
});

test('revisar no escribe nada y dice exactamente lo que va a pasar', async () => {
  const v = ok(await unir(pareja(UNO, { dryRun: true })));
  assert.match(v.mensaje, /^Revisión \(no se cambió nada\): 7800001 se uniría a 0007800001, que quedaría con 5 gestiones, 0 citas y Estado «En proceso»$/);
  assert.deepEqual([v.unido.gestiones, v.unido.estado, v.unido.ultima.fg, v.difieren, 'unionId' in v], [5, 'En proceso', '2026-12-23 07:05:00', [], false]);
  assert.deepEqual(v.unido.lista.map((g) => [g.fg, g.tipi, g.de]), [['2026-11-24 09:29:00', 'No contesta', 'seVa'], ['2026-12-01 15:14:00', 'Rechaza', 'queda'], ['2026-12-01 15:17:00', 'No contesta', 'seVa'], ['2026-12-07 17:15:00', 'Rechaza', 'queda'], ['2026-12-23 07:05:00', 'Rechaza', 'seVa']]);
  // En las gráficas de diciembre los dos contaban su última; ahora cuenta una sola.
  assert.deepEqual(v.cambian, [{ mes: '2026-12', tipi: 'Rechaza', asesora: 'Asesora Inventada Uni A', antes: 2, despues: 1, citasAntes: 0, citasDespues: 0 }]);
  const d = ok(await unir(pareja(DOS, { dryRun: true })));
  assert.deepEqual([d.unido.gestiones, d.unido.estado, d.unido.estadoDe, d.unido.asesora, d.unido.ultima.fg], [2, 'Anulada', 'seVa', 'Asesora Inventada Uni A', '2026-11-25 11:25:00']);
  assert.deepEqual(d.cambian, [{ mes: '2026-11', tipi: 'Ya agendado', asesora: 'Asesora Inventada Uni B', antes: 1, despues: 0, citasAntes: 0, citasDespues: 0 }]);
  for (const x of [v, d]) assert.deepEqual(['casos', 'gestionados', 'guardadas', 'citas', 'agendas', 'citasGuardadas', 'pendientes', 'sinAsignar', 'fuera'].map((k) => x.cifras.despues[k] - x.cifras.antes[k]), [-1, -1, 0, 0, 0, 0, 0, 0, 0]);
  assert.deepEqual([foto(), respaldos], [antes, []]);
});

test('unir: sin motivo, sin revisar o si algo cambió, no hace nada; sin respaldo, tampoco', async () => {
  const v = ok(await unir(pareja(UNO, { dryRun: true })));
  const no = async (cuerpo, status, msg) => { const r = await unir(cuerpo); assert.equal(r.status, status, JSON.stringify(r.body)); assert.match(r.body.error, msg); };
  await no(pareja(UNO, { firma: v.firma, motivo: '  ' }), 400, /Escribe el motivo/);
  await no(pareja(UNO), 409, /Los casos cambiaron desde la revisión: no se unió nada/);
  await no(pareja(UNO, { firma: 'otra' }), 409, /no se unió nada/);
  await no(pareja(UNO, { firma: v.firma, motivo: 'x'.repeat(201) }), 400, /muy largo/);
  await no({ seVa: UNO, queda: real(DOS), dryRun: true }, 400, /no es el mismo número/);
  await no({ seVa: real(UNO), queda: UNO, dryRun: true }, 400, /no empieza por cero/);
  await no({ seVa: 7800001, queda: real(UNO), dryRun: true }, 400, /como texto/);
  await no(pareja('7800009', { dryRun: true }), 409, /ya no están repetidos/);
  await no(pareja('7800003', { dryRun: true }), 409, /ya gestionados: 0007800003 no lo está/);
  await no(pareja('7800004', { dryRun: true }), 409, /está en 3 casos/);
  assert.deepEqual([foto(), respaldos], [antes, []], 'ningún respaldo de más y nada escrito');
  db.prepare("UPDATE sta_casos SET obs = 'otra' WHERE numero = ?").run(UNO); await no(pareja(UNO, { firma: v.firma }), 409, /Vuelve a revisar/);
  db.prepare('UPDATE sta_casos SET obs = ? WHERE numero = ?').run(antes.casos.find((c) => c.numero === UNO).obs, UNO);
  ruta.respaldar = async () => { throw new Error('disco inventado'); };
  await no(pareja(UNO, { firma: v.firma }), 500, /No se pudo hacer el respaldo de la base: no se unió nada/); ruta.respaldar = respaldar;
  const f = foto(); assert.deepEqual([f.casos, f.gestiones, f.uniones], [antes.casos, antes.gestiones, antes.uniones]);
});

test('unir: quedan las 5 gestiones, una por una, y el otro queda retirado con «Unido a …»', async () => {
  const s0 = caso(UNO), q0 = caso(real(UNO)), rev = ok(await request(app).get(B + '/estado').set(H(sup))), g0 = gest(UNO).concat(gest(real(UNO))).sort((a, b) => a.id - b.id);
  const r = await hacer(UNO); assert.deepEqual([r.respaldo, respaldos], ['respaldo-inventado.db', ['antes-de-unir-sta']]);
  assert.equal(r.mensaje, '7800001 se unió a 0007800001, que quedó con 5 gestiones, 0 citas y Estado «En proceso»');
  const q = caso(real(UNO)), s = caso(UNO);
  assert.deepEqual([q.id, q.agenteId, q.estado, q.tipi, q.fg, q.obs, q.asignado, q.cargaId, q.cargaFecha, q.retiroId], [q0.id, idA, 'gestionado', s0.tipi, '2026-12-23 07:05:00', s0.obs, s0.asignado, q0.cargaId, q0.cargaFecha, null]);
  assert.equal(q.datos, q0.datos, 'los datos de la base son los que tenía');
  assert.deepEqual(l(q.prev).map((p) => [p.fg, p.tipi, p.agente, p.obs]), [['2026-11-24 09:29:00', 'No contesta', idA, 'obs 7800001 2026-11-24 09:29:00'], ['2026-12-01 15:14:00', 'Rechaza', idA, 'obs 0007800001 2026-12-01 15:14:00'], ['2026-12-01 15:17:00', 'No contesta', idA, 'obs 7800001 2026-12-01 15:17:00'], ['2026-12-07 17:15:00', 'Rechaza', idA, 'obs 0007800001 2026-12-07 17:15:00']]);
  const h = l(q.hist).pop(); assert.deepEqual([h.origen, h.unido, h.de, h.a], ['union', UNO, 'En proceso', 'En proceso']);
  // Cada gestión guardada sigue siendo la misma; solo cambió el número de las 3.
  assert.deepEqual([gest(UNO), gest(real(UNO)).sort((a, b) => a.id - b.id)], [[], g0.map((g) => Object.assign({}, g, { numero: real(UNO) }))]);
  assert.deepEqual(Object.assign({}, s, { retiroId: null }), s0, 'el que se fue conserva todo lo suyo');
  const rt = db.prepare('SELECT * FROM sta_retiros WHERE id = ?').get(s.retiroId); assert.deepEqual([rt.motivo, rt.retirados, rt.respaldo, rt.devueltoAt], ['Unido a 0007800001. Es la misma autorización (inventado)', 1, 'respaldo-inventado.db', null]);
  const L = await lista(); assert.deepEqual(L.uniones.map((u) => [u.seVa, u.queda, u.gestiones, u.revertidaAt]), [[UNO, real(UNO), 3, null]]); assert.equal(L.repetidas.some((p) => p.seVa === UNO), false);
  assert.match(historial('STA_UNIR').detalle, /^ORLANT · unión \d+: 7800001 \(3 gestiones\) se unió a 0007800001 \(2 gestiones\), que quedó con 5 gestiones, 0 citas y Estado «En proceso» · motivo: Es la misma autorización \(inventado\) · casos (\d+) → \d+, gestiones guardadas \d+, citas \d+ · respaldo respaldo-inventado\.db/);
  const m = db.prepare('SELECT motivo, detalle, queda FROM sta_movimientos ORDER BY id DESC').get(); assert.deepEqual([m.motivo, m.detalle, m.queda], ['unir', 'Unido a 0007800001', 'retirado']);
  // Una pantalla abierta desde antes: la lectura parcial saca el que se fue y trae el otro con sus 5; queda igual que una recién abierta.
  const p = ok(await request(app).get(B + `/estado?desde=${rev.rev}&epoca=${rev.epoca}`).set(H(sup))), todo = ok(await request(app).get(B + '/estado').set(H(sup)));
  assert.deepEqual([p.parcial, p.borrados, p.casos.map((c) => [c._id, c._ng])], [true, [UNO], [[real(UNO), 5]]]); assert.deepEqual(p.casos[0], todo.casos.find((c) => c._id === real(UNO)));
  // Quien lo tenía abierto con el número sin ceros llega al que se quedó.
  assert.equal(ok(await request(app).get(B + '/casos/' + UNO + '/gestiones').set(H(sup))).gestiones.length, 5);
  assert.equal((await unir(pareja(UNO, { dryRun: true }))).status, 409, 'no se une dos veces');
});

test('unir con el Estado del otro: queda «Anulada», con las 2 gestiones y la asesora de la última', async () => {
  const s0 = caso(DOS), q0 = caso(real(DOS)); await hacer(DOS); const q = caso(real(DOS));
  assert.deepEqual([estadoDe(real(DOS)), q.agenteId, q.fg, l(q.prev).map((p) => [p.fg, p.agente]), gest(real(DOS)).length], ['Anulada', idA, '2026-11-25 11:25:00', [['2026-11-23 14:15:00', idB]], 2]);
  assert.deepEqual(l(q.hist).map((h) => [h.origen, h.de, h.a]), [['actualizar', 'En proceso', 'Anulada'], ['union', 'Anulada', 'Anulada']], 'el informe de cambios de Estado conserva el que tenía el otro');
  assert.deepEqual(db.prepare("SELECT de, a, estaba, queda, motivo FROM sta_movimientos WHERE numero = ? ORDER BY id DESC").get(real(DOS)), { de: 'Asesora Inventada Uni B', a: 'Asesora Inventada Uni A', estaba: 'gestionado', queda: 'gestionado', motivo: 'unir' });
  assert.deepEqual([s0.id, q0.id], [caso(DOS).id, q.id]);
});

test('el retiro de una unión no se devuelve por la lista de retiros: se revierte la unión', async () => {
  const rs = ok(await request(app).get(B + '/retiros').set(H(admin))).retiros; assert.deepEqual(rs.slice(0, 2).map((r) => r.deUnion), [true, true]);
  const f = foto(), r = await request(app).post(B + '/retiros/' + rs[0].id + '/devolver').set(H(admin)).send({}); assert.equal(r.status, 409); assert.match(r.body.error, /se unió a otro: se devuelve con «Revertir»/); assert.deepEqual(foto(), f);
});

test('revertir: los dos casos y sus gestiones quedan exactamente como estaban', async () => {
  const L = (await lista()).uniones, f = foto();
  const v = ok(await revertir(L[1].id, { dryRun: true })); assert.match(v.mensaje, /^Revisión \(no se cambió nada\): 7800001 volvería a ser un caso aparte, con 3 gestiones; 0007800001 quedaría con 2$/); assert.deepEqual(foto(), f, 'revisar no escribe');
  for (const u of L) ok(await revertir(u.id));
  assert.deepEqual(casosYGestiones(), { casos: antes.casos, gestiones: antes.gestiones });
  assert.match(historial('STA_UNION_REVERTIR').detalle, /^ORLANT · unión \d+: 7800001 volvió con 3 gestiones y 0007800001 quedó con 2 gestiones · casos \d+ → \d+, gestiones guardadas \d+, citas \d+/);
  const D = await lista(); assert.ok(D.uniones.every((u) => u.revertidaAt && u.revertidaPor)); assert.deepEqual(D.repetidas.slice(0, 2).map((p) => p.seVa), [UNO, DOS]);
  assert.deepEqual(ok(await request(app).get(B + '/retiros').set(H(admin))).retiros.slice(0, 2).map((r) => [r.devueltos, r.actuales, !!r.devueltoAt]), [[1, 0, true], [1, 0, true]]);
  const r = await revertir(L[0].id); assert.equal(r.status, 409); assert.match(r.body.error, /ya se revirtió/); assert.equal((await revertir('999999')).status, 404); assert.equal((await revertir('abc')).status, 400);
});

test('después de unir, la base del día reconoce el número con los ceros o sin ellos, y no crea ni deja nada aparte', async () => {
  const n = async (f, nombre) => { const r = await cargar(f, nombre); return [r.nuevos, r.aparte || 0]; };
  assert.deepEqual(await n([fila(UNO, { Estado: 'En proceso' })], 'antes.xlsx'), [0, 1], 'repetida: hoy queda aparte');
  await hacer(UNO); const id = caso(real(UNO)).id;
  assert.deepEqual(await n([fila(UNO, { Estado: 'Sin contacto' })], 'sin ceros.xlsx'), [0, 0]); assert.deepEqual([estadoDe(real(UNO)), estadoDe(UNO)], ['Sin contacto', 'En proceso']);
  assert.deepEqual(await n([fila(real(UNO), { Estado: 'En proceso' })], 'con ceros.xlsx'), [0, 0]); assert.equal(estadoDe(real(UNO)), 'En proceso');
  ok(await request(app).post(B + '/estados').set(H(sup)).send({ archivo: 'e.xlsx', filas: [{ numero: UNO, estado: 'Cumplida' }] })); assert.deepEqual([estadoDe(real(UNO)), caso(real(UNO)).id, gest(real(UNO)).length], ['Cumplida', id, 5]);
  // Retirarlo por el número sin ceros retira el que se quedó, y una base que lo traiga lo reactiva a él.
  const ret = ok(await request(app).post(B + '/retiros').set(H(admin)).send({ archivo: 'r.xlsx', numeros: [UNO], motivo: 'inventado', conservarGestionados: false })); assert.deepEqual([ret.retirados, !!caso(real(UNO)).retiroId], [1, true]);
  const u = (await lista()).uniones[0], no = await revertir(u.id); assert.equal(no.status, 409); assert.match(no.body.error, /está retirado: devuelve primero ese retiro/);
  ok(await subirCarga(B + '/cargas', H(sup), { archivo: 'vuelve.xlsx', columnas: STA.CAMPOS, filas: [fila(UNO)], reactivar: true })); assert.deepEqual([caso(real(UNO)).retiroId, !!caso(UNO).retiroId, gest(real(UNO)).length], [null, true, 5]);
  // Con el Estado y la carga cambiados después de unir, revertir devuelve el otro como estaba y deja lo nuevo en el que se quedó.
  const s0 = antes.casos.find((c) => c.numero === UNO), hoy = estadoDe(real(UNO)); ok(await revertir(u.id));
  assert.deepEqual(caso(UNO), s0); assert.deepEqual([estadoDe(real(UNO)), gest(UNO).length, gest(real(UNO)).length, l(caso(real(UNO)).prev).length], [hoy, 3, 2, 1]);
});

test('lo que se hace después de unir no se pierde al revertir: se queda en el que se quedó', async () => {
  const C = '7800005'; meter(C); meter(real(C)); gestionar(real(C), idB, '2026-11-20 09:00:00', 'Agendado', { citas: 2 }); gestionar(C, idA, '2026-11-26 09:00:00', 'Agendado', { citas: 3 });
  const s0 = caso(C), r = await hacer(C); assert.deepEqual([r.unido.citas, caso(real(C)).citas, gest(real(C)).reduce((x, g) => x + g.citas, 0)], [5, 3, 5]);
  // Las dos son de noviembre: cuenta la última, así que las citas del mes pasan de 5 a 3. La revisión lo dijo.
  assert.deepEqual(r.cambian.map((c) => [c.asesora, c.antes, c.despues, c.citasAntes, c.citasDespues]), [['Asesora Inventada Uni B', 1, 0, 2, 0]]); assert.equal(r.cifras.antes.citas - r.cifras.despues.citas, 2); assert.equal(r.cifras.antes.citasGuardadas, r.cifras.despues.citasGuardadas);
  gestionar(real(C), idB, '2026-12-28 10:00:00', 'No contesta'); // el supervisor lo regresó y otra asesora lo gestionó
  const u = (await lista()).uniones[0], v = ok(await revertir(u.id, { dryRun: true })); assert.match(v.mensaje, /0007800005 quedaría con 2 \(1 es posterior a la unión\)$/);
  ok(await revertir(u.id)); assert.deepEqual(caso(C), s0);
  const q = caso(real(C)); assert.deepEqual([q.fg, q.agenteId, q.tipi, l(q.prev).map((p) => [p.fg, p.citas]), gest(real(C)).map((g) => g.fg)], ['2026-12-28 10:00:00', idB, 'No contesta', [['2026-11-20 09:00:00', 2]], ['2026-11-20 09:00:00', '2026-12-28 10:00:00']]);
});

test('si después de unir se elimina la carga del que se quedó, el otro se puede devolver y una base no choca con él', async () => {
  const C = '7800006'; const cg = (await cargar([fila(real(C))], 'con seis.xlsx')).cargaId || db.prepare('SELECT MAX(id) n FROM sta_cargas').get().n; meter(C); gestionar(real(C), idB, '2026-12-02 09:00:00', 'Rechaza'); gestionar(C, idA, '2026-12-03 09:00:00', 'Rechaza');
  const s0 = caso(C); await hacer(C); const u = (await lista()).uniones[0];
  ok(await eliminarCarga(cg, H(sup))); assert.equal(caso(real(C)), undefined);
  const v = ok(await revertir(u.id, { dryRun: true })); assert.match(v.mensaje, /7800006 volvería a ser un caso aparte, con 1 gestión; 0007800006 ya no está en la base$/);
  assert.equal((await cargar([fila(C)], 'otra vez.xlsx')).nuevos, 1); assert.deepEqual([!!caso(real(C)), gest(real(C)).length, !!caso(C).retiroId], [true, 2, true], 'entra con el número del que se quedó y encuentra sus gestiones');
  ok(await revertir(u.id)); assert.deepEqual([caso(C), gest(C).length, gest(real(C)).length], [s0, 1, 1]);
});

test('60 parejas al azar: ninguna gestión ni cita se pierde, y revertir las deja idénticas', () => {
  let x = 20261229; const azar = (n) => { x = (x * 1103515245 + 12345) % 2147483648; return Math.floor((x / 2147483648) * n); };
  const TIPIS = ['Agendado', 'No contesta', 'Rechaza', 'Número errado', 'Volver a llamar'], ESTADOS = ['En proceso', 'Sin contacto', 'Anulada', 'Cumplida'];
  const P = Array.from({ length: 60 }, (_, i) => String(7900100 + i));
  for (const c of P) {
    const dos = [c, real(c)]; dos.forEach((n) => meter(n, { Estado: ESTADOS[azar(2)] }, `2026-11-${10 + azar(15)} 08:00:00`));
    let dia = 0; const citas = {};
    for (let k = 0, m = 2 + azar(6); k < m; k++) {
      const n = k < 2 ? dos[k] : dos[azar(2)], t = TIPIS[azar(TIPIS.length)]; dia += azar(4);
      const f = new Date(Date.UTC(2026, 9, 5 + dia * 2, 9 + k, azar(60))).toISOString().slice(0, 19).replace('T', ' ');
      gestionar(n, azar(2) ? idA : idB, f, t, t === 'Agendado' ? { citas: 1 + azar(3) } : t === 'Volver a llamar' ? { cuando: '2027-01-15 09:00' } : {}); citas[n] = 1;
    }
    for (const n of dos) if (azar(3) === 0) cambiarEstado(n, ESTADOS[azar(4)], `2026-12-${10 + azar(15)} 16:00:00`);
  }
  const f0 = casosYGestiones(), claves = (r) => l(r.prev).concat(r.fg ? [{ fg: r.fg, tipi: r.tipi, agente: r.agenteId, citas: r.citas }] : []).map((g) => [g.fg, g.tipi, g.agente, g.citas].join('|')), hechas = [];
  for (const c of P) {
    const s = caso(c), q = caso(real(c)), v = UNIR.unir(db, pareja(c, { por: POR, dryRun: true })), r = UNIR.unir(db, pareja(c, { por: POR, motivo: 'azar', firma: v.firma, respaldo: 'x' })), u = caso(real(c));
    assert.deepEqual(claves(u).sort(), claves(s).concat(claves(q)).sort(), c + ': todas las gestiones, con su fecha, codificación, asesora y citas');
    assert.equal(u.fg, [s.fg, q.fg].sort().pop()); assert.deepEqual(claves(u), claves(u).slice().sort((a, b) => a.slice(0, 19).localeCompare(b.slice(0, 19))), 'en orden');
    const id = (n) => f0.gestiones.filter((g) => g.numero === n).map((g) => g.id); assert.deepEqual(gest(real(c)).map((g) => g.id).sort((a, b) => a - b), id(c).concat(id(real(c))).sort((a, b) => a - b));
    // Lo que dijo la revisión es lo que cambió en las gráficas, y nada más.
    const dif = v.cambian.reduce((t, g) => [t[0] + g.despues - g.antes, t[1] + g.citasDespues - g.citasAntes], [0, 0]); assert.deepEqual(dif, [r.cifras.despues.cuentan - r.cifras.antes.cuentan, r.cifras.despues.citas - r.cifras.antes.citas]);
    assert.deepEqual([r.cifras, r.cambian], [v.cifras, v.cambian]); hechas.push(r.unionId);
  }
  // En cualquier orden.
  for (const id of hechas.map((h) => [azar(1000), h]).sort((a, b) => a[0] - b[0]).map((h) => h[1])) UNIR.revertirUnion(db, { unionId: id, por: POR });
  assert.deepEqual(casosYGestiones(), f0);
});

test('la entidad de un caso: se revisa, cambia solo ese dato, queda en el Historial y una carga con la de antes no la devuelve', async () => {
  const N = '5550002', ent = (cuerpo, t) => request(app).post(B + '/correcciones/entidad').set(H(t || admin)).send(Object.assign({ numero: N, entidad: 'ENTIDAD DOS', motivo: 'La base la trajo mal (inventado)' }, cuerpo));
  const f = foto(), c0 = caso(N), v = ok(await ent({ dryRun: true })); assert.equal(v.mensaje, 'Revisión (no se cambió nada): la entidad de 5550002 pasaría de «ENTIDAD UNO» a «ENTIDAD DOS»'); assert.deepEqual(foto(), f);
  const no = async (cuerpo, status, msg) => { const r = await ent(cuerpo); assert.equal(r.status, status, JSON.stringify(r.body)); assert.match(r.body.error, msg); };
  await no({}, 409, /cambió desde la revisión/); await no({ firma: v.firma, motivo: '' }, 400, /Escribe el motivo/); await no({ entidad: 'ENTIDAD NUEVA', dryRun: true }, 400, /no está en la base: elige una de la lista/);
  await no({ numero: '1', dryRun: true }, 404, /no está en la base/); await no({ entidad: 'ENTIDAD UNO', dryRun: true }, 409, /ya tiene la entidad/); await no({ numero: '', dryRun: true }, 400, /Escribe el número/); await no({ entidad: '', dryRun: true }, 400, /Elige la entidad/);
  assert.deepEqual(foto(), f); respaldos.length = 0;
  const r = ok(await ent({ firma: v.firma })); assert.deepEqual([r.antes, r.despues, r.respaldo, respaldos], ['ENTIDAD UNO', 'ENTIDAD DOS', 'respaldo-inventado.db', ['antes-de-corregir-sta']]);
  assert.deepEqual(caso(N), Object.assign({}, c0, { datos: JSON.stringify(Object.assign(JSON.parse(c0.datos), { Entidad: 'ENTIDAD DOS' })) }), 'solo la entidad');
  assert.equal(historial('STA_CORREGIR_ENTIDAD').detalle, 'ORLANT · autorización 5550002: entidad «ENTIDAD UNO» → «ENTIDAD DOS» · motivo: La base la trajo mal (inventado) · respaldo respaldo-inventado.db');
  await cargar([fila(N, { Estado: 'Sin contacto' })], 'con la de antes.xlsx'); assert.deepEqual([estadoDe(N), JSON.parse(caso(N).datos).Entidad], ['Sin contacto', 'ENTIDAD DOS'], 'la carga cambia el Estado y no la entidad');
});

test('solo el administrador completo une, revierte y cambia la entidad', async () => {
  const f = foto();
  for (const [q, t] of [['supervisor', sup], ['cliente', cli], ['Gerencia', ger], ['Sistemas', sis], ['asesora', tA]]) {
    for (const r of [await request(app).get(B + '/uniones').set(H(t)), await unir(pareja(UNO, { dryRun: true }), t), await revertir(1, { dryRun: true }, t), await request(app).post(B + '/correcciones/entidad').set(H(t)).send({ numero: '5550002', entidad: 'ENTIDAD UNO', dryRun: true })]) assert.equal(r.status, 403, q);
  }
  for (const r of [await request(app).get(B + '/uniones'), await request(app).post(B + '/uniones').send({})]) assert.equal(r.status, 401);
  assert.deepEqual(foto(), f);
});

// ── La pantalla publicada ──
test('pantalla del administrador: compara la pareja, revisa, une y revierte', async () => {
  const C = '7800007'; meter(C); meter(real(C), { Servicio: 'OTRO SERVICIO' }, '2026-11-27 08:00:00'); gestionar(real(C), idB, '2026-12-04 10:00:00', 'Rechaza'); gestionar(C, idA, '2026-12-10 11:30:00', 'Agendado', { citas: 2 });
  cambiarEstado(C, 'Agendada', '2026-12-11 08:00:00'); const f = casosYGestiones();
  const s = montar(admin); await s.inst.iniciar(); await s.app.pintarUniones();
  const i = (await lista()).repetidas.findIndex((p) => p.seVa === C), h = s.$('uniLista').innerHTML; assert.ok(i >= 0);
  assert.match(h, new RegExp(`<th scope="col">Se une</th><th scope="col">Se queda</th>[\\s\\S]*<b>${C}</b></td><td><b>${real(C)}</b>`)); assert.ok(h.includes(`STAapp.revisarUnion(${i})`));
  assert.match(h, /Solo se unen dos casos ya gestionados: 0007800003 no lo está\./); assert.match(h, /Este número está en 3 casos: solo se unen de a dos\./);
  await s.app.revisarUnion(i); const m = s.$('uniMsg').innerHTML;
  assert.match(m, /Revisión \(no se cambió nada\): 7800007 se uniría a 0007800007, que quedaría con 2 gestiones, 2 citas y Estado «Agendada»\. El Estado es el de 7800007, que cambió después \(11\/12\/2026 08:00\)\./);
  assert.match(m, /Estas columnas de la base no son iguales en los dos; quedan las de 0007800007: Servicio \(«SERVICIO INVENTADO» y «OTRO SERVICIO»\)\./);
  assert.match(m, /04\/12\/2026 10:00<\/td><td>Rechaza<\/td><td>Asesora Inventada Uni B<\/td><td>0<\/td><td class="nw">0007800007[\s\S]*10\/12\/2026 11:30<\/td><td>Agendado<\/td><td>Asesora Inventada Uni A<\/td><td>2<\/td><td class="nw">7800007/);
  assert.match(m, /Dic 26, «Rechaza» de Asesora Inventada Uni B: 1 → 0\.<\/div>/); assert.match(m, /data-onclick="STAapp\.confirmarUnion\(\)">Unir los dos casos</); assert.deepEqual(casosYGestiones(), f);
  s.$('uniMotivo').value = ' '; await s.app.confirmarUnion(); assert.equal(s.$('toast').textContent, 'Escribe el motivo de la unión');
  s.$('uniMotivo').value = 'Es la misma (inventado)'; let p = s.app.confirmarUnion(); assert.match(await s.ventana(), /¿Unir 7800007 a 0007800007\? Antes se hace un respaldo completo/); assert.deepEqual(casosYGestiones(), f, 'todavía falta confirmar'); s.aceptar(); await p;
  assert.match(s.$('uniMsg').innerHTML, /7800007 se unió a 0007800007[\s\S]*Respaldo completo de la base antes de unir: respaldo-inventado\.db/); assert.deepEqual([!!caso(C).retiroId, estadoDe(real(C)), gest(real(C)).length], [true, 'Agendada', 2]);
  await s.app.pintarUniones(); assert.ok(!s.$('uniLista').innerHTML.includes(`<b>${C}</b>`)); const id = s.$('uniHechas').innerHTML.match(/STAapp\.revertirUnion\('(\d+)'\)/)[1];
  await s.app.pintarRetiros(); assert.match(s.$('retLista').innerHTML, /Unir autorizaciones repetidas<\/td><td>Unido a 0007800007\. Es la misma \(inventado\)[\s\S]*?Se devuelve con «Revertir» la unión/);
  p = s.app.revertirUnion(id); assert.match(await s.ventana(), /¿Revertir esta unión\? 7800007 vuelve a ser un caso aparte, con 1 gestión\. 0007800007 queda con 1\./); s.aceptar(); await p; assert.deepEqual(casosYGestiones(), f);
  // Dos pantallas a la vez: si algo cambió desde la revisión, no se une y lo dice.
  // Tras revertir, la app vuelve a pedir su lista por su cuenta: se espera, para no revisar con la de antes (falló en la CI el 29/12).
  await s.app.pintarUniones(); await s.app.revisarUnion((await lista()).repetidas.findIndex((x) => x.seVa === C)); cambiarEstado(C, 'Cumplida', '2026-12-12 08:00:00'); s.$('uniMotivo').value = 'x'; p = s.app.confirmarUnion(); await s.ventana(); s.aceptar(); await p;
  assert.match(s.$('uniMsg').innerHTML, /No se pudo unir: Los casos cambiaron desde la revisión: no se unió nada\. Vuelve a revisar\./); assert.equal(caso(C).retiroId, null);
  s.app.cancelarUnion(); assert.match(s.$('uniMsg').innerHTML, /No se unió nada/); await s.app.confirmarUnion(); assert.equal(caso(C).retiroId, null);
});

test('«Descargar» una carga: el caso unido sale una sola vez, con el número completo y todas sus gestiones', async () => {
  const C = '7800008'; meter(C); meter(real(C)); gestionar(real(C), idB, '2026-12-04 10:00:00', 'Rechaza'); gestionar(C, idA, '2026-12-05 11:30:00', 'No contesta');
  const subir = async (n) => { const filas = n.map((x) => fila(x)), wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(filas, { header: STA.CAMPOS }), 'Base'); ok(await subirCarga(B + '/cargas', H(sup), { archivo: 'd.xlsx', columnas: STA.CAMPOS, filas, archivoB64: XLSX.write(wb, { type: 'base64', bookType: 'xlsx' }) })); return String(db.prepare('SELECT MAX(id) n FROM sta_cargas').get().n); };
  const una = await subir([C, '5550001']), dos = await subir([C, real(C), '5550001']); await hacer(C);
  const s = montar(sup); await s.inst.iniciar();
  for (const id of [una, dos]) { await s.app.descargarCarga(id); const f = XLSX.utils.sheet_to_json(s.excel.pop().wb.Sheets.Base, { defval: '' }); assert.deepEqual(f.map((x) => [String(x[COL]), x['Total gestiones'], x['Gestión 1 · Codificación'], x['Gestión 2 · Codificación']]), [[real(C), 2, 'Rechaza', 'No contesta'], ['5550001', 0, '', '']]); }
});

test('pantalla: la entidad se elige entre las que ya están en la base', async () => {
  const s = montar(admin); await s.inst.iniciar(); const n = (e) => casosActivos().filter((d) => d.Entidad === e).length, casosActivos = () => db.prepare('SELECT datos FROM sta_casos WHERE retiroId IS NULL').all().map((r) => JSON.parse(r.datos));
  assert.ok(s.$('entSel').innerHTML.includes(`<option value="ENTIDAD UNO">ENTIDAD UNO (${n('ENTIDAD UNO')})</option>`)); const antesE = caso('5550001');
  await s.app.revisarEntidad(); assert.equal(s.$('toast').textContent, 'Escribe el número de autorización'); s.$('entNum').value = '5550001'; await s.app.revisarEntidad(); assert.equal(s.$('toast').textContent, 'Elige la entidad correcta');
  s.$('entSel').value = 'ENTIDAD UNO'; await s.app.revisarEntidad(); assert.match(s.$('entMsg').innerHTML, /la entidad de 5550001 pasaría de «ENTIDAD DOS» a «ENTIDAD UNO»\. Servicio: SERVICIO INVENTADO · Estado: En proceso · gestiones: 0\. No cambia nada más\./); assert.deepEqual(caso('5550001'), antesE);
  s.$('entMotivo').value = 'Vino mal (inventado)'; const p = s.app.confirmarEntidad(); assert.match(await s.ventana(), /¿Cambiar la entidad de 5550001 a «ENTIDAD UNO»\?/); s.aceptar(); await p;
  assert.match(s.$('entMsg').innerHTML, /Listo: la entidad de 5550001 pasó de «ENTIDAD DOS» a «ENTIDAD UNO»\. Respaldo: respaldo-inventado\.db/); assert.equal(JSON.parse(caso('5550001').datos).Entidad, 'ENTIDAD UNO');
});

test('pantalla: el supervisor y la asesora no ven la tarjeta ni piden las uniones', async () => {
  const s = montar(sup), a = montar(tA); await s.inst.iniciar(); await a.inst.iniciar(); await new Promise((r) => setTimeout(r, 50));
  assert.equal(s.$('cardCorregir').classList.contains('hidden'), true); assert.deepEqual(s.llamadas.concat(a.llamadas).filter((x) => /uniones|correcciones/.test(x)), []);
});
