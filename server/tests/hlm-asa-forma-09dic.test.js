'use strict';
// Diagnóstico del ASA de HLM (pedido del usuario, 09/12/2026): «Probar» de skill_1 muestra la FORMA del ASA y del ATA
// de cada skill, con los dígitos tapados; nunca el valor. Token, servidor y datos INVENTADOS.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { app, request, tokenFor, MASTER_PASSWORD } = require('./helpers');
const wv = require('../wolkvox');

const CUERPO = { code: 200, msg: '4 records were found', data: [
  { skill_id: '4032', skill_name: 'LINEA INVENTADA', inbound_calls: '461', asa: '1,019.38', ata: '766.13' },
  { skill_id: '4316', skill_name: 'OTRA INVENTADA', inbound_calls: '83', asa: '7.83', ATA: 239 },
  { skill_id: '77', skill_name: 'SIN ASA INVENTADA', inbound_calls: '1' },
  { skill_id: 'x9', skill_name: 'RARA INVENTADA', asa: '', ata: null }] };

test('formasDeTiempos: solo la forma (dígitos como 9, letras como x), nunca el valor', () => {
  const f = wv.formasDeTiempos(CUERPO);
  assert.deepEqual(f, [
    { skillId: '4032', formas: { asa: 'texto «9,999.99»', ata: 'texto «999.99»' } },
    { skillId: '4316', formas: { asa: 'texto «9.99»', ata: 'número' } },
    { skillId: '77', formas: { asa: 'no viene' } },
    { skillId: '9', formas: { asa: 'texto vacío', ata: 'null' } }]);
  assert.ok(!JSON.stringify(f).includes('1,019') && !JSON.stringify(f).includes('766') && !JSON.stringify(f).includes('INVENTADA'));
  assert.deepEqual(wv.formasDeTiempos({ data: [{ asa: '0:12:46h' }] })[0].formas.asa, 'texto «9:99:99x»');
  assert.deepEqual(wv.formasDeTiempos(null), []);
});

test('«Probar» de skill_1 devuelve las formas; otro reporte, no', async () => {
  const prev = { t: process.env.WOLKVOX_HLM_TOKEN, s: process.env.WOLKVOX_HLM_SERVIDOR };
  process.env.WOLKVOX_HLM_TOKEN = 'TOKEN-FALSO-HLM-forma'; process.env.WOLKVOX_HLM_SERVIDOR = 'servidorfalsohlmforma';
  const pedidos = [];
  app.locals.wolkvoxFetch = async (url) => { pedidos.push(new URL(url).searchParams.get('api')); return { status: 200, json: () => Promise.resolve(CUERPO) }; };
  try {
    const admin = await tokenFor('admin', MASTER_PASSWORD);
    const r = await request(app).post('/api/wolkvox/probar').set({ Authorization: 'Bearer ' + admin }).send({ campana: 'HOSPITAL LA MARIA - CASTILLA', reporte: 'skill_1', fecha: '2026-12-07' });
    assert.equal(r.status, 200, JSON.stringify(r.body));
    assert.equal(r.body.formasTiempos[0].formas.asa, 'texto «9,999.99»');
    assert.ok(!JSON.stringify(r.body).includes('1,019'));
    assert.deepEqual(pedidos, ['skill_1']);
  } finally {
    delete app.locals.wolkvoxFetch;
    if (prev.t === undefined) delete process.env.WOLKVOX_HLM_TOKEN; else process.env.WOLKVOX_HLM_TOKEN = prev.t;
    if (prev.s === undefined) delete process.env.WOLKVOX_HLM_SERVIDOR; else process.env.WOLKVOX_HLM_SERVIDOR = prev.s;
  }
});
