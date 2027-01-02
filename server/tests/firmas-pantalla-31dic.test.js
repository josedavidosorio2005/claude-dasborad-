// firmas-pantalla-31dic.test.js — 31/12/2026 (docs/pendientes.md, punto 68): las dos pantallas de la firma, con una página simulada. Datos INVENTADOS.
//  - la persona: el aviso, el código QR, leer, firmar y decir que no está de acuerdo. Lo dibujado no se guarda en el navegador y no se pierde sin internet;
//  - Sistemas: «Pedir firma en SinCo» al generar el acta, la ventana con el código y las actas ya firmadas, solo para leer.
'use strict';
const { test, before, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const bcrypt = require('bcryptjs');
const { request, app, db, tokenFor, MASTER_PASSWORD } = require('./helpers');
const { espera, abrir } = require('./inventario-pantalla.js');
const { qrMatriz, qrSvg } = require('../../public/js/qr.js');
const L = require('../../public/js/firmas-logic.js');

const RAIZ = path.join(__dirname, '..', '..'), leer = (r) => fs.readFileSync(path.join(RAIZ, r), 'utf8');
const ID = 'A1b2C3d4E5f6G7h8I9j0_-', OTRO = 'Z1b2C3d4E5f6G7h8I9j0_-', FIRMA = [[20, 60, 70, 20, 120, 70, 180, 30]];

// ── Las reglas ──
test('al girar el celular la firma se corre para verse entera, y solo se achica si no cabe', () => {
  assert.equal(L.firmaEncajar(FIRMA, 340, 150), FIRMA, 'si cabe, no se toca');
  assert.deepEqual(L.firmaEncajar([[300, 60, 400, 100]], 340, 150), [[236, 60, 336, 100]], 'se corre, del mismo tamaño');
  const g = [[0, 0, 600, 300], [10, 290]], r = L.firmaEncajar(g, 340, 150), k = (r[0][2] - r[0][0]) / 600;
  assert.ok(k < 1 && Math.abs((r[0][3] - r[0][1]) / 300 - k) < 0.01, 'se achica sin deformarse'); assert.equal(r.length, 2); for (const t of r) t.forEach((v, i) => assert.ok(v >= 0 && v <= (i % 2 ? 150 : 340)));
  assert.deepEqual(L.firmaEncajar([], 340, 150), []); assert.equal(L.firmaEncajar(FIRMA, 0, 0), FIRMA, 'con la ventana cerrada no se toca');
});
test('el código QR solo trae el número del pedido, y se quita de la dirección sin tocar lo demás', () => {
  assert.deepEqual(L.firmaDelEnlace('?firma=' + ID), { id: ID, resto: '' }); assert.deepEqual(L.firmaDelEnlace('?a=1&firma=' + ID + '&b=2'), { id: ID, resto: '?a=1&b=2' }); assert.deepEqual(L.firmaDelEnlace(''), { id: '', resto: '' });
  for (const malo of ['corto', '../usuarios', ID + 'x', '<img>']) assert.deepEqual(L.firmaDelEnlace('?firma=' + encodeURIComponent(malo)), { id: '', resto: '' }, malo);
  assert.deepEqual([L.firmasTexto(1), L.firmasTexto(3), L.firmasTextoNo(1), L.firmasTextoNo(2)], ['1 acta por firmar', '3 actas por firmar', '1 acta que no quisieron firmar', '2 actas que no quisieron firmar'], 'solo cantidades');
});
// Estas cuatro huellas son de códigos que leyó un lector de verdad (jsQR, 31/12/2026: esos y todos los largos de 1 a 213). Si una cambia, hay que volver a leerlos.
test('el código QR es el que leyó un lector de verdad, y dice cuando el texto no cabe', () => {
  const huella = (t) => require('crypto').createHash('sha256').update(qrMatriz(t).map((l) => l.join('')).join('\n')).digest('hex').slice(0, 16);
  for (const [t, version, h] of [['A', 1, 'bc9009ae87ca68f1'], ['https://sinco.inconexion.com.co/?firma=AbCdEfGhIjKlMnOpQrStUv', 4, 'd0eb05ba7ab0077d'], ['x'.repeat(120), 7, 'b91b7e904d3e58a9'], ['ñ'.repeat(106), 10, '6cbebed2b701a178']]) { assert.equal(qrMatriz(t).length, 17 + 4 * version, t); assert.equal(huella(t), h, t); }
  assert.throws(() => qrMatriz('x'.repeat(214)), /demasiado largo/); assert.match(qrSvg('A', 'a<b"'), /viewBox="0 0 29 29".*aria-label="a&#60;b&#34;"/, 'con su margen blanco, y el título escapado');
});

// ── El servidor: la campana y a quién se le puede pedir ──
const H = (t) => ({ Authorization: 'Bearer ' + t }), ids = {}, tk = {};
const pon = (k, v) => db.prepare('INSERT OR REPLACE INTO inv_estado (seccion, valor, version, actualizadoPor, actualizadoAt) VALUES (?,?,1,?,?)').run(k, JSON.stringify(v), 'prueba', '2026-12-31T00:00:00Z');
const PERSONAS = [{ id: 'a1', cedula: '1000000001', nombre: 'PEREZ PRUEBA ANA' }, { id: 'a2', cedula: '1000000002', nombre: 'Beatriz Gómez Prueba' }, { id: 'a3', cedula: '1000000003', nombre: 'Sin Usuario Todavía' }];
const item = { key: 'portatil:p1:equipo', elem: 'Portátil', codigo: '10001', desc: 'MARCA MODELO', serial: 'SER1', eqCode: '10001', comp: 'equipo', dir: '' };
const acta = (id, n, persona, mas) => ({ id, numero: 'ACT-2026-000' + n, tipo: 'entrega', fecha: '2026-12-31', agenteId: persona, nombre: PERSONAS.find((p) => p.id === persona)?.nombre || '', cedula: PERSONAS.find((p) => p.id === persona)?.cedula || '', operacion: 'MOBILIZE', sede: 'Jericó', entrega: 'Técnico Inventado', obs: '', motivo: '', items: [item], creada: '2026-12-31T08:00', generada: true, firmada: null, ...mas });
const ACTAS = () => [acta('ac1', 1, 'a1'), acta('ac2', 2, 'a2', { tipo: 'cambio' }), acta('ac3', 3, 'a3'), acta('ac5', 5, '', { tipo: 'reparacion' })];
before(async () => {
  for (const [u, n, r] of [['ana', 'Ana Pérez Prueba', 'ASESOR'], ['bea', 'Beatriz Gómez Prueba', 'CALIDAD'], ['sis', 'Simón Inventado Paz', 'SISTEMAS'], ['adm', 'Ada Inventada Admin', 'ADMIN'], ['cli', 'Cliente Inventado', 'CLIENTES_DASH'], ['ger', 'Germán Inventado', 'GERENCIA'], ['gh', 'Gloria Inventada', 'GESTION_HUMANA']]) {
    ids[u] = Number(db.prepare('INSERT INTO users (nombre, user, rol, active, password_hash, perms, createdAt, debe_cambiar_password, asesorCampana) VALUES (?,?,?,1,?,?,?,0,?)').run(n, 'fp_' + u, r, bcrypt.hashSync('Clave#2026x', 4), '{}', new Date().toISOString(), r === 'ASESOR' ? 'MOBILIZE' : null).lastInsertRowid);
    tk[u] = await tokenFor('fp_' + u, 'Clave#2026x');
  }
  tk.maestro = await tokenFor('admin', MASTER_PASSWORD);
});
beforeEach(async () => {
  db.exec("DELETE FROM firmas_pedidos; DELETE FROM inv_enlaces; DELETE FROM inv_estado; DELETE FROM historial WHERE accion LIKE 'INVENTARIO_%'"); pon('agentes', PERSONAS); pon('actas', ACTAS());
  for (const [p, u] of [['a1', 'ana'], ['a2', 'bea']]) await request(app).put('/api/inv/enlaces/' + p).set(H(tk.sis)).send({ cuentaId: ids[u] }).expect(201);
});
const pide = async (id) => (await request(app).post('/api/inv/actas/' + id + '/firma').set(H(tk.sis)).send({}).expect(201)).body.firmas[id].id;
const avisos = async (u) => (await request(app).get('/api/firmas/avisos').set(H(tk[u])).expect(200)).body;
const noFirma = (u, id) => request(app).post('/api/firmas/' + id + '/desacuerdo').set(H(tk[u])).send({ motivo: 'Es otro' }).expect(200);

test('la campana: cada quien cuenta lo suyo; lo que alguien no quiso firmar, solo Sistemas y el administrador; un cliente, nada', async () => {
  assert.deepEqual(await avisos('ana'), { mias: { n: 0, ultimo: 0 }, firmadas: 0 });
  const id = await pide('ac1'), a = await avisos('ana'); assert.equal(a.mias.n, 1); assert.ok(Math.abs(a.mias.ultimo - Date.now()) < 60000, 'un número que crece'); assert.deepEqual((await avisos('bea')).mias.n, 0);
  assert.ok(!/ACT-|PEREZ|Portátil/i.test(JSON.stringify(a)), 'solo cantidades');
  await noFirma('ana', id); assert.equal((await avisos('ana')).mias.n, 0);
  for (const u of ['sis', 'adm', 'maestro']) assert.equal((await avisos(u)).sinAcuerdo.n, 1, u); for (const u of ['ana', 'bea', 'ger', 'gh']) assert.ok(!('sinAcuerdo' in await avisos(u)), u);
  assert.equal((await request(app).get('/api/firmas/avisos').set(H(tk.cli))).status, 403); assert.equal((await request(app).get('/api/firmas/avisos')).status, 401);
});
test('un desacuerdo deja de contar cuando se corrige el acta, se vuelve a pedir, se firma en papel o se elimina', async () => {
  const casos = { corregida: () => pon('actas', ACTAS().map((a) => (a.id === 'ac1' ? { ...a, obs: 'con cargador' } : a))), 'pedida otra vez': () => pide('ac1'), 'en papel': () => pon('actas', ACTAS().map((a) => (a.id === 'ac1' ? { ...a, firmada: { fileId: 'f' } } : a))), eliminada: () => pon('actas', ACTAS().slice(1)) };
  for (const [caso, hace] of Object.entries(casos)) { db.exec('DELETE FROM firmas_pedidos'); pon('actas', ACTAS()); await noFirma('ana', await pide('ac1')); assert.equal((await avisos('sis')).sinAcuerdo.n, 1, caso); await hace(); assert.equal((await avisos('sis')).sinAcuerdo.n, 0, caso); }
});
test('a Sistemas se le dice qué personas tienen su usuario confirmado, para ofrecer la firma solo a ellas', async () => {
  const pueden = async () => (await request(app).get('/api/inv/firmas').set(H(tk.sis)).expect(200)).body.pueden.sort();
  assert.deepEqual(await pueden(), ['a1', 'a2']); await request(app).post('/api/inv/enlaces/a1/quitar').set(H(tk.sis)).send({ motivo: 'era de otra' }).expect(200); assert.deepEqual(await pueden(), ['a2']);
  db.prepare('UPDATE users SET active = 0 WHERE id = ?').run(ids.bea); assert.deepEqual(await pueden(), [], 'una cuenta inactiva no firma'); db.prepare('UPDATE users SET active = 1 WHERE id = ?').run(ids.bea);
  assert.deepEqual((await request(app).post('/api/inv/actas/ac2/firma').set(H(tk.sis)).send({}).expect(201)).body.pueden, ['a2'], 'también al pedirla');
});

// ── La pantalla de quien firma ── firmas.js de verdad, con una página simulada. Guardar algo en el navegador rompe la prueba.
const DOC = (mas) => ({ id: ID, modulo: 'inventario', titulo: 'Acta de entrega ACT-2026-0001', pedidoPor: 'Simón Inventado (@sis)', pedidoAt: '2026-12-31T13:00:00.000Z', estado: 'pendiente', motivo: '', cerradoAt: null, documento: { datos: [['Nombre', 'PEREZ PRUEBA ANA']], secciones: [{ titulo: 'Elementos que recibes', filas: [{ titulo: 'Portátil · 10001', detalle: '<img src=x onerror=alert(1)>' }] }], observaciones: 'Con cargador', texto: 'Declara recibir', casilla: 'Leí y recibí estos elementos' }, ...mas });
function persona(red, op = {}) {
  const N = {}, pide = [], avisa = [], suena = [], rutas = [];
  const nodo = (id) => {
    const cl = new Set(/error|estado|copia|form$|firmadas-caja|v-doc|v-no|login/.test(id || '') ? ['hidden'] : []), oye = {}; let txt = '', hijos = [];
    const n = { id, oye, value: '', checked: false, disabled: false, type: '', scrollTop: 0, attrs: {}, clientWidth: 340, clientHeight: 150, width: 0, height: 0, style: {},
      classList: { add: (x) => cl.add(x), remove: (x) => cl.delete(x), contains: (x) => cl.has(x), toggle: (x, si) => { if (si === undefined ? !cl.has(x) : si) cl.add(x); else cl.delete(x); } },
      get textContent() { return hijos.length ? hijos.map((h) => h.textContent).join(' ') : txt; }, set textContent(v) { txt = String(v); hijos = []; }, get hijos() { return hijos; },
      appendChild(h) { hijos.push(h); return h; }, setAttribute(k, v) { n.attrs[k] = v; }, addEventListener(t, f) { (oye[t] = oye[t] || []).push(f); }, focus() {}, setPointerCapture() {}, remove() {}, click() { (oye.click || []).forEach((f) => f()); },
      getBoundingClientRect: () => ({ left: 0, top: 0, width: 340, height: 150 }), getContext: () => new Proxy({}, { get: (_, k) => (k in _ ? _[k] : () => {}), set: (o, k, v) => { o[k] = v; return true; } }) };
    return n;
  };
  const el = (id) => (N[id] = N[id] || nodo(id)), menus = [nodo('menu')]; menus[0].classList.add('hidden');
  const prohibido = new Proxy({}, { get() { throw new Error('guarda en el navegador'); } });
  const ctx = vm.createContext({ console, URLSearchParams, Uint8Array, Blob, URL, atob, setTimeout: (f, ms) => (op.tope && ms === 45000 ? setTimeout(f, 5) : 0), clearTimeout, crypto: require('crypto').webcrypto, localStorage: prohibido, sessionStorage: prohibido,
    document: { getElementById: el, querySelector: (s) => el(s), querySelectorAll: (s) => (s === '.fir-menu' ? menus : []), createElement: () => nodo(), body: nodo('body') }, addEventListener() {},
    location: { search: op.search || '', pathname: '/', hash: '' }, history: { state: null, replaceState: (_, __, u) => rutas.push(u) }, currentUser: op.usuario || { id: 7, rol: 'ASESOR' }, verComoActivo: () => !!op.verComo,
    apiRequest: (m, r, c) => { pide.push(m + ' ' + r); return red(m, r, c, pide); }, openModal: (id) => el(id).classList.add('show'), closeModal: (id) => el(id).classList.remove('show'), showToast: (t) => avisa.push(t), ticketsFecha: (x) => 'fecha ' + String(x).slice(0, 10),
    withButtonLoading: async (b, t, f) => f(), notifRegistrar() {}, notifRecibir: (k, d) => suena.push([k, d.n, d.callada]), inventarioSistemasAbrir() {} });
  ctx.window = ctx; vm.runInContext(leer('public/js/firmas-logic.js') + '\n' + leer('public/js/firmas.js'), ctx);
  const e = (id) => el('fir-' + id), ve = (id) => !e(id).classList.contains('hidden'), dedo = (tipo, x, y, mas) => e('lienzo').oye['pointer' + tipo].forEach((f) => f({ pointerId: 1, pointerType: 'touch', button: 0, clientX: x, clientY: y, preventDefault() {}, ...mas }));
  return { ctx, pide, avisa, suena, rutas, menus, el, e, ve, dedo, dibuja: () => { dedo('down', 20, 60); for (const [x, y] of [[70, 20], [120, 70], [180, 30]]) dedo('move', x, y); dedo('up', 180, 30); }, manda: (f = 'form') => Promise.all(e(f).oye.submit.map((g) => g({ preventDefault() {} }))), trazos: () => JSON.parse(vm.runInContext('JSON.stringify(_fir.trazos)', ctx)) };
}
const RED = (mas = {}) => async (m, r) => { if (mas[m + ' ' + r]) return mas[m + ' ' + r](); if (r === '/firmas/avisos') return { mias: { n: 1, ultimo: 5 }, firmadas: 0 }; if (r === '/firmas') return { firmas: [DOC()], firmadas: [] }; if (r === '/firmas/' + ID) return DOC(); throw Object.assign(new Error('No tienes ese documento por firmar'), { status: 404 }); };
const abierta = async (red, op) => { const p = persona(red, op); p.ctx.firmasAbrir(ID); await espera(); return p; };

test('persona: con el código QR se quita el número de la dirección, se pide iniciar sesión y después abre esa acta, completa', async () => {
  const p = persona(RED(), { search: '?ver=1&firma=' + ID }); assert.deepEqual(p.rutas, ['/?ver=1']); assert.ok(!p.el('login-firma').classList.contains('hidden')); assert.deepEqual(p.pide, [], 'sin sesión no pregunta nada');
  p.ctx.firmasAlEntrar(); await espera(); assert.deepEqual(p.pide, ['GET /firmas/avisos', 'GET /firmas/' + ID]); assert.ok(p.ve('v-doc') && p.ve('form') && !p.ve('v-lista'));
  for (const x of ['PEREZ PRUEBA ANA', 'Portátil · 10001', '<img src=x onerror=alert(1)>', 'Con cargador', 'Declara recibir']) assert.ok(p.e('doc').textContent.includes(x), x);
  assert.equal(p.e('casilla').textContent, 'Leí y recibí estos elementos'); assert.deepEqual(p.suena[0], ['firmas', 1, true]); assert.ok(!p.menus[0].classList.contains('hidden'));
  p.ctx.firmasAlSalir(); p.ctx.firmasAlEntrar(); await espera(); assert.equal(p.pide.filter((x) => x.endsWith(ID)).length, 1, 'el código sirve una vez: a la siguiente persona no le abre nada'); assert.equal(p.e('doc').textContent, '');
  const otra = persona(RED(), { search: '?firma=' + OTRO }); otra.ctx.firmasAlEntrar(); await espera(); assert.match(otra.e('error').textContent, /no es tuya/); assert.ok(otra.ve('v-lista') && !otra.ve('v-doc'));
});
test('persona: sin leer, en blanco o con un punto no firma; el doble clic manda una sola vez', async () => {
  let listo; const p = await abierta(RED({ ['POST /firmas/' + ID + '/firmar']: () => new Promise((si) => { listo = () => si({ firmas: [], firmadas: [{ id: ID, titulo: 'x', cerradoAt: '2026-12-31T14:00:00.000Z' }] }); }) })), posts = () => p.pide.filter((x) => x.startsWith('POST')).length;
  await p.manda(); assert.match(p.e('form-error').textContent, /Marca primero «Leí y recibí/); p.e('leido').checked = true; p.e('leido').oye.change.forEach((f) => f()); assert.ok(!p.ve('form-error')); await p.manda(); assert.match(p.e('form-error').textContent, /Falta tu firma/); p.dedo('down', 50, 50); p.dedo('up', 50, 50); await p.manda(); assert.match(p.e('form-error').textContent, /solo un punto/); assert.equal(posts(), 0);
  p.ctx.firmasBorrar(); assert.deepEqual(p.trazos(), []); p.dibuja(); assert.deepEqual(p.trazos(), FIRMA); const uno = p.manda(); p.manda(); await espera(); assert.equal(posts(), 1); assert.ok(p.e('firmar').disabled); p.ctx.firmasBorrar(); assert.deepEqual(p.trazos(), FIRMA, 'mientras se guarda no se borra');
  listo(); await uno; assert.ok(!p.ve('form') && p.ve('copia')); assert.match(p.e('estado').textContent, /^La firmaste el fecha 2026-12-31, y quedó guardada en SinCo\.$/); assert.deepEqual(p.trazos(), [], 'ya guardada, no queda en la página'); assert.deepEqual(p.suena.at(-1), ['firmas', 0, true]);
});
test('persona: si se corta el internet o el servidor no contesta, la firma sigue y se manda la misma; si el acta cambió, lo dice', async () => {
  const cuerpos = []; let r = 'corte'; const red = RED(), falla = async (m, ruta, c) => { if (m !== 'POST') return red(m, ruta); cuerpos.push(c); if (r === 'corte') throw new Error('Failed to fetch'); if (r === 'nada') return new Promise(() => {}); if (r === 'cambio') throw Object.assign(new Error('Este documento cambió'), { status: 409 }); return { firmas: [], firmadas: [] }; };
  const p = await abierta(falla, { tope: true }); p.e('leido').checked = true; p.dibuja(); await p.manda(); assert.match(p.e('form-error').textContent, /Se cortó la conexión\. Tu firma no se perdió/); assert.deepEqual(p.trazos(), FIRMA); assert.ok(p.e('leido').checked && !p.e('firmar').disabled);
  r = 'nada'; await p.manda(); assert.match(p.e('form-error').textContent, /Se cortó la conexión/, 'sin respuesta también cuenta'); r = 'bien'; await p.manda(); assert.ok(!p.ve('form'));
  assert.equal(cuerpos.length, 3); assert.equal(new Set(cuerpos.map((c) => c.intento)).size, 1, 'el mismo intento: el servidor no firma dos veces'); assert.match(cuerpos[0].intento, /^[0-9a-f]{32}$/); assert.deepEqual(Object.keys(cuerpos[0]).sort(), ['intento', 'leido', 'trazos']);
  r = 'cambio'; let n = 0; const q = persona(async (m, ruta, c) => (m === 'GET' && ruta === '/firmas/' + ID && n++ ? DOC({ estado: 'anulada', motivo: 'Este documento cambió o se anuló', documento: null }) : falla(m, ruta, c))); q.ctx.firmasAbrir(ID); await espera(); q.e('leido').checked = true; q.dibuja(); await q.manda(); await espera(); assert.ok(!q.ve('form')); assert.match(q.e('estado').textContent, /cambió o se anuló/); assert.equal(q.e('doc').textContent, '');
});
test('persona: con lápiz, la mano apoyada no dibuja; lo que se sale queda en el borde', async () => {
  const p = await abierta(RED()); p.dedo('down', 200, 140); p.dedo('move', 210, 145); p.dedo('down', 20, 60, { pointerId: 2, pointerType: 'pen' }); p.dedo('move', 400, -30, { pointerId: 2, pointerType: 'pen' }); p.dedo('move', 215, 146); p.dedo('up', 400, -30, { pointerId: 2 }); p.dedo('down', 220, 140, { pointerId: 3 });
  assert.deepEqual(p.trazos(), [[20, 60, 340, 0]]); const m = await abierta(RED()); m.dedo('down', 20, 60, { pointerType: 'mouse', button: 2 }); assert.deepEqual(m.trazos(), [], 'el botón derecho no dibuja');
});
test('persona: «No estoy de acuerdo» pide el motivo y, si se corta el internet, no lo pierde', async () => {
  let r = 'corte'; const p = await abierta(RED({ ['POST /firmas/' + ID + '/desacuerdo']: async () => { if (r === 'corte') throw new Error('Failed to fetch'); return { firmas: [], firmadas: [] }; } })); p.dibuja(); p.ctx.firmasNoDeAcuerdo(); assert.ok(p.ve('v-no'));
  await p.manda('no-form'); assert.match(p.e('no-error').textContent, /Escribe por qué/); p.e('motivo').value = 'Es otro mouse'; p.e('motivo').oye.input.forEach((f) => f()); assert.ok(!p.ve('no-error'), 'al escribir se quita el aviso'); await p.manda('no-form'); assert.match(p.e('no-error').textContent, /Lo que escribiste sigue aquí/); assert.equal(p.e('motivo').value, 'Es otro mouse'); p.ctx.firmasSeguir(); assert.deepEqual(p.trazos(), FIRMA, 'volver al acta no borra lo dibujado');
  r = 'bien'; p.ctx.firmasNoDeAcuerdo(); await p.manda('no-form'); assert.ok(p.ve('v-lista')); assert.match(p.e('lista').textContent, /No tienes actas por firmar/); assert.deepEqual(p.trazos(), []);
});
test('persona: con «Ver como» se lee y no se firma; un cliente no pregunta nada; al cerrar no queda nada, y una respuesta tardía no abre otra', async () => {
  const v = await abierta(RED(), { verComo: true }); assert.ok(!v.ve('form') && v.ve('v-doc')); assert.match(v.e('estado').textContent, /solo ella puede firmar/); await v.manda(); assert.ok(!v.pide.some((x) => x.startsWith('POST')));
  const c = persona(RED(), { usuario: { id: 9, rol: 'CLIENTES_DASH' } }); c.ctx.firmasAlEntrar(); await espera(); assert.deepEqual(c.pide, []); assert.ok(c.menus[0].classList.contains('hidden'));
  const p = await abierta(RED()); p.dibuja(); p.e('leido').checked = true; p.ctx.firmasCerrar(); assert.deepEqual([p.trazos(), p.e('leido').checked, p.e('doc').textContent, vm.runInContext('_fir.doc', p.ctx)], [[], false, '', null]);
  let llega; const t = persona(RED({ ['GET /firmas/' + ID]: () => new Promise((si) => { llega = () => si(DOC()); }) })); t.ctx.firmasAbrir(ID); await espera(); t.ctx.firmasVolver(); await espera(); llega(); await espera(); assert.ok(t.ve('v-lista') && !t.ve('v-doc'), 'ya se había ido a la lista');
});
test('la campana de una fuente «callada» no sale hasta que llega algo, y lo primero que llega sí suena', () => {
  const mem = new Map(), ctx = vm.createContext({ console, setTimeout, clearTimeout, localStorage: { getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, v), removeItem: (k) => mem.delete(k) }, navigator: {}, authToken: 'x', currentUser: { id: 7 }, verComoActivo: () => false, tocados: [], Audio: class { play() { ctx.tocados.push(1); return Promise.resolve(); } pause() {} } });
  vm.runInContext(leer('public/js/notificaciones-logic.js') + '\n' + leer('public/js/notificaciones.js'), ctx); const sale = () => vm.runInContext('Object.values(_notif.fuentes).some((f) => f.sale)', ctx);
  ctx.notifRegistrar('firmas', { texto: L.firmasTexto, abrir() {} });
  return ctx.notifRecibir('firmas', { n: 0, ultimo: 0, callada: true }).then(() => { assert.equal(sale(), false); return ctx.notifRecibir('firmas', { n: 1, ultimo: 50, callada: true }); }).then((s) => { assert.equal(s, true, 'suena la primera'); assert.equal(sale(), true); return ctx.notifRecibir('firmas', { n: 0, ultimo: 50, callada: true }); }).then(() => { assert.equal(sale(), true, 'ya firmada, la campana sigue ahí'); assert.equal(ctx.tocados.length, 1); });
});

test('la campana: si su ventana se sale por la izquierda (celular acostado), se corre lo justo; si cabe, no se mueve', () => {
  const ctx = vm.createContext({}); vm.runInContext(leer('public/js/notificaciones-logic.js') + '\n' + leer('public/js/notificaciones.js'), ctx);
  const corre = (derecha) => { let v; ctx._notifUbicar({ offsetWidth: 384, parentNode: { getBoundingClientRect: () => ({ right: derecha }) }, style: { setProperty: (k, x) => { v = [k, x]; } } }); return v; };
  assert.deepEqual([corre(1200), corre(396), corre(320)], [['--notif-corre', '0px'], ['--notif-corre', '0px'], ['--notif-corre', '-76px']]);
  const css = leer('public/css/notificaciones.css'); assert.match(css, /\.notif-panel\{position:absolute;[^}]*right:var\(--notif-corre,0\)/); assert.match(css, /@media \(max-width:768px\)\{[^@]*\.notif-panel\{position:fixed;top:70px;left:12px;right:12px;/, 'en el celular parado sigue de lado a lado');
});

// ── La pantalla de Sistemas ──
const PEDIDO = (mas) => ({ id: ID, estado: 'pendiente', motivo: '', firmante: 'Ana Pérez Prueba', pedidoPor: 'Simón', pedidoAt: '2026-12-31T13:05:00.000Z', cerradoAt: null, ...mas });
function sistemas(firmas = {}, pueden = ['a1', 'a2']) {
  const hace = [], luego = [], S = { firmas, pueden, falla: '' }, r = () => ({ firmas: { ...S.firmas }, pueden: S.pueden });
  const p = abrir({ agentes: PERSONAS.map((x) => ({ ...x, estado: 'Activo' })), actas: ACTAS() }, async () => ({}), null, (ctx) => {
    ctx.setTimeout = (f, ms) => { luego.push([f, ms || 0]); return 0; };
    ctx.SINCO_INV.firmas = { leer: async () => { hace.push('lee'); return r(); }, pedir: async (id) => { hace.push('pide ' + id); if (S.falla) throw new Error(S.falla); S.firmas = { ...S.firmas, [id]: PEDIDO() }; return r(); }, anular: async () => r(), traer: async () => { hace.push('trae'); } };
  });
  p.run('download=(n,b)=>{}'); const corre = async (tope) => { const L_ = luego.splice(0).filter(([, ms]) => ms <= tope); for (const [f] of L_) await f(); await espera(); };
  return { ...p, hace, S, corre, casilla: () => p.el('#pedirFirma'), ventana: () => p.el('#fiV').innerHTML, pie: () => p.el('#mfoot').innerHTML, a: (id) => p.run(`JSON.stringify(DB.actas.find((x) => x.id === '${id}'))`) };
}
test('Sistemas: la casilla sale marcable solo si la persona tiene su usuario confirmado, y dice por qué no', async () => {
  const p = sistemas(); p.run("openActaFill('ac1')"); await espera(); assert.deepEqual([p.casilla().disabled, p.casilla().checked, p.el('#fiPor').textContent], [false, false, '']); p.casilla().checked = true; p.casilla().onchange();
  p.run("openActaFill('ac3')"); await espera(); assert.deepEqual([p.casilla().disabled, p.casilla().checked], [true, false]); assert.match(p.el('#fiPor').textContent, /no tiene usuario confirmado/);
  p.run("openActaFill('ac2')"); await espera(); assert.deepEqual([p.casilla().disabled, p.casilla().checked], [false, true], 'recuerda la última elección'); p.run('INV_COD.conFirmada({ name: "acta.pdf" })'); assert.deepEqual([p.casilla().disabled, p.casilla().checked], [true, false], 'con el PDF firmado adjunto no aplica'); p.run('INV_COD.conFirmada(null)'); assert.equal(p.casilla().checked, true);
});
test('Sistemas: con la casilla, se pide la firma antes del PDF, que sale con el código; sin ella no se pide nada', async () => {
  const p = sistemas(); p.run("openActaFill('ac1')"); await espera(); p.hace.length = 0; p.casilla().checked = true;
  assert.equal(await p.run("INV_COD.numeradas([DB.actas.find((x) => x.id === 'ac1')])"), true); assert.deepEqual(p.hace, ['pide ac1']); assert.equal(JSON.stringify(p.run("INV_FIRMA.qr(DB.actas.find((x) => x.id === 'ac1'))")), JSON.stringify(qrMatriz('http://localhost/?firma=' + ID)), 'el código solo lleva la dirección y el número del pedido');
  await p.corre(0); assert.match(p.el('#mtitle').textContent, /Firma del acta ACT-2026-0001/); assert.match(p.ventana(), /<svg.*escanea el código.*Esperando la firma/s); assert.match(p.avisos.at(-1), /generada: se le pidió la firma a Ana Pérez Prueba/);
  const q = sistemas(); q.run("openActaFill('ac1')"); await espera(); q.hace.length = 0; q.casilla().checked = false; assert.equal(await q.run("INV_COD.numeradas([DB.actas.find((x) => x.id === 'ac1')])"), true); assert.deepEqual(q.hace, []); assert.equal(q.run("INV_FIRMA.qr(DB.actas.find((x) => x.id === 'ac1'))"), null);
  q.casilla().checked = true; assert.equal(await q.run("INV_COD.numeradas([{ id: 'r1', numero: 'ACT-2026-0009', tipo: 'reparacion', agenteId: '' }])"), true); assert.deepEqual(q.hace, [], 'un acta que no firma una persona no se pide');
});
test('Sistemas: si no se pudo pedir, el acta queda guardada, se dice por qué y se puede pedir ahí mismo', async () => {
  const p = sistemas(); p.run("openActaFill('ac1')"); await espera(); p.casilla().checked = true; p.S.falla = 'Sin <b>conexión</b>'; assert.equal(await p.run("INV_COD.numeradas([DB.actas.find((x) => x.id === 'ac1')])"), true); await p.corre(0);
  assert.match(p.ventana(), /El acta quedó guardada, pero no se pidió la firma\. Sin &lt;b&gt;conexión/); assert.match(p.pie(), /data-act="firmaPedir"/); p.S.falla = ''; await p.run("ACT.firmaPedir('ac1')"); assert.match(p.ventana(), /<svg/);
  // Ya tenía la firma pedida, el acta cambió y no se pudo pedir otra vez: el código viejo ya no sirve y no se muestra.
  const q = sistemas({ ac1: PEDIDO() }); q.run('vActas()'); await espera(); q.run("openActaFill('ac1')"); await espera(); assert.equal(q.casilla().checked, true, 'sale marcada: al cambiarla hay que pedirla otra vez'); q.S.falla = 'Sin conexión'; await q.run("INV_COD.numeradas([DB.actas.find((x) => x.id === 'ac1')])"); await q.corre(0);
  assert.match(q.ventana(), /no se pidió la firma/); assert.ok(!/<svg/.test(q.ventana())); assert.match(q.pie(), /data-act="firmaPedir"/); assert.ok(!/firmaAnular/.test(q.pie()));
});
test('Sistemas: la ventana cambia sola cuando la persona firma o no está de acuerdo, y deja de preguntar', async () => {
  const p = sistemas({ ac1: PEDIDO() }); p.run('vActas()'); await espera(); p.run("ACT.firmaVer('ac1')"); p.hace.length = 0; await p.corre(5000); assert.deepEqual(p.hace, ['lee']); assert.match(p.ventana(), /Esperando la firma/);
  p.S.firmas = { ac1: PEDIDO({ estado: 'desacuerdo', motivo: '<img src=x>' }) }; await p.corre(5000); assert.match(p.ventana(), /No está de acuerdo: &lt;img/); assert.match(p.pie(), /data-act="firmaPedir"/); const n = p.hace.length; await p.corre(30000); assert.equal(p.hace.length, n, 'ya no pregunta');
  p.S.firmas = {}; await p.run("ACT.firmaPedir('ac1')"); p.S.firmas = { ac1: PEDIDO({ estado: 'firmada' }) }; await p.corre(5000); assert.match(p.ventana(), /✅ <b>Firmada<\/b>/); assert.ok(p.hace.includes('trae'), 'trae el acta ya firmada'); assert.ok(!/<svg/.test(p.ventana()));
  p.run('closeModal()'); await p.run("ACT.firmaPedir('ac2')"); assert.match(p.el('#mtitle').textContent, /ACT-2026-0002/, 'después de cerrarla, pedir la de otra acta abre la suya'); assert.match(p.ventana(), /<svg/);
  const c = sistemas({ ac1: PEDIDO() }); c.run('vActas()'); await espera(); c.run("ACT.firmaVer('ac1')"); c.run('closeModal()'); c.hace.length = 0; await c.corre(30000); assert.deepEqual(c.hace, [], 'cerrada, no pregunta');
});
test('Sistemas: si a un acta firmada le quitan la firma, vuelve a empezar; una firmada se abre solo para leerla', async () => {
  const p = sistemas({ ac1: PEDIDO({ estado: 'firmada' }) }); p.run('vActas()'); await espera(); const f = p.run("INV_FIRMA.fila(DB.actas.find((x) => x.id === 'ac1'))"); assert.equal(f.dice, ''); assert.match(f.boton, /Pedir firma/); assert.equal(p.hace.filter((x) => x === 'trae').length, 1, 'mira una vez si está atrasada'); p.run('drawActas()'); await espera(); assert.equal(p.hace.filter((x) => x === 'trae').length, 1);
  p.run("DB.actas.find((x) => x.id === 'ac1').firmada = { fileId: 'f1', fileName: 'x.pdf', fecha: '2026-12-31T09:00', nota: 'Firmada en SinCo' }"); const campos = [{ disabled: false }, { disabled: false }]; p.run('globalThis').document.querySelectorAll = (s) => (s === '#mbody input,#mbody textarea' ? campos : []); p.run("openActaFill('ac1')"); assert.ok(campos.every((x) => x.disabled), 'no se puede escribir en ella'); assert.match(p.el('#mbody .note').innerHTML, /Firmada<\/b> el 31\/12\/2026 09:00 · Firmada en SinCo\. Un acta firmada no se edita/); assert.match(p.el('#mfoot .btn.pri').outerHTML, /data-act="openFile".*Ver firmada/);
});
test('los textos dicen las dos formas de firmar, y la página carga lo suyo sin nada de afuera', () => {
  const p = sistemas(); p.run("ACT.enlaceLista && 0"); assert.match(leer('public/gestion-humana/inventario-enlace.js'), /puede firmar sus actas en SinCo y elegir su equipo/); assert.ok(!/por ahora se siguen firmando en papel/.test(leer('public/gestion-humana/inventario-enlace.js')));
  for (const f of ['public/js/firmas.js', 'public/js/firmas-logic.js', 'public/js/qr.js', 'public/gestion-humana/inventario-firma.js']) { const s = leer(f).replace(/^\s*\/\/.*$/gm, '').replace('http://www.w3.org/2000/svg', ''); assert.ok(!/https?:\/\/|localStorage|sessionStorage|document\.cookie|eval\(|innerHTML\s*=.*motivo/.test(s), f); }
  assert.ok(!/innerHTML/.test(leer('public/js/firmas.js')), 'lo que lee la persona se pinta como texto');
  const html = leer('public/index.html'), pos = (f) => html.indexOf('<script src="js/' + f + '"></script>'); assert.ok(pos('firmas-logic.js') > 0 && pos('firmas.js') > pos('firmas-logic.js')); assert.match(html, /<link rel="stylesheet" href="css\/firmas\.css">/);
  for (const f of ['session.js', 'ver-como.js']) assert.match(leer('public/js/' + f), /firmasAlSalir\(\)/, f + ': al salir no queda el acta de otra persona'); assert.equal(leer('public/js/session.js').match(/firmasAlEntrar\(\)/g).length, 2, 'en las dos formas de entrar');
});
