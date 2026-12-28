// sta-carga-numeros-24dic.test.js — La STA reconoce el mismo número con o sin los ceros de adelante (decisión del usuario, 24/12/2026).
// Excel le borra los ceros a un número de autorización cuando la columna viene como número. Con datos INVENTADOS:
//  - el mismo número con ceros o sin ellos es el mismo caso: se actualiza y no se crea otro («Cargar base», «Actualizar estado», el
//    histórico y «Retirar autorizaciones»), también después de corregirlo o si estaba retirado;
//  - un número redondeado por Excel (más de 15 cifras, o «1,2E+17») se rechaza con un aviso, y el resto del archivo entra;
//  - el archivo dice cuántos números llegaron como número y de qué entidad;
//  - «Descargar» encuentra el historial y quita los retirados con la misma regla.
// La parte del navegador corre la app PUBLICADA completa, con un DOM mínimo, contra la ruta real (sta-app-dom.js).
'use strict';
const { test, before } = require('node:test');
const assert = require('node:assert/strict');
const bcrypt = require('bcryptjs');
const { request, app, db, tokenFor, MASTER_PASSWORD } = require('./helpers');
const { subirCarga } = require('./carga-revisada');
const STA = require('../orlant-sta');
const ruta = require('../routes/orlant-sta');
const { montar, leer, APP, XLSX } = require('./sta-app-dom');

const H = (t) => ({ Authorization: 'Bearer ' + t });
const B = '/api/orlant/sta', COL = 'Numero Autorizacion';
let admin, sup, tA, idA;
const ok = (r, que) => { assert.equal(r.status, 200, (que || '') + ' ' + JSON.stringify(r.body).slice(0, 300)); return r.body; };
const post = (u, cuerpo, t) => request(app).post(B + u).set(H(t || sup)).send(cuerpo).then((r) => ok(r, u));
const fila = (n, mas) => Object.assign({ 'Fecha Ingreso Sta': '2026-11-10 08:00:00', Entidad: 'ENTIDAD CEROS', [COL]: n, Estado: 'En proceso', 'Descripcion Cups': 'CUPS INVENTADO',
  'Fecha Autorizacion': '2026-11-01 00:00:00', 'Fecha Expiracion': '2026-12-31 00:00:00', Servicio: 'SERVICIO INVENTADO' }, mas);
const cargar = (filas, archivo) => subirCarga(B + '/cargas', H(sup), { archivo: archivo || 'base-inventada.xlsx', columnas: STA.CAMPOS, filas }).then((r) => ok(r, 'cargar'));
const estados = (l) => post('/estados', { archivo: 'estados.xlsx', filas: l.map(([numero, estado]) => ({ numero, estado })) });
const historico = (filas, dryRun) => post('/historico', { archivo: 'historico.xlsx', filas, dryRun: !!dryRun });
const retirar = (numeros, dryRun) => post('/retiros', { archivo: 'retiro.xlsx', motivo: 'inventado', numeros, dryRun: !!dryRun }, admin);
const codificar = (n, datos) => request(app).post(B + '/casos/' + encodeURIComponent(n) + '/codificar').set(H(tA)).send(datos).then((r) => ok(r, 'codificar'));
const caso = (n) => db.prepare("SELECT * FROM sta_casos WHERE campana = 'ORLANT' AND numero = ?").get(n);
const total = () => db.prepare('SELECT COUNT(*) n FROM sta_casos').get().n;
const gestiones = (n) => db.prepare('SELECT * FROM sta_gestiones WHERE numero = ? ORDER BY id').all(n);
const estado = (n) => JSON.parse(caso(n).datos).Estado;
const dar = (...nums) => { for (const n of nums) db.prepare("UPDATE sta_casos SET agenteId = ?, asignado = '2026-12-01 08:00:00' WHERE numero = ?").run(idA, n); };
// Un caso que entró antes de esta regla, con otro igual sin contar los ceros.
const suelto = (n) => db.prepare("INSERT INTO sta_casos (campana, numero, datos, cargaId, cargaFecha, estado) VALUES ('ORLANT', ?, ?, 1, '2026-12-01 08:00:00', 'pendiente')").run(n, JSON.stringify(fila(n)));
const log = (accion) => db.prepare('SELECT detalle FROM historial WHERE accion = ? ORDER BY id DESC').get(accion).detalle;

before(async () => {
  admin = await tokenFor('admin', MASTER_PASSWORD);
  const crear = (user, nombre, rol, perms, camp) => Number(db.prepare('INSERT INTO users (nombre, user, rol, active, password_hash, perms, asesorCampana, createdAt, debe_cambiar_password) VALUES (?,?,?,1,?,?,?,?,0)')
    .run(nombre, user, rol, bcrypt.hashSync('Clave#2026x', 4), JSON.stringify(perms), camp || null, new Date().toISOString()).lastInsertRowid);
  crear('cn_sup', 'Líder Inventada Cn', 'SUPERVISOR', { campana_ORLANT: true, cliente_ORLANT: true });
  idA = crear('cn_a', 'Asesora Inventada Cn', 'ASESOR', { campana_ORLANT: true }, 'ORLANT');
  [sup, tA] = await Promise.all(['cn_sup', 'cn_a'].map((u) => tokenFor(u, 'Clave#2026x')));
  ruta.respaldar = async () => 'respaldo-inventado.db';
});

test('la regla: solo puros dígitos, y qué es un número redondeado por Excel', () => {
  for (const [k, s] of [['0007900001', '7900001'], ['7900001', '7900001'], ['000', '0'], ['0', '0'], ['932-0001', '932-0001'], ['0A1', '0A1'], ['', ''], ['00.5', '00.5']]) assert.equal(STA.sinCeros(k), s, k);
  for (const v of [1e15, 1234567890123456, 12345678901234567890, '1,23457E+15', '1.2e+17', ' 9E+20 ']) assert.equal(STA.redondeado(v), true, String(v));
  for (const v of [999999999999999, 7900001, '1234567890123456', '00012345678901234567', '932E12', '932-E+1', '12E5', '', null, undefined, true]) assert.equal(STA.redondeado(v), false, String(v));
  // La pantalla usa la misma regla de los ceros.
  const s = montar(sup); for (const k of ['0007900001', '7900001', '000', '932-0001', '0A1', '']) assert.equal(s.app.sinCeros(k), STA.sinCeros(k), k);
});

test('«Cargar base»: con ceros o sin ellos es el mismo caso; se actualiza, no cambia su número y no se crea otro', async () => {
  await cargar([fila('0007900001'), fila('7900002'), fila('932-0001')]);
  dar('0007900001'); await codificar('0007900001', { tipi: 'Agendado', obs: 'Con el número completo', citas: 2 });
  const antes = [caso('0007900001'), caso('7900002')], n0 = total();
  const r = await cargar([fila(7900001, { Estado: 'Cumplida' }), fila('0007900002', { Estado: 'Sin contacto' }), fila('932-1')]);
  assert.deepEqual([r.leidas, r.nuevos, r.dup, r.actEst, r.sinNum, r.reactivados], [3, 1, 2, 2, 0, 0], '«932-0001» y «932-1» no son el mismo');
  assert.deepEqual([r.sinCeros, r.conCeros, r.conCerosLista, r.redondeados, r.redondeadosLista], [1, 1, [['0007900002', '7900002']], 0, []]);
  assert.deepEqual([r.comoNumero, r.comoNumeroEn], [1, { 'ENTIDAD CEROS': 1 }]);
  assert.equal(r.mensaje, 'Entró 1 caso nuevo; 2 ya existían, 2 actualizados; 1 vino sin los ceros de adelante y se reconoció');
  assert.match(log('STA_CARGA'), /2 ya existían, 2 actualizados, 0 sin número, 1 sin los ceros de adelante$/);
  assert.deepEqual([total(), estado('0007900001'), estado('7900002'), caso('7900001'), caso('0007900002')], [n0 + 1, 'Cumplida', 'Sin contacto', undefined, undefined]);
  // Solo cambiaron el Estado y su historial: el número, la gestión, las citas y la asesora siguen.
  for (const [i, n] of [[0, '0007900001'], [1, '7900002']]) {
    const c = caso(n), sin = (x) => Object.assign({}, x, { datos: Object.assign(JSON.parse(x.datos), { Estado: '' }), hist: '' });
    assert.deepEqual(sin(c), sin(antes[i])); assert.equal(JSON.parse(c.datos)[COL], n);
  }
  assert.equal(gestiones('0007900001').length, 1);
});

test('en un mismo archivo, con ceros y sin ellos: un solo caso, con el número más completo, venga como venga', async () => {
  const n0 = total(), S1 = { Servicio: 'EL DE LA PRIMERA FILA' };
  const r = await cargar([fila('7900010', S1), fila('0007900010'), fila('0007900011', S1), fila(7900011), fila('07900012', S1), fila(7900012), fila('0007900012', { Estado: 'Facturado' })]);
  assert.deepEqual([r.leidas, r.nuevos, r.dup, r.actEst, total()], [7, 3, 4, 0, n0 + 3]);
  for (const n of ['0007900010', '0007900011', '0007900012']) { const d = JSON.parse(caso(n).datos); assert.deepEqual([d[COL], d.Servicio, d.Estado], [n, S1.Servicio, 'En proceso'], n); }
  // La fila repetida de un caso nuevo no le cambia el Estado, aunque sea la segunda.
  await cargar([fila('7900013'), fila('0007900013', { Estado: 'Facturado' })]); assert.equal(estado('0007900013'), 'En proceso');
  // Con varias formas en el archivo de un caso que ya existe, cuenta la primera fila.
  const r2 = await cargar([fila('7900010', { Estado: 'Sin contacto' }), fila('0007900010', { Estado: 'Facturado' })]);
  assert.deepEqual([r2.nuevos, r2.dup, r2.actEst, estado('0007900010')], [0, 2, 1, 'Sin contacto']);
});

test('después de corregir el número, la base de cada día no crea el caso otra vez; al revertir, tampoco', async () => {
  await cargar([fila(7900020)]); dar('7900020'); await codificar('7900020', { tipi: 'No contesta', obs: 'Antes de corregir' });
  const p = [{ fila: 2, antes: '7900020', real: '0007900020' }], cor = (x) => post('/correcciones', Object.assign({ archivo: 'c.xlsx', motivo: 'inventado', pares: p }, x), admin);
  const c = await cor({ firma: (await cor({ dryRun: true })).firma }), n0 = total();
  const r = await cargar([fila(7900020, { Estado: 'Cumplida' })]);
  assert.deepEqual([r.nuevos, r.dup, r.actEst, r.sinCeros, total(), caso('7900020'), estado('0007900020'), gestiones('0007900020').length], [0, 1, 1, 1, n0, undefined, 'Cumplida', 1]);
  assert.equal((await post('/correcciones/' + c.correccionId + '/revertir', {}, admin)).aRevertir, 1);
  const r2 = await cargar([fila('0007900020', { Estado: 'Agendada' })]);
  assert.deepEqual([r2.nuevos, r2.actEst, r2.conCerosLista, total(), estado('7900020'), gestiones('7900020').length], [0, 1, [['0007900020', '7900020']], n0, 'Agendada', 1]);
});

test('«Retirar» y la carga que lo reactiva: con la misma regla, y el caso conserva su número completo', async () => {
  await cargar([fila('0007900030'), fila('7900031'), fila('0007900032')]); dar('0007900030');
  await codificar('0007900030', { tipi: 'No contesta', obs: 'Antes de retirarlo' });
  const pedido = [7900030, '0007900030', '0007900031', '7999930', '07999930'], rv = await retirar(pedido, true);
  assert.deepEqual([rv.aRetirar, rv.repetidos, rv.noExisten, rv.noExistenLista, rv.gestiones, rv.sinCeros, rv.conCerosLista], [2, 2, 1, ['7999930'], 1, 1, [['0007900031', '7900031']]]);
  assert.equal((await retirar(pedido)).retirados, 2);
  assert.ok(caso('0007900030').retiroId && caso('7900031').retiroId && !caso('0007900032').retiroId);
  assert.equal((await retirar([7900030], true)).yaRetirados, 1);
  const n0 = total(), r = await cargar([fila(7900030, { Servicio: 'OTRO SERVICIO' }), fila('0007900030')]);
  assert.deepEqual([r.nuevos, r.reactivados, r.dup, r.sinCeros, total()], [0, 1, 1, 1, n0]);
  const d = JSON.parse(caso('0007900030').datos);
  assert.deepEqual([caso('0007900030').retiroId, d[COL], d.Servicio, gestiones('0007900030').length], [null, '0007900030', 'OTRO SERVICIO', 1]);
});

// 28/12/2026 (pedido del usuario): un número que es el de más de un caso ya no se adivina. Queda aparte y no cambia ninguno.
test('si los dos ya existían de antes, la fila queda aparte: no cambia ninguno ni se crea un tercero', async () => {
  suelto('7900040'); suelto('0007900040');
  const n0 = total(), r = await cargar([fila('7900040', { Estado: 'Agendada' }), fila('0007900040', { Estado: 'Facturado' })]);
  assert.deepEqual([r.nuevos, r.aparte, r.repetidas, r.actEst, r.sinCeros, r.conCeros, estado('7900040'), estado('0007900040')], [0, 1, 1, 0, 0, 0, 'En proceso', 'En proceso']);
  assert.deepEqual([r.aparteLista[0][0], [...r.aparteLista[0][1]].sort()], ['7900040', ['0007900040', '7900040']]); assert.match(r.mensaje, /1 quedó aparte porque su número es el de más de un caso/);
  const r2 = await cargar([fila('07900040', { Estado: 'Cumplida' })]);
  assert.deepEqual([r2.nuevos, r2.aparte, estado('7900040'), estado('0007900040'), total()], [0, 1, 'En proceso', 'En proceso', n0]);
  const e = await estados([['7900040', 'Agendada']]); assert.deepEqual([e.actualizados, e.aparte, estado('7900040')], [0, 1, 'En proceso'], '«Actualizar estado» tampoco adivina');
  assert.deepEqual((({ aRetirar, aparte }) => [aRetirar, aparte])(await retirar(['07900040'], true)), [0, 1], 'retirar: ninguno lo tiene igual');
  assert.equal((await retirar(['7900040', '0007900040'], true)).aRetirar, 2);
});

test('de dos casos con el mismo número se retira uno: la base no lo devuelve, actualiza el que quedó', async () => {
  // El que se retira, el que queda, cómo lo trae la base y si trae además el completo.
  for (const [i, fuera, queda, viene] of [[0, '7900050', '0007900050', 7900050], [1, '0007900051', '7900051', '0007900051'], [2, '0007900052', '7900052', '07900052']]) {
    suelto(fuera); suelto(queda); assert.equal((await retirar([fuera])).retirados, 1);
    const n0 = total(), igual = () => { assert.ok(caso(fuera).retiroId, 'sigue retirado ' + i); assert.equal(estado(fuera), 'En proceso'); assert.equal(total(), n0); };
    const r = await cargar([fila(viene, { Estado: 'Sin contacto' })]);
    assert.deepEqual([r.nuevos, r.reactivados, r.dup, r.actEst, estado(queda)], [0, 0, 1, 1, 'Sin contacto'], 'carga ' + i); igual();
    const e = await estados([[viene, 'Agendada']]); assert.deepEqual([e.actualizados, e.retirados, estado(queda)], [1, 0, 'Agendada'], 'estados ' + i); igual();
    // Repetir la lista de retiros no se lleva el que quedó: ahí manda el número igual.
    const v = await retirar([fuera], true); assert.deepEqual([v.aRetirar, v.yaRetirados], [0, 1]);
    const h = await historico([Object.assign(fila(viene), { codificacion: 'No contesta', fechaGestion: '2026-10-05', asesor: 'Asesora Inventada Cn' })], true); assert.deepEqual([h.existen, h.retirados], [1, 0]);
  }
  // Con los dos retirados no se sabe cuál devolver: queda aparte. Con uno solo, se reactiva.
  suelto('7900053'); suelto('0007900053'); await retirar(['7900053', '0007900053']);
  const dos = await cargar([fila(7900053)]); assert.deepEqual([dos.reactivados, dos.nuevos, dos.aparte, !!caso('7900053').retiroId, !!caso('0007900053').retiroId], [0, 0, 1, true, true]);
});

test('un caso gestionado cuya carga se eliminó vuelve con su historial, venga con los ceros o sin ellos', async () => {
  for (const [antes, viene, aviso] of [['0007900055', 7900055, [1, 0]], ['7900056', '0007900056', [0, 1]]]) {
    const c = await cargar([fila(antes)]); dar(antes); await codificar(antes, { tipi: 'No contesta', obs: 'Antes de eliminar la carga' });
    ok(await request(app).delete(B + '/cargas/' + c.cargaId).set(H(sup))); assert.equal(caso(antes), undefined);
    const r = await cargar([fila(viene)]); assert.deepEqual([r.nuevos, r.sinCeros, r.conCeros], [1, ...aviso], antes);
    const x = ok(await request(app).get(B + '/estado').set(H(sup))).casos.filter((q) => STA.sinCeros(String(q[COL])) === STA.sinCeros(antes)); assert.deepEqual(x.map((q) => [q[COL], q._ng]), [[antes, 1]]);
  }
  // También en el histórico.
  const c = await cargar([fila('0007900057')]); dar('0007900057'); await codificar('0007900057', { tipi: 'No contesta', obs: 'x' }); ok(await request(app).delete(B + '/cargas/' + c.cargaId).set(H(sup)));
  await historico([Object.assign(fila(7900057), { codificacion: 'No contesta', fechaGestion: '2026-10-05', asesor: 'Asesora Inventada Cn', Estado: 'Facturado' })]);
  assert.deepEqual([caso('7900057'), gestiones('0007900057').length], [undefined, 2]);
});

test('«Actualizar estado» y el histórico: la misma regla', async () => {
  await cargar([fila('0007900060'), fila('7900061')]);
  const r = await estados([[7900060, 'Agendada'], ['0007900060', 'Facturado'], ['0007900061', 'Cumplida'], ['7999960', 'Cumplida'], [7999960, 'Cumplida']]);
  assert.deepEqual([r.leidas, r.actualizados, r.repetidos, r.noExisten, r.noExistenLista, r.sinCeros, r.conCerosLista], [5, 2, 2, 1, ['7999960'], 1, [['0007900061', '7900061']]]);
  assert.deepEqual([estado('0007900060'), estado('7900061')], ['Agendada', 'Cumplida']);
  assert.match(r.mensaje, /; 1 vino sin los ceros de adelante y se reconoció$/); assert.match(log('STA_ESTADOS'), /1 no existen, 1 sin los ceros de adelante$/);
  const g = (n, mas) => Object.assign(fila(n), { codificacion: 'No contesta', observacion: 'x', fechaGestion: '2026-10-05', asesor: 'Asesora Inventada Cn', Estado: 'Facturado' }, mas);
  const filas = [g(7900060), g('0007900061'), g('7900062'), g('0007900062', { fechaGestion: '2026-10-01' }), g('0007900063', { fechaGestion: '2026-10-01' }), g(7900063, { fechaGestion: '2026-10-09' })], n0 = total();
  const rv = await historico(filas, true); assert.deepEqual([rv.nuevos, rv.existen, rv.repetidasArchivo, rv.sinCeros, rv.conCeros, total()], [2, 2, 2, 1, 1, n0]);
  await historico(filas);
  assert.deepEqual([total(), caso('7900062'), caso('7900063')], [n0 + 2, undefined, undefined]);
  for (const [n, dia] of [['0007900062', '2026-10-05'], ['0007900063', '2026-10-09']]) assert.deepEqual([JSON.parse(caso(n).datos)[COL], caso(n).fg.slice(0, 10), gestiones(n).length], [n, dia, 1], n + ': el más completo, con la gestión más reciente');
});

test('un número redondeado por Excel se rechaza en las cuatro lecturas, y el resto del archivo entra', async () => {
  const malos = [1234567890123456, 12345678901234567890, '1,23457E+15'], n0 = total();
  const r = await cargar(malos.map((n) => fila(n)).concat([fila('1234567890123456'), fila(999999999999999), fila('932E12')]));
  assert.deepEqual([r.leidas, r.nuevos, r.dup, r.sinNum, r.redondeados, r.redondeadosLista], [6, 3, 0, 0, 3, ['1234567890123456', '12345678901234567000', '1,23457E+15']]);
  assert.equal(r.mensaje, 'Entraron 3 casos nuevos; 3 no se cargaron: Excel redondeó sus números');
  assert.deepEqual([total(), r.comoNumero], [n0 + 3, 1], 'los rechazados no cuentan como «sin texto»');
  assert.ok(caso('1234567890123456') && caso('999999999999999') && caso('932E12'));
  assert.match(log('STA_CARGA'), /, 3 rechazadas \(número redondeado por Excel\)$/);
  const l = ok(await request(app).get(B + '/cargas').set(H(sup))).cargas.find((c) => c.id === r.cargaId);
  assert.deepEqual([l.redondeados, l.leidas], [3, l.nuevos + l.dup + l.sinNum + l.reactivados + l.redondeados]);
  // El que entró como texto no se toca con el mismo número redondeado.
  const e = await estados([[1234567890123456, 'Facturado'], ['1234567890123456', 'Agendada']]);
  assert.deepEqual([e.leidas, e.redondeados, e.actualizados, estado('1234567890123456')], [2, 1, 1, 'Agendada']); assert.match(e.mensaje, /; 1 no se actualizó: Excel redondeó su número$/);
  const rt = await retirar([1234567890123456, '1,23457E+15'], true);
  assert.deepEqual([rt.leidos, rt.redondeados, rt.aRetirar, rt.noExisten], [2, 2, 0, 0]); assert.match(rt.mensaje, /; 2 no se retiran: Excel redondeó sus números\. Casos en la STA/);
  const h = await historico([Object.assign(fila(1234567890123456), { codificacion: 'No contesta', fechaGestion: '2026-10-05', asesor: 'Asesora Inventada Cn' })], true);
  assert.deepEqual([h.leidas, h.redondeados, h.nuevos, h.existen], [1, 1, 0, 0]); assert.match(h.mensaje, /; 1 no se carga: Excel redondeó su número$/);
});

// ── La app publicada, completa ──
const TIT = STA.CAMPOS;
const libro = (filas, titulos) => { const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([titulos || TIT].concat(filas)), 'Base'); return { name: 'base-pantalla.xlsx', datos: XLSX.write(wb, { type: 'array', bookType: 'xlsx' }) }; };
const enExcel = (n, est, ent) => TIT.map((c) => (c === COL ? n : c === 'Estado' ? est || 'En proceso' : c === 'Entidad' ? ent || 'ENTIDAD <B>' : c.startsWith('Fecha') ? '2026-11-10' : 'x'));

test('pantalla: el Excel con la columna como número se reconoce, y los avisos lo dicen', async () => {
  await cargar([fila('0007900070'), fila('7900071')]);
  const s = montar(sup); await s.inst.iniciar(); const n0 = total();
  await s.app.procesarCarga(libro([enExcel(7900070, 'Agendada'), enExcel('0007900071'), enExcel(7900072), enExcel(12345678901234567)])); await s.app.guardarCarga();
  const m = s.$('cargaMsg').innerHTML;
  assert.deepEqual([total(), estado('0007900070')], [n0 + 1, 'Agendada']);
  assert.match(m, /Entró 1 caso nuevo; 2 ya existían, 1 actualizados; 1 fuera de gestión \([^)]*\); 1 vino sin los ceros de adelante y se reconoció; 1 no se cargó: Excel redondeó su número\./);
  assert.match(m, /class="msg err"><b>1<\/b> fila no se cargó: el número de autorización tiene más de 15 cifras y Excel le cambió las últimas, así que no es el real\. Pide el archivo con la columna Numero Autorizacion como texto:<br><span class="sta-no-existen">1234567890123456\d<\/span>/);
  assert.match(m, /<b>1<\/b> caso ya estaba guardado sin los ceros de adelante que trae este archivo\. No se creó otra vez\. El administrador le pone el número completo en «Corregir números de autorización»:<br><span class="sta-no-existen">7900071 → 0007900071<\/span>/);
  assert.match(m, /<b>2<\/b> filas traen el número de autorización como número y no como texto \(ENTIDAD &lt;B&gt;: 2\)\. Excel les pudo quitar los ceros de adelante\./);
  assert.match(s.$('histCargas').innerHTML, /<td>0 <small class="muted">\(y 1 que Excel redondeó\)<\/small><\/td>/);
  // Un archivo con todo en orden no dice nada de esto.
  await s.app.procesarCarga(libro([enExcel('0007900073')])); await s.app.guardarCarga(); assert.ok(!/ceros|como número|Excel/.test(s.$('cargaMsg').innerHTML));
  // «Actualizar estado», el histórico y «Retirar» también mandan el número como está en el Excel.
  await s.app.procesarEstados(libro([[7900070, 'Facturado'], [12345678901234567, 'Facturado']], [COL, 'Estado']));
  assert.match(s.$('estadoMsg').innerHTML, /1 vino sin los ceros[\s\S]*<b>1<\/b> fila no se actualizó: el número/); assert.equal(estado('0007900070'), 'Facturado');
  await s.app.revisarHistorico(libro([[7900070, 'No contesta', '2026-10-05', 'Asesora Inventada Cn'], [12345678901234567, 'No contesta', '2026-10-05', 'Asesora Inventada Cn']], [COL, 'CODIFICACION', 'FECHA GESTION', 'ASESOR']));
  assert.match(s.$('histMsg').innerHTML, /1 ya existían[\s\S]*<b>1<\/b> fila no se carga: el número/);
  const a = montar(admin); await a.inst.iniciar();
  await a.app.procesarRetiro(libro([[7900070], [12345678901234567]], [COL])); assert.match(a.$('retMsg').innerHTML, /se retirarían 1 casos[\s\S]*<b>1<\/b> fila no se retira: el número/);
});

test('pantalla: con internet lento, leer un archivo espera la librería de Excel; antes decía «XLSX is not defined»', async () => {
  await cargar([fila('0007900090')]);
  for (const [leer, msg, archivo, dice] of [
    ['procesarCarga', 'cargaMsg', () => libro([enExcel('0007900091')]), /Casos nuevos<\/small><b>1<\/b>/], ['procesarEstados', 'estadoMsg', () => libro([['0007900090', 'Agendada']], [COL, 'Estado']), /En proceso → Agendada: <b>1<\/b>|En proceso → Agendada: 1/],
    ['revisarHistorico', 'histMsg', () => libro([['0007900090', 'No contesta', '2026-10-05', 'Asesora Inventada Cn']], [COL, 'CODIFICACION', 'FECHA GESTION', 'ASESOR']), /1 ya existían/], ['procesarRetiro', 'retMsg', () => libro([['0007900090']], [COL]), /se retirarían 1 casos/]]) {
    const s = montar(admin), lib = s.pagina.XLSX; await s.inst.iniciar(); delete s.pagina.XLSX;
    s.pagina.asegurarXLSX = async () => { throw new Error('sin red'); };
    await s.app[leer](archivo()); assert.match(s.$(msg).innerHTML, /No se pudo leer el archivo: no se pudo cargar el lector de Excel\. Revisa la conexión e inténtalo de nuevo\./, leer);
    s.pagina.asegurarXLSX = () => new Promise((listo) => setTimeout(() => { s.pagina.XLSX = lib; listo(lib); }, 20));
    await s.app[leer](archivo()); assert.match(s.$(msg).innerHTML, dice, leer);
  }
});

test('«Descargar»: el Excel que trae el número sin ceros sale con el completo, con su historial y sin los retirados', async () => {
  await cargar([fila('0007900080'), fila('0007900081'), fila('7900082'), fila('0007900083')]); dar('0007900080', '7900082');
  await codificar('0007900080', { tipi: 'Agendado', obs: 'x', citas: 1 }); await codificar('7900082', { tipi: 'No contesta', obs: 'x' });
  suelto('7900083');
  const s = montar(sup); await s.inst.iniciar();
  await s.app.procesarCarga(libro([enExcel(7900080), enExcel(7900081), enExcel('0007900082'), enExcel(7900083), enExcel('0007900083')])); await s.app.guardarCarga();
  const id = String(STA.cargas(db)[0].id), bajar = async (x) => { x.excel.length = 0; await x.app.descargarCarga(id); return XLSX.utils.sheet_to_json(x.excel[0].wb.Sheets[x.excel[0].wb.SheetNames[0]], { defval: '' }).map((o) => [String(o[COL]), o['Total gestiones']]); };
  assert.deepEqual(await bajar(s), [['0007900080', 1], ['0007900081', 0], ['0007900082', 1], ['7900083', 0], ['0007900083', 0]]);
  // Se retiran dos, y la pantalla sigue abierta desde antes: sus filas no salen, tampoco la que venía sin los ceros. La otra con el mismo número, sí.
  await retirar(['0007900081', '0007900083']);
  const quedan = [['0007900080', 1], ['0007900082', 1], ['7900083', 0]];
  assert.deepEqual(await bajar(s), quedan, 'pantalla vieja');
  const nueva = montar(sup); await nueva.inst.iniciar(); assert.deepEqual(await bajar(nueva), quedan, 'pantalla nueva');
  // Si el archivo solo trae el número del que se retiró, la fila es del activo: sale con su número y su historial.
  suelto('7900084'); suelto('0007900084'); dar('0007900084'); await codificar('0007900084', { tipi: 'No contesta', obs: 'x' }); await retirar(['7900084']);
  const o = montar(sup); await o.inst.iniciar(); await o.app.procesarCarga(libro([enExcel(7900084)])); await o.app.guardarCarga(); o.excel.length = 0; await o.app.descargarCarga(String(STA.cargas(db)[0].id));
  assert.deepEqual(XLSX.utils.sheet_to_json(o.excel[0].wb.Sheets[o.excel[0].wb.SheetNames[0]], { defval: '' }).map((x) => [String(x[COL]), x['Total gestiones']]), [['0007900084', 1]]);
});

test('todo sale del generador, y el HTML de Edwin no se toca', () => {
  const gen = leer('scripts/orlant/generar-sta.js'), edwin = leer('docs/orlant/sta/Gestion_STA.html');
  for (const t of ['function avisoNumeros(R,que)', 'function sinCeros(k)']) { assert.ok(gen.includes(t) && APP.includes(t), t); assert.ok(!edwin.includes(t), t); }
});
