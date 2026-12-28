'use strict';
// chats-cierre-dia-siguiente-28dic.test.js — 28/12/2026 (OK del usuario): Wolkvox entrega chat_1 por el día del CIERRE. El chat que se
// abrió un día y se cerró otro se suma al día en que se abrió (chats-cierre.js), en ORLANT y Aurora reales, sin consultas nuevas, sin
// duplicar y sin borrar nada. Wolkvox FALSO; asesoras, colas, clientes y cifras INVENTADOS.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { db } = require('./helpers');
const auto = require('../wolkvox-auto');
const AG = require('../wolkvox-agentes');
const D = require('../wolkvox-destinos');
const ON = require('../orlant-nuevo');
const V = require('../cargas-versiones');
const { cargarTipificaciones } = require('../tipificaciones');

const OR = 'ORLANT', AU = 'CLINICA AURORA', ELLA = 'ASESORA INVENTADA C28', OTRA = 'OTRA PERSONA INVENTADA C28';
const ENV = { NODE_ENV: 'test', WOLKVOX_ORLANT_TOKEN: 'TOKEN-FALSO-C28-no-es-real', WOLKVOX_ORLANT_SERVIDOR: 'servidorfalsoc28', WOLKVOX_ORLANT_AUTO_ACTIVO: '1', WOLKVOX_ORLANT_AUTO_MODULOS: 'whatsapp' };
const ENV_AU = { NODE_ENV: 'test', WOLKVOX_AURORA_TOKEN: 'TOKEN-FALSO-C28-no-es-real', WOLKVOX_AURORA_SERVIDOR: 'servidorfalsoc28', WOLKVOX_AURORA_REAL_ACTIVO: '1', WOLKVOX_AURORA_REAL_MODULOS: 'flujo,whatsapp' };
let CHATS = [], pedidos = [];
const chat = (abre, cierra, x) => CHATS.push(Object.assign({ conn_id: 'c' + CHATS.length, channel: 'whatsapp', agent_name: ELLA, skill_id: '4400', skill_name: 'WHATSAPP ORLANT 3P', cod_act: '1', description_cod_act: 'CITA_FICTICIA',
  date: abre, date_close: cierra, time_on_agent: '00:10:00', first_response_time: '00:01:00', customer_name: 'CLIENTE INVENTADO C28', customer_phone: '3000000028', comments: 'COMENTARIO INVENTADO C28' }, x));
const f8 = (s) => s.slice(0, 4) + '-' + s.slice(4, 6) + '-' + s.slice(6, 8);
const fetchFalso = async (url) => {
  const q = new URL(url).searchParams, api = q.get('api'), de = f8(q.get('date_ini')), a = f8(q.get('date_end'));
  pedidos.push(api + ' ' + de + (a === de ? '' : ' a ' + a));
  const data = api === 'chat_1' ? CHATS.filter((c) => c.date_close.slice(0, 10) >= de && c.date_close.slice(0, 10) <= a).map((c) => Object.assign({}, c)) // por CIERRE, como Wolkvox
    : api === 'skill_1' ? [{ skill_id: '50', skill_name: 'WHATSAPP', inbound_calls: '0', answer_calls: '0', abandon_calls: '0' }, { skill_id: '4009', skill_name: 'LINEA DE ENTRADA', inbound_calls: '10', answer_calls: '9', abandon_calls: '1', asa: '12' }] : [];
  return { status: 200, json: async () => ({ code: 200, msg: data.length + ' records were found', data }) };
};
// La corrida de las 7:00 del día `dia` (carga el anterior).
async function siete(dia, env) {
  const p = auto.iniciar(db, { reloj: () => new Date(dia + 'T12:00:00Z'), cadaMs: 3600e3, env, fetchImpl: fetchFalso, logEvent: () => {}, dormir: async () => {} });
  try { await p.tick(); } finally { p.detener(); }
  return db.prepare('SELECT estado, detalle FROM wolkvox_auto_corridas WHERE franja LIKE ? ORDER BY inicio DESC').all(dia + ' 07%').map((x) => x.estado + ' ' + x.detalle).join(' || ');
}
const ahora = (x) => auto.ejecutarAhora(Object.assign({ db, env: ENV, ahora: new Date('2026-12-05T18:00:00Z'), fetchImpl: fetchFalso, logEvent: () => {}, dormir: async () => {}, destino: 'orlant_real', mes: '2026-11', modulo: 'whatsapp', leerInterruptor: async () => true, leerValor: async () => 'whatsapp' }, x));
const porDia = (c) => Object.fromEntries(db.prepare("SELECT substr(fecha, 6) d, COUNT(*) n FROM tipificaciones WHERE campana = ? AND canal = 'WHATSAPP' GROUP BY fecha ORDER BY fecha").all(c).map((r) => [r.d, r.n]));
const filas = (c) => db.prepare("SELECT agente, fecha, hora, tipificacion, skill, skillId, cierre FROM tipificaciones WHERE campana = ? AND canal = 'WHATSAPP' ORDER BY fecha, hora, cierre").all(c);
const versiones = (c, mes) => V.listar(db, c, { carga: 'tipificacion_whatsapp', mes });
const limpiar = (c) => db.prepare('DELETE FROM tipificaciones WHERE campana = ?').run(c);

test('ORLANT: cada corrida suma los chats que se abrieron antes a su día, sin consultas de más y sin borrar lo que había', async () => {
  chat('2026-11-10 08:00:00', '2026-11-10 08:30:00');
  chat('2026-11-10 17:50:00', '2026-11-11 08:10:00', { description_cod_act: 'NO_CONTESTAN' }); // se cierra al día siguiente
  chat('2026-11-10 18:10:00', '2026-11-11 09:00:00', { skill_id: '0', skill_name: '' });       // de salida, al día siguiente
  chat('2026-11-11 09:00:00', '2026-11-11 09:30:00');
  chat('2026-11-11 18:00:00', '2026-11-12 07:30:00');
  chat('2026-11-10 16:00:00', '2026-11-12 10:00:00', { agent_name: OTRA });                    // dos días después
  chat('2026-11-12 08:00:00', '2026-11-12 08:20:00');
  await siete('2026-11-11', ENV);
  assert.deepEqual(porDia(OR), { '11-10': 1 }, 'el 10, solo el que ya se cerró');
  const d = await siete('2026-11-12', ENV);
  assert.deepEqual(porDia(OR), { '11-10': 3, '11-11': 1 }, 'antes el 10 se quedaba en 1');
  assert.match(d, /^ok .*Tipificación de WhatsApp: 3 chats → 1 filas; 2 que se abrieron antes, sumados a su día \(2026-11-10: 2\)/, 'el Historial lo dice');
  await siete('2026-11-13', ENV);
  assert.deepEqual(porDia(OR), { '11-10': 4, '11-11': 2, '11-12': 1 });
  assert.deepEqual(pedidos, ['chat_1 2026-11-10', 'chat_1 2026-11-11', 'chat_1 2026-11-12'], 'una consulta al día, como antes');
  const t = JSON.stringify(db.prepare('SELECT * FROM tipificaciones WHERE campana = ?').all(OR));
  for (const x of ['CLIENTE INVENTADO', '3000000028', 'COMENTARIO INVENTADO']) assert.ok(!t.includes(x), 'no se guarda: ' + x);
  assert.equal(ON.chatsConCola(db, OR).sinCola, 0, 'todos los chats de la Ocupación encuentran su cola: entran al TMO y a los chats a la vez');
});

test('ORLANT: día por día queda igual que el mes completo; repetir un día, una tanda o el mes no duplica ni pierde', async () => {
  const diaPorDia = filas(OR);
  assert.equal(diaPorDia.length, CHATS.length);
  const una = await ahora({ desde: '2026-11-11', hasta: '2026-11-11' });
  assert.equal(una.estado, 'ok', una.detalle);
  assert.match(una.detalle, /1 que cerraron después, conservados/);
  assert.deepEqual(filas(OR), diaPorDia, 'repetir el 11: conserva el que cerró el 12 y no repite los del 10');
  await ahora({ desde: '2026-11-10', hasta: '2026-11-11' });
  assert.deepEqual(filas(OR), diaPorDia, 'una tanda');
  await ahora({});
  assert.deepEqual(filas(OR), diaPorDia, 'el mes completo da lo mismo que día por día');
  limpiar(OR);
  await ahora({});
  assert.deepEqual(filas(OR), diaPorDia, 'y también sobre un mes vacío');
});

test('ORLANT: un mes cargado antes de este cambio (sin el día del cierre) no se duplica', async () => {
  db.prepare('UPDATE tipificaciones SET cierre = NULL WHERE campana = ?').run(OR);
  const antes = porDia(OR);
  const r = await ahora({ desde: '2026-11-12', hasta: '2026-11-12' });
  assert.match(r.detalle, /2 que ya estaban/);
  assert.deepEqual(porDia(OR), antes);
});

test('ORLANT: un día cargado a mano no se toca, y cargar a mano sigue reemplazando el día completo', async () => {
  limpiar(OR);
  await siete('2026-11-14', ENV); // un día sin chats: no cambia nada
  assert.deepEqual(porDia(OR), {});
  await ahora({});
  const aMano = [['ASESORA DEL ARCHIVO', '2026-11-10', '08:00:00', null, 'CITA_FICTICIA', 'WHATSAPP ORLANT 3P', null, null, null, null, null, null]];
  cargarTipificaciones(db, { campana: OR, canal: 'WHATSAPP', archivoNombre: 'archivo inventado.xlsx', cargadoPorNombre: 'Prueba C28', filas: aMano });
  assert.equal(porDia(OR)['11-10'], 1, 'el archivo reemplaza todo el día');
  assert.equal(db.prepare("SELECT cierre FROM tipificaciones WHERE campana = ? AND fecha = '2026-11-10'").get(OR).cierre, null);
  const r = await ahora({ desde: '2026-11-11', hasta: '2026-11-12' });
  assert.match(r.detalle, /3 de días cargados a mano, sin tocar/);
  assert.deepEqual(porDia(OR), { '11-10': 1, '11-11': 2, '11-12': 1 });
});

test('ORLANT: el que se abrió el último día del mes va a ese mes, con un respaldo por mes, y «Deshacer» lo deja como estaba', async () => {
  chat('2026-11-30 18:30:00', '2026-12-01 08:05:00');
  chat('2026-12-01 08:00:00', '2026-12-01 08:15:00');
  const antes = filas(OR), nNov = versiones(OR, '2026-11').length, nDic = versiones(OR, '2026-12').length;
  await siete('2026-12-02', ENV);
  assert.deepEqual([porDia(OR)['11-30'], porDia(OR)['12-01']], [1, 1]);
  assert.deepEqual([Math.min(5, nNov + 1), nDic], [versiones(OR, '2026-11').length, versiones(OR, '2026-12').length], 'noviembre se respalda; diciembre estaba vacío');
  const v = versiones(OR, '2026-11')[0];
  assert.equal(v.registros, antes.length);
  V.deshacer(db, v.id, { actorNombre: 'Prueba C28' });
  assert.deepEqual(filas(OR).filter((x) => x.fecha < '2026-12-01'), antes, 'con el día del cierre de cada chat');
});

test('Aurora: solo las asesoras elegidas, desde diciembre, y también en un festivo en que solo se cerró lo del día anterior', async () => {
  CHATS = []; pedidos = [];
  AG.guardar(db, AU, { incluidos: [], agregar: [ELLA] }, 'Prueba C28');
  const wa = { skill_id: '50', skill_name: '' };
  chat('2026-11-30 17:00:00', '2026-12-01 08:00:00', wa); // noviembre es manual: no se toca
  chat('2026-12-01 09:00:00', '2026-12-01 09:20:00', wa);
  chat('2026-12-01 17:30:00', '2026-12-02 08:10:00', wa);
  chat('2026-12-01 17:40:00', '2026-12-02 08:20:00', Object.assign({ agent_name: OTRA }, wa));
  chat('2026-12-02 10:00:00', '2026-12-02 10:20:00', wa);
  chat('2026-12-07 17:30:00', '2026-12-08 08:10:00', wa); // el 8 es festivo: solo se cierra este
  chat('2026-12-31 17:30:00', '2027-01-01 08:10:00', wa); // y el 1 de enero, uno de otro mes
  const uno = await siete('2026-12-02', ENV_AU);
  assert.deepEqual(porDia(AU), { '12-01': 1 }, uno);
  assert.match(uno, /1 de meses que la API no toca/);
  const dos = await siete('2026-12-03', ENV_AU);
  assert.deepEqual(porDia(AU), { '12-01': 2, '12-02': 1 });
  assert.match(dos, /tipificación: 1 chats de 1 agentes \(1 de otros agentes fuera\); 1 que se abrieron antes, sumados a su día \(2026-12-01: 1\)/);
  const festivo = await siete('2026-12-09', ENV_AU);
  assert.equal(porDia(AU)['12-07'], 1, festivo);
  const enero = await siete('2027-01-02', ENV_AU);
  assert.equal(porDia(AU)['12-31'], 1, enero);
  assert.ok(!/error/.test(enero.split(' ')[0]), 'el 1 de enero no es un error: ' + enero);
  assert.equal(pedidos.filter((x) => x.startsWith('chat_1')).length, 4, 'una consulta de chat_1 al día');
});

test('solo ORLANT y Aurora reales; el backfill de un mes vacío sigue escribiendo solo ese mes', () => {
  assert.deepEqual(Object.keys(D.DESTINOS).filter((k) => D.DESTINOS[k].sumarCierres), ['orlant_real', 'aurora_real']);
  assert.ok(db.prepare('PRAGMA table_info(tipificaciones)').all().some((c) => c.name === 'cierre' && !c.notnull && c.dflt_value === null), 'la columna solo se agrega, vacía');
  const T = require('../../public/js/tipificacion-logic.js');
  const hoja = [['AGENT_NAME', 'DATE', 'DATE_CLOSE', 'DESCRIPTION_COD_ACT', 'SKILL_NAME'], [ELLA, '2026-11-10 08:00:00', '2026-11-11 08:00:00', 'CITA_FICTICIA', 'WHATSAPP ORLANT 3P']];
  const p = T.tipificacionParseFilas(hoja, null, 'WHATSAPP');
  assert.equal(p.filas[0]._cierre, undefined, 'la carga por archivo no cambia');
  assert.equal(JSON.stringify(T.tipificacionParseFilas(hoja, null, 'WHATSAPP', { conCierre: true }).filas[0]), JSON.stringify(p.filas[0]), 'la marca no viaja');
});
