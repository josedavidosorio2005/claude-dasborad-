// sta-retirar-autorizaciones.test.js — Retirar autorizaciones de Gestión STA (pedido de Edwin, 16/12/2026).
// Casos que no debían estar en la STA salen de TODA la plataforma con una marca reversible (sta_casos.retiroId →
// sta_retiros). No se borra nada: «Devolver» los deja tal como estaban. Solo el administrador completo retira y devuelve.
//  - «Revisar» (dryRun) hace las cuentas y no escribe nada; retirar exige motivo y un respaldo completo hecho antes;
//  - los casos retirados no salen en ninguna lectura ni Excel, no se pueden gestionar y no vuelven a entrar con una carga;
//  - las pantallas que ya estaban abiertas se enteran: el supervisor con la lectura parcial y la asesora cada 20 s.
// La parte del navegador corre la app PUBLICADA (public/js/orlant-sta-app.js) completa, con un DOM mínimo, contra la ruta
// real. El HTML de Edwin (docs/orlant/sta/Gestion_STA.html) no cambia. Datos INVENTADOS.
'use strict';
const { test, before } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const bcrypt = require('bcryptjs');
const Database = require('better-sqlite3');
const { request, app, db, tokenFor, MASTER_PASSWORD } = require('./helpers');
const STA = require('../orlant-sta');
const ruta = require('../routes/orlant-sta');

const REPO = path.join(__dirname, '..', '..');
const leer = (r) => fs.readFileSync(path.join(REPO, r), 'utf8');
const APP = leer('public/js/orlant-sta-app.js');
const XLSX = require(path.join(REPO, 'public', 'js', 'vendor', 'xlsx-0.20.3.full.min.js'));
const H = (t) => ({ Authorization: 'Bearer ' + t });
const B = '/api/orlant/sta';
let admin, sup, supOtro, tA, tB, cli, ger, idA, idB;

function crear(user, nombre, rol, perms, asesorCampana) {
  return Number(db.prepare('INSERT INTO users (nombre, user, rol, active, password_hash, perms, asesorCampana, createdAt, debe_cambiar_password) VALUES (?,?,?,1,?,?,?,?,0)')
    .run(nombre, user, rol, bcrypt.hashSync('Clave#2026x', 4), JSON.stringify(perms), asesorCampana || null, new Date().toISOString()).lastInsertRowid);
}
// Números de los tres tipos: parecidos a un índice de arreglo (JS los ordena por número), largos y con letras.
const NUM = [];
for (let i = 1; i <= 12; i++) NUM.push(String(7000 + i * 3), String(9100000000 + i * 17), 'RET-INV-' + String(i).padStart(2, '0'));
const fila = (n, estado) => ({ 'Fecha Ingreso Sta': '2026-11-' + String((NUM.indexOf(n) % 20) + 1).padStart(2, '0') + ' 08:00:00', Entidad: 'ENTIDAD INVENTADA', 'Numero Autorizacion': n,
  Estado: estado || 'En proceso', 'Descripcion Cups': 'CUPS INVENTADO', 'Fecha Autorizacion': '2026-11-01 00:00:00', 'Fecha Expiracion': '2026-12-31 00:00:00', Servicio: 'SERVICIO INVENTADO' });
function excelB64(filas) {
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(filas, { header: STA.CAMPOS }), 'Base');
  return XLSX.write(wb, { type: 'base64', bookType: 'xlsx' });
}
const cargarBase = (archivo, filas) => request(app).post(B + '/cargas').set(H(sup)).send({ archivo, columnas: STA.CAMPOS, filas, archivoB64: excelB64(filas) });
const retirar = (cuerpo, t) => request(app).post(B + '/retiros').set(H(t || admin)).send(Object.assign({ archivo: 'retirar-inventado.xlsx', motivo: 'Motivo inventado' }, cuerpo));
const devolverRetiro = (id, cuerpo, t) => request(app).post(B + '/retiros/' + id + '/devolver').set(H(t || admin)).send(cuerpo || {});
const ok = (r, que) => { assert.equal(r.status, 200, (que || '') + ' ' + JSON.stringify(r.body).slice(0, 300)); return r.body; };
const codificar = (t, n, datos) => request(app).post(B + '/casos/' + encodeURIComponent(n) + '/codificar').set(H(t)).send(datos);

// Toda la base de la STA, para comparar antes y después.
const foto = () => ({
  casos: db.prepare('SELECT * FROM sta_casos ORDER BY id').all(),
  gestiones: db.prepare('SELECT * FROM sta_gestiones ORDER BY id').all(),
  cargas: db.prepare('SELECT id, leidas, nuevos, dup, eliminados, eliminadaAt, length(archivoGz) bytes FROM sta_cargas ORDER BY id').all(),
  config: db.prepare('SELECT tipis, efectivas, columnas FROM sta_config').all(),
});
const sinMarca = (f) => Object.assign({}, f, { casos: f.casos.map((c) => Object.assign({}, c, { retiroId: null })) });
// Lo que ve cada quien (sin la hora ni el rev, que cambian solos).
async function vistas() {
  const limpio = (o) => { const x = JSON.parse(JSON.stringify(o)); delete x.ahora; delete x.rev; delete x.epoca; return x; };
  const g = (u, t) => request(app).get(B + u).set(H(t)).then((r) => limpio(ok(r, u)));
  return {
    supervisor: await g('/estado', sup), asesoraA: await g('/estado', tA), asesoraB: await g('/estado', tB), cliente: await g('/estado?vista=cliente', cli),
    resumen: await g('/resumen', cli), cargas: await g('/cargas', sup), gestiones: await g('/gestiones', sup), hay: await g('/hay', cli),
  };
}
const activos = () => db.prepare("SELECT COUNT(*) n FROM sta_casos WHERE campana = 'ORLANT' AND retiroId IS NULL").get().n;
const ultimoHistorial = (accion) => db.prepare('SELECT detalle, actor FROM historial WHERE accion = ? ORDER BY id DESC').get(accion);

// Respaldo de mentira (el de verdad tiene su propia prueba): cuenta cuántas veces se pide y con cuántos casos activos.
const respaldarReal = ruta.respaldar;
const respaldos = [];
ruta.respaldar = async () => { respaldos.push(activos()); return 'respaldo-inventado.db'; };

let carga1, carga2, pendA, gestA, gestCitas, rellA, pendB, libre, fuera, histNum;
before(async () => {
  admin = await tokenFor('admin', MASTER_PASSWORD);
  crear('ret_sup', 'Líder Inventada Ret', 'SUPERVISOR', { campana_ORLANT: true, cliente_ORLANT: true });
  crear('ret_sup2', 'Líder Inventada Otra', 'SUPERVISOR', { campana_MOBILIZE: true });
  crear('ret_cli', 'Cliente Inventado Ret', 'CLIENTES_DASH', { ClientesDash: true, cliente_ORLANT: true });
  crear('ret_ger', 'Gerencia Inventada Ret', 'GERENCIA', { cliente_ORLANT: true, campana_ORLANT: true });
  idA = crear('ret_a', 'Asesora Inventada Ret A', 'ASESOR', { campana_ORLANT: true }, 'ORLANT');
  idB = crear('ret_b', 'Asesora Inventada Ret B', 'ASESOR', { campana_ORLANT: true }, 'ORLANT');
  [sup, supOtro, cli, ger, tA, tB] = await Promise.all(['ret_sup', 'ret_sup2', 'ret_cli', 'ret_ger', 'ret_a', 'ret_b'].map((u) => tokenFor(u, 'Clave#2026x')));
  carga1 = ok(await cargarBase('base-ret-1.xlsx', NUM.slice(0, 24).map((n) => fila(n))), 'carga 1').cargaId;
  // La base siguiente es acumulada, como las reales: trae también todos los números de la primera.
  carga2 = ok(await cargarBase('base-ret-2.xlsx', NUM.slice(0, 30).map((n) => fila(n))), 'carga 2').cargaId;
  ok(await request(app).post(B + '/asignar').set(H(sup)).send({ agenteId: idA, cantidad: 8 }));
  ok(await request(app).post(B + '/asignar').set(H(sup)).send({ agenteId: idB, cantidad: 4 }));
  const de = (id) => db.prepare("SELECT numero FROM sta_casos WHERE agenteId = ? AND estado = 'pendiente' ORDER BY id").all(id).map((r) => r.numero);
  const a = de(idA);
  [gestA, gestCitas, rellA] = a;
  pendA = a.slice(3);
  pendB = de(idB);
  ok(await codificar(tA, gestA, { tipi: 'No contesta', obs: 'Obs inventada 1' }));
  ok(await codificar(tA, gestCitas, { tipi: 'Agendado', obs: 'Obs inventada 2', citas: 2 }));
  ok(await codificar(tA, rellA, { tipi: 'Volver a llamar', obs: 'Obs inventada 3', cuando: '2099-01-01 08:00:00' }));
  const libres = db.prepare("SELECT numero FROM sta_casos WHERE agenteId IS NULL AND estado = 'pendiente' ORDER BY id").all().map((r) => r.numero);
  [libre, fuera] = libres;
  ok(await request(app).post(B + '/estados').set(H(sup)).send({ archivo: 'e.xlsx', filas: [{ numero: fuera, estado: 'Facturado' }] }));
  // Histórico: un caso disponible cuya gestión vieja cuenta a nombre de la asesora A (histCuenta).
  histNum = 'RET-HIST-1';
  ok(await request(app).post(B + '/historico').set(H(sup)).send({ archivo: 'h.xlsx', filas: [Object.assign(fila(histNum), { codificacion: 'Agendado', observacion: 'Vieja inventada', fechaGestion: '2026-10-05', asesor: 'Asesora Inventada Ret A' })] }));
});
// Los que se retiran en casi todas las pruebas: uno o más de cada parte.
const LISTA = () => [pendA[0], pendA[1], gestA, gestCitas, rellA, pendB[0], libre, fuera, histNum];

test('«Revisar»: dice qué saldría, con cifras de antes y después, y no escribe nada', async () => {
  const antes = foto(), rev = STA.revActual(db), hist = db.prepare('SELECT COUNT(*) n FROM historial').get().n, v = await vistas();
  const lista = LISTA();
  const r = ok(await retirar({ numeros: lista.concat([lista[0], ' ' + lista[1] + '.0 ', '', 'NO-EXISTE-INV']), dryRun: true, motivo: '' }));
  assert.equal(r.dryRun, true);
  assert.deepEqual([r.leidos, r.repetidos, r.sinNum, r.noExisten, r.noExistenLista, r.yaRetirados, r.conservados], [13, 2, 1, 1, ['NO-EXISTE-INV'], 0, 0]);
  assert.equal(r.aRetirar, 9);
  assert.deepEqual(r.porParte, { sinAsignar: 2, asignadoPendiente: 3, gestionado: 3, fuera: 1 });
  assert.deepEqual(r.porAsesora, { 'Asesora Inventada Ret A': 2, 'Asesora Inventada Ret B': 1 });
  assert.deepEqual([r.gestiones, r.citas, r.rellamadasPendientes], [4, 3, 1], 'citas: 2 de la gestión actual y 1 del histórico, que también cuenta');
  assert.equal(Object.values(r.porCarga).reduce((a, b) => a + b, 0), 9, 'cada caso, en su carga');
  assert.deepEqual([r.totalAntes, r.totalDespues], [31, 22]);
  assert.match(r.mensaje, /^Revisión \(no se retiró nada\): se retirarían 9 casos .*31 → 22$/);
  assert.equal(r.retiroId, undefined);
  assert.deepEqual(foto(), antes, 'ninguna tabla cambió');
  assert.equal(STA.revActual(db), rev);
  assert.equal(db.prepare('SELECT COUNT(*) n FROM sta_retiros').get().n, 0);
  assert.equal(db.prepare('SELECT COUNT(*) n FROM historial').get().n, hist, 'revisar no deja registro');
  assert.equal(respaldos.length, 0, 'revisar no hace respaldo');
  assert.deepEqual(await vistas(), v);
});

test('permisos: retirar y devolver, solo el administrador completo; la lista, también el supervisor de ORLANT', async () => {
  const numeros = LISTA();
  for (const [t, que] of [[sup, 'supervisor de ORLANT'], [supOtro, 'otro supervisor'], [tA, 'asesora'], [cli, 'cliente'], [ger, 'gerencia']]) {
    assert.equal((await retirar({ numeros }, t)).status, 403, que);
    assert.equal((await retirar({ numeros, dryRun: true }, t)).status, 403, que + ' (revisar)');
    assert.equal((await devolverRetiro(1, {}, t)).status, 403, que + ' (devolver)');
  }
  for (const t of [supOtro, tA, cli, ger]) assert.equal((await request(app).get(B + '/retiros').set(H(t))).status, 403);
  assert.equal((await request(app).post(B + '/retiros').send({ numeros })).status, 401);
  assert.equal((await request(app).get(B + '/retiros')).status, 401);
  assert.deepEqual(ok(await request(app).get(B + '/retiros').set(H(sup))), { retiros: [], numeros: [], puedeRetirar: false });
  assert.equal(ok(await request(app).get(B + '/retiros').set(H(admin))).puedeRetirar, true);
  assert.equal(ok(await request(app).get(B + '/estado').set(H(sup))).puedeRetirar, false, 'el supervisor no ve la tarjeta');
  assert.equal(ok(await request(app).get(B + '/estado').set(H(admin))).puedeRetirar, true);
  assert.equal(activos(), 31);
});

test('pedidos inválidos: 400 con su mensaje, sin respaldo ni cambios', async () => {
  const antes = foto();
  for (const [cuerpo, re] of [[{ numeros: [] }, /no trae números/], [{ numeros: 'x' }, /no trae números/], [{ archivo: ' ', numeros: ['1'] }, /nombre del archivo/],
    [{ numeros: [NUM[0]], motivo: '  ' }, /motivo/], [{ numeros: [NUM[0]], motivo: { a: 1 } }, /motivo/], [{ numeros: [NUM[0]], motivo: 'x'.repeat(301) }, /muy largo/]]) {
    const r = await retirar(cuerpo);
    assert.equal(r.status, 400, JSON.stringify(cuerpo).slice(0, 80));
    assert.match(r.body.error, re);
  }
  // Solo números que no existen: responde la revisión y no hace respaldo ni deja un retiro vacío.
  const nada = ok(await retirar({ numeros: ['NO-EXISTE-INV', { a: 1 }, null, ['x']] }));
  assert.deepEqual([nada.aRetirar, nada.noExisten, nada.sinNum, nada.retiroId], [0, 1, 3, undefined]);
  for (const id of ['abc', '-1', '1.5', '99999']) assert.ok([400, 404].includes((await devolverRetiro(id)).status), id);
  assert.equal(respaldos.length, 0);
  assert.deepEqual(foto(), antes);
});

test('si el respaldo falla no se retira nada', async () => {
  const antes = foto(), bueno = ruta.respaldar;
  ruta.respaldar = async () => { throw new Error('disco lleno (inventado)'); };
  const error = console.error; console.error = () => {};
  try {
    const r = await retirar({ numeros: LISTA() });
    assert.equal(r.status, 500);
    assert.match(r.body.error, /respaldo.*no se retiró nada/);
  } finally { ruta.respaldar = bueno; console.error = error; }
  assert.deepEqual(foto(), antes);
  assert.equal(db.prepare('SELECT COUNT(*) n FROM sta_retiros').get().n, 0);
});

test('retirar: salen de todas las lecturas; sus datos y su historial quedan en la base; «Devolver» los deja igual', async () => {
  const antes = foto(), v0 = await vistas(), lista = LISTA(), fueraDe = new Set(lista);
  const r = ok(await retirar({ numeros: lista }));
  assert.deepEqual([r.dryRun, r.aRetirar, r.retirados, r.totalAntes, r.totalDespues, r.respaldo], [false, 9, 9, 31, 22, 'respaldo-inventado.db']);
  assert.deepEqual(respaldos.splice(0), [31], 'un solo respaldo, hecho antes de retirar');
  assert.equal(activos(), 22);

  // En la base no se borró ni se cambió nada más que la marca.
  const tras = foto();
  assert.deepEqual(sinMarca(tras), sinMarca(antes));
  assert.deepEqual(tras.casos.filter((c) => c.retiroId !== null).map((c) => c.numero).sort(), lista.slice().sort());
  const reg = db.prepare('SELECT * FROM sta_retiros').all();
  assert.equal(reg.length, 1);
  assert.deepEqual([reg[0].archivo, reg[0].motivo, reg[0].retirados, reg[0].respaldo, reg[0].devueltoAt], ['retirar-inventado.xlsx', 'Motivo inventado', 9, 'respaldo-inventado.db', null]);
  assert.match(reg[0].por, /admin/i);
  const h = ultimoHistorial('STA_RETIRAR');
  assert.match(h.detalle, /^ORLANT · retiro \d+: 9 casos \(2 sin asignar, 3 asignados pendientes, 3 gestionados, 1 fuera de gestión\) · STA 31 → 22 · respaldo /);
  assert.match(h.actor, /admin/i);

  // Ninguna lectura los trae, y las cuentas son exactamente las de los que quedan.
  const v = await vistas();
  const quedan = (casos) => casos.filter((c) => !fueraDe.has(c._id));
  assert.deepEqual(v.supervisor.casos, quedan(v0.supervisor.casos));
  assert.deepEqual(v.asesoraA.casos, quedan(v0.asesoraA.casos));
  assert.deepEqual(v.asesoraB.casos, quedan(v0.asesoraB.casos));
  assert.equal(v0.asesoraA.histCuenta.length, 1);
  assert.deepEqual(v.asesoraA.histCuenta, [], 'tampoco la gestión del histórico que contaba');
  assert.equal(v.cliente.casos.length, 22);
  assert.equal(v.resumen.total, 22);
  assert.deepEqual([v.resumen.gestionados, v.resumen.citas, v.resumen.agendas, v.resumen.fueraGestion, v.resumen.porTipi], [0, 0, 0, 0, {}], 'los 3 gestionados (2 citas) y el histórico (1 cita) ya no suman');
  assert.equal(v0.resumen.citas - v.resumen.citas, r.citas, 'las citas que anunció son las que bajaron en las gráficas');
  assert.deepEqual(v.gestiones.gestiones.filter((g) => fueraDe.has(g.numero)), []);
  assert.equal(v0.gestiones.gestiones.length - v.gestiones.gestiones.length, 4);
  assert.equal(v0.gestiones.gestiones.length - v.gestiones.gestiones.length, r.gestiones);
  for (const t of ['supervisor', 'asesoraA', 'asesoraB', 'cliente', 'gestiones']) for (const n of lista) assert.ok(!JSON.stringify(v[t]).includes('"' + n + '"'), t + ' no nombra ' + n);
  const cargas = new Map(v.cargas.cargas.map((c) => [c.id, c]));
  assert.equal([...cargas.values()].reduce((s, c) => s + c.retirados, 0), 9);
  assert.equal([...cargas.values()].reduce((s, c) => s + c.casosActuales, 0), 22);
  assert.equal(cargas.get(carga1).casosActuales + cargas.get(carga1).retirados, 24);

  // La lista de retiros (la lee también el supervisor, para quitar esos números del Excel original).
  const l = ok(await request(app).get(B + '/retiros').set(H(sup)));
  assert.deepEqual(l.numeros.slice().sort(), lista.slice().sort());
  assert.deepEqual([l.retiros.length, l.retiros[0].retirados, l.retiros[0].actuales, l.retiros[0].conservarGestionados], [1, 9, 9, false]);

  // Retirarlos otra vez no hace nada: ni respaldo ni otro retiro.
  const otra = ok(await retirar({ numeros: lista }));
  assert.deepEqual([otra.aRetirar, otra.yaRetirados, otra.retiroId], [0, 9, undefined]);
  assert.equal(respaldos.length, 0);

  // «Devolver»: primero sin escribir; después, todo como antes (datos, asesora, gestión y todas las lecturas).
  const rev = ok(await devolverRetiro(r.retiroId, { dryRun: true }));
  assert.deepEqual([rev.dryRun, rev.aDevolver, rev.totalAntes, rev.totalDespues], [true, 9, 22, 31]);
  assert.equal(activos(), 22);
  const d = ok(await devolverRetiro(r.retiroId));
  assert.deepEqual([d.aDevolver, d.totalAntes, d.totalDespues], [9, 22, 31]);
  assert.deepEqual(foto(), antes);
  assert.deepEqual(await vistas(), v0);
  assert.match(ultimoHistorial('STA_RETIRO_DEVOLVER').detalle, /^ORLANT · retiro \d+: 9 casos volvieron · STA 22 → 31$/);
  const fin = ok(await request(app).get(B + '/retiros').set(H(admin)));
  assert.deepEqual([fin.numeros, fin.retiros[0].actuales, fin.retiros[0].devueltos], [[], 0, 9]);
  assert.match(fin.retiros[0].devueltoPor, /admin/i);
  assert.equal((await devolverRetiro(r.retiroId)).status, 409, 'un retiro se devuelve una vez');
});

test('un caso retirado no se puede gestionar, asignar, mover ni regresar, y no vuelve a entrar con ninguna carga', async () => {
  const lista = LISTA();
  const r = ok(await retirar({ numeros: lista }));
  const congelado = () => db.prepare('SELECT * FROM sta_casos WHERE retiroId IS NOT NULL ORDER BY id').all();
  const antes = congelado();
  assert.equal(antes.length, 9);
  assert.equal((await codificar(tA, pendA[0], { tipi: 'No contesta', obs: 'x' })).status, 409);
  assert.equal((await codificar(tA, rellA, { tipi: 'No contesta', obs: 'x' })).status, 409);
  assert.equal((await request(app).post(B + '/casos/' + encodeURIComponent(rellA) + '/rellamada').set(H(tA)).send({ accion: 'pos' })).status, 409);
  assert.equal((await request(app).get(B + '/casos/' + encodeURIComponent(gestA) + '/gestiones').set(H(tA))).status, 403);
  assert.equal((await request(app).get(B + '/casos/' + encodeURIComponent(gestA) + '/gestiones').set(H(sup))).status, 404);
  assert.equal(ok(await request(app).post(B + '/devolver').set(H(sup)).send({ agenteId: idA, numeros: [pendA[0], pendA[1]] })).devueltos, 0);
  assert.equal(ok(await request(app).post(B + '/pasar').set(H(sup)).send({ agenteId: idA, destinoId: idB, numeros: [pendA[0]] })).pasados, 0);
  for (const cuerpo of [{ numeros: [gestA, gestCitas, rellA] }, { tipi: 'No contesta' }, { tipi: 'Agendado' }]) assert.equal(ok(await request(app).post(B + '/gestionados/regresar').set(H(sup)).send(cuerpo)).regresados, 0);
  const pedidos = ok(await request(app).post(B + '/asignar').set(H(sup)).send({ agenteId: idB, cantidad: 500 }));
  assert.equal(pedidos.asignados, pedidos.disponibles);
  ok(await request(app).post(B + '/devolver').set(H(sup)).send({ agenteId: idB, cantidad: 500 }));
  // Cargas: los retirados se cuentan aparte (una vez cada uno) y no cambian de Estado.
  const c = ok(await cargarBase('base-ret-3.xlsx', lista.concat([lista[0]]).map((n) => fila(n, 'Sin contacto')).concat([fila('RET-NUEVO-1')])));
  assert.deepEqual([c.nuevos, c.dup, c.actEst, c.retirados], [1, 0, 0, 9]);
  // Pedido del usuario (21/12/2026): dice cuándo y con qué archivo se retiraron. Sin punto final: lo pone la pantalla.
  const dia = STA.retiros(db).find((x) => x.id === r.retiroId).fecha.slice(0, 10).split('-').reverse().join('/');
  assert.equal(c.mensaje, `Entró 1 caso nuevo. 9 no entraron porque ya se habían retirado de la STA el ${dia} («retirar-inventado.xlsx»). Esta carga no retiró ningún caso`);
  assert.match(ultimoHistorial('STA_CARGA').detalle, /9 retirados \(no entraron\)/);
  const e = ok(await request(app).post(B + '/estados').set(H(sup)).send({ archivo: 'e2.xlsx', filas: lista.map((n) => ({ numero: n, estado: 'Cumplida' })) }));
  assert.deepEqual([e.actualizados, e.noExisten, e.retirados], [0, 0, 9]);
  const hg = (dryRun) => request(app).post(B + '/historico').set(H(sup)).send({ archivo: 'h2.xlsx', dryRun, filas: [Object.assign(fila(gestA, 'Facturado'), { codificacion: 'Agendado', fechaGestion: '2026-10-06', asesor: 'Asesora Inventada Ret A' })] });
  const hr = ok(await hg(true));
  assert.deepEqual([hr.nuevos, hr.existen, hr.retirados], [0, 1, 1]);
  assert.match(hr.mensaje, /1 ya existían \(rechazados; 1 de ellos están retirados\)/);
  // Eliminar la base por la que entraron borra solo los activos: los retirados se quedan, para poder devolverlos.
  const b = ok(await request(app).delete(B + '/cargas/' + carga1).set(H(sup)));
  assert.ok(b.eliminados > 0);
  assert.deepEqual(congelado(), antes, 'nada los tocó');
  assert.equal(ok(await devolverRetiro(r.retiroId)).aDevolver, 9);
  assert.equal(db.prepare("SELECT estado FROM sta_casos WHERE numero = ?").get(gestCitas).estado, 'gestionado');
});

test('«Conservar los ya gestionados»: salen los demás y los gestionados se quedan con su codificación', async () => {
  const lista = LISTA();
  const r = ok(await retirar({ numeros: lista, conservarGestionados: true }));
  assert.deepEqual([r.aRetirar, r.conservados, r.porParte.gestionado], [6, 3, 0]);
  for (const n of [gestA, gestCitas, rellA]) assert.equal(db.prepare('SELECT retiroId FROM sta_casos WHERE numero = ?').get(n).retiroId, null);
  assert.equal(ok(await request(app).get(B + '/retiros').set(H(admin))).retiros[0].conservarGestionados, true);
  // Otro retiro encima, solo con los que faltan: cada uno se devuelve por separado.
  const r2 = ok(await retirar({ numeros: lista }));
  assert.deepEqual([r2.aRetirar, r2.yaRetirados], [3, 6]);
  assert.equal(ok(await devolverRetiro(r.retiroId)).aDevolver, 6);
  assert.deepEqual(STA.numerosRetirados(db).sort(), [gestA, gestCitas, rellA].sort());
  assert.equal(ok(await devolverRetiro(r2.retiroId)).aDevolver, 3);
  assert.deepEqual(STA.numerosRetirados(db), []);
  assert.deepEqual(ok(await retirar({ numeros: lista, conservarGestionados: 'true', dryRun: true })).conservados, 0, 'solo vale true, no un texto');
});

test('el respaldo de verdad: copia completa y legible de la base, junto a ella y sin detener la app', async () => {
  const nombre = await respaldarReal();
  assert.match(nombre, /^inconexion-\d{8}-\d{6}Z\.db$/);
  const dir = path.join(path.dirname(db.DB_PATH), 'antes-de-retirar-sta'), archivo = path.join(dir, nombre);
  try {
    const copia = new Database(archivo, { readonly: true });
    assert.equal(copia.pragma('integrity_check', { simple: true }), 'ok');
    for (const t of ['sta_casos', 'sta_gestiones', 'sta_cargas', 'sta_retiros', 'users', 'historial']) assert.equal(copia.prepare(`SELECT COUNT(*) n FROM ${t}`).get().n, db.prepare(`SELECT COUNT(*) n FROM ${t}`).get().n, t);
    copia.close();
  } finally {
    for (const s of ['', '-wal', '-shm', '-journal']) fs.rmSync(archivo + s, { force: true });
    try { fs.rmdirSync(dir); } catch (e) { /* quedó otra copia: no es de esta prueba */ }
  }
});

test('guardiana: toda consulta de casos de la STA excluye los retirados (o está en la lista, con su razón)', () => {
  const PERMITIDAS = [
    // Escriben por id una fila que quien las llama ya revisó.
    "db.prepare('UPDATE sta_casos SET datos = ?, hist = ?, estado = ?, agenteId = ?, asignado = ?, rell = ? WHERE id = ?')",
    "db.prepare('UPDATE sta_casos SET rell = ? WHERE id = ?').run(JSON.stringify(rell), r.id);",
    "db.prepare(\"UPDATE sta_casos SET estado = 'gestionado', tipi = ?, obs = ?, fg = ?, citas = ?, rell = ?, prev = ? WHERE id = ?\")",
    "out = filaCaso(db.prepare('SELECT * FROM sta_casos WHERE id = ?').get(r.id));",
    // Leen la marca justo después (cargar, actualizarEstados y codificar).
    "const leer = db.prepare('SELECT * FROM sta_casos WHERE campana = ? AND numero = ?');",
    "const leer = db.prepare('SELECT * FROM sta_casos WHERE campana = ? AND numero = ?');",
    "const r = db.prepare('SELECT * FROM sta_casos WHERE campana = ? AND numero = ?').get(CAMPANA, normClave(numero));",
    // Migración del historial de gestiones (Fase STA17), ya corrida: no muestra nada.
    "for (const r of db.prepare('SELECT numero, agenteId, tipi, obs, fg, citas, prev FROM sta_casos WHERE campana = ? ORDER BY id').all(CAMPANA)) {",
  ];
  const faltan = PERMITIDAS.slice(), malas = [];
  const servidor = path.join(REPO, 'server');
  const archivos = fs.readdirSync(servidor).filter((f) => f.endsWith('.js')).map((f) => path.join(servidor, f))
    .concat(fs.readdirSync(path.join(servidor, 'routes')).filter((f) => f.endsWith('.js')).map((f) => path.join(servidor, 'routes', f)));
  let vistas = 0;
  for (const f of archivos) {
    const src = fs.readFileSync(f, 'utf8');
    src.split(/\r?\n/).forEach((linea, i) => {
      if (!/\b(FROM|JOIN|UPDATE) sta_casos\b/.test(linea) || /^\s*\/\//.test(linea) || /CREATE (TRIGGER|TABLE|INDEX)/.test(linea)) return;
      vistas++;
      // Cada aparición de la tabla en la línea debe llevar su propia condición (los conteos de «cargas» van varios por línea).
      const tablas = (linea.match(/\b(?:FROM|JOIN|UPDATE) sta_casos\b/g) || []).length, filtros = (linea.match(/\bretiroId\b/g) || []).length;
      if (filtros >= tablas) return;
      const k = faltan.indexOf(linea.trim());
      if (k >= 0) faltan.splice(k, 1); else malas.push(path.basename(f) + ':' + (i + 1) + ' ' + linea.trim().slice(0, 140));
    });
  }
  assert.ok(vistas > 25, 'encontró las consultas (' + vistas + ')');
  assert.deepEqual(malas, [], 'consultas de sta_casos sin «retiroId IS NULL»');
  assert.deepEqual(faltan, [], 'la lista de permitidas tiene consultas que ya no existen');
});

// ── La app publicada, completa, con un DOM mínimo ──
function elemento(id) {
  const clases = new Set();
  return { id, innerHTML: '', textContent: '', value: '', checked: false, disabled: false, style: {}, dataset: {}, scrollTop: 0, scrollLeft: 0, clientWidth: 900,
    classList: { add: (c) => clases.add(c), remove: (c) => clases.delete(c), contains: (c) => clases.has(c), toggle: (c, on) => { const x = on === undefined ? !clases.has(c) : on; if (x) clases.add(c); else clases.delete(c); } },
    addEventListener() {}, focus() {}, select() {}, remove() {}, appendChild() {}, insertAdjacentHTML() {}, querySelector: () => elemento('x'), querySelectorAll: () => [] };
}
function montar(token) {
  const els = new Map(), $ = (id) => { if (!els.has(id)) els.set(id, elemento(id)); return els.get(id); };
  // La tabla de la bandeja: al repintarla, su desplazamiento vuelve a 0, como en el navegador.
  const bandeja = $('agTabla'); let html = '', tw = null, pintadas = 0;
  Object.defineProperty(bandeja, 'innerHTML', { get: () => html, set: (v) => { html = v; pintadas++; tw = v.includes('class="tw"') ? elemento('tw') : null; } });
  const raiz = { getElementById: $, addEventListener() {}, querySelectorAll: () => [],
    querySelector: (s) => (s === '#agTabla .tw' ? tw : s === '#alertaRell' ? null : $('sel:' + s)) };
  const teclas = [], excel = [], llamadas = [];
  const pedir = async (metodo, u, cuerpo) => {
    llamadas.push(metodo + ' ' + u);
    const r = await request(app)[metodo.toLowerCase()]('/api' + u).set(H(token)).send(cuerpo);
    if (r.status >= 400) throw Object.assign(new Error(r.body.error || 'error ' + r.status), { status: r.status });
    return r.body;
  };
  // El envoltorio de la plataforma (public/js/orlant-sta.js) con su API real; solo la descarga del archivo va aparte.
  const env = { module: { exports: {} }, apiRequest: pedir, encodeURIComponent };
  vm.runInNewContext(leer('public/js/orlant-sta.js') + '\nmodule.exports.api = _staApi;', env);
  const api = Object.assign({}, env.module.exports.api());
  api.archivoCarga = async (id) => { const r = await request(app).get(B + '/cargas/' + id + '/archivo').set(H(token)).responseType('blob'); return r.status === 200 ? { nombre: 'base.xlsx', datos: r.body } : null; };
  const descargas = [];
  const ventana = {};
  const ctx = { window: ventana, console, XLSX: Object.assign({}, XLSX, { writeFile: (wb, nombre) => excel.push({ wb, nombre }) }), URL: { createObjectURL: () => 'blob:x', revokeObjectURL() {} }, Blob: class {},
    setTimeout: () => 0, clearTimeout() {}, setInterval: () => 0, clearInterval() {}, addEventListener() {}, innerWidth: 1200, innerHeight: 800,
    FileReader: class { readAsArrayBuffer(f) { this.result = f.datos; this.onload({ target: { result: f.datos } }); } },
    document: { title: 'x', addEventListener: (t, f) => teclas.push(f), removeEventListener() {}, body: { appendChild() {} }, createElement: () => Object.assign(elemento('a'), { click() { descargas.push(this.download); } }) } };
  vm.runInNewContext(APP + '\nthis.crear = staCrearApp;', ctx);
  const inst = ctx.crear(raiz, api, () => true, () => {});
  return { inst, app: ventana.STAapp, $, excel, descargas, llamadas, tw: () => tw, pintadas: () => pintadas, aceptar: () => teclas.pop()({ key: 'Enter' }) };
}
const filasExcel = (x) => XLSX.utils.sheet_to_json(x.wb.Sheets[x.wb.SheetNames[0]], { defval: '' });
const numeros = (x) => filasExcel(x).map((f) => String(f['Numero Autorizacion']));
const archivoDe = (lista, col) => {
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([['Reporte inventado'], [col || 'Número  Autorización', 'Otra']].concat(lista.map((n) => [n, 'x']))), 'H');
  return { name: 'para-retirar.xlsx', datos: XLSX.write(wb, { type: 'array', bookType: 'xlsx' }) };
};
const total = (s) => Number((s.$('kpisBase').innerHTML.match(/Total en base<\/small><b>([\d.]+)</) || [])[1].replace(/\./g, ''));

test('pantalla del administrador: revisar, confirmar, cifras de antes y después, y «Devolver»', async () => {
  const s = montar(admin), T = activos(), lista = LISTA();
  await s.inst.iniciar();
  assert.equal(s.$('cardRetirar').classList.contains('hidden'), false, 'el administrador ve la tarjeta');
  assert.equal(total(s), T);
  await s.app.procesarRetiro(archivoDe(lista));
  assert.match(s.$('retMsg').innerHTML, /Revisión \(no se retiró nada\): se retirarían 9 casos/);
  assert.match(s.$('retMsg').innerHTML, /onclick="STAapp\.confirmarRetiro\(\)">Retirar 9 casos</);
  assert.equal(activos(), T, 'subir el archivo no cambia nada');
  // Sin motivo no avanza; cambiar «conservar» obliga a revisar otra vez.
  await s.app.confirmarRetiro();
  assert.equal(s.$('toast').textContent, 'Escribe el motivo del retiro');
  s.$('retMotivo').value = 'No correspondían a la STA (inventado)';
  s.$('retConservar').checked = true;
  await s.app.confirmarRetiro();
  assert.match(s.$('retMsg').innerHTML, /vuelve a cargar el archivo/);
  s.$('retConservar').checked = false;
  await s.app.procesarRetiro(archivoDe(lista, 'numero autorizacion'));
  const p = s.app.confirmarRetiro();
  assert.equal(activos(), T, 'todavía falta confirmar');
  s.aceptar();
  await p;
  assert.equal(activos(), T - 9);
  assert.match(s.$('retMsg').innerHTML, new RegExp(`se retiraron 9 casos[\\s\\S]*Casos en la STA: ${T} → ${T - 9}[\\s\\S]*Respaldo completo de la base antes del retiro: respaldo-inventado\\.db`));
  assert.equal(total(s), T - 9, 'las tarjetas de arriba también');
  assert.match(s.$('histCargas').innerHTML, /\(\d+ retirados\)/, 'el historial de cargas dice cuántos tiene cada una');
  await s.app.pintarRetiros();
  const id = (s.$('retLista').innerHTML.match(/STAapp\.devolverRetiro\('(\d+)'\)/) || [])[1];
  assert.ok(id, 'el retiro queda en la lista con «Devolver»');
  const d = s.app.devolverRetiro(id);
  await new Promise((r) => setTimeout(r, 100));
  s.aceptar();
  await d;
  assert.equal(activos(), T);
  assert.equal(total(s), T);
  // Un archivo sin la columna no llega al servidor.
  const n = s.llamadas.length;
  await s.app.procesarRetiro(archivoDe(lista, 'Cédula'));
  assert.match(s.$('retMsg').innerHTML, /No encontré la columna/);
  assert.equal(s.llamadas.length, n);
});

test('pantalla del supervisor abierta desde antes: sin la tarjeta; se entera con la lectura parcial y queda igual que una recién abierta', async () => {
  const s = montar(sup), T = activos(), lista = LISTA();
  await s.inst.iniciar();
  assert.equal(s.$('cardRetirar').classList.contains('hidden'), true, 'el supervisor no ve la tarjeta');
  assert.ok(!s.llamadas.includes('GET /orlant/sta/retiros'));
  const r = ok(await retirar({ numeros: lista }));
  const parcial = STA.estadoSupervisorDesde(db, STA.revActual(db) - 9, STA.EPOCA);
  assert.deepEqual([parcial.parcial, parcial.casos.length, parcial.borrados.slice().sort()], [true, 0, lista.slice().sort()], 'la lectura parcial los manda como borrados');
  const igual = async (que) => {
    await s.inst.refrescar(); s.app.pintarBase();
    const nueva = montar(sup); await nueva.inst.iniciar();
    for (const id of ['kpisBase', 'histCargas']) assert.equal(s.$(id).innerHTML, nueva.$(id).innerHTML, que + ': ' + id);
    const orden = (x) => { x.excel.length = 0; return x.app.exportarExcel().then(() => numeros(x.excel[0])); };
    const a = await orden(s);
    assert.deepEqual(a, await orden(nueva), que + ': los mismos casos en el mismo orden');
    return a;
  };
  const tras = await igual('después de retirar');
  assert.equal(tras.length, T - 9);
  assert.deepEqual(tras.filter((n) => lista.includes(n)), []);
  ok(await devolverRetiro(r.retiroId));
  assert.equal(STA.estadoSupervisorDesde(db, STA.revActual(db) - 1, STA.EPOCA), null, 'al devolver, la lectura siguiente es la completa');
  assert.equal((await igual('después de devolver')).length, T);
});

test('descargas desde una pantalla abierta antes del retiro: ningún Excel trae los casos retirados', async () => {
  const s = montar(sup), lista = LISTA(), fueraDe = new Set(lista);
  await s.inst.iniciar();
  const r = ok(await retirar({ numeros: lista }));
  const sinRetirados = async (que, fn) => {
    s.excel.length = 0; await fn();
    assert.equal(s.excel.length, 1, que + ' descarga un Excel: ' + s.$('toast').textContent);
    const n = numeros(s.excel[0]);
    assert.ok(n.length > 0, que);
    assert.deepEqual(n.filter((x) => fueraDe.has(x)), [], que);
    return n;
  };
  await sinRetirados('Exportar a Excel', () => s.app.exportarExcel());
  // La base 2 es acumulada: trae números que entraron con la base 1 (en el historial, 0 retirados «suyos» de esos).
  const b2 = await sinRetirados('Descargar la base 2', () => s.app.descargarCarga(String(carga2)));
  const enBase2 = NUM.slice(0, 30);
  assert.deepEqual(b2, enBase2.filter((n) => !fueraDe.has(n)), 'las demás filas, completas y en su orden');
  assert.match(s.excel[0].nombre, /\(con historial\)\.xlsx$/);
  // Si el archivo no se puede preparar, no se entrega el original (los traería).
  const falla = montar(sup); await falla.inst.iniciar();
  const original = STA.todasLasGestiones;
  STA.todasLasGestiones = () => { throw new STA.StaError(500, 'falla inventada'); };
  try { await falla.app.descargarCarga(String(carga2)); } finally { STA.todasLasGestiones = original; }
  assert.deepEqual([falla.excel.length, falla.descargas.length], [0, 0]);
  assert.match(falla.$('toast').textContent, /sin los casos retirados/);
  ok(await devolverRetiro(r.retiroId));
  // Sin nada retirado, todo como antes: la base completa y, si falla, el archivo original.
  s.excel.length = 0; await s.app.descargarCarga(String(carga2));
  assert.deepEqual(numeros(s.excel[0]), enBase2);
  STA.todasLasGestiones = () => { throw new STA.StaError(500, 'falla inventada'); };
  try { await falla.app.descargarCarga(String(carga2)); } finally { STA.todasLasGestiones = original; }
  assert.deepEqual(falla.descargas, ['base.xlsx']);
});

test('bandeja de la asesora abierta desde antes: los retirados desaparecen solos, sin perder el desplazamiento', async () => {
  assert.equal(ok(await request(app).post(B + '/asignar').set(H(sup)).send({ agenteId: idA, cantidad: 4 })).asignados, 4);
  const s = montar(tA);
  await s.inst.iniciar();
  const enBandeja = () => [...s.$('agTabla').innerHTML.matchAll(/STAapp\.abrirCodificar\(&quot;([^&]+)&quot;\)/g)].map((m) => m[1]);
  const mios = db.prepare("SELECT numero FROM sta_casos WHERE agenteId = ? AND estado = 'pendiente'").all(idA).map((r) => r.numero);
  assert.ok(mios.length >= 3);
  assert.deepEqual(enBandeja().sort(), mios.slice().sort());
  // Sin cambios no se repinta (no se mueve nada mientras trabaja).
  const n0 = s.pintadas();
  await s.app.revisarRellamadas();
  assert.equal(s.pintadas(), n0);
  s.tw().scrollTop = 120; s.tw().scrollLeft = 40;
  const r = ok(await retirar({ numeros: [mios[0], gestCitas] }));
  await s.app.revisarRellamadas();
  assert.equal(s.pintadas(), n0 + 1);
  assert.deepEqual(enBandeja().sort(), mios.slice(1).sort(), 'el caso retirado ya no está');
  assert.equal(String(s.$('cntBandeja').textContent), String(mios.length - 1));
  assert.deepEqual([s.tw().scrollTop, s.tw().scrollLeft], [120, 40]);
  // Si lo tenía abierto y guarda: avisa y no se registra nada.
  const g = db.prepare('SELECT COUNT(*) n FROM sta_gestiones').get().n;
  s.$('codTipi').value = 'No contesta'; s.$('codObs').value = 'inventada';
  await s.app.guardarCodificacion(mios[0]);
  assert.equal(s.$('toast').textContent, 'Este caso ya no está en tu bandeja');
  assert.equal(db.prepare('SELECT COUNT(*) n FROM sta_gestiones').get().n, g);
  ok(await devolverRetiro(r.retiroId));
  await s.app.revisarRellamadas();
  assert.deepEqual(enBandeja().sort(), mios.slice().sort(), 'al devolver, vuelven a su bandeja');
});

test('una base anterior a esta función recibe la columna y la tabla sin perder nada; todo sale del generador', () => {
  const vieja = new Database(':memory:');
  vieja.exec(`CREATE TABLE users (id INTEGER PRIMARY KEY, nombre TEXT, rol TEXT, asesorCampana TEXT, active INTEGER);
    CREATE TABLE sta_casos (id INTEGER PRIMARY KEY AUTOINCREMENT, campana TEXT NOT NULL, numero TEXT NOT NULL, datos TEXT NOT NULL, cargaId INTEGER, cargaFecha TEXT, agenteId INTEGER,
      asignado TEXT NOT NULL DEFAULT '', estado TEXT NOT NULL DEFAULT 'pendiente', tipi TEXT NOT NULL DEFAULT '', obs TEXT NOT NULL DEFAULT '', fg TEXT NOT NULL DEFAULT '', citas INTEGER NOT NULL DEFAULT 0,
      rell TEXT, prev TEXT, hist TEXT, UNIQUE (campana, numero));
    INSERT INTO sta_casos (campana, numero, datos) VALUES ('ORLANT', 'V1', '{"Estado":"En proceso"}'), ('ORLANT', 'V2', '{"Estado":"En proceso"}');`);
  STA.asegurarTablas(vieja); STA.asegurarTablas(vieja);
  assert.deepEqual(vieja.prepare('SELECT numero, retiroId FROM sta_casos ORDER BY id').all(), [{ numero: 'V1', retiroId: null }, { numero: 'V2', retiroId: null }]);
  assert.equal(STA.estadoSupervisor(vieja).casos.length, 2);
  assert.deepEqual(STA.retiros(vieja), []);
  vieja.close();
  assert.ok(require('../db').TABLAS_SIN_VERSION_DATOS.includes('sta_retiros'), 'retirar no vacía la caché de los tableros');
  const gen = leer('scripts/orlant/generar-sta.js'), edwin = leer('docs/orlant/sta/Gestion_STA.html');
  for (const t of ['function pintarRetirar()', 'function repintarBandeja()', 'function numerosRetirados()']) {
    assert.ok(gen.includes(t) && APP.includes(t), t);
    assert.ok(!edwin.includes(t), 'el HTML de Edwin no se toca: ' + t);
  }
});

test('mensaje de la carga: sin nuevos, un solo retirado y números de dos retiros distintos (cada uno con su archivo y su cuenta)', async () => {
  const [a, b, c] = ['MSJ-1', 'MSJ-2', 'MSJ-3'];
  assert.equal(ok(await cargarBase('msj-1.xlsx', [fila(a), fila(b), fila(c)])).mensaje, 'Entraron 3 casos nuevos');
  const r1 = ok(await retirar({ numeros: [a], archivo: 'msj-retiro-1.xlsx' }));
  const dia = STA.retiros(db).find((x) => x.id === r1.retiroId).fecha.slice(0, 10).split('-').reverse().join('/');
  assert.equal(ok(await cargarBase('msj-2.xlsx', [fila(a)])).mensaje,
    `No entró ningún caso nuevo. 1 no entró porque ya se había retirado de la STA el ${dia} («msj-retiro-1.xlsx»). Esta carga no retiró ningún caso`);
  ok(await retirar({ numeros: [b, c], archivo: 'msj-retiro-2.xlsx' }));
  assert.equal(ok(await cargarBase('msj-3.xlsx', [fila(a), fila(b), fila(c), fila(c), fila('MSJ-4')])).mensaje,
    `Entró 1 caso nuevo. 3 no entraron porque ya se habían retirado de la STA el ${dia} («msj-retiro-1.xlsx»: 1) y el ${dia} («msj-retiro-2.xlsx»: 2). Esta carga no retiró ningún caso`);
});
