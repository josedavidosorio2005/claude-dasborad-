// sta-estado-parcial-09dic.test.js — Lentitud de Gestión STA (pedido del usuario, 09/12/2026). Después de cada acción,
// la app del supervisor volvía a descargar todos los casos (~7 MB de JSON). Ahora pide /estado?desde=<rev> y recibe
// solo lo que cambió (server/orlant-sta.js, estadoSupervisorDesde; disparadores en sta_cambios).
// Estas pruebas corren la lectura de la app PUBLICADA (cargarEstado de public/js/orlant-sta-app.js) contra la ruta
// real. Después de cada acción comparan lo que queda en la app con una lectura completa: mismo contenido y mismo orden.
// El HTML de Edwin (docs/orlant/sta/Gestion_STA.html) no cambia. Datos INVENTADOS.
'use strict';
const { test, before } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const bcrypt = require('bcryptjs');
const { request, app, db, tokenFor } = require('./helpers');
const eliminarCarga = require('./sta-eliminar');
const { subirCarga } = require('./carga-revisada');
const STA = require('../orlant-sta');
const dbMod = require('../db');

const REPO = path.join(__dirname, '..', '..');
const leer = (r) => fs.readFileSync(path.join(REPO, r), 'utf8');
const APP = leer('public/js/orlant-sta-app.js');
const GEN = leer('scripts/orlant/generar-sta.js');
const ENVOLTORIO = leer('public/js/orlant-sta.js');
const H = (t) => ({ Authorization: 'Bearer ' + t });
const B = '/api/orlant/sta';
let sup, tA, tB, tCli, idA, idB;

function crear(user, nombre, rol, perms, asesorCampana) {
  return Number(db.prepare('INSERT INTO users (nombre, user, rol, active, password_hash, perms, asesorCampana, createdAt, debe_cambiar_password) VALUES (?,?,?,?,?,?,?,?,0)')
    .run(nombre, user, rol, 1, bcrypt.hashSync('Clave#2026x', 4), JSON.stringify(perms), asesorCampana || null, new Date().toISOString()).lastInsertRowid);
}
// Números de los tres tipos: parecidos a un índice de arreglo (JS los ordena por número), largos y con letras.
const NUMEROS = [];
for (let i = 1; i <= 20; i++) NUMEROS.push(String(5000 + i * 7), String(9000000000 + i * 13), 'STA-INV-' + String(i).padStart(2, '0'));
const fila = (n, estado) => ({ 'Fecha Ingreso Sta': '2026-11-0' + ((n.length % 9) + 1) + ' 08:00:00', Entidad: 'ENTIDAD INVENTADA', 'Numero Autorizacion': n,
  Estado: estado || 'En proceso', 'Descripcion Cups': 'CUPS INVENTADO ' + n.slice(-2), 'Fecha Autorizacion': '2026-11-01 00:00:00',
  'Fecha Expiracion': '2026-12-31 00:00:00', Servicio: 'SERVICIO INVENTADO ' + (n.length % 3) });
const cargarBase = (archivo, filas) => subirCarga(B + '/cargas', H(sup), { archivo, columnas: STA.CAMPOS, filas });
const ok = (r, que) => { assert.equal(r.status, 200, (que || '') + ' ' + JSON.stringify(r.body).slice(0, 300)); return r.body; };
let carga1;

before(async () => {
  crear('p09_sup', 'Líder Inventada P09', 'SUPERVISOR', { campana_ORLANT: true, cliente_ORLANT: true });
  idA = crear('p09_a', 'Asesora Inventada P09 A', 'ASESOR', { campana_ORLANT: true }, 'ORLANT');
  idB = crear('p09_b', 'Asesora Inventada P09 B', 'ASESOR', { campana_ORLANT: true }, 'ORLANT');
  crear('p09_cli', 'Cliente Inventado P09', 'CLIENTES_DASH', { ClientesDash: true, cliente_ORLANT: true });
  [sup, tA, tB, tCli] = await Promise.all(['p09_sup', 'p09_a', 'p09_b', 'p09_cli'].map((u) => tokenFor(u, 'Clave#2026x')));
  carga1 = ok(await cargarBase('base-p09-1.xlsx', NUMEROS.slice(0, 45).map((n) => fila(n))), 'carga 1').cargaId;
});

// La lectura del estado de la app publicada, tal cual (de «let VISTA» hasta «// Cada acción guarda»), con su propio S.
function appLectura(API) {
  const ini = APP.indexOf('let VISTA = null, YO = null;');
  const fin = APP.indexOf('// Cada acción guarda con su propia llamada a la API');
  assert.ok(ini > 0 && fin > ini, 'no encontré la lectura del estado en la app publicada');
  // eslint-disable-next-line no-new-func -- es el código publicado del propio repo (como fase359-sura-anio.test.js)
  const f = new Function('API', 'CAMPOS', 'let S = null, agenteActual = null;\n' + APP.slice(ini, fin) + '\nreturn { cargarEstado, S: () => S, rev: () => REV, epoca: () => EPOCA };');
  return f(API, STA.CAMPOS);
}
const llamadas = [];
const apiSup = {
  estado: async (desde, epoca) => {
    const r = await request(app).get(B + '/estado' + (desde != null ? '?desde=' + encodeURIComponent(desde) + '&epoca=' + encodeURIComponent(epoca) : '')).set(H(sup));
    assert.equal(r.status, 200);
    llamadas.push({ desde, parcial: r.body.parcial === true, bytes: Buffer.byteLength(r.text) });
    return r.body;
  },
};
async function igualAlCompleto(paso, cli) {
  const n = llamadas.length;
  await cli.cargarEstado();
  assert.equal(llamadas[n].parcial, true, paso + ': la app pidió solo lo que cambió');
  const completo = appLectura(apiSup);
  await completo.cargarEstado();
  assert.equal(llamadas[llamadas.length - 1].parcial, false);
  const a = cli.S(), b = completo.S();
  assert.deepEqual(Object.keys(a.casos), Object.keys(b.casos), paso + ': mismo orden');
  assert.equal(JSON.stringify(Object.values(a.casos)), JSON.stringify(Object.values(b.casos)), paso + ': mismos casos');
  for (const k of ['agentes', 'tipis', 'efectivas', 'columnas', 'cargas', 'histCuenta', 'festivos']) assert.deepEqual(a[k], b[k], paso + ': ' + k);
  assert.ok(a.festivos.includes('2026-12-08'), paso + ': la app conserva los festivos de las gráficas, que no viajan en la lectura parcial');
  assert.equal(cli.rev(), completo.rev(), paso + ': mismo rev');
  return llamadas[n];
}
const pendientesDe = (id) => db.prepare("SELECT numero FROM sta_casos WHERE campana = 'ORLANT' AND agenteId = ? AND estado = 'pendiente' ORDER BY id").all(id).map((r) => r.numero);

test('después de cada acción, la app del supervisor queda igual que con el estado completo y descarga mucho menos', async () => {
  const cli = appLectura(apiSup);
  await cli.cargarEstado();
  const completo0 = llamadas[llamadas.length - 1];
  assert.equal(completo0.parcial, false);
  assert.ok(cli.rev() > 0, 'el estado completo trae el rev');
  assert.equal(cli.epoca(), STA.EPOCA, 'y la época de este arranque del servidor');
  assert.equal(Object.keys(cli.S().casos).length, 45);

  const asignar = await (async () => { ok(await request(app).post(B + '/asignar').set(H(sup)).send({ agenteId: idA, cantidad: 12 })); return igualAlCompleto('asignar 12', cli); })();
  assert.ok(asignar.bytes * 2 < completo0.bytes, `lo que cambió (${asignar.bytes} B) pesa mucho menos que todo (${completo0.bytes} B)`);

  const [c1, c2, c3, c4, c5] = pendientesDe(idA);
  ok(await request(app).post(B + '/casos/' + encodeURIComponent(c1) + '/codificar').set(H(tA)).send({ tipi: 'No contesta', obs: 'Llamada inventada' }));
  ok(await request(app).post(B + '/casos/' + encodeURIComponent(c2) + '/codificar').set(H(tA)).send({ tipi: 'Volver a llamar', obs: 'Inventada', cuando: '2099-01-01 08:00:00' }));
  await igualAlCompleto('codificar 2 (asesora)', cli);
  ok(await request(app).post(B + '/casos/' + encodeURIComponent(c2) + '/rellamada').set(H(tA)).send({ accion: 'pos' }));
  await igualAlCompleto('posponer la rellamada', cli);
  ok(await request(app).post(B + '/devolver').set(H(sup)).send({ agenteId: idA, numeros: [c3] }));
  await igualAlCompleto('devolver', cli);
  ok(await request(app).post(B + '/pasar').set(H(sup)).send({ agenteId: idA, destinoId: idB, numeros: [c4, c5] }));
  await igualAlCompleto('pasar', cli);
  ok(await request(app).post(B + '/gestionados/regresar').set(H(sup)).send({ tipi: 'No contesta' }));
  await igualAlCompleto('regresar gestionados', cli);
  ok(await request(app).post(B + '/estados').set(H(sup)).send({ archivo: 'estados-p09.xlsx', filas: [{ numero: NUMEROS[0], estado: 'Cerrado Inventado' }, { numero: NUMEROS[1], estado: 'Sin contacto' }] }));
  await igualAlCompleto('actualizar estado', cli);
  ok(await request(app).put(B + '/config/tipis').set(H(sup)).send({ tipis: STA.TIPIS_BASE.concat(['Tipi Inventada P09']), efectivas: ['Agendado'] }));
  await igualAlCompleto('cambiar tipificaciones', cli);
  ok(await cargarBase('base-p09-2.xlsx', NUMEROS.slice(40, 60).map((n) => fila(n, n.endsWith('1') ? 'Sin contacto' : 'En proceso'))), 'carga 2');
  await igualAlCompleto('cargar base con nuevos y repetidos', cli);
  const borrada = ok(await eliminarCarga(carga1, H(sup), true));
  assert.ok(borrada.eliminados > 0);
  const tras = await igualAlCompleto('eliminar la primera base (conservando gestionados)', cli);
  assert.ok(tras.bytes < completo0.bytes);
  // Vuelven a entrar casos borrados (con id nuevo): la app los pone al final, como el estado completo.
  const volver = NUMEROS.slice(0, 45).filter((n) => !db.prepare("SELECT 1 FROM sta_casos WHERE campana = 'ORLANT' AND numero = ?").get(n)).slice(0, 6);
  assert.equal(volver.length, 6);
  ok(await cargarBase('base-p09-3.xlsx', volver.map((n) => fila(n))), 'carga 3');
  await igualAlCompleto('volver a cargar casos borrados', cli);
  const sinCambios = await igualAlCompleto('sin cambios', cli);
  assert.ok(sinCambios.bytes < 2000, 'sin cambios la respuesta es mínima: ' + sinCambios.bytes);
});

test('ruta: desde inválido, futuro o de otra vista → estado completo; asesora y cliente siguen igual', async () => {
  const rev = STA.revActual(db);
  for (const d of ['abc', '-1', '1.5', '1e3', '9'.repeat(16), String(rev + 5)]) {
    const r = ok(await request(app).get(B + '/estado?desde=' + encodeURIComponent(d) + '&epoca=' + STA.EPOCA).set(H(sup)), d);
    assert.equal(r.parcial, undefined, d);
    assert.equal(r.rev, rev, d);
    assert.ok(Array.isArray(r.casos) && r.casos.length > 0, d);
  }
  const dos = ok(await request(app).get(B + '/estado?desde=1&desde=2&epoca=' + STA.EPOCA).set(H(sup)));
  assert.equal(dos.parcial, undefined, 'un arreglo no es un rev');
  for (const q of ['', '&epoca=', '&epoca=otra', '&epoca=' + STA.EPOCA + '&epoca=' + STA.EPOCA]) {
    const r = ok(await request(app).get(B + '/estado?desde=' + rev + q).set(H(sup)), q);
    assert.equal(r.parcial, undefined, 'sin la época de este arranque: completo (' + q + ')');
  }
  const par = ok(await request(app).get(B + '/estado?desde=' + rev + '&epoca=' + STA.EPOCA).set(H(sup)));
  assert.equal(par.parcial, true);
  assert.equal(par.epoca, STA.EPOCA);
  assert.deepEqual([par.casos.length, par.borrados.length, par.mover.length], [0, 0, 0]);
  const ases = ok(await request(app).get(B + '/estado?desde=0').set(H(tA)));
  assert.equal(ases.vista, 'asesor');
  assert.equal(ases.parcial, undefined);
  assert.equal(ases.rev, undefined, 'la asesora sigue recibiendo solo sus casos, completos');
  const cli = ok(await request(app).get(B + '/estado?vista=cliente&desde=0').set(H(tCli)));
  assert.equal(cli.vista, 'cliente');
  assert.equal(cli.parcial, undefined);
  assert.ok(!('rev' in cli));
  assert.equal((await request(app).get(B + '/estado?desde=0').set(H(tCli))).status, 403, 'el cliente no ve la vista del supervisor');
  assert.equal((await request(app).get(B + '/estado?desde=0')).status, 401);
});

test('poda: sta_cambios guarda los últimos cambios; un rev ya podado recibe el estado completo', () => {
  const viejo = STA.revActual(db);
  const n = db.prepare("SELECT numero FROM sta_casos WHERE campana = 'ORLANT' ORDER BY id LIMIT 1").get().numero;
  db.prepare("UPDATE sta_casos SET obs = obs WHERE campana = 'ORLANT' AND numero = ?").run(n);
  assert.equal(STA.revActual(db), viejo + 1, 'cada cambio de un caso queda anotado');
  const p = STA.estadoSupervisorDesde(db, String(viejo), STA.EPOCA);
  assert.deepEqual(p.casos.map((c) => c._id), [n]);
  assert.deepEqual([p.borrados, p.mover], [[], []]);
  // Un salto de numeración que cae en múltiplo de 1000 dispara la poda: quedan solo los últimos CAMBIOS_GUARDADOS.
  const salto = (Math.floor((viejo + STA.CAMBIOS_GUARDADOS) / 1000) + 2) * 1000;
  db.prepare("INSERT INTO sta_cambios (seq, campana, numero, op) VALUES (?, 'ORLANT', ?, 'u')").run(salto, n);
  assert.equal(db.prepare('SELECT COUNT(*) AS c FROM sta_cambios WHERE seq <= ?').get(salto - STA.CAMBIOS_GUARDADOS).c, 0, 'podado');
  assert.equal(STA.estadoSupervisorDesde(db, String(viejo), STA.EPOCA), null, 'rev podado → completo');
  assert.equal(STA.estadoSupervisorDesde(db, String(salto - 1), 'otra'), null, 'otra época → completo');
  const reciente = STA.estadoSupervisorDesde(db, String(salto - 1), STA.EPOCA);
  assert.deepEqual(reciente.casos.map((c) => c._id), [n]);
});

test('sta_cambios no sube datos_version ni tiene sus disparadores (no vacía la caché de los tableros)', async () => {
  assert.ok(dbMod.TABLAS_SIN_VERSION_DATOS.includes('sta_cambios'));
  dbMod.asegurarDatosVersion();
  const trig = new Set(db.prepare("SELECT name FROM sqlite_master WHERE type = 'trigger'").all().map((r) => r.name));
  for (const op of ['insert', 'update', 'delete']) assert.ok(!trig.has('dv_sta_cambios_' + op), op);
  ok(await request(app).post(B + '/asignar').set(H(sup)).send({ agenteId: idB, cantidad: 1 }));
  const antes = db.prepare('SELECT n FROM datos_version WHERE id = 1').get().n;
  const [c] = pendientesDe(idB);
  assert.ok(c, 'la asesora B tiene un caso pendiente');
  ok(await request(app).post(B + '/casos/' + encodeURIComponent(c) + '/codificar').set(H(tB)).send({ tipi: 'Agendado', obs: 'Inventada', citas: 1 }));
  assert.equal(db.prepare('SELECT n FROM datos_version WHERE id = 1').get().n, antes);
});

test('la lectura de la app: descarta una respuesta vieja y pide todo cuando no puede mezclar', async () => {
  const caso = (id, extra) => Object.assign({ _id: id, _agente: null, _cargaId: 1, _estado: 'pendiente' }, extra || {});
  const cola = [];
  const pedidos = [];
  const epocas = [];
  const cli = appLectura({ estado: async (desde, epoca) => { pedidos.push(desde); epocas.push(epoca); return cola.shift(); } });
  cola.push({ vista: 'supervisor', rev: 10, epoca: 'e1', casos: [caso('x1'), caso('x2')], agentes: [], cargas: [], config: {} });
  await cli.cargarEstado();
  assert.deepEqual(pedidos, [null]);
  assert.equal(cli.epoca(), 'e1');
  // Respuesta parcial vieja (rev 8 < 10): no se aplica.
  cola.push({ vista: 'supervisor', parcial: true, desde: 7, rev: 8, epoca: 'e1', casos: [caso('x1', { _estado: 'gestionado' })], borrados: ['x2'], mover: [], agentes: [], cargas: [], config: {} });
  await cli.cargarEstado();
  assert.deepEqual(pedidos, [null, 10]);
  assert.deepEqual(epocas, [null, 'e1'], 'pide con la época que tiene');
  assert.deepEqual(Object.keys(cli.S().casos), ['x1', 'x2']);
  assert.equal(cli.S().casos.x1._estado, 'pendiente');
  assert.equal(cli.rev(), 10);
  // Parcial que empieza después de lo que tiene la app (hueco): pide el estado completo.
  cola.push({ vista: 'supervisor', parcial: true, desde: 12, rev: 13, epoca: 'e1', casos: [], borrados: [], mover: [], agentes: [], cargas: [], config: {} });
  cola.push({ vista: 'supervisor', rev: 13, epoca: 'e1', casos: [caso('x2'), caso('x3')], agentes: [], cargas: [], config: {} });
  await cli.cargarEstado();
  assert.deepEqual(pedidos, [null, 10, 10, null]);
  assert.deepEqual(Object.keys(cli.S().casos), ['x2', 'x3']);
  // Parcial bueno: borra, cambia en su sitio y pone al final lo que entró.
  cola.push({ vista: 'supervisor', parcial: true, desde: 13, rev: 15, epoca: 'e1', casos: [caso('x2', { _agente: 7 }), caso('x9')], borrados: ['x3'], mover: ['x9'], agentes: [], cargas: [], config: {} });
  await cli.cargarEstado();
  assert.deepEqual(Object.keys(cli.S().casos), ['x2', 'x9']);
  assert.equal(cli.S().casos.x2._agente, '7', 'el asesor queda como texto, igual que en la lectura completa');
  assert.equal(cli.rev(), 15);
  // Parcial de otra época (el servidor arrancó de nuevo): pide el estado completo.
  cola.push({ vista: 'supervisor', parcial: true, desde: 15, rev: 16, epoca: 'e2', casos: [], borrados: ['x2'], mover: [], agentes: [], cargas: [], config: {} });
  cola.push({ vista: 'supervisor', rev: 3, epoca: 'e2', casos: [caso('x2'), caso('x9'), caso('z1')], agentes: [], cargas: [], config: {} });
  await cli.cargarEstado();
  assert.deepEqual(pedidos.slice(-2), [15, null]);
  assert.deepEqual(Object.keys(cli.S().casos), ['x2', 'x9', 'z1']);
  assert.deepEqual([cli.rev(), cli.epoca()], [3, 'e2'], 'queda con el rev y la época nuevos, aunque el rev sea menor');
  // Sin rev (otra vista, por ejemplo la asesora): la siguiente lectura vuelve a ser completa.
  cola.push({ vista: 'asesor', casos: [caso('y1')], config: {}, yo: { id: 3, nombre: 'Asesora Inventada' } });
  await cli.cargarEstado();
  assert.equal(cli.rev(), null);
  cola.push({ vista: 'asesor', casos: [caso('y1')], config: {}, yo: { id: 3, nombre: 'Asesora Inventada' } });
  await cli.cargarEstado();
  assert.deepEqual(pedidos.slice(-2), [3, null]);
});

test('envoltorio: estado(desde) arma la URL; la vista del cliente nunca pide parcial', () => {
  const ctx = { module: { exports: {} }, apiRequest: (m, u) => ({ m, u }) };
  vm.runInNewContext(ENVOLTORIO + '\nmodule.exports.api = _staApi;', ctx);
  const api = ctx.module.exports.api;
  assert.deepEqual(api().estado(), { m: 'GET', u: '/orlant/sta/estado' });
  assert.deepEqual(api().estado(null), { m: 'GET', u: '/orlant/sta/estado' });
  assert.deepEqual(api().estado(42, 'ab12'), { m: 'GET', u: '/orlant/sta/estado?desde=42&epoca=ab12' });
  assert.deepEqual(api().estado(42), { m: 'GET', u: '/orlant/sta/estado?desde=42&epoca=' });
  assert.deepEqual(api('cliente').estado(42, 'ab12'), { m: 'GET', u: '/orlant/sta/estado?vista=cliente' });
});

test('el generador trae la lectura parcial y no toca el HTML de Edwin', () => {
  for (const t of ['let REV = null, EPOCA = null;', 'let r = await API.estado(desde, desde===null ? null : EPOCA);', 'r.epoca!==EPOCA', "if(r.parcial && r.rev<REV) return;", 'const mover = new Set(r.mover||[]);']) {
    assert.ok(GEN.includes(t), 'generador: ' + t);
    assert.ok(APP.includes(t), 'app publicada: ' + t);
  }
  const html = leer('docs/orlant/sta/Gestion_STA.html');
  assert.ok(!html.includes('let REV = null') && !html.includes('API.estado(desde)') && !html.includes('normCaso'), 'el HTML de Edwin sigue sin la lectura parcial');
});
