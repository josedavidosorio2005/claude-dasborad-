// tablero-basico-21dic.test.js — Tablero básico de llamadas de entrada de Infondo y Clínica Bivett (pedido escrito del usuario,
// 21/12/2026): los indicadores de Hospital La María (recibidas, contestadas, abandonadas, % de abandono, nivel de servicio, ASA y
// TMO) por día y por mes, solo con datos reales, metas «sin definir» y sin llamadas de salida. Lo ven el administrador, GERENCIA
// (por su rol) y quien supervisa la campaña. Desde el 28/12/2026 «Detalle por día» es una tarjeta más y la Tipificación tiene su sección
// (infondo-bivett-tipificacion-28dic.test.js). Datos y nombres INVENTADOS.
'use strict';
const { test, before, afterEach } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { app, db, request, tokenFor, MASTER_PASSWORD } = require('./helpers');
const TC = require('../tablero-campanas');
const ONS = require('../orlant-nuevo');
const L = require('../../public/js/orlant-nuevo-logic.js');
Object.assign(globalThis, L, require('../../public/js/orlant-nuevo-svg.js'));
const ON = require('../../public/js/orlant-nuevo.js');

const INF = 'INFONDO', BIV = 'CLINICA BIVETT', LE = 'LINEA DE ENTRADA', ASESORA = 'ASESORA INVENTADA 21D';
const PUB = path.join(__dirname, '..', '..', 'public');
const leer = (...f) => fs.readFileSync(path.join(PUB, ...f), 'utf8');
const H = (t) => ({ Authorization: 'Bearer ' + t });
const CLAVE = 'ClavePrueba1234';
let admin;

async function cuenta(rol, perms) {
  const user = 'tb21_' + Math.random().toString(36).slice(2, 9);
  const r = await request(app).post('/api/users').set(H(admin)).send({ nombre: 'Cuenta Inventada ' + user, user, password: CLAVE, rol, perms });
  assert.equal(r.status, 201, JSON.stringify(r.body));
  return tokenFor(user, CLAVE);
}
const get = (url, tk) => (tk ? request(app).get('/api' + url).set(H(tk)) : request(app).get('/api' + url));

before(async () => {
  admin = await tokenFor('admin', MASTER_PASSWORD);
  const F = db.prepare(`INSERT INTO calidad_nivel_servicio_diario (campana, fecha, skillName, totalLlamadas, contestadas, llamadasAbandonadas, serviceLevel20secPct, asaSegundos, ahtSegundos, archivoNombre, cargadoPorNombre, createdAt)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'prueba', 'prueba', '2026-12-21')`);
  for (const c of [INF, BIV]) {
    F.run(c, '2026-11-30', LE, 10, 5, 5, 40, 30, 300);
    F.run(c, '2026-12-01', LE, 100, 80, 20, 60, 10, 200);
    F.run(c, '2026-12-02', LE, 50, 20, 30, null, null, null); // el proveedor no trajo NS, ASA ni TMO
    F.run(c, '2026-12-02', 'PRUEBA', 7, 7, 0, 100, 1, 1); // otro skill: no cuenta
  }
  // Salida y asesora en el CDR: el tablero básico no los trae.
  db.prepare(`INSERT INTO tipificaciones (campana, canal, agente, skill, tipificacion, fecha, tipoInteraccion, duracionSeg, createdAt)
    VALUES (?, 'LLAMADAS', ?, ?, 'VENTA INVENTADA', '2026-12-01 10:00:00', ?, 60, '2026-12-21')`).run(INF, ASESORA, '-', 'outbound_ma');
  db.prepare(`INSERT INTO tipificaciones (campana, canal, agente, skill, tipificacion, fecha, tipoInteraccion, duracionSeg, createdAt)
    VALUES (?, 'LLAMADAS', ?, ?, 'INFORMACION INVENTADA', '2026-12-01 10:00:00', ?, 60, '2026-12-21')`).run(INF, ASESORA, LE, 'inbound');
});
afterEach(() => {
  L.onUsarCampana('ORLANT');
  Object.assign(ON._on, { metrica: null, mes: false, datos: null, skills: [], skillsPor: { call: [], wpp: [] } }); ON._on.f.lineas = [];
  for (const k of ['document', 'TABLEROS_DIRECTOS', 'currentUser', 'isFullAdmin', 'wvPruebaVisible', 'wvPruebaAbrir']) delete globalThis[k];
});

// Abre el tablero de una campaña con lo que entrega el servidor (sin navegador).
function abrir(c, meses) {
  L.onUsarCampana(c);
  Object.assign(ON._on, { canal: 'call', seccion: 'inbound', metrica: null, mes: false, skills: [], skillsPor: { call: [], wpp: [] }, lineasPor: {}, unidad: 'p' });
  Object.assign(ON._on.f, { lineas: [], anio: '', meses: [], dia: '', desde: '', hasta: '' });
  ON.onIniciar(JSON.parse(ONS.datosTexto(db, c)));
  if (meses) ON._on.f.meses = meses;
}
const tarjetas = (html) => [...html.matchAll(/<(button|div)([^>]*class="on-card on-kpi[^"]*"[^>]*)>([\s\S]*?)<\/\1>/g)].map((m) => ({ met: (/data-on-metrica="([^"]+)"/.exec(m[2]) || [])[1] || null, txt: m[3].replace(/<[^>]+>/g, '|').replace(/\|+/g, '|') }));

// ── Servidor ──
test('las dos fichas: la misma ruta en el servidor y en el navegador, básicas, y ORLANT no lo es', () => {
  for (const [c, ruta, nombre] of [[INF, '/infondo/nuevo', 'Infondo'], [BIV, '/bivett/nuevo', 'Clínica Bivett']]) {
    const s = TC.ficha(c), n = L.ON_CAMPANAS[c];
    assert.deepEqual([s.ruta, n.ruta, s.nombre, n.nombre, s.basico, n.basico], [ruta, ruta, nombre, nombre, true, true]);
    assert.deepEqual(n.metas, { n20: null, pb: null }, 'sin metas inventadas');
    assert.deepEqual(n.secciones, ['inbound', 'tipcdr', 'calidad']);
    assert.equal(s.skillEntrada('Línea de  Entrada'), true);
    for (const x of ['PRUEBA', 'LINEA DE ENTRADA 2', '-', '', null]) assert.equal(s.skillEntrada(x), false, String(x));
  }
  assert.ok(!TC.ficha('ORLANT').basico && !L.ON_CAMPANAS.ORLANT.basico);
});

test('datos: solo el Flujo de su línea de entrada; ni salida, ni WhatsApp, ni un asesor, ni el skill de prueba', () => {
  for (const c of [INF, BIV]) {
    const d = ONS.datos(db, null, c);
    assert.deepEqual(Object.keys(d).sort(), ['call', 'campana']);
    assert.equal(d.campana, c);
    assert.deepEqual(d.call.map((r) => [r.s, r.d, r.i, r.a, r.b, r.n20, r.asa, r.aht]), [
      [LE, '2026-11-30', 10, 5, 5, 40, 30, 300], [LE, '2026-12-01', 100, 80, 20, 60, 10, 200], [LE, '2026-12-02', 50, 20, 30, null, null, null]]);
    assert.ok(!ONS.datosTexto(db, c).includes(ASESORA));
  }
});

test('quién lo ve: administrador, GERENCIA por su rol y quien supervisa la campaña; nadie más, aunque la tenga marcada', async () => {
  const marcadas = { ClientesDash: true, Calidad: true, cliente_INFONDO: true, campana_INFONDO: true };
  const T = {
    admin, gerencia: await cuenta('GERENCIA', { ClientesDash: true, cliente_ORLANT: true }), supInf: await cuenta('SUPERVISOR', { supervisa_INFONDO: true }),
    supBiv: await cuenta('SUPERVISOR', { ['supervisa_' + BIV]: true }), supOtra: await cuenta('SUPERVISOR', { supervisa_ORLANT: true }),
    calidad: await cuenta('CALIDAD', marcadas), reportes: await cuenta('REPORTES', marcadas), cliente: await cuenta('CLIENTES_DASH', marcadas), aux: await cuenta('AUX_ADMIN', {}),
  };
  // [datos de Infondo, datos de Bivett, Calidad de Infondo, Calidad de Bivett]
  const espera = { admin: [200, 200, 200, 200], gerencia: [200, 200, 403, 403], supInf: [200, 403, 200, 403], supBiv: [403, 200, 403, 200],
    supOtra: [403, 403, 403, 403], calidad: [403, 403, 403, 403], reportes: [403, 403, 403, 403], cliente: [403, 403, 403, 403], aux: [403, 403, 403, 403] };
  const directos = { admin: [INF, BIV], gerencia: [INF, BIV], supInf: [INF], supBiv: [BIV] };
  for (const [quien, tk] of Object.entries(T)) {
    const r = [];
    for (const u of ['/infondo/nuevo/datos', '/bivett/nuevo/datos', '/infondo/nuevo/calidad', '/bivett/nuevo/calidad']) r.push(await get(u, tk));
    assert.deepEqual(r.map((x) => x.status), espera[quien], quien);
    if (r[0].status === 200) { assert.equal(r[0].body.campana, INF); assert.match(r[0].headers['cache-control'], /no-store/); }
    // Las tarjetas que se abren directo y la «Última actualización» dicen lo mismo que las rutas.
    const cl = (await get('/dashboard/clientes', tk)).body;
    assert.deepEqual(cl.tableros, directos[quien] || [], quien + ': tableros');
    if (quien === 'gerencia') assert.ok(!cl.clientes.includes(INF) && !cl.listaClientes.includes(INF), 'Gerencia: el resto de Infondo sigue sin abrírsele');
  }
  const ua = async (c, tk) => (await get('/dashboard/ultima-actualizacion?campana=' + encodeURIComponent(c), tk)).status;
  assert.deepEqual([await ua(INF, T.gerencia), await ua(BIV, T.gerencia), await ua('MOBILIZE', T.gerencia)], [200, 200, 403]);
  assert.deepEqual([await ua(INF, T.supInf), await ua(BIV, T.supInf), await ua(INF, T.supOtra), await ua(INF, T.calidad)], [200, 403, 403, 200], 'quien ya la veía la sigue viendo');
  // GERENCIA entra a estos dos por su rol, no a ORLANT ni a otra campaña que no tenga.
  const ger2 = await cuenta('GERENCIA', { ClientesDash: true });
  assert.equal((await get('/orlant/nuevo/datos', ger2)).status, 403);
  assert.equal((await get('/monitoreos?campana=INFONDO', ger2)).status, 403);
  // Sin sesión, 401. WhatsApp no existe en estos tableros.
  for (const u of ['/infondo/nuevo/datos', '/bivett/nuevo/calidad']) assert.equal((await get(u)).status, 401, u);
  assert.equal((await get('/infondo/nuevo/simultaneos?colas=X', admin)).status, 404);
});

test('una campaña retirada, o con el tablero apagado, no se abre ni para el administrador', async () => {
  for (const [tabla, col] of [['dashboards_config', 'cliente'], ['clientes_registro', 'nombre']]) {
    const poner = (v) => db.prepare(`UPDATE ${tabla} SET activo = ? WHERE ${col} = ?`).run(v, BIV);
    assert.equal(poner(0).changes, 1, tabla);
    try {
      for (const u of ['datos', 'calidad']) assert.equal((await get('/bivett/nuevo/' + u, admin)).status, 403, tabla + ' ' + u);
      assert.deepEqual((await get('/dashboard/clientes', admin)).body.tableros, [INF], tabla);
    } finally { poner(1); }
    assert.equal((await get('/bivett/nuevo/datos', admin)).status, 200, tabla);
  }
});

// ── Navegador ──
test('siete tarjetas y «Detalle por día», en el orden del pedido y con sus cifras; las metas, «Meta sin definir» y sin semáforo', () => {
  for (const c of [INF, BIV]) {
    abrir(c);
    assert.deepEqual(ON._on.f.meses, ['2026-12'], 'abre en el último mes con datos');
    const html = ON.onKpis(), t = tarjetas(html);
    assert.deepEqual(t.map((x) => x.met), ['i', 'a', 'b', 'pb', 'n20', 'asa', 'aht', 'det']);
    const esperado = [['Llamadas recibidas', '150'], ['Llamadas contestadas', '100', '66,7 % de las recibidas'], ['Llamadas abandonadas', '50'], ['% de abandono', '33,3 %', 'Meta sin definir'],
      ['Nivel de servicio (20 s)', '60,0 %', 'Meta sin definir'], ['ASA', '10 s'], ['TMO / AHT (min)', '3:20'], ['Detalle por día', '|2|', 'Días con llamadas']];
    esperado.forEach((xs, j) => xs.forEach((x) => assert.ok(t[j].txt.replace(/\u00a0/g, ' ').includes(x), c + ' · ' + x + ' en ' + t[j].txt)));
    assert.doesNotMatch(html, /umple|on-kpi--(good|bad|warn)|vermas|Ver más/);
  }
});

test('un indicador que no viene dice «—» y «Sin dato», nunca 0; y no se puede abrir', () => {
  abrir(INF, ['2026-12']); ON._on.f.dia = '2026-12-02';
  const t = tarjetas(ON.onKpis());
  assert.deepEqual(t.map((x) => x.met), ['i', 'a', 'b', 'pb', null, null, null, 'det']);
  for (const x of t.slice(4, 7)) assert.match(x.txt, /—[\s\S]*Sin dato para el periodo/);
  assert.match(t[7].txt, /\|1\|Detalle por día\|Día con llamadas/);
});

test('la pantalla de entrada: filtros, tarjetas y gráfica; la tabla, solo al pulsar «Detalle por día»; sin WhatsApp, salida, línea que elegir ni nada de ORLANT', () => {
  abrir(INF);
  const html = ON.onCanalesHtml() + ON.onInboundHtml();
  const orden = ['on-filtros--flujo', 'on-kpis--ocho', 'on-chart-card'].map((k) => html.indexOf(k));
  orden.forEach((i, j) => assert.ok(i !== -1 && (j === 0 || i > orden[j - 1]), 'orden ' + j));
  assert.doesNotMatch(html, /on-per-tabla/, 'al entrar, sin la tabla');
  assert.match(html, /on-filtros--sin-linea/);
  let todo = html;
  for (const m of ['i', 'a', 'b', 'pb', 'n20', 'asa', 'aht']) for (const mes of [false, true]) {
    Object.assign(ON._on, { metrica: m, mes });
    const g = ON.onGraficaHtml();
    assert.match(g, /class="on-sv"/, m); assert.match(g, /data-on-accion="volver"/); assert.match(g, new RegExp(mes ? 'por mes' : 'por día'));
    assert.doesNotMatch(ON.onInboundHtml(), /on-per-tabla/, m + ': la tabla no va debajo de otro indicador');
    todo += g;
  }
  for (const mes of [false, true]) {
    Object.assign(ON._on, { metrica: 'det', mes });
    const h = ON.onInboundHtml(), g = ON.onGraficaHtml();
    assert.equal(h.split('on-per-tabla').length - 1, 1, 'una sola vez, en el lugar de la gráfica'); assert.doesNotMatch(g, /class="on-sv"/);
    assert.match(g, mes ? /Detalle por mes/ : /Detalle por día/); assert.match(g, /data-on-accion="volver"/); assert.match(g, /data-on-per="mes"/);
    assert.match(h, /on-kpi[^"]* sel"[^>]*data-on-metrica="det"|data-on-metrica="det"[^>]*aria-pressed="true"/);
    todo += h;
  }
  assert.doesNotMatch(todo, /WhatsApp|[Ss]alida|[Oo]utbound|ORLANT|3P|data-on-canal|umple meta|undefined|NaN/);
  assert.match(todo, /Recibidas/); assert.match(todo, /Contestadas/);
  assert.match(todo, /meta sin definir/i);
});

test('la tabla: por día y por mes, con las fórmulas de las tarjetas (nunca un promedio de promedios) y el total del periodo', () => {
  const filas = (h) => [...h.matchAll(/<tr><th scope="row">([^<]*)<\/th>([\s\S]*?)<\/tr>/g)].map((m) => [m[1]].concat([...m[2].matchAll(/<td[^>]*>([^<]*)<\/td>/g)].map((x) => x[1].replace(/\u00a0/g, ' '))));
  abrir(BIV, ['2026-11', '2026-12']);
  const dia = filas(ON.onTablaBasicaHtml());
  assert.equal(dia.length, 4, '3 días y el total');
  assert.deepEqual(dia[1].slice(1), ['100', '80', '20', '20,0 %', '60,0 %', '10 s', '3:20']);
  assert.deepEqual(dia[2].slice(1), ['50', '20', '30', '60,0 %', '—', '—', '—'], 'sin dato: «—», nunca 0');
  ON._on.mes = true;
  const mes = filas(ON.onTablaBasicaHtml());
  assert.deepEqual(mes.map((f) => f[0]), ['Noviembre 2026', 'Diciembre 2026', 'Total']);
  assert.deepEqual(mes[1].slice(1), ['150', '100', '50', '33,3 %', '60,0 %', '10 s', '3:20']);
  // Total: 160 recibidas; NS (40×10 + 60×100) ÷ 110; ASA (30×5 + 10×80) ÷ 85; TMO (300×5 + 200×80) ÷ 85.
  assert.deepEqual(mes[2].slice(1), ['160', '105', '55', '34,4 %', '58,2 %', '11 s', '3:26']);
  assert.deepEqual(dia[3], mes[2], 'el total no depende de cómo se agrupe');
});

test('encabezado: sin logo se ve el nombre; el botón de Wolkvox, solo si esa persona lo puede usar; ORLANT queda igual', () => {
  const cl = (ini) => { const s = new Set(ini); return { s, toggle: (c, on) => (on ? s.add(c) : s.delete(c)) }; };
  const el = { 'on-cliente-logo': { hidden: false, getAttribute: () => 'img/clientes/orlant-logo.png', setAttribute: () => { throw new Error('no cambia el logo'); }, style: {} }, 'on-title': { classList: cl(['sr-only']) }, 'on-wolkvox-btn': { classList: cl(['hidden']) } };
  globalThis.document = { getElementById: (id) => el[id] || null };
  globalThis.wvPruebaVisible = () => true;
  L.onUsarCampana(BIV); ON.onPintarCabecera();
  assert.deepEqual([el['on-title'].textContent, el['on-title'].classList.s.has('sr-only'), el['on-cliente-logo'].hidden, el['on-wolkvox-btn'].classList.s.has('hidden')], ['Clínica Bivett', false, true, false]);
  globalThis.wvPruebaVisible = () => false; ON.onPintarCabecera();
  assert.equal(el['on-wolkvox-btn'].classList.s.has('hidden'), true, 'Gerencia y la supervisora no lo ven');
  globalThis.wvPruebaVisible = () => true;
  L.onUsarCampana('ORLANT'); ON.onPintarCabecera();
  assert.deepEqual([el['on-title'].textContent, el['on-title'].classList.s.has('sr-only'), el['on-cliente-logo'].hidden, el['on-wolkvox-btn'].classList.s.has('hidden')], ['ORLANT', true, false, true]);
  // «Probar conexión» abre el panel con la campaña del tablero, no con la del tablero de siempre.
  let con = null; globalThis.wvPruebaAbrir = (c) => { con = c; }; globalThis.document.fullscreenElement = null;
  L.onUsarCampana(INF); ON.onProbarConexion();
  assert.equal(con, INF);
});

test('Calidad y Tipificación en el menú: con acceso a la campaña sí; Gerencia (que entra por su rol) no', () => {
  L.onUsarCampana(INF);
  const claves = () => ON.onSeccionesVisibles(true, true).map((x) => x.key);
  globalThis.isFullAdmin = () => false;
  globalThis.currentUser = { perms: { cliente_ORLANT: true } }; assert.deepEqual(claves(), ['inbound']);
  globalThis.currentUser = { perms: { campana_INFONDO: true } }; assert.deepEqual(claves(), ['inbound', 'tipcdr', 'calidad']);
  globalThis.currentUser = null; globalThis.isFullAdmin = () => true; assert.deepEqual(claves(), ['inbound', 'tipcdr', 'calidad']);
  L.onUsarCampana('ORLANT'); globalThis.isFullAdmin = () => false;
  assert.deepEqual(claves(), ['inbound', 'servicio', 'outbound', 'agendas', 'proactivas', 'equidad', 'calidad'].filter((k) => ON.ON_SECCIONES.some((s) => s.key === k)).sort((a, b) => ON.ON_SECCIONES.findIndex((s) => s.key === a) - ON.ON_SECCIONES.findIndex((s) => s.key === b)), 'ORLANT: las de siempre');
});

test('la tarjeta: abre directo el tablero a quien lo puede ver; a los demás, lo de siempre. Gerencia ve las dos tarjetas', () => {
  const abiertos = [], el = {};
  const nodo = () => ({ classList: { add() {}, remove() {}, toggle() {} }, addEventListener() {}, set innerHTML(v) { el.html = v; } });
  const ctx = vm.createContext({ document: { getElementById: nodo, querySelector: () => null, querySelectorAll: () => [], addEventListener() {} }, console, currentUser: { perms: { ClientesDash: true, cliente_ORLANT: true } }, isFullAdmin: () => false,
    CLIENTES_LIST: ['ORLANT'], REGISTRO_CLIENTES: [], showToast: () => abiertos.push('aviso'), openOrlantNuevo: (c) => abiertos.push('nuevo ' + c), openGenericDashboard: (c) => abiertos.push('siempre ' + c) });
  ctx.window = ctx;
  for (const f of ['constants.js', 'sedes-logic.js', 'dashboards-logic.js', 'dashboards-core.js']) vm.runInContext(leer('js', f), ctx, { filename: f });
  Object.assign(ctx, { CLIENTES_LIST: ['ORLANT'], REGISTRO_CLIENTES: [], BUILT_CLIENT_DASHBOARDS: ['ORLANT', INF], TABLEROS_DIRECTOS: [INF, BIV] });
  const tocar = (c) => ctx.openClientByEl({ dataset: { cliente: c } });
  tocar(INF); tocar(BIV); tocar('ORLANT');
  assert.deepEqual(abiertos, ['nuevo INFONDO', 'nuevo CLINICA BIVETT', 'siempre ORLANT']);
  ctx.openClientsModal();
  assert.deepEqual([...el.html.matchAll(/data-cliente="([^"]+)"/g)].map((m) => m[1]), ['ORLANT', INF, BIV]);
  assert.doesNotMatch(el.html, /Proximamente/);
  // Sin el permiso (p. ej. una cuenta de Calidad con la campaña marcada): el tablero de siempre, y sin tarjeta de más.
  ctx.TABLEROS_DIRECTOS = []; abiertos.length = 0; tocar(INF);
  assert.deepEqual(abiertos, ['siempre INFONDO']);
  ctx.openClientsModal();
  assert.deepEqual([...el.html.matchAll(/data-cliente="([^"]+)"/g)].map((m) => m[1]), ['ORLANT']);
});

test('el botón «Nuevo» del tablero de siempre sale en Infondo y Bivett solo a quien puede abrir el nuevo', () => {
  const cls = new Set(['hidden']);
  globalThis.document = { getElementById: (id) => (id === 'gd-nuevo-btn' ? { classList: { toggle: (c, on) => (on ? cls.add(c) : cls.delete(c)) } } : null) };
  globalThis.TABLEROS_DIRECTOS = []; ON.onPintarBotonNuevo(INF); assert.equal(cls.has('hidden'), true);
  globalThis.TABLEROS_DIRECTOS = [INF]; ON.onPintarBotonNuevo(INF); assert.equal(cls.has('hidden'), false);
  ON.onPintarBotonNuevo(BIV); assert.equal(cls.has('hidden'), true);
  ON.onPintarBotonNuevo('ORLANT'); assert.equal(cls.has('hidden'), false, 'ORLANT, como siempre');
});
