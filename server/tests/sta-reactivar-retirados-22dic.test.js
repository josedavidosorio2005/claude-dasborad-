// sta-reactivar-retirados-22dic.test.js — Una carga de Gestión STA reactiva los casos retirados que trae (pedido de Edwin,
// 22/12/2026). Antes, un número retirado no volvía a entrar con ninguna carga.
//  - mismo criterio de Numero Autorizacion: no se crea otro caso; los retirados que no vienen siguen retirados;
//  - el caso toma los datos de la carga y conserva la gestión, su historial y su asesora;
//  - el mensaje dice «N reactivados (se habían retirado el dd/mm)» y queda en el historial de cargas;
//  - «Revertir» los deja retirados tal como estaban; los que ya tienen una gestión nueva se quedan; «Eliminar carga» no los borra.
// La parte del navegador corre la app publicada (sta-app-dom.js). Datos INVENTADOS.
'use strict';
const { test, before } = require('node:test');
const assert = require('node:assert/strict');
const bcrypt = require('bcryptjs');
const Database = require('better-sqlite3');
const { request, app, db, tokenFor, MASTER_PASSWORD } = require('./helpers');
const eliminarCarga = require('./sta-eliminar');
const { subirCarga } = require('./carga-revisada');
const STA = require('../orlant-sta');
const ruta = require('../routes/orlant-sta');
const { montar, leer, APP, XLSX } = require('./sta-app-dom');

ruta.respaldar = async () => 'respaldo-inventado.db'; // el de verdad se prueba en sta-retirar-autorizaciones
const H = (t) => ({ Authorization: 'Bearer ' + t });
const B = '/api/orlant/sta';
const EN = { sinAsignar: 0, asignadoPendiente: 0, gestionado: 0, fuera: 0 };
let admin, sup, supOtro, tA, tB, cli, ger, idA, idB;

function crear(user, nombre, rol, perms, asesorCampana) {
  return Number(db.prepare('INSERT INTO users (nombre, user, rol, active, password_hash, perms, asesorCampana, createdAt, debe_cambiar_password) VALUES (?,?,?,1,?,?,?,?,0)')
    .run(nombre, user, rol, bcrypt.hashSync('Clave#2026x', 4), JSON.stringify(perms), asesorCampana || null, new Date().toISOString()).lastInsertRowid);
}
before(async () => {
  admin = await tokenFor('admin', MASTER_PASSWORD);
  crear('rea_sup', 'Líder Inventada Rea', 'SUPERVISOR', { campana_ORLANT: true, cliente_ORLANT: true });
  crear('rea_sup2', 'Líder Inventada Otra', 'SUPERVISOR', { campana_MOBILIZE: true });
  crear('rea_cli', 'Cliente Inventado Rea', 'CLIENTES_DASH', { ClientesDash: true, cliente_ORLANT: true });
  crear('rea_ger', 'Gerencia Inventada Rea', 'GERENCIA', { cliente_ORLANT: true, campana_ORLANT: true });
  idA = crear('rea_a', 'Asesora Inventada Rea A', 'ASESOR', { campana_ORLANT: true }, 'ORLANT');
  idB = crear('rea_b', 'Asesora Inventada Rea B', 'ASESOR', { campana_ORLANT: true }, 'ORLANT');
  [sup, supOtro, cli, ger, tA, tB] = await Promise.all(['rea_sup', 'rea_sup2', 'rea_cli', 'rea_ger', 'rea_a', 'rea_b'].map((u) => tokenFor(u, 'Clave#2026x')));
});

const ok = (r, que) => { assert.equal(r.status, 200, (que || '') + ' ' + JSON.stringify(r.body).slice(0, 300)); return r.body; };
const fila = (n, mas) => Object.assign({ 'Fecha Ingreso Sta': '2026-11-10 08:00:00', Entidad: 'ENTIDAD INVENTADA', 'Numero Autorizacion': n, Estado: 'En proceso', 'Descripcion Cups': 'CUPS INVENTADO',
  'Fecha Autorizacion': '2026-11-01 00:00:00', 'Fecha Expiracion': '2026-12-31 00:00:00', Servicio: 'SERVICIO VIEJO' }, mas);
const cargar = async (archivo, filas, columnas, t) => ok(await subirCarga(B + '/cargas', H(t || sup), { archivo, columnas: columnas || STA.CAMPOS, filas }), archivo);
const retirar = async (numeros, archivo) => ok(await request(app).post(B + '/retiros').set(H(admin)).send({ archivo: archivo || 'retiro-inventado.xlsx', motivo: 'Motivo inventado', numeros }), 'retirar').retiroId;
const devolver = async (id) => ok(await request(app).post(B + '/retiros/' + id + '/devolver').set(H(admin)).send({}), 'devolver');
const revertir = (id, cuerpo, t) => request(app).post(B + '/cargas/' + id + '/revertir-reactivados').set(H(t || sup)).send(cuerpo || {});
const eliminar = async (id, conservar) => ok(await eliminarCarga(id, H(sup), conservar), 'eliminar carga');
const asignar = async (agenteId, cantidad, entidad) => ok(await request(app).post(B + '/asignar').set(H(sup)).send({ agenteId, cantidad, filtros: { entidad: [entidad] } })).asignados;
const estados = async (filas) => ok(await request(app).post(B + '/estados').set(H(sup)).send({ archivo: 'estados.xlsx', filas }));
const codificar = async (t, n, datos) => ok(await request(app).post(B + '/casos/' + encodeURIComponent(n) + '/codificar').set(H(t)).send(datos), 'codificar ' + n);
const caso = (n) => db.prepare('SELECT * FROM sta_casos WHERE numero = ?').get(n);
const datos = (n) => JSON.parse(caso(n).datos);
const casos = () => db.prepare('SELECT * FROM sta_casos ORDER BY id').all();
const gestiones = () => db.prepare('SELECT * FROM sta_gestiones ORDER BY id').all();
const laCarga = (id) => STA.cargas(db).find((c) => c.id === id);
const activos = () => db.prepare('SELECT COUNT(*) n FROM sta_casos WHERE retiroId IS NULL').get().n;
const historial = (accion) => db.prepare('SELECT detalle, actor FROM historial WHERE accion = ? ORDER BY id DESC').get(accion);
const diaDe = (retiroId) => { const f = STA.retiros(db).find((r) => r.id === retiroId).fecha; return f.slice(8, 10) + '/' + f.slice(5, 7); };
const lista = (pref, n) => Array.from({ length: n }, (_, i) => pref + '-' + String(i + 1).padStart(3, '0'));
const parte = (c) => (c.estado === 'gestionado' ? 'gestionado' : c.estado === 'fuera' ? 'fuera' : c.agenteId ? 'asignadoPendiente' : 'sinAsignar');
const contar = (l) => l.reduce((m, c) => { m[parte(c)]++; return m; }, Object.assign({}, EN));
// Todo lo que ve cada quien, sin la hora, el rev ni el historial de cargas.
async function vistas() {
  const g = (u, t) => request(app).get(B + u).set(H(t)).then((r) => { const x = JSON.parse(JSON.stringify(ok(r, u))); for (const k of ['ahora', 'rev', 'epoca', 'cargas']) delete x[k]; return x; });
  return { supervisor: await g('/estado', sup), asesoraA: await g('/estado', tA), asesoraB: await g('/estado', tB), cliente: await g('/estado?vista=cliente', cli), resumen: await g('/resumen', cli), gestiones: await g('/gestiones', sup) };
}

test('como en producción: 187 filas, 56 que ya estaban y 131 retiradas → 131 reactivados, sin duplicar ni tocar a los demás; «Revertir» deja todo igual', async () => {
  const N = lista('PRD', 240), entidad = 'ENTIDAD PRD';
  const conSede = STA.CAMPOS.concat(['Sede Propia']);
  await cargar('base-vieja.xlsx', N.map((n) => fila(n, { Entidad: entidad, 'Sede Propia': 'SEDE VIEJA' })), conSede);
  // De los que se van a retirar: gestionados (con cita, con «volver a llamar» y regresados a disponibles), asignados y fuera.
  assert.equal(await asignar(idA, 24, entidad), 24);
  for (const n of N.slice(0, 8)) await codificar(tA, n, { tipi: 'No contesta', obs: 'Obs inventada ' + n });
  for (const n of N.slice(8, 12)) await codificar(tA, n, { tipi: 'Agendado', obs: 'Con cita ' + n, citas: 2 });
  for (const n of N.slice(12, 14)) await codificar(tA, n, { tipi: 'Volver a llamar', obs: 'Llamar ' + n, cuando: '2099-01-01 08:00:00' });
  ok(await request(app).post(B + '/gestionados/regresar').set(H(sup)).send({ numeros: N.slice(0, 3) }));
  await estados(N.slice(30, 38).map((n) => ({ numero: n, estado: 'Facturado' })));
  const antesDelRetiro = await vistas();
  const retiro = await retirar(N.slice(0, 180), 'bajar-inventado.xlsx');
  const antes = casos(), gAntes = gestiones(), v0 = await vistas();
  assert.equal(activos(), 60);

  // La base nueva: 56 que siguen activos y 131 retirados (de los 180), con datos nuevos y sin la columna «Sede Propia».
  const estan = N.slice(180, 236), vuelven = N.slice(0, 131), noVienen = N.slice(131, 180);
  const nueva = estan.concat(vuelven).map((n) => fila(n, { Entidad: n === N[20] ? '' : entidad, Servicio: 'SERVICIO NUEVO', 'Fecha Ingreso Sta': '2026-12-20 09:00:00' }));
  const c = await cargar('base-terapia-inventada.xlsx', nueva);
  assert.deepEqual([c.leidas, c.nuevos, c.dup, c.actEst, c.sinNum, c.reactivados], [187, 0, 56, 0, 0, 131]);
  assert.equal(c.mensaje, `No entró ningún caso nuevo; 56 ya existían, 0 actualizados; 131 reactivados (se habían retirado el ${diaDe(retiro)})`);
  assert.equal(historial('STA_CARGA').detalle, `ORLANT · 187 filas: 0 nuevos, 56 ya existían, 0 actualizados, 0 sin número, 131 reactivados (retirados el ${diaDe(retiro)}) · de retirados a «Asesora Inventada Rea A»: 21`);

  // Ni un caso de más: los mismos 240, uno por número, y 60 + 131 activos.
  const tras = casos();
  assert.deepEqual(tras.map((x) => [x.id, x.numero]), antes.map((x) => [x.id, x.numero]));
  assert.equal(activos(), 191);
  const por = (l) => new Map(l.map((x) => [x.numero, x]));
  const A = por(antes), D = por(tras);
  for (const n of noVienen.concat(estan, N.slice(236))) assert.deepEqual(D.get(n), A.get(n), 'no lo toca: ' + n);
  assert.ok(noVienen.every((n) => D.get(n).retiroId === retiro));

  // Los reactivados: datos de la carga; gestión, historial, asesora y «volver a llamar», los que ya tenían.
  for (const n of vuelven) {
    const a = A.get(n), d = D.get(n), dd = JSON.parse(d.datos);
    assert.equal(d.retiroId, null, n);
    for (const k of ['tipi', 'obs', 'fg', 'citas', 'prev', 'rell', 'agenteId', 'asignado']) assert.deepEqual(d[k], a[k], n + ' ' + k);
    assert.deepEqual([d.cargaId, dd['Servicio'], dd['Fecha Ingreso Sta'], dd['Numero Autorizacion']], [c.cargaId, 'SERVICIO NUEVO', '2026-12-20 09:00:00', n]);
    assert.equal(dd['Entidad'], entidad, 'una celda vacía no borra el dato que había');
    assert.equal(dd['Sede Propia'], 'SEDE VIEJA', 'una columna que la carga no trae tampoco');
  }
  // Los «Facturado» llegaron «En proceso»: vuelven a disponibles, con su cambio de Estado anotado. A los demás no se les agrega nada.
  for (const n of vuelven) {
    const a = A.get(n), d = D.get(n);
    if (a.estado !== 'fuera') { assert.deepEqual([d.estado, d.hist], [a.estado, a.hist], n); continue; }
    const h = JSON.parse(d.hist);
    assert.deepEqual(h.slice(0, -1), JSON.parse(a.hist));
    assert.deepEqual([d.estado, d.agenteId, h.at(-1).de, h.at(-1).a, h.at(-1).origen, h.at(-1).vuelve], ['pendiente', null, 'Facturado', 'En proceso', 'carga', true]);
  }
  assert.deepEqual(gestiones(), gAntes, 'el historial de gestiones no cambia');
  assert.deepEqual(c.reactivadosEn, contar(vuelven.map((n) => D.get(n))));
  assert.deepEqual(c.reactivadosEn, { sinAsignar: 110, asignadoPendiente: 10, gestionado: 11, fuera: 0 });

  // Los ven otra vez todos: la asesora sus pendientes y gestionados, y las gráficas suman lo mismo que antes del retiro.
  const v1 = await vistas();
  assert.deepEqual(v1.asesoraA.casos.map((x) => x._id), antesDelRetiro.asesoraA.casos.map((x) => x._id));
  assert.deepEqual([v1.resumen.total, v1.resumen.gestionados, v1.resumen.citas, v1.resumen.porTipi], [191, 11, 8, antesDelRetiro.resumen.porTipi]);
  assert.equal(v1.supervisor.casos.filter((x) => x._react).length, 131);
  for (const quien of ['asesoraA', 'asesoraB', 'cliente']) assert.ok(!JSON.stringify(v1[quien]).includes('_react'), quien);

  // Queda en el historial de cargas y en la lista de retiros.
  const cg = laCarga(c.cargaId);
  assert.deepEqual([cg.nuevos, cg.reactivados, cg.porRevertir, cg.casosActuales, cg.revertidos, cg.revertidosAt], [0, 131, 131, 131, 0, null]);
  const rt = STA.retiros(db).find((r) => r.id === retiro);
  assert.deepEqual([rt.retirados, rt.actuales, rt.reactivados], [180, 49, 131]);
  assert.deepEqual(STA.numerosRetirados(db), noVienen);

  // Cargar la misma base otra vez no hace nada: ya están activos.
  const otra = await cargar('base-terapia-inventada.xlsx', nueva);
  assert.equal(otra.mensaje, 'No entró ningún caso nuevo; 187 ya existían, 0 actualizados');
  assert.deepEqual(casos(), tras);

  // «Revertir»: revisar no escribe; después, la base y lo que ve cada quien quedan como antes de la carga.
  const rev = ok(await revertir(c.cargaId, { dryRun: true }));
  assert.deepEqual([rev.dryRun, rev.aRevertir, rev.enBandeja, rev.conGestionNueva, rev.retiroDevuelto, rev.totalAntes, rev.totalDespues], [true, 131, 10, 0, 0, 191, 60]);
  assert.equal(rev.mensaje, 'Revisión (no se cambió nada): 131 casos volverían a quedar retirados. Casos en la STA: 191 → 60');
  assert.deepEqual(casos(), tras);
  const r = ok(await revertir(c.cargaId));
  assert.equal(r.mensaje, '131 casos volvieron a quedar retirados. Casos en la STA: 191 → 60');
  assert.deepEqual(casos(), antes);
  assert.deepEqual(gestiones(), gAntes);
  assert.deepEqual(await vistas(), v0);
  const h = historial('STA_REACTIVADOS_REVERTIR');
  assert.equal(h.detalle, `ORLANT · carga ${c.cargaId}: 131 reactivados volvieron a quedar retirados · STA 191 → 60 · de «Asesora Inventada Rea A» a retirados: 21`);
  assert.match(h.actor, /Líder Inventada Rea/);
  const cg2 = laCarga(c.cargaId);
  assert.deepEqual([cg2.reactivados, cg2.revertidos, cg2.porRevertir, cg2.casosActuales], [131, 131, 0, 0]);
  assert.match(cg2.revertidosAt, /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/);
  assert.match(cg2.revertidosPor, /Líder Inventada Rea/);
  assert.equal(STA.retiros(db).find((x) => x.id === retiro).reactivados, 0);
  // Una vez revertida no queda nada por revertir; el retiro se puede devolver completo y otra carga los reactiva.
  assert.deepEqual([ok(await revertir(c.cargaId)).aRevertir, laCarga(c.cargaId).revertidos], [0, 131]);
  assert.equal((await cargar('base-terapia-2.xlsx', nueva)).reactivados, 131);
  assert.equal((await devolver(retiro)).aDevolver, 49);
  assert.equal(activos(), 240);
});

test('mensaje: un solo caso, junto con lo demás, retiros de días distintos y de otro año', async () => {
  const [a, b, c, d, e] = lista('MSJ', 5);
  await cargar('msj-1.xlsx', [a, b, c, d, e].map((n) => fila(n)));
  const r1 = await retirar([a]), hoy = diaDe(r1);
  assert.equal((await cargar('msj-2.xlsx', [fila(a)])).mensaje, `No entró ningún caso nuevo; 1 reactivado (se había retirado el ${hoy})`);
  assert.equal((await cargar('msj-3.xlsx', [fila(a, { Estado: 'Sin contacto' }), fila('MSJ-NUEVO'), fila('MSJ-CERRADO', { Estado: 'Facturado' }), fila('')])).mensaje,
    'Entraron 2 casos nuevos; 1 ya existían, 1 actualizados; 1 fuera de gestión (Estado distinto de «En proceso» o «Sin contacto»)', 'sin retirados, como siempre');
  const r2 = await retirar([a, b]), r3 = await retirar([c]), r4 = await retirar([d]);
  const poner = db.prepare('UPDATE sta_retiros SET fecha = ? WHERE id = ?'), anio = Number(STA.ahora().slice(0, 4));
  poner.run(`${anio}-02-03 10:00:00`, r2); poner.run(`${anio}-02-03 18:00:00`, r3); poner.run(`${anio - 1}-12-16 12:07:00`, r4);
  assert.equal((await cargar('msj-4.xlsx', [fila(a), fila(b), fila(c)])).mensaje, 'No entró ningún caso nuevo; 3 reactivados (se habían retirado el 03/02)', 'dos retiros del mismo día: la fecha una vez');
  const r5 = await retirar([a, b, c]);
  assert.equal((await cargar('msj-5.xlsx', [fila(a), fila(d), fila(e), fila('MSJ-OTRO')])).mensaje,
    `Entró 1 caso nuevo; 1 ya existían, 0 actualizados; 2 reactivados (se habían retirado el 16/12/${anio - 1} y el ${diaDe(r5)})`);
});

test('Estado de la carga: cerrado saca el caso de la gestión, el vacío no decide y un gestionado conserva su gestión', async () => {
  const N = lista('EST', 6), entidad = 'ENTIDAD EST';
  await cargar('est-1.xlsx', N.map((n) => fila(n, { Entidad: entidad })));
  assert.equal(await asignar(idB, 3, entidad), 3);
  await codificar(tB, N[0], { tipi: 'Agendado', obs: 'Cita inventada', citas: 1 });
  await codificar(tB, N[1], { tipi: 'Volver a llamar', obs: 'Luego', cuando: '2099-01-01 08:00:00' });
  await estados([{ numero: N[4], estado: 'Cumplida' }, { numero: N[5], estado: 'Cumplida' }]);
  await retirar(N);
  const c = await cargar('est-2.xlsx', [fila(N[0], { Estado: 'Facturado' }), fila(N[1], { Estado: 'Facturado' }), fila(N[2], { Estado: 'Anulada' }), fila(N[3], { Estado: '' }), fila(N[4], { Estado: '' }), fila(N[5], { Estado: 'Facturado' })]);
  assert.deepEqual([c.reactivados, c.actEst, c.salieron, c.volvieron], [6, 0, 0, 0], 'lo de los reactivados se cuenta aparte');
  assert.deepEqual(c.reactivadosEn, { sinAsignar: 1, asignadoPendiente: 0, gestionado: 2, fuera: 3 });
  assert.deepEqual([caso(N[0]).estado, caso(N[0]).citas, datos(N[0])['Estado']], ['gestionado', 1, 'Facturado']);
  assert.deepEqual([caso(N[1]).estado, JSON.parse(caso(N[1]).rell).estado], ['gestionado', 'cerrada'], 'ya no hay que volver a llamar');
  assert.deepEqual([caso(N[2]).estado, caso(N[2]).agenteId, JSON.parse(caso(N[2]).hist).at(-1).agente], ['fuera', null, idB], 'salió de la bandeja de su asesora');
  assert.deepEqual([caso(N[3]).estado, datos(N[3])['Estado']], ['pendiente', 'En proceso']);
  assert.deepEqual([caso(N[4]).estado, datos(N[4])['Estado']], ['fuera', 'Cumplida']);
  assert.deepEqual([caso(N[5]).estado, datos(N[5])['Estado']], ['fuera', 'Facturado']);
});

test('repetido en el archivo: la primera fila lo reactiva y las demás «ya existían»; una asesora inactiva no se queda con pendientes', async () => {
  const [a, b, c] = lista('REP', 3), entidad = 'ENTIDAD REP';
  const idC = crear('rea_c', 'Asesora Inventada Rea C', 'ASESOR', { campana_ORLANT: true }, 'ORLANT'), tC = await tokenFor('rea_c', 'Clave#2026x');
  await cargar('rep-1.xlsx', [a, b, c].map((n) => fila(n, { Entidad: entidad })));
  assert.equal(await asignar(idC, 2, entidad), 2);
  await codificar(tC, a, { tipi: 'No contesta', obs: 'De la asesora C' });
  await retirar([a, b, c]);
  db.prepare('UPDATE users SET active = 0 WHERE id = ?').run(idC);
  const r = await cargar('rep-2.xlsx', [fila(b, { Servicio: 'PRIMERA' }), fila(b, { Servicio: 'SEGUNDA', Estado: 'Facturado' }), fila(' ' + b + '.0 '), fila(a), fila(c)]);
  assert.deepEqual([r.leidas, r.reactivados, r.dup, r.nuevos], [5, 3, 2, 0]);
  assert.deepEqual([datos(b)['Servicio'], datos(b)['Estado']], ['PRIMERA', 'En proceso']);
  assert.deepEqual([caso(b).estado, caso(b).agenteId, caso(b).asignado], ['pendiente', null, ''], 'nadie ve la bandeja de una cuenta inactiva: queda disponible');
  assert.deepEqual([caso(a).estado, caso(a).agenteId, caso(a).tipi], ['gestionado', idC, 'No contesta'], 'lo que ya gestionó sigue a su nombre');
  ok(await revertir(r.cargaId));
  assert.deepEqual([caso(b).agenteId, caso(b).retiroId !== null], [idC, true], 'al revertir, como estaba');
});

test('revertir después de trabajar: los que ya tienen una gestión nueva se quedan; los casos nuevos de la carga no cambian', async () => {
  const N = lista('TRA', 6), entidad = 'ENTIDAD TRA';
  await cargar('tra-1.xlsx', N.slice(0, 5).map((n) => fila(n, { Entidad: entidad })));
  assert.equal(await asignar(idA, 1, entidad), 1);
  await codificar(tA, N[0], { tipi: 'No contesta', obs: 'Antes del retiro' });
  await retirar(N.slice(0, 5));
  const antes = casos();
  const c = await cargar('tra-2.xlsx', N.map((n) => fila(n, { Entidad: entidad, Servicio: 'SERVICIO TRA' })));
  assert.deepEqual([c.nuevos, c.reactivados], [1, 5]);
  assert.equal(await asignar(idB, 4, entidad), 4, 'los cuatro reactivados sin asignar');
  await codificar(tB, N[1], { tipi: 'Agendado', obs: 'Gestión nueva', citas: 3 });
  // El gestionado de antes se regresó a disponibles, sin gestión nueva: vuelve a quedar gestionado y retirado.
  ok(await request(app).post(B + '/gestionados/regresar').set(H(sup)).send({ numeros: [N[0]] }));
  assert.equal(laCarga(c.cargaId).porRevertir, 4);
  const conGestion = caso(N[1]), nuevo = caso(N[5]), r = ok(await revertir(c.cargaId));
  assert.deepEqual([r.aRevertir, r.conGestionNueva, r.enBandeja], [4, 1, 3]);
  assert.match(r.mensaje, /^4 casos volvieron a quedar retirados; 1 se queda porque ya tiene una gestión nueva\. Casos en la STA: \d+ → \d+$/);
  assert.match(historial('STA_REACTIVADOS_REVERTIR').detalle, /: 4 reactivados volvieron a quedar retirados, 1 se quedaron \(gestión nueva\) · STA/);
  assert.deepEqual([caso(N[1]), caso(N[5])], [conGestion, nuevo], 'el trabajo nuevo y el caso nuevo siguen');
  for (const n of [N[0], N[2], N[3], N[4]]) assert.deepEqual(caso(n), antes.find((x) => x.numero === n), n);
  assert.deepEqual([laCarga(c.cargaId).revertidos, laCarga(c.cargaId).porRevertir, laCarga(c.cargaId).casosActuales], [4, 0, 2]);
});

test('«Eliminar carga» borra solo los casos nuevos: los reactivados vuelven a quedar retirados, con o sin «conservar»', async () => {
  for (const conservar of [true, false]) {
    const N = lista(conservar ? 'ELC' : 'ELS', 7), entidad = 'ENTIDAD ' + N[0];
    await cargar('el-1.xlsx', N.slice(0, 4).map((n) => fila(n, { Entidad: entidad })));
    assert.equal(await asignar(idA, 1, entidad), 1);
    await codificar(tA, N[0], { tipi: 'No contesta', obs: 'Antes del retiro' });
    await retirar(N.slice(0, 4));
    const antes = casos(), gAntes = gestiones().length;
    const c = await cargar('el-2.xlsx', N.map((n) => fila(n, { Entidad: entidad })));
    assert.deepEqual([c.nuevos, c.reactivados, c.reactivadosEn.gestionado], [3, 4, 1]);
    // Gestión nueva en un reactivado (N[1]) y en uno de los nuevos.
    assert.equal(await asignar(idB, 6, entidad), 6);
    await codificar(tB, N[1], { tipi: 'Agendado', obs: 'Nueva', citas: 1 });
    await codificar(tB, N[4], { tipi: 'No contesta', obs: 'Nueva' });
    const conGestion = caso(N[1]);
    const r = await eliminar(c.cargaId, conservar);
    assert.deepEqual(r, { eliminados: conservar ? 2 : 3, conservados: conservar ? 1 : 0, vuelvenARetirados: 3, seQuedan: 1 });
    assert.match(historial('STA_CARGA_ELIMINAR').detalle, /, 3 reactivados volvieron a quedar retirados, 1 reactivados se quedaron · de «/);
    for (const n of [N[0], N[2], N[3]]) assert.deepEqual(caso(n), antes.find((x) => x.numero === n), n);
    assert.deepEqual(caso(N[1]), conGestion, 'no se borra ni se oculta el trabajo nuevo');
    assert.equal(caso(N[4]) !== undefined, conservar);
    assert.deepEqual([caso(N[5]), caso(N[6])], [undefined, undefined]);
    assert.equal(gestiones().length, gAntes + 2, 'el historial de gestiones nunca se borra');
    const cg = laCarga(c.cargaId);
    assert.deepEqual([cg.eliminados, cg.revertidos, cg.porRevertir, !!cg.eliminadaAt], [r.eliminados, 3, 0, true]);
    assert.equal((await revertir(c.cargaId)).status, 409);
  }
});

test('retiros y cargas encadenados: cada «Revertir» deshace solo su carga, y no esconde lo que ya se devolvió', async () => {
  const [a, b] = lista('CAD', 2);
  await cargar('cad-1.xlsx', [fila(a), fila(b)]);
  const r1 = await retirar([a, b], 'cad-retiro-1.xlsx'), f1 = caso(a);
  const c2 = await cargar('cad-2.xlsx', [fila(a, { Servicio: 'CARGA 2' })]);
  const r2 = await retirar([a], 'cad-retiro-2.xlsx'), f2 = caso(a);
  assert.equal(laCarga(c2.cargaId).porRevertir, 0, 'está retirado otra vez: nada que revertir de la carga 2');
  assert.equal(ok(await revertir(c2.cargaId)).aRevertir, 0);
  const c3 = await cargar('cad-3.xlsx', [fila(a, { Servicio: 'CARGA 3' }), fila(b)]);
  assert.equal(c3.reactivados, 2);
  assert.deepEqual([datos(a)['Servicio'], caso(a).cargaId], ['CARGA 3', c3.cargaId]);
  assert.equal(ok(await revertir(c2.cargaId)).aRevertir, 0, 'el caso está activo por la carga 3, no por la 2');
  assert.equal(ok(await revertir(c3.cargaId)).aRevertir, 2);
  assert.deepEqual([caso(a), caso(a).retiroId], [f2, r2], 'vuelve al segundo retiro, con los datos de la carga 2');
  await devolver(r2);
  assert.deepEqual([datos(a)['Servicio'], laCarga(c2.cargaId).porRevertir], ['CARGA 2', 1]);
  assert.equal(ok(await revertir(c2.cargaId)).aRevertir, 1);
  assert.deepEqual([caso(a), caso(a).retiroId], [f1, r1]);
  // Si el retiro ya se devolvió completo, la carga se revisa pero el caso se queda: no hay retiro al que regresarlo.
  const c4 = await cargar('cad-4.xlsx', [fila(a, { Servicio: 'CARGA 4' })]);
  await devolver(r1);
  const rev = ok(await revertir(c4.cargaId));
  assert.deepEqual([rev.aRevertir, rev.retiroDevuelto, laCarga(c4.cargaId).porRevertir, laCarga(c4.cargaId).revertidosAt], [0, 1, 0, null]);
  assert.match(rev.mensaje, /^0 casos volvieron a quedar retirados; 1 se queda porque su retiro ya se devolvió\./);
  assert.deepEqual([caso(a).retiroId, datos(a)['Servicio']], [null, 'CARGA 4']);
});

test('permisos y pedidos inválidos de «Revertir»', async () => {
  const [a] = lista('PER', 1);
  await cargar('per-1.xlsx', [fila(a)]);
  await retirar([a]);
  const c = await cargar('per-2.xlsx', [fila(a)]), antes = casos();
  for (const [t, que] of [[supOtro, 'otro supervisor'], [tA, 'asesora'], [cli, 'cliente'], [ger, 'gerencia']]) {
    assert.equal((await revertir(c.cargaId, {}, t)).status, 403, que);
    assert.equal((await revertir(c.cargaId, { dryRun: true }, t)).status, 403, que + ' (revisar)');
  }
  assert.equal((await request(app).post(B + '/cargas/' + c.cargaId + '/revertir-reactivados').send({})).status, 401);
  for (const id of ['abc', '-1', '99999', '1.5']) assert.equal((await revertir(id)).status, 404, id);
  assert.deepEqual(casos(), antes);
  assert.equal(ok(await revertir(c.cargaId, {}, admin)).aRevertir, 1, 'el administrador también');
});

// ── La app publicada ──
const archivoDe = (nombre, filas) => {
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(filas, { header: STA.CAMPOS }), 'Base');
  return { name: nombre, datos: XLSX.write(wb, { type: 'array', bookType: 'xlsx' }) };
};
const texto = (html) => html.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
const filaDe = (s, archivo) => s.$('histCargas').innerHTML.split('<tr').find((x) => x.includes('>' + archivo + '<')) || '';

test('pantalla: la carga dice dónde quedaron, el historial los cuenta y «Revertir» pide confirmación', async () => {
  const N = lista('PAN', 5), entidad = 'ENTIDAD PAN';
  await cargar('pan-1.xlsx', N.slice(0, 4).map((n) => fila(n, { Entidad: entidad })));
  assert.equal(await asignar(idA, 2, entidad), 2);
  await codificar(tA, N[0], { tipi: 'No contesta', obs: 'Inventada' });
  const r = await retirar(N.slice(0, 4)), T = activos();
  const s = montar(sup);
  await s.inst.iniciar();
  assert.match(s.$('histCargas').innerHTML, /<th>Cargados<\/th><th>Reactivados<\/th><th>No cargados \(ya existían\)<\/th>/);
  await s.app.procesarCarga(archivoDe('pan-2 <b>.xlsx', N.map((n) => fila(n, { Entidad: entidad })))); await s.app.guardarCarga();
  const msg = texto(s.$('cargaMsg').innerHTML);
  assert.ok(msg.startsWith(`Entró 1 caso nuevo; 4 reactivados (se habían retirado el ${diaDe(r)}).`), msg);
  assert.ok(msg.includes('Los reactivados quedaron así: sin asignar 2 · en la bandeja de su asesora 1 · gestionados 1 .'), msg);
  assert.ok(!msg.includes('ya existe'), 'no dice que no se cargaron');
  assert.equal(activos(), T + 5);
  let f = filaDe(s, 'pan-2 &lt;b&gt;.xlsx');
  assert.match(f, /<td class="nw"><span class="tag v">4<\/span> <button class="btn sm" type="button" aria-label="Revertir los reactivados de pan-2 &lt;b&gt;\.xlsx" data-onclick="STAapp\.revertirReactivados\('\d+'\)">Revertir<\/button><\/td>/);
  assert.match(filaDe(s, 'pan-1.xlsx'), /<td class="nw">0<\/td>/, 'una carga sin reactivados');
  const id = f.match(/revertirReactivados\('(\d+)'\)/)[1];

  // «Eliminar carga»: el aviso cuenta aparte los reactivados.
  await s.app.pedirBorrarCarga(id);
  const modal = texto(s.$('modal').innerHTML);
  assert.match(modal, /Disponibles 1 En bandejas 0 Gestionados 0 /);
  assert.match(modal, /Los que esta carga reactivó no se borran: vuelven a quedar retirados 4 ?\./);
  assert.ok(!modal.includes('Conservar los'), 'el gestionado es de los reactivados');

  // «Revertir»: cancelar no cambia nada; aceptar los vuelve a retirar.
  let p = s.app.revertirReactivados(id);
  const v = texto(await s.ventana());
  assert.ok(v.includes('¿Volver a retirar los 4 casos que reactivó «pan-2 &lt;b&gt;.xlsx»? Quedan como estaban antes de esa carga, con la gestión que tenían. Los casos nuevos de la carga no cambian.'), v);
  assert.ok(v.includes(`Salen de la bandeja de su asesora: 1. Casos en la STA: ${T + 5} → ${T + 1}.`), v);
  s.cancelar(); await p;
  assert.equal(activos(), T + 5);
  p = s.app.revertirReactivados(id);
  await s.ventana(); s.aceptar(); await p;
  assert.equal(activos(), T + 1);
  assert.equal(texto(s.$('cargaMsg').innerHTML), `4 casos volvieron a quedar retirados. Casos en la STA: ${T + 5} → ${T + 1}.`);
  f = filaDe(s, 'pan-2 &lt;b&gt;.xlsx');
  assert.match(f, /<span class="tag ">4<\/span><div class="muted" style="[^"]*white-space:normal[^"]*">Revertidos · \d{2}\/\d{2}\/\d{4} \d{2}:\d{2} · [^<]*Líder Inventada Rea[^<]*<\/div><\/td>/);
  assert.ok(!f.includes('revertirReactivados'), 'ya no hay nada por revertir');
  // Eliminarla después: un solo caso nuevo.
  await s.app.pedirBorrarCarga(id);
  assert.ok(!texto(s.$('modal').innerHTML).includes('reactivó'));
  await s.app.borrarCarga();
  assert.equal(texto(s.$('cargaMsg').innerHTML), 'Se eliminaron 1 casos de la carga.');
});

test('pantalla de otro supervisor, abierta desde antes: ve los reactivados y la reversión, igual que una recién abierta', async () => {
  const N = lista('ABI', 4);
  await cargar('abi-1.xlsx', N.map((n) => fila(n)));
  await cargar('abi-2.xlsx', [fila('ABI-ULTIMO')]);
  await retirar(N.slice(0, 3));
  const s = montar(sup);
  await s.inst.iniciar();
  const igual = async (que) => {
    await s.inst.refrescar(); s.app.pintarBase();
    const nueva = montar(sup); await nueva.inst.iniciar();
    for (const id of ['kpisBase', 'histCargas']) assert.equal(s.$(id).innerHTML, nueva.$(id).innerHTML, que + ': ' + id);
    const orden = async (x) => { x.excel.length = 0; await x.app.exportarExcel(); return XLSX.utils.sheet_to_json(x.excel[0].wb.Sheets['Base STA']).map((f) => String(f['Numero Autorizacion'])); };
    const l = await orden(s);
    assert.deepEqual(l, await orden(nueva), que + ': los mismos casos en el mismo orden');
    return l.filter((n) => n.startsWith('ABI'));
  };
  assert.deepEqual(await igual('antes'), [N[3], 'ABI-ULTIMO']);
  const desde = STA.revActual(db);
  const c = await cargar('abi-3.xlsx', N.map((n) => fila(n)));
  assert.equal(c.reactivados, 3);
  assert.equal(STA.estadoSupervisorDesde(db, desde, STA.EPOCA), null, 'vuelven a su lugar: la lectura siguiente es la completa');
  assert.deepEqual(await igual('después de reactivar'), [...N, 'ABI-ULTIMO']);
  const rev = STA.revActual(db);
  ok(await revertir(c.cargaId));
  assert.deepEqual(STA.estadoSupervisorDesde(db, rev, STA.EPOCA).borrados.sort(), N.slice(0, 3), 'al revertir basta la parcial');
  assert.deepEqual(await igual('después de revertir'), [N[3], 'ABI-ULTIMO']);
});

test('tarjeta «Retirar autorizaciones»: dice que una carga los reactiva y cuántos volvieron así', async () => {
  const N = lista('TAR', 3);
  await cargar('tar-1.xlsx', N.map((n) => fila(n)));
  await retirar(N, 'tar-retiro.xlsx');
  await cargar('tar-2.xlsx', [fila(N[0])]);
  const s = montar(admin);
  await s.inst.iniciar();
  await s.app.pintarRetiros();
  assert.match(s.$('retLista').innerHTML, /<td>tar-retiro\.xlsx<\/td><td>Motivo inventado<\/td><td>[^<]*<\/td><td>2 <small class="muted">\(1 reactivado por una carga\)<\/small><\/td>/);
  assert.ok(!/no vuelven a entrar con una carga/.test(APP), 'ya no promete lo contrario');
  assert.ok(APP.includes('Si una carga nueva trae alguno, ese caso se reactiva.'));
  assert.ok(APP.includes('vuelve a la STA con los datos de esta carga y conserva su gestión.'), 'y la tarjeta de la carga lo explica');
});

test('una base anterior recibe la tabla y las columnas sin perder nada; la foto guarda todo el caso; todo sale del generador', () => {
  const vieja = new Database(':memory:');
  vieja.exec(`CREATE TABLE users (id INTEGER PRIMARY KEY, nombre TEXT, rol TEXT, asesorCampana TEXT, active INTEGER);
    CREATE TABLE sta_cargas (id INTEGER PRIMARY KEY AUTOINCREMENT, campana TEXT NOT NULL, fecha TEXT NOT NULL, archivo TEXT NOT NULL, leidas INTEGER NOT NULL DEFAULT 0, nuevos INTEGER NOT NULL DEFAULT 0, dup INTEGER NOT NULL DEFAULT 0,
      sinNum INTEGER NOT NULL DEFAULT 0, actEst INTEGER NOT NULL DEFAULT 0, eliminados INTEGER NOT NULL DEFAULT 0, archivoGz BLOB, cargadoPorNombre TEXT, createdAt TEXT NOT NULL, eliminadaAt TEXT, eliminadaPor TEXT);
    INSERT INTO sta_cargas (campana, fecha, archivo, leidas, nuevos, createdAt) VALUES ('ORLANT', '2026-12-21 12:40:06', 'vieja.xlsx', 187, 56, 'x');`);
  STA.asegurarTablas(vieja); STA.asegurarTablas(vieja);
  const cg = STA.cargas(vieja)[0];
  assert.deepEqual([cg.archivo, cg.nuevos, cg.reactivados, cg.porRevertir, cg.revertidos, cg.revertidosAt], ['vieja.xlsx', 56, 0, 0, 0, null]);
  vieja.close();
  const cols = db.prepare('PRAGMA table_info(sta_casos)').all().map((c) => c.name);
  assert.deepEqual([...STA.COLS_CASO, 'id', 'campana', 'numero'].sort(), cols.sort(), 'una columna nueva de sta_casos también se guarda para revertir');
  assert.ok(require('../db').TABLAS_SIN_VERSION_DATOS.includes('sta_reactivaciones'), 'reactivar no vacía la caché de los tableros');
  const gen = leer('scripts/orlant/generar-sta.js'), edwin = leer('docs/orlant/sta/Gestion_STA.html');
  for (const t of ['function revertirReactivados(id)', 'function celdaReactivados(c)']) {
    assert.ok(gen.includes(t) && APP.includes(t), t);
    assert.ok(!edwin.includes(t), 'el HTML de Edwin no se toca: ' + t);
  }
});
