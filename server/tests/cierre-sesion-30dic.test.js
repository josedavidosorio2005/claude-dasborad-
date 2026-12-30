// cierre-sesion-30dic.test.js — 30/12/2026 (pedido del usuario): equipo compartido. Al cerrar sesión la página se recarga y quien entra después la
// encuentra como recién abierta; lo que la sesión anterior tenía en camino no le llega a nadie. En el navegador lo comprueba, módulo por módulo, un
// guion aparte (fuera del repo); aquí, las reglas que lo aseguran.
'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const vm = require('node:vm');

const lee = (f) => fs.readFileSync(path.join(__dirname, '..', '..', f), 'utf8');
const turno = () => new Promise((r) => setImmediate(r));
const vueltas = async (n) => { for (let i = 0; i < (n || 6); i++) await turno(); };

// Un servidor de mentira: cada petición queda esperando hasta que la prueba la contesta.
function red() {
  const pedidos = [];
  const fetch = (url, o) => new Promise((ok, mal) => {
    const p = { url, o, contesta: (status, datos) => ok({ ok: status < 400, status, headers: { get: () => null }, json: async () => datos }), falla: () => mal(new TypeError('Failed to fetch')) };
    pedidos.push(p);
    if (o.signal) o.signal.addEventListener('abort', () => { p.cortada = true; mal(new Error('AbortError')); });
  });
  return { pedidos, fetch };
}
function api(extra) {
  const r = red(), avisos = [];
  const ctx = Object.assign({ fetch: r.fetch, AbortController, setTimeout: (f) => setImmediate(f), clearTimeout() {}, console, showToast: (t) => avisos.push(t), document: { addEventListener() {}, querySelectorAll: () => [] } }, extra);
  vm.createContext(ctx);
  vm.runInContext(lee('public/js/api.js'), ctx);
  return { ctx, r, avisos };
}
// 'pendiente' | 'bien' | 'mal'
async function como(p) { let e = 'pendiente'; p.then(() => { e = 'bien'; }, () => { e = 'mal'; }); await vueltas(); return e; }

test('lo que pidió la sesión anterior no le llega a nadie, conteste bien, mal o tarde', async () => {
  const { ctx, r } = api();
  ctx.authToken = 'de-la-primera';
  const lista = ctx.apiRequest('GET', '/tickets'), falla = ctx.apiRequest('GET', '/otra'), guarda = ctx.apiRequest('POST', '/tickets', { a: 1 }), rechazo = ctx.apiRequest('PUT', '/x', { a: 1 });
  await vueltas();
  ctx.apiSesionNueva();
  ctx.authToken = 'de-la-segunda';
  assert.deepEqual(r.pedidos.map((p) => !!p.cortada), [true, true, false, false], 'las lecturas se cortan; lo que se guarda, no');
  r.pedidos[2].contesta(201, { id: 1 });
  r.pedidos[3].falla();
  for (const p of [lista, falla, guarda, rechazo]) assert.equal(await como(p), 'pendiente', 'ni dibuja ni avisa');
  const suya = ctx.apiRequest('GET', '/tickets');
  await vueltas();
  assert.equal(r.pedidos[4].o.headers.Authorization, 'Bearer de-la-segunda');
  r.pedidos[4].contesta(200, { tickets: [] });
  assert.equal(await como(suya), 'bien', 'y lo de la segunda sale normal');
});

test('sin cambio de sesión, todo sigue igual: la respuesta, el error del servidor y el de conexión', async () => {
  const { ctx, r } = api();
  const bien = ctx.apiRequest('GET', '/a'), mal = ctx.apiRequest('POST', '/b', { x: 1 }), corte = ctx.apiRequest('GET', '/c');
  await vueltas();
  r.pedidos[0].contesta(200, { v: 7 });
  r.pedidos[1].contesta(409, { error: 'Ya existe' });
  r.pedidos[2].falla();
  assert.deepEqual(await bien, { v: 7 });
  await assert.rejects(mal, (e) => e.status === 409 && e.message === 'Ya existe' && e.data.error === 'Ya existe');
  await assert.rejects(corte, /No se pudo conectar con el servidor/);
});

test('una carga que esperaba su turno no se repite con la cuenta de quien entra', async () => {
  const { ctx, r } = api({ cargasTurnoEspera: (s) => (s === 503 ? 5 : null) });
  ctx.authToken = 'de-la-primera';
  const carga = ctx.apiRequest('POST', '/carga', { filas: 1 });
  await vueltas(2);
  r.pedidos[0].contesta(503, { error: 'Espera tu turno' });
  ctx.apiSesionNueva();
  ctx.authToken = 'de-la-segunda';
  assert.equal(await como(carga), 'pendiente');
  assert.equal(r.pedidos.length, 1, 'no se vuelve a mandar');
});

test('lo que se está guardando queda anotado hasta que contesta la red', async () => {
  const { ctx, r } = api();
  ctx.apiRequest('GET', '/a'); ctx.apiRequest('POST', '/b', { x: 1 }); ctx.apiRequest('DELETE', '/c').catch(() => {});
  await vueltas();
  assert.equal(ctx._apiGuardando.size, 2, 'las lecturas no cuentan');
  ctx.apiSesionNueva();
  r.pedidos[1].contesta(200, {}); r.pedidos[2].falla();
  await vueltas();
  assert.equal(ctx._apiGuardando.size, 0, 'también después de cerrar la sesión');
});

// ── La recarga ──
function salir(extra) {
  const r = red(), pausas = [], nodos = { btn: { textContent: 'Ingresar' }, username: {}, password: {} }, fue = [];
  const ctx = Object.assign({ fetch: r.fetch, AbortController, API_BASE: '/api', _apiGuardando: new Set(), clearTimeout() {}, setTimeout: (f, ms) => { if (ms < 10000) { pausas.push(ms); setImmediate(f); } return 0; },
    document: { querySelector: () => nodos.btn, getElementById: (id) => nodos[id] }, location: { pathname: '/', search: '', replace: (u) => fue.push(u) } }, extra);
  const s = lee('public/js/session.js'), i = s.indexOf('var SALIR_ESPERA_MS');
  assert.ok(i > 0);
  vm.createContext(ctx);
  vm.runInContext(s.slice(i, s.indexOf('\n}', i) + 2), ctx);
  return { ctx, r, nodos, fue, pausas };
}

test('cierra la sesión con su token, y la página se recarga cuando contesta el servidor', async () => {
  const t = salir();
  t.ctx._salirPaginaNueva('su-token');
  await vueltas();
  assert.deepEqual([t.r.pedidos.length, t.r.pedidos[0].url, t.r.pedidos[0].o.method, t.r.pedidos[0].o.headers.Authorization, t.r.pedidos[0].o.keepalive], [1, '/api/auth/logout', 'POST', 'Bearer su-token', true]);
  assert.deepEqual([t.nodos.btn.disabled, t.nodos.username.disabled, t.nodos.password.disabled, t.nodos.btn.textContent], [true, true, true, 'Cerrando la sesión…'], 'mientras tanto no se escribe: se perdería');
  assert.deepEqual(t.fue, [], 'todavía no');
  t.r.pedidos[0].contesta(200, { ok: true });
  await vueltas();
  assert.deepEqual(t.fue, ['/']);
});

test('sin conexión no se recarga (saldría la pantalla de error del navegador): reintenta hasta que vuelve', async () => {
  const t = salir();
  t.ctx._salirPaginaNueva('su-token');
  await vueltas();
  t.r.pedidos[0].falla();
  await vueltas();
  assert.deepEqual([t.fue.length, t.nodos.btn.textContent, t.nodos.btn.disabled], [0, 'Sin conexión. Reintentando…', true]);
  t.r.pedidos[1].contesta(502, null); // la plataforma se está reiniciando
  await vueltas();
  assert.equal(t.fue.length, 0);
  t.r.pedidos[2].contesta(401, null); // la primera sí había llegado: esa sesión ya está cerrada
  await vueltas();
  assert.deepEqual([t.fue, t.r.pedidos.length, t.pausas], [['/'], 3, [1000, 2000]]);
});

test('lo que se estaba guardando termina antes de cerrar la sesión', async () => {
  let listo;
  const t = salir({ _apiGuardando: new Set([new Promise((r) => { listo = r; })]) });
  t.ctx._salirPaginaNueva('su-token');
  await vueltas();
  assert.equal(t.r.pedidos.length, 0, 'su sesión sigue abierta');
  listo();
  await vueltas();
  t.r.pedidos[0].contesta(200, {});
  await vueltas();
  assert.deepEqual(t.fue, ['/']);
});

test('un solo lugar: solo doLogout recarga, y lo hace de último', () => {
  const ses = lee('public/js/session.js'), i = ses.indexOf('function doLogout('), cuerpo = ses.slice(i, ses.indexOf('\n}', i));
  assert.match(cuerpo, /_salirPaginaNueva\(token\);$/);
  assert.ok(cuerpo.indexOf('var token = authToken') < cuerpo.indexOf('authToken=null'));
  assert.ok(cuerpo.indexOf('verComoAntesDeSalir()') < cuerpo.indexOf('var token = authToken'), 'desde «Ver como» se cierra la sesión del administrador');
  assert.ok(cuerpo.indexOf('apiSesionNueva()') < cuerpo.indexOf('closeGenericDashboard()'));
  const todo = fs.readdirSync(path.join(__dirname, '..', '..', 'public', 'js')).filter((f) => f.endsWith('.js')).map((f) => lee('public/js/' + f)).join('\n');
  assert.equal(todo.split('_salirPaginaNueva(').length - 1, 2, 'la función y una sola llamada');
  assert.equal(todo.split('/auth/logout').length - 1, 1);
  const ver = lee('public/js/ver-como.js'), j = ver.indexOf('function _verComoLimpiarPantalla(');
  assert.ok(ver.slice(j, ver.indexOf('\n}', j)).includes('apiSesionNueva()'), 'y «Ver como» también suelta lo que venía en camino');
});

test('el botón de ingreso viene apagado y se prende cuando la página terminó de llegar', () => {
  assert.match(lee('public/index.html'), /<button class="btn-login" data-onclick="doLogin\(\)" disabled>Cargando…<\/button>/);
  const s = lee('public/js/session.js'), i = s.indexOf("document.addEventListener('DOMContentLoaded', function(){"), btn = { disabled: true, textContent: 'Cargando…' };
  let llego;
  vm.runInNewContext(s.slice(i, s.indexOf('\n});', i) + 4), { document: { addEventListener: (e, f) => { llego = f; }, querySelector: () => btn } });
  llego();
  assert.deepEqual([btn.disabled, btn.textContent], [false, 'Ingresar']);
});

test('con Enter antes de que terminen de llegar los archivos, la entrada espera', async () => {
  const s = lee('public/js/session.js'), i = s.indexOf('async function doLogin('), pasos = [];
  let cargo;
  const nodo = { value: 'x', style: {} };
  const ctx = { document: { readyState: 'loading', getElementById: () => nodo, querySelector: () => null, addEventListener: (e, f) => { assert.equal(e, 'DOMContentLoaded'); cargo = f; } }, apiRequest: async () => { pasos.push('entra'); return { token: 't', user: {} }; }, _entrarTrasLogin: async () => { pasos.push('abre'); } };
  vm.createContext(ctx);
  vm.runInContext(s.slice(i, s.indexOf('\n}', i) + 2), ctx);
  const p = ctx.doLogin();
  await vueltas();
  assert.deepEqual(pasos, []);
  cargo();
  await p;
  assert.deepEqual(pasos, ['entra', 'abre']);
});
