'use strict';
// auditoria-aurora-17dic.test.js — Auditoría del 17/12/2026. En la Aurora real, la corrida de las 7:00 borraba la Tipificación
// de WhatsApp del día anterior al que carga: chat_1 trae también los chats abiertos un día antes y cerrados en el pedido, y
// el día de esas pocas filas se reemplazaba entero. Desde entonces solo se reemplazan los días pedidos; desde el 28/12/2026
// (chats-cierre.js) esos chats, además, se suman a su día sin borrar nada.
// Token, servidor, asesora y cifras INVENTADOS.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { db } = require('./helpers');
const auto = require('../wolkvox-auto');
const AG = require('../wolkvox-agentes');

const AU = 'CLINICA AURORA', ASESORA = 'ASESORA INVENTADA AUD17';
const ENV = { NODE_ENV: 'test', WOLKVOX_AURORA_TOKEN: 'TOKEN-FALSO-AUD17-no-es-real', WOLKVOX_AURORA_SERVIDOR: 'servidorfalsoaud17',
  WOLKVOX_AURORA_REAL_ACTIVO: '1', WOLKVOX_AURORA_REAL_MODULOS: 'flujo,whatsapp' };
const chat = (abre, cierra, n) => ({ conn_id: 'c' + n, channel: 'whatsapp', agent_name: ASESORA, skill_id: '50', cod_act: '1', description_cod_act: 'CITA_FICTICIA',
  date: abre + ' 08:00:0' + n, date_close: cierra + ' 08:30:0' + n, first_response_time: '00:01:00' });
const CHATS = {
  '20261201': [1, 2, 3, 4].map((n) => chat('2026-12-01', '2026-12-01', n)),
  '20261202': [5, 6].map((n) => chat('2026-12-02', '2026-12-02', n)).concat(chat('2026-12-01', '2026-12-02', 7)), // el último se abrió el 01
};
const fetchFalso = async (url) => {
  const q = new URL(url).searchParams, dia = q.get('date_ini').slice(0, 8);
  const data = q.get('api') === 'skill_1' ? [{ skill_id: '50', skill_name: 'WHATSAPP', inbound_calls: '5', answer_calls: '5', abandon_calls: '0' },
    { skill_id: '4009', skill_name: 'LINEA DE ENTRADA', inbound_calls: '10', answer_calls: '9', abandon_calls: '1', asa: '12' }] : CHATS[dia] || [];
  return { status: 200, json: async () => ({ code: 200, msg: data.length + ' records were found', data }) };
};
async function corrida(iso) {
  const p = auto.iniciar(db, { reloj: () => new Date(iso), cadaMs: 3600e3, env: ENV, fetchImpl: fetchFalso, logEvent: () => {}, dormir: async () => {} });
  try { await p.tick(); } finally { p.detener(); }
}
const porDia = () => Object.fromEntries(db.prepare("SELECT fecha, COUNT(*) n FROM tipificaciones WHERE campana = ? AND canal = 'WHATSAPP' GROUP BY fecha ORDER BY fecha").all(AU).map((r) => [r.fecha, r.n]));

test('la corrida del día siguiente no toca la Tipificación de WhatsApp del día que ya estaba completo', async () => {
  AG.guardar(db, AU, { incluidos: [], agregar: [ASESORA] }, 'Prueba AUD17');
  await corrida('2026-12-02T12:00:00Z'); // carga el 01/12
  assert.deepEqual(porDia(), { '2026-12-01': 4 });
  await corrida('2026-12-03T12:00:00Z'); // carga el 02/12; chat_1 trae también uno abierto el 01/12
  assert.deepEqual(porDia(), { '2026-12-01': 5, '2026-12-02': 2 }, 'antes el 01/12 quedaba con 1 solo chat; el que cerró el 02 se suma');
  const d = db.prepare("SELECT detalle FROM wolkvox_auto_corridas WHERE franja LIKE '2026-12-03 07%' ORDER BY inicio").all().map((r) => r.detalle).join(' || ');
  assert.match(d, /tipificación: 2 chats de 1 agentes \(0 de otros agentes fuera\); 1 que se abrieron antes, sumados a su día \(2026-12-01: 1\)/, 'el Historial lo dice');
});

test('skill_1 de un día no borra lo guardado de los demás días del mes, ni toca su Tráfico de WhatsApp', () => {
  const W = require('../wolkvox-wa-skill1');
  const dias = () => db.prepare("SELECT fecha, recibidos FROM wolkvox_wa_skill1_dia WHERE campana = ? AND fecha LIKE '2026-12%' ORDER BY fecha").all(AU).map((r) => r.fecha.slice(8) + ':' + r.recibidos);
  assert.deepEqual(dias(), ['01:5', '02:5'], 'las dos corridas de arriba: antes solo quedaba el 02');
  db.prepare("UPDATE trafico_whatsapp SET totalWhatsapp = 77 WHERE campana = ? AND fechaInicio = '2026-12-01'").run(AU); // corregido a mano
  W.guardarDelFlujo(db, AU, '2026-12', [{ fecha: '2026-12-02', skill: 'WHATSAPP', abandonados: 1, ataSegundos: 3, recibidos: 9, contestados: 8 }], { desde: '2026-12-02', hasta: '2026-12-02' });
  assert.deepEqual(dias(), ['01:5', '02:9']);
  assert.deepEqual(db.prepare("SELECT substr(fechaInicio, 9) || ':' || totalWhatsapp x FROM trafico_whatsapp WHERE campana = ? AND fechaInicio LIKE '2026-12%' ORDER BY 1").all(AU).map((r) => r.x), ['01:77', '02:9']);
  W.guardarDelFlujo(db, AU, '2026-12', [{ fecha: '2026-12-03', skill: 'WHATSAPP', abandonados: 0, ataSegundos: 0, recibidos: 4, contestados: 4 }]);
  assert.deepEqual(dias(), ['03:4'], 'el mes completo («Ejecutar ahora») sigue reemplazando el mes');
});

test('«tipificacion_whatsapp» (Ejecutar ahora, 1 consulta) recupera los días del mes y no toca nada más', async () => {
  const D = require('../wolkvox-destinos'), M = require('../wolkvox-modulos');
  const otras = () => JSON.stringify(['trafico_whatsapp', 'whatsapp_tiempos', 'aurora_li_whatsapp', 'aurora_li_cdr', 'aurora_li_flujo', 'wolkvox_wa_skill1_dia', 'calidad_flujo']
    .filter((t) => db.prepare("SELECT 1 FROM sqlite_master WHERE name = ?").get(t)).map((t) => db.prepare('SELECT * FROM ' + t).all()));
  const ejecutar = (lista, modulo) => { const log = []; return auto.ejecutarAhora({ db, env: ENV, ahora: new Date('2026-12-17T15:00:00Z'), destino: D.DESTINOS.aurora_real, modulo, logEvent: () => {}, dormir: async () => {},
    leerInterruptor: async () => true, leerValor: async () => lista, fetchImpl: async (url) => {
      const q = new URL(url).searchParams; log.push(q.get('api') + ' ' + q.get('date_ini').slice(0, 8) + '-' + q.get('date_end').slice(0, 8));
      const data = [].concat(CHATS['20261201'], CHATS['20261202'], chat('2026-11-30', '2026-12-01', 8), Object.assign(chat('2026-12-01', '2026-12-01', 9), { agent_name: 'Otra Persona Inventada' }));
      return { status: 200, json: async () => ({ code: 200, msg: data.length + ' records were found', data }) };
    } }).then((r) => Object.assign(r, { log })); };
  db.prepare("DELETE FROM tipificaciones WHERE campana = ? AND canal = 'WHATSAPP' AND fecha = '2026-12-01' AND id NOT IN (SELECT MIN(id) FROM tipificaciones WHERE campana = ? AND canal = 'WHATSAPP')").run(AU, AU);
  assert.deepEqual(porDia(), { '2026-12-01': 1, '2026-12-02': 2 }, 'como quedó en producción: el 01 casi vacío');
  const antes = otras();
  const r = await ejecutar('flujo,cdr,whatsapp,whatsapp_nivel,lineas_internas', 'tipificacion_whatsapp');
  assert.equal(r.estado, 'ok', r.detalle);
  assert.deepEqual(r.log, ['chat_1 20261201-20261216'], 'una sola consulta, del 1 a ayer');
  assert.deepEqual(porDia(), { '2026-12-01': 5, '2026-12-02': 2 }, 'también el que cerró al día siguiente');
  assert.equal(otras(), antes, 'Tráfico, Nivel de servicio, líneas internas y Flujo: iguales');
  assert.match(r.detalle, /solo Tipificación de WhatsApp, 2026-12-01 a 2026-12-16: 9 chats → 7 de 1 agentes \(1 de otros agentes y 0 de otros días fuera; reemplazó 3, con respaldo\); 1 de meses que la API no toca/);
  assert.equal((await ejecutar('flujo,cdr', 'tipificacion_whatsapp')).porModulo, 'whatsapp', 'con «whatsapp» apagado no corre');
  for (const k of Object.keys(D.DESTINOS)) assert.equal(D.moduloPermitido(D.DESTINOS[k], 'tipificacion_whatsapp'), k === 'aurora_real', k);
  assert.deepEqual(M.modulosDe('whatsapp,tipificacion_whatsapp'), ['whatsapp'], 'nunca en el programador');
});
