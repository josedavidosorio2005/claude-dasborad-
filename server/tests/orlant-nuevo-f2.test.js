// orlant-nuevo-f2.test.js — «ORLANT nuevo», fase 2 (10/12/2026): el canal WhatsApp con los cálculos del HTML de Edwin.
// Tráfico por cola y día, tiempos de respuesta, CDR de WhatsApp de entrada, TMO y «chats abiertos al mismo tiempo»
// (el tramo de cada chat de chat_1 con la cola de su tipificación) y la ocupación de WhatsApp de la plataforma.
// Datos SIEMPRE inventados.
'use strict';
const { test, after } = require('node:test');
const assert = require('node:assert/strict');
const { app, db, request, tokenFor, MASTER_PASSWORD, cleanup } = require('./helpers');
const ON = require('../orlant-nuevo');
const OC = require('../ocupacion');
const L = require('../../public/js/orlant-nuevo-logic.js');

after(cleanup);
const C = 'ORLANT';
const t = new Date().toISOString();
const W3P = 'WHATSAPP ORLANT 3P', WGEN = 'WHATSAPP ORLANT GENERAL', CONF = 'CONFIRMACIONES';
const seg = (d, h) => Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10), +h.slice(0, 2), +h.slice(3, 5), +h.slice(6, 8)) / 1000;

const TW = db.prepare(`INSERT INTO trafico_whatsapp (campana, colaWhatsapp, fechaInicio, fechaFin, totalWhatsapp, contestados, abandonados,
  serviceLevel10secPct, serviceLevel20secPct, serviceLevel30secPct, asaSegundos, ataSegundos, archivoNombre, cargadoPorNombre, createdAt) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,'prueba','prueba',?)`);
TW.run(C, W3P, '2026-11-02', '2026-11-02', 100, 90, 10, 50, 60, 70, 60, 30, t);
TW.run(C, WGEN, '2026-11-02', '2026-11-02', 50, 40, null, null, null, null, 120, null, t); // sin abandonados
TW.run(C, CONF, '2026-11-02', '2026-11-02', 30, 30, 0, null, null, null, null, null, t);
TW.run(C, W3P, '2026-07-01', '2026-07-31', 999, 900, 99, null, null, null, null, null, t); // julio: solo el total del mes
TW.run(C, W3P, '2026-10-01', '2026-10-31', 500, 450, 50, null, null, null, null, null, t); // octubre: mes + un día
TW.run(C, W3P, '2026-10-15', '2026-10-15', 20, 18, 2, null, null, null, null, null, t);

const TT = db.prepare("INSERT INTO whatsapp_tiempos (campana, skill, fecha, hora, segundos, archivoNombre, cargadoPorNombre, createdAt) VALUES (?, ?, ?, 9, ?, 'prueba', 'prueba', ?)");
for (const s of [10, 180, 181, 300, 301]) TT.run(C, W3P, '2026-11-02', s, t);

const TP = db.prepare("INSERT INTO tipificaciones (campana, canal, agente, fecha, hora, tipificacion, skill, tipoInteraccion, createdAt) VALUES (?, 'WHATSAPP', ?, ?, ?, ?, ?, ?, ?)");
TP.run(C, 'ANA PRUEBA', '2026-11-02', '09:10:00', 'AGENDADA_InConexion', W3P, 'inbound', t);
TP.run(C, 'ANA PRUEBA', '2026-11-02', '09:20:00', 'INFORMACION_GENERAL', W3P, 'inbound', t);
TP.run(C, 'ANA PRUEBA', '2026-11-02', '08:30:00', '-', W3P, 'inbound', t); // chat de más de 24 h
TP.run(C, 'BETO PRUEBA', '2026-11-02', '10:00:01', 'AGENDA_NUTRICION', WGEN, 'inbound', t); // 1 s después del cierre
TP.run(C, 'BETO PRUEBA', '2026-11-02', '11:00:00', '-', 'WHATSAPP DE SALIDA', 'outbound_ma', t); // salida: fuera
TP.run(C, 'CARLA PRUEBA', '2026-11-02', '12:00:00', 'CONFIRMADA', CONF, 'inbound', t); // Confirmaciones: fuera
TP.run(C, '---', '2026-11-02', '13:00:00', 'AGENDADA_InConexion', W3P, 'inbound', t); // sin asesor: no cuenta como asesor
TP.run(C, 'ANA PRUEBA', '2026-11-04', '00:10:00', 'INFORMACION_GENERAL', W3P, 'inbound', t); // cruza la medianoche

OC.cargarChats(db, { campana: C, desde: '2026-11-01', hasta: '2026-11-30', archivoNombre: 'prueba', filas: [
  { cierre: '2026-11-02', agente: 'ANA PRUEBA', ini: seg('2026-11-02', '09:00:00'), fin: seg('2026-11-02', '09:10:00') },
  { cierre: '2026-11-02', agente: 'ANA PRUEBA', ini: seg('2026-11-02', '09:05:00'), fin: seg('2026-11-02', '09:20:00') },
  { cierre: '2026-11-02', agente: 'ANA PRUEBA', ini: seg('2026-11-01', '08:00:00'), fin: seg('2026-11-02', '08:30:00') },
  { cierre: '2026-11-02', agente: 'BETO PRUEBA', ini: seg('2026-11-02', '09:58:00'), fin: seg('2026-11-02', '10:00:00') },
  { cierre: '2026-11-02', agente: 'BETO PRUEBA', ini: seg('2026-11-02', '10:30:00'), fin: seg('2026-11-02', '11:00:00') },
  { cierre: '2026-11-02', agente: 'CARLA PRUEBA', ini: seg('2026-11-02', '11:00:00'), fin: seg('2026-11-02', '12:00:00') },
  { cierre: '2026-11-02', agente: 'DIEGO PRUEBA', ini: seg('2026-11-02', '13:30:00'), fin: seg('2026-11-02', '14:00:00') }, // sin tipificación
  { cierre: '2026-11-04', agente: 'ANA PRUEBA', ini: seg('2026-11-03', '23:50:00'), fin: seg('2026-11-04', '00:10:00') },
] });
OC.cargarDia(db, { campana: C, fecha: '2026-11-02', archivoNombre: 'prueba', filas: [
  { agenteId: '1', agente: 'ANA PRUEBA', ocupacion: 80, loginSeg: 28800, ocupadoSeg: 20000, baseSeg: 28800 },
  { agenteId: '2', agente: 'BETO PRUEBA', ocupacion: 70, loginSeg: 28800, ocupadoSeg: 18000, baseSeg: 28800 },
] });

const ADMIN = { rol: 'ADMIN' }, CLIENTE = { rol: 'CLIENTES_DASH', isMasterAdmin: false };
const F = (lineas, extra) => Object.assign({ lineas, anio: '2026', meses: [], dia: '', desde: '', hasta: '' }, extra || {});

test('tráfico de WhatsApp: una fila por cola y día; un mes cargado entero no entra por día y se avisa', () => {
  const d = ON.datos(db, ADMIN, C);
  assert.deepEqual(d.wpp.map((r) => [r.s, r.d, r.i, r.a, r.b]).sort(), [
    [CONF, '2026-11-02', 30, 30, 0], [W3P, '2026-10-15', 20, 18, 2], [W3P, '2026-11-02', 100, 90, 10], [WGEN, '2026-11-02', 50, 40, null]].sort());
  assert.deepEqual(d.wppSoloMes, ['2026-07'], 'octubre tiene días: no se avisa');
  assert.deepEqual(d.wans, [[W3P, '2026-11-02', 2, 2, 1]], '≤ 180 s, ≤ 300 s y más');
});

test('CDR de WhatsApp: solo las colas de entrada (sin Confirmaciones ni la salida) y agendas por asesor (sin «---»)', () => {
  const d = ON.datos(db, ADMIN, C);
  assert.ok(d.motw.every((m) => m[0] === W3P || m[0] === WGEN), JSON.stringify(d.motw));
  assert.deepEqual(d.agw.map((r) => [r[0], r[1], r[2], r[3]]).sort(), [[W3P, '2026-11-02', 'ANA PRUEBA', 1], [WGEN, '2026-11-02', 'BETO PRUEBA', 1]].sort());
  const f = F([W3P, WGEN, CONF]), rows = L.onFiltrarFlujo(d.wpp, f);
  assert.equal(L.onAgendasCdr(rows, d.motw, d.agendaCodigos), 3, 'ANA, «---» y BETO');
  assert.equal(L.onAsesoresWa(rows, d.motw, d.agw), 2);
  assert.equal(L.onAsesoresWa(L.onFiltrarFlujo(d.wpp, F([CONF])), d.motw, d.agw), null, 'Confirmaciones no tiene CDR de entrada');
});

test('TMO de WhatsApp: el tramo de cada chat con la cola de su tipificación (mismo asesor y cierre, ±1 s)', () => {
  const cc = ON.chatsConCola(db, C);
  assert.deepEqual([cc.total, cc.sinCola], [8, 1], 'DIEGO no tiene tipificación');
  const d = ON.datos(db, ADMIN, C);
  assert.deepEqual(d.chatsInfo, { total: 8, sinCola: 1 });
  assert.deepEqual(d.tmw.filter((x) => x[1] === '2026-11-02'), [[W3P, '2026-11-02', 2, 1500, 1], [WGEN, '2026-11-02', 1, 120, 0]]);
  const T = L.onTmoWa(L.onFiltrarFlujo(d.wpp, F([W3P])), d.tmw);
  assert.deepEqual([T.n, T.promedio, T.x], [2, 750, 1], 'el chat de 24 h o más no entra');
  assert.equal(L.onTmoWa(L.onFiltrarFlujo(d.wpp, F([CONF])), d.tmw), null);
});

test('chats abiertos al mismo tiempo: promedio mientras hay al menos uno, máximo, corte a medianoche y colas elegidas', () => {
  const r = ON.simultaneos(db, C, [W3P, WGEN]);
  assert.deepEqual(r.filas, [
    ['2026-11-02', 'ANA PRUEBA', 1500, 1200, 2],
    ['2026-11-02', 'BETO PRUEBA', 120, 120, 1],
    ['2026-11-03', 'ANA PRUEBA', 600, 600, 1],
    ['2026-11-04', 'ANA PRUEBA', 600, 600, 1],
  ]);
  assert.deepEqual(r.chats, [['2026-11-02', 3], ['2026-11-04', 1]]);
  assert.ok(!ON.simultaneos(db, C, [W3P]).filas.some((x) => x[1] === 'BETO PRUEBA'), 'solo las colas elegidas');
  const S = L.onSimultaneos(r, F([W3P, WGEN], { desde: '2026-11-02', hasta: '2026-11-02' }), false);
  assert.equal(S.promedio, (1500 + 120) / (1200 + 120));
  assert.deepEqual([S.maximo, S.maxAsesor, S.maxDia, S.chats], [2, 'ANA PRUEBA', '2026-11-02', 3]);
  assert.deepEqual(S.porAsesor.map((a) => [a.agente, a.promedio, a.maximo]), [['ANA PRUEBA', 1.25, 2], ['BETO PRUEBA', 1, 1]]);
  const M = L.onSimultaneos(r, F([W3P, WGEN]), true);
  assert.deepEqual(M.serie.map((x) => x.periodo), ['2026-11']);
});

test('ocupación de WhatsApp: la de la plataforma (OC.listarWhatsapp) con los filtros de fecha', () => {
  const d = ON.datos(db, ADMIN, C);
  assert.deepEqual(d.ocw, OC.listarWhatsapp(db, C).map((f) => ({ d: f.fecha, n: f.agente, wa: f.waSeg, base: f.baseSeg })));
  const O = L.onOcupacionWa(d.ocw, F([]));
  assert.ok(O && O.promedio > 0 && O.porAsesor.length === 2, JSON.stringify(O));
  assert.equal(L.onOcupacionWa(d.ocw, F([], { meses: ['2026-12'] })), null);
});

test('cuenta de cliente: el nombre real en ocupación, agendas, ocupación de WhatsApp y chats al mismo tiempo (cambio del 10/12)', () => {
  const d = ON.datos(db, CLIENTE, C);
  assert.deepEqual(d, ON.datos(db, ADMIN, C), 'lo mismo que el administrador');
  assert.equal(d.agw.find((r) => r[0] === W3P)[2], 'ANA PRUEBA');
  assert.ok(d.ocw.some((o) => o.n === 'ANA PRUEBA'));
  const s = ON.datosSimultaneos(db, CLIENTE, C, [W3P, WGEN]);
  assert.deepEqual(s, ON.datosSimultaneos(db, ADMIN, C, [W3P, WGEN]));
  assert.ok(s.filas.some((x) => x[1] === 'ANA PRUEBA' && x[4] === 2), 'ANA (2 a la vez), con su nombre');
  assert.ok(!('seudonimos' in s));
});

test('ruta de chats al mismo tiempo: mismos permisos que el tablero; colas desconocidas no suman', async () => {
  const q = '/api/orlant/nuevo/simultaneos?colas=' + encodeURIComponent(W3P + '|' + WGEN);
  const admin = await tokenFor('admin', MASTER_PASSWORD);
  const r1 = await request(app).get(q).set('Authorization', 'Bearer ' + admin);
  assert.equal(r1.status, 200);
  assert.equal(r1.body.filas.length, 4);
  const cli = await tokenFor('agomez', 'cli123');
  const r2 = await request(app).get(q).set('Authorization', 'Bearer ' + cli);
  assert.equal(r2.status, 200);
  assert.ok(JSON.stringify(r2.body).includes('ANA PRUEBA'), 'el cliente ve el nombre real (cambio del 10/12)');
  const inv = await tokenFor('mlopez', 'inv123');
  assert.equal((await request(app).get(q).set('Authorization', 'Bearer ' + inv)).status, 403);
  assert.equal((await request(app).get(q)).status, 401);
  const r5 = await request(app).get('/api/orlant/nuevo/simultaneos?colas=' + encodeURIComponent('NO EXISTE|' + CONF)).set('Authorization', 'Bearer ' + admin);
  assert.deepEqual([r5.status, r5.body.filas.length], [200, 0]);
  const muchas = Array.from({ length: 21 }, (_, i) => 'C' + i).join('|');
  assert.equal((await request(app).get('/api/orlant/nuevo/simultaneos?colas=' + encodeURIComponent(muchas)).set('Authorization', 'Bearer ' + admin)).status, 400);
});

test('cálculos del canal: abandono solo con las filas que lo traen, tiempos de respuesta y serie por cola', () => {
  const d = ON.datos(db, ADMIN, C);
  const f = F([W3P, WGEN], { meses: ['2026-11'] }), rows = L.onFiltrarFlujo(d.wpp, f);
  const A = L.onAgregar(rows);
  assert.deepEqual([A.i, A.a, A.b], [150, 130, 10]);
  assert.equal(A.pb, 10, 'General no trae abandonados: el abandono sale de 3P (10 de 100)');
  assert.equal(A.asa, (60 * 90 + 120 * 40) / 130);
  const W = L.onRespuesta(rows, d.wans);
  assert.deepEqual([W.a, W.b, W.c, W.n], [2, 2, 1, 5]);
  const S = L.onSerieMetrica('r3', d, f, true, 'p', 'wpp');
  assert.deepEqual(S.grupos.map((g) => [g.nombre, g.valores]), [['WhatsApp 3P', [40]], ['WhatsApp General', [null]]]);
  assert.deepEqual(L.onSerieMetrica('r5', d, f, false, 'n', 'wpp').grupos[0].valores, [1]);
  assert.equal(L.onValorDia('tmow', rows, d, f.lineas, 'p', 'wpp'), (1500 + 120) / 3);
  const det = L.onDetalle(rows, { k: 'd', dir: 1 }, 'wpp');
  assert.deepEqual(det.map((x) => [x.nombre, x.pb]), [['WhatsApp 3P', 10], ['WhatsApp General', null]]);
});

test('nombres y orden de las colas como el HTML; motivos con «_» por espacio y «-» = «Sin tipificar»', () => {
  assert.deepEqual(L.onOrdenColas([CONF, 'WHATSAPP FONIATRIA', WGEN, W3P]).map(L.onNombreCola), ['WhatsApp 3P', 'WhatsApp General', 'WhatsApp Foniatría', 'Confirmaciones']);
  assert.equal(L.onNombreCola('WHATSAPP NUEVA COLA'), 'WhatsApp Nueva Cola'); // 11/12: «WhatsApp» siempre así
  assert.equal(L.onColaEntrada(CONF), false);
  assert.equal(L.onColaEntrada('WHATSAPP AUDIFONOS'), true);
  assert.equal(L.onColaEntrada('WHATSAPP DE SALIDA'), false);
  assert.equal(require('../tablero-campanas').ficha('ORLANT').colaEntrada('WHATSAPP DE SALIDA'), false);
  assert.equal(L.onNombreMotivo('AGENDA_NUTRICION'), 'AGENDA NUTRICION');
  assert.equal(L.onNombreMotivo('---'), 'Sin tipificar');
  const d = ON.datos(db, ADMIN, C);
  const M = L.onMotivos(d.motw, F([W3P, WGEN]), [W3P, WGEN]);
  assert.ok(M.porciones.some((p) => p.motivo === 'Sin tipificar') && M.porciones.some((p) => p.motivo === 'INFORMACION GENERAL'));
  const front = require('../../public/js/orlant-nuevo.js');
  assert.equal(front.ON_TXT.wpp.rec, 'Chats recibidos');
});
