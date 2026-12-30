// fase273-sura-sin-destello.test.js — Fase 273 (punto 5 de Edwin, 06/11): al
// abrir el tablero de SURA se veia ~2 s «Cargar información» (p1, la pestaña
// activa del marcado del HTML de Edwin) mientras llegaban el resumen y las
// bases. Ahora, hasta aplicar los permisos, solo un indicador de carga; si la
// carga falla, un mensaje (nunca «Cargar información»). No depende del rol.
//
// Corre el openSuraTeleventas REAL (public/js/sura-televentas.js) contra un DOM
// minimo que imita el marcado (pestañas p1 «on» + p9, secciones p1 visible y
// p9 oculta) y aplica la regla del <style> en linea (.wrap.stv-cargando oculta
// todo menos el indicador). La API es lenta (300 ms por pedido) y los datos
// son inventados. Con el codigo de antes de la Fase 273 esta prueba falla:
// durante la espera queda visible p1.
'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const SRC = fs.readFileSync(path.join(__dirname, '..', '..', 'public', 'js', 'sura-televentas.js'), 'utf8');
const LENTO_MS = 300;
const plazo = (f, ms) => { const t = setTimeout(f, ms); if (ms > 20000) t.unref(); return t; }; // el vigilante de un minuto no deja el archivo esperando si una prueba falla

function clases(inicial) {
  const s = new Set(inicial || []);
  return { add: (c) => s.add(c), remove: (c) => s.delete(c), contains: (c) => s.has(c), toggle: (c, on) => { const v = on === undefined ? !s.has(c) : !!on; if (v) s.add(c); else s.delete(c); return v; }, _s: s };
}
function el(tag, props) {
  return Object.assign({ tag, hidden: false, children: [], classList: clases(), dataset: {}, attrs: {}, textContent: '', innerHTML: '',
    setAttribute(k, v) { this.attrs[k] = v; }, set className(v) { this.classList = clases(String(v).split(/\s+/)); },
    get lastChild() { return { set textContent(v) { this._t = v; } }; },
    appendChild(n) { this.children.push(n); return n; }, addEventListener(t, f) { this['al_' + t] = f; } }, props);
}

// DOM minimo del tablero: lo que importa es que p1 nace visible y «on».
function montarMarcado(root) {
  const wrap = el('div'); wrap.classList = clases(['wrap']);
  const tab = (p, on) => { const t = el('button', { dataset: { p } }); t.classList = clases(on ? ['tab', 'on'] : ['tab']); return t; };
  const tabs = [tab('p1', true), tab('p9'), tab('p2')];
  const sec = (p, hidden) => el('section', { id: p, hidden });
  const secs = [sec('p1', false), sec('p9', true), sec('p2', true)];
  const header = el('header', { children: tabs });
  wrap.children = [header].concat(secs);
  // El clic de la app: la pestaña elegida queda «on» y solo su seccion visible.
  tabs.forEach((t) => { t.click = () => { tabs.forEach((x) => x.classList.toggle('on', x === t)); secs.forEach((s) => { s.hidden = s.id !== t.dataset.p; }); }; });
  wrap.querySelector = (sel) => (sel === '.stv-cargando-ind' ? wrap.children.find((c) => c.classList.contains('stv-cargando-ind')) || null : null);
  wrap.insertBefore = (n) => { wrap.children.unshift(n); };
  root._wrap = wrap; root._tabs = tabs; root._secs = secs;
}

// ¿Que seccion se ve? Aplica el `hidden` y la regla en linea de la Fase 273.
function visibles(root) {
  const wrap = root._wrap;
  const ocultaPorCarga = (c) => wrap.classList.contains('stv-cargando') && !c.classList.contains('stv-cargando-ind') &&
    /\.wrap\.stv-cargando>\*:not\(\.stv-cargando-ind\)\{display:none!important\}/.test(SRC);
  return {
    secciones: root._secs.filter((s) => !s.hidden && !ocultaPorCarga(s)).map((s) => s.id),
    pestanaOn: ocultaPorCarga(wrap.children.find((c) => c.tag === 'header')) ? null : (root._tabs.find((t) => t.classList.contains('on')) || {}).dataset.p,
    indicador: wrap.classList.contains('stv-cargando') ? (wrap.children.find((c) => c.classList.contains('stv-cargando-ind')) || {}).lastChild : null,
    cargando: wrap.classList.contains('stv-cargando'),
  };
}

function sandbox({ perm, falla }) {
  const textos = { 'stv-title': el('h2'), 'stv-sub': el('p') };
  const overlay = el('div'); overlay.classList = clases();
  const root = {
    // Con `_hojas` (30/12/2026), cada vez que se arma hay una hoja de estilos nueva y la prueba dice cuándo llega o falla.
    set innerHTML(v) { montarMarcado(this); if (this._hojas) this._hojas.push(this._hoja = { oye: {}, addEventListener(t, f) { (this.oye[t] = this.oye[t] || []).push(f); }, pasa(t) { (this.oye[t] || []).forEach((f) => f()); } }); },
    querySelector(sel) { return sel === 'link' ? this._hoja || null : sel === '.wrap' ? this._wrap : sel === '.tab.on' ? this._tabs.find((t) => t.classList.contains('on')) : sel === '.tab:not([hidden])' ? this._tabs.find((t) => !t.hidden) : null; },
    querySelectorAll(sel) { return sel === '.tab' ? this._tabs : []; },
  };
  const pedidos = [];
  const red = { falla }; // se puede arreglar a mitad de la prueba (30/12/2026: «Reintentar»)
  const ctx = {
    console, setTimeout: plazo, clearTimeout, AbortController,
    window: {},
    document: {
      body: { style: {} },
      getElementById: (id) => (id === 'stv-overlay' ? overlay : textos[id] || null),
      createElement: (t) => el(t),
    },
    STV_MARKUP: '<div class="wrap">…</div>',
    showToast: () => {},
    // API lenta con datos inventados (resumen + 2 bases de ventas).
    apiRequest: (metodo, ruta) => new Promise((res, rej) => setTimeout(() => {
      pedidos.push(metodo + ' ' + ruta);
      if (red.falla) return rej(new Error('sin red'));
      res(/resumen$/.test(ruta) ? Object.assign({ bases: [{ tipo: 'ventas', mes: '2026-09' }, { tipo: 'ventas', mes: '2026-10' }], config: {} }, perm) : { filas: [['Asesor 1', 3]] });
    }, LENTO_MS)),
    // La app real necesita el DOM completo; aqui solo su cargar(): resumen y bases por la API.
    stvCrearApp: (r, api) => ({ cargar: async () => { const R = await api.resumen(); await Promise.all(R.bases.map((b) => api.base(b.tipo, b.mes))); return R; } }),
  };
  vm.createContext(ctx);
  vm.runInContext(SRC, ctx, { filename: 'sura-televentas.js' });
  ctx._stv.host = {}; ctx._stv.root = root; // como si _stvCrearHost ya hubiera corrido
  ctx.avisos = []; // 30/12/2026: el aviso de abajo (su DOM se prueba en sura-internet-lento-30dic)
  ctx._stvAviso = (r, clave, texto, reintentar) => { ctx.avisos.push([clave, texto, !!reintentar]); };
  return { ctx, root, textos, pedidos, red };
}

const ROLES = {
  administrador: { pestanas: ['p1', 'p9', 'p2'], puedeEditar: true },
  supervisor: { pestanas: ['p9', 'p2'], puedeEditar: false },
  reportes: { pestanas: ['p9', 'p2'], puedeEditar: false },
};

for (const [rol, perm] of Object.entries(ROLES)) {
  test(`${rol}: con la API lenta nunca se ve «Cargar información»; primero el indicador, luego el tablero`, async () => {
    const { ctx, root, textos, pedidos } = sandbox({ perm });
    const abierto = ctx.openSuraTeleventas('SURA');
    // Mitad de la espera (resumen pedido, bases todavia no).
    await new Promise((r) => setTimeout(r, LENTO_MS / 2));
    let v = visibles(root);
    assert.deepEqual(v.secciones, [], 'mientras carga no se ve ninguna seccion (antes: p1, «Cargar información»)');
    assert.equal(v.pestanaOn, null, 'ni las pestañas');
    assert.ok(v.cargando && v.indicador, 'se ve el indicador de carga');
    assert.equal(textos['stv-sub'].textContent, 'Cargando…');
    // Despues del resumen, mientras llegan las bases: sigue el indicador.
    await new Promise((r) => setTimeout(r, LENTO_MS));
    v = visibles(root);
    assert.deepEqual(v.secciones, [], 'sigue sin verse nada mientras llegan las bases');
    await abierto;
    assert.equal(pedidos.length, 3, 'resumen + 2 bases');
    v = visibles(root);
    assert.equal(v.cargando, false, 'el indicador se quita');
    assert.deepEqual(v.secciones, ['p9'], 'sale el tablero en Cumplimiento');
    assert.equal(v.pestanaOn, 'p9');
    assert.equal(root._tabs[0].hidden, true, '«Cargar información» sigue fuera del tablero (Fase 242)');
  });
}

test('si la carga falla: mensaje de error con «Reintentar», sin pestañas y sin «Cargar información»', async () => {
  const { ctx, root, red } = sandbox({ perm: ROLES.administrador, falla: true });
  await ctx.openSuraTeleventas('SURA');
  const v = visibles(root);
  assert.deepEqual(v.secciones, []);
  assert.equal(v.pestanaOn, null);
  const ind = root._wrap.children[0];
  assert.ok(ind.classList.contains('stv-error'), 'indicador en modo error (sin spinner)');
  const boton = ind.children.find((n) => n.tag === 'button');
  assert.equal(boton && boton.textContent, 'Reintentar');
  red.falla = false; // vuelve internet
  boton.al_click();
  await new Promise((r) => setTimeout(r, LENTO_MS / 2));
  assert.ok(visibles(root).cargando && !root._wrap.children[0].classList.contains('stv-error'), 'al reintentar vuelve a decir que está cargando');
  await new Promise((r) => setTimeout(r, LENTO_MS * 3));
  assert.deepEqual(visibles(root).secciones, ['p9'], 'y sale el tablero');
});

// 30/12/2026: sin conexión al abrir, «Reintentar» traía los datos, pero no la hoja de estilos ni los íconos: el navegador no los vuelve a pedir.
test('si no llega la hoja de estilos no sale sin diseño, y «Reintentar» arma todo de cero', async () => {
  const { ctx, root } = sandbox({ perm: ROLES.administrador }), hojas = root._hojas = [], apis = [], pausa = (ms) => new Promise((r) => setTimeout(r, ms));
  ctx.stvCrearApp = (r, api) => { apis.push(api); return { cargar: async (al) => { const R = await api.resumen(); if (al.primero) al.primero(R); await Promise.all(R.bases.map((b) => api.base(b.tipo, b.mes))); return R; } }; };
  const abierto = ctx.openSuraTeleventas('SURA'), ind = () => root._wrap.children[0];
  await pausa(LENTO_MS * 2.5);
  assert.deepEqual([visibles(root).secciones, visibles(root).cargando], [[], true], 'con todos los datos y sin la hoja, sigue cargando');
  hojas[0].pasa('error');
  await abierto;
  assert.ok(visibles(root).cargando && ind().classList.contains('stv-error'));
  ind().children.find((n) => n.textContent === 'Reintentar').al_click();
  assert.deepEqual([hojas.length, apis.length, apis[0].fin.aborted, apis[1].fin.aborted], [2, 2, true, false], 'otra hoja y otro tablero; el de antes se cierra');
  await pausa(LENTO_MS * 1.5);
  assert.deepEqual(visibles(root).secciones, [], 'ya están las ventas livianas, pero la hoja no');
  hojas[1].pasa('load');
  await pausa(5);
  assert.deepEqual([visibles(root).secciones, root._wrap.classList.contains('stv-parcial')], [['p9'], true], 'llega la hoja y se ve lo que ya había');
  await pausa(LENTO_MS);
  assert.deepEqual([visibles(root).secciones, root._wrap.classList.contains('stv-parcial'), ctx.avisos.at(-1)], [['p9'], false, ['carga', null, false]]);
  const otra = ctx.openSuraTeleventas('SURA');
  assert.equal(hojas.length, 2, 'ya visto una vez, al volver a abrir no se arma otra vez');
  await otra;
});

test('si la hoja de estilos llega de última, el tablero sale completo de una vez', async () => {
  const { ctx, root } = sandbox({ perm: ROLES.administrador }), hojas = root._hojas = [], abierto = ctx.openSuraTeleventas('SURA');
  await new Promise((r) => setTimeout(r, LENTO_MS * 2.5));
  assert.ok(visibles(root).cargando);
  hojas[0].pasa('load');
  await abierto;
  assert.deepEqual([visibles(root).secciones, visibles(root).cargando, root._wrap.classList.contains('stv-parcial'), ctx.avisos.at(-1)], [['p9'], false, false, ['carga', null, false]]);
});

test('Cargar datos: si no llega la hoja de estilos lo dice, y al reintentar se arma de cero', async () => {
  const { ctx, root } = sandbox({ perm: ROLES.administrador }), hojas = root._hojas = [], apis = [], crea = ctx.stvCrearApp, host = {};
  Object.assign(ctx, { _stvPrepararHost: () => root, _stvSincronizarTema() {}, _stvAnioCargaWrap: () => ({ querySelector: () => null }), stvCrearApp: (r, api, abierto) => { apis.push(api); return crea(r, api, abierto); } });
  const primera = ctx.stvMontarCarga(host, 'SURA');
  hojas[0].pasa('error');
  await assert.rejects(primera, /No se pudo conectar con el servidor/);
  const segunda = ctx.stvMontarCarga(host, 'SURA');
  assert.deepEqual([hojas.length, apis.length, apis[0].fin.aborted, apis[1].fin.aborted], [2, 2, true, false]);
  hojas[1].pasa('load');
  assert.ok(await segunda);
  const tercera = ctx.stvMontarCarga(host, 'SURA');
  assert.equal(hojas.length, 2, 'ya cargado una vez, no se arma otra vez');
  assert.ok(await tercera);
});

test('si la conexión se queda quieta (sin error), ofrece «Reintentar» y lo que llegue después sigue sirviendo', async () => {
  const { ctx, root } = sandbox({ perm: ROLES.administrador });
  assert.equal(ctx.STV_QUIETA_MS, 60000);
  ctx.STV_QUIETA_MS = LENTO_MS / 3;
  const carga = ctx.openSuraTeleventas('SURA'), ind = () => root._wrap.children[0];
  await new Promise((r) => setTimeout(r, LENTO_MS / 1.5));
  assert.ok(ind().classList.contains('stv-error') && ind().children.some((n) => n.textContent === 'Reintentar'), 'primera vez: en el indicador');
  await carga;
  assert.deepEqual(visibles(root).secciones, ['p9'], 'lo que venía bajando no se cortó');
  const otra = ctx.openSuraTeleventas('SURA');
  await new Promise((r) => setTimeout(r, LENTO_MS / 1.5));
  assert.deepEqual(ctx.avisos.at(-1), ['carga', 'La conexión está muy lenta o se cortó. Ves los datos de la última vez que cargaron.', true], 'al volver a abrir: en el aviso');
  await otra;
  assert.deepEqual(ctx.avisos.at(-1), ['carga', null, false]);
  await new Promise((r) => setTimeout(r, LENTO_MS));
  assert.deepEqual(ctx.avisos.at(-1), ['carga', null, false], 'ya cargado, no vuelve a salir');
});

test('si carga a tiempo, el aviso de conexión lenta no sale después (el vigilante se apaga al terminar)', async () => {
  const { ctx, root } = sandbox({ perm: ROLES.administrador });
  ctx.STV_QUIETA_MS = LENTO_MS * 3; // más de lo que tarda la carga (dos pedidos): al terminar, todavía no ha sonado
  for (const vez of ['la primera vez', 'al volver a abrir']) {
    await ctx.openSuraTeleventas('SURA');
    ctx.avisos.length = 0;
    await new Promise((r) => setTimeout(r, LENTO_MS * 2.5));
    assert.deepEqual(ctx.avisos, [], vez);
    assert.ok(!root._wrap.children[0].classList.contains('stv-error'), vez);
    assert.deepEqual(visibles(root).secciones, ['p9'], vez);
  }
});

test('al cerrar sesión el tablero se desarma: quien entra después lo arma de cero, y lo que venía en camino no cuenta', async () => {
  const { ctx, root, pedidos } = sandbox({ perm: ROLES.administrador }), apis = [], crea = ctx.stvCrearApp, pausa = (ms) => new Promise((r) => setTimeout(r, ms));
  const host = (n) => ({ n, cloneNode(hijos) { assert.equal(hijos, false); return { n: n + ', vacío' }; }, replaceWith(x) { this.queda = x; } }), H = host('tablero'), C = host('Cargar datos');
  const anio = { innerHTML: '<option>2025</option>' };
  ctx.document.querySelectorAll = (s) => { assert.equal(s, '.stv-anio select'); return [anio]; };
  ctx.stvCrearApp = (r, api, abierto) => { apis.push(api); return crea(r, api, abierto); };
  ctx._stv.host = H;
  let llega;
  Object.assign(ctx._stvCarga, { host: C, root, cliente: 'SURA', listo: true, api: { cerrar() { apis.push('cerrada'); } }, app: { cargar: () => new Promise((r) => { llega = r; }) } });
  await ctx.openSuraTeleventas('SURA');
  assert.deepEqual(visibles(root).secciones, ['p9']);
  const enCamino = ctx.openSuraTeleventas('SURA'), enCargar = ctx.stvMontarCarga(C, 'SURA'); // los vuelve a abrir y sale antes de que terminen
  await pausa(LENTO_MS / 3);
  ctx.stvAlSalir();
  assert.deepEqual([H.queda.n, C.queda.n], ['tablero, vacío', 'Cargar datos, vacío'], 'lo que quede andando escribe en algo que ya no está en la página');
  for (const t of [ctx._stv, ctx._stvCarga]) assert.deepEqual([t.host, t.root, t.app, t.api, t.cliente], [null, null, null, null, null]);
  assert.deepEqual([ctx._stv.listo, ctx._stvCarga.listo, anio.innerHTML, apis[1]], [false, false, '', 'cerrada'], 'tampoco el año elegido');
  const estado = ctx._stvEstadoCarga; let dice = 0;
  ctx._stvEstadoCarga = (...a) => { dice++; return estado(...a); };
  ctx.avisos.length = 0;
  llega({});
  assert.equal(await enCargar, null, 'Cargar datos tampoco sigue');
  await enCamino;
  assert.deepEqual([ctx.avisos, dice], [[], 0], 'la carga vieja ya no dice nada');
  assert.deepEqual(pedidos.slice(-1), ['GET /sura-televentas/SURA/resumen'], 'lo que faltaba bajar ya no se pide');
  assert.equal(apis[0].fin.aborted, true, 'y suelta el teclado');

  ctx._stvCrearHost = () => { ctx._stv.host = host('nuevo'); ctx._stv.root = root; };
  const nueva = ctx.openSuraTeleventas('SURA'); // entra otra persona
  await pausa(LENTO_MS / 2);
  assert.deepEqual([visibles(root).secciones, visibles(root).cargando], [[], true], 'solo el indicador, no lo de antes');
  await nueva;
  assert.deepEqual(visibles(root).secciones, ['p9']);
  assert.equal(apis.length, 3, 'otra app, no la de la persona anterior');
});

test('al volver a abrir, el tablero ya armado se queda a la vista mientras recarga (sin indicador)', async () => {
  const { ctx, root } = sandbox({ perm: ROLES.supervisor });
  await ctx.openSuraTeleventas('SURA');
  const otra = ctx.openSuraTeleventas('SURA');
  await new Promise((r) => setTimeout(r, LENTO_MS / 2));
  assert.deepEqual(visibles(root).secciones, ['p9']);
  assert.equal(visibles(root).cargando, false);
  assert.deepEqual(ctx.avisos.at(-1), ['carga', 'Actualizando los datos…', false], 'y abajo dice que está actualizando (30/12/2026)');
  await otra;
  assert.deepEqual(ctx.avisos.at(-1), ['carga', null, false], 'al terminar, el aviso se quita');
});

test('la regla de carga va en un <style> en linea del Shadow DOM, antes de la hoja externa', () => {
  const ctx = sandbox({ perm: ROLES.supervisor }).ctx;
  const hoja = ctx._stvHojaCss();
  assert.ok(hoja.indexOf('<style>') === 0 && hoja.indexOf('<style>') < hoja.indexOf('<link'), 'el estilo en linea no espera al .css');
  assert.match(hoja, /\.wrap\.stv-cargando>\*:not\(\.stv-cargando-ind\)\{display:none!important\}/);
  assert.match(hoja, /prefers-reduced-motion:reduce/, 'el spinner respeta el movimiento reducido');
});

// ── Tableros genericos (ORLANT, Mobilize, Aurora, HLM): mismo criterio ──
// Corre el openGenericDashboard REAL (extraido de dashboard-generic.js) con la
// API lenta: mientras llega /dashboard/<cliente>, el cuerpo muestra el
// indicador (antes quedaba en blanco), nunca un aviso de «Cargar Datos»; el
// primer dibujo del tablero lo reemplaza. Si falla, queda vacio.
function sandboxGenerico({ falla }) {
  const gsrc = fs.readFileSync(path.join(__dirname, '..', '..', 'public', 'js', 'dashboard-generic.js'), 'utf8');
  const i = gsrc.indexOf('var GD_CARGANDO_HTML');
  const ini = i !== -1 ? i : gsrc.indexOf('async function openGenericDashboard(');
  const fin = gsrc.indexOf('\n}\n', gsrc.indexOf('async function openGenericDashboard(')) + 2;
  const nodos = {};
  const nodo = (id) => (nodos[id] = nodos[id] || { id, innerHTML: '', textContent: '', classList: clases(), style: {} });
  const ctx = {
    setTimeout, _gd: {},
    document: { getElementById: nodo },
    _gdBloquearScrollFondo() {}, _gdObservarAlturaHeader() {}, showToast() {},
    apiRequest: () => new Promise((res, rej) => setTimeout(() => (falla ? rej(new Error('sin red')) : res({ config: { layout: { tabs: [] } }, secciones: {} })), LENTO_MS)),
    _gdBootstrap: async () => { nodo('gd-panels').innerHTML = '<div class="aurora-card">Tráfico de Llamadas</div>'; },
  };
  vm.createContext(ctx);
  vm.runInContext(gsrc.slice(ini, fin), ctx, { filename: 'dashboard-generic.js' });
  return { ctx, nodo };
}

test('tablero generico con la API lenta: indicador mientras carga, nunca «Cargar Datos», y luego el tablero', async () => {
  const { ctx, nodo } = sandboxGenerico({});
  const p = ctx.openGenericDashboard('ORLANT');
  await new Promise((r) => setTimeout(r, LENTO_MS / 2));
  const cuerpo = nodo('gd-panels').innerHTML;
  assert.match(cuerpo, /class="loading-state[^"]*"[^>]*role="status"/, 'indicador de carga (antes: cuerpo en blanco)');
  assert.match(cuerpo, /class="spinner"/);
  assert.doesNotMatch(cuerpo, /Cargar Datos/i);
  await p;
  assert.match(nodo('gd-panels').innerHTML, /Tráfico de Llamadas/, 'el tablero reemplaza al indicador');
});

test('tablero generico: si /dashboard falla, el indicador no se queda pegado', async () => {
  const { ctx, nodo } = sandboxGenerico({ falla: true });
  await ctx.openGenericDashboard('ORLANT');
  assert.equal(nodo('gd-panels').innerHTML, '');
});
