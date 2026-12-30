// sura-internet-lento-30dic.test.js — 30/12/2026 (pendiente 56): Televentas de SURA con internet lento.
//  1) lo liviano (las ventas, sin la lista de clientes ni su identificación) llega primero y da las mismas cifras;
//  2) la misma carga que vuelve a llegar no se guarda dos veces, y un Excel grande tiene tiempo de subir;
//  3) cargar() por etapas: nunca cifras a medias;
//  4) si se cae la conexión, «Reintentar»: ni el archivo elegido ni lo escrito se pierden;
//  5) el generador lleva lo mismo que lo publicado.
// Datos INVENTADOS.
'use strict';
process.env.CARGAS_TIEMPO_CUERPO_MS = '300'; // solo en este proceso de prueba
const http = require('http');
const { test: prueba, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const bcrypt = require('bcryptjs');
const { app, db, request, tokenFor, cleanup, MASTER_PASSWORD } = require('./helpers');
const sura = require('../sura-televentas');
const { XLSX, baseVentas, baseInicial, baseEstrategias } = require('./helpers/sura-sinteticos');

const test = (nombre, f) => prueba(nombre, { timeout: 60000 }, f); // con tope: si algo se queda esperando, falla en vez de colgar la suite
const RAIZ = path.join(__dirname, '..', '..');
const lee = (f) => fs.readFileSync(path.join(RAIZ, f), 'utf8');
const APP = lee('public/js/sura-televentas-app.js');
const API = '/api/sura-televentas/SURA';
const auth = (t) => ({ Authorization: 'Bearer ' + t });
const pausa = (ms) => new Promise((r) => setTimeout(r, ms));
const plazo = (f, ms) => { const t = setTimeout(f, ms); if (ms > 20000) t.unref(); return t; }; // los vigilantes largos no dejan el archivo esperando si una prueba falla
// Lo que debe terminar solo: si el código se queda en «Reintentar», la prueba falla enseguida y lo dice, en vez de quedarse colgada.
const pronto = (p, que) => { let t; return Promise.race([p, new Promise((si, no) => { t = setTimeout(() => no(new Error('se quedó esperando: ' + que)), 5000); })]).finally(() => clearTimeout(t)); };

// DOM de mentira que acepta todo (como en la Fase 215): aquí importa qué se pide y en qué orden.
function stub() {
  return new Proxy(function () {}, { get: (t, k) => (k === 'forEach' ? () => {} : k === Symbol.toPrimitive ? () => '' : stub()), set: () => true, apply: () => stub() });
}
global.XLSX = XLSX;
global.document = stub();
const { stvCrearApp } = require('../../public/js/sura-televentas-app.js');
const leer = stvCrearApp(stub(), {}, () => false).leer;
const u8 = (b) => new Uint8Array(b);

let tAdmin, tSup, tSup2, tCliente, tOtro, server, base;
const crear = (user, rol, perms) => {
  db.prepare('INSERT INTO users (nombre, user, rol, active, password_hash, perms, createdAt, debe_cambiar_password) VALUES (?,?,?,1,?,?,?,0)')
    .run('Prueba ' + user, user, rol, bcrypt.hashSync('Clave#2026x', 4), JSON.stringify(perms), new Date().toISOString());
  return tokenFor(user, 'Clave#2026x');
};
const cuerpo = (nombre, buf, datos) => ({ archivoNombre: nombre, archivo: Buffer.from(buf).toString('base64'), datos });
const subir = (t, tipo, mes, c) => request(app).post(`${API}/bases/${tipo}/${mes}`).set(auth(t)).send(c);
const V = { '2026-05': baseVentas({ mes: '2026-05', n: 48, semilla: 5 }), '2026-06': baseVentas({ mes: '2026-06', n: 60, semilla: 6, prodMensual: true }) };

before(async () => {
  tAdmin = await tokenFor('admin', MASTER_PASSWORD);
  tSup = await crear('lento_sup', 'SUPERVISOR', { cliente_SURA: true, campana_SURA: true, ClientesDash: true });
  tSup2 = await crear('lento_sup2', 'SUPERVISOR', { cliente_SURA: true, campana_SURA: true, ClientesDash: true });
  tCliente = await crear('lento_cli', 'CLIENTES_DASH', { ClientesDash: true, cliente_SURA: true });
  tOtro = await crear('lento_otro', 'CLIENTES_DASH', { ClientesDash: true, cliente_ORLANT: true });
  for (const [mes, v] of Object.entries(V)) assert.equal((await subir(tAdmin, 'ventas', mes, cuerpo(mes + '.xlsx', v.buf, leer.parseBook(u8(v.buf))))).status, 201);
  const ini = baseInicial({ n: 30, semilla: 5 }).buf, est = baseEstrategias({ n: 30, semilla: 5 }).buf;
  assert.equal((await subir(tAdmin, 'inicial', '2026-05', cuerpo('i.xlsx', ini, leer.parseIni(u8(ini))))).status, 201);
  assert.equal((await subir(tAdmin, 'estrategias', '2026-05', cuerpo('e.xlsx', est, leer.parseEst(u8(est))))).status, 201);
  server = app.listen(0);
  await new Promise((r) => server.once('listening', r));
  base = 'http://127.0.0.1:' + server.address().port;
});
after(() => { server.closeAllConnections(); server.close(); cleanup(); });

// ── 1) Lo liviano ───────────────────────────────────────────────────────────

test('lo liviano: mismo permiso que el resto del tablero, y nadie recibe la identificación de un cliente', async () => {
  const pide = (t) => { const r = request(app).get(`${API}/ventas-livianas`); return t ? r.set(auth(t)) : r; };
  assert.equal((await pide()).status, 401, 'sin sesión');
  assert.equal((await pide(tOtro)).status, 403, 'otra campaña');
  assert.equal((await request(app).get('/api/sura-televentas/ORLANT/ventas-livianas').set(auth(tAdmin))).status, 404, 'solo donde hay Televentas');
  const cedulas = leer.parseBook(u8(V['2026-05'].buf)).pr.ids.map(String);
  assert.ok(cedulas.length > 40);
  for (const t of [tAdmin, tSup, tCliente]) {
    const r = await pide(t);
    assert.equal(r.status, 200);
    assert.match(r.headers['cache-control'], /no-store/, 'no se guarda en el navegador');
    assert.deepEqual(Object.keys(r.body), ['2026-05', '2026-06']);
    for (const m of Object.values(r.body)) {
      assert.deepEqual(Object.keys(m).filter((k) => !['file', 'at', 'rows', 'strat', 'ag', 'ct', 'sh', 'x12', 'mixta', 'v'].includes(k)), []);
      assert.ok(m.rows.length && m.rows.every((x) => x.length === 12 && x[11] === ''), 'la identificación va vacía');
    }
    for (const c of cedulas) assert.ok(!r.text.includes(c), 'ninguna cédula');
    assert.doesNotMatch(r.text, /"c[\w-]{10}"/, 'ni su código');
  }
});

test('lo liviano da las mismas ventas, pólizas, producción y contactos que la base completa, y cambia con cada carga', async () => {
  const resumen = (d) => ({ filas: d.rows.map((x) => x.slice(0, 11)), polizas: d.rows.reduce((s, x) => s + x[2], 0), prod: d.rows.reduce((s, x) => s + x[3], 0), ct: d.ct, ag: d.ag, strat: d.strat, sh: d.sh, x12: d.x12, file: d.file, at: d.at });
  const livianas = async () => (await request(app).get(`${API}/ventas-livianas`).set(auth(tSup))).body;
  const completa = async (mes) => (await request(app).get(`${API}/bases/ventas/${mes}`).set(auth(tSup))).body;
  let L = await livianas();
  for (const [mes, v] of Object.entries(V)) {
    assert.deepEqual(resumen(L[mes]), resumen(await completa(mes)), mes);
    assert.equal(resumen(L[mes]).polizas, v.esperado.polizas);
    assert.equal(resumen(L[mes]).prod, v.esperado.produccion);
  }
  const otra = baseVentas({ mes: '2026-06', n: 24, semilla: 66 });
  assert.equal((await subir(tAdmin, 'ventas', '2026-06', cuerpo('junio2.xlsx', otra.buf, leer.parseBook(u8(otra.buf))))).status, 201);
  L = await livianas();
  assert.deepEqual(resumen(L['2026-06']), resumen(await completa('2026-06')), 'después de reemplazar, lo nuevo');
  assert.equal(L['2026-06'].file, 'junio2.xlsx');
  assert.equal((await request(app).delete(`${API}/bases/ventas/2026-06`).set(auth(tAdmin))).status, 200);
  assert.deepEqual(Object.keys(await livianas()), ['2026-05'], 'después de eliminar, ese mes no sale');
});

test('el código que reemplaza la cédula es corto, no se repite y es el mismo en las tres bases', () => {
  const s = sura.crearSeudonimo('secreto de prueba'), vistos = new Set();
  for (let i = 0; i < 60000; i++) vistos.add(s(String(9000000000 + i)));
  assert.equal(vistos.size, 60000);
  assert.match(s('9000000001'), /^c[\w-]{10}$/);
  assert.equal(sura.crearSeudonimo('secreto de prueba')('9000000001'), s('9000000001'));
  assert.notEqual(sura.crearSeudonimo('otro secreto')('9000000001'), s('9000000001'));
});

// ── 2) Guardar una sola vez, y con tiempo ───────────────────────────────────

test('la misma carga que vuelve a llegar no se guarda dos veces; una distinta sí', async () => {
  const v = baseVentas({ mes: '2026-08', n: 32, semilla: 8 }), datos = leer.parseBook(u8(v.buf)), c = cuerpo('agosto.xlsx', v.buf, datos);
  const hay = () => ({ v: db.prepare("SELECT COUNT(*) n FROM sura_versiones WHERE mes = '2026-08'").get().n, h: db.prepare("SELECT COUNT(*) n FROM historial WHERE accion = 'SURA_BASE_CARGADA' AND detalle LIKE '%2026-08%'").get().n });
  const uno = await subir(tSup, 'ventas', '2026-08', c);
  assert.equal(uno.status, 201);
  const antes = hay();
  const dos = await subir(tSup, 'ventas', '2026-08', c);
  assert.equal(dos.status, 200, 'ya estaba guardada');
  assert.deepEqual(dos.body, uno.body, 'devuelve la misma base');
  assert.deepEqual(hay(), antes, 'ni versión ni registro nuevo en el Historial');
  // Otra persona, otro archivo, otros datos u otro momento: es una carga de verdad.
  assert.equal((await subir(tSup2, 'ventas', '2026-08', c)).status, 201, 'otra persona');
  assert.equal((await subir(tSup2, 'ventas', '2026-08', { ...c, archivoNombre: 'agosto_v2.xlsx' })).status, 201, 'otro nombre');
  const x = baseVentas({ mes: '2026-08', n: 36, semilla: 9 });
  assert.equal((await subir(tSup2, 'ventas', '2026-08', cuerpo('agosto_v2.xlsx', x.buf, leer.parseBook(u8(x.buf))))).status, 201, 'otro contenido');
  db.prepare("UPDATE sura_bases SET cargadoEn = ? WHERE tipo = 'ventas' AND mes = '2026-08'").run(new Date(Date.now() - 11 * 60000).toISOString());
  assert.equal((await subir(tSup2, 'ventas', '2026-08', cuerpo('agosto_v2.xlsx', x.buf, leer.parseBook(u8(x.buf))))).status, 201, 'a los 11 minutos');
  assert.equal(hay().h, antes.h + 4, 'las cuatro distintas quedaron en el Historial');
});

test('un Excel de SURA que sube despacio no se corta al minuto; las otras cargas siguen con su tiempo', async () => {
  const v = baseVentas({ mes: '2026-09', n: 16, semilla: 4 }), c = Buffer.from(JSON.stringify(cuerpo('sep.xlsx', v.buf, leer.parseBook(u8(v.buf)))));
  const despacio = (ruta, datos) => new Promise((ok) => {
    const q = http.request(base + ruta, { method: 'POST', headers: { ...auth(tAdmin), 'Content-Type': 'application/json', 'Content-Length': datos.length } }, (r) => { r.resume(); r.on('end', () => ok(r.statusCode)); });
    q.on('error', () => ok('cortada'));
    q.write(datos.subarray(0, 50));
    setTimeout(() => q.end(datos.subarray(50)), 900); // tres veces el tiempo normal (300 ms en esta prueba)
  });
  assert.equal(await despacio(`${API}/bases/ventas/2026-09`, c), 201);
  assert.equal(await despacio('/api/calidad/tipificacion/carga', Buffer.from(JSON.stringify({ campana: 'ORLANT', canal: 'LLAMADAS', filas: [], relleno: 'x'.repeat(200) }))), 408);
  assert.match(lee('server/cargas-simultaneas.js'), /TIEMPO_CUERPO_SURA_MS = 290 \* 1000/, 'por debajo de los 300 s que Node le da a la petición');
});

// ── 3) cargar() por etapas ──────────────────────────────────────────────────

// La app de verdad con una API que se contesta a mano, en el orden que diga la prueba.
function tablero({ bases, config }) {
  const pend = [], pasos = [];
  const espera = (n) => new Promise((ok, no) => pend.push({ n, ok, no }));
  const api = { resumen: () => espera('resumen'), livianas: () => espera('livianas'), base: (t, m) => espera(t + '/' + m) };
  const t = stvCrearApp(stub(), api, () => false);
  return {
    pasos, pedidos: () => pend.map((x) => x.n),
    cargar: (primero = true) => t.cargar({ primero: primero && (() => pasos.push('primero')), avance: (n, de) => pasos.push(n + '/' + de) }),
    responde: async (n, valor) => { const i = pend.findIndex((x) => x.n === n); assert.ok(i >= 0, 'no se pidió ' + n); const [x] = pend.splice(i, 1); if (valor instanceof Error) x.no(valor); else x.ok(valor); await pausa(5); },
    resumen: { bases, config: config || {}, puedeEditar: true, pestanas: [] },
  };
}
const ventasDe = (mes) => { const d = leer.parseBook(u8(baseVentas({ mes, n: 16, semilla: 2 }).buf)); return { ...d, file: mes, at: '2026-12-30T10:00:00.000Z' }; };
const livianaDe = (d) => ({ file: d.file, at: d.at, rows: d.rows.map((x) => x.slice(0, 11).concat('')), strat: d.strat, ag: d.ag, ct: d.ct, sh: d.sh, x12: d.x12 });
const BASES = ['2026-10', '2026-11'].map((mes) => ({ tipo: 'ventas', mes }));

test('cargar(): primero lo liviano, después cada base con su cuenta, y al final el permiso', async () => {
  const t = tablero({ bases: BASES }), D = Object.fromEntries(BASES.map((b) => [b.mes, ventasDe(b.mes)]));
  const fin = t.cargar();
  assert.deepEqual(t.pedidos().sort(), ['livianas', 'resumen'], 'las dos a la vez');
  await t.responde('resumen', t.resumen);
  assert.deepEqual(t.pasos, [], 'sin las ventas todavía no hay nada que mostrar');
  await t.responde('livianas', Object.fromEntries(Object.entries(D).map(([m, d]) => [m, livianaDe(d)])));
  assert.deepEqual(t.pasos, ['primero'], 'ya se puede usar, sin ninguna base');
  assert.deepEqual(t.pedidos(), ['ventas/2026-10', 'ventas/2026-11']);
  await t.responde('ventas/2026-11', D['2026-11']);
  await t.responde('ventas/2026-10', D['2026-10']);
  assert.deepEqual(t.pasos, ['primero', '1/2', '2/2']);
  assert.equal((await fin).puedeEditar, true);
});

test('cargar(): si una base falla, avisa una vez y lo que llegue después no cuenta', async () => {
  const t = tablero({ bases: BASES }), fin = t.cargar(false).then(() => 'bien', (e) => e.message);
  await t.responde('resumen', t.resumen);
  assert.deepEqual(t.pedidos(), ['ventas/2026-10', 'ventas/2026-11'], 'al volver a abrir no pide lo liviano');
  await t.responde('ventas/2026-10', new Error('se cayó'));
  assert.equal(await fin, 'se cayó');
  await t.responde('ventas/2026-11', ventasDe('2026-11'));
  assert.deepEqual(t.pasos, [], 'la cuenta no tapa el aviso con «Reintentar»');
});

test('cargar(): si falla lo primero no queda ningún rechazo suelto, y si se vuelve a cargar vale la última vez', async () => {
  const sueltos = [], oye = (e) => sueltos.push(e);
  process.on('unhandledRejection', oye);
  const a = tablero({ bases: [] }), fa = a.cargar().catch((e) => e.message);
  await a.responde('resumen', new Error('sin red'));
  await a.responde('livianas', new Error('sin red'));
  assert.equal(await fa, 'sin red');
  const b = tablero({ bases: BASES }), uno = b.cargar(false);
  await b.responde('resumen', b.resumen);
  const dos = b.cargar(false);
  await b.responde('ventas/2026-10', ventasDe('2026-10'));
  await b.responde('ventas/2026-11', ventasDe('2026-11'));
  assert.equal(await uno, null, 'la primera se reemplazó');
  await b.responde('resumen', b.resumen);
  for (const x of BASES) await b.responde('ventas/' + x.mes, ventasDe(x.mes));
  assert.ok(await dos);
  await pausa(20);
  process.off('unhandledRejection', oye);
  assert.deepEqual(sueltos, []);
});

test('cargar() nunca deja lo que se ve a medias: lo que llega se arma aparte', () => {
  const i = APP.indexOf('async function cargar(al){'), f = APP.slice(i, APP.indexOf('\n}', i) + 2);
  assert.ok(f.length > 500);
  assert.equal((f.match(/\bDB=/g) || []).length, 1, 'solo cambia dentro de poner()');
  assert.ok(f.includes('const poner=D=>{PINTADO=null;PERM=R;AGALIAS=cfg.agalias||{};DB=D;'));
  assert.ok(f.endsWith('if(yo!==CARGA)return null;\n  poner(N);return R;\n}'), 'y al final, todo completo');
});

// ── 4) «Reintentar» ─────────────────────────────────────────────────────────

const HOST = lee('public/js/sura-televentas.js');
const trozo = (src, firma) => { const i = src.indexOf(firma); assert.ok(i >= 0, firma); return src.slice(i, src.indexOf('\n}\n', i) + 2); };
const conexion = () => new Error('No se pudo conectar con el servidor.');
const rechazo = (status, m) => Object.assign(new Error(m), { status });

// _stvApi de verdad; `red` contesta cada pedido.
function api(red) {
  const avisos = [], pedidos = [], toasts = [], msgs = { '#msg': { textContent: '' }, '#imsg': {}, '#emsg': {} }, meses = [{ inert: false }], excel = { falla: 0, veces: 0 };
  const ctx = {
    console, setTimeout, clearTimeout, Promise, Object, AbortController, API_BASE: '', apiHeaders: () => ({}),
    asegurarXLSX: async () => { excel.veces++; if (excel.falla-- > 0) throw new Error('no llegó'); },
    showToast: (m) => toasts.push(m),
    _stvBase64: async () => 'QUJD',
    _stvAviso: (r, clave, texto, reintentar) => { if (texto) avisos.push({ clave, texto, reintentar }); else for (let i = avisos.length - 1; i >= 0; i--) if (avisos[i].clave === clave) avisos.splice(i, 1); },
    apiRequest: async (m, ruta, c) => { pedidos.push(m + ' ' + ruta.replace('/sura-televentas/SURA', '')); return red(m, ruta, c, pedidos.length); },
  };
  vm.createContext(ctx);
  vm.runInContext(trozo(HOST, 'async function _stvInsistir(') + '\n' + trozo(HOST, 'function _stvApi('), ctx);
  const a = ctx._stvApi('SURA', { querySelector: (s) => msgs[s], querySelectorAll: () => meses });
  return { a, ctx, avisos, pedidos, toasts, msgs, meses, excel, reintenta: async () => { const x = avisos.find((y) => y.reintentar); assert.ok(x, 'hay «Reintentar»'); x.reintentar(); await pausa(5); } };
}
const espera = async (f) => { for (let i = 0; i < 200 && !f(); i++) await pausa(5); assert.ok(f()); };

test('subir: si se cae la conexión queda «Reintentar» con el archivo elegido, y se manda otra vez', async () => {
  let cae = true;
  const t = api((m) => { if (cae) throw conexion(); return m === 'GET' ? { bases: [] } : { cargadoEn: 'T1' }; });
  const fin = t.a.guardar('ventas', '2026-12', 'dic.xlsx', 'buf', {});
  assert.equal(t.meses[0].inert, true, 'mientras sube no se puede elegir otro');
  await espera(() => t.avisos.some((x) => x.reintentar));
  assert.match(t.avisos[0].texto, /^No se guardó dic\.xlsx\. No se pudo conectar/);
  assert.match(t.msgs['#msg'].textContent, /El archivo sigue elegido/);
  assert.equal(t.meses[0].inert, false);
  cae = false;
  await t.reintenta();
  assert.equal((await pronto(fin, 'no terminó de subir')).cargadoEn, 'T1');
  assert.deepEqual(t.pedidos, ['POST /bases/ventas/2026-12', 'GET /resumen', 'POST /bases/ventas/2026-12'], 'antes de repetir mira si ya quedó');
  assert.deepEqual(t.avisos, []);
});

test('subir: si el servidor sí guardó y se perdió la respuesta, no se manda otra vez', async () => {
  const guardada = { tipo: 'ventas', mes: '2026-12', archivoNombre: 'dic.xlsx', cargadoEn: 'T2', registros: 9 };
  const t = api((m) => { if (m === 'POST') throw conexion(); return { bases: [guardada] }; });
  const fin = t.a.guardar('ventas', '2026-12', 'dic.xlsx', 'buf', {});
  await espera(() => t.avisos.some((x) => x.reintentar));
  await t.reintenta();
  assert.deepEqual(t.pedidos, ['POST /bases/ventas/2026-12', 'GET /resumen'], 'un solo envío: al reintentar mira primero si ya quedó');
  assert.equal(await pronto(fin, 'no vio que ya estaba guardada'), guardada);
});

test('subir: la base que ya estaba (con el mismo nombre) no se confunde con la que se está subiendo', async () => {
  let n = 0;
  const vieja = { tipo: 'ventas', mes: '2026-12', archivoNombre: 'dic.xlsx', cargadoEn: 'VIEJA' };
  const t = api((m) => { if (m === 'GET') return { bases: [vieja], config: {} }; if (++n === 1) throw conexion(); return { cargadoEn: 'NUEVA' }; });
  await t.a.resumen(); // el tablero abierto ya conoce la vieja
  const fin = t.a.guardar('ventas', '2026-12', 'dic.xlsx', 'buf', {});
  await espera(() => t.avisos.some((x) => x.reintentar));
  await t.reintenta();
  assert.equal((await pronto(fin, 'no terminó de subir')).cargadoEn, 'NUEVA');
  assert.equal(n, 2);
});

test('subir: lo que el servidor rechaza (400) falla de una vez, sin «Reintentar»', async () => {
  const t = api(() => { throw rechazo(400, 'Archivo no válido'); });
  await assert.rejects(pronto(t.a.guardar('ventas', '2026-12', 'x.xlsx', 'buf', {}), 'ofreció «Reintentar» para un rechazo'), (e) => e.guardando === true && e.message === 'Archivo no válido');
  assert.deepEqual(t.avisos, []);
  assert.equal(t.meses[0].inert, false);
});

test('leer un Excel espera la librería (antes: «XLSX is not defined») y, si no llega, ofrece «Reintentar»', async () => {
  const t = api(() => ({}));
  t.excel.falla = 1;
  const f = t.a.leer({ arrayBuffer: async () => 'contenido' });
  assert.equal(t.meses[0].inert, true);
  await espera(() => t.avisos.some((x) => x.reintentar));
  assert.match(t.avisos[0].texto, /^No se pudo cargar el lector de Excel\. Revisa tu conexión/);
  await t.reintenta();
  assert.equal(await f, 'contenido');
  assert.equal(t.excel.veces, 2);
  assert.equal(t.meses[0].inert, false);
  for (const s of ['buf=await API.leer(f)', 'await API.excel();const wb=XLSX.utils.book_new()']) assert.ok(APP.includes(s), s);
  assert.equal(APP.split('buf=await API.leer(f)').length - 1, 3, 'ventas, base inicial y estrategias');
  assert.ok(!APP.includes('f.arrayBuffer()'));
});

test('descargar un Excel original: sin conexión ofrece «Reintentar»; «no está guardado» solo si el servidor lo dice', async () => {
  const t = api(() => ({})), pasos = [() => { throw new Error('red'); }, () => ({ ok: false, status: 502 }),
    () => ({ ok: true, status: 200, headers: { get: () => "attachment; filename*=UTF-8''dic%20ventas.xlsx" }, arrayBuffer: async () => 'bytes' })];
  t.ctx.fetch = async () => pasos.shift()();
  const fin = t.a.archivo('ventas', '2026-12');
  for (const falla of ['sin red', 'error del servidor']) {
    await espera(() => t.avisos.some((x) => x.reintentar));
    assert.match(t.avisos[0].texto, /^No se descargó el Excel original\. Revisa tu conexión/, falla);
    await t.reintenta();
  }
  const r = await fin;
  assert.deepEqual([r.name, r.buf], ['dic ventas.xlsx', 'bytes']);
  t.ctx.fetch = async () => ({ ok: false, status: 404 });
  assert.equal(await t.a.archivo('ventas', '2026-12'), null, 'null: el tablero dice que no está guardado');
  assert.deepEqual(t.avisos, []);
});

test('metas y códigos: de a un guardado, siempre con lo último, y sin internet lo escrito espera «Reintentar»', async () => {
  let abiertos = 0, maximo = 0, cae = false; const llegaron = [];
  const t = api(async (m, ruta, c) => { maximo = Math.max(maximo, ++abiertos); await pausa(10); abiertos--; if (cae) throw conexion(); llegaron.push(c.valor.v); });
  await Promise.all([t.a.config('metas', { v: 1 }), t.a.config('metas', { v: 2 }), t.a.config('metas', { v: 3 })]);
  assert.equal(maximo, 1, 'nunca dos a la vez: podían llegar cruzados');
  assert.deepEqual(llegaron, [3], 'tres cambios seguidos: un solo envío, con lo último');
  cae = true;
  const fin = t.a.config('metas', { v: 4 });
  await espera(() => t.avisos.some((x) => x.reintentar));
  assert.match(t.avisos[0].texto, /^No se ha guardado lo último que cambiaste\./);
  const otra = t.a.config('metas', { v: 5 }); // se sigue escribiendo mientras tanto
  cae = false;
  await t.reintenta();
  await Promise.all([fin, otra]);
  assert.equal(llegaron.at(-1), 5);
  assert.deepEqual(t.avisos, []);
});

test('metas: si el servidor dice que no, avisa y no frena las siguientes', async () => {
  let no = true; const llegaron = [];
  const t = api(async (m, ruta, c) => { if (no) throw rechazo(400, 'Meta inválida'); llegaron.push(c.valor); });
  await assert.rejects(pronto(t.a.config('metas', -1), 'ofreció «Reintentar» para un rechazo'), /Meta inválida/);
  assert.deepEqual(t.toasts, ['No se pudo guardar: Meta inválida']);
  assert.deepEqual(t.avisos, []);
  no = false;
  await t.a.config('metas', 7);
  assert.deepEqual(llegaron, [7]);
});

test('al cerrar sesión, lo que quedó sin guardar no se manda con la cuenta que entre después', async () => {
  let cae = true;
  const t = api(() => { if (cae) throw conexion(); return { bases: [], cargadoEn: 'T1' }; }), botones = () => t.avisos.filter((x) => x.reintentar);
  t.a.guardar('ventas', '2026-12', 'dic.xlsx', 'buf', {});
  t.a.config('metas', { v: 1 });
  await espera(() => botones().length === 2);
  const antes = t.pedidos.length;
  t.a.cerrar();
  cae = false;
  for (const x of botones()) x.reintentar();
  await pausa(40);
  assert.equal(t.pedidos.length, antes, 'ni una petición más');
  assert.deepEqual(t.toasts, []);
  for (const f of ['resumen', 'livianas', 'base']) await assert.rejects(t.a[f]('ventas', '2026-12'), /Se cerró la sesión/, f);
  assert.equal(t.a.fin.aborted, true);
  let no; // un rechazo que llega cuando ya se cerró: sin aviso a quien entra después
  const u = api(() => new Promise((si, n) => { no = n; })), c = u.a.config('metas', -1);
  await espera(() => no);
  u.a.cerrar();
  no(rechazo(400, 'Meta inválida'));
  await assert.rejects(pronto(c, 'no terminó de guardar'), /Meta inválida/);
  assert.deepEqual(u.toasts, []);
  const oyen = [], d = global.document; // las escuchas del teclado que el tablero deja en el documento se sueltan con la misma señal
  global.document = { addEventListener: (que, f, o) => oyen.push([que, o && o.signal]) };
  try { stvCrearApp(stub(), { fin: 'la señal' }, () => false); } finally { global.document = d; }
  assert.deepEqual(oyen, [['keydown', 'la señal'], ['keydown', 'la señal']]);
});

test('la asesora de SURA: «Mis resultados» dice que está cargando y, si falla, ofrece «Reintentar»; nunca en blanco ni en cero', async () => {
  const nodos = {}, nodo = (id) => (nodos[id] = nodos[id] || { id, innerHTML: '', hidden: true, addEventListener() {} }), dibujos = [], red = [];
  const ctx = {
    console, setTimeout, clearTimeout, Promise, document: { getElementById: nodo }, esc: String, currentUser: { id: 5 }, _calPlantillasLoaded: false, plantillasCaen: false,
    apiRequest: (m, ruta) => { assert.equal(m + ' ' + ruta, 'GET /monitoreos/mios'); return new Promise((si, no) => red.push({ si, no })); },
  };
  ctx.calLoadPlantillas = async () => { ctx._calPlantillasLoaded = !ctx.plantillasCaen; };
  vm.createContext(ctx);
  vm.runInContext(lee('public/js/mis-resultados.js'), ctx);
  ctx.mrDibujar = () => dibujos.push(ctx.calMisMonitoreos().map((x) => x.fecha).join());
  const aviso = nodo('mr-aviso'), cuerpo = nodo('mr-cuerpo'), con = (n) => espera(() => red.length === n);
  const sinRed = () => new Error('No se pudo conectar con el servidor.');

  let v = ctx.renderMisResultados(); await con(1); // primera vez
  assert.match(aviso.innerHTML, /role="status".*Cargando tus resultados…/);
  assert.equal(cuerpo.hidden, true, 'nada de tarjetas vacías mientras carga');
  red[0].no(sinRed()); await v;
  assert.match(aviso.innerHTML, /role="alert".*No se pudieron cargar tus resultados\. No se pudo conectar.*data-onclick="renderMisResultados\(\)">Reintentar</);
  assert.equal(cuerpo.hidden, true, 'antes: 0 monitoreos y «Aún no tienes monitoreos»');
  v = ctx.renderMisResultados(); await con(2);
  red[1].si([{ fecha: '2026-12-09' }, { fecha: '2026-12-03' }]); await v;
  assert.deepEqual([aviso.innerHTML, cuerpo.hidden, dibujos], ['', false, ['2026-12-03,2026-12-09']]);

  v = ctx.renderMisResultados(); await con(3); // ya abierto: se actualiza y se corta
  assert.deepEqual([aviso.innerHTML, cuerpo.hidden], ['', false]);
  red[2].no(sinRed()); await v;
  assert.match(aviso.innerHTML, /Ves los resultados de la última vez que cargaron\..*Reintentar</);
  assert.deepEqual([cuerpo.hidden, dibujos.length, ctx.calMisMonitoreos().length], [false, 1, 2], 'lo que ya veía no se cambia por ceros');

  nodo('mr-mes-sel').value = '2026-12'; ctx.onMrMesChange(); // cambiar de mes no necesita internet
  assert.deepEqual([red.length, dibujos.length], [3, 2]);

  const vieja = ctx.renderMisResultados(); await con(4); // otra asesora entra en el mismo equipo antes de que llegue lo de la primera
  ctx.currentUser = { id: 8 }; v = ctx.renderMisResultados(); await con(5);
  assert.equal(cuerpo.hidden, true, 'no ve los resultados de la anterior');
  red[4].si([{ fecha: '2026-12-20' }]); await v;
  red[3].si([{ fecha: 'de la otra' }]); await vieja;
  assert.deepEqual([dibujos.at(-1), ctx.calMisMonitoreos().length, ctx.calMisMonitoreos()[0].fecha], ['2026-12-20', 1, '2026-12-20']);

  ctx.plantillasCaen = true; await ctx.renderMisResultados(); // sin plantillas saldrían otras tarjetas
  assert.match(aviso.innerHTML, /Reintentar</);
  ctx.plantillasCaen = false; ctx.MR_QUIETA_MS = 20; // la conexión se queda quieta, sin dar error
  v = ctx.renderMisResultados(); await con(6);
  await espera(() => /La conexión está muy lenta o se cortó\..*Reintentar</.test(aviso.innerHTML));
  red[5].si([]); await v;
  assert.equal(aviso.innerHTML, '', 'si al final llega, sirve igual');
  await pausa(60);
  assert.equal(aviso.innerHTML, '', 'y ya cargado no vuelve a salir');

  const html = lee('public/index.html'), i = html.indexOf('<div id="mr-cuerpo" hidden>'), seccion = html.slice(i, html.indexOf('</main>', i));
  assert.ok(i > html.indexOf('<div id="mr-aviso"></div>'));
  for (const id of ['mr-mes-sel', 'mr-kpis', 'mr-ch-clasif', 'mr-ch-tendencia', 'mr-por-mes', 'mr-reforzar', 'mr-table']) assert.ok(seccion.includes(`id="${id}"`), id);
});

test('la asesora: al cerrar sesión no queda nada suyo, y lo que venía en camino no le sale a la que entra después', async () => {
  const nodos = {}, red = [], dibujos = [], campana = [], clases = () => { const s = new Set(['hidden']); return { add: (c) => s.add(c), remove: (c) => s.delete(c), contains: (c) => s.has(c) }; };
  const nodo = (id) => (nodos[id] = nodos[id] || { id, innerHTML: '', textContent: '', hidden: true, classList: clases(), addEventListener() {} });
  const ctx = {
    console, setTimeout: plazo, clearTimeout, Promise, esc: String, currentUser: { id: 5 }, CAL_PLANTILLAS: {}, CAL_PLANTILLAS_TODAS: [], _calPlantillasLoaded: false, showToast: (m) => dibujos.push('toast ' + m),
    document: { getElementById: nodo, querySelector: () => null, querySelectorAll: (s) => s.split(',').map((x) => nodo(x.trim())) }, notifRecibir: (que, d) => campana.push(d.n), _mlEl: nodo, _mpEl: nodo,
    mallaMiaHtml: (r) => 'malla de ' + r.de, mpMiaHtml: () => 'puntualidad', apiRequest: (m, ruta) => new Promise((si, no) => red.push({ ruta: ruta.replace(/\?.*/, ''), si, no })),
  };
  vm.createContext(ctx);
  nodo('mr-cuerpo').innerHTML = 'como viene en la página';
  vm.runInContext([lee('public/js/mis-resultados.js'), trozo(lee('public/js/calidad.js'), 'async function calLoadPlantillas('), trozo(lee('public/js/malla.js'), 'async function mallaMiaRender('), trozo(lee('public/js/malla-puntualidad.js'), 'async function mpMiaRender(')].join('\n'), ctx);
  ctx.mrDibujar = () => { nodo('mr-cuerpo').innerHTML = 'dibujado'; dibujos.push(ctx.calMisMonitoreos().map((x) => x.id).join()); };
  const llega = async (ruta, r) => { await espera(() => red.some((x) => x.ruta === ruta)); red.splice(red.findIndex((x) => x.ruta === ruta), 1)[0].si(r); await pausa(2); };

  let v = ctx.renderMisResultados(); // la primera asesora, con todo a la vista
  await llega('/calidad/plantillas', [{ campana: 'SURA', items: [1] }]); await llega('/calidad/plantillas/todas', [{ id: 1, campana: 'SURA' }]); await llega('/monitoreos/mios', [{ id: 71, fecha: '2026-12-03', sinVer: true }]);
  await v;
  v = ctx.calCargarAlertaNuevos(); await llega('/monitoreos/mios/nuevos', { count: 14 }); await v;
  ctx._mrMesFiltro = '2026-12'; ctx._misMonitoreosList = ctx._misMonitoreosAll; ctx._mrc.una = { destroy: () => dibujos.push('gráfica fuera') };
  nodo('malla-mia').innerHTML = nodo('malla-mia-punt').innerHTML = nodo('#malla-mia').textContent = nodo('#dm-items-wrap').textContent = 'suyo';
  assert.deepEqual([dibujos, nodo('mr-cuerpo').hidden, nodo('asesor-alerta-nuevos').classList.contains('hidden'), ctx._calPlantillasLoaded], [['71'], false, false, true]);

  // vuelve a pedir todo y cierra sesión antes de que llegue: unas van por la primera petición, otra por la segunda y otras van a fallar
  ctx._calPlantillasLoaded = false;
  const tarde = [ctx.calLoadPlantillas()]; await llega('/calidad/plantillas', []);
  tarde.push(ctx.calLoadPlantillas(), ctx.calLoadPlantillas(), ctx.calCargarAlertaNuevos(), ctx.calCargarAlertaNuevos(), ctx.marcarMonitoreoVisto(71, 0), ctx.mallaMiaRender(), ctx.mpMiaRender());
  ctx._calPlantillasLoaded = true; tarde.push(ctx.renderMisResultados()); await pausa(2); ctx._calPlantillasLoaded = false;
  const pedido = red.splice(0);
  assert.equal(pedido.length, 9);
  ctx.mrAlSalir(); ctx.currentUser = null;
  assert.deepEqual([nodo('mr-cuerpo').hidden, nodo('mr-cuerpo').innerHTML], [true, 'como viene en la página']);
  assert.deepEqual([ctx._misMonitoreosAll.length, ctx._misMonitoreosList.length, ctx._misMonitoreosNuevos, ctx._mrMesFiltro, Object.keys(ctx._mrc).length], [0, 0, 0, '', 0]);
  assert.ok(nodo('asesor-alerta-nuevos').classList.contains('hidden') && nodo('asesor-menu-calidad-badge').classList.contains('hidden'), 'ni el aviso «Tienes 14 monitoreos nuevos»');
  assert.deepEqual([nodo('#malla-mia').textContent, nodo('#dm-items-wrap').textContent], ['', '']);

  // entra otra, con 3 nuevos, y nada más le ha llegado; lo de la primera llega (o falla) ahora
  ctx.currentUser = { id: 8 }; ctx._misMonitoreosNuevos = 3; dibujos.length = campana.length = 0;
  nodo('malla-mia').innerHTML = nodo('malla-mia-punt').innerHTML = '';
  for (const x of pedido) if (pedido.find((y) => y.ruta === x.ruta) !== x) x.no(new Error('sin red')); else x.si({ '/monitoreos/mios': [{ id: 71 }], '/monitoreos/mios/nuevos': { count: 14 }, '/malla/mia': { de: 'la primera' }, '/malla/mi-puntualidad': { semanas: [] } }[x.ruta] || []);
  await pronto(Promise.all(tarde), 'lo que venía en camino');
  assert.deepEqual([dibujos, campana, red], [[], [], []], 'nada se dibuja, ni la campana, ni se pide más');
  assert.deepEqual([ctx._misMonitoreosNuevos, nodo('mr-cuerpo').hidden, nodo('malla-mia').innerHTML, nodo('malla-mia-punt').innerHTML], [3, true, '', '']);
  assert.deepEqual([ctx._calPlantillasLoaded, ctx.CAL_PLANTILLAS_TODAS], [false, [{ id: 1, campana: 'SURA' }]], 'las plantillas de la primera no cuentan como las suyas');
  v = ctx.renderMisResultados(); await llega('/calidad/plantillas', []); await llega('/calidad/plantillas/todas', []); await llega('/monitoreos/mios', [{ id: 90 }]); await v;
  assert.deepEqual([dibujos, nodo('mr-cuerpo').hidden], [['90'], false], 'y lo suyo sale normal');
});

test('el portal y el tablero se vacían al cerrar sesión y al entrar o salir de «Ver como»', () => {
  const cuerpo = (f, firma) => { const s = lee('public/js/' + f), i = s.indexOf(firma); assert.ok(i >= 0, firma); return s.slice(i, s.indexOf('\n}', i)); };
  const salir = cuerpo('session.js', 'function doLogout('), ver = cuerpo('ver-como.js', 'function _verComoLimpiarPantalla(');
  for (const f of ['mrAlSalir()', 'stvAlSalir()']) {
    assert.ok(ver.includes(f), f);
    assert.ok(salir.indexOf('cerrarVentanasAbiertas()') < salir.indexOf(f) && salir.indexOf(f) < salir.indexOf('currentUser=null'), f + ': con las ventanas cerradas y antes de soltar la cuenta');
  }
  const lista = cuerpo('mis-resultados.js', 'function mrAlSalir(').match(/querySelectorAll\('([^']+)'\)/)[1].split(', '), html = lee('public/index.html');
  assert.equal(lista.length, 10);
  for (const s of lista) for (const x of s.split(' ')) assert.ok(html.includes(x[0] === '#' ? `id="${x.slice(1)}"` : `class="${x.slice(1)}"`), x);
});

test('la asesora: «Mi malla» sin conexión ofrece «Reintentar» en la misma vista', async () => {
  const nodos = {}, ctx = { esc: String, currentUser: { id: 5 }, _mlEl: (id) => (nodos[id] = nodos[id] || { innerHTML: '' }), mallaMiaHtml: () => 'su horario', apiRequest: async () => { throw conexion(); } };
  vm.createContext(ctx);
  vm.runInContext(trozo(lee('public/js/malla.js'), 'async function mallaMiaRender('), ctx);
  await ctx.mallaMiaRender();
  assert.match(nodos['malla-mia'].innerHTML, /role="alert".*No se pudo conectar.*data-onclick="mallaMiaRender\(\)">Reintentar</);
  await ctx.mallaMiaRender('malla-mia-calidad');
  assert.match(nodos['malla-mia-calidad'].innerHTML, /data-onclick="mallaMiaRender\('malla-mia-calidad'\)">Reintentar</);
  ctx.apiRequest = async () => ({});
  await ctx.mallaMiaRender();
  assert.equal(nodos['malla-mia'].innerHTML, 'su horario');
});

test('actualizar el tablero no borra una meta que sigue sin guardarse', async () => {
  let cae = true;
  const t = api(async (m) => { if (m === 'GET') return { bases: [], config: { metas: { v: 'servidor' }, dic: { d: 1 } } }; if (cae) throw conexion(); });
  const fin = t.a.config('metas', { v: 'escrita' });
  await espera(() => t.avisos.some((x) => x.reintentar));
  assert.deepEqual((await t.a.resumen()).config, { metas: { v: 'escrita' }, dic: { d: 1 } });
  cae = false;
  await t.reintenta();
  await fin;
  assert.deepEqual((await t.a.resumen()).config.metas, { v: 'servidor' }, 'ya guardada, manda el servidor');
});

test('Centro de cargas: dice cuánto lleva y, si falla, muestra el error con «Reintentar»', async () => {
  const src = lee('public/js/centro-cargas.js'), carga = { textContent: 'Cargando…' }, els = { 'cc-stv-host': { hidden: true }, 'cc-migas': {} };
  const body = { innerHTML: '', querySelector: () => carga }; let sigue;
  const ctx = { _cc: { cliente: 'SURA' }, _ccGeneracion: 3, document: { getElementById: (i) => els[i] }, esc: (s) => String(s).replace(/</g, '&lt;'), stvDesmontarCarga() {},
    stvMontarCarga: (h, c, avance) => { avance(5, 16); return new Promise((ok, no) => { sigue = { ok, no }; }); } };
  vm.createContext(ctx);
  vm.runInContext(trozo(src, 'async function _ccCargarTeleventas('), ctx);
  let fin = ctx._ccCargarTeleventas(body, 3);
  assert.equal(carga.textContent, 'Cargando… 5 de 16');
  sigue.no(new Error('Sin <conexión>'));
  await fin;
  assert.match(body.innerHTML, /role="alert"><span>Sin &lt;conexión><\/span><button type="button" class="btn-sm gd-reintentar" data-onclick="_ccCargar\(\)">Reintentar</);
  assert.equal(els['cc-stv-host'].hidden, true);
  body.innerHTML = '';
  fin = ctx._ccCargarTeleventas(body, 3);
  sigue.ok(null); // se volvió a abrir: vale la última
  await fin;
  assert.equal(body.innerHTML, '');
});

// ── Las tablas de metas y códigos ───────────────────────────────────────────

test('al guardar una casilla, la tabla se pone al día sin borrar la que se está escribiendo', () => {
  const i = APP.indexOf('function pintarTabla(el,html){'), codigo = APP.slice(i, APP.indexOf('\nconst TABLA=', i));
  const celda = (h) => ({ innerHTML: h, contains(x) { return x === this.input; }, replaceWith(n) { this.tabla[this.tabla.indexOf(this)] = n; } });
  const tabla = (hs) => { const T = hs.map(celda); T.forEach((c) => { c.tabla = T; }); return { T, querySelectorAll: () => T.slice(), set innerHTML(h) { this.entera = h; } }; };
  const ROOT = {}, document = { createElement: () => ({ set innerHTML(h) { this.T = h.split('|').map(celda); }, querySelectorAll() { return this.T; } }) };
  const pintar = new Function('ROOT', 'document', codigo + '\nreturn pintarTabla;')(ROOT, document);
  const el = tabla(['a', 'b', 'c']);
  el.T[1].input = ROOT.activeElement = { value: 'escribiendo', defaultValue: 'b' };
  const [, b, c] = el.T;
  pintar(el, 'A|B|c');
  assert.deepEqual(el.T.map((x) => x.innerHTML), ['A', 'b', 'c'], 'cambia la guardada; la que se escribe, no');
  assert.equal(el.T[1], b, 'es la misma casilla: conserva lo escrito y el cursor');
  assert.equal(el.T[2], c);
  ROOT.activeElement.value = 'b'; // enfocada, sin nada escrito
  pintar(el, 'A|B|c');
  assert.equal(el.T[1].innerHTML, 'B', 'sin nada pendiente sí se actualiza');
  pintar(el, 'A|B|c|d');
  assert.equal(el.entera, 'A|B|c|d', 'con otra cantidad de casillas se dibuja entera');
});

test('al agregar o quitar un código, esa tabla no recibe nada hasta quedar guardada; si falla, vuelve a servir', async () => {
  const i = APP.indexOf('const conFilas='), caja = { inert: false }, pasos = [];
  const conFilas = new Function('$', APP.slice(i, APP.indexOf('\n', i)) + '\nreturn conFilas;')((id) => { assert.equal(id, 'dicbox'); return caja; });
  let ok;
  const fin = conFilas('dicbox', new Promise((r) => { ok = r; }), () => pasos.push('dibuja, quieta: ' + caja.inert));
  assert.equal(caja.inert, true);
  ok();
  await fin;
  assert.deepEqual(pasos, ['dibuja, quieta: true']);
  assert.equal(caja.inert, false);
  await assert.rejects(conFilas('dicbox', Promise.reject(new Error('no')), () => pasos.push('no debe dibujar')), /no/);
  assert.equal(caja.inert, false);
  assert.equal(pasos.length, 1);
  assert.equal((APP.match(/conFilas\("(dicbox|tipbox)",/g) || []).length, 4, 'agregar y quitar, en las dos tablas');
});

// ── 5) El generador ─────────────────────────────────────────────────────────

test('el generador lleva el mismo bloque que lo publicado (regenerar desde el HTML de Edwin no lo pierde)', () => {
  const g = lee('scripts/sura/generar-televentas.js'), i = g.indexOf('// ── 30/12/2026 (pendiente 56: internet lento)');
  assert.ok(i > 0);
  const fin = g.indexOf('\n\n', i);
  const X = (a, b, n) => { assert.equal(APP.split(b).length - 1, n, 'publicado: ' + b.slice(0, 70)); if (!b.includes(a)) assert.ok(!APP.includes(a), 'sigue lo de antes: ' + a.slice(0, 70)); };
  let veces = 0;
  vm.runInNewContext(g.slice(i, fin), { X: (...x) => { veces++; X(...x); } });
  assert.equal(veces, 17);
});
