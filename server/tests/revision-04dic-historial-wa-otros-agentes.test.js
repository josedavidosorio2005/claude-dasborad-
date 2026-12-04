'use strict';
// revision-04dic-historial-wa-otros-agentes.test.js — hallazgo de la primera corrida de la Aurora real (04/12/2026),
// arreglado el mismo día. El Historial de WhatsApp de Aurora (la real y la réplica) decía «-188 de otros agentes
// fuera». La Tipificación de WhatsApp toma los chats con asesor de los 3 skills de Edwin MÁS los de salida (código de
// skill 0, Fase AU17), pero la cuenta de «otros agentes» restaba todos esos chats solo de los de entrada. Ahora se
// cuenta sobre los mismos chats que se filtran, así que nunca da negativa. Solo cambia el texto; los datos no.
// Wolkvox FALSO; token, agentes y datos INVENTADOS.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { db } = require('./helpers');
const M = require('../wolkvox-modulos');
const AG = require('../wolkvox-agentes');

const REAL = 'CLINICA AURORA', REPLICA = 'CLINICA AURORA PRUEBAS API';
const ENV = { NODE_ENV: 'test', WOLKVOX_AURORA_TOKEN: 'TOKEN-FALSO-REV04DIC-no-es-real', WOLKVOX_AURORA_SERVIDOR: 'servidorfalsorev04dic' };
const AHORA = new Date('2026-12-04T15:00:00Z'); // 10:00 de Colombia del 04/12: del 01 al 03/12
const UNO = 'AGENTE INVENTADO REV04DIC', OTRO = 'AGENTE INVENTADO QUE NO ES DE INCONEXION';
const chat = (x) => Object.assign({ conn_id: 'c', channel: 'whatsapp', date: '2026-12-02 08:00:00', date_close: '2026-12-02 08:30:00', agent_id: '1', agent_name: UNO, skill_id: '50', first_response_time: '30', cod_act: '7', description_cod_act: 'CITA INVENTADA', customer_phone: '3000000000' }, x || {});
// 2 de entrada de UNO, 1 de entrada de OTRO, 3 de salida (código 0) de UNO, 1 de salida de OTRO y 1 de otra skill.
const CHATS = [
  chat(), chat({ date: '2026-12-03 09:00:00', date_close: '2026-12-03 09:05:00' }),
  chat({ agent_name: OTRO }),
  chat({ skill_id: '0' }), chat({ skill_id: '0' }), chat({ skill_id: '0', date: '2026-12-01 10:00:00', date_close: '2026-12-01 10:02:00' }),
  chat({ skill_id: '0', agent_name: OTRO }),
  chat({ skill_id: '77' }),
];
const consultas = [];
const fetch = (url) => {
  const api = new URL(url).searchParams.get('api');
  consultas.push(api);
  const data = api === 'chat_1' ? CHATS : [];
  return Promise.resolve({ status: 200, json: () => Promise.resolve({ code: 200, msg: data.length + ' records were found', data }) });
};

// El nombre de cada skill de la operación AURORA (lo deja skill_1; la real y la réplica lo comparten).
AG.registrarSkills(db, 'AURORA', [{ skill_id: '50', skill_name: 'WHATSAPP' }, { skill_id: '77', skill_name: 'OTRA SKILL INVENTADA' }]);
for (const c of [REAL, REPLICA]) AG.guardar(db, c, { incluidos: [], agregar: [UNO] }, 'Prueba revisión 04/12');

for (const [destino, campana] of [['aurora_real', REAL], ['aurora_replica', REPLICA]]) {
  test(campana + ': el Historial de WhatsApp cuenta bien los chats de otros agentes (2, no -2) y la Tipificación no cambia', async () => {
    const historial = [];
    const antes = consultas.length;
    const r = await M.correrModulo('whatsapp', {
      db, destino, env: ENV, ahora: AHORA, fetchImpl: fetch, franja: 'rev04dic ' + destino, dormir: async () => {},
      logEvent: (accion, x, quien, detalle) => historial.push([accion, detalle]),
    });
    assert.equal(r.estado, 'ok', r.detalle);
    assert.deepEqual(consultas.slice(antes), ['chat_1'], 'una sola consulta, como en producción');
    assert.equal(historial.length, 1);
    assert.deepEqual(historial[0], ['WOLKVOX_MODULO', r.detalle], 'el texto es el del Historial');
    // 7 chats con asesor (3 de entrada y 4 de salida): 5 de la asesora de Inconexión y 2 del otro agente.
    assert.match(r.detalle, /tipificación: 5 chats de 1 agentes \(2 de otros agentes fuera\)/, r.detalle);
    assert.doesNotMatch(r.detalle, /-\d+ de otros agentes fuera/, 'nunca un número negativo');
    // Los datos, como antes: 2 de entrada + 3 de salida de la asesora de Inconexión, nada del otro agente.
    const n = (sql, ...p) => db.prepare(sql).get(...p).n;
    assert.equal(n("SELECT COUNT(*) n FROM tipificaciones WHERE campana = ? AND canal = 'WHATSAPP' AND agente = ?", campana, UNO), 5);
    assert.equal(n("SELECT COUNT(*) n FROM tipificaciones WHERE campana = ? AND canal = 'WHATSAPP' AND skill = 'WHATSAPP DE SALIDA'", campana), 3);
    assert.equal(n('SELECT COUNT(*) n FROM tipificaciones WHERE campana = ? AND agente = ?', campana, OTRO), 0);
  });
}

test('sin chats de salida, la cuenta sigue igual que antes (solo los de entrada de otros agentes)', async () => {
  const soloEntrada = CHATS.filter((c) => c.skill_id !== '0');
  const f = (url) => {
    const data = new URL(url).searchParams.get('api') === 'chat_1' ? soloEntrada : [];
    return Promise.resolve({ status: 200, json: () => Promise.resolve({ code: 200, msg: data.length + ' records were found', data }) });
  };
  const r = await M.correrModulo('whatsapp', { db, destino: 'aurora_replica', env: ENV, ahora: AHORA, fetchImpl: f, franja: 'rev04dic solo entrada', dormir: async () => {}, logEvent: () => {} });
  assert.equal(r.estado, 'ok', r.detalle);
  assert.match(r.detalle, /tipificación: 2 chats de 1 agentes \(1 de otros agentes fuera\)/, r.detalle);
});
