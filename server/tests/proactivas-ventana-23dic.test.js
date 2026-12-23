// proactivas-ventana-23dic.test.js — «STA y gestiones proactivas» de ORLANT (pedido de Edwin, 23/12/2026): una sola ventana con cuatro
// pestañas (STA, Inasistencia, Ordenamiento 3P y Gestión correo). Los tres archivos de la ventana corren completos sobre el pedazo real
// de index.html, con apps de mentira, y las pestañas son las que dice el servidor de verdad (GET /orlant/gestion/acceso):
//  - el nombre nuevo en la tarjeta, el título y el portal; Gestión correo ya no tiene tarjeta, botón ni ventana aparte;
//  - nadie pierde acceso: cada quien ve sus pestañas, y quien solo puede ver correo, solo esa (la STA ni se pide);
//  - los enlaces de antes (openOrlantCorreo, openOrlantGestion) abren su pestaña;
//  - al salir de la sesión, o al cambiar de persona, no queda nada en la página, tampoco de la STA.
'use strict';
const { test, before } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const bcrypt = require('bcryptjs');
const { request, app, db, tokenFor, MASTER_PASSWORD } = require('./helpers');
const { pagina, Nodo } = require('./dom-minimo');
const INA = require('../orlant-inaord');
const CORREO = require('../orlant-correo');

const leer = (...p) => fs.readFileSync(path.join(__dirname, '..', '..', 'public', ...p), 'utf8');
const HTML = leer('index.html'), VENTANA = HTML.slice(HTML.indexOf('<div role="dialog" aria-modal="true" aria-labelledby="sta-title"'), HTML.indexOf('<!-- ══ TELEVENTAS (SURA'));
const NOMBRE = 'STA y gestiones proactivas', TODAS = ['STA', 'Inasistencia', 'Ordenamiento 3P', 'Gestión correo'];
const vuelta = async (n = 4) => { for (let i = 0; i < n; i++) await new Promise((r) => setImmediate(r)); };
const T = {}, ID = {};

before(async () => {
  const crear = (user, rol, perms, campana) => { ID[user] = Number(db.prepare('INSERT INTO users (nombre, user, rol, active, password_hash, perms, asesorCampana, createdAt, debe_cambiar_password) VALUES (?,?,?,1,?,?,?,?,0)')
    .run('Inventada ' + user, 'pv_' + user, rol, bcrypt.hashSync('Clave#2026x', 4), JSON.stringify(perms), campana || null, new Date().toISOString()).lastInsertRowid); };
  crear('sup', 'SUPERVISOR', { supervisa_ORLANT: true }); crear('otro', 'SUPERVISOR', { supervisa_MOBILIZE: true });
  crear('cli', 'CLIENTES_DASH', { ClientesDash: true, cliente_ORLANT: true }); crear('ger', 'GERENCIA', { cliente_ORLANT: true });
  crear('a', 'ASESOR', {}, 'ORLANT'); crear('b', 'ASESOR', {}, 'ORLANT'); crear('m', 'ASESOR', {}, 'MOBILIZE');
  for (const u of Object.keys(ID)) T[u] = await tokenFor('pv_' + u, 'Clave#2026x');
  T.admin = await tokenFor('admin', MASTER_PASSWORD);
});
const acceso = async (t) => { const r = await request(app).get('/api/orlant/gestion/acceso').set({ Authorization: 'Bearer ' + t }); return r.status === 200 ? r.body : r.status; };

// Lo que la ventana usa del navegador y el DOM mínimo no trae.
Object.assign(Nodo.prototype, {
  attachShadow() { const s = new Nodo('sombra', this.documento); s.parentElement = this; s.getElementById = (id) => s.querySelector('#' + id); this.shadowRoot = s; return s; },
  cloneNode() { const n = new Nodo(this.tagName, this.documento); n.atributos = Object.assign({}, this.atributos); return n; },
  replaceWith(n) { const p = this.parentElement; n.parentElement = p; p.hijos = p.hijos.map((h) => (h === this ? n : h)); this.parentElement = null; },
});
// responde: lo que contesta /acceso (un objeto, un error o una función). usuario: null = el administrador completo.
function abrir(usuario, responde, falla = {}) {
  const d = pagina(), hechos = [], vigias = [];
  d.title = 'InConexion'; d.body.innerHTML = VENTANA;
  const crearApp = (k, extra) => (root, api, abierto) => { hechos.push('crear ' + k); w.apis[k] = api; w.abiertos[k] = abierto;
    return Object.assign({ iniciar: async () => { hechos.push('leer ' + k); if (falla[k]) throw falla[k]; }, vista: () => 'x', activar() {} }, extra); };
  const gestion = (k) => ({ alMostrar: async () => { hechos.push('volver ' + k); }, silenciar: () => hechos.push('callar ' + k), apagar: () => hechos.push('apagar ' + k) });
  const w = { console, setTimeout, encodeURIComponent, module: undefined, document: d, esc: (s) => String(s), currentUser: usuario, isFullAdmin: () => usuario === null || w.currentUser === null, showToast: (t) => hechos.push('aviso ' + t), apis: {}, abiertos: {},
    Acciones: { escuchar() {} }, asegurarXLSX: async () => {}, MutationObserver: class { constructor(f) { this.f = f; } observe(n) { vigias.push({ f: this.f, n }); } },
    apiRequest: async (m, u) => { hechos.push(m + ' ' + u); const r = typeof responde === 'function' ? await responde() : responde; if (r instanceof Error) throw r; return r; },
    STA_MARKUP: '<div class="sta-app">PRIVSTA</div>', INAORD_MARKUP: '<div id="inaCargando"></div>PRIVCASO', CORREO_MARKUP: '<div id="coCargando"></div>PRIVCORREO',
    staCrearApp: crearApp('sta', { silenciar: () => hechos.push('callar sta') }), inaordCrearApp: (root, api, mod, abierto) => crearApp(mod, gestion(mod))(root, api, abierto),
    correoCrearApp: (root, api, abierto) => { const a = crearApp('correo', gestion('correo'))(root, api, abierto); delete a.silenciar; return a; } };
  w.window = w; vm.createContext(w);
  for (const f of ['orlant-sta.js', 'orlant-inaord.js', 'orlant-correo.js']) vm.runInContext(leer('js', f), w, { filename: f });
  const el = (id) => d.getElementById(id), se = (id) => !el(id).classList.contains('hidden');
  return { w, d, hechos, vigias, el, ultimos: () => hechos.splice(0).filter((x) => !x.startsWith('GET ')),
    abierta: () => el('sta-overlay').classList.contains('show'), barra: () => se('io-tabs'), sub: () => el('sta-sub').textContent,
    pestanas: () => d.querySelectorAll('.io-tab-btn').filter((b) => !b.classList.contains('hidden')).map((b) => b.hijos[0]),
    aLaVista: () => ['sta', 'ina', 'ord', 'correo'].filter((t) => se(t + '-host')).join(), marcada: () => d.querySelectorAll('.io-tab-btn.on').map((b) => b.id.slice(7)).join() };
}
const SUP = { id: 1, rol: 'SUPERVISOR', perms: { supervisa_ORLANT: true } }, ASE = { id: 7, rol: 'ASESOR', asesorCampana: 'ORLANT', perms: {} };
const error = (status, m) => Object.assign(new Error(m || 'x'), { status });

test('el servidor dice las pestañas de cada quien; el correo de la asesora, solo si está activa', async () => {
  const todo = { rol: 'supervisor', sta: true, modulos: ['ina', 'ord'], correo: true };
  assert.deepEqual([await acceso(T.admin), await acceso(T.sup)], [todo, todo]);
  assert.deepEqual([await acceso(T.cli), await acceso(T.ger), await acceso(T.otro), await acceso(T.m)], [403, 403, 403, 403]);
  assert.deepEqual(await acceso(T.a), { rol: 'asesor', sta: true, modulos: [], correo: false });
  CORREO.activar(db, { id: ID.a, activo: true, por: 'prueba' }); INA.habilitarAsesora(db, 'ord', ID.b, 'prueba');
  assert.deepEqual([await acceso(T.a), await acceso(T.b)], [{ rol: 'asesor', sta: true, modulos: [], correo: true }, { rol: 'asesor', sta: true, modulos: ['ord'], correo: false }]);
  CORREO.activar(db, { id: ID.a, activo: false, por: 'prueba' });
  assert.equal((await acceso(T.a)).correo, false, 'al desactivarla, deja de verla');
  // La ruta de antes sigue, para una página abierta antes del cambio.
  assert.deepEqual((await request(app).get('/api/orlant/correo/acceso').set({ Authorization: 'Bearer ' + T.sup })).body, { rol: 'supervisor', activo: true });
});

test('quien gestiona: las cuatro pestañas de una vez, y cada base se lee al entrar a su pestaña', async () => {
  for (const [quien, token] of [[SUP, T.sup], [null, T.admin]]) {
    const V = abrir(quien, await acceso(token)), p = V.w.openOrlantSta();
    assert.deepEqual([V.abierta(), V.barra(), V.pestanas(), V.aLaVista(), V.sub()], [true, true, TODAS, 'sta', 'Cargando…'], 'sin esperar al servidor');
    await p; await vuelta();
    assert.deepEqual([V.ultimos(), V.marcada(), V.sub()], [['crear sta', 'leer sta'], 'sta', 'ORLANT · Base, asignación y tipificaciones']);
    await V.w.inaordMostrar('correo');
    assert.deepEqual([V.ultimos(), V.aLaVista(), V.marcada(), V.sub()], [['crear correo', 'leer correo'], 'correo', 'correo', 'ORLANT · Asesores, campos y registros']);
    assert.deepEqual([V.w.abiertos.correo(), V.w.abiertos.sta()], [true, true]);
    await V.w.inaordMostrar('ina'); await V.w.inaordMostrar('correo'); await V.w.inaordMostrar('sta');
    assert.deepEqual(V.ultimos(), ['crear ina', 'leer ina', 'volver correo'], 'la STA, ya leída, no se vuelve a pedir');
    assert.equal(V.w.abiertos.correo(), false, 'correo no se dibuja a escondidas');
    // Se cierra y se vuelve a abrir: queda donde estaba, y lo que se ve se lee otra vez.
    await V.w.inaordMostrar('correo'); V.w.closeOrlantSta();
    assert.deepEqual([V.abierta(), V.ultimos()], [false, ['volver correo', 'callar ina']]);
    await V.w.openOrlantSta(); await vuelta();
    assert.deepEqual([V.ultimos(), V.aLaVista()], [['volver correo'], 'correo']);
    await V.w.inaordMostrar('sta'); assert.deepEqual(V.ultimos(), ['leer sta']);
  }
});

test('los enlaces de antes: «Gestión correo» y los botones «Ir a…» abren su pestaña, sin cargar la base de la STA', async () => {
  for (const [ir, tab] of [[(w) => w.openOrlantCorreo(), 'correo'], [(w) => w.openOrlantGestion('correo'), 'correo'], [(w) => w.openOrlantGestion('ina'), 'ina'], [(w) => w.openOrlantGestion('ord'), 'ord'], [(w) => w.openOrlantGestion('sta'), 'sta']]) {
    const V = abrir(SUP, { rol: 'supervisor', sta: true, modulos: ['ina', 'ord'], correo: true });
    await ir(V.w); await vuelta();
    assert.deepEqual([V.abierta(), V.aLaVista(), V.pestanas(), V.ultimos()], [true, tab, TODAS, ['crear ' + tab, 'leer ' + tab]]);
  }
  // La asesora, igual, si la tiene; si no, queda en la primera que sí ve.
  for (const [correo, tab] of [[true, 'correo'], [false, 'sta']]) {
    const V = abrir(ASE, { rol: 'asesor', sta: true, modulos: [], correo });
    await V.w.openOrlantCorreo(); await vuelta();
    assert.deepEqual([V.aLaVista(), V.barra()], [tab, correo]);
  }
});

test('la asesora: sin nada más, la STA como siempre (sin barra); con correo, dos pestañas; con todo, sus bandejas se abren solas', async () => {
  const ve = async (modulos, correo) => { const V = abrir(ASE, { rol: 'asesor', sta: true, modulos, correo }); await V.w.openOrlantSta(); await vuelta(); return V; };
  let V = await ve([], false);
  assert.deepEqual([V.barra(), V.aLaVista(), V.ultimos(), V.sub()], [false, 'sta', ['crear sta', 'leer sta'], 'ORLANT · Mis casos']);
  V = await ve([], true);
  assert.deepEqual([V.barra(), V.pestanas(), V.ultimos()], [true, ['STA', 'Gestión correo'], ['crear sta', 'leer sta']], 'correo se lee al entrar');
  await V.w.inaordMostrar('correo'); assert.equal(V.sub(), 'ORLANT · Mis correos');
  // Le toca volver a llamar en la STA mientras está en correo: el botón lo dice.
  const aviso = () => !V.d.querySelector('#io-tab-sta .io-tab-aviso').classList.contains('hidden');
  assert.equal(aviso(), false);
  const caja = new Nodo('div', V.d); caja.id = 'alertaRell'; V.el('sta-host').shadowRoot.appendChild(caja);
  V.vigias.filter((x) => x.n === V.el('sta-host').shadowRoot).forEach((x) => x.f());
  assert.equal(aviso(), true); await V.w.inaordMostrar('sta'); assert.equal(aviso(), false, 'al entrar, ya no hace falta');
  V = await ve(['ina', 'ord'], true);
  assert.deepEqual([V.pestanas(), V.ultimos()], [TODAS, ['crear sta', 'leer sta', 'crear ina', 'leer ina', 'crear ord', 'leer ord']]);
});

test('quien solo puede ver Gestión correo entra y ve solo esa pestaña; la STA ni se pide', async () => {
  const V = abrir(ASE, { rol: 'asesor', sta: false, modulos: [], correo: true });
  await V.w.openOrlantSta(); await vuelta();
  assert.deepEqual([V.barra(), V.pestanas(), V.aLaVista(), V.sub(), V.hechos], [true, ['Gestión correo'], 'correo', 'ORLANT · Mis correos', ['GET /orlant/gestion/acceso', 'crear correo', 'leer correo']]);
  // Se la quitan con la ventana abierta: no le queda ninguna y se cierra.
  V.w.apis.correo.sinAcceso();
  assert.deepEqual([V.abierta(), V.el('correo-host').shadowRoot, V.hechos.slice(-2)], [false, undefined, ['apagar correo', 'aviso Ya no tienes acceso a Gestión correo']]);
});

test('le quitan una pestaña con la ventana abierta: se borra de la página y pasa a la STA; a quien gestiona, se le quitan todas', async () => {
  const V = abrir(ASE, { rol: 'asesor', sta: true, modulos: ['ina'], correo: true });
  await V.w.openOrlantCorreo(); await vuelta(); V.ultimos();
  V.w.apis.correo.sinAcceso();
  assert.deepEqual([V.pestanas(), V.aLaVista(), V.ultimos(), V.el('correo-host').shadowRoot], [['STA', 'Inasistencia'], 'sta', ['apagar correo', 'aviso Ya no tienes acceso a Gestión correo'], undefined]);
  // Una respuesta que llega después, de la app que ya se borró, no hace nada.
  V.w.apis.correo.sinAcceso(); assert.deepEqual(V.ultimos(), []);
  const S = abrir(SUP, { rol: 'supervisor', sta: true, modulos: ['ina', 'ord'], correo: true });
  await S.w.openOrlantGestion('ina'); await S.w.inaordMostrar('correo'); await vuelta(); S.ultimos();
  S.w.apis.correo.sinAcceso();
  assert.deepEqual([S.pestanas(), S.ultimos()], [['STA'], ['apagar ina', 'apagar correo', 'aviso Ya no tienes acceso a Gestión correo', 'crear sta', 'leer sta']]);
  // Y si el servidor ya no le deja ver nada, la ventana se cierra.
  const N = abrir(SUP, error(403)); await N.w.openOrlantSta(); await vuelta();
  assert.ok(!N.abierta() && N.hechos.includes('aviso Ya no tienes acceso a ' + NOMBRE));
});

test('sin conexión: la asesora sigue con su STA y se le avisa; una app que falla ofrece reintentar', async () => {
  const V = abrir(ASE, error(undefined, 'Sin conexión')); await V.w.openOrlantSta(); await vuelta();
  assert.deepEqual([V.aLaVista(), V.barra(), V.ultimos()], ['sta', false, ['aviso No se pudo revisar qué pestañas puedes ver: Sin conexión', 'crear sta', 'leer sta']]);
  const falla = { correo: error(500, 'Sin conexión'), sta: error(500, 'Sin conexión') }, S = abrir(SUP, { rol: 'supervisor', sta: true, modulos: ['ina', 'ord'], correo: true }, falla);
  await S.w.openOrlantCorreo(); await vuelta();
  assert.match(S.el('correo-host').shadowRoot.getElementById('coCargando').innerHTML, /No se pudo abrir Gestión correo: Sin conexión[\s\S]*data-onclick="inaordMostrar\('correo'\)">Reintentar/);
  delete falla.correo; S.ultimos(); await S.w.inaordMostrar('correo'); assert.deepEqual(S.ultimos(), ['leer correo']);
  await S.w.inaordMostrar('sta'); assert.ok(S.ultimos().includes('aviso No se pudo abrir la STA: Sin conexión'));
  delete falla.sta; await S.w.inaordMostrar('sta'); assert.deepEqual([S.ultimos(), S.sub()], [['leer sta'], 'ORLANT · Base, asignación y tipificaciones'], 'al volver a tocarla, se intenta otra vez');
});

test('al salir de la sesión, o si entra otra persona, no queda nada de la anterior en ninguna pestaña', async () => {
  const V = abrir(SUP, { rol: 'supervisor', sta: true, modulos: ['ina', 'ord'], correo: true });
  await V.w.openOrlantSta(); for (const t of ['ina', 'ord', 'correo']) await V.w.inaordMostrar(t);
  const quedan = () => ['sta', 'ina', 'ord', 'correo'].filter((t) => V.el(t + '-host').shadowRoot);
  assert.deepEqual(quedan(), ['sta', 'ina', 'ord', 'correo']); V.ultimos();
  const vieja = V.w.abiertos.sta;
  V.w.inaordAlSalir();
  assert.deepEqual([quedan(), V.ultimos()], [[], ['apagar ina', 'apagar ord', 'apagar correo', 'callar sta']]);
  V.w.inaordAlSalir(); assert.deepEqual(V.ultimos(), [], 'sin nada abierto no hace nada');
  // Entra otra persona sin recargar la página: empieza de cero.
  V.w.currentUser = { id: 9, rol: 'ASESOR', asesorCampana: 'ORLANT', perms: {} };
  await V.w.openOrlantSta(); await vuelta();
  assert.deepEqual([V.ultimos()[0], V.w.abiertos.sta(), vieja()], ['crear sta', true, false], 'la app de la persona anterior ya no responde');
});

test('la página: el nombre nuevo en la tarjeta, el título y el portal; Gestión correo ya no va suelta', () => {
  assert.match(VENTANA, new RegExp('<h2 id="sta-title">' + NOMBRE + '</h2>'));
  assert.ok(VENTANA.includes('Fin de ' + NOMBRE) && VENTANA.includes('id="io-tabs" aria-label="' + NOMBRE + '"'));
  assert.deepEqual([...VENTANA.matchAll(/id="io-tab-(\w+)" aria-controls="(\w+)-host" data-onclick="inaordMostrar\('(\w+)'\)">([^<]+)</g)].map((m) => m.slice(1, 5).join(':')),
    ['sta:sta:sta:STA', 'ina:ina:ina:Inasistencia', 'ord:ord:ord:Ordenamiento 3P', 'correo:correo:correo:Gestión correo']);
  const portal = HTML.slice(HTML.indexOf('id="asesor-sidebar-menu"')); // el portal de la asesora: un solo botón
  assert.match(portal, new RegExp('id="asesor-menu-sta-li" class="hidden"><a id="asesor-menu-sta"[^>]*data-onclick="openOrlantSta\\(\\)">[\\s\\S]{0,240}</svg></span> ' + NOMBRE + '</a></li>'));
  const nucleo = leer('js', 'dashboards-core.js');
  assert.match(nucleo, new RegExp("key: 'sta', label: '" + NOMBRE + "', sub: '[^']*Gestión correo', icon: 'i-phone', accion: 'openOrlantSta'"));
  const todo = [HTML, nucleo, ...['js/session.js', 'js/ver-como.js', 'js/cerrar-ventanas.js', 'css/styles.css', 'css/version-nueva.css'].map((f) => leer(f))].join('\n');
  assert.doesNotMatch(todo, /correo-overlay|correo-modal|asesor-menu-correo|correoVeTarjeta|correoPortal|correoAlSalir|STA, Inasistencia y Ordenamiento 3P/);
  // Las cuatro son pestañas para el teclado y el lector de pantalla.
  assert.match(leer('js', 'a11y-teclado.js'), /SEL_TABLIST = '[^']*\.io-tabs[^']*';\n\s*var SEL_TAB = '[^']*\.io-tab-btn/);
});
