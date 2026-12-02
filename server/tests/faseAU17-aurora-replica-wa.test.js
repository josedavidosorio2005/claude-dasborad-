// faseAU17-aurora-replica-wa.test.js — Fase AU17 (Edwin, reunión 02/12/2026), réplica «CLINICA AURORA PRUEBAS API»:
//  a) el WhatsApp de salida (código de skill 0) entra en la Tipificación de los agentes de Inconexión y cuenta como salida;
//  b) el Tráfico de WhatsApp toma recibidos y contestados de skill_1 (el reporte de Wolkvox), no solo los chats con
//     asesor de chat_1, y suma los días que solo trae skill_1.
// Nunca el Aurora real. Wolkvox FALSO, token y datos INVENTADOS.
'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { db } = require('./helpers');
const auto = require('../wolkvox-auto');
const M = require('../wolkvox-modulos');
const AG = require('../wolkvox-agentes');
const tip = require('../tipificaciones');

const R = 'CLINICA AURORA PRUEBAS API';
const ENV = { NODE_ENV: 'test', WOLKVOX_AURORA_TOKEN: 'TOKEN-FALSO-AU17-no-es-real', WOLKVOX_AURORA_SERVIDOR: 'servidorfalsoau17' };
const AHORA = new Date('2026-11-26T20:00:00Z');
const UNO = 'AGENTE INVENTADO AU17', OTRO = 'AGENTE INVENTADO NO ES DE INCONEXION';
const ok = (c) => Promise.resolve({ status: 200, json: () => Promise.resolve(c) });
const chat = (x) => Object.assign({ conn_id: 'c', channel: 'whatsapp', date: '2026-09-02 08:00:00', date_close: '2026-09-02 08:30:00', agent_id: '1', agent_name: UNO, skill_id: '50', first_response_time: '30', cod_act: '7', description_cod_act: 'CITA INVENTADA', customer_phone: '3000000017' }, x || {});
const skill1 = () => [
  { skill_id: '4009', skill_name: 'LINEA DE ENTRADA', inbound_calls: '10', answer_calls: '9', abandon_calls: '1' },
  { skill_id: '50', skill_name: 'WHATSAPP', inbound_calls: '52', answer_calls: '45', abandon_calls: '7', ata: '0:1:0' },
];
const fetch = (url) => {
  const api = new URL(url).searchParams.get('api');
  if (api === 'skill_1') return ok({ code: 200, msg: '2 records were found', data: skill1() });
  if (api === 'chat_1') return ok({ code: 200, msg: '4 records were found', data: [chat(), chat({ skill_id: '0', description_cod_act: 'RECORDATORIO INVENTADO' }), chat({ skill_id: '0', agent_name: OTRO }), chat({ skill_id: '0', agent_name: UNO, date: '2026-09-03 09:00:00', date_close: '2026-09-03 09:10:00' })] });
  return ok({ code: 200, msg: '0 records were found', data: [] });
};
auto.asegurarTablas(db);
AG.guardar(db, R, { incluidos: [], agregar: [UNO] }, 'prueba');

test('AU17: salida (código 0) de los agentes de Inconexión en la Tipificación, como salida; el otro agente no', async () => {
  await auto.correrUnaVez({ db, destino: 'aurora_replica', env: ENV, ahora: AHORA, mes: '2026-09', fetchImpl: fetch, franja: 'au17 flujo', logEvent: () => {} });
  const r = await M.correrModulo('whatsapp', { db, destino: 'aurora_replica', env: ENV, ahora: AHORA, mes: '2026-09', fetchImpl: fetch, logEvent: () => {} });
  assert.equal(r.estado, 'ok', r.detalle);
  const q = { campana: R, canal: 'WHATSAPP', mes: '2026-09' };
  assert.equal(tip.tipificacionesPorTipo(db, Object.assign({ sentido: 'salida' }, q)).total, 2, '2 de salida de la asesora de Inconexión');
  assert.equal(tip.tipificacionesPorTipo(db, Object.assign({ sentido: 'entrada' }, q)).total, 1);
  assert.equal(db.prepare("SELECT COUNT(*) n FROM tipificaciones WHERE campana = ? AND agente = ?").get(R, OTRO).n, 0, 'solo agentes de Inconexión');
  assert.ok(db.prepare("SELECT COUNT(*) n FROM tipificaciones WHERE campana = ? AND skill = 'WHATSAPP DE SALIDA'").get(R).n >= 2);
});

test('AU17: Tráfico de WhatsApp con recibidos y contestados de skill_1 (52/45 como Wolkvox, no los chats con asesor)', () => {
  const f = db.prepare("SELECT totalWhatsapp, contestados, abandonados FROM trafico_whatsapp WHERE campana = ? AND fechaInicio = '2026-09-02' AND colaWhatsapp = 'WHATSAPP'").get(R);
  assert.deepEqual([f.totalWhatsapp, f.contestados, f.abandonados], [52, 45, 7]);
  const otroDia = db.prepare("SELECT totalWhatsapp FROM trafico_whatsapp WHERE campana = ? AND fechaInicio = '2026-09-15' AND colaWhatsapp = 'WHATSAPP'").get(R);
  assert.equal(otroDia && otroDia.totalWhatsapp, 52, 'un día sin chats en chat_1 pero con skill_1 también entra');
});

test('AU17: el Aurora real no se toca', () => {
  assert.equal(db.prepare("SELECT COUNT(*) n FROM trafico_whatsapp WHERE campana = 'CLINICA AURORA'").get().n, 0);
  assert.ok(tip.condSalidaWhatsappSql('CLINICA AURORA').includes('4062'), 'la real sigue con su regla');
});
