// faseOW2-ocupacion-whatsapp.test.js — Ocupación de WhatsApp de ORLANT (pedido de Edwin, 07/12/2026):
// tiempo en WhatsApp (chat_16) ÷ tiempo disponible (conectado − auxiliares, agent_1), por asesor, día y mes; y «Total
// ocupación» = ocupación de llamadas % + ocupación de WhatsApp %. Datos INVENTADOS.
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
const resp = (data) => Promise.resolve({ status: 200, json: () => Promise.resolve({ code: 200, msg: data.length + ' records were found', data }) });
const correr = (x) => M.correrModulo('ocupacion_whatsapp', Object.assign({ db, env: ENV, ahora: new Date('2026-12-07T15:00:00Z'), logEvent: () => {}, destino: 'orlant_real', dormir: async () => {} }, x));

test('lector de chat_16: solo nombre y tiempo; sin tiempo no entra; sin la columna, error', () => {
  const p = OC.filasDeChat16([{ agent_id: '9001', agent_name: 'ASESORA OW2', agent_dni: '1000000999', total_chats: '12', time: '01:30:00' }, { AGENT_NAME: 'ASESOR B', TIME: 600 }, { agent_name: 'SIN DATO', time: '' }, { agent_name: '', time: '00:01:00' }]);
  assert.deepEqual(p.filas, [{ agente: 'ASESORA OW2', seg: 5400 }, { agente: 'ASESOR B', seg: 600 }]);
  assert.equal(p.sinDato, 2);
  assert.ok(OC.filasDeChat16([{ agent_name: 'A' }]).error);
  assert.ok(OC.filasDeChat16(null).error);
  assert.deepEqual(OC.filasDeChat16([]).filas, []);
});

test('módulo: un día por consulta (chat_16), 5 s entre días, reemplaza con respaldo; un día vacío no borra', async () => {
  const pedidos = [], esperas = [];
  const f = (url) => { const u = new URL(url); pedidos.push([u.searchParams.get('api'), u.searchParams.get('date_ini').slice(0, 8), u.searchParams.get('date_end').slice(0, 8)]); return resp([{ agent_name: 'ASESORA OW2', time: '02:00:00' }, { agent_id: 'chat_bot', agent_name: 'chat_bot', time: '09:00:00' }]); };
  const r = await correr({ mes: '2026-11', desde: '2026-11-03', hasta: '2026-11-04', fetchImpl: f, franja: 'ow2 a', dormir: async (ms) => { esperas.push(ms); } });
  assert.equal(r.estado, 'ok', r.detalle);
  assert.deepEqual(pedidos, [['chat_16', '20261103', '20261103'], ['chat_16', '20261104', '20261104']]);
  assert.deepEqual(esperas, [5000]);
  assert.match(r.detalle, /ocupación de WhatsApp de 2 de 2 días/);
  await correr({ mes: '2026-11', desde: '2026-11-03', hasta: '2026-11-03', fetchImpl: f, franja: 'ow2 b' });
  const n = (t) => db.prepare('SELECT COUNT(*) n FROM ' + t + " WHERE fecha = '2026-11-03'").get().n;
  assert.equal(n('wolkvox_ocupacion_whatsapp'), 2, 'repetir el día no duplica');
  assert.equal(n('wolkvox_ocupacion_whatsapp_respaldo'), 2);
  await correr({ mes: '2026-11', desde: '2026-11-03', hasta: '2026-11-03', fetchImpl: () => resp([]), franja: 'ow2 c' });
  assert.equal(n('wolkvox_ocupacion_whatsapp'), 2, 'vacío no borra');
  const raro = await correr({ mes: '2026-11', desde: '2026-11-03', hasta: '2026-11-05', fetchImpl: () => resp([{ otra: 1 }]), franja: 'ow2 d' });
  assert.equal(raro.estado, 'error');
  assert.equal(n('wolkvox_ocupacion_whatsapp'), 2);
  let k = 0;
  const x = await correr({ mes: '2026-10', desde: '2026-10-01', hasta: '2026-10-05', fetchImpl: () => { k++; return Promise.resolve({ status: 403, json: () => Promise.resolve({}) }); }, franja: 'ow2 403' });
  assert.deepEqual([x.estado, k], ['error', 1], 'al primer 403 se para');
});

test('solo el ORLANT real tiene el módulo', () => {
  for (const k of Object.keys(D.DESTINOS)) assert.equal(D.moduloPermitido(D.DESTINOS[k], 'ocupacion_whatsapp'), k === 'orlant_real', k);
  assert.throws(() => OC.cargarDiaWhatsapp(db, { campana: 'MOBILIZE', fecha: '2026-11-03', filas: [] }));
});

test('la API une «_falla», quita excluidos y el chat bot, y solo cuenta los días con chat_16', async () => {
  process.env.OCUPACION_EXCLUIDOS = 'Excluida OW2';
  try {
    const dia = (fecha, ag, baseSeg) => ({ agenteId: '', agente: ag, ocupacion: 40, loginSeg: baseSeg + 600, ocupadoSeg: baseSeg * 0.4, baseSeg });
    OC.cargarDia(db, { campana: 'ORLANT', fecha: '2026-09-01', filas: [dia('', 'Asesora Ów2', 10000), dia('', 'ASESORA OW2_falla', 2000), dia('', 'EXCLUIDA OW2', 9000), dia('', 'SOLO LLAMADAS OW2', 8000)] });
    OC.cargarDia(db, { campana: 'ORLANT', fecha: '2026-09-02', filas: [dia('', 'Asesora Ów2', 10000)] }); // sin chat_16: no cuenta
    OC.cargarDiaWhatsapp(db, { campana: 'ORLANT', fecha: '2026-09-01', filas: [{ agente: 'ASESORA OW2', seg: 9000 }, { agente: 'ASESORA OW2_FALLA', seg: 6000 }, { agente: 'EXCLUIDA OW2', seg: 5000 }, { agente: 'chat_bot', seg: 99999 }] });
    const t = await tokenFor('admin', MASTER_PASSWORD);
    const pedir = (c) => request(app).get('/api/calidad/ocupacion-whatsapp' + c).set('Authorization', 'Bearer ' + t);
    const r = await pedir('?campana=ORLANT');
    assert.equal(r.status, 200);
    const sep = r.body.filter((f) => f.fecha.startsWith('2026-09'));
    assert.deepEqual(sep.map((f) => [f.fecha, OC.normNombre(f.agente), f.waSeg, f.baseSeg]), [['2026-09-01', 'ASESORA OW2', 15000, 12000], ['2026-09-01', 'SOLO LLAMADAS OW2', 0, 8000]]);
    assert.equal((await request(app).get('/api/calidad/ocupacion-whatsapp?campana=ORLANT')).status, 401);
    assert.equal((await pedir('')).status, 400);
    assert.deepEqual((await pedir('?campana=MOBILIZE')).body, []);
    // Por asesor pasa de 100 %; el general es Σ ÷ Σ: 15.000 ÷ 20.000.
    const a = L.ocupacionWhatsappAgregar(sep, {});
    assert.deepEqual(a.porAsesor.map((x) => x.promedio), [125, 0]);
    assert.equal(a.promedio, 75);
  } finally { delete process.env.OCUPACION_EXCLUIDOS; }
});

test('cálculo: por mes, sin quien no tiene tiempo disponible ni la cuenta «Pruebas»; filtro de meses', () => {
  const f = [
    { fecha: '2026-10-01', agente: 'A', waSeg: 3600, baseSeg: 7200 },
    { fecha: '2026-11-01', agente: 'A', waSeg: 9000, baseSeg: 6000 },
    { fecha: '2026-11-02', agente: 'A', waSeg: 600, baseSeg: 0 }, // chat cerrado un día sin conexión: es tiempo del mes
    { fecha: '2026-11-01', agente: 'SIN BASE', waSeg: 5000, baseSeg: 0 },
    { fecha: '2026-11-01', agente: 'Pruebas', waSeg: 5000, baseSeg: 5000 },
  ];
  const a = L.ocupacionWhatsappAgregar(f, {});
  assert.deepEqual(a.serie.map((s) => [s.periodo, s.promedio]), [['2026-10', 50], ['2026-11', 160]]);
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
