// sta-corregir-numero-24dic.test.js — Corregir números de autorización de Gestión STA (pedido de Edwin, 24/12/2026).
// Casos que entraron sin los ceros de adelante: cambia SOLO el número y el caso conserva todo lo demás. Con datos INVENTADOS:
//  - cada pareja tiene que ser el mismo número sin los ceros de adelante; con una sola fila mala no se corrige nada;
//  - si el número real ya existe, no se toca ninguno de los dos y salen aparte;
//  - «Revisar» no escribe; corregir exige motivo, la firma de la revisión y un respaldo completo; todo o nada;
//  - «Revertir» deja todo como estaba, con las gestiones hechas después de corregir;
//  - solo el administrador completo.
// La parte del navegador corre la app PUBLICADA completa, con un DOM mínimo, contra la ruta real (sta-app-dom.js).
'use strict';
const { test, before } = require('node:test');
const assert = require('node:assert/strict');
const bcrypt = require('bcryptjs');
const { request, app, db, tokenFor, MASTER_PASSWORD } = require('./helpers');
const { subirCarga } = require('./carga-revisada');
const STA = require('../orlant-sta');
const CORREGIR = require('../orlant-sta-corregir');
const ruta = require('../routes/orlant-sta');
const { montar, leer, APP, XLSX } = require('./sta-app-dom');

const H = (t) => ({ Authorization: 'Bearer ' + t });
const B = '/api/orlant/sta', COL = 'Numero Autorizacion';
let admin, sup, sup2, tA, tB, cli, ger, sis, idA, idB;
const ok = (r, que) => { assert.equal(r.status, 200, (que || '') + ' ' + JSON.stringify(r.body).slice(0, 300)); return r.body; };
function crear(user, nombre, rol, perms, asesorCampana) {
  return Number(db.prepare('INSERT INTO users (nombre, user, rol, active, password_hash, perms, asesorCampana, createdAt, debe_cambiar_password) VALUES (?,?,?,1,?,?,?,?,0)')
    .run(nombre, user, rol, bcrypt.hashSync('Clave#2026x', 4), JSON.stringify(perms), asesorCampana || null, new Date().toISOString()).lastInsertRowid);
}
const real = (n) => '000' + n, corto = (i) => String(7900000 + i);
const fila = (n, mas) => Object.assign({ 'Fecha Ingreso Sta': '2026-11-10 08:00:00', Entidad: 'ENTIDAD CEROS', [COL]: n, Estado: 'En proceso', 'Descripcion Cups': 'CUPS INVENTADO',
  'Fecha Autorizacion': '2026-11-01 00:00:00', 'Fecha Expiracion': '2026-12-31 00:00:00', Servicio: 'SERVICIO INVENTADO' }, mas);
const excelB64 = (filas) => { const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(filas, { header: STA.CAMPOS }), 'Base'); return XLSX.write(wb, { type: 'base64', bookType: 'xlsx' }); };
const cargar = async (archivo, filas) => ok(await subirCarga(B + '/cargas', H(sup), { archivo, columnas: STA.CAMPOS, filas, archivoB64: excelB64(filas) }), archivo);
// Un caso que ya estaba en la base con otro igual sin contar los ceros: desde la v1.424.0 la carga no crea el segundo (sta-carga-numeros-24dic.test.js).
const suelto = (n) => { db.prepare("INSERT INTO sta_casos (campana, numero, datos, cargaId, cargaFecha, estado) VALUES ('ORLANT', ?, ?, 1, '2026-12-01 08:00:00', 'pendiente')").run(n, JSON.stringify(fila(n))); };
const codificar = (t, n, datos) => request(app).post(B + '/casos/' + encodeURIComponent(n) + '/codificar').set(H(t)).send(datos);
const pares = (l) => l.map((x, i) => (Array.isArray(x) ? { fila: i + 2, antes: x[0], real: x[1] } : { fila: i + 2, antes: x, real: real(x) }));
const corregir = (cuerpo, t) => request(app).post(B + '/correcciones').set(H(t || admin)).send(Object.assign({ archivo: 'corregir-inventado.xlsx', motivo: 'Entraron sin los ceros (inventado)' }, cuerpo));
const revertir = (id, cuerpo, t) => request(app).post(B + '/correcciones/' + id + '/revertir').set(H(t || admin)).send(cuerpo || {});
// Revisa y corrige, como la pantalla.
async function hacer(lista) { const p = pares(lista), r = ok(await corregir({ pares: p, dryRun: true })); return ok(await corregir({ pares: p, firma: r.firma })); }

const casos = () => db.prepare('SELECT * FROM sta_casos ORDER BY id').all();
const caso = (n) => db.prepare("SELECT * FROM sta_casos WHERE campana = 'ORLANT' AND numero = ?").get(n);
const gestiones = () => db.prepare('SELECT * FROM sta_gestiones ORDER BY id').all();
const foto = () => ({ casos: casos(), gestiones: gestiones(), cargas: db.prepare('SELECT id, leidas, nuevos, dup, eliminados, reactivados, length(archivoGz) bytes FROM sta_cargas ORDER BY id').all(),
  config: db.prepare('SELECT * FROM sta_config').all(), react: db.prepare('SELECT * FROM sta_reactivaciones ORDER BY id').all(), retiros: db.prepare('SELECT * FROM sta_retiros ORDER BY id').all() });
const registro = () => [db.prepare('SELECT COUNT(*) n FROM sta_correcciones').get().n, db.prepare('SELECT COUNT(*) n FROM sta_correcciones_casos').get().n];
const historial = (accion) => db.prepare('SELECT detalle, actor FROM historial WHERE accion = ? ORDER BY id DESC').get(accion);
// Lo que ve cada quien, con el número real de vuelta a como estaba: si solo cambió el número, todo lo demás tiene que ser idéntico.
async function vistas(volver) {
  const limpio = (o) => { let s = JSON.stringify(o); for (const [a, b] of volver || []) s = s.split('"' + b + '"').join('"' + a + '"'); const x = JSON.parse(s); for (const k of ['ahora', 'rev', 'epoca', 'corregidos']) delete x[k]; return x; };
  const g = (u, t) => request(app).get(B + u).set(H(t)).then((r) => limpio(ok(r, u)));
  return { supervisor: await g('/estado', sup), asesoraA: await g('/estado', tA), asesoraB: await g('/estado', tB), cliente: await g('/estado?vista=cliente', cli), resumen: await g('/resumen', cli),
    cargas: await g('/cargas', sup), gestiones: await g('/gestiones', sup), hay: await g('/hay', cli) };
}
const respaldos = [];
ruta.respaldar = async (carpeta) => { respaldos.push(carpeta); return 'respaldo-inventado.db'; };

// 1–3 pendientes de la asesora A · 4 gestionado con citas y una gestión anterior · 5 «volver a llamar» · 6 pendiente de B · 7 libre ·
// 8 fuera de gestión · 9 retirado con gestión · 10 y 11 su número real ya existe (activo y retirado) · 12 no se corrige.
const N = Array.from({ length: 12 }, (_, i) => corto(i + 1));
const SE_CORRIGEN = [0, 1, 2, 3, 4, 5, 6, 7, 8].map((i) => N[i]), CHOCAN = [N[9], N[10]];
before(async () => {
  admin = await tokenFor('admin', MASTER_PASSWORD);
  crear('cor_sup', 'Líder Inventada Cor', 'SUPERVISOR', { campana_ORLANT: true, cliente_ORLANT: true });
  crear('cor_sup2', 'Líder Otra Campaña', 'SUPERVISOR', { campana_MOBILIZE: true });
  crear('cor_cli', 'Cliente Inventado Cor', 'CLIENTES_DASH', { ClientesDash: true, cliente_ORLANT: true });
  crear('cor_ger', 'Gerencia Inventada Cor', 'GERENCIA', { cliente_ORLANT: true, campana_ORLANT: true });
  crear('cor_sis', 'Sistemas Inventado Cor', 'SISTEMAS', { ClientesDash: true, cargarDatos: true, cliente_ORLANT: true, campana_ORLANT: true });
  idA = crear('cor_a', 'Asesora Inventada Cor A', 'ASESOR', { campana_ORLANT: true }, 'ORLANT');
  idB = crear('cor_b', 'Asesora Inventada Cor B', 'ASESOR', { campana_ORLANT: true }, 'ORLANT');
  [sup, sup2, cli, ger, sis, tA, tB] = await Promise.all(['cor_sup', 'cor_sup2', 'cor_cli', 'cor_ger', 'cor_sis', 'cor_a', 'cor_b'].map((u) => tokenFor(u, 'Clave#2026x')));
  // En la base, como en la real: el número vino como número de Excel y quedó sin ceros. Otros casos no tienen nada que ver.
  await cargar('base-ceros-1.xlsx', N.map((n) => fila(n)).concat([fila('932-1234567890', { Entidad: 'OTRA ENTIDAD' })]));
  suelto(real(N[9])); suelto(real(N[10]));
  const dar = (id, nums) => db.prepare(`UPDATE sta_casos SET agenteId = ?, asignado = '2026-12-01 08:00:00' WHERE numero IN (${nums.map(() => '?').join(',')})`).run(id, ...nums);
  dar(idA, [N[0], N[1], N[2], N[3], N[4], N[8], N[9]]); dar(idB, [N[5], real(N[9])]);
  ok(await codificar(tA, N[3], { tipi: 'Volver a llamar', obs: 'Primera', cuando: '2099-01-01 08:00:00' }));
  ok(await codificar(tA, N[3], { tipi: 'Agendado', obs: 'Segunda', citas: 2 }));
  ok(await codificar(tA, N[4], { tipi: 'Volver a llamar', obs: 'Rellamada', cuando: '2099-01-01 08:00:00' }));
  ok(await codificar(tA, N[8], { tipi: 'No contesta', obs: 'Antes de retirarlo' }));
  ok(await codificar(tA, N[9], { tipi: 'No contesta', obs: 'La del corto' }));
  ok(await codificar(tB, real(N[9]), { tipi: 'Agendado', obs: 'La del real', citas: 1 }));
  ok(await request(app).post(B + '/estados').set(H(sup)).send({ archivo: 'e.xlsx', filas: [{ numero: N[7], estado: 'Facturado' }] }));
  ok(await request(app).post(B + '/retiros').set(H(admin)).send({ archivo: 'r.xlsx', motivo: 'inventado', numeros: [N[8], real(N[10])] }));
  respaldos.length = 0;
});

test('cada pareja tiene que ser el mismo número sin los ceros de adelante', () => {
  for (const [a, b] of [['7900001', '0007900001'], ['7900001', '07900001'], ['5', '05'], ['100', '000100']]) assert.equal(CORREGIR.motivoRechazo(a, b), '', a + ' → ' + b);
  for (const [a, b, re] of [['7900001', '0007900002', /no es el mismo/], ['7900001', '7900001', /iguales/], ['7900001', '8900001', /no empieza por cero/], ['7900001', '00079000010', /no es el mismo/],
    ['0007900001', '07900001', /no es el mismo/], ['07900001', '0007900001', /no es el mismo/], ['7900001', '000-7900001', /dígitos/], ['7900001.0', '0007900001', /dígitos/], ['7.9E+6', '0007900001', /dígitos/],
    ['', '0007900001', /falta el número guardado/], ['7900001', '', /falta el número real/], [7900001, '0007900001', /como texto/], ['7900001', 7900001, /como texto/], [null, undefined, /como texto/],
    ['9'.repeat(81), '0' + '9'.repeat(81), /muy largo/], ['0', '00', /no es el mismo/]]) assert.match(CORREGIR.motivoRechazo(a, b), re, JSON.stringify([a, b]));
});

test('«Revisar»: dice qué cambiaría y separa los que chocan, sin escribir nada', async () => {
  const antes = foto(), v = await vistas(), h = db.prepare('SELECT COUNT(*) n FROM historial').get().n, rev = STA.revActual(db);
  const r = ok(await corregir({ pares: pares(SE_CORRIGEN.concat(CHOCAN, [N[0], '7999999'], [['1234', '0001234']])), dryRun: true, motivo: '' }));
  assert.deepEqual([r.dryRun, r.leidos, r.invalidos, r.repetidos, r.noAparecen, r.noAparecenLista, r.yaReales, r.chocan, r.aCorregir], [true, 14, 0, 1, 2, ['7999999', '1234'], 0, 2, 9]);
  assert.deepEqual([r.activos, r.retirados, r.porParte], [8, 1, { sinAsignar: 1, asignadoPendiente: 4, gestionado: 2, fuera: 1 }]);
  assert.deepEqual([r.conGestiones, r.gestiones, r.conCitas, r.citas, r.conAsesora, r.porEntidad], [3, 4, 1, 2, 7, { 'ENTIDAD CEROS': 9 }]);
  const [c1, c2] = r.chocanLista;
  assert.deepEqual([c1.antes, c1.real, c1.guardado.parte, c1.guardado.gestiones, c1.guardado.asesora, c1.otro.parte, c1.otro.gestiones, c1.otro.citas, c1.otro.asesora],
    [N[9], real(N[9]), 'gestionado', 1, 'Asesora Inventada Cor A', 'gestionado', 1, 1, 'Asesora Inventada Cor B']);
  assert.deepEqual([c2.antes, c2.guardado.parte, c2.otro.parte], [N[10], 'sinAsignar', 'retirado']);
  assert.match(r.firma, /^[0-9a-f]{64}$/);
  assert.equal(r.mensaje, 'Revisión (no se cambió nada): 9 números se corregirían (8 casos activos y 1 retirado); 2 quedan aparte porque el número real ya existe; 2 no aparecen en la base; 1 repetido en el archivo');
  assert.deepEqual([foto(), registro(), respaldos.length, db.prepare('SELECT COUNT(*) n FROM historial').get().n, STA.revActual(db)], [antes, [0, 0], 0, h, rev]);
  assert.deepEqual(await vistas(), v);
});

test('con una sola fila mala no se corrige nada, y dice cuál es', async () => {
  const antes = foto();
  // Filas corridas: el número real es el de la fila siguiente, como en el archivo que venía mal.
  const corridas = SE_CORRIGEN.slice(0, 4).map((n, i) => [n, real(SE_CORRIGEN[i + 1])]);
  const r = ok(await corregir({ pares: pares(corridas), dryRun: true }));
  assert.deepEqual([r.invalidos, r.aCorregir, r.invalidosLista[0]], [4, 0, { fila: 2, antes: N[0], real: real(N[1]), motivo: 'no es el mismo número sin los ceros de adelante' }]);
  for (const mala of [[N[1], real(N[2])], [N[1], Number(N[1])], [N[1], '07900003'], { a: 1 }, null, 'x']) {
    const p = pares([N[0]]).concat(Array.isArray(mala) ? [{ fila: 9, antes: mala[0], real: mala[1] }] : [mala]);
    const rv = ok(await corregir({ pares: p, dryRun: true }));
    assert.deepEqual([rv.invalidos, rv.aCorregir], [1, 1], JSON.stringify(mala));
    const no = await corregir({ pares: p, firma: rv.firma });
    assert.equal(no.status, 400); assert.match(no.body.error, /1 fila que no es el mismo número sin los ceros de adelante: no se corrigió nada/);
  }
  // El mismo número guardado con dos reales distintos: no se elige uno.
  const dos = ok(await corregir({ pares: pares([N[0], [N[0], '0' + N[0]]]), dryRun: true }));
  assert.deepEqual([dos.invalidos, dos.invalidosLista[0].motivo], [1, 'el mismo número guardado viene con otro número real']);
  assert.deepEqual([foto(), registro(), respaldos.length], [antes, [0, 0], 0]);
});

test('pedidos inválidos, sin revisar antes o con la base cambiada: no se corrige nada', async () => {
  const antes = foto(), p = pares(SE_CORRIGEN), r = ok(await corregir({ pares: p, dryRun: true }));
  for (const [cuerpo, estado, re] of [[{ pares: [] }, 400, /no trae números/], [{ pares: 'x' }, 400, /no trae números/], [{ archivo: ' ', pares: p }, 400, /nombre del archivo/], [{ pares: p, motivo: ' ', firma: r.firma }, 400, /motivo/],
    [{ pares: p, motivo: { a: 1 }, firma: r.firma }, 400, /motivo/], [{ pares: p, motivo: 'x'.repeat(301), firma: r.firma }, 400, /muy largo/], [{ pares: p }, 409, /Vuelve a revisar/], [{ pares: p, firma: 'x' }, 409, /Vuelve a revisar/],
    [{ pares: p.slice(1), firma: r.firma }, 409, /cambiaron desde la revisión/]]) {
    const no = await corregir(cuerpo); assert.equal(no.status, estado, JSON.stringify(cuerpo).slice(0, 80)); assert.match(no.body.error, re);
  }
  // Entre la revisión y el OK entró un caso con uno de los números reales.
  suelto(real(N[0]));
  assert.equal((await corregir({ pares: p, firma: r.firma })).status, 409);
  db.prepare('DELETE FROM sta_casos WHERE numero = ? AND retiroId IS NULL').run(real(N[0]));
  // Sin respaldo no se corrige.
  const bueno = ruta.respaldar, error = console.error; console.error = () => {};
  ruta.respaldar = async () => { throw new Error('disco lleno (inventado)'); };
  try { const no = await corregir({ pares: p, firma: r.firma }); assert.equal(no.status, 500); assert.match(no.body.error, /respaldo.*no se corrigió nada/); } finally { ruta.respaldar = bueno; console.error = error; }
  assert.deepEqual([casos(), gestiones(), registro(), respaldos.length], [antes.casos, antes.gestiones, [0, 0], 0]);
  // Solo números que no aparecen: no hace respaldo ni deja una corrección vacía.
  const q = pares(['7999998']), nada = ok(await corregir({ pares: q, dryRun: true }));
  assert.deepEqual([ok(await corregir({ pares: q, firma: nada.firma })).correccionId, registro(), respaldos.length], [undefined, [0, 0], 0]);
});

test('permisos: revisar, corregir, listar y revertir, solo el administrador completo', async () => {
  for (const [t, que] of [[sup, 'supervisor de ORLANT'], [sup2, 'otro supervisor'], [tA, 'asesora'], [cli, 'cliente'], [ger, 'gerencia'], [sis, 'sistemas']]) {
    for (const cuerpo of [{ pares: pares([N[0]]), dryRun: true }, { pares: pares([N[0]]) }]) assert.equal((await corregir(cuerpo, t)).status, 403, que);
    assert.equal((await revertir(1, {}, t)).status, 403, que); assert.equal((await revertir(1, { dryRun: true }, t)).status, 403, que);
    assert.equal((await request(app).get(B + '/correcciones').set(H(t))).status, 403, que);
  }
  assert.equal((await request(app).post(B + '/correcciones').send({ pares: pares([N[0]]) })).status, 401);
  assert.equal((await request(app).get(B + '/correcciones')).status, 401);
  for (const id of ['abc', '-1', '1.5', '99999']) assert.ok([400, 404].includes((await revertir(id)).status), id);
  assert.deepEqual(ok(await request(app).get(B + '/correcciones').set(H(admin))), { correcciones: [] });
});

test('corregir: cambia solo el número; gestiones, citas, asesora, fechas e historial quedan iguales; «Revertir» deja todo como estaba', async () => {
  const antes = foto(), v0 = await vistas(), mapa = new Map(SE_CORRIGEN.map((n) => [n, real(n)]));
  const r = await hacer(SE_CORRIGEN.concat(CHOCAN));
  assert.deepEqual([r.dryRun, r.aCorregir, r.chocan, r.respaldo, respaldos.splice(0)], [false, 9, 2, 'respaldo-inventado.db', ['antes-de-corregir-sta']]);
  assert.match(r.mensaje, /^9 números corregidos \(8 casos activos y 1 retirado\); 2 quedan aparte/);
  // La misma fila de cada caso, con todas sus columnas: solo cambian numero y, dentro de datos, «Numero Autorizacion».
  const tras = foto();
  assert.equal(tras.casos.length, antes.casos.length);
  antes.casos.forEach((c, i) => {
    const n = mapa.get(c.numero) || c.numero, d = JSON.parse(c.datos); d[COL] = n;
    assert.deepEqual(tras.casos[i], Object.assign({}, c, { numero: n, datos: JSON.stringify(d) }), 'caso ' + i);
  });
  assert.deepEqual(tras.gestiones, antes.gestiones.map((g) => Object.assign({}, g, { numero: mapa.get(g.numero) || g.numero })));
  assert.deepEqual([tras.cargas, tras.config, tras.react, tras.retiros], [antes.cargas, antes.config, antes.react, antes.retiros]);
  // Los que chocan siguen siendo dos casos, cada uno con lo suyo.
  for (const n of CHOCAN) assert.deepEqual([caso(n), caso(real(n))], [antes.casos.find((c) => c.numero === n), antes.casos.find((c) => c.numero === real(n))]);
  // Todas las pantallas dicen lo mismo que antes, con el número real en vez del guardado.
  assert.deepEqual(await vistas([...mapa]), v0);
  assert.ok(!JSON.stringify((await vistas()).supervisor).includes('"' + N[3] + '"'), 'el número viejo ya no sale');
  // Quién, cuándo y qué número tenía cada uno.
  const l = ok(await request(app).get(B + '/correcciones').set(H(admin))).correcciones;
  assert.deepEqual([l.length, l[0].archivo, l[0].motivo, l[0].pedidos, l[0].corregidos, l[0].respaldo, l[0].revertidaAt], [1, 'corregir-inventado.xlsx', 'Entraron sin los ceros (inventado)', 11, 9, 'respaldo-inventado.db', null]);
  assert.match(l[0].por, /admin/i); assert.match(l[0].fecha, /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/);
  assert.deepEqual(db.prepare('SELECT antes, despues, gestiones FROM sta_correcciones_casos ORDER BY id').all().map((x) => [x.antes, x.despues, x.gestiones]), SE_CORRIGEN.map((n) => [n, real(n), { [N[3]]: 2, [N[4]]: 1, [N[8]]: 1 }[n] || 0]));
  const hi = historial('STA_CORREGIR_NUMERO');
  assert.match(hi.detalle, /^ORLANT · corrección \d+: 9 números \(8 casos activos y 1 retirados\), 4 gestiones conservadas, 2 aparte porque el número real ya existe · respaldo respaldo-inventado\.db$/);
  assert.match(hi.actor, /admin/i);
  // Repetir el mismo archivo no cambia nada: ya tienen el número real.
  const p = pares(SE_CORRIGEN.concat(CHOCAN)), otra = ok(await corregir({ pares: p, dryRun: true }));
  assert.deepEqual([otra.aCorregir, otra.yaReales, otra.chocan], [0, 9, 2]);
  assert.deepEqual([ok(await corregir({ pares: p, firma: otra.firma })).correccionId, respaldos.length], [undefined, 0]);
  // Revertir: primero sin escribir y después igual que antes, letra por letra.
  const rv = ok(await revertir(r.correccionId, { dryRun: true }));
  assert.deepEqual([rv.aRevertir, rv.gestiones, rv.chocan, rv.yaNoEstan, foto()], [9, 4, 0, 0, tras]);
  const d = ok(await revertir(r.correccionId));
  assert.equal(d.mensaje, '9 casos volvieron a su número anterior');
  assert.deepEqual([foto(), await vistas()], [antes, v0]);
  assert.match(historial('STA_CORRECCION_REVERTIR').detalle, /^ORLANT · corrección \d+: 9 casos volvieron a su número anterior$/);
  assert.equal((await revertir(r.correccionId)).status, 409, 'una corrección se revierte una vez');
  assert.equal(ok(await request(app).get(B + '/correcciones').set(H(admin))).correcciones[0].revertidos, 9);
});

test('trabajo después de corregir: la ventana abierta de la asesora sigue sirviendo y «Revertir» no pierde nada', async () => {
  const r = await hacer(SE_CORRIGEN);
  // La asesora tenía el caso abierto desde antes: lo guarda con el número viejo y queda en el caso corregido.
  const g0 = gestiones().length;
  assert.equal((await codificar(tB, N[0], { tipi: 'No contesta', obs: 'x' })).status, 409, 'otra asesora no');
  ok(await codificar(tA, N[0], { tipi: 'Agendado', obs: 'Escrita con la ventana vieja', citas: 3 }));
  assert.deepEqual([caso(N[0]), caso(real(N[0])).citas, gestiones().length, gestiones().pop().numero], [undefined, 3, g0 + 1, real(N[0])]);
  ok(await request(app).post(B + '/casos/' + N[4] + '/rellamada').set(H(tA)).send({ accion: 'ya' }));
  assert.equal(JSON.parse(caso(real(N[4])).rell).avisado, true);
  const ver = (n, t) => request(app).get(B + '/casos/' + n + '/gestiones').set(H(t));
  assert.deepEqual([ok(await ver(N[3], tA)).numero, ok(await ver(N[3], tA)).gestiones.length, ok(await ver(real(N[3]), sup)).gestiones.length, (await ver(N[3], tB)).status], [real(N[3]), 2, 2, 403]);
  assert.equal((await ver(N[8], sup)).status, 404, 'el retirado sigue retirado');
  // Hay otro caso con uno de los números viejos, y otro corregido se elimina con su carga.
  suelto(N[1]);
  assert.equal((await codificar(tA, N[1], { tipi: 'No contesta', obs: 'x' })).status, 409, 'ese número ya es del caso nuevo, que está libre');
  db.prepare('DELETE FROM sta_casos WHERE numero = ? AND retiroId IS NULL').run(real(N[2]));
  const nuevo = caso(N[1]), rv = ok(await revertir(r.correccionId, { dryRun: true }));
  assert.deepEqual([rv.aRevertir, rv.chocan, rv.chocanLista, rv.yaNoEstan], [7, 1, [{ antes: N[1], real: real(N[1]) }], 1]);
  const d = ok(await revertir(r.correccionId));
  assert.equal(d.mensaje, '7 casos volvieron a su número anterior; 1 se queda con el número real porque el anterior ya es de otro caso; 1 ya no está en la base');
  assert.deepEqual([caso(N[1]), !!caso(real(N[1])), caso(N[0]).citas, gestiones().filter((g) => g.numero === N[0]).length, gestiones().length], [nuevo, true, 3, 1, g0 + 1]);
  // Lo que quedó corregido sigue anotado; se deja todo como al principio para las demás pruebas.
  db.prepare('DELETE FROM sta_casos WHERE numero = ? AND retiroId IS NULL').run(N[1]);
  assert.deepEqual(STA.numerosCorregidos(db), [[N[1], real(N[1])]]);
});

test('el número real quedó de un caso que ya se eliminó: tampoco se mezclan sus gestiones', async () => {
  const [a] = [corto(60)], c = await cargar('elim.xlsx', [fila(real(a))]);
  db.prepare('UPDATE sta_casos SET agenteId = ? WHERE numero = ? AND retiroId IS NULL').run(idA, real(a));
  ok(await codificar(tA, real(a), { tipi: 'No contesta', obs: 'Del eliminado' }));
  ok(await request(app).delete(B + '/cargas/' + c.cargaId).set(H(sup)));
  // Entró sin los ceros antes de que la carga los reconociera (v1.424.0). Hoy la base le devuelve su número y su historial, y no hay qué corregir.
  db.prepare("INSERT INTO sta_casos (campana, numero, datos, cargaId, cargaFecha, estado) VALUES ('ORLANT', ?, ?, 1, '2026-12-01 08:00:00', 'pendiente')").run(a, JSON.stringify(fila(a)));
  const r = ok(await corregir({ pares: pares([a]), dryRun: true }));
  assert.deepEqual([r.aCorregir, r.chocan, r.chocanLista[0].otro], [0, 1, { parte: 'eliminado', gestiones: 1 }]);
  db.prepare('DELETE FROM sta_casos WHERE numero = ? AND retiroId IS NULL').run(a);
  const otra = await cargar('elim2.xlsx', [fila(a)]); assert.deepEqual([otra.nuevos, otra.sinCeros], [1, 1]);
  assert.equal(ok(await corregir({ pares: pares([a]), dryRun: true })).yaReales, 1, 'ya tiene su número');
  ok(await request(app).delete(B + '/cargas/' + otra.cargaId).set(H(sup)));
});

test('después de revertir, la asesora con la página abierta codifica con el número real que ve; si ese número ya es de otro caso, no', async () => {
  const [a, b] = [corto(90), corto(91)]; await cargar('pag.xlsx', [fila(a), fila(b)]);
  db.prepare('UPDATE sta_casos SET agenteId = ? WHERE numero IN (?, ?) AND retiroId IS NULL').run(idA, a, b);
  const rv = ok(await corregir({ pares: pares([a, b]), dryRun: true })), r = ok(await corregir({ pares: pares([a, b]), firma: rv.firma })); assert.equal(r.aCorregir, 2);
  ok(await revertir(r.correccionId)); const g0 = gestiones().length;
  ok(await codificar(tA, real(a), { tipi: 'No contesta', obs: 'Con la página abierta' }));
  assert.deepEqual([caso(a).estado, gestiones().length, gestiones().pop().numero, caso(real(a))], ['gestionado', g0 + 1, a, undefined]);
  suelto(real(b)); assert.equal((await codificar(tA, real(b), { tipi: 'No contesta', obs: 'x' })).status, 409, 'es el caso de otro');
  db.prepare('UPDATE sta_casos SET retiroId = 1 WHERE numero = ?').run(a); assert.equal((await codificar(tA, real(a), { tipi: 'No contesta', obs: 'x' })).status >= 400, true, 'retirado');
  db.prepare('DELETE FROM sta_casos WHERE numero IN (?, ?, ?)').run(a, b, real(b));
});

test('«Revertir» sin ningún caso para devolver: lo dice y no queda marcada como revertida; antes ya no se podía volver a intentar', async () => {
  const a = corto(92); await cargar('nada.xlsx', [fila(a)]);
  const rv = ok(await corregir({ pares: pares([a]), dryRun: true })), r = ok(await corregir({ pares: pares([a]), firma: rv.firma }));
  suelto(a); // hoy otro caso tiene el número anterior
  assert.deepEqual([ok(await revertir(r.correccionId, { dryRun: true })).aRevertir, (await revertir(r.correccionId)).status], [0, 409]);
  const s = montar(admin); await s.inst.iniciar(); await s.app.revertirCorreccion(String(r.correccionId)); assert.match(s.$('toast').textContent || s.$('toast').innerHTML, /No hay ningún caso para devolver/);
  db.prepare('DELETE FROM sta_casos WHERE numero = ?').run(a);
  assert.equal(ok(await revertir(r.correccionId)).aRevertir, 1, 'todavía se puede'); assert.ok(caso(a)); db.prepare('DELETE FROM sta_casos WHERE numero = ?').run(a);
});

test('con retiros y cargas: el retirado corregido no vuelve en «Descargar», y revertir una carga no le devuelve el número viejo', async () => {
  const [a, b, x] = [corto(71), corto(72), corto(73)];
  const c1 = await cargar('ret-1.xlsx', [fila(a), fila(b), fila(x)]);
  db.prepare('UPDATE sta_casos SET agenteId = ? WHERE numero = ? AND retiroId IS NULL').run(idA, b);
  ok(await codificar(tA, b, { tipi: 'No contesta', obs: 'Gestión de b' }));
  ok(await request(app).post(B + '/retiros').set(H(admin)).send({ archivo: 'r2.xlsx', motivo: 'inventado', numeros: [a, x] }));
  // «x» lo reactiva una carga; después se corrigen los tres.
  const c2 = await cargar('ret-2.xlsx', [fila(x, { Servicio: 'SERVICIO DE LA CARGA 2' })]);
  assert.equal(c2.reactivados, 1);
  const r = await hacer([a, b, x]);
  assert.deepEqual([r.activos, r.retirados], [2, 1]);
  assert.ok(caso(real(a)).retiroId != null);
  const ret = STA.numerosRetirados(db); assert.ok(ret.includes(a) && ret.includes(real(a)), 'el Excel de la carga trae el viejo');
  // «Descargar» la carga 1: sin el retirado y con el número real y el historial del corregido.
  const s = montar(sup); await s.inst.iniciar(); await s.app.descargarCarga(String(c1.cargaId));
  const f = XLSX.utils.sheet_to_json(s.excel[0].wb.Sheets[s.excel[0].wb.SheetNames[0]], { defval: '' });
  assert.deepEqual(f.map((o) => [o[COL], o['Total gestiones'], o['Gestión 1 · Codificación']]), [[real(b), 1, 'No contesta'], [real(x), 0, '']]);
  assert.equal(typeof f[0][COL], 'string');
  // Revertir la carga 2: «x» vuelve a su retiro como estaba, con el número real en todas partes.
  assert.equal(ok(await request(app).post(B + '/cargas/' + c2.cargaId + '/revertir-reactivados').set(H(sup)).send({})).aRevertir, 1);
  const cx = caso(real(x)); assert.deepEqual([JSON.parse(cx.datos)[COL], JSON.parse(cx.datos).Servicio, cx.retiroId != null], [real(x), 'SERVICIO INVENTADO', true]);
  // Una carga que trae el número real de un retirado lo reactiva, con su historia: no crea otro caso.
  const c3 = await cargar('ret-3.xlsx', [fila(real(a))]);
  assert.deepEqual([c3.nuevos, c3.reactivados], [0, 1]);
  assert.equal(ok(await revertir(r.correccionId)).aRevertir, 3);
  assert.deepEqual([a, b, x].map((n) => JSON.parse(caso(n).datos)[COL]), [a, b, x]);
});

// ── La app publicada, completa ──
const libro = (hojas) => { const wb = XLSX.utils.book_new(); for (const [n, f] of hojas) XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(f), n); return { name: 'corregido.xlsx', datos: XLSX.write(wb, { type: 'array', bookType: 'xlsx' }) }; };
const TITULOS = ['N.º guardado hoy', 'N.º real'];

test('pantalla del administrador: lee solo la hoja «Corregir», revisa, confirma, y «Revertir»', async () => {
  const P = [corto(81), corto(82), corto(83)]; await cargar('pant.xlsx', P.map((n) => fila(n))); suelto(real(P[2]));
  const s = montar(admin); await s.inst.iniciar();
  assert.equal(s.$('cardCorregir').classList.contains('hidden'), false);
  // La hoja «Por confirmar» va primero y no se lee; los títulos no son una fila; los números van como texto.
  await s.app.procesarCorreccion(libro([['Por confirmar', [TITULOS, [corto(1), real(corto(2))]]], ['Corregir', [TITULOS, [P[0], real(P[0])], [P[1], real(P[1])], [], [P[2], real(P[2])], ['7999997', '0007999997']]]]));
  const m = s.$('corMsg').innerHTML;
  assert.match(m, /Revisión \(no se cambió nada\): 2 números se corregirían \(2 casos activos y 0 retirados\); 1 queda aparte porque el número real ya existe; 1 no aparece en la base\./);
  assert.match(m, /data-onclick="STAapp\.confirmarCorreccion\(\)">Corregir 2 números</);
  assert.match(m, new RegExp(`no se toca ninguno de los dos[\\s\\S]*<b>${P[2]}</b>[\\s\\S]*<b>${real(P[2])}</b>`));
  assert.ok(m.includes('7999997'), 'dice cuál no aparece');
  assert.deepEqual([!!caso(P[0]), registro()[0]], [true, registro()[0]], 'revisar no cambia nada');
  await s.app.confirmarCorreccion(); assert.equal(s.$('toast').textContent, 'Escribe el motivo de la corrección');
  s.$('corMotivo').value = 'Sin los ceros (inventado)';
  const p = s.app.confirmarCorreccion(); assert.match(await s.ventana(), /Cambia solo el número de autorización/); assert.ok(caso(P[0]), 'todavía falta confirmar');
  s.aceptar(); await p;
  assert.deepEqual([caso(P[0]), !!caso(real(P[0])), !!caso(P[2])], [undefined, true, true]);
  assert.match(s.$('corMsg').innerHTML, /2 números corregidos[\s\S]*Respaldo completo de la base antes de corregir: respaldo-inventado\.db/);
  await s.app.pintarCorrecciones();
  const id = (s.$('corLista').innerHTML.match(/STAapp\.revertirCorreccion\('(\d+)'\)/) || [])[1]; assert.ok(id);
  const d = s.app.revertirCorreccion(id); assert.match(await s.ventana(), /¿Devolver 2 casos al número que tenían antes\?/); s.aceptar(); await d;
  assert.deepEqual([!!caso(P[0]), caso(real(P[0]))], [true, undefined]);
  // Lo que no se puede leer o viene mal, con su aviso y sin botón de corregir.
  const n = () => s.llamadas.filter((x) => x === 'POST /orlant/sta/correcciones').length, antes = n();
  await s.app.procesarCorreccion(libro([['Hoja1', [TITULOS, [P[0], real(P[0])]]]])); assert.match(s.$('corMsg').innerHTML, /no tiene una hoja llamada «Corregir»/);
  await s.app.procesarCorreccion(libro([['Corregir', [TITULOS]]])); assert.match(s.$('corMsg').innerHTML, /no trae números/);
  assert.equal(n(), antes, 'no llegó al servidor');
  await s.app.procesarCorreccion(libro([['CORREGIR ', [TITULOS, [P[0], Number(real(P[0]))], [P[1], real(P[0])]]]]));
  assert.match(s.$('corMsg').innerHTML, /Con este archivo no se corrige nada[\s\S]*Fila 2: 7900081 → 7900081, los dos números son iguales[\s\S]*Fila 3: 7900082 → 0007900081, no es el mismo número/);
  assert.ok(!s.$('corMsg').innerHTML.includes('confirmarCorreccion'));
  await s.app.confirmarCorreccion(); assert.ok(caso(P[0]));
});

test('recién abierta la ventana: espera a la librería de Excel, y si no carga lo dice', async () => {
  const s = montar(admin), L = s.pagina.XLSX, archivo = libro([['Corregir', [TITULOS, ['7999997', '0007999997']]]]); await s.inst.iniciar();
  delete s.pagina.XLSX; s.pagina.asegurarXLSX = async () => { s.pagina.XLSX = L; };
  await s.app.procesarCorreccion(archivo); assert.match(s.$('corMsg').innerHTML, /Revisión \(no se cambió nada\)/);
  delete s.pagina.XLSX; s.pagina.asegurarXLSX = async () => { throw new Error('sin red'); };
  await s.app.procesarCorreccion(archivo); assert.match(s.$('corMsg').innerHTML, /No se pudo cargar el lector de Excel\. Revisa la conexión/);
});

test('pantallas abiertas desde antes: el supervisor no ve la tarjeta, y todas quedan igual que una recién abierta', async () => {
  const s = montar(sup), as = montar(tA); await s.inst.iniciar(); await as.inst.iniciar();
  assert.equal(s.$('cardCorregir').classList.contains('hidden'), true);
  assert.ok(!s.llamadas.includes('GET /orlant/sta/correcciones'));
  const r = await hacer(SE_CORRIGEN.slice(3)), igual = async (que) => {
    await s.inst.refrescar(); s.app.pintarBase(); await as.app.revisarRellamadas();
    const nueva = montar(sup), asN = montar(tA); await nueva.inst.iniciar(); await asN.inst.iniciar();
    const orden = async (x) => { x.excel.length = 0; await x.app.exportarExcel(); return XLSX.utils.sheet_to_json(x.excel[0].wb.Sheets[x.excel[0].wb.SheetNames[0]], { defval: '' }); };
    assert.deepEqual(await orden(s), await orden(nueva), que);
    assert.equal(as.$('agTabla').innerHTML, asN.$('agTabla').innerHTML, que + ', asesora');
    return orden(s);
  };
  const l = await igual('después de corregir'), g = l.find((o) => o[COL] === real(N[3]));
  assert.ok(g && !l.some((o) => o[COL] === N[3]));
  ok(await revertir(r.correccionId)); await igual('después de revertir');
});

test('todo sale del generador, y corregir no vacía la caché de los tableros', () => {
  const gen = leer('scripts/orlant/generar-sta.js'), edwin = leer('docs/orlant/sta/Gestion_STA.html');
  for (const t of ['function pintarCorregir()', 'function leerPares(file)', 'function resumenCorreccion(R)']) { assert.ok(gen.includes(t) && APP.includes(t), t); assert.ok(!edwin.includes(t), 'el HTML de Edwin no se toca'); }
  for (const t of ['sta_correcciones', 'sta_correcciones_casos']) assert.ok(require('../db').TABLAS_SIN_VERSION_DATOS.includes(t), t);
});
