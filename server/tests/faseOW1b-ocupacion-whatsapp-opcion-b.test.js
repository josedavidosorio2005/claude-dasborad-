// faseOW1b-ocupacion-whatsapp-opcion-b.test.js — Ocupación de WhatsApp de ORLANT, opción B (usuario, 07/12/2026):
// tiempo con al menos un chat abierto, contado una sola vez y dentro del tiempo disponible. Sin guardar. Datos INVENTADOS.
'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { request, app, db, tokenFor, MASTER_PASSWORD } = require('./helpers');
const OC = require('../ocupacion');

test('unirIntervalos: los chats a la vez cuentan una sola vez', () => {
  assert.deepEqual(OC.unirIntervalos([[10, 20], [15, 30], [40, 50], [42, 45]]), [[10, 30], [40, 50]]);
  assert.deepEqual(OC.unirIntervalos([]), []);
});

test('diagnóstico de chat_1: 1 consulta, unión por asesor y día con tope en el disponible, sin datos del cliente y sin guardar', async () => {
  const pedidos = [];
  Object.assign(process.env, { WOLKVOX_ORLANT_TOKEN: 'TOKEN-FALSO-OW1B-no-es-real', WOLKVOX_ORLANT_SERVIDOR: 'servidorfalsoow1b', OCUPACION_EXCLUIDOS: 'Excluida OW1B' });
  const chat = (x) => Object.assign({ conn_id: 'c', agent_name: 'ASESORA OW1B', customer_name: 'CLIENTE INVENTADO', customer_phone: '3000000000', comments: 'texto inventado' }, x);
  app.locals.wolkvoxFetch = (url) => { const u = new URL(url); pedidos.push([u.searchParams.get('api'), u.searchParams.get('date_ini').slice(0, 8), u.searchParams.get('date_end').slice(0, 8)]); return Promise.resolve({ status: 200, json: () => Promise.resolve({ code: 200, msg: '6 records were found', data: [
    // 12/10: 8:00–9:00 y 8:30–10:00 (a la vez) = 2 h, no 2,5; y 11:00–12:00 por la cuenta «_falla». Total 3 h de 6 h.
    chat({ date: '2026-10-12 07:50:00', date_close: '2026-10-12 09:00:00', time_on_agent: '01:00:00' }),
    chat({ date: '2026-10-12 08:30:00', date_close: '2026-10-12 10:00:00', time_on_agent: 5400 }),
    chat({ agent_name: 'ASESORA OW1B_falla', date: '2026-10-12 11:00:00', date_close: '2026-10-12 12:00:00', time_on_agent: '01:00:00' }),
    // Del 13 a las 17:00 al 14 a las 7:00 (queda abierto de noche): el 13 tiene 2 h disponibles; el 14 no tiene.
    chat({ date: '2026-10-13 17:00:00', date_close: '2026-10-14 07:00:00', time_on_agent: '14:00:00' }),
    chat({ agent_name: 'EXCLUIDA OW1B', date: '2026-10-12 08:00:00', date_close: '2026-10-12 09:00:00', time_on_agent: '01:00:00' }),
    chat({ date: '2026-10-12 08:00:00', date_close: '', time_on_agent: '01:00:00' })] }) }); };
  try {
    const dia = (agente, baseSeg) => ({ agenteId: '1', agente, ocupacion: 40, loginSeg: baseSeg + 600, ocupadoSeg: baseSeg * 0.4, baseSeg });
    OC.cargarDia(db, { campana: 'ORLANT', fecha: '2026-10-12', filas: [dia('ASESORA OW1B', 21600), dia('SIN CHATS OW1B', 10000), dia('EXCLUIDA OW1B', 9000)] });
    OC.cargarDia(db, { campana: 'ORLANT', fecha: '2026-10-13', filas: [dia('ASESORA OW1B', 7200)] });
    const foto = () => JSON.stringify(['wolkvox_ocupacion', 'wolkvox_ocupacion_respaldo', 'tipificaciones'].map((t) => db.prepare('SELECT COUNT(*) n FROM ' + t).get().n));
    const antes = foto();
    const H = { Authorization: 'Bearer ' + (await tokenFor('admin', MASTER_PASSWORD)) };
    const pedir = (c) => request(app).post('/api/wolkvox/diagnostico-ocupacion').set(H).send(Object.assign({ campana: 'ORLANT', mes: '2026-10', reporte: 'chat_1' }, c));
    assert.equal((await pedir({ campana: 'CLINICA AURORA' })).status, 400);
    const r = await pedir({});
    assert.equal(r.status, 200, JSON.stringify(r.body));
    assert.deepEqual(pedidos, [['chat_1', '20261001', '20261031']]);
    const de = (n) => r.body.filas.find((f) => f.agente === n);
    const a = de('ASESORA OW1B');
    assert.deepEqual([a.chats, a.baseSeg, a.sumaSeg], [4, 28800, 3600 + 5400 + 3600 + 50400]);
    assert.equal(a.bDiaSeg, 10800 + 7200, '3 h del 12 (los chats a la vez, una vez) + 2 h del 13 (tope en el disponible)');
    assert.equal(a.bJornadaSeg, 10800, 'el 13 el único movimiento es la apertura: la noche no cuenta');
    assert.deepEqual([de('SIN CHATS OW1B').chats, de('SIN CHATS OW1B').bDiaSeg], [0, 0]);
    assert.ok(!de('EXCLUIDA OW1B'));
    assert.deepEqual([r.body.chats, r.body.sinDato, r.body.otros, r.body.incoherentes], [6, 1, 1, 0]);
    for (const s of ['CLIENTE INVENTADO', '3000000000', 'texto inventado']) assert.ok(!JSON.stringify(r.body).includes(s), s);
    assert.equal(foto(), antes, 'no guarda nada');
  } finally { delete app.locals.wolkvoxFetch; for (const k of ['WOLKVOX_ORLANT_TOKEN', 'WOLKVOX_ORLANT_SERVIDOR', 'OCUPACION_EXCLUIDOS']) delete process.env[k]; }
});
