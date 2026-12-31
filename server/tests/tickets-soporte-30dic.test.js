// tickets-soporte-30dic.test.js — 30/12/2026 (pedido del usuario): los pedidos de soporte a Sistemas, dentro de Tickets. Datos INVENTADOS.
//  - los pide cualquier empleado con usuario; un cliente ni los ve ni los crea (403 del servidor);
//  - la prioridad la calcula el servidor; la persona la ve y no la cambia; Sistemas sí, con motivo e historial;
//  - a nombre de un compañero: queda quién lo creó y lo ven los dos; cada quien ve solo los suyos (ajeno: 404);
//  - la bandeja: primero los urgentes y, en cada prioridad, el más antiguo; con avisos a los dos lados;
//  - los tickets de siempre no cambian: ni sus listas, ni su contador, ni quién los ve.
'use strict';
const { test, before } = require('node:test');
const assert = require('node:assert/strict');
const bcrypt = require('bcryptjs');
const { request, app, db, tokenFor, MASTER_PASSWORD } = require('./helpers');
const S = require('../tickets-soporte');
const L = require('../../public/js/tickets-soporte-logic.js');

const H = (t) => ({ Authorization: 'Bearer ' + t });
const ids = {}, tk = {};
function cuenta(user, nombre, rol, perms, extra) {
  ids[user] = db.prepare(`INSERT INTO users (nombre, user, rol, active, password_hash, perms, createdAt, debe_cambiar_password, asesorCampana) VALUES (?,?,?,?,?,?,?,0,?)`)
    .run(nombre, 's30_' + user, rol, (extra && extra.active) === 0 ? 0 : 1, bcrypt.hashSync('Clave#2026x', 4), JSON.stringify(perms || {}), new Date().toISOString(), (extra && extra.campana) || null).lastInsertRowid;
}
before(async () => {
  cuenta('sis', 'Sistemas Uno', 'SISTEMAS'); cuenta('sis2', 'Sistemas Dos', 'SISTEMAS'); cuenta('adm', 'Admin Inventado', 'ADMIN'); cuenta('rep', 'Reportes Inventado', 'REPORTES');
  cuenta('sup', 'Supervisora Prueba', 'SUPERVISOR', { supervisa_MOBILIZE: true }); cuenta('cal', 'Calidad Inventada', 'CALIDAD', { campana_MOBILIZE: true });
  cuenta('ase', 'Ana Pérez Prueba', 'ASESOR', {}, { campana: 'MOBILIZE' }); cuenta('ase2', 'Beatriz Pérez Prueba', 'ASESOR', {}, { campana: 'SURA' });
  cuenta('ger', 'Gerencia Inventada', 'GERENCIA'); cuenta('gh', 'Talento Inventado', 'GESTION_HUMANA'); cuenta('inv', 'Inventario Inventado', 'INVENTARIO'); cuenta('aux', 'Auxiliar Inventado', 'AUX_ADMIN');
  cuenta('cli', 'Cliente Pérez Prueba', 'CLIENTES_DASH', { ClientesDash: true, cliente_MOBILIZE: true }); cuenta('cliO', 'Cliente Orlant Prueba', 'CLIENTES_DASH', { ClientesDash: true, cliente_ORLANT: true });
  cuenta('baja', 'Ana Pérez Retirada', 'ASESOR', {}, { active: 0, campana: 'MOBILIZE' });
  for (const u of Object.keys(ids)) if (u !== 'baja') tk[u] = await tokenFor('s30_' + u, 'Clave#2026x');
  tk.maestro = await tokenFor('admin', MASTER_PASSWORD);
});
const vale = (x) => Object.assign({ problema: 'DIADEMA', puede: 'SI', varios: false, descripcion: 'No se oye por el lado derecho' }, x);
const pide = (u, x) => request(app).post('/api/tickets/soporte').set(H(tk[u])).send(vale(x));
const ve = (u, ruta) => request(app).get('/api/tickets/soporte' + (ruta || '')).set(H(tk[u]));
const cambia = (u, id, x) => request(app).put('/api/tickets/soporte/' + id).set(H(tk[u])).send(x);
const comenta = (u, id, texto) => request(app).post('/api/tickets/soporte/' + id + '/comentarios').set(H(tk[u])).send({ texto });
const limpia = () => db.exec('DELETE FROM tickets_soporte_fotos; DELETE FROM tickets_soporte_eventos; DELETE FROM tickets_soporte; DELETE FROM tickets_respuestas; DELETE FROM tickets;');

test('la prioridad sale de lo que contestó la persona', () => {
  const p = (puede, varios, problema) => S.prioridadDe({ puede, varios, problema: problema || 'EQUIPO' });
  assert.deepEqual([p('NO', false), p('NO', true), p('SI', true), p('A_MEDIAS', true)], ['URGENTE', 'URGENTE', 'URGENTE', 'URGENTE'], 'no puede trabajar, o les pasa a varios');
  assert.equal(p('A_MEDIAS', false), 'ALTA');
  for (const x of L.SOPORTE_PROBLEMAS) assert.equal(p('SI', false, x.valor), x.valor === 'CONSULTA' ? 'BAJA' : 'NORMAL', x.valor);
  assert.equal(p('NO', false, 'CONSULTA'), 'URGENTE');
});

test('lo pide cualquier empleado con usuario; un cliente recibe 403 en todas las rutas', async () => {
  limpia();
  for (const u of ['maestro', 'adm', 'aux', 'sup', 'cal', 'rep', 'ger', 'gh', 'sis', 'inv', 'ase']) {
    const r = await pide(u, { descripcion: 'Pedido de ' + u });
    assert.equal(r.status, 201, u + ' ' + JSON.stringify(r.body));
    assert.deepEqual([r.body.ticket.estado, r.body.ticket.prioridad, r.body.ticket.loCree, r.body.ticket.paraMi], ['NUEVO', 'NORMAL', true, true], u);
  }
  const id = (await ve('ase')).body.tickets[0].id;
  for (const u of ['cli', 'cliO']) {
    for (const [m, ruta, b] of [['get', ''], ['get', '/avisos'], ['get', '/personas?q=ana'], ['get', '/equipos'], ['get', '/tablero'], ['get', '/' + id], ['get', '/' + id + '/foto'], ['post', '/' + id + '/foto', { nombre: 'a.jpg', datos: 'aaaa' }], ['post', '', vale()], ['post', '/' + id + '/comentarios', { texto: 'x' }], ['post', '/' + id + '/reabrir', { texto: 'x' }], ['put', '/' + id, { version: 1, estado: 'CERRADO' }]]) {
      const r = await request(app)[m]('/api/tickets/soporte' + ruta).set(H(tk[u])).send(b);
      assert.equal(r.status, 403, u + ' ' + m + ' ' + ruta);
      assert.ok(!JSON.stringify(r.body).includes('Pedido de'));
    }
  }
  const c = (await request(app).get('/api/tickets/campanas').set(H(tk.cli))).body;
  assert.equal(c.soporte, false); assert.ok(!('avisos' in c) && !('atiende' in c));
  assert.equal((await request(app).get('/api/tickets/soporte')).status, 401);
  assert.deepEqual([S.puedePedir({ rol: 'CLIENTES_DASH' }), S.puedePedir({ rol: 'UN_ROL_NUEVO' }), S.puedePedir(null)], [false, false, false], 'lista cerrada');
  assert.deepEqual([...S.EMPLEADOS].sort(), require('../validation').ROLES.filter((r) => r !== 'CLIENTES_DASH').sort());
});

test('el formulario se valida en el servidor, y no acepta una prioridad', async () => {
  limpia();
  for (const [x, dice] of [[{ problema: 'NEVERA' }, /qué pasa/], [{ puede: 'TAL VEZ' }, /seguir trabajando/], [{ varios: 'si' }, /más personas/], [{ descripcion: '   ' }, /descripción/], [{ descripcion: 'a'.repeat(2001) }, /2000/],
    [{ prioridad: 'URGENTE' }, /./], [{ estado: 'CERRADO' }, /./], [{ paraId: 'x' }, /./], [{ paraId: 999999 }, /compañero/]]) {
    const r = await pide('ase', x);
    assert.equal(r.status, 400, JSON.stringify(x)); assert.match(JSON.stringify(r.body), dice);
  }
  assert.equal(db.prepare('SELECT COUNT(*) n FROM tickets').get().n, 0);
});

test('a nombre de un compañero: queda quién lo creó, lo ven los dos y nadie más', async () => {
  limpia();
  const r = await pide('sup', { paraId: ids.ase, puede: 'NO', descripcion: 'A Ana no le enciende el equipo' });
  assert.equal(r.status, 201, JSON.stringify(r.body));
  assert.deepEqual([r.body.ticket.creo, r.body.ticket.para, r.body.ticket.loCree, r.body.ticket.paraMi, r.body.ticket.prioridad], ['Supervisora Prueba', 'Ana Pérez Prueba', true, false, 'URGENTE']);
  const id = r.body.ticket.id;
  const suyo = (await ve('ase')).body.tickets;
  assert.deepEqual([suyo.length, suyo[0].id, suyo[0].paraMi, suyo[0].loCree, suyo[0].creo], [1, id, true, false, 'Supervisora Prueba']);
  for (const u of ['ase2', 'cal', 'rep', 'ger', 'gh', 'inv', 'aux']) {
    assert.equal((await ve(u)).body.tickets.length, 0, u);
    assert.equal((await ve(u, '/' + id)).status, 404, u);
    assert.equal((await comenta(u, id, 'x')).status, 404, u);
    assert.equal((await request(app).post('/api/tickets/soporte/' + id + '/reabrir').set(H(tk[u])).send({ texto: 'x' })).status, 404, u);
    assert.equal((await cambia(u, id, { version: 1, estado: 'CERRADO' })).status, 404, u);
  }
  // Un cliente, una cuenta suspendida o uno mismo no son «un compañero».
  assert.equal((await pide('sup', { paraId: ids.cli })).status, 400);
  assert.equal((await pide('sup', { paraId: ids.baja })).status, 400);
  assert.equal((await pide('sup', { paraId: ids.sup, descripcion: 'el mío' })).body.ticket.paraMi, true);
});

test('buscar al compañero: solo empleados activos, con 3 letras o más y sin identificar cuentas ajenas', async () => {
  const q = async (u, t) => (await ve(u, '/personas?q=' + encodeURIComponent(t))).body.personas;
  assert.deepEqual((await q('sup', 'PEREZ')).map((p) => p.nombre), ['Ana Pérez Prueba', 'Beatriz Pérez Prueba'], 'ni el cliente ni la retirada');
  assert.deepEqual(await q('sup', 'prueba ana'), [{ id: ids.ase, nombre: 'Ana Pérez Prueba', campana: 'MOBILIZE' }]);
  assert.deepEqual([(await q('sup', 'an')).length, (await q('sup', '  ')).length, (await q('ase', 'ana perez')).length], [0, 0, 0], 'dos letras no; uno mismo tampoco');
  for (let i = 0; i < 12; i++) cuenta('m' + i, 'Multitud Persona ' + String.fromCharCode(65 + i), 'CALIDAD');
  assert.equal((await q('sup', 'multitud')).length, 8, 'nunca la lista completa');
  assert.ok(!/user|perms|rol|s30_/.test(JSON.stringify(await q('sup', 'multitud'))));
});

test('la bandeja: solo Sistemas y el administrador; primero los urgentes y, en cada prioridad, el más antiguo', async () => {
  limpia();
  const orden = [['ase', { puede: 'SI', problema: 'CONSULTA' }], ['ase', { puede: 'SI' }], ['ase2', { puede: 'NO' }], ['cal', { puede: 'A_MEDIAS' }], ['sup', { varios: true, problema: 'INTERNET' }], ['ase2', { puede: 'SI' }]], n = [];
  for (const [u, x] of orden) n.push((await pide(u, Object.assign({ descripcion: 'caso ' + n.length }, x))).body.ticket.id);
  const quiere = [n[2], n[4], n[3], n[1], n[5], n[0]];
  for (const u of ['sis', 'adm', 'maestro']) { const r = (await ve(u)).body; assert.deepEqual([r.atiende, r.tickets.map((t) => t.id)], [true, quiere], u); }
  assert.deepEqual((await ve('sis')).body.tickets.map((t) => t.prioridad), ['URGENTE', 'URGENTE', 'ALTA', 'NORMAL', 'NORMAL', 'BAJA']);
  for (const u of ['rep', 'sup', 'aux']) { const r = (await ve(u)).body; assert.equal(r.atiende, false, u); assert.ok(r.tickets.every((t) => t.suyo), u); }
  assert.deepEqual((await ve('sis', '?prioridad=URGENTE')).body.tickets.map((t) => t.id), [n[2], n[4]]);
  // Lo terminado sale de la bandeja, y se encuentra con el filtro.
  await cambia('sis', n[2], { version: 1, estado: 'RESUELTO', responsable: 'YO' });
  assert.deepEqual((await ve('sis')).body.tickets.map((t) => t.id), [n[4], n[3], n[1], n[5], n[0]]);
  assert.deepEqual((await ve('sis', '?estado=RESUELTO')).body.tickets.map((t) => t.id), [n[2]]);
  assert.deepEqual((await ve('sis', '?estado=TODOS')).body.tickets.map((t) => t.id), [n[4], n[3], n[1], n[5], n[0], n[2]]);
  assert.deepEqual((await ve('sis', '?estado=TODOS&responsable=YO')).body.tickets.map((t) => t.id), [n[2]]);
  assert.equal((await ve('sis', '?estado=TODOS&responsable=NADIE')).body.tickets.length, 5);
  assert.equal((await ve('sis', '?estado=OTRO')).status, 400);
  assert.equal((await ve('sis', '?alcance=mios')).body.tickets.length, 0);
});

test('Sistemas lo toma, cambia el estado y la prioridad con motivo; queda en el historial, que la persona no ve', async () => {
  limpia();
  const id = (await pide('ase')).body.ticket.id;
  for (const u of ['ase', 'sup']) assert.equal((await cambia(u, id, { version: 1, prioridad: 'URGENTE', motivo: 'porque sí' })).status, u === 'ase' ? 403 : 404, u);
  const toma = (await cambia('sis', id, { version: 1, responsable: 'YO' })).body;
  assert.deepEqual([toma.ticket.estado, toma.ticket.responsable, toma.ticket.respMio, toma.ticket.porAtender, toma.ticket.version], ['EN_PROCESO', 'Sistemas Uno', true, false, 2], 'tomarlo es empezar');
  // El segundo que lo tenía abierto no pisa al primero.
  const tarde = await cambia('sis2', id, { version: 1, responsable: 'YO' });
  assert.equal(tarde.status, 409); assert.match(tarde.body.error, /cambió mientras/);
  assert.equal((await ve('sis2', '/' + id)).body.ticket.responsable, 'Sistemas Uno');
  for (const motivo of [undefined, '', '   ']) assert.match((await cambia('sis', id, { version: 2, prioridad: 'ALTA', motivo })).body.error, /por qué/);
  assert.equal((await cambia('sis', id, { version: 2, estado: 'EN_PROCESO' })).status, 400, 'nada que cambiar');
  const alta = await cambia('sis', id, { version: 2, prioridad: 'ALTA', motivo: 'Atiende llamadas todo el día', estado: 'ESPERANDO', responsable: ids.sis2 });
  assert.equal(alta.status, 200, JSON.stringify(alta.body));
  assert.deepEqual([alta.body.ticket.prioridad, alta.body.ticket.estado, alta.body.ticket.responsable, alta.body.ticket.respMio], ['ALTA', 'ESPERANDO', 'Sistemas Dos', false]);
  assert.deepEqual(alta.body.historial.map((h) => [h.tipo, h.antes, h.despues, h.motivo, h.autorNombre]), [
    ['CREADO', null, 'NORMAL', null, 'Ana Pérez Prueba'], ['RESPONSABLE', null, 'Sistemas Uno', null, 'Sistemas Uno'], ['ESTADO', 'NUEVO', 'EN_PROCESO', null, 'Sistemas Uno'],
    ['RESPONSABLE', 'Sistemas Uno', 'Sistemas Dos', null, 'Sistemas Uno'], ['ESTADO', 'EN_PROCESO', 'ESPERANDO', null, 'Sistemas Uno'], ['PRIORIDAD', 'NORMAL', 'ALTA', 'Atiende llamadas todo el día', 'Sistemas Uno']]);
  for (const x of [ids.ase, ids.cli, 999999]) assert.equal((await cambia('sis', id, { version: 3, responsable: x })).status, 400, 'solo alguien de Sistemas');
  assert.deepEqual((await cambia('sis', id, { version: 3, responsable: null })).body.ticket.responsable, null);
  const suyo = (await ve('ase', '/' + id)).body;
  assert.equal(suyo.ticket.prioridad, 'ALTA');
  assert.ok(!('historial' in suyo) && !('responsables' in suyo) && !('version' in suyo.ticket) && !JSON.stringify(suyo).includes('Atiende llamadas'), 'el motivo es de Sistemas');
  assert.deepEqual((await ve('sis', '/' + id)).body.responsables.map((r) => r.nombre).filter((n) => /^(Sistemas|.* Inventad[oa]$|.* Prueba$)/.test(n)), ['Admin Inventado', 'Sistemas Dos', 'Sistemas Uno']);
  assert.equal((await cambia('maestro', id, { version: 4, responsable: 'YO' })).body.ticket.responsable, 'Administrador', 'el maestro también, aunque no tenga cuenta');
});

test('comentarios: los dos lados; si Sistemas esperaba a la persona, al contestar sigue en proceso', async () => {
  limpia();
  const id = (await pide('sup', { paraId: ids.ase })).body.ticket.id;
  await cambia('sis', id, { version: 1, responsable: 'YO', estado: 'ESPERANDO' });
  assert.equal((await comenta('sis', id, '¿Ya probaste otra diadema?')).status, 201);
  assert.equal((await ve('sis', '/' + id)).body.ticket.estado, 'ESPERANDO', 'Sistemas comenta: sigue esperando');
  const r = await comenta('ase', id, 'Sí, y sigue igual');
  assert.deepEqual([r.status, r.body.ticket.estado, r.body.comentarios.map((c) => [c.texto, c.esMia])], [201, 'EN_PROCESO', [['¿Ya probaste otra diadema?', false], ['Sí, y sigue igual', true]]]);
  assert.equal((await ve('sis', '/' + id)).body.ticket.porAtender, true);
  assert.equal((await comenta('sup', id, 'Yo le presté una')).status, 201, 'quien lo creó también');
  assert.equal((await comenta('sis', id, 'Voy para allá')).body.ticket.porAtender, false);
  await cambia('sis', id, { version: (await ve('sis', '/' + id)).body.ticket.version, estado: 'CERRADO' });
  assert.match((await comenta('ase', id, 'gracias')).body.error, /cerrado/);
  assert.equal((await comenta('ase', id, '  ')).status, 400);
});

test('si no quedó bien, lo reabre quien lo pidió: vuelve a la bandeja con el mismo responsable', async () => {
  limpia();
  const id = (await pide('sup', { paraId: ids.ase })).body.ticket.id, reabre = (u, texto) => request(app).post('/api/tickets/soporte/' + id + '/reabrir').set(H(tk[u])).send({ texto });
  assert.match((await reabre('ase', 'x')).body.error, /sigue abierto/);
  await cambia('sis', id, { version: 1, responsable: 'YO', estado: 'RESUELTO' });
  assert.equal((await reabre('sis', 'x')).status, 403, 'Sistemas cambia el estado');
  assert.equal((await reabre('ase', '')).status, 400, 'tiene que decir qué pasa');
  const r = (await reabre('ase', 'Volvió a fallar')).body;
  assert.deepEqual([r.ticket.estado, r.ticket.responsable, r.comentarios[0].texto], ['EN_PROCESO', 'Sistemas Uno', 'Volvió a fallar']);
  const b = (await ve('sis')).body.tickets[0];
  assert.deepEqual([b.id, b.porAtender], [id, true]);
  await cambia('sis', id, { version: b.version, estado: 'CERRADO', responsable: null });
  assert.equal((await reabre('sup', 'Sigue igual')).body.ticket.estado, 'NUEVO', 'cerrado y sin responsable: vuelve a empezar');
});

test('avisos: a Sistemas lo que falta atender; a quien lo pidió, lo que cambió; se apaga al abrirlo', async () => {
  limpia();
  const av = async (u) => (await ve(u, '/avisos')).body, base = (await av('sis')).bandeja;
  assert.deepEqual([base.n, base.urgentes], [0, 0]); assert.ok(!('bandeja' in (await av('ase'))));
  const id = (await pide('sup', { paraId: ids.ase, puede: 'NO' })).body.ticket.id, uno = await av('sis');
  assert.deepEqual([uno.bandeja.n, uno.bandeja.urgentes, uno.bandeja.ultimo > base.ultimo], [1, 1, true], 'llegó uno: suena');
  assert.deepEqual([(await av('sup')).mios.n, (await av('ase')).mios.n, (await av('ase2')).mios.n], [0, 1, 0], 'a quien lo creó no; a la compañera sí');
  assert.equal((await av('ase')).mios.abiertos, 1);
  await ve('ase', '/' + id); assert.equal((await av('ase')).mios.n, 0, 'ya lo abrió');
  await cambia('sis', id, { version: 1, responsable: 'YO' });
  const dos = await av('sis');
  assert.deepEqual([dos.bandeja.n, dos.bandeja.ultimo], [0, uno.bandeja.ultimo], 'lo que hace Sistemas no le suena a Sistemas');
  const a = (await av('ase')).mios, s = (await av('sup')).mios;
  assert.ok(a.n === 1 && s.n === 1 && a.ultimo === s.ultimo && a.ultimo > uno.bandeja.ultimo);
  assert.equal((await ve('ase')).body.tickets[0].novedad, true);
  await ve('ase', '/' + id); assert.deepEqual([(await av('ase')).mios.n, (await av('sup')).mios.n], [0, 1], 'cada quien, lo suyo');
  await comenta('ase', id, 'Sigo sin equipo');
  const tres = await av('sis'); assert.ok(tres.bandeja.n === 1 && tres.bandeja.ultimo > dos.bandeja.ultimo);
  // «Ver como»: leer con la cuenta de otra persona no le apaga el aviso.
  const como = (await request(app).post('/api/admin/ver-como/' + ids.sup).set(H(tk.maestro)).send({})).body.token;
  assert.ok(como); assert.equal((await request(app).get('/api/tickets/soporte/' + id).set(H(como))).status, 200);
  assert.ok((await av('sup')).mios.n === 1);
  assert.equal((await request(app).post('/api/tickets/soporte').set(H(como)).send(vale())).status, 403);
  // Lo que alguien de Sistemas pide para sí le queda en la bandeja, y le suena a los demás, no a esa persona.
  const antes = [(await av('sis')).bandeja, (await av('adm')).bandeja]; await pide('sis', { descripcion: 'para mí' });
  const luego = [(await av('sis')).bandeja, (await av('adm')).bandeja]; assert.deepEqual([luego[0].n - antes[0].n, luego[0].ultimo - antes[0].ultimo, luego[1].ultimo > antes[1].ultimo], [1, 0, true]);
  const entra = (await request(app).get('/api/tickets/campanas').set(H(tk.sis))).body;
  assert.deepEqual([entra.soporte, entra.atiende, entra.gestor, entra.avisos.bandeja.n], [true, true, false, 2], 'al entrar no hace falta otra consulta');
});

test('un segundo intento con internet lento no crea otro pedido', async () => {
  limpia();
  const a = await pide('ase'), b = await pide('ase');
  assert.deepEqual([a.status, b.status, b.body.repetido, b.body.ticket.id], [201, 200, true, a.body.ticket.id]);
  assert.equal((await pide('ase', { descripcion: 'Otra cosa' })).status, 201);
  assert.equal((await pide('sup', { paraId: ids.ase })).status, 201, 'lo pidió otra persona');
  db.prepare("UPDATE tickets SET createdAt = '2026-01-01T00:00:00.000Z' WHERE id = ?").run(a.body.ticket.id);
  assert.equal((await pide('ase')).status, 201, 'mucho después, es otro');
});

test('los tickets de siempre no cambian: ni sus listas, ni su contador, ni sus rutas', async () => {
  limpia();
  const viejo = (await request(app).post('/api/tickets').set(H(tk.ase)).send({ tipo: 'PROBLEMA', campana: 'GENERAL', descripcion: 'Un ticket de siempre' })).body.ticket;
  const id = (await pide('ase', { puede: 'NO' })).body.ticket.id;
  assert.deepEqual((await request(app).get('/api/tickets').set(H(tk.ase))).body.tickets.map((t) => t.id), [viejo.id]);
  for (const u of ['rep', 'adm']) {
    assert.deepEqual((await request(app).get('/api/tickets?alcance=todos').set(H(tk[u]))).body.tickets.map((t) => t.id), [viejo.id], u);
    assert.deepEqual((await request(app).get('/api/tickets/contador').set(H(tk[u]))).body, { nuevos: 1, ultimo: viejo.id }, u);
    for (const [m, r, b] of [['get', ''], ['get', '/adjunto'], ['put', '/estado', { estado: 'RESUELTO' }], ['post', '/respuestas', { texto: 'x' }]]) assert.equal((await request(app)[m]('/api/tickets/' + id + r).set(H(tk[u])).send(b)).status, 404, u + r);
  }
  assert.equal((await request(app).get('/api/tickets/' + id).set(H(tk.ase))).status, 404);
  assert.equal((await ve('sis', '/' + viejo.id)).status, 404, 'y uno de siempre no está en el soporte');
  assert.equal((await request(app).get('/api/tickets/contador').set(H(tk.sis))).status, 403);
  // Borrar: solo el administrador, como siempre; se lleva todo lo suyo.
  for (const u of ['rep', 'ase', 'sis']) assert.equal((await request(app).delete('/api/tickets/' + id).set(H(tk[u]))).status, 404, u);
  await comenta('ase', id, 'texto privado');
  assert.equal((await request(app).delete('/api/tickets/' + id).set(H(tk.adm))).status, 200);
  for (const t of ['tickets_soporte', 'tickets_soporte_eventos', 'tickets_soporte_fotos', 'tickets_respuestas']) assert.equal(db.prepare('SELECT COUNT(*) n FROM ' + t).get().n, 0, t);
  const h = db.prepare("SELECT detalle FROM historial WHERE accion = 'TICKET_BORRADO' ORDER BY id DESC").get().detalle;
  assert.equal(h, 'ticket #' + id + ' (Soporte a Sistemas) borrado');
});

// ── La foto ── Un S3 de mentira: guarda lo que sube el servidor.
const JPG = (n) => Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(n || 60, 7)]).toString('base64');
const PNG = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(40, 1)]).toString('base64');
const s3 = { objetos: new Map(), pedidos: [], falla: false };
s3.send = async (c) => {
  s3.pedidos.push(c);
  if (s3.falla) throw Object.assign(new Error('AccessDenied con detalle interno'), { name: 'AccessDenied' });
  if (c.constructor.name === 'PutObjectCommand') { s3.objetos.set(c.input.Key, Buffer.from(c.input.Body)); return {}; }
  return { Body: { transformToByteArray: async () => s3.objetos.get(c.input.Key) } };
};
const sube = (u, id, datos, nombre) => request(app).post('/api/tickets/soporte/' + id + '/foto').set(H(tk[u])).send({ nombre: nombre || 'IMG_001.jpg', datos });
const bin = (u, id) => request(app).get('/api/tickets/soporte/' + id + '/foto').set(H(tk[u])).buffer(true).parse((r, fin) => { const t = []; r.on('data', (x) => t.push(x)); r.on('end', () => fin(null, Buffer.concat(t))); });

test('la foto: en S3 privado, solo la ven quien lo pidió y Sistemas, y se revisa por dentro', async () => {
  limpia(); app.locals.soporteS3Cliente = s3;
  const id = (await pide('sup', { paraId: ids.ase })).body.ticket.id;
  assert.equal((await sube('sup', id, JPG())).status, 503, 'sin el bucket configurado, apagado');
  process.env.ACTAS_S3_BUCKET = 'bucket-de-prueba';
  try {
    for (const [datos, status] of [[Buffer.from('%PDF-1.4 ' + 'x'.repeat(50)).toString('base64'), 400], [Buffer.from('<svg xmlns="x" onload="alert(1)"></svg>').toString('base64'), 400], ['no es base64!', 400], ['', 400], [JPG(5 * 1024 * 1024 + 1), 400]]) {
      assert.equal((await sube('ase', id, datos)).status, status, datos.slice(0, 20));
    }
    assert.equal(s3.pedidos.length, 0, 'nada de eso llegó a S3');
    for (const [u, status] of [['cli', 403], ['ase2', 404], ['rep', 404], ['sis', 403]]) assert.equal((await sube(u, id, JPG())).status, status, u);
    const r = await sube('ase', id, JPG(), '../../a<b>.jpg');
    assert.deepEqual([r.status, r.body.ticket.foto], [201, true], JSON.stringify(r.body));
    const x = s3.pedidos[0].input;
    assert.match(x.Key, /^actas\/soporte\/\d+-[a-f0-9]{24}\.jpg$/); assert.deepEqual([x.Bucket, x.ContentType, x.ServerSideEncryption], ['bucket-de-prueba', 'image/jpeg', 'AES256']);
    assert.equal((await sube('ase', id, JPG())).status, 200, 'el mismo envío, tras un corte: no se repite'); assert.equal((await sube('sup', id, PNG)).status, 409, 'una por pedido');
    assert.equal(s3.objetos.size, 1);
    for (const u of ['ase', 'sup', 'sis', 'adm', 'maestro']) { const f = await bin(u, id); assert.equal(f.status, 200, u); assert.equal(f.body.toString('base64'), JPG(), u); assert.deepEqual([f.headers['content-type'], f.headers['x-content-type-options'], f.headers['content-security-policy']], ['image/jpeg', 'nosniff', "default-src 'none'; sandbox"]); assert.match(f.headers['content-disposition'], /^attachment/); assert.equal(f.headers['cache-control'], 'no-store'); }
    for (const [u, status] of [['cli', 403], ['cliO', 403], ['ase2', 404], ['rep', 404], ['cal', 404], ['ger', 404]]) assert.equal((await bin(u, id)).status, status, u);
    assert.ok(!JSON.stringify((await ve('sis')).body).includes('actas/'), 'dónde está guardada no sale del servidor');
    // Si alguien cambia el archivo en S3, no se entrega; y si S3 falla, no se cuenta por qué.
    s3.objetos.set(x.Key, Buffer.from(PNG, 'base64')); assert.equal((await bin('ase', id)).status, 502);
    s3.falla = true; const otro = (await pide('ase', { descripcion: 'otro' })).body.ticket.id, mal = await sube('ase', otro, JPG());
    assert.equal(mal.status, 502); assert.ok(!/AccessDenied|detalle/.test(JSON.stringify(mal.body))); assert.equal((await ve('ase', '/' + otro)).body.ticket.foto, false, 'el pedido sigue, sin foto');
    s3.falla = false; assert.equal((await sube('ase', otro, PNG)).status, 201, 'y se puede volver a intentar');
    await cambia('sis', otro, { version: 1, estado: 'CERRADO' }); db.prepare('DELETE FROM tickets_soporte_fotos WHERE ticketId = ?').run(otro);
    assert.equal((await sube('ase', otro, PNG)).status, 409, 'cerrado: no');
    assert.equal((await request(app).delete('/api/tickets/' + id).set(H(tk.adm))).status, 200); assert.equal((await bin('sis', id)).status, 404);
  } finally { delete process.env.ACTAS_S3_BUCKET; delete app.locals.soporteS3Cliente; }
});

test('la foto: varias a la vez no se pasan del tope ni dejan archivos sueltos en S3', async () => {
  limpia(); process.env.ACTAS_S3_BUCKET = 'bucket-de-prueba'; const F = require('../tickets-soporte-foto');
  // S3 contesta cuando se le diga: así se cruzan de verdad.
  const espera = [], subidas = []; app.locals.soporteS3Cliente = { send: (c) => { subidas.push(c.input.Key); return new Promise((ok, no) => espera.push({ ok: () => ok({}), no: () => no(new Error('x')) })); } };
  const llega = async (n) => { for (let i = 0; i < 400 && espera.length < n; i++) await new Promise((r) => setTimeout(r, 5)); assert.equal(espera.length, n); }, manda = (id, d) => { const q = sube('ase', id, d); q.then(() => {}); return q; };
  try {
    const id = (await pide('ase')).body.ticket.id, primera = manda(id, JPG()); await llega(1);
    for (const d of [JPG(), PNG]) { const r = await sube('ase', id, d); assert.deepEqual([r.status, r.body.error], [409, 'Ya se está subiendo una foto a este pedido. Espera un momento.']); }
    espera[0].no(); assert.equal((await primera).status, 502); const otra = manda(id, PNG); await llega(2); espera[1].ok(); assert.equal((await otra).status, 201, 'si falla, suelta el cupo'); assert.equal(subidas.length, 2);
    // Con 18 de hoy y dos subiendo, la siguiente ya no cabe.
    const pon = db.prepare('INSERT INTO tickets_soporte_fotos (ticketId, nombre, mime, bytes, sha256, s3Key, subidoPor, subidoAt) SELECT ?, nombre, mime, bytes, sha256, s3Key, subidoPor, subidoAt FROM tickets_soporte_fotos WHERE ticketId = ?');
    for (let i = 0; i < F.POR_DIA - 3; i++) pon.run((await pide('ase', { descripcion: 'de hoy ' + i })).body.ticket.id, id);
    const mas = []; for (let i = 0; i < 3; i++) mas.push((await pide('ase', { descripcion: 'a la vez ' + i })).body.ticket.id);
    const a = manda(mas[0], JPG()), b = manda(mas[1], JPG()); await llega(4); const c = await sube('ase', mas[2], JPG()); assert.equal(c.status, 429, JSON.stringify(c.body)); espera[2].ok(); espera[3].ok();
    assert.deepEqual([(await a).status, (await b).status, subidas.length], [201, 201, 4]); assert.equal((await sube('ase', mas[2], JPG())).status, 429);
  } finally { delete process.env.ACTAS_S3_BUCKET; delete app.locals.soporteS3Cliente; limpia(); }
});

// ── Los equipos ──
test('el equipo que falló: nunca por el nombre; con el enlace confirmado, cada quien solo los suyos; el Inventario no cambia', async () => {
  limpia();
  const pon = (seccion, valor) => db.prepare('INSERT OR REPLACE INTO inv_estado (seccion, valor, version, actualizadoPor, actualizadoAt) VALUES (?,?,1,?,?)').run(seccion, JSON.stringify(valor), 'prueba', '2026-12-30T00:00:00Z');
  const guardadas = db.prepare('SELECT * FROM inv_estado').all();
  pon('agentes', [{ id: 'a1', cedula: '1000000001', nombre: 'Ana Pérez Prueba' }, { id: 'a2', cedula: '1000000002', nombre: 'Beatriz Pérez Prueba' }]);
  pon('portatil', [{ id: 'p1', codigo: '10001', agenteId: 'a1', serial: 'SERIAL-SECRETO' }, { id: 'p2', codigo: '10002', agenteId: 'a2' }, { id: 'p3', codigo: '10003' }]);
  pon('diadema', [{ id: 'd1', codigodiadema: '40001', agenteId: 'a1' }]);
  const eq = async (u) => (await ve(u, '/equipos')).body, foto = JSON.stringify(db.prepare('SELECT * FROM inv_estado ORDER BY seccion').all());
  try {
    // La cuenta y la persona del Inventario se llaman igual: no basta. Sin el enlace que confirma Sistemas no se ofrece ni se acepta ninguno.
    assert.equal(db.prepare('SELECT nombre FROM users WHERE id = ?').get(ids.ase).nombre, 'Ana Pérez Prueba');
    for (const u of ['ase', 'ase2', 'cal', 'sup', 'sis']) assert.deepEqual(await eq(u), { equipos: [] }, u);
    assert.match((await pide('ase', { equipo: 'Diadema 40001' })).body.error, /tus equipos/);
    assert.equal((await ve('cli', '/equipos')).status, 403);
    // Con el enlace confirmado: los suyos, tipo y código.
    for (const [persona, u] of [['a1', 'ase'], ['a2', 'ase2']]) assert.equal((await request(app).put('/api/inv/enlaces/' + persona).set(H(tk.sis)).send({ cuentaId: Number(ids[u]) })).status, 201);
    assert.deepEqual([await eq('ase'), await eq('ase2'), await eq('cal')], [{ equipos: ['Portátil 10001', 'Diadema 40001'] }, { equipos: ['Portátil 10002'] }, { equipos: [] }]);
    const r = await pide('ase', { equipo: 'Diadema 40001' });
    assert.deepEqual([r.status, r.body.ticket.equipo], [201, 'Diadema 40001']);
    assert.equal((await ve('sis', '/' + r.body.ticket.id)).body.ticket.equipo, 'Diadema 40001');
    for (const [u, x] of [['ase', { equipo: 'Portátil 10002' }], ['cal', { equipo: 'Portátil 10001' }], ['sup', { equipo: 'Portátil 10001', paraId: ids.ase }]]) assert.match((await pide(u, x)).body.error, /tus equipos/, 'los de otra persona, no');
    await cambia('sis', r.body.ticket.id, { version: 1, responsable: 'YO', estado: 'RESUELTO' });
    assert.equal(JSON.stringify(db.prepare('SELECT * FROM inv_estado ORDER BY seccion').all()), foto, 'el Inventario queda igual');
  } finally {
    db.exec('DELETE FROM inv_enlaces; DELETE FROM inv_estado'); for (const f of guardadas) db.prepare('INSERT INTO inv_estado (seccion, valor, version, actualizadoPor, actualizadoAt) VALUES (?,?,?,?,?)').run(f.seccion, f.valor, f.version, f.actualizadoPor, f.actualizadoAt);
  }
});

test('la foto se achica en el navegador sin deformarla', () => {
  assert.deepEqual([L.soporteFotoMedidas(4000, 3000), L.soporteFotoMedidas(3000, 4000), L.soporteFotoMedidas(800, 600), L.soporteFotoMedidas(9000, 2)], [{ ancho: 1920, alto: 1440 }, { ancho: 1440, alto: 1920 }, { ancho: 800, alto: 600 }, { ancho: 1920, alto: 1 }]);
  assert.deepEqual([L.soporteFotoError({ size: 9, type: 'image/jpeg' }), L.soporteFotoError({ size: 0, type: 'image/jpeg' }), L.soporteFotoError({ size: 9, type: 'image/heic' }), L.soporteFotoError({ size: 6e6, type: 'image/png' })], ['', 'La foto está vacía', 'La foto debe ser JPG, PNG o WEBP', 'La foto pesa más de 5 MB']);
});

test('nada del texto de una persona sale como HTML', () => {
  const t = { id: 7, problema: 'OTRO', descripcion: '<img src=x onerror=alert(1)>', prioridad: 'URGENTE', estado: 'NUEVO', para: '<b>Ana</b>', creo: '<i>Luis</i>', paraMi: false, loCree: false, responsable: '<u>x</u>', createdAt: '2026-12-30T10:00:00Z', comentarios: 1 };
  const h = L.soporteListaHtml([t], true, Date.parse('2026-12-30T10:12:00Z')) + L.soporteHistorialHtml([{ tipo: 'PRIORIDAD', antes: 'ALTA', despues: 'BAJA', motivo: '<script>x</script>', autorNombre: '<b>z</b>', createdAt: 'x' }], String);
  assert.doesNotMatch(h, /<(img|b|i|u|script)\b/);
  assert.match(h, /hace 12 min/); assert.match(h, /data-tks-id="7"/); assert.match(h, /Prioridad: Alta → Baja/); assert.match(h, /1 comentario</);
  assert.match(L.soporteListaHtml([], false), /Todavía no has pedido soporte/);
  assert.deepEqual([L.soporteDeQuien({ para: 'Ana', creo: 'Ana', paraMi: true, loCree: true }), L.soporteDeQuien({ para: 'Ana', creo: 'Luis', paraMi: false, loCree: true }), L.soporteDeQuien({ para: 'Ana', creo: 'Luis', paraMi: true, loCree: false })],
    ['Para ti', 'Ana · lo pidió tú', 'Para ti · lo pidió Luis']);
});
