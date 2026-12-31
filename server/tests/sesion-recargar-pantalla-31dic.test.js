// sesion-recargar-pantalla-31dic.test.js — 31/12/2026 (pedido del usuario): la parte de la página de «Recargar ahora» (sesion-pase.js, version-nueva.js y
// session.js). En un equipo compartido nadie hereda la sesión de otro: solo cruza un pase, solo con ese botón, y se borra antes de usarlo. Lo del
// servidor está en sesion-recargar-31dic.test.js. En el navegador lo comprueba un guion aparte (fuera del repo).
'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const vm = require('node:vm');

const PUB = path.join(__dirname, '..', '..', 'public');
const lee = (f) => fs.readFileSync(path.join(PUB, f), 'utf8');
const vueltas = async (n = 8) => { for (let i = 0; i < n; i++) await new Promise((r) => setImmediate(r)); };
const igual = (a, b, m) => assert.deepEqual(JSON.parse(JSON.stringify(a)), b, m); // lo que sale del vm es de otro contexto

// Una pestaña: su sessionStorage, cómo se abrió la página y un servidor que contesta cuando la prueba dice.
function pestana({ guardado, tipo = 'reload', bloqueado = false, token = null, archivos = ['js/sesion-pase.js'], extra = {} } = {}) {
  const caja = new Map(guardado ? [['sinco_pase', guardado]] : []), clases = new Set(), pedidos = [], relojes = [], paso = [];
  const falla = () => { throw new Error('SecurityError'); };
  const ctx = {
    console, AbortController, authToken: token,
    sessionStorage: bloqueado ? { getItem: falla, setItem: falla, removeItem: falla }
      : { getItem: (k) => (caja.has(k) ? caja.get(k) : null), setItem: (k, v) => { caja.set(k, String(v)); paso.push('guarda'); }, removeItem: (k) => { caja.delete(k); } },
    performance: { getEntriesByType: (t) => (t === 'navigation' && tipo ? [{ type: tipo }] : []) },
    setTimeout: (f, ms) => { relojes.push({ f, ms }); return relojes.length; }, clearTimeout: (i) => { if (i) relojes[i - 1].quitado = true; }, setInterval() {},
    fetch: (url, o) => new Promise((ok, mal) => {
      pedidos.push({ url, o, enLaCaja: caja.size, contesta: (status, datos) => ok({ ok: status < 400, status, headers: { get: () => null }, json: async () => datos }), corta: () => mal(new TypeError('Failed to fetch')) });
      if (o.signal) o.signal.addEventListener('abort', () => mal(new Error('AbortError')));
    }),
    document: { documentElement: { classList: { add: (c) => clases.add(c), remove: (c) => clases.delete(c) } }, addEventListener() {}, querySelectorAll: () => [], getElementById: () => null },
    ...extra,
  };
  ctx.window = { location: { reload: () => paso.push('recarga') } };
  vm.createContext(ctx);
  for (const f of archivos) vm.runInContext(lee(f), ctx);
  return { ctx, caja, clases, pedidos, relojes, paso };
}

// ── La página nueva ──
test('la página que viene de «Recargar ahora» borra el pase y lo cambia por la sesión', async () => {
  const p = pestana({ guardado: 'el-pase' });
  igual([p.pedidos.length, p.pedidos[0].url, p.pedidos[0].o.method, p.pedidos[0].o.headers], [1, '/api/auth/retomar', 'POST', { Authorization: 'Pase el-pase' }]);
  assert.equal(p.pedidos[0].enLaCaja, 0, 'al pedirla ya no está guardado');
  assert.ok(p.clases.has('sesion-retomando'), 'mientras tanto no se ve el ingreso');
  p.pedidos[0].contesta(200, { token: 'la-misma', user: { id: 7 } });
  igual(await p.ctx._sesionRetomando, { token: 'la-misma', user: { id: 7 } });
  assert.equal(p.caja.size, 0);
});

test('con F5 no hay pase: ni pregunta ni muestra nada distinto', () => {
  const p = pestana();
  assert.deepEqual([p.ctx._sesionRetomando, p.pedidos.length, p.clases.size], [null, 0, 0]);
});

test('equipo compartido: al volver a abrir la pestaña cerrada, o al abrirla de otra forma, el pase se borra sin usarlo', () => {
  for (const tipo of ['back_forward', 'navigate', 'prerender', null]) {
    const p = pestana({ guardado: 'el-pase', tipo });
    assert.deepEqual([p.ctx._sesionRetomando, p.pedidos.length, p.caja.size, p.clases.size], [null, 0, 0, 0], String(tipo));
  }
});

test('si el pase no sirve, no hay conexión o tarda demasiado, se pide la contraseña', { timeout: 5000 }, async () => {
  const casos = { 'no sirve': (x) => x.pedidos[0].contesta(401, { error: 'No autenticado' }), suspendida: (x) => x.pedidos[0].contesta(403, { error: 'Usuario suspendido' }), 'sin conexión': (x) => x.pedidos[0].corta(), 'tarda demasiado': (x) => { assert.equal(x.relojes[0].ms, 10000); x.relojes[0].f(); } };
  for (const [caso, pasa] of Object.entries(casos)) {
    const p = pestana({ guardado: 'el-pase' });
    pasa(p);
    assert.equal(await p.ctx._sesionRetomando, null, caso);
    assert.equal(p.caja.size, 0, caso);
  }
});

test('un navegador que no deja guardar nada abre igual que siempre', () => {
  const p = pestana({ bloqueado: true });
  assert.deepEqual([p.ctx._sesionRetomando, p.pedidos.length], [null, 0]);
  p.ctx.sesionPaseBorrar();
});

// ── Antes de recargar ──
const RECARGA = ['js/api.js', 'js/sesion-pase.js', 'js/version-nueva.js'];
function boton(o = {}) {
  const p = pestana({ token: 'su-sesion', archivos: RECARGA, ...o, extra: { SALIR_GUARDANDO_MS: 15000, verComoActivo: () => false, ...o.extra } });
  if ('token' in o) p.ctx.authToken = o.token; else p.ctx.authToken = 'su-sesion'; // api.js la declara en null
  return Object.assign(p, { btn: { textContent: 'Recargar ahora' }, texto: { textContent: 'aviso' } });
}

test('«Recargar ahora» pide un pase, lo deja para la página nueva y recarga; la sesión no se guarda', async () => {
  const p = boton();
  p.ctx.versionNuevaRecargar(p.btn, p.texto);
  await vueltas();
  assert.deepEqual([p.btn.disabled, p.btn.textContent], [true, 'Recargando…'], 'un segundo clic no hace nada');
  igual([p.pedidos.length, p.pedidos[0].url, p.pedidos[0].o.method, p.pedidos[0].o.headers.Authorization], [1, '/api/auth/pase', 'POST', 'Bearer su-sesion']);
  assert.deepEqual(p.paso, [], 'todavía no recarga');
  p.pedidos[0].contesta(200, { pase: 'el-pase', segundos: 30 });
  await vueltas();
  assert.deepEqual([p.paso, [...p.caja]], [['guarda', 'recarga'], [['sinco_pase', 'el-pase']]]);
  assert.doesNotMatch(JSON.stringify([...p.caja]), /su-sesion/);
  // Si la recarga no llega a pasar (una ventana preguntó y se quedó en la página), el botón vuelve y el pase se borra a los 30 segundos.
  p.relojes.find((r) => r.ms === 5000).f();
  assert.deepEqual([p.btn.disabled, p.btn.textContent], [false, 'Recargar ahora']);
  p.relojes.find((r) => r.ms === 30000).f();
  assert.equal(p.caja.size, 0);
});

test('sin conexión, o con la plataforma reiniciándose, no recarga: la página y la sesión siguen', async () => {
  for (const pasa of [(x) => x.corta(), (x) => x.contesta(502, null), (x) => x.contesta(503, { error: 'x' })]) {
    const p = boton();
    p.ctx.versionNuevaRecargar(p.btn, p.texto);
    await vueltas();
    pasa(p.pedidos[0]);
    await vueltas();
    p.relojes.find((r) => r.ms === 0).f();
    assert.deepEqual([p.paso, p.caja.size, p.btn.disabled, p.btn.textContent], [[], 0, false, 'Recargar ahora']);
    assert.match(p.texto.textContent, /^No se pudo recargar: no hay conexión con la plataforma\. Tu sesión sigue abierta/);
    p.ctx.versionNuevaRecargar(p.btn, p.texto); // y al volver la conexión, sirve
    await vueltas();
    p.pedidos[1].contesta(200, { pase: 'otro', segundos: 30 });
    await vueltas();
    assert.deepEqual(p.paso, ['guarda', 'recarga']);
  }
});

test('si la sesión ya no vale (vencida, cerrada, suspendida), recarga sin pase y la página nueva pide la contraseña', async () => {
  for (const status of [401, 403, 404, 429]) {
    const p = boton();
    p.ctx.versionNuevaRecargar(p.btn, p.texto);
    await vueltas();
    p.pedidos[0].contesta(status, { error: 'x' });
    await vueltas();
    assert.deepEqual([p.paso, p.caja.size], [['recarga'], 0], String(status));
  }
});

test('en la pantalla de ingreso, o si el navegador no deja guardar, solo recarga', async () => {
  const p = boton({ token: null });
  await p.ctx.versionNuevaRecargar(p.btn, p.texto);
  assert.deepEqual([p.paso, p.pedidos.length], [['recarga'], 0]);
  const q = boton({ bloqueado: true });
  q.ctx.versionNuevaRecargar(q.btn, q.texto);
  await vueltas();
  q.pedidos[0].contesta(200, { pase: 'el-pase', segundos: 30 });
  await vueltas();
  assert.deepEqual(q.paso, ['recarga']);
});

test('si cierra sesión mientras llega el pase, ni se guarda ni se recarga con él', async () => {
  const p = boton();
  p.ctx.versionNuevaRecargar(p.btn, p.texto);
  await vueltas();
  p.ctx.apiSesionNueva(); // lo primero que hace doLogout
  p.ctx.authToken = null;
  p.pedidos[0].contesta(200, { pase: 'el-pase', segundos: 30 });
  await vueltas();
  assert.deepEqual([p.paso, p.caja.size, p.btn.disabled], [[], 0, true]);
});

test('lo que se estaba guardando termina antes de recargar', async () => {
  const p = boton();
  p.ctx.apiRequest('POST', '/monitoreos', { a: 1 });
  await vueltas();
  p.ctx.versionNuevaRecargar(p.btn, p.texto);
  await vueltas();
  assert.deepEqual([p.pedidos.length, p.relojes.some((r) => r.ms === 15000)], [1, true], 'espera, con un tope');
  p.pedidos[0].contesta(201, { id: 1 });
  await vueltas();
  assert.equal(p.pedidos[1].url, '/api/auth/pase');
});

test('desde «Ver como» vuelve primero a la cuenta del administrador: la vista no se lleva a la página nueva', async () => {
  let viendo = true;
  const p = boton({ token: 'de-la-vista', extra: { verComoActivo: () => viendo } });
  p.ctx.verComoVolver = async () => { p.paso.push('vuelve'); viendo = false; p.ctx.authToken = 'del-administrador'; };
  p.ctx.versionNuevaRecargar(p.btn, p.texto);
  await vueltas();
  assert.equal(p.pedidos[0].o.headers.Authorization, 'Bearer del-administrador');
  p.pedidos[0].contesta(200, { pase: 'el-pase', segundos: 30 });
  await vueltas();
  assert.deepEqual(p.paso, ['vuelve', 'guarda', 'recarga']);
});

test('el aviso dice que la sesión sigue abierta solo si hay una', () => {
  const texto = (token) => {
    const hijos = [], nodo = () => ({ style: {}, setAttribute() {}, addEventListener() {}, appendChild(h) { hijos.push(h); }, getBoundingClientRect: () => ({ height: 60 }) });
    const p = pestana({ archivos: ['js/version-nueva.js'], token, extra: { document: { documentElement: { style: { setProperty() {} }, classList: { add() {} } }, body: nodo(), getElementById: () => null, createElement: nodo, addEventListener() {} } } });
    p.ctx.window.addEventListener = () => {};
    p.ctx.versionNuevaAviso('1.453.1');
    return hijos.find((h) => /versión nueva/.test(h.textContent)).textContent;
  };
  assert.equal(texto('su-sesion'), 'Hay una versión nueva de la plataforma (v1.453.1). Guarda lo que estés haciendo y pulsa «Recargar ahora»: tu sesión sigue abierta (con F5 se cierra).');
  assert.equal(texto(null), 'Hay una versión nueva de la plataforma (v1.453.1). Recarga la página para verla.');
});

test('«Cargar datos» lleva al botón del aviso: antes mandaba a recargar con F5, que cierra la sesión', async () => {
  const s = lee('js/cargas.js'), i = s.indexOf('async function _cargasAvisarSiVersionVieja('), nodo = { style: {} }, avisos = [];
  const abre = async (buildId) => {
    const ctx = { window: { __BUILD_ID__: 'uno' }, document: { getElementById: () => nodo }, fetch: async () => ({ json: async () => ({ buildId, version: '1.453.1' }) }), versionNuevaAviso: (v) => avisos.push(v) };
    vm.createContext(ctx);
    vm.runInContext(s.slice(i, s.indexOf('\n}', i) + 2), ctx);
    await ctx._cargasAvisarSiVersionVieja();
  };
  await abre('uno');
  assert.deepEqual([avisos, nodo.style.display], [[], 'none']);
  await abre('dos');
  assert.deepEqual([avisos, nodo.style.display], [['1.453.1'], '']);
  assert.match(nodo.textContent, /pulsa «Recargar ahora», en el aviso de abajo: tu sesión sigue abierta\./);
  assert.doesNotMatch(nodo.textContent, /F5/);
});

// ── Entrar y salir ──
function entrada(extra) {
  const s = lee('js/session.js'), i = s.indexOf('async function _sesionRetomar('), hizo = [], nodo = { style: {}, textContent: '' };
  let alAbrir;
  const ctx = { authToken: null, _loginDatos: null, _entrarTrasLogin: async () => { hizo.push('entra'); }, doLogout: () => { hizo.push('cierra'); },
    document: { getElementById: () => nodo, documentElement: { classList: { remove: (c) => hizo.push('quita ' + c) } }, addEventListener: (e, f) => { alAbrir = f; } }, ...extra };
  vm.createContext(ctx);
  vm.runInContext(s.slice(i, s.indexOf('\n', s.indexOf("document.addEventListener('DOMContentLoaded'", i))), ctx);
  return { ctx, hizo, nodo, abrir: async () => { alAbrir(); await vueltas(); } };
}

test('entra con la misma sesión por la misma puerta del ingreso', async () => {
  const data = { token: 'la-misma', user: { id: 7 } }, e = entrada({ _sesionRetomando: Promise.resolve(data) });
  await e.abrir();
  assert.deepEqual([e.ctx.authToken, e.ctx._loginDatos === data, e.hizo, e.nodo.style.display], ['la-misma', true, ['entra', 'quita sesion-retomando'], undefined]);
});

test('si no se pudo, muestra el ingreso y dice por qué; sin nadie adentro', async () => {
  const e = entrada({ _sesionRetomando: Promise.resolve(null) });
  await e.abrir();
  assert.deepEqual([e.ctx.authToken, e.ctx._loginDatos, e.hizo, e.nodo.style.display, e.nodo.textContent], [null, null, ['quita sesion-retomando'], 'block', 'No se pudo conservar tu sesión al recargar. Ingresa de nuevo.']);
  const normal = entrada({ _sesionRetomando: null });
  await normal.abrir();
  assert.deepEqual([normal.hizo, normal.nodo.textContent], [[], ''], 'al abrir la página como siempre, nada cambia');
});

test('si la entrada falla a la mitad, la sesión se cierra', async () => {
  const e = entrada({ _sesionRetomando: Promise.resolve({ token: 't', user: {} }), _entrarTrasLogin: async () => { throw new Error('x'); } });
  await e.abrir();
  assert.deepEqual(e.hizo, ['cierra', 'quita sesion-retomando']);
});

test('al cerrar sesión se borra el pase que hubiera quedado', () => {
  const s = lee('js/session.js'), i = s.indexOf('function doLogout('), cuerpo = s.slice(i, s.indexOf('\n}', i));
  assert.ok(cuerpo.indexOf('sesionPaseBorrar()') > 0 && cuerpo.indexOf('sesionPaseBorrar()') < cuerpo.indexOf('_salirPaginaNueva(token)'));
});

// ── Las reglas que lo cuidan de aquí en adelante ──
test('la sesión nunca se guarda en el navegador, y solo «Recargar ahora» deja un pase', () => {
  const de = (d) => fs.readdirSync(path.join(PUB, d)).filter((f) => f.endsWith('.js')).map((f) => d + '/' + f);
  const archivos = [...de('js'), ...de('gestion-humana')].map((f) => [f, lee(f).replace(/\/\/.*$/gm, '')]);
  assert.deepEqual(archivos.filter(([, t]) => /sessionStorage/.test(t)).map(([f]) => f), ['js/sesion-pase.js']);
  assert.deepEqual(archivos.filter(([, t]) => /sesionPaseGuardar\(/.test(t)).map(([f]) => f), ['js/sesion-pase.js', 'js/version-nueva.js']);
  for (const [f, t] of archivos) for (const l of t.match(/localStorage\.setItem\([^;]*;/g) || []) assert.doesNotMatch(l, /authToken|\.token\b|Bearer|pase\b/i, f + ': ' + l.slice(0, 90));
  assert.doesNotMatch(lee('js/sesion-pase.js').replace(/\/\/.*$/gm, ''), /localStorage|document\.cookie|authToken|location\.(href|search|hash)/);
  assert.doesNotMatch(lee('index.html'), /sessionStorage/);
});

test('la página lee el pase apenas llega, y muestra «Volviendo a tu sesión…» en vez del ingreso', () => {
  const html = lee('index.html'), css = lee('css/version-nueva.css');
  assert.deepEqual([...html.matchAll(/<script src="([^"]+)"/g)].slice(0, 2).map((m) => m[1]), ['js/acciones.js', 'js/sesion-pase.js']);
  assert.ok(html.indexOf('js/sesion-pase.js') < html.indexOf('</head>'));
  assert.match(html, /<p class="login-retomando" role="status">Volviendo a tu sesión…<\/p>/);
  assert.match(css, /\.login-retomando\{display:none;/);
  assert.match(css, /\.sesion-retomando \.login-retomando\{display:block\}/);
  assert.match(css, /\.sesion-retomando \.login-box > :not\(\.marca-sinco,\.login-retomando\)\{display:none\}/);
});
