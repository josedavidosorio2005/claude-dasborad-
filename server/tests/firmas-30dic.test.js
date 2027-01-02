// firmas-30dic.test.js — 30/12/2026 (docs/pendientes.md, punto 68): pedirle a una persona la firma de su acta. Datos INVENTADOS.
//  - la pide y la anula Sistemas o el administrador; los demás, 403;
//  - solo si esa persona tiene su usuario confirmado; sin él, el acta se firma en papel;
//  - cada quien ve y contesta solo lo suyo: lo ajeno es 404, también para Sistemas y el administrador;
//  - si el acta cambia, se elimina, se firma en papel o cambia el usuario de la persona, el pedido no sirve y hay que pedirlo otra vez;
//  - «No estoy de acuerdo» pide el motivo, no firma nada y queda para Sistemas.
'use strict';
const { test, before, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const bcrypt = require('bcryptjs');
const { request, app, db, tokenFor, MASTER_PASSWORD } = require('./helpers');
const { espera, abrir } = require('./inventario-pantalla.js');

const H = (t) => ({ Authorization: 'Bearer ' + t }), ids = {}, tk = {};
function cuenta(user, nombre, rol) {
  ids[user] = Number(db.prepare('INSERT INTO users (nombre, user, rol, active, password_hash, perms, createdAt, debe_cambiar_password, asesorCampana) VALUES (?,?,?,1,?,?,?,0,?)')
    .run(nombre, 'fi_' + user, rol, bcrypt.hashSync('Clave#2026x', 4), '{}', new Date().toISOString(), rol === 'ASESOR' ? 'MOBILIZE' : null).lastInsertRowid);
}
const pon = (seccion, valor) => db.prepare('INSERT OR REPLACE INTO inv_estado (seccion, valor, version, actualizadoPor, actualizadoAt) VALUES (?,?,1,?,?)').run(seccion, JSON.stringify(valor), 'prueba', '2026-12-30T00:00:00Z');
const PERSONAS = [{ id: 'a1', cedula: '1.000.000.001', nombre: 'PEREZ PRUEBA ANA' }, { id: 'a2', cedula: '1000000002', nombre: 'Beatriz Gómez Prueba' }, { id: 'a3', cedula: '1000000003', nombre: 'Sin Usuario Todavía' }];
const item = (n) => ({ key: 'portatil:p' + n + ':equipo', elem: 'Portátil', codigo: '1000' + n, desc: 'MARCA MODELO ' + n, serial: 'SER' + n, eqCode: '1000' + n, comp: 'equipo', dir: '' });
const acta = (id, n, persona, mas) => ({ id, numero: 'ACT-2026-000' + n, tipo: 'entrega', fecha: '2026-12-30', agenteId: persona, nombre: PERSONAS.find((p) => p.id === persona)?.nombre || '', cedula: PERSONAS.find((p) => p.id === persona)?.cedula || '', operacion: 'MOBILIZE', sede: 'Jericó', entrega: 'Técnico Inventado', obs: '', items: [item(n)], creada: '2026-12-30T10:00', generada: true, generadaEn: '2026-12-30T10:00', firmada: null, ...mas });
const ACTAS = () => [acta('ac1', 1, 'a1'), acta('ac2', 2, 'a2', { tipo: 'cambio' }), acta('ac3', 3, 'a3'), acta('ac4', 4, 'a1', { tipo: 'devolucion' }), acta('ac5', 5, '', { tipo: 'reparacion' }), acta('ac6', 6, 'a1', { generada: false }), acta('ac7', 7, 'a1', { firmada: { fileId: 'f1' } }), acta('ac8', 8, 'a1', { cedula: '1000000002', nombre: 'Beatriz Gómez Prueba' })];
before(async () => {
  cuenta('ana', 'Ana Pérez Prueba', 'ASESOR'); cuenta('bea', 'Beatriz Gómez Prueba', 'CALIDAD'); cuenta('otra', 'Ana Pérez Prueba', 'ASESOR'); cuenta('sis', 'Simón Inventado Paz', 'SISTEMAS'); cuenta('adm', 'Ada Inventada Admin', 'ADMIN'); cuenta('cli', 'Cliente Inventado', 'CLIENTES_DASH');
  for (const [u, r] of [['gh', 'GESTION_HUMANA'], ['ger', 'GERENCIA'], ['aux', 'AUX_ADMIN'], ['rep', 'REPORTES'], ['inv', 'INVENTARIO'], ['sup', 'SUPERVISOR']]) cuenta(u, 'Persona ' + u, r);
  for (const u of Object.keys(ids)) tk[u] = await tokenFor('fi_' + u, 'Clave#2026x');
  tk.maestro = await tokenFor('admin', MASTER_PASSWORD);
});
beforeEach(async () => {
  db.exec("DELETE FROM firmas_pedidos; DELETE FROM inv_enlaces; DELETE FROM inv_estado; DELETE FROM historial WHERE accion LIKE 'INVENTARIO_%'");
  pon('agentes', PERSONAS); pon('actas', ACTAS()); pon('portatil', []);
  for (const [p, u] of [['a1', 'ana'], ['a2', 'bea']]) assert.equal((await enlaza(p, u)).status, 201);
});
const enlaza = (p, u) => request(app).put('/api/inv/enlaces/' + p).set(H(tk.sis)).send({ cuentaId: ids[u] });
const pide = (u, id) => request(app).post('/api/inv/actas/' + id + '/firma').set(H(tk[u])).send({});
const anula = (u, id, motivo) => request(app).post('/api/inv/actas/' + id + '/firma/anular').set(H(tk[u])).send(motivo === undefined ? {} : { motivo });
const estados = async (u) => (await request(app).get('/api/inv/firmas').set(H(tk[u]))).body.firmas;
const mias = async (u) => (await request(app).get('/api/firmas').set(H(tk[u]))).body.firmas;
const abre = (u, id) => request(app).get('/api/firmas/' + id).set(H(tk[u]));
const no = (u, id, motivo) => request(app).post('/api/firmas/' + id + '/desacuerdo').set(H(tk[u])).send(motivo === undefined ? {} : { motivo });
const abiertos = () => db.prepare("SELECT COUNT(*) n FROM firmas_pedidos WHERE estado = 'pendiente'").get().n;

test('permisos: pide y anula Sistemas o el administrador; lo suyo lo lee cualquier empleado; un cliente, nada; sin sesión, 401', async () => {
  for (const u of ['ana', 'bea', 'cli', 'gh', 'ger', 'aux', 'rep', 'inv', 'sup']) {
    for (const r of [await pide(u, 'ac1'), await anula(u, 'ac1', 'x'), await anula(u, 'ac1'), await request(app).get('/api/inv/firmas').set(H(tk[u]))]) assert.equal(r.status, 403, u);
  }
  assert.equal(abiertos(), 0);
  for (const u of ['ana', 'gh', 'ger', 'aux', 'rep', 'inv', 'sup', 'sis', 'adm', 'maestro']) assert.deepEqual(await mias(u), [], u);
  for (const r of [await request(app).get('/api/firmas').set(H(tk.cli)), await abre('cli', 'x'), await no('cli', 'x', 'x'), await no('cli', 'x')]) assert.equal(r.status, 403);
  for (const [m, r] of [['get', '/inv/firmas'], ['post', '/inv/actas/ac1/firma'], ['post', '/inv/actas/ac1/firma/anular'], ['get', '/firmas'], ['get', '/firmas/x'], ['post', '/firmas/x/desacuerdo']]) assert.equal((await request(app)[m]('/api' + r).send(m === 'get' ? undefined : {})).status, 401, r);
  for (const u of ['sis', 'adm', 'maestro']) assert.equal((await pide(u, 'ac1')).status, u === 'sis' ? 201 : 200, u);
  // «Ver como» solo mira: ni pide ni contesta.
  const como = async (u) => (await request(app).post('/api/admin/ver-como/' + ids[u]).set(H(tk.maestro)).send({})).body.token;
  tk.comoSis = await como('sis'); tk.comoAna = await como('ana');
  assert.equal((await pide('comoSis', 'ac4')).status, 403); assert.equal((await no('comoAna', (await mias('ana'))[0].id, 'no')).status, 403); assert.equal(abiertos(), 1);
});

test('se pide solo a quien tiene su usuario confirmado, y solo de un acta que firma una persona', async () => {
  const r = await pide('sis', 'ac1'); assert.equal(r.status, 201);
  const p = r.body.firmas.ac1; assert.deepEqual([p.estado, p.firmante, p.motivo], ['pendiente', 'Ana Pérez Prueba', '']); assert.match(p.id, /^[A-Za-z0-9_-]{22}$/, 'al azar, sin datos de nadie');
  assert.equal((await pide('sis', 'ac1')).body.firmas.ac1.id, p.id, 'pedirla dos veces es el mismo pedido'); assert.equal(abiertos(), 1);
  for (const [id, status, dice] of [['ac3', 409, /no tiene su usuario de SinCo confirmado.*«Usuarios de SinCo».*papel/], ['ac5', 409, /no la firma una persona/], ['ac6', 409, /Primero genera/], ['ac7', 409, /ya está firmada/], ['ac8', 409, /papel/], ['no-existe', 404, /ya no está/]]) {
    const x = await pide('sis', id); assert.equal(x.status, status, id); assert.match(x.body.error, dice);
  }
  assert.equal(abiertos(), 1);
  for (const id of ['ac2', 'ac4']) assert.equal((await pide('sis', id)).status, 201, id);
  assert.deepEqual((await mias('ana')).map((x) => x.titulo), ['Acta de devolución ACT-2026-0004', 'Acta de entrega ACT-2026-0001']); assert.deepEqual((await mias('bea')).map((x) => x.titulo), ['Acta de cambio de equipo ACT-2026-0002']);
});

test('cada quien lo suyo: el pedido de otra persona no existe, ni para Sistemas ni para el administrador, y la que se llama igual tampoco lo ve', async () => {
  await pide('sis', 'ac1'); const id = (await mias('ana'))[0].id;
  const r = await abre('ana', id); assert.equal(r.status, 200); assert.equal(r.headers['cache-control'], 'no-store');
  assert.deepEqual([r.body.estado, r.body.titulo, r.body.documento.datos[0], r.body.documento.secciones.map((s) => s.filas.map((f) => f.titulo))], ['pendiente', 'Acta de entrega ACT-2026-0001', ['Nombre', 'PEREZ PRUEBA ANA'], [['Portátil · 10001']]]);
  for (const u of ['bea', 'otra', 'sis', 'adm', 'maestro', 'gh']) { for (const x of [await abre(u, id), await no(u, id, 'no es mía')]) { assert.equal(x.status, 404, u); assert.ok(!JSON.stringify(x.body).includes('ACT-')); } assert.deepEqual(await mias(u), [], u); }
  assert.equal((await abre('ana', 'no-existe')).status, 404); assert.equal(abiertos(), 1);
  // Lo que ve Sistemas no trae lo que dice el acta.
  assert.deepEqual(Object.keys((await estados('sis')).ac1).sort(), ['cerradoAt', 'estado', 'firmante', 'id', 'motivo', 'pedidoAt', 'pedidoPor']);
});

test('si el acta cambia, se elimina, se firma en papel o cambia el usuario de la persona, el pedido ya no sirve; se pide otra vez y es otro', async () => {
  const con = (cambio) => () => pon('actas', ACTAS().map((a) => (a.id === 'ac1' ? { ...a, ...cambio } : a)));
  const casos = {
    'otro elemento': [con({ items: [item(1), item(9)] }), /cambió/], 'otra observación': [con({ obs: 'con cargador' }), /cambió/], 'otro número': [con({ numero: 'ACT-2026-0099' }), /cambió/],
    'a otra persona': [con({ agenteId: 'a2', nombre: PERSONAS[1].nombre, cedula: PERSONAS[1].cedula }), /Cambió el usuario/], eliminada: [() => pon('actas', ACTAS().filter((a) => a.id !== 'ac1')), /ya no está/], 'firmada en papel': [con({ firmada: { fileId: 'f9' } }), /ya está firmada/],
    'sin su usuario': [() => request(app).post('/api/inv/enlaces/a1/quitar').set(H(tk.sis)).send({ motivo: 'era de otra' }), /papel/], 'la persona pasó a ser otra': [() => pon('agentes', PERSONAS.map((p) => (p.id === 'a1' ? { ...p, cedula: '999' } : p))), /papel/],
  };
  for (const [caso, [cambia, dice]] of Object.entries(casos)) {
    db.exec('DELETE FROM firmas_pedidos; DELETE FROM inv_enlaces'); pon('agentes', PERSONAS); pon('actas', ACTAS()); await enlaza('a1', 'ana'); await enlaza('a2', 'bea');
    await pide('sis', 'ac1'); const id = (await mias('ana'))[0].id; await cambia();
    assert.deepEqual(await mias('ana'), [], caso); const r = await abre('ana', id);
    assert.deepEqual([r.status, r.body.estado, r.body.documento], [200, 'anulada', null], caso); assert.match(r.body.motivo, /cambió o se anuló/, caso);
    const x = await no('ana', id, 'no'); assert.equal(x.status, 409, caso); assert.match(x.body.error, /cambió o se anuló/, caso); const s = (await estados('sis')).ac1; assert.equal(s.estado, 'anulada', caso); assert.match(s.motivo, dice, 'a Sistemas se le dice por qué: ' + caso);
  }
  // Cambió: se pide otra vez, y el de antes queda cerrado.
  db.exec('DELETE FROM firmas_pedidos'); pon('agentes', PERSONAS); pon('actas', ACTAS()); await enlaza('a1', 'ana'); await pide('sis', 'ac1'); const viejo = (await mias('ana'))[0].id; con({ obs: 'con cargador' })();
  assert.equal((await pide('sis', 'ac1')).status, 201); const [nuevo] = await mias('ana'); assert.notEqual(nuevo.id, viejo); assert.equal((await abre('ana', nuevo.id)).body.documento.observaciones, 'con cargador');
  assert.equal((await abre('ana', viejo)).body.estado, 'anulada'); assert.equal(abiertos(), 1);
  // Lo que no dice el acta no la cambia: cuándo se creó o su lugar en la lista.
  pon('actas', ACTAS().reverse().map((a) => (a.id === 'ac1' ? { ...a, obs: 'con cargador', creada: '2026-12-31T08:00' } : a))); assert.equal((await mias('ana')).length, 1);
});

test('«No estoy de acuerdo» pide el motivo, no firma nada, se dice una vez y lo ve Sistemas; anular también pide el motivo', async () => {
  await pide('sis', 'ac1'); const id = (await mias('ana'))[0].id;
  for (const m of [undefined, '   ', 'x'.repeat(501)]) assert.equal((await no('ana', id, m)).status, 400);
  assert.equal(abiertos(), 1);
  const [a, b] = await Promise.all([no('ana', id, 'El portátil no trae cargador'), no('ana', id, 'El portátil no trae cargador')]); assert.deepEqual([a.status, b.status].sort(), [200, 409], 'doble clic'); assert.deepEqual(await mias('ana'), []);
  const e = (await estados('sis')).ac1; assert.deepEqual([e.estado, e.motivo], ['desacuerdo', 'El portátil no trae cargador']); assert.equal(JSON.parse(db.prepare("SELECT valor FROM inv_estado WHERE seccion = 'actas'").get().valor)[0].firmada, null);
  assert.equal((await pide('sis', 'ac1')).status, 201, 'se puede pedir otra vez'); const sin = await anula('sis', 'ac1'); assert.equal(sin.status, 400); assert.match(sin.body.error, /por qué se anula/); assert.equal((await anula('sis', 'ac1', 'La entregó otra persona')).status, 200); assert.equal((await anula('sis', 'ac1', 'otra vez')).status, 404);
  assert.deepEqual(await mias('ana'), []); assert.equal((await abre('ana', id)).body.estado, 'desacuerdo');
  const h = db.prepare("SELECT detalle FROM historial WHERE accion = 'INVENTARIO_FIRMA' ORDER BY rowid").all().map((x) => x.detalle);
  assert.deepEqual(h, ['Se pidió la firma: Acta de entrega ACT-2026-0001', 'No está de acuerdo: Acta de entrega ACT-2026-0001', 'Se pidió la firma: Acta de entrega ACT-2026-0001', 'Se anuló el pedido de firma: Acta de entrega ACT-2026-0001']);
});

test('pedir una firma no vacía la caché de los tableros ni cambia el Inventario', async () => {
  const antes = db.prepare('SELECT n FROM datos_version WHERE id = 1').get().n, doc = JSON.stringify(db.prepare('SELECT * FROM inv_estado ORDER BY seccion').all());
  await pide('sis', 'ac1'); await no('ana', (await mias('ana'))[0].id, 'no');
  assert.equal(db.prepare('SELECT n FROM datos_version WHERE id = 1').get().n, antes); assert.equal(JSON.stringify(db.prepare('SELECT * FROM inv_estado ORDER BY seccion').all()), doc);
});

// ── En pantalla: «Pedir firma» en «Actas», con una página simulada ──
function pagina(firmas) {
  const pedidos = [], lentas = [], p = abrir({ agentes: PERSONAS.map((x) => ({ ...x, estado: 'Activo' })), actas: ACTAS() }, async () => ({}), null, (ctx) => {
    ctx.SINCO_INV.firmas = { leer: async () => { pedidos.push('lee'); return { firmas }; }, pedir: (id) => { pedidos.push('pide ' + id); return new Promise((si, mal) => lentas.push({ si: (f) => si({ firmas: f }), mal })); }, anular: async (id, m) => { pedidos.push('anula ' + id + ' ' + m); return { firmas: {} }; } };
  });
  return { ...p, pedidos, lentas, fila: (id) => p.run(`INV_FIRMA.fila(DB.actas.find((x) => x.id === '${id}'))`) };
}
test('pantalla: «Pedir firma» sale solo en las actas de una persona sin firmar; dice cómo va, escapado y en hora de Colombia', async () => {
  const p = pagina({ ac2: { estado: 'pendiente', pedidoAt: '2026-12-30T21:05:00.000Z', firmante: 'Beatriz' }, ac4: { estado: 'desacuerdo', motivo: '<img src=x onerror=alert(1)>' } }); p.run('vActas()'); await espera();
  assert.deepEqual(['ac1', 'ac2', 'ac3', 'ac4', 'ac5', 'ac6', 'ac7'].map((id) => { const f = p.fila(id); return f && f.boton.replace(/<[^>]+>/g, ''); }), ['Pedir firma', 'Ver código', 'Pedir firma', 'Pedir firma', null, null, null]);
  assert.match(p.fila('ac2').dice, /Firma pedida el 30\/12\/2026 16:05/); assert.equal(p.fila('ac1').dice, ''); assert.match(p.fila('ac4').dice, /No está de acuerdo: &lt;img/); assert.ok(!p.fila('ac4').dice.includes('<img'));
  p.run('vActas()'); p.run('vActas()'); await espera(); assert.deepEqual(p.pedidos, ['lee'], 'al volver a pintar no pregunta otra vez');
});
test('pantalla: el doble clic pide una sola vez; si el servidor dice que no, se ve por qué; anular pide el motivo', async () => {
  const p = pagina({}); const a = p.run("ACT.firmaPedir('ac1')"); p.run("ACT.firmaPedir('ac1')"); await espera(); assert.deepEqual(p.pedidos, ['pide ac1']);
  p.lentas[0].si({ ac1: { estado: 'pendiente', pedidoAt: '2026-12-30T21:05:00.000Z', firmante: 'Ana Pérez Prueba' } }); await a; assert.equal(p.avisos.at(-1), 'Listo: se le pidió la firma a Ana Pérez Prueba.');
  const b = p.run("ACT.firmaPedir('ac3')"); await espera(); p.lentas[1].mal(new Error('Esta persona no tiene su usuario')); await b; assert.equal(p.avisos.at(-1), 'Esta persona no tiene su usuario');
  p.run("ACT.firmaAnular('ac1')"); p.el('#fiMot').value = ' '; await p.run("ACT.firmaAnularYa('ac1')"); assert.equal(p.avisos.at(-1), 'Escriba por qué se anula.'); assert.equal(p.pedidos.length, 2);
  p.el('#fiMot').value = 'La firma en papel'; await p.run("ACT.firmaAnularYa('ac1')"); assert.equal(p.pedidos.at(-1), 'anula ac1 La firma en papel'); assert.match(p.fila('ac1').boton, /Pedir firma/);
});
