// sta-movimientos-28dic.test.js — Cuatro arreglos de la STA (pedido del usuario, 28/12/2026):
//  a) queda de qué asesora salió cada caso, a cuál llegó, quién lo hizo y cuándo, sin importar por dónde se movió;
//  b) eliminar una carga dice antes cuántos casos salen y de la bandeja de quién, y pide confirmar;
//  c) subir una base deja elegir si los retirados vuelven y si salen casos de las bandejas (de entrada, lo de siempre: las dos cosas);
//  d) «Regresar por codificación» explica qué cuenta su número, cuántas se devolvieron, qué día y quién.
// Todo con datos INVENTADOS. Ninguna cifra cambia.
'use strict';
const { test, before } = require('node:test');
const assert = require('node:assert/strict');
const bcrypt = require('bcryptjs');
const { request, app, db, tokenFor, MASTER_PASSWORD } = require('./helpers');
const STA = require('../orlant-sta');
const MOV = require('../orlant-sta-movimientos');
const pantalla = require('./sta-app-dom');
const { libro } = require('./inaord-app-dom');

const B = '/api/orlant/sta', H = (t) => ({ Authorization: 'Bearer ' + t }), COL = 'Numero Autorizacion', CAB = [COL, 'Estado', 'Entidad', 'Servicio', 'Descripcion Cups', 'Fecha Ingreso Sta', 'Fecha Autorizacion', 'Fecha Expiracion'];
const fila = (n, estado, serv) => ({ [COL]: n, Estado: estado || 'En proceso', Entidad: 'ENT', Servicio: serv || 'SERV A', 'Descripcion Cups': 'CUPS INVENTADO', 'Fecha Ingreso Sta': '2026-12-01 08:00:00', 'Fecha Autorizacion': '', 'Fecha Expiracion': '' });
const ok = (r) => { assert.equal(r.status, 200, r.body && r.body.error); return r.body; };
let sup, admin, ana, luisa, tkAna, lider;
const post = async (ruta, cuerpo, t) => request(app).post(B + ruta).set(H(t || sup)).send(cuerpo || {});
const revisar = (filas, op) => post('/cargas', Object.assign({ archivo: 'base inventada.xlsx', columnas: CAB, filas, dryRun: true }, op)).then(ok);
const cargar = async (filas, op, nombre) => { const datos = Object.assign({ archivo: nombre || 'base inventada.xlsx', columnas: CAB, filas }, op), v = ok(await post('/cargas', { ...datos, dryRun: true })); return ok(await post('/cargas', { ...datos, firma: v.firma })); };
const revisarElim = (id, conservar) => post(`/cargas/${id}/revisar-eliminar`, { conservar: !!conservar }).then(ok);
const caso = (n) => db.prepare('SELECT * FROM sta_casos WHERE numero = ?').get(n), estado = (n) => JSON.parse(caso(n).datos).Estado;
const movs = (n) => db.prepare('SELECT de, a, estaba, queda, motivo, detalle, por FROM sta_movimientos WHERE numero = ? ORDER BY id').all(n);
const historial = (accion) => db.prepare('SELECT detalle FROM historial WHERE accion = ? ORDER BY id DESC').get(accion).detalle;
const darA = (id, n) => post('/asignar', { agenteId: id, cantidad: n }).then(ok);
const texto = (h) => String(h).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();

before(async () => {
  STA.asegurarTablas(db);
  const crear = (user, nombre, rol) => db.prepare('INSERT INTO users (nombre, user, rol, active, password_hash, perms, asesorCampana, createdAt, debe_cambiar_password) VALUES (?,?,?,1,?,?,?,?,0)')
    .run(nombre, user, rol, bcrypt.hashSync('Clave#2026x', 4), JSON.stringify(rol === 'SUPERVISOR' ? { campana_ORLANT: true, cliente_ORLANT: true } : {}), rol === 'ASESOR' ? 'ORLANT' : null, new Date().toISOString()).lastInsertRowid;
  crear('mov_sup', 'Líder Inventada Mov', 'SUPERVISOR'); ana = Number(crear('mov_ana', 'Ana Inventada', 'ASESOR')); luisa = Number(crear('mov_luisa', 'Luisa Inventada', 'ASESOR'));
  [sup, admin, tkAna] = await Promise.all([tokenFor('mov_sup', 'Clave#2026x'), tokenFor('admin', MASTER_PASSWORD), tokenFor('mov_ana', 'Clave#2026x')]);
});

test('a) cada camino que mueve un caso deja de quién salió, a quién llegó, cómo, quién y cuándo', async () => {
  const c = await cargar(['M1', 'M2', 'M3'].map((n) => fila(n)), {}, 'primera.xlsx');
  assert.equal(db.prepare('SELECT COUNT(*) n FROM sta_movimientos').get().n, 0, 'entrar a disponibles no es un movimiento entre asesoras');
  await darA(ana, 3); lider = movs('M1')[0].por; assert.match(lider, /Líder Inventada Mov/);
  assert.deepEqual(movs('M1'), [{ de: '', a: 'Ana Inventada', estaba: 'pendiente', queda: 'pendiente', motivo: 'asignar', detalle: '', por: lider }]);
  assert.match(historial('STA_ASIGNAR'), / · de disponibles a «Ana Inventada»: 3$/);
  ok(await post('/pasar', { agenteId: ana, destinoId: luisa, numeros: ['M1', 'M2'] }));
  assert.deepEqual(movs('M1')[1], { de: 'Ana Inventada', a: 'Luisa Inventada', estaba: 'pendiente', queda: 'pendiente', motivo: 'pasar', detalle: '', por: lider });
  assert.match(historial('STA_PASAR'), / · de «Ana Inventada» a «Luisa Inventada»: 2$/);
  ok(await post('/devolver', { agenteId: luisa, numeros: ['M2'] })); assert.deepEqual([movs('M2')[2].de, movs('M2')[2].a, movs('M2')[2].motivo], ['Luisa Inventada', '', 'devolver']);
  assert.match(historial('STA_DEVOLVER'), / · de «Luisa Inventada» a disponibles: 1$/);
  // Gestionar no mueve el caso; regresarlo, sí: a disponibles o de una vez a otra asesora.
  ok(await post('/casos/M3/codificar', { tipi: 'No contesta', obs: 'inventada' }, tkAna)); assert.equal(movs('M3').length, 1);
  ok(await post('/gestionados/regresar', { tipi: 'No contesta', agenteId: luisa }));
  assert.deepEqual(movs('M3')[1], { de: 'Ana Inventada', a: 'Luisa Inventada', estaba: 'gestionado', queda: 'pendiente', motivo: 'regresar', detalle: '«No contesta»', por: lider });
  // «Actualizar estado» y una carga que lo trae con otro Estado lo sacan de la bandeja.
  ok(await post('/estados', { archivo: 'estados.xlsx', filas: [{ numero: 'M3', estado: 'Agendada' }] }));
  assert.deepEqual([movs('M3')[2].de, movs('M3')[2].a, movs('M3')[2].queda, movs('M3')[2].motivo, movs('M3')[2].detalle], ['Luisa Inventada', '', 'fuera', 'estado', 'estados.xlsx']);
  assert.match(historial('STA_ESTADOS'), / · de «Luisa Inventada» a fuera de gestión: 1$/);
  await cargar([fila('M1', 'Cumplida')], {}, 'del día.xlsx'); assert.deepEqual([movs('M1')[2].de, movs('M1')[2].queda, movs('M1')[2].motivo, movs('M1')[2].detalle], ['Luisa Inventada', 'fuera', 'carga', 'del día.xlsx']);
  assert.match(historial('STA_CARGA'), / · de «Luisa Inventada» a fuera de gestión: 1$/);
  // Retirar, reactivar con una carga, revertir y devolver el retiro: salir de la STA y volver a ella.
  await darA(ana, 1); assert.equal(caso('M2').agenteId, ana);
  const r = ok(await request(app).post(B + '/retiros').set(H(admin)).send({ archivo: 'retirar.xlsx', numeros: ['M2'], motivo: 'Motivo inventado' })); assert.deepEqual([movs('M2').at(-1).de, movs('M2').at(-1).queda, movs('M2').at(-1).detalle], ['Ana Inventada', 'retirado', 'Motivo inventado']);
  const c2 = await cargar([fila('M2')], {}, 'trae el retirado.xlsx'); assert.deepEqual([movs('M2').at(-1).a, movs('M2').at(-1).estaba, movs('M2').at(-1).motivo], ['Ana Inventada', 'retirado', 'carga']);
  ok(await post(`/cargas/${c2.cargaId}/revertir-reactivados`)); assert.deepEqual([movs('M2').at(-1).de, movs('M2').at(-1).motivo], ['Ana Inventada', 'revertir']);
  ok(await request(app).post(B + `/retiros/${r.retiroId}/devolver`).set(H(admin)).send({})); assert.deepEqual([movs('M2').at(-1).a, movs('M2').at(-1).motivo], ['Ana Inventada', 'devolver_retiro']);
  // Eliminar la carga lo borra: también queda de quién era.
  const v = await revisarElim(c.cargaId); ok(await request(app).delete(B + `/cargas/${c.cargaId}?firma=${v.firma}`).set(H(sup)));
  assert.equal(caso('M2'), undefined); assert.deepEqual([movs('M2').at(-1).de, movs('M2').at(-1).queda, movs('M2').at(-1).motivo, movs('M2').at(-1).detalle], ['Ana Inventada', 'eliminado', 'eliminar_carga', 'primera.xlsx']);
  assert.match(historial('STA_CARGA_ELIMINAR'), / · de «Ana Inventada» a eliminados: 1$/);
  assert.equal(db.prepare("SELECT COUNT(*) n FROM sta_movimientos WHERE motivo = 'otro' OR por = '' OR fecha NOT GLOB '20??-??-?? ??:??:??'").get().n, 0, 'ninguno sin motivo, sin quién o sin fecha');
});

test('a) un cambio hecho por fuera de las acciones también queda, y sin nombre inventado', () => {
  const id = db.prepare("INSERT INTO sta_casos (campana, numero, datos, estado) VALUES ('ORLANT', 'SUELTO', ?, 'pendiente')").run(JSON.stringify(fila('SUELTO'))).lastInsertRowid;
  db.prepare('UPDATE sta_casos SET agenteId = ? WHERE id = ?').run(ana, id); db.prepare("UPDATE sta_casos SET obs = 'x', agenteId = agenteId WHERE id = ?").run(id);
  assert.deepEqual(movs('SUELTO').map((x) => [x.motivo, x.por, x.queda]), [['otro', '', 'pendiente']], 'uno solo: guardar la misma asesora no es un movimiento');
  db.prepare('DELETE FROM sta_casos WHERE id = ?').run(id); assert.equal(movs('SUELTO').length, 2);
  assert.ok(require('../db').TABLAS_SIN_VERSION_DATOS.includes('sta_movimientos'), 'no vacía la caché de los tableros');
});

test('a) leer los movimientos: solo quien gestiona la STA; por número o por fechas, de a 50', async () => {
  for (const [t, s] of [[tkAna, 403], [admin, 200], [sup, 200]]) assert.equal((await post('/movimientos', {}, t)).status, s);
  assert.equal((await request(app).post(B + '/movimientos').send({})).status, 401);
  const uno = ok(await post('/movimientos', { buscar: 'm2' })); assert.equal(uno.total, movs('M2').length); assert.ok(uno.filas.every((x) => x.numero === 'M2'));
  assert.deepEqual([uno.filas[0].de, uno.filas[0].a, uno.filas[0].motivo, uno.filas[0].detalle, uno.filas[0].por], ['Ana Inventada', 'eliminados', 'Eliminar una carga', 'primera.xlsx', lider], 'el más nuevo primero, en palabras');
  assert.equal(ok(await post('/movimientos', { buscar: '%' })).total, 0, 'el % es un carácter, no un comodín'); assert.equal(ok(await post('/movimientos', { desde: '2030-01-01' })).total, 0);
  db.prepare("INSERT INTO sta_casos (campana, numero, datos, estado, agenteId) VALUES ('ORLANT', '7900123', '{}', 'pendiente', ?)").run(ana); db.prepare("DELETE FROM sta_casos WHERE numero = '7900123'").run(); assert.equal(ok(await post('/movimientos', { buscar: '0007900123' })).total, 1, 'con ceros o sin ellos es el mismo número');
  for (const mal of [{ buscar: 5 }, { desde: 'ayer' }, { pagina: 0 }, { pagina: '1' }]) assert.equal((await post('/movimientos', mal)).status, 400);
  assert.equal(MOV.texto(Array.from({ length: 15 }, (_, i) => ({ de: 'A' + i, a: '', estaba: 'pendiente', queda: 'pendiente', n: 1 }))).split(' · ').length, 14, 'el Historial no crece sin límite'); assert.ok(!('movimientos' in JSON.parse(JSON.stringify(ok(await darA(ana, 1).then((body) => ({ status: 200, body })))))));
});

test('c) subir una base: la revisión dice cuántos salen de bandejas y cuántos retirados vuelven; de entrada, lo de siempre; sin marcar, quedan tal cual', async () => {
  await cargar(['C1', 'C2', 'C3', 'C4', 'C5', 'C6'].map((n) => fila(n))); db.prepare("UPDATE sta_casos SET agenteId = ?, asignado = '2026-12-01 08:00:00' WHERE numero IN ('C1', 'C2')").run(ana); db.prepare("UPDATE sta_casos SET agenteId = ? WHERE numero = 'C3'").run(luisa);
  ok(await request(app).post(B + '/retiros').set(H(admin)).send({ archivo: 'r.xlsx', numeros: ['C5', 'C6'], motivo: 'x' })); db.prepare("UPDATE sta_retiros SET fecha = '2026-12-16 10:00:00' WHERE id = (SELECT MAX(id) FROM sta_retiros)").run();
  const base = [fila('C1', 'Agendada'), fila('C2', 'Cumplida'), fila('C3', 'Agendada'), fila('C4', 'Agendada'), fila('C5'), fila('C6')], antes = JSON.stringify(db.prepare('SELECT * FROM sta_casos ORDER BY id').all());
  const v = await revisar(base);
  assert.deepEqual(v.bandejas, { salen: 3, saca: true, porAsesora: [{ nombre: 'Ana Inventada', n: 2 }, { nombre: 'Luisa Inventada', n: 1 }], porEstado: { Agendada: 2, Cumplida: 1 } }); assert.deepEqual(v.retirados, { vienen: 2, reactiva: true, porDia: [{ dia: '2026-12-16', n: 2 }] });
  assert.deepEqual([v.salieron, v.reactivados, v.dup], [4, 2, 4], 'el que estaba disponible también sale de la gestión, pero no de una bandeja');
  // Cada elección tiene su propia firma: no se puede guardar otra cosa que la que se revisó.
  const no = await revisar(base, { reactivar: false, sacar: false }); assert.notEqual(no.firma, v.firma); assert.deepEqual([no.bandejas.salen, no.bandejas.saca, no.retirados.vienen, no.retirados.reactiva, no.reactivados, no.salieron, no.dup], [3, false, 2, false, 0, 1, 6], 'los que siguen retirados cuentan como «ya existen»: las cuentas cuadran con las filas');
  assert.equal((await post('/cargas', { archivo: 'x.xlsx', columnas: CAB, filas: base, reactivar: false, firma: v.firma })).status, 409);
  assert.equal(JSON.stringify(db.prepare('SELECT * FROM sta_casos ORDER BY id').all()), antes, 'revisar no escribe nada');
  // Sin marcar ninguna: esos casos quedan tal cual, con su Estado, su bandeja y su retiro. Lo demás de la carga sí entra.
  const quietos = (l) => JSON.stringify(l.map(caso)), foto = quietos(['C1', 'C2', 'C3', 'C5', 'C6']);
  const r = await cargar(base.concat([fila('C7'), fila('C5')]), { reactivar: false, sacar: false }); assert.equal(quietos(['C1', 'C2', 'C3', 'C5', 'C6']), foto); assert.deepEqual([r.nuevos, r.repetidas, estado('C4'), caso('C4').estado], [1, 1, 'Agendada', 'fuera']);
  assert.match(r.mensaje, /2 siguen retirados \(se eligió no reactivar\); 3 se quedaron en la bandeja de su asesora, sin cambiar de Estado/); assert.match(historial('STA_CARGA'), /, 2 siguen retirados \(se eligió no reactivar\), 3 se quedaron en su bandeja/);
  // Si una asesora gestiona uno de los que iban a salir, la revisión ya no vale.
  const w = await revisar(base); ok(await post('/casos/C1/codificar', { tipi: 'No contesta', obs: 'inventada' }, tkAna)); assert.equal((await post('/cargas', { archivo: 'base inventada.xlsx', columnas: CAB, filas: base, firma: w.firma })).status, 409);
  // Sin decir nada (una petición de antes) o marcadas las dos: igual que siempre.
  await cargar(base); assert.deepEqual(['C1', 'C2', 'C3', 'C4', 'C5', 'C6'].map((n) => [caso(n).estado, caso(n).agenteId, caso(n).retiroId]), [['gestionado', ana, null], ['fuera', null, null], ['fuera', null, null], ['fuera', null, null], ['pendiente', null, null], ['pendiente', null, null]]);
});

test('b) eliminar una carga: revisar no borra; la firma vale para lo que se vio; sin ella no se elimina', async () => {
  const c = await cargar(['E1', 'E2', 'E3', 'E4', 'E5'].map((n) => fila(n, '', 'SERV E')), {}, 'para eliminar.xlsx'); db.prepare("UPDATE sta_casos SET agenteId = ? WHERE numero IN ('E1', 'E2', 'E3')").run(ana); db.prepare("UPDATE sta_casos SET agenteId = ? WHERE numero = 'E4'").run(luisa);
  ok(await post('/casos/E3/codificar', { tipi: 'No contesta', obs: 'inventada' }, tkAna));
  const v = await revisarElim(c.cargaId, true); assert.deepEqual([v.bandejas, v.gestionadosDe, v.porParte, v.eliminados, v.conservados], [[{ nombre: 'Ana Inventada', n: 2 }, { nombre: 'Luisa Inventada', n: 1 }], [], { sinAsignar: 1, asignadoPendiente: 3, gestionado: 1, fuera: 0 }, 4, 1]);
  assert.deepEqual((await revisarElim(c.cargaId, false)).gestionadosDe, [{ nombre: 'Ana Inventada', n: 1 }]); assert.ok(caso('E1'), 'revisar no borra'); assert.equal(movs('E1').length, 1);
  const borrar = (firma, con) => request(app).delete(B + `/cargas/${c.cargaId}?conservar=${con === false ? 0 : 1}` + (firma ? '&firma=' + firma : '')).set(H(sup));
  const sin = await borrar(); assert.equal(sin.status, 409); assert.match(sin.body.error, /se revisa antes: recarga la página/); assert.equal((await borrar(v.firma, false)).status, 409, 'se revisó conservando los gestionados');
  ok(await post('/casos/E1/codificar', { tipi: 'No contesta', obs: 'inventada' }, tkAna)); const tarde = await borrar(v.firma); assert.equal(tarde.status, 409); assert.match(tarde.body.error, /cambiaron desde la revisión: no se eliminó nada/); assert.ok(caso('E2'));
  const v2 = await revisarElim(c.cargaId, true), r = ok(await borrar(v2.firma)); assert.deepEqual([r.eliminados, r.conservados, !!caso('E1'), !!caso('E2')], [3, 2, true, false]);
  assert.equal((await post(`/cargas/${c.cargaId}/revisar-eliminar`, {})).status, 409); assert.equal((await post('/cargas/999999/revisar-eliminar', {})).status, 404); assert.equal((await post(`/cargas/${c.cargaId}/revisar-eliminar`, {}, tkAna)).status, 403);
});

test('pantalla: las casillas de la carga, el aviso al eliminar, los movimientos y qué cuenta «No contesta»', async () => {
  const c = await cargar(['P1', 'P2', 'P3'].map((n) => fila(n, '', 'SERV P')), {}, 'pantalla.xlsx'); db.prepare("UPDATE sta_casos SET agenteId = ? WHERE numero IN ('P1', 'P2')").run(ana); db.prepare("UPDATE sta_casos SET agenteId = ? WHERE numero = 'P3'").run(luisa);
  const s = pantalla.montar(sup); await s.inst.iniciar(); const msg = () => s.$('cargaMsg').innerHTML, modal = () => texto(s.$('modal').innerHTML);
  // Subir: las dos casillas llegan marcadas; quitar una vuelve a revisar y guarda lo que se ve.
  await s.app.procesarCarga({ name: 'hoy.xlsx', datos: libro([CAB, ['P1', 'Agendada', 'ENT', 'SERV P', 'CUPS', '', '', ''], ['P3', 'Cumplida', 'ENT', 'SERV P', 'CUPS', '', '', '']]) });
  assert.match(texto(msg()), /Sacar de las bandejas 2 casos que ya no están «En proceso» o «Sin contacto»\. De: Ana Inventada 1 · Luisa Inventada 1 \. Su Estado nuevo: (Agendada 1 · Cumplida 1|Cumplida 1 · Agendada 1) \. Quedan «Fuera de gestión»/); assert.match(msg(), /id="cgSacar" checked data-onchange="STAapp\.elegirEnCarga\('sacar',this\.checked\)"/); assert.ok(!msg().includes('cgReactivar'), 'no viene ningún retirado');
  await s.app.elegirEnCarga('sacar', false); assert.match(texto(msg()), /No salen: quedan en su bandeja, con el Estado que tienen hoy\. La próxima carga lo vuelve a preguntar/); await s.app.guardarCarga(); assert.deepEqual([caso('P1').agenteId, estado('P1')], [ana, 'En proceso']);
  // Eliminar: dice de quién son, y el botón no se activa hasta marcar que sí.
  await s.app.pedirBorrarCarga(String(c.cargaId)); assert.match(modal(), /Salen 3 casos de la bandeja de 2 asesoras: Ana Inventada 2 · Luisa Inventada 1 \./); assert.match(modal(), /Sí, sacar 3 casos de la bandeja de 2 asesoras/); assert.match(s.$('modal').innerHTML, /id="borrarSi" disabled data-onclick="STAapp\.borrarCarga\(\)">Eliminar y sacar 3 casos de bandejas/);
  s.app.siBorrar(true); assert.equal(s.$('borrarSi').disabled, false); s.app.cerrarBorrado(); await s.app.borrarCarga(); assert.ok(caso('P1'), 'cerrar la ventana no elimina');
  // Alguien gestiona uno mientras se mira: no se elimina y se muestran las cifras nuevas.
  await s.app.pedirBorrarCarga(String(c.cargaId)); ok(await post('/casos/P1/codificar', { tipi: 'No contesta', obs: 'inventada' }, tkAna)); await s.app.borrarCarga(); assert.ok(caso('P2')); assert.match(modal(), /cambiaron desde la revisión: no se eliminó nada\. Revisa las cifras nuevas\. .*Salen 2 casos de la bandeja de 2 asesoras/);
  // «No contesta»: tres gestiones; una sigue ahí y dos se devolvieron (quién y cuándo).
  for (const n of ['P2']) { ok(await post(`/casos/${n}/codificar`, { tipi: 'No contesta', obs: 'inventada' }, tkAna)); ok(await post('/gestionados/regresar', { numeros: [n], agenteId: ana })); ok(await post(`/casos/${n}/codificar`, { tipi: 'No contesta', obs: 'inventada' }, tkAna)); ok(await post('/gestionados/regresar', { numeros: [n] })); }
  await s.inst.refrescar(); s.$('gsRegServ').value = 'SERV P'; s.$('gsRegTi').value = 'No contesta'; s.app.pintarRegTiBtn(); const exp = texto(s.$('gsRegExp').innerHTML);
  assert.match(exp, /Qué cuenta «No contesta»: los casos que hoy siguen en Gestionados con esa codificación/); assert.match(exp, /En todas las fechas hubo 3 gestiones: 1 sigue ahí y 2 se devolvieron\./); assert.match(exp, new RegExp('Quién las devolvió: \\d{2}/\\d{2}/\\d{4}, ' + lider.replace(/[()]/g, '\\$&') + ': 2 ?\\.')); assert.match(s.$('gsRegTiBtn').textContent, /· 1\)$/, 'el número de siempre');
  // Movimientos: por número, en palabras y con lo escrito escapado.
  s.$('gsQ').value = 'P2'; await s.app.leerMovimientos(); const t = texto(s.$('gsMov').innerHTML); assert.match(t, /Ana Inventada \(gestionado\) disponibles Regresar gestionados marcados uno a uno/); assert.equal((s.$('gsMov').innerHTML.match(/<tr>/g) || []).length, movs('P2').length + 1);
  s.$('gsQ').value = 'NO-EXISTE'; await s.app.leerMovimientos(); assert.match(s.$('gsMov').innerHTML, /Ese caso no tiene movimientos registrados/);
});
