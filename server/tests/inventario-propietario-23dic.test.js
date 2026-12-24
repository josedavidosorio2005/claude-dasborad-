// inventario-propietario-23dic.test.js — 23/12/2026 (pedido de Jhojan, de Sistemas): el código de un equipo depende de su
// propietario (InConexión: automático; alquilado: el que ya trae, escrito a mano), y a una persona se le pueden entregar
// varios elementos, también del mismo tipo. Datos INVENTADOS.
'use strict';
const { test, before, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { request, app, db, tokenFor, MASTER_PASSWORD } = require('./helpers');
const E = require('../inv-estado');
const C = require('../inv-codigos');
const R = require('../../public/gestion-humana/inventario-rangos.js');
const G = require('../../scripts/gestion-humana/generar-inventario.js');

let tk;
before(async () => { tk = await tokenFor('admin', MASTER_PASSWORD); });
beforeEach(() => { for (const t of E.TABLAS) db.exec('DELETE FROM ' + t); db.exec("DELETE FROM gh_estado WHERE clave LIKE 'inconexion_gh_empleados_v1%'"); });
const con = (r) => r.set('Authorization', 'Bearer ' + tk);
const leer = async () => { const s = (await con(request(app).get('/api/inv/estado'))).body.secciones, o = {}; for (const k in s) o[k] = { v: s[k].version, d: JSON.parse(s[k].valor) }; return o; };
async function poner(nuevo, extra) {
  const hay = await leer(), cambios = {};
  for (const k in nuevo) cambios[k] = { valor: JSON.stringify(nuevo[k]), version: hay[k] ? hay[k].v : 0 };
  return con(request(app).put('/api/inv/estado')).send({ cambios, ...extra });
}
const bien = async (nuevo, extra) => { const r = await poner(nuevo, extra); assert.equal(r.status, 200, r.body.error); return r.body.codigos || {}; };
const mal = async (nuevo, re, extra) => { const antes = JSON.stringify(await leer()), r = await poner(nuevo, extra); assert.equal(r.status, 422, 'debía rechazarlo'); assert.match(r.body.error, re); assert.equal(JSON.stringify(await leer()), antes, 'no se guardó nada'); };
const info = async () => (await con(request(app).get('/api/inv/codigos'))).body;
const revisar = async (piezas, modo = 'agregar') => (await con(request(app).post('/api/inv/codigos/revisar')).send({ piezas: piezas.map((p, n) => ({ n, seccion: 'portatil', ...p })), modo })).body.piezas;
const m = R.marca, alc = (id, codigo, x) => ({ id, codigo, propiedad: 'Alcom', marcap: 'LENOVO', modelop: 'T14', ...x }), inc = (id, codigo, x) => ({ id, codigo, propiedad: 'InConexion', ...x });

test('la regla: qué es alquilado y qué sirve como código de un proveedor', () => {
  for (const p of ['InConexion', ' inconexión ', '', undefined, null]) assert.equal(R.esAlquilado(p), false, String(p));
  for (const p of ['Alcom', 'alcom', 'Otro Proveedor']) assert.equal(R.esAlquilado(p), true, p);
  for (const c of ['', '  ', 'N/A', 'n.a.', 'S/C', 'sin código', 'pendiente', '000', 'x', '-', m('a')]) assert.equal(R.motivoProveedor(c, 'Alcom'), 'Es alquilado (Alcom): escribe el código que ya trae el equipo', c);
  for (const c of ['8239', '0045', 'ALC-77', 'sw 01', 'Ñ/1.2_3', '10007']) assert.equal(R.motivoProveedor(c, 'Alcom'), '', c);
  for (const c of ['a'.repeat(41), '<b>1</b>', 'a"b', 'a|b']) assert.notEqual(R.motivoProveedor(c, 'Alcom'), '', c);
  assert.equal(R.clave(' Alc-77 '), R.clave('ÁLC-77'), 'mayúsculas, tildes y espacios de sobra no lo hacen otro');
  assert.equal(R.esAnterior('portatil', alc('a', '8239')), false, 'el del proveedor no es «anterior a los rangos»');
});

test('alquilado: se guarda el que se escribe; sin código no se guarda, y no gasta el consecutivo', async () => {
  await mal({ portatil: [alc('a', m('a'))] }, /Es alquilado \(Alcom\): escribe el código que ya trae el equipo/);
  await mal({ portatil: [alc('a', '')] }, /Es alquilado \(Alcom\)/);
  await mal({ portatil: [alc('a', 'N/A')] }, /Es alquilado \(Alcom\)/);
  assert.deepEqual(await bien({ portatil: [alc('a', '8239'), inc('b', m('b'))], admin: [{ id: 's', tipo: 'Switch', codigo: 'SW 01', propiedad: 'Alcom' }] }), { b: '10001' });
  const g = await leer(); assert.deepEqual([g.portatil.d[0].codigo, g.admin.d[0].codigo], ['8239', 'SW 01']);
  const r = (await info()).rangos.find((x) => x.clave === 'portatiles');
  assert.deepEqual([r.asignados, r.proveedor, r.siguiente], [1, 0, '10002']);
});

test('el código es único en todo el inventario, y dice qué equipo lo tiene', async () => {
  await bien({ portatil: [alc('a', 'ALC-1'), inc('b', m('b'))], monitor: [{ id: 'c', codigom: m('c'), propiedad: 'InConexion', marcam: 'LG' }] });
  const P = (await leer()).portatil.d;
  await mal({ portatil: [...P, alc('n', 'alc-1')] }, /El código alc-1 ya lo tiene otro equipo: Portátil LENOVO T14 \(Alcom\)/);
  await mal({ torre: [{ id: 'n', codigo: ' ALC-1', propiedad: 'RentaTec' }] }, /ya lo tiene otro equipo: Portátil LENOVO T14/);
  await mal({ portatil: [...P, alc('n', '10001')] }, /10001 ya lo tiene otro equipo: Portátil \(InConexion\)/);
  await mal({ torre: [{ id: 'n', codigo: '30001', propiedad: 'Alcom' }] }, /30001 ya lo tiene otro equipo: Monitor LG \(InConexion\)/);
  await mal({ portatil: [...P, alc('n', 'Z9'), alc('o', 'z9')] }, /ya lo tiene otro equipo/);
  await bien({ portatil: [P[1], alc('n', 'ALC-1')] }); // salió del inventario: ese código se puede volver a escribir
});

test('uno del proveedor dentro del rango: el automático se lo salta, también después de que ya no está', async () => {
  assert.deepEqual(await bien({ portatil: [inc('a', m('a')), alc('x', '10002'), inc('b', m('b'))] }), { a: '10001', b: '10003' }, 'en el mismo guardado');
  const r = (await info()).rangos.find((x) => x.clave === 'portatiles');
  assert.deepEqual([r.asignados, r.proveedor, r.disponibles, r.siguiente], [2, 1, r.total - 3, '10004']);
  await bien({ portatil: [(await leer()).portatil.d[0], alc('y', '10004')] });
  assert.deepEqual(await bien({ portatil: [...(await leer()).portatil.d, inc('c', m('c'))] }), { c: '10005' });
  assert.deepEqual((await revisar([{ codigo: '' }, { codigo: '10006', propiedad: 'Alcom' }, { codigo: '' }])).map((x) => x.codigo), ['10007', '10006', '10008'], 'y en un Excel');
});

test('al cambiar de propietario cambia el código; lo que no se toca no se renumera', async () => {
  await bien({ portatil: [inc('a', m('a')), alc('b', '8239'), inc('c', '13545')] });
  const [a, b, c] = (await leer()).portatil.d;
  await bien({ portatil: [{ ...a, ram: '8 GB' }, { ...b, ram: '8 GB' }, c] });
  // InConexión → alquilado: el del sistema no sirve; el que escribió una persona, sí (puede ser el del proveedor).
  await mal({ portatil: [{ ...a, propiedad: 'Alcom' }, b, c] }, /El código 10001 lo puso el sistema\. Es alquilado \(Alcom\)/);
  assert.deepEqual((await info()).escritos, ['c']);
  await bien({ portatil: [{ ...a, propiedad: 'Alcom', codigo: 'AL-5' }, b, { ...c, propiedad: 'Alcom' }] });
  assert.deepEqual((await leer()).portatil.d.map((x) => x.codigo), ['AL-5', '8239', '13545']);
  // Alquilado → InConexión: lo pone el sistema, y el 10001 no se vuelve a usar.
  await mal({ portatil: [{ ...a, propiedad: 'InConexion', codigo: 'AL-5' }, b, { ...c, propiedad: 'Alcom' }] }, /Ahora es de InConexion: el código lo pone el sistema/);
  assert.deepEqual(await bien({ portatil: [{ ...a, codigo: m('a') }, b, { ...c, propiedad: 'Alcom' }] }), { a: '10002' });
  // De un proveedor a otro, y solo el código.
  await bien({ portatil: [{ ...a, codigo: '10002' }, { ...b, propiedad: 'RentaTec', codigo: 'R-1' }, { ...c, propiedad: 'Alcom', codigo: '13546' }] });
  assert.deepEqual(db.prepare('SELECT codigo FROM inv_codigos_proveedor WHERE hasta IS NULL ORDER BY codigo').all().map((x) => x.codigo), ['13546', 'R-1']);
});

test('un alquilado que quedó con un código del sistema: se conserva, se avisa y se corrige a mano', async () => {
  await bien({ portatil: [inc('a', m('a')), inc('b', m('b'))] });
  const v = (await leer()).portatil.d.map((x) => ({ ...x, propiedad: 'Alcom' }));
  db.prepare("UPDATE inv_estado SET valor = ? WHERE seccion = 'portatil'").run(JSON.stringify(v)); // como quedó en producción antes de esta regla
  const antes = JSON.stringify(v);
  assert.deepEqual(C.anotarAlquilados(db, 'x'), { proveedor: 0, sistema: 2, sinCodigo: 0 });
  assert.equal(db.prepare("SELECT valor FROM inv_estado WHERE seccion = 'portatil'").get().valor, antes, 'no cambia ningún equipo');
  assert.deepEqual((await info()).porCorregir, ['a', 'b']);
  await bien({ portatil: [{ ...v[0], ram: '8 GB' }, v[1]] });
  assert.equal((await leer()).portatil.d[0].codigo, '10001', 'editar otra cosa no lo renumera');
  await bien({ portatil: [{ ...v[0], codigo: '9911' }, { ...v[1], propiedad: 'InConexion' }] });
  assert.deepEqual((await leer()).portatil.d.map((x) => x.codigo), ['9911', '10002'], 'uno se corrige; el que era de InConexión sigue con el suyo');
  assert.deepEqual((await info()).porCorregir, []);
  assert.deepEqual(await bien({ portatil: [...(await leer()).portatil.d, inc('n', m('n'))] }), { n: '10003' }, 'el 10001 no se vuelve a usar');
});

test('la migración anota los alquilados que ya estaban, y volver a correrla no cambia nada', async () => {
  const v = { portatil: [alc('a', '8239'), alc('b', '13405'), alc('c', ''), inc('d', '10001')], admin: [{ id: 'e', tipo: 'Servidor', codigo: '5001', propiedad: 'Alcom' }] };
  for (const k in v) db.prepare("INSERT INTO inv_estado (seccion, valor, version, actualizadoPor, actualizadoAt) VALUES (?,?,1,'','')").run(k, JSON.stringify(v[k]));
  C.anotarExistentes(db, 'x');
  assert.deepEqual(C.anotarAlquilados(db, 'x'), { proveedor: 3, sistema: 0, sinCodigo: 1 });
  const filas = () => JSON.stringify(db.prepare('SELECT clave, seccion, activoId, hasta FROM inv_codigos_proveedor ORDER BY id').all());
  const una = filas(); C.anotarAlquilados(db, 'y'); assert.equal(filas(), una);
  assert.deepEqual((await leer()).portatil.d, v.portatil);
  assert.deepEqual((await info()).porCorregir, ['c'], 'solo el que no tiene código');
  assert.deepEqual(await bien({ portatil: [...v.portatil, inc('n', m('n'))] }), { n: '10002' });
});

test('Excel: alquilado sin código se rechaza con el motivo; al combinar no se cambia de propietario', async () => {
  await bien({ portatil: [alc('a', '8239'), inc('b', m('b'))] });
  const A = { propiedad: 'Alcom', dicePropietario: true };
  let r = await revisar([{ codigo: '', ...A }, { codigo: 'N/A', ...A }, { codigo: '8239', ...A }, { codigo: '0045', ...A }, { codigo: 'zz', ...A }, { codigo: 'ZZ', ...A }, { codigo: '', propiedad: 'InConexion' }, { codigo: '10001', propiedad: '' }]);
  assert.match(r[0].motivo, /Es alquilado \(Alcom\)/); assert.match(r[1].motivo, /Es alquilado \(Alcom\)/); assert.match(r[2].motivo, /8239 ya lo tiene otro equipo: Portátil LENOVO T14 \(Alcom\)/);
  assert.deepEqual(r[3], { codigo: '0045' }); assert.match(r[4].motivo, /repetido en el archivo/); assert.match(r[5].motivo, /repetido en el archivo/);
  assert.equal(r[6].codigo, '10002'); assert.match(r[7].motivo, /10001 ya lo tiene otro equipo/);
  r = await revisar([{ codigo: '8239', ...A }, { codigo: '10001', ...A }], 'combinar');
  assert.deepEqual(r[0], { codigo: '8239', id: 'a', propiedad: 'Alcom' }); assert.match(r[1].motivo, /10001 es de InConexion en el sistema/);
  r = await revisar([{ codigo: '8239', propiedad: 'InConexion', dicePropietario: true }], 'combinar'); assert.match(r[0].motivo, /8239 es de Alcom en el sistema/);
  r = await revisar([{ codigo: '8239', propiedad: 'InConexion', dicePropietario: false }], 'combinar'); assert.equal(r[0].id, 'a', 'si la fila no lo dice, es ese mismo');
  assert.equal((await con(request(app).post('/api/inv/codigos/revisar')).send({ piezas: [{ n: 0, seccion: 'portatil', propiedad: 5 }], modo: 'agregar' })).status, 400);
  // La carga guardada, y su reversión: el código del proveedor queda libre; el del sistema no se repite.
  const P = (await leer()).portatil.d, carga = { archivo: 'x.xlsx', modo: 'agregar', filas: 2, cargadas: 2, rechazadas: 0, orden: ['n'] };
  await mal({ portatil: [...P, alc('m', '')] }, /Es alquilado/, { carga: { ...carga, orden: [] } });
  const q = await poner({ portatil: [...P, alc('m', '0045'), inc('n', m('n'))] }, { carga }); assert.equal(q.status, 200, q.body.error);
  assert.equal((await con(request(app).post('/api/inv/cargas/' + q.body.carga + '/revertir')).send({})).status, 200);
  assert.deepEqual((await leer()).portatil.d, P);
  assert.deepEqual(await bien({ portatil: [...P, alc('o', '0045'), inc('p', m('p'))] }), { p: '10003' });
});

test('una copia restaurada deja cada código como venía, también un alquilado sin código', async () => {
  await bien({ portatil: [inc('a', m('a')), alc('b', '8239')] });
  const copia = (await leer()).portatil.d.concat({ id: 'c', propiedad: 'Alcom' });
  await bien({ portatil: [{ ...copia[0], propiedad: 'Alcom', codigo: 'AL-5' }] });
  await mal({ portatil: copia }, /Es alquilado \(Alcom\)/);
  await bien({ portatil: copia }, { copia: true });
  assert.deepEqual((await leer()).portatil.d.map((x) => x.codigo), ['10001', '8239', undefined]);
  assert.deepEqual((await info()).porCorregir, ['c']);
});

test('restaurar una copia y «Revertir carga» devuelven dos que ya compartían código; pero no se lo quitan a uno nuevo', async () => {
  const viejos = { portatil: [inc('a', '10044'), alc('x', 'AL-9')], monitor: [{ id: 'b', codigom: '10044', propiedad: 'Alcom', marcam: 'LG' }] };
  for (const k in viejos) db.prepare("INSERT INTO inv_estado (seccion, valor, version, actualizadoPor, actualizadoAt) VALUES (?,?,1,'','')").run(k, JSON.stringify(viejos[k]));
  require('../inv-codigos').anotarExistentes(db, 'x');
  const carga = { archivo: 'todo.xlsx', modo: 'reemplazar', filas: 1, cargadas: 1, rechazadas: 0, orden: [] }, cargar = async (nuevo, modo) => { const r = await poner(nuevo, { carga: { ...carga, modo } }); assert.equal(r.status, 200, r.body.error); return r.body.carga; };
  const revertir = (id) => con(request(app).post('/api/inv/cargas/' + id + '/revertir')).send({}), ahora = async () => { const g = await leer(); return { portatil: g.portatil.d, monitor: g.monitor.d }; };
  // «Reemplazar todo» los quita; revertir los devuelve tal cual.
  const id = await cargar({ portatil: [alc('n', 'ZZ-1')], monitor: [] }, 'reemplazar');
  let r = await revertir(id); assert.equal(r.status, 200, r.body.error); assert.deepEqual(await ahora(), viejos);
  // La copia, después de borrar todo, también.
  await bien({ portatil: [], monitor: [] }); await bien(viejos, { copia: true }); assert.deepEqual(await ahora(), viejos);
  // A mano, por Excel o si mientras tanto otro tomó ese código, no.
  await bien({ monitor: [] }); await mal({ monitor: viejos.monitor }, /10044 ya lo tiene otro equipo/); await mal({ monitor: viejos.monitor }, /10044 ya lo tiene otro equipo/, { carga });
  const otra = await cargar({ portatil: [viejos.portatil[0]] }, 'reemplazar'); await bien({ monitor: [{ id: 'c', codigom: 'AL-9', propiedad: 'Alcom', marcam: 'HP' }] });
  const antes = await ahora(); r = await revertir(otra); assert.equal(r.status, 409); assert.match(r.body.error, /AL-9 ya lo tiene otro equipo/); assert.deepEqual(await ahora(), antes, 'no cambió nada');
});

// ── Varios elementos a una persona ──
const gente = () => db.prepare("INSERT INTO gh_estado (clave, valor, version, actualizadoPor, actualizadoAt) VALUES ('inconexion_gh_empleados_v1', ?, 1, '', '')")
  .run(JSON.stringify([{ id: 'e1', nombre: 'Persona Uno', numId: '1.001', estado: 'Activo' }, { id: 'e2', nombre: 'Persona Dos', numId: '1002', estado: 'Activo' }, { id: 'e3', nombre: 'Persona Tres', numId: '1003', estado: 'Retirado' }]));
const AG = [1, 2, 3].map((i) => ({ id: 'gh-e' + i, ghId: 'e' + i, nombre: 'Persona ' + i, cedula: '100' + i, estado: 'Activo' }));
const a = (n, x) => ({ ...x, agenteId: 'gh-e' + n, persona: 'Persona ' + n, identificacion: '100' + n, estado: 'Asignado' });

test('una persona puede tener varios, también del mismo tipo; se suman y se devuelve uno solo', async () => {
  gente();
  await bien({ agentes: AG, monitor: ['a', 'b', 'c'].map((id) => ({ id, codigom: m(id), estado: 'Libre' })), torre: [{ id: 't', codigo: m('t'), estado: 'Libre' }], portatil: [inc('p', m('p'), { estado: 'Libre' })] });
  let g = await leer(); const M = g.monitor.d;
  await bien({ monitor: [a(1, M[0]), a(1, M[1]), M[2]], torre: [a(1, g.torre.d[0])], portatil: [a(1, g.portatil.d[0])] }); // dos monitores, torre y portátil
  await bien({ monitor: [a(1, M[0]), a(1, M[1]), a(1, M[2])] }); // y otro más
  await bien({ monitor: [a(1, M[0]), { ...M[1], estado: 'Libre' }, a(1, M[2])] }); // devuelve uno
  g = await leer(); assert.deepEqual(['monitor', 'torre', 'portatil'].map((k) => g[k].d.filter((x) => x.agenteId === 'gh-e1').length), [2, 1, 1]);
  const gh = (await con(request(app).get('/api/gh/inventario'))).body.inventario;
  assert.deepEqual([gh.monitor.length, gh.torre.length, gh.portatil.length], [2, 1, 1], 'Gestión humana los ve todos');
});

test('el servidor vuelve a mirar cada entrega: persona activa, y el elemento libre', async () => {
  gente();
  await bien({ agentes: AG, monitor: ['a', 'b', 'c'].map((id) => ({ id, codigom: m(id), marcam: 'LG', propiedad: 'InConexion', estado: id === 'c' ? 'En reparación' : 'Libre' })) });
  const M = (await leer()).monitor.d;
  await mal({ monitor: [a(3, M[0]), M[1], M[2]] }, /No se puede entregar Monitor LG \(InConexion\): la persona no está activa en Gestión humana/);
  await mal({ monitor: [{ ...a(1, M[0]), agenteId: 'no-existe' }, M[1], M[2]] }, /no está activa en Gestión humana/);
  await mal({ monitor: [M[0], M[1], a(1, M[2])] }, /está en reparación/);
  await bien({ monitor: [a(1, M[0]), M[1], M[2]] });
  await mal({ monitor: [a(2, M[0]), M[1], M[2]] }, /ya lo tiene otra persona: primero recíbelo/);
  // Una copia y un Excel traen lo que ya estaba entregado: no se miran.
  await bien({ monitor: [a(3, M[0]), M[1], M[2]] }, { copia: true });
  assert.equal((await poner({ monitor: [a(3, M[0]), a(3, M[1]), M[2]] }, { carga: { archivo: 'x', modo: 'combinar', filas: 1, cargadas: 1, rechazadas: 0, orden: [] } })).status, 200);
});

// ── Lo servido es lo que dice el generador ──
test('el generador y lo servido dicen lo mismo, y ya no hay «un elemento por categoría»', () => {
  const lee = (f) => fs.readFileSync(path.join(__dirname, '..', '..', 'public', 'gestion-humana', f), 'utf8'), app_ = lee('inventario-app.js'), gh = lee('inventario-gh.js');
  for (const [lista, js] of [[G.VARIOS, gh], [G.VARIOS_APP, app_]]) for (const [antes, despues] of lista) {
    assert.equal(js.split(despues).length - 1, 1, despues.slice(0, 80));
    if (!despues.includes(antes)) assert.ok(!js.includes(antes), antes.slice(0, 80));
  }
  assert.doesNotMatch(app_ + gh, /un elemento por categor/);
  assert.ok(app_.includes("await INV_COD.codigo('admin',id,nid,v('adTipo'))") && app_.includes('INV_COD.guardado(true)'));
});
