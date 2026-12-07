// faseOW2-ocupacion-whatsapp.test.js — Ocupación de WhatsApp de ORLANT (decisión del usuario, 07/12/2026, opción B):
// tiempo con AL MENOS UN chat abierto (los que se cruzan cuentan una vez) ÷ tiempo disponible (conectado − auxiliares),
// nunca más de 100 %; sale de la descarga de chat_1 que ya se hace. «Total ocupación» = llamadas % + WhatsApp %.
// Datos INVENTADOS.
'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { request, app, db, tokenFor, MASTER_PASSWORD } = require('./helpers');
const L = require('../../public/js/trafico-logic.js');
const OC = require('../ocupacion');
const M = require('../wolkvox-modulos');
const D = require('../wolkvox-destinos');
const ENV = { WOLKVOX_ORLANT_TOKEN: 'TOKEN-FALSO-OW2-no-es-real', WOLKVOX_ORLANT_SERVIDOR: 'servidorfalsoow2' };
const PUB = (f) => fs.readFileSync(path.join(__dirname, '..', '..', 'public', f), 'utf8');
const ok = (data) => Promise.resolve({ status: 200, json: () => Promise.resolve({ code: 200, msg: data.length + ' records were found', data }) });
const correr = (modulo, x) => M.correrModulo(modulo, Object.assign({ db, env: ENV, ahora: new Date('2026-12-07T15:00:00Z'), logEvent: () => {}, destino: 'orlant_real', dormir: async () => {} }, x));
const chat = (x) => Object.assign({ conn_id: 'c', channel: 'whatsapp', agent_id: '1', agent_name: 'ASESORA OW2', skill_id: '4400', skill_name: 'WHATSAPP INVENTADO', cod_act: '1', description_cod_act: 'CITA INVENTADA', customer_name: 'CLIENTE INVENTADO', customer_phone: '3000000000', comments: 'texto inventado' }, x);
const seg = (t) => Date.parse(t.replace(' ', 'T') + 'Z') / 1000;
const guardar = (cierre, lista) => OC.cargarChats(db, { campana: 'ORLANT', desde: cierre, hasta: cierre, filas: lista.map(([agente, ini, fin]) => ({ cierre, agente, ini: seg(ini), fin: seg(fin) })) });
const dia = (agente, baseSeg) => ({ agenteId: '', agente, ocupacion: 40, loginSeg: baseSeg + 600, ocupadoSeg: baseSeg * 0.4, baseSeg });

test('unión de intervalos: lo que se cruza cuenta una sola vez', () => {
  assert.deepEqual(OC.unirIntervalos([[15, 30], [10, 20], [40, 50], [42, 45], [50, 60]]), [[10, 30], [40, 60]]);
  assert.deepEqual(OC.unirIntervalos([]), []);
});

test('lector de chat_1: abierto de «cierre − tiempo con el asesor» al cierre; solo asesor y horas', () => {
  const d = [
    chat({ date: '2026-11-03 07:00:00', date_close: '2026-11-03 09:00:00', time_on_agent: '01:30:00' }),
    chat({ date: '2026-11-03 08:30:00', date_close: '20261103090000', time_on_agent: 7200 }), // nunca antes de empezar
    chat({ date: '2026-11-02 17:00:00', date_close: '2026-11-03 07:00:00', time_on_agent: '14:00:00' }), // de un día para otro
    chat({ date: '2026-11-03 08:00:00', date_close: '', time_on_agent: '00:10:00' }),
    chat({ date: '2026-11-03 08:00:00', date_close: '2026-11-03 08:10:00', time_on_agent: '0' }),
    chat({ date: '2026-11-04 08:00:00', date_close: '2026-11-04 08:10:00', time_on_agent: '00:10:00' }), // otro día
    chat({ channel: 'webchat', date: '2026-11-03 08:00:00', date_close: '2026-11-03 08:10:00', time_on_agent: '00:10:00' }),
  ];
  const r = OC.chatsAbiertos(d, { desde: '2026-11-03', hasta: '2026-11-03' });
  assert.deepEqual(r.filas.map((f) => [f.cierre, f.agente, f.ini, f.fin]), [
    ['2026-11-03', 'ASESORA OW2', seg('2026-11-03 07:30:00'), seg('2026-11-03 09:00:00')],
    ['2026-11-03', 'ASESORA OW2', seg('2026-11-03 08:30:00'), seg('2026-11-03 09:00:00')],
    ['2026-11-03', 'ASESORA OW2', seg('2026-11-02 17:00:00'), seg('2026-11-03 07:00:00')]]);
  assert.deepEqual([r.sinDato, r.fuera], [2, 2]);
  assert.deepEqual(Object.keys(r.filas[0]).sort(), ['agente', 'cierre', 'fin', 'ini'], 'nada del cliente');
  assert.ok(OC.chatsAbiertos([{ agent_name: 'A' }], { desde: '2026-11-03', hasta: '2026-11-03' }).error);
  assert.ok(OC.chatsAbiertos(null, {}).error);
});

test('la corrida de cada día: la MISMA consulta de chat_1 deja la Tipificación y la ocupación', async () => {
  const pedidos = [];
  const f = (url) => { const u = new URL(url); pedidos.push([u.searchParams.get('api'), u.searchParams.get('date_ini').slice(0, 8), u.searchParams.get('date_end').slice(0, 8)]); return ok([chat({ date: '2026-12-06 08:00:00', date_close: '2026-12-06 09:00:00', time_on_agent: '01:00:00' })]); };
  const n = (t, w) => db.prepare('SELECT COUNT(*) n FROM ' + t + ' WHERE ' + w).get().n;
  const r = await correr('whatsapp', { programada: true, fetchImpl: f, franja: 'ow2 a' });
  assert.equal(r.estado, 'ok', r.detalle);
  assert.deepEqual(pedidos, [['chat_1', '20261206', '20261206']], 'una sola consulta');
  assert.match(r.detalle, /ocupación de WhatsApp: 1 chats/);
  assert.match(r.detalle, /Tipificación de WhatsApp: 1 chats → 1 filas/);
  assert.equal(n('wolkvox_ocupacion_chats', "cierre = '2026-12-06'"), 1);
  await correr('whatsapp', { programada: true, fetchImpl: f, franja: 'ow2 b' });
  assert.equal(n('wolkvox_ocupacion_chats', "cierre = '2026-12-06'"), 1, 'repetir el día no duplica');
  assert.equal(n('wolkvox_ocupacion_chats_respaldo', "cierre = '2026-12-06'"), 1, 'con respaldo');
  // Sin los tiempos, la Tipificación sigue y la ocupación no se toca.
  const sin = await correr('whatsapp', { programada: true, fetchImpl: () => ok([chat({ date: '2026-12-06 08:00:00', date_close: '2026-12-06 09:00:00' })]), franja: 'ow2 c' });
  assert.equal(sin.estado, 'ok', sin.detalle);
  assert.match(sin.detalle, /ocupación de WhatsApp sin cambios/);
  assert.equal(n('wolkvox_ocupacion_chats', "cierre = '2026-12-06'"), 1);
  for (const t of ['wolkvox_ocupacion_chats', 'wolkvox_ocupacion_chats_respaldo']) assert.ok(!/CLIENTE INVENTADO|3000000000|texto inventado/.test(JSON.stringify(db.prepare('SELECT * FROM ' + t).all())), t);
});

test('histórico con «Ejecutar ahora»: 1 consulta por mes, sin tocar la Tipificación; vale con «whatsapp» encendido, sin cambiar SSM', async () => {
  const A = require('../wolkvox-auto');
  const pedidos = [];
  const ejecutar = (lista) => A.ejecutarAhora({ db, env: ENV, ahora: new Date('2026-12-07T15:00:00Z'), destino: 'orlant_real', modulo: 'ocupacion_whatsapp', mes: '2026-10', logEvent: () => {}, dormir: async () => {}, leerInterruptor: async () => true, leerValor: async () => lista,
    fetchImpl: (url) => { const u = new URL(url); pedidos.push([u.searchParams.get('api'), u.searchParams.get('date_ini').slice(0, 8), u.searchParams.get('date_end').slice(0, 8)]); return ok([chat({ date: '2026-10-05 08:00:00', date_close: '2026-10-05 09:00:00', time_on_agent: '01:00:00' })]); } });
  assert.equal((await ejecutar('flujo,cdr')).estado, 'apagada');
  assert.equal(pedidos.length, 0);
  const tip = () => db.prepare("SELECT COUNT(*) n, MAX(id) m FROM tipificaciones WHERE campana = 'ORLANT'").get();
  const antes = tip();
  const r = await ejecutar('flujo,cdr,whatsapp');
  assert.equal(r.estado, 'ok', r.detalle);
  assert.deepEqual(pedidos, [['chat_1', '20261001', '20261031']]);
  assert.deepEqual(tip(), antes);
  assert.deepEqual(M.modulosDe('whatsapp,ocupacion_whatsapp'), ['whatsapp'], 'nunca en el programador');
  let k = 0;
  const x = await correr('ocupacion_whatsapp', { mes: '2026-09', fetchImpl: () => { k++; return Promise.resolve({ status: 403, json: () => Promise.resolve({}) }); }, franja: 'ow2 403' });
  assert.deepEqual([x.estado, k], ['error', 1], 'al primer 403 se para');
});

test('solo el ORLANT real; chat_16 ya no existe', () => {
  for (const k of Object.keys(D.DESTINOS)) assert.equal(D.moduloPermitido(D.DESTINOS[k], 'ocupacion_whatsapp'), k === 'orlant_real', k);
  assert.throws(() => OC.cargarChats(db, { campana: 'MOBILIZE', desde: '2026-11-03', hasta: '2026-11-03', filas: [] }));
  assert.ok(!('chat_16' in require('../wolkvox').REPORTES));
});

test('por asesor y día: chats a la vez una sola vez, tope en el disponible, la noche no cuenta, «_falla» unida y sin excluidos', async () => {
  process.env.OCUPACION_EXCLUIDOS = 'Excluida OW2';
  try {
    OC.cargarDia(db, { campana: 'ORLANT', fecha: '2026-08-03', filas: [dia('Asesora Ów2', 18000), dia('ASESORA OW2_falla', 3600), dia('EXCLUIDA OW2', 9000), dia('SOLO LLAMADAS OW2', 8000), dia('LLENA OW2', 7200)] });
    OC.cargarDia(db, { campana: 'ORLANT', fecha: '2026-08-04', filas: [dia('Asesora Ów2', 10800)] });
    OC.cargarDia(db, { campana: 'ORLANT', fecha: '2026-08-05', filas: [dia('Asesora Ów2', 10000)] }); // sin chats descargados: no cuenta
    guardar('2026-08-03', [
      ['ASESORA OW2', '2026-08-03 08:00:00', '2026-08-03 09:00:00'], ['ASESORA OW2', '2026-08-03 08:30:00', '2026-08-03 10:00:00'], // 2 h
      ['ASESORA OW2_FALLA', '2026-08-03 09:30:00', '2026-08-03 10:30:00'], // + 30 min (se cruza con la otra cuenta)
      ['EXCLUIDA OW2', '2026-08-03 08:00:00', '2026-08-03 09:00:00'], ['chat_bot', '2026-08-03 00:00:00', '2026-08-03 23:00:00'],
      ['LLENA OW2', '2026-08-03 07:00:00', '2026-08-03 17:00:00']]); // 10 h con 2 h disponibles
    guardar('2026-08-04', [
      ['ASESORA OW2', '2026-08-03 16:00:00', '2026-08-04 07:00:00'], // queda abierto de noche: del 3 solo cuenta hasta su último movimiento
      ['ASESORA OW2', '2026-08-04 07:30:00', '2026-08-04 08:00:00']]);
    const t = await tokenFor('admin', MASTER_PASSWORD);
    const pedir = (c) => request(app).get('/api/calidad/ocupacion-whatsapp' + c).set('Authorization', 'Bearer ' + t);
    const r = await pedir('?campana=ORLANT');
    assert.equal(r.status, 200);
    const ago = r.body.filter((f) => f.fecha.startsWith('2026-08'));
    assert.deepEqual(ago.map((f) => [f.fecha, OC.normNombre(f.agente), f.waSeg, f.baseSeg]), [
      ['2026-08-03', 'ASESORA OW2', 9000, 21600], ['2026-08-03', 'LLENA OW2', 7200, 7200], ['2026-08-03', 'SOLO LLAMADAS OW2', 0, 8000],
      ['2026-08-04', 'ASESORA OW2', 1800, 10800]]);
    const a = L.ocupacionWhatsappAgregar(ago, {});
    assert.deepEqual(a.porAsesor.map((x) => x.promedio), [33.3, 100, 0]);
    assert.ok(a.porAsesor.every((x) => x.promedio <= 100), 'ningún asesor pasa de 100 %');
    assert.equal(a.promedio, 37.8, '18.000 ÷ 47.600: el general divide por el disponible de todos');
    assert.equal((await request(app).get('/api/calidad/ocupacion-whatsapp?campana=ORLANT')).status, 401);
    assert.equal((await pedir('')).status, 400);
    assert.deepEqual((await pedir('?campana=MOBILIZE')).body, []);
    // El cálculo guardado se renueva al cambiar los datos o los excluidos.
    process.env.OCUPACION_EXCLUIDOS = 'Excluida OW2;Llena OW2';
    assert.ok(!(await pedir('?campana=ORLANT')).body.some((f) => f.agente === 'LLENA OW2'));
    guardar('2026-08-04', [['ASESORA OW2', '2026-08-04 07:30:00', '2026-08-04 08:30:00']]);
    assert.equal((await pedir('?campana=ORLANT')).body.find((f) => f.fecha === '2026-08-04').waSeg, 3600);
  } finally { delete process.env.OCUPACION_EXCLUIDOS; }
});

test('cálculo: por mes, sin quien no tiene tiempo disponible ni la cuenta «Pruebas»; filtro de meses', () => {
  const f = [
    { fecha: '2026-10-01', agente: 'A', waSeg: 3600, baseSeg: 7200 },
    { fecha: '2026-11-01', agente: 'A', waSeg: 4500, baseSeg: 6000 },
    { fecha: '2026-11-01', agente: 'SIN BASE', waSeg: 0, baseSeg: 0 },
    { fecha: '2026-11-01', agente: 'Pruebas', waSeg: 5000, baseSeg: 5000 },
  ];
  const a = L.ocupacionWhatsappAgregar(f, {});
  assert.deepEqual(a.serie.map((s) => [s.periodo, s.promedio]), [['2026-10', 50], ['2026-11', 75]]);
  assert.deepEqual(a.porAsesor.map((x) => x.agente), ['A']);
  assert.equal(L.ocupacionWhatsappAgregar(f, { meses: ['2026-10'] }).promedio, 50);
  assert.deepEqual(L.ocupacionWhatsappAgregar([], {}), { serie: [], porAsesor: [], promedio: null, n: 0 });
});

test('«Total ocupación» = llamadas % + WhatsApp % (suma, pasa de 100); un mes sin una de las dos no sale', () => {
  const ll = [{ fecha: '2026-09-01', agente: 'A', ocupacion: 30, loginSeg: 100, baseSeg: 100 }, { fecha: '2026-10-01', agente: 'A', ocupacion: 45.5, loginSeg: 100, baseSeg: 100 }];
  const wa = [{ fecha: '2026-10-01', agente: 'A', waSeg: 80, baseSeg: 100 }, { fecha: '2026-11-01', agente: 'A', waSeg: 80, baseSeg: 100 }];
  assert.deepEqual(L.ocupacionTotalPorMes(ll, wa, []), [{ mes: '2026-10', llamadas: 45.5, whatsapp: 80, total: 125.5 }]);
  assert.deepEqual(L.ocupacionTotalPorMes(ll, wa, ['2026-09']), []);
});

test('pantalla: «Ocupación» en WhatsApp junto al Flujo y «Total ocupación» encima de la gráfica de Total tráfico', () => {
  const w = PUB('js/trafico-whatsapp.js'), t = PUB('js/trafico.js'), tt = PUB('js/total-trafico.js');
  assert.ok(w.includes('subtabsWpp = _traficoSubtabsConOcupacion(campana, subtabsWpp);'));
  assert.ok(w.includes("_traficoOcupacionPestana(i, campana, 'tww')"));
  assert.ok(t.includes("esWpp ? 'Ocupación de WhatsApp' : ''"), 'tarjeta');
  const ini = tt.indexOf("'<div id=\"tt-ocup-'"), graf = tt.indexOf("<canvas id=\"tt-c-'");
  assert.ok(ini > 0 && ini < graf, 'encima de la gráfica de siempre');
  assert.ok(tt.includes('>Total ocupación</div>'));
  assert.ok(PUB('css/styles.css').includes('.tv-solo-meses [id^="tww-rango-"]{display:none !important;}'));
});
