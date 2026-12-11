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
  assert.deepEqual(Object.keys(r.filas[0]).sort(), ['abre', 'agente', 'cierre', 'fin', 'ini'], 'solo el asesor y sus horas: nada del cliente');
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

// ── Revisión del #1100 (07/12/2026) ──
// Los casos de aquí usan una base aparte (solo las tablas de la ocupación) para no mezclarse con los de arriba.
const DB3 = require('better-sqlite3');
function baseNueva() {
  const d = new DB3(':memory:');
  OC.asegurarTabla(d);
  return d;
}
const enBase = (d, cierre, lista, hasta) => OC.cargarChats(d, { campana: 'ORLANT', desde: cierre, hasta: hasta || cierre, filas: lista.map(([agente, ini, fin]) => ({ cierre: fin.slice(0, 10), agente, ini: seg(ini), fin: seg(fin) })) });
const pctDe = (d, agente) => { const a = L.ocupacionWhatsappAgregar(OC.listarWhatsapp(d, 'ORLANT'), {}).porAsesor.find((x) => x.agente === agente); return a && a.promedio; };

test('los 4 casos pedidos: chats que se cruzan, de un día para otro, asesor sin chats y uno que pasaría de 100 % sin el tope', () => {
  const d = baseNueva();
  for (const f of ['2026-10-06', '2026-10-07']) OC.cargarDia(d, { campana: 'ORLANT', fecha: f, filas: [dia('CRUZADOS', 14400), dia('DOS DIAS', 14400), dia('SIN CHATS', 14400), dia('PASADO', 3600)] });
  enBase(d, '2026-10-06', [
    ['CRUZADOS', '2026-10-06 08:00:00', '2026-10-06 10:00:00'], ['CRUZADOS', '2026-10-06 09:00:00', '2026-10-06 11:00:00'], ['CRUZADOS', '2026-10-06 09:15:00', '2026-10-06 09:30:00'], // 3 h, no 4 h 15
    ['CRUZADOS', '2026-10-06 13:00:00', '2026-10-06 14:00:00'], // + 1 h, con hueco
    ['DOS DIAS', '2026-10-06 14:00:00', '2026-10-06 15:00:00'],
    ['DOS DIAS', '2026-10-06 16:30:00', '2026-10-06 17:00:00'],
    ['PASADO', '2026-10-06 07:00:00', '2026-10-06 17:00:00']]); // 10 h abiertas y 1 h disponible: 1.000 % sin el tope
  enBase(d, '2026-10-07', [
    ['DOS DIAS', '2026-10-06 16:00:00', '2026-10-07 08:00:00'], // abre el 6 y cierra el 7: la noche no cuenta
    ['DOS DIAS', '2026-10-07 09:00:00', '2026-10-07 09:30:00'],
    ['PASADO', '2026-10-07 07:00:00', '2026-10-07 07:30:00']]);
  const f = OC.listarWhatsapp(d, 'ORLANT');
  const de = (a) => f.filter((x) => x.agente === a).map((x) => [x.fecha, x.waSeg]);
  assert.deepEqual(de('CRUZADOS'), [['2026-10-06', 14400], ['2026-10-07', 0]]);
  // El 6: de 14 a 15 y de 16 a 17 (el último movimiento del día). El 7: de 8:00 (el cierre) solo cuenta lo de 9:00 a 9:30.
  assert.deepEqual(de('DOS DIAS'), [['2026-10-06', 7200], ['2026-10-07', 1800]]);
  assert.deepEqual(de('SIN CHATS'), [['2026-10-06', 0], ['2026-10-07', 0]]);
  assert.deepEqual(de('PASADO'), [['2026-10-06', 3600], ['2026-10-07', 1800]]);
  assert.deepEqual(['CRUZADOS', 'DOS DIAS', 'SIN CHATS', 'PASADO'].map((a) => pctDe(d, a)), [50, 31.3, 0, 75]);
  assert.equal(L.ocupacionWhatsappAgregar(f, {}).promedio, 30.8, '28.800 ÷ 93.600: el asesor sin chats también divide');
});

test('contra un cálculo aparte, minuto a minuto: 400 chats al azar (siempre los mismos)', () => {
  const d = baseNueva();
  let s = 20261207; const azar = (n) => { s = (s * 1103515245 + 12345) % 2147483648; return Math.floor((s / 2147483648) * n); };
  const asesores = ['A UNO', 'B DOS', 'C TRES_falla', 'C TRES'], base0 = seg('2026-10-28 00:00:00');
  const chats = [];
  for (let k = 0; k < 400; k++) { const fin = base0 + azar(8 * 1440) * 60, ini = fin - (1 + azar(k % 9 === 0 ? 1500 : 90)) * 60; chats.push([asesores[azar(4)], ini, fin]); }
  const fechaDe = (x) => new Date(x * 1000).toISOString().slice(0, 10);
  for (const f of [...new Set(chats.map((c) => fechaDe(c[2])))]) {
    OC.cargarDia(d, { campana: 'ORLANT', fecha: f, filas: [dia('A UNO', 20000), dia('B DOS', 9000), dia('C TRES', 15000), dia('C TRES_falla', 1200)] });
    OC.cargarChats(d, { campana: 'ORLANT', desde: f, hasta: f, filas: chats.filter((c) => fechaDe(c[2]) === f).map(([agente, ini, fin]) => ({ cierre: f, agente, ini, fin })) });
  }
  const filas = OC.listarWhatsapp(d, 'ORLANT');
  assert.ok(filas.length >= 21);
  for (const r of filas) {
    const suyos = chats.filter((c) => c[0].replace('_falla', '') === r.agente), dia0 = seg(r.fecha + ' 00:00:00');
    const mov = suyos.flatMap((c) => [c[1], c[2]]).filter((p) => p >= dia0 + 6 * 3600 && p <= dia0 + 20 * 3600);
    let min = 0;
    for (let t = Math.min(...mov); t < Math.max(...mov); t += 60) if (suyos.some((c) => c[1] <= t && t < c[2])) min++;
    assert.equal(r.waSeg, Math.min(r.baseSeg, min * 60), r.agente + ' ' + r.fecha);
    assert.ok(r.waSeg <= r.baseSeg);
  }
});

test('cambio de mes: un chat que abre el 31/10 y cierra el 1/11 suma a los dos meses; recargar un mes no toca el otro', () => {
  const d = baseNueva();
  for (const f of ['2026-10-31', '2026-11-01']) OC.cargarDia(d, { campana: 'ORLANT', fecha: f, filas: [dia('MES OW2', 10000)] });
  const octubre = () => enBase(d, '2026-10-01', [['MES OW2', '2026-10-31 15:00:00', '2026-10-31 18:00:00']], '2026-10-31');
  const chatCruzado = ['MES OW2', '2026-10-31 14:00:00', '2026-11-01 08:00:00'];
  octubre();
  assert.deepEqual(OC.listarWhatsapp(d, 'ORLANT').map((f) => [f.fecha, f.waSeg]), [['2026-10-31', 10000]], 'noviembre sin descargar no cuenta (3 h, con tope)');
  d.prepare('DELETE FROM wolkvox_ocupacion_chats').run();
  enBase(d, '2026-10-01', [['MES OW2', '2026-10-31 15:00:00', '2026-10-31 15:30:00']], '2026-10-31');
  enBase(d, '2026-11-01', [chatCruzado, ['MES OW2', '2026-11-01 09:00:00', '2026-11-01 09:10:00']], '2026-11-30');
  const esperado = [['2026-10-31', 5400], ['2026-11-01', 600]]; // el 31: de 14:00 a 15:30, ya con el chat cruzado
  assert.deepEqual(OC.listarWhatsapp(d, 'ORLANT').map((f) => [f.fecha, f.waSeg]), esperado);
  enBase(d, '2026-10-01', [['MES OW2', '2026-10-31 15:00:00', '2026-10-31 15:30:00']], '2026-10-31');
  assert.deepEqual(OC.listarWhatsapp(d, 'ORLANT').map((f) => [f.fecha, f.waSeg]), esperado, 'recargar octubre no borra el chat que cerró en noviembre');
  // La respuesta de noviembre trae el chat que abrió en octubre (Wolkvox filtra por cierre): entra en noviembre.
  const r = OC.chatsAbiertos([chat({ date: '2026-10-31 14:00:00', date_close: '2026-11-01 08:00:00', time_on_agent: '18:00:00' })], { desde: '2026-11-01', hasta: '2026-11-30' });
  assert.deepEqual(r.filas.map((f) => [f.cierre, f.ini]), [['2026-11-01', seg('2026-10-31 14:00:00')]]);
});

test('hora de Colombia: el resultado no depende de la zona del servidor y la noche no cambia de día', () => {
  const antes = process.env.TZ;
  const todas = ['UTC', 'America/Bogota', 'Asia/Tokyo'].map((tz) => {
    process.env.TZ = tz;
    try {
      const d = baseNueva();
      OC.cargarDia(d, { campana: 'ORLANT', fecha: '2026-10-05', filas: [dia('HORA OW2', 30000)] });
      const r = OC.chatsAbiertos([
        chat({ agent_name: 'HORA OW2', date: '2026-10-05 07:00:00', date_close: '2026-10-05 09:00:00', time_on_agent: '2:00:00' }),
        chat({ agent_name: 'HORA OW2', date: '2026-10-05 19:30:00', date_close: '2026-10-05 23:30:00', time_on_agent: '4:00:00' }), // en UTC ya sería el 6
      ], { desde: '2026-10-05', hasta: '2026-10-05' });
      OC.cargarChats(d, { campana: 'ORLANT', desde: '2026-10-05', hasta: '2026-10-05', filas: r.filas });
      return JSON.stringify([r, OC.listarWhatsapp(d, 'ORLANT')]);
    } finally { if (antes === undefined) delete process.env.TZ; else process.env.TZ = antes; }
  });
  assert.equal(new Set(todas).size, 1);
  assert.deepEqual(JSON.parse(todas[0])[1].map((f) => [f.fecha, f.waSeg]), [['2026-10-05', 7200]]);
});

test('la corrida del día 1 guarda los chats del último día del mes anterior, con la hora de Colombia', async () => {
  const pedidos = [];
  const f = (url) => { const u = new URL(url); pedidos.push(u.searchParams.get('date_ini').slice(0, 8)); return ok([chat({ agent_name: 'DIA UNO OW2', date: '2026-11-30 08:00:00', date_close: '2026-11-30 09:00:00', time_on_agent: '01:00:00' })]); };
  const r = await correr('whatsapp', { programada: true, fetchImpl: f, franja: 'ow2 dia1', ahora: new Date('2026-12-02T03:30:00Z') }); // 1/12, 10:30 p. m. en Colombia
  assert.equal(r.estado, 'ok', r.detalle);
  assert.deepEqual(pedidos, ['20261130']);
  assert.deepEqual(db.prepare("SELECT DISTINCT cierre FROM wolkvox_ocupacion_chats WHERE agente = 'DIA UNO OW2'").all(), [{ cierre: '2026-11-30' }]);
});

test('si la base no deja guardar los chats, la Tipificación de ese día se guarda igual; el histórico sí da error', async () => {
  const f = () => ok([chat({ date: '2026-12-06 08:00:00', date_close: '2026-12-06 09:00:00', time_on_agent: '01:00:00' })]);
  const n = () => db.prepare("SELECT COUNT(*) n FROM wolkvox_ocupacion_chats").get().n;
  const antes = n();
  db.exec("CREATE TRIGGER ow2_falla BEFORE INSERT ON wolkvox_ocupacion_chats BEGIN SELECT RAISE(ABORT, 'falla inventada'); END");
  try {
    const r = await correr('whatsapp', { programada: true, fetchImpl: f, franja: 'ow2 falla' });
    assert.equal(r.estado, 'ok', r.detalle);
    assert.match(r.detalle, /ocupación de WhatsApp sin cambios \(no se pudo guardar en la base\)/);
    assert.match(r.detalle, /Tipificación de WhatsApp: 1 chats → 1 filas/);
    const h = await correr('ocupacion_whatsapp', { mes: '2026-10', fetchImpl: () => ok([chat({ date: '2026-10-06 08:00:00', date_close: '2026-10-06 09:00:00', time_on_agent: '01:00:00' })]), franja: 'ow2 falla h' });
    assert.deepEqual([h.estado, h.error], ['error', 'no_guardado']);
  } finally { db.exec('DROP TRIGGER ow2_falla'); }
  assert.equal(n(), antes, 'nada se borró');
});

test('histórico con un formato inesperado: error que dice la forma de los campos, sin valores, y sin tocar lo guardado', async () => {
  const n = () => db.prepare('SELECT COUNT(*) n, MAX(id) m FROM wolkvox_ocupacion_chats').get();
  const antes = n();
  const r = await correr('ocupacion_whatsapp', { mes: '2026-10', franja: 'ow2 formato', fetchImpl: () => ok([chat({ date: '06/10/2026 08:15', date_close: '06/10/2026 09:47', time_on_agent: '1h 32m' })]) });
  assert.deepEqual([r.estado, r.error], ['error', 'respuesta_invalida']);
  assert.match(r.detalle, /1 chats, date_close «99\/99\/9999 99:99», time_on_agent «9a 99a»/);
  assert.ok(!/09:47|ASESORA OW2|CLIENTE/.test(r.detalle));
  assert.deepEqual(n(), antes);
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
