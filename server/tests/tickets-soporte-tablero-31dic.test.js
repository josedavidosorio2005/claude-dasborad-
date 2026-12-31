// tickets-soporte-tablero-31dic.test.js — 31/12/2026 (pedido del usuario): las fallas que faltaban (licencia de Office y contraseña, aparte), que Sistemas corrija la
// falla, buscar por ella, y el tablero: pedidos por mes, resueltos, pendientes y fallas más comunes, solo para Sistemas y el administrador. Datos INVENTADOS.
'use strict';
const { test, before } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const vm = require('node:vm');
const bcrypt = require('bcryptjs');
const { request, app, db, tokenFor, MASTER_PASSWORD } = require('./helpers');
const S = require('../tickets-soporte');
const L = require('../../public/js/tickets-soporte-logic.js');

const PUB = path.join(__dirname, '..', '..', 'public'), INDEX = fs.readFileSync(path.join(PUB, 'index.html'), 'utf8');
const EMPLEADOS = { sis: 'SISTEMAS', adm: 'ADMIN', aux: 'AUX_ADMIN', sup: 'SUPERVISOR', cal: 'CALIDAD', rep: 'REPORTES', ger: 'GERENCIA', gh: 'GESTION_HUMANA', inv: 'INVENTARIO', ase: 'ASESOR' }, tk = {};
before(async () => {
  for (const [u, rol] of Object.entries({ ...EMPLEADOS, cli: 'CLIENTES_DASH' })) {
    db.prepare('INSERT INTO users (nombre, user, rol, active, password_hash, perms, createdAt, debe_cambiar_password, asesorCampana) VALUES (?,?,?,1,?,?,?,0,?)')
      .run('Persona ' + u, 'tab_' + u, rol, bcrypt.hashSync('Clave#2026x', 4), JSON.stringify(rol === 'CLIENTES_DASH' ? { ClientesDash: true, cliente_MOBILIZE: true } : {}), new Date().toISOString(), rol === 'ASESOR' ? 'MOBILIZE' : null);
    tk[u] = await tokenFor('tab_' + u, 'Clave#2026x');
  }
  tk.maestro = await tokenFor('admin', MASTER_PASSWORD);
});
const H = (u) => ({ Authorization: 'Bearer ' + tk[u] }), R = '/api/tickets/soporte';
const ve = (u, ruta) => request(app).get(R + (ruta || '')).set(H(u)), cambia = (u, id, x) => request(app).put(R + '/' + id).set(H(u)).send(x);
const pide = (u, x) => request(app).post(R).set(H(u)).send({ problema: 'MONITOR', puede: 'SI', varios: false, descripcion: 'Texto privado del pedido', ...x });
const limpia = () => db.exec('DELETE FROM tickets_soporte_eventos; DELETE FROM tickets_soporte; DELETE FROM tickets_respuestas; DELETE FROM tickets;');
let n = 0;
// Un pedido guardado con su fecha y su estado, para los conteos.
async function guardado(fecha, problema, estado) {
  const id = (await pide('ase', { problema, descripcion: 'pedido ' + ++n })).body.ticket.id;
  db.prepare('UPDATE tickets SET createdAt = ? WHERE id = ?').run(fecha, id);
  if (estado) db.prepare('UPDATE tickets_soporte SET estado = ? WHERE ticketId = ?').run(estado, id);
  return id;
}

test('la falla: están las del pedido, Office y contraseña van aparte, y el servidor recibe todas', async () => {
  limpia();
  const lbl = L.SOPORTE_PROBLEMAS.map((x) => x.etiqueta);
  for (const x of ['Monitor', 'Teclado o mouse', 'Office o su licencia', 'Contraseña', 'Wolkvox', 'Internet']) assert.ok(lbl.includes(x), x);
  assert.equal(new Set(L.SOPORTE_PROBLEMAS.map((x) => x.valor)).size, lbl.length); assert.equal(new Set(lbl).size, lbl.length);
  for (const x of L.SOPORTE_PROBLEMAS) { const r = await pide('ase', { problema: x.valor, descripcion: 'falla ' + x.valor }); assert.deepEqual([r.status, r.body.ticket.problema], [201, x.valor]); }
  // «Correo o claves» ya no se ofrece; una página que estaba abierta desde antes todavía la manda, y se ve con su nombre.
  assert.ok(!lbl.includes('Correo o claves'));
  const v = await pide('ase', { problema: 'CORREO_CLAVES' }); assert.equal(v.status, 201); assert.equal(L.soporteProblemaLbl(v.body.ticket.problema), 'Correo o claves');
  assert.equal((await ve('sis', '?problema=CORREO_CLAVES')).body.tickets.length, 1);
  for (const x of ['CELULAR', '', null]) assert.equal((await pide('ase', { problema: x })).status, 400);
});

test('Sistemas corrige la falla: queda en el historial, no pisa a otro y a la persona no le suena', async () => {
  limpia();
  const id = (await pide('ase')).body.ticket.id, avisos = async () => (await ve('ase', '/avisos')).body.mios.n;
  for (const u of ['ase', 'sup', 'cli']) assert.equal((await cambia(u, id, { version: 1, problema: 'INTERNET' })).status, { ase: 403, sup: 404, cli: 403 }[u], u);
  assert.equal(db.prepare('SELECT problema FROM tickets_soporte WHERE ticketId = ?').get(id).problema, 'MONITOR');
  const r = await cambia('sis', id, { version: 1, problema: 'EQUIPO' });
  assert.deepEqual([r.status, r.body.ticket.problema, r.body.ticket.version, r.body.ticket.estado, r.body.ticket.prioridad], [200, 'EQUIPO', 2, 'NUEVO', 'NORMAL'], 'solo cambia la falla');
  const h = r.body.historial[1]; assert.deepEqual([h.tipo, h.antes, h.despues, h.autorNombre], ['PROBLEMA', 'MONITOR', 'EQUIPO', 'Persona sis']); assert.equal(L.soporteMovimiento(h), 'Falla: Monitor → Equipo (computador)');
  assert.equal((await ve('sis', '/avisos')).body.bandeja.n, 1, 'sigue por atender'); assert.equal(await avisos(), 0, 'a la persona no le suena');
  assert.equal((await ve('ase')).body.tickets[0].novedad, false);
  assert.equal((await cambia('adm', id, { version: 1, problema: 'INTERNET' })).status, 409, 'alguien lo cambió antes');
  for (const x of ['CELULAR', 'CORREO_CLAVES', '']) assert.equal((await cambia('sis', id, { version: 2, problema: x })).status, 400, x);
  assert.equal((await cambia('sis', id, { version: 2, problema: 'EQUIPO' })).status, 400, 'nada que cambiar');
  // Junto con lo demás, en un solo guardado; lo que sí le importa le llega.
  const j = await cambia('sis', id, { version: 2, problema: 'INTERNET', responsable: 'YO' });
  assert.deepEqual([j.body.ticket.problema, j.body.ticket.estado, j.body.ticket.responsable], ['INTERNET', 'EN_PROCESO', 'Persona sis']); assert.equal(await avisos(), 1);
});

test('la bandeja se filtra por falla, también junto con el estado', async () => {
  limpia();
  const a = await guardado('2026-12-30T15:00:00.000Z', 'OFFICE'), b = await guardado('2026-12-30T16:00:00.000Z', 'OFFICE', 'RESUELTO'); await guardado('2026-12-30T17:00:00.000Z', 'CLAVE');
  const ids = async (q) => (await ve('sis', q)).body.tickets.map((t) => t.id);
  assert.deepEqual(await ids('?problema=OFFICE'), [a]); assert.deepEqual(await ids('?problema=OFFICE&estado=TODOS'), [a, b]); assert.deepEqual(await ids('?problema=OFFICE&estado=RESUELTO'), [b]);
  assert.equal((await ve('sis', '?problema=OTRA')).status, 400);
});

test('el tablero es solo para Sistemas y el administrador, y no trae textos ni nombres', async () => {
  limpia(); await pide('ase');
  for (const u of Object.keys(EMPLEADOS).concat('maestro', 'cli')) {
    const r = await ve(u, '/tablero'), si = ['sis', 'adm', 'maestro'].includes(u);
    assert.equal(r.status, si ? 200 : 403, u); assert.equal('filas' in r.body, si, u);
  }
  assert.equal((await request(app).get(R + '/tablero')).status, 401);
  const r = (await ve('sis', '/tablero')).body;
  assert.deepEqual(Object.keys(r).sort(), ['actual', 'filas']); assert.deepEqual(r.filas.map((f) => Object.keys(f).sort().join()), ['mes,pedidos,pendientes,problema']);
  assert.ok(!/privado|Persona/.test(JSON.stringify(r)));
});

test('cada pedido cuenta en su mes, en hora de Colombia; resuelto es Resuelto o Cerrado; solo los últimos 12 meses', async () => {
  limpia();
  // El 31 de diciembre a las 23:59:59 de Colombia ya es 1 de enero en Londres.
  await guardado('2027-01-01T04:59:59.999Z', 'MONITOR'); await guardado('2027-01-01T05:00:00.000Z', 'MONITOR');
  await guardado('2026-12-01T05:00:00.000Z', 'OFFICE', 'RESUELTO'); await guardado('2026-12-01T04:59:59.999Z', 'OFFICE', 'CERRADO');
  await guardado('2026-12-15T15:00:00.000Z', 'MONITOR', 'ESPERANDO'); const x = await guardado('2026-12-16T15:00:00.000Z', 'MONITOR', 'EN_PROCESO');
  await guardado('2026-02-01T05:00:00.000Z', 'CLAVE'); await guardado('2026-02-01T04:59:59.999Z', 'CLAVE'); // el primero de la ventana, y uno que ya quedó por fuera
  const t = (ahora) => { const r = S.tablero(db, ahora); return [r.actual, r.filas.map((f) => [f.mes, f.problema, f.pedidos, f.pendientes].join(' '))]; };
  assert.deepEqual(t('2027-01-04T15:00:00.000Z'), ['2027-01', ['2026-02 CLAVE 1 1', '2026-11 OFFICE 1 0', '2026-12 MONITOR 3 3', '2026-12 OFFICE 1 0', '2027-01 MONITOR 1 1']]);
  assert.deepEqual(t('2027-01-01T04:00:00.000Z')[0], '2026-12', 'el 31 a las 11 de la noche todavía es diciembre');
  // Se resuelve, se reabre y se borra: el tablero dice lo de hoy.
  const dic = () => t('2027-01-04T15:00:00.000Z')[1][2];
  await cambia('sis', x, { version: 1, estado: 'RESUELTO' }); assert.equal(dic(), '2026-12 MONITOR 3 2');
  await request(app).post(R + '/' + x + '/reabrir').set(H('ase')).send({ texto: 'Sigue igual' }); assert.equal(dic(), '2026-12 MONITOR 3 3');
  assert.equal((await request(app).delete('/api/tickets/' + x).set(H('adm'))).status, 200); assert.equal(dic(), '2026-12 MONITOR 2 2');
});

const FILAS = [{ mes: '2026-11', problema: 'MONITOR', pedidos: 2, pendientes: 0 }, { mes: '2027-01', problema: 'MONITOR', pedidos: 1, pendientes: 1 }, { mes: '2027-01', problema: 'CLAVE', pedidos: 3, pendientes: 1 }, { mes: '2027-01', problema: 'OFFICE', pedidos: 3, pendientes: 2 }];
test('las tarjetas, las columnas y las fallas cuadran entre sí, y no se salta ningún mes', () => {
  assert.deepEqual(L.soporteMeses(FILAS, '2027-02'), ['2026-11', '2026-12', '2027-01', '2027-02']); assert.deepEqual(L.soporteMeses([], '2027-02'), ['2027-02']);
  const todo = L.soporteResumen(FILAS, ''), porMes = L.soporteMeses(FILAS, '2027-02').map((m) => L.soporteResumen(FILAS, m));
  assert.deepEqual(todo, { pedidos: 9, resueltos: 5, pendientes: 4, fallas: [{ falla: 'Contraseña', n: 3 }, { falla: 'Monitor', n: 3 }, { falla: 'Office o su licencia', n: 3 }] }, 'con empate, por orden alfabético');
  for (const k of ['pedidos', 'resueltos', 'pendientes']) assert.equal(porMes.reduce((a, r) => a + r[k], 0), todo[k], k);
  for (const r of porMes.concat(todo)) { assert.equal(r.resueltos + r.pendientes, r.pedidos); assert.equal(r.fallas.reduce((a, f) => a + f.n, 0), r.pedidos); }
  assert.deepEqual([L.soporteMesLbl('2026-12'), L.soporteMesLbl('2027-01', true)], ['Diciembre 2026', 'ene']);
});

test('lo que se ve: cifras, columnas con su texto, fallas de mayor a menor y la tabla; nada sale como HTML', () => {
  const texto = (h) => h.replace(/<[^>]*>/g, ' ').replace(/&nbsp;|\s+/g, ' ').trim(), h = L.soporteTableroHtml(FILAS, '2027-02', ''), ene = L.soporteTableroHtml(FILAS, '2027-02', '2027-01'), dic = L.soporteTableroHtml(FILAS, '2027-02', '2026-12');
  assert.match(texto(h), /^Pedidos 9 Resueltos 5 Pendientes 4 Pedidos por mes/); assert.match(texto(ene), /^Pedidos 7 Resueltos 3 Pendientes 4 .*Fallas más comunes · Enero 2027 Contraseña 3 43 % Office o su licencia 3 43 % Monitor 1 14 %/);
  assert.match(h, /aria-label="Noviembre 2026: 2 pedidos, 2 resueltos y 0 pendientes"/); assert.match(h, /aria-label="Enero 2027: 7 pedidos, 3 resueltos y 4 pendientes"/);
  assert.match(texto(dic), /Pedidos 0 Resueltos 0 Pendientes 0 .*Ese mes no hubo pedidos\./); assert.equal((h.match(/aria-pressed="true"/g) || []).length, 0); assert.match(ene, /data-tks-mes="2027-01" aria-pressed="true"/);
  // Alto de cada parte contra el mes con más pedidos (7); la parte en cero no se dibuja.
  assert.deepEqual([...h.matchAll(/data-tks-alto="([\d.]+)"/g)].map((m) => m[1]), ['28.57', '57.14', '42.86']); assert.deepEqual([...h.matchAll(/data-tks-ancho="([\d.]+)"/g)].map((m) => m[1]), ['100.00', '100.00', '100.00']);
  assert.match(texto(h.slice(h.indexOf('<table'))), /^Mes Pedidos Resueltos Pendientes Febrero 2027 0 0 0 Enero 2027 7 3 4 Diciembre 2026 0 0 0 Noviembre 2026 2 2 0$/);
  for (const f of [[], null, undefined]) assert.match(L.soporteTableroHtml(f, '2027-02', ''), /Todavía no hay pedidos/);
  const malo = L.soporteTableroHtml([{ mes: '2027-01', problema: '<img src=x onerror=alert(1)>', pedidos: 1, pendientes: 0 }], '2027-01', ''); assert.ok(!malo.includes('<img') && malo.includes('&lt;img'));
});

// La página de verdad (los elementos del index.html), con un servidor de mentira.
function pagina(contesta) {
  const nodos = {}, pedidos = [], nodo = (id) => { const c = new Set(), o = {}; return { id, value: '', textContent: '', innerHTML: '', dataset: {}, files: [], style: {}, offsetParent: {}, _o: o, querySelectorAll: () => [], querySelector: () => null,
    classList: { add: (x) => c.add(x), remove: (x) => c.delete(x), contains: (x) => c.has(x), toggle: (x, si) => (si ? c.add(x) : c.delete(x)) }, addEventListener: (t, f) => { o[t] = f; }, focus() { this.conFoco = true; }, reset() {}, removeAttribute() {}, appendChild() {} }; };
  for (const [, id] of INDEX.matchAll(/id="((?:tks-|tk-|modal-tickets)[\w-]*)"/g)) nodos[id] = nodo(id);
  const ctx = vm.createContext({ console, encodeURIComponent, _tk: { tab: 'soporte' }, API_BASE: '/api', apiHeaders: () => ({}), document: { getElementById: (id) => nodos[id] || null, querySelector: () => null, createElement: () => nodo('x'), body: nodo('body') }, setTimeout: () => 0, clearTimeout: () => {},
    apiRequest: async (m, r, b) => { pedidos.push(m + ' ' + r + (b ? ' ' + JSON.stringify(b) : '')); const x = contesta(m, r, b); if (x instanceof Error) throw x; return x; }, withButtonLoading: async (b, t, f) => f(), showToast: () => {}, _tkError: (t) => { ctx.error = t; }, notifRegistrar: () => {}, notifRecibir: () => {} });
  vm.runInContext(['js/tickets-logic.js', 'js/tickets-soporte-logic.js', 'js/tickets-soporte.js'].map((f) => fs.readFileSync(path.join(PUB, f), 'utf8')).join('\n;\n'), ctx);
  return { ctx, pedidos, e: (id) => nodos['tks-' + id], oculto: (id) => nodos['tks-' + id].classList.contains('hidden') };
}
const tick = () => new Promise((r) => setImmediate(r));

test('en pantalla: el botón es solo de quien atiende; elegir un mes no pregunta otra vez; al salir no queda nada', async () => {
  const p = pagina((m, r) => (r === '/tickets/soporte/tablero' ? { actual: '2027-02', filas: FILAS } : { tickets: [], atiende: false }));
  p.ctx.soporteAlEntrar({ soporte: true, avisos: { mios: { n: 0, ultimo: 0, abiertos: 0 } } }); p.ctx.soporteMostrar(); await tick(); assert.deepEqual([p.oculto('ver-tablero'), p.oculto('filtros')], [true, true]);
  p.ctx.soporteAlEntrar({ soporte: true, atiende: true, avisos: { mios: { n: 0, ultimo: 0, abiertos: 0 } } }); p.ctx.soporteMostrar(); await tick(); assert.deepEqual([p.oculto('ver-tablero'), p.oculto('filtros')], [false, false]);
  p.e('f-problema').value = 'CLAVE'; p.e('f-problema')._o.change(); await tick(); assert.match(p.pedidos.pop(), /problema=CLAVE/);
  p.pedidos.length = 0; await p.ctx.soporteTablero(); assert.deepEqual(p.pedidos, ['GET /tickets/soporte/tablero']);
  assert.deepEqual(['lista', 'tablero', 'form', 'detalle'].map((v) => p.oculto('v-' + v)), [true, false, true, true]); assert.match(p.e('t-mes').innerHTML, /^<option value="">Todos<\/option><option value="2027-02">Febrero 2027/); assert.match(p.e('tablero').innerHTML, /<dd>9<\/dd>/);
  p.e('t-mes').value = '2027-01'; p.e('t-mes')._o.change(); assert.match(p.e('tablero').innerHTML, /<dd>7<\/dd>/);
  const pulsa = (mes) => p.e('tablero')._o.click({ target: { closest: () => ({ dataset: { tksMes: mes } }) } }); pulsa('2026-11'); assert.deepEqual([p.e('t-mes').value, /<dd>2<\/dd>/.test(p.e('tablero').innerHTML)], ['2026-11', true]); pulsa('2026-11'); assert.equal(p.e('t-mes').value, '', 'otra vez, vuelve a todos');
  assert.equal(p.pedidos.length, 1, 'todo salió de la misma consulta');
  p.ctx.soporteAlSalir(); assert.deepEqual([p.e('tablero').textContent, p.ctx._tks.tablero], ['', null]);
  const mal = pagina(() => new Error('No se pudo conectar')); await mal.ctx.soporteTablero(); assert.deepEqual([mal.ctx.error, mal.e('tablero').innerHTML], ['No se pudo conectar', '']);
});

test('en pantalla: la falla se guarda solo si cambió, y un pedido con una de antes la conserva', async () => {
  const T = (x) => ({ ticket: { id: 7, problema: 'MONITOR', puede: 'SI', varios: false, prioridad: 'NORMAL', estado: 'NUEVO', descripcion: 'x', para: 'Persona ase', creo: 'Persona ase', suyo: false, foto: false, version: 3, createdAt: '2026-12-31T15:00:00.000Z', ...x }, comentarios: [], atiende: true, responsables: [], historial: [] });
  const p = pagina(() => T()); p.ctx._tks.atiende = true;
  const abre = (x) => { p.ctx._tksPintar(T(x)); p.e('g-estado').value = 'NUEVO'; p.e('g-prioridad').value = 'NORMAL'; p.e('g-problema').value = (x && x.problema) || 'MONITOR'; };
  abre(); p.ctx.error = ''; p.ctx.soporteGuardar(); assert.equal(p.ctx.error, 'No has cambiado nada');
  p.e('g-problema').value = 'EQUIPO'; await p.ctx.soporteGuardar(); assert.equal(p.pedidos[0], 'PUT /tickets/soporte/7 {"version":3,"problema":"EQUIPO"}');
  abre(); assert.ok(!p.e('g-problema').innerHTML.includes('Correo o claves')); abre({ problema: 'CORREO_CLAVES' }); assert.match(p.e('g-problema').innerHTML, /<option value="CORREO_CLAVES" selected>Correo o claves/);
  for (const id of ['tks-f-problema', 'tks-g-problema', 'tks-t-mes']) assert.match(INDEX, new RegExp('<label for="' + id + '"'), id);
});
