// faseOW1-ocupacion-whatsapp-diagnostico.test.js — Ocupación de WhatsApp de ORLANT (Edwin, 07/12/2026), paso 1: ver los
// campos y las unidades de chat_16 («16. Productividad de agentes») sin guardar nada. Datos INVENTADOS.
'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { request, app, db, tokenFor, MASTER_PASSWORD } = require('./helpers');
const OC = require('../ocupacion');

test('diagnóstico de chat_16: 1 consulta, solo números y tiempos, con el disponible de agent_1 y sin guardar', async () => {
  const pedidos = [];
  Object.assign(process.env, { WOLKVOX_ORLANT_TOKEN: 'TOKEN-FALSO-OW1-no-es-real', WOLKVOX_ORLANT_SERVIDOR: 'servidorfalsoow1', OCUPACION_EXCLUIDOS: 'Excluida OW1' });
  app.locals.wolkvoxFetch = (url) => { const u = new URL(url); pedidos.push([u.searchParams.get('api'), u.searchParams.get('date_ini').slice(0, 8), u.searchParams.get('date_end').slice(0, 8)]); return Promise.resolve({ status: 200, json: () => Promise.resolve({ code: 200, msg: '2 records were found', data: [
    { agent_id: '9001', agent_name: 'ASESORA OW1 _falla', agent_dni: '1000000888', total_chats: 12, time: '01:30:00', tmo: 450, percent_transfer: '8.5 %', comments: 'texto inventado', customer_phone: '3000000000' },
    { agent_id: '9002', agent_name: 'EXCLUIDA OW1', total_chats: '3', time: '00:10:00' }] }) }); };
  try {
    OC.cargarDia(db, { campana: 'ORLANT', fecha: '2026-10-12', filas: [{ agenteId: '1', agente: 'ASESORA OW1', ocupacion: 50, loginSeg: 28800, ocupadoSeg: 12600, baseSeg: 25200 }] });
    const antes = db.prepare('SELECT COUNT(*) n FROM wolkvox_ocupacion').get().n;
    const H = { Authorization: 'Bearer ' + (await tokenFor('admin', MASTER_PASSWORD)) };
    const pedir = (c) => request(app).post('/api/wolkvox/diagnostico-ocupacion').set(H).send(Object.assign({ campana: 'ORLANT', mes: '2026-10' }, c));
    assert.equal((await pedir({ reporte: 'cdr_1' })).status, 400);
    assert.equal((await pedir({ reporte: 'chat_16', dia: '2026-09-12' })).status, 400, 'de otro mes');
    assert.equal((await pedir({ reporte: 'chat_16', campana: 'CLINICA AURORA' })).status, 400);
    assert.equal(pedidos.length, 0);
    const r = await pedir({ reporte: 'chat_16', dia: '2026-10-12' });
    assert.equal(r.status, 200, JSON.stringify(r.body));
    assert.deepEqual(pedidos, [['chat_16', '20261012', '20261012']]);
    const [a, x] = r.body.agentes;
    assert.deepEqual(a.valores, { total_chats: { tipo: 'number', valor: '12' }, time: { tipo: 'string', valor: '01:30:00' }, tmo: { tipo: 'number', valor: '450' }, percent_transfer: { tipo: 'string', valor: '8.5 %' } });
    assert.deepEqual(a.disponible, { baseSeg: 25200, loginSeg: 28800, dias: 1 }, 'la cuenta «_falla» se une');
    assert.equal(x.excluido, true);
    const todo = JSON.stringify(r.body);
    for (const s of ['1000000888', '3000000000', 'texto inventado', '9001']) assert.ok(!todo.includes(s), s);
    assert.equal(db.prepare('SELECT COUNT(*) n FROM wolkvox_ocupacion').get().n, antes, 'no guarda nada');
    assert.equal((await pedir({ reporte: 'chat_16' })).status, 429);
  } finally { delete app.locals.wolkvoxFetch; for (const k of ['WOLKVOX_ORLANT_TOKEN', 'WOLKVOX_ORLANT_SERVIDOR', 'OCUPACION_EXCLUIDOS']) delete process.env[k]; }
});
