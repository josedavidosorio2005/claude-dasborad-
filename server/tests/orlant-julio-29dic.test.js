// orlant-julio-29dic.test.js — 29/12/2026 (autorización escrita del usuario): el Tráfico y el Nivel de servicio de julio de 2026 de Vestibular (4346) y Tinnitus
// (4345), que Wolkvox entregó como «LIBRE». Siempre por su código, primero un solo día, y sin tocar nada más. Wolkvox FALSO y datos INVENTADOS.
'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { request, app, db, tokenFor, MASTER_PASSWORD } = require('./helpers');
const auto = require('../wolkvox-auto');
const D = require('../wolkvox-destinos');
const VE = 'WHATSAPP VESTIBULAR', TI = 'WHATSAPP TINNITUS', P3 = 'WHATSAPP ORLANT 3P';
const ENV = { NODE_ENV: 'test', WOLKVOX_ORLANT_TOKEN: 'TOKEN-FALSO-JUL-no-es-real', WOLKVOX_ORLANT_SERVIDOR: 'servidorfalsojul' };
const DIAS = ['2026-07-01', '2026-07-15', '2026-07-16', '2026-07-30'];
const CHATS = { '2026-07-01': [10, 2], '2026-07-15': [6, 0], '2026-07-16': [12, 5], '2026-07-30': [3, 1] };
const ok = (data) => Promise.resolve({ status: 200, json: () => Promise.resolve({ code: 200, msg: data.length + ' records were found', data }) });
const s1 = (skill, id, rec, con) => ({ skill_name: skill, skill_id: id, inbound_calls: String(rec), answer_calls: String(con), abandon_calls: String(rec - con), service_level_20seg: '80.0 %', asa: '7.0', ata: '9.0' });
const s10 = (skill, id, d, seg) => ({ skill_id: id, skill_name: skill, date: d + ' 09:10:00', answer_time: String(seg), telephone: '3000000029', agent_name: 'ASESORA FICTICIA' });
function falso(o = {}) {
  const f = { apis: [] };
  f.fetch = (url) => {
    const u = new URL(url), api = u.searchParams.get('api'), x = u.searchParams.get('date_ini').slice(0, 8), d = x.slice(0, 4) + '-' + x.slice(4, 6) + '-' + x.slice(6, 8), c = CHATS[d] || [0, 0];
    f.apis.push(api + ' ' + d);
    if (o.falla === d) return Promise.resolve({ status: 500, json: () => Promise.resolve({}) });
    if (api === 'skill_1') return ok([s1('CALL INBOUND ORLANT 3P', '4308', 99, 90), s1(P3, '4306', o.otra || 50, 40), s1('LIBRE', '4079', 4, 4), s1('LIBRE', '4346', c[0] * (o.por || 1) + 1, c[0] * (o.por || 1))].concat(c[1] ? [s1('LIBRE', 4345, c[1], c[1])] : []));
    if (api === 'skill_10') return ok([s10(P3, '4306', '2026-07-01', 90), s10('LIBRE', '4079', '2026-07-01', 5), s10('LIBRE', '4346', '2026-07-01', 100), s10('LIBRE', '4346', '2026-07-30', 700), s10('LIBRE', 4345, '2026-07-16', 30), s10('LIBRE', '4346', '2026-08-01', 1)].map((r) => { if (o.sinCodigo) delete r.skill_id; return r; }));
    return ok([]);
  };
  return f;
}
const ins = db.prepare("INSERT INTO tipificaciones (campana, canal, agente, fecha, hora, tipificacion, skill, skillId, createdAt) VALUES ('ORLANT', 'WHATSAPP', 'ASESORA FICTICIA', ?, ?, 'CITA', ?, ?, 'x')");
const trf = db.prepare("INSERT INTO trafico_whatsapp (campana, colaWhatsapp, fechaInicio, fechaFin, totalWhatsapp, contestados, archivoNombre, cargadoPorNombre, createdAt) VALUES (?, ?, ?, ?, ?, ?, 'antes', 'antes', 'antes')");
const tie = db.prepare("INSERT INTO whatsapp_tiempos (campana, skill, fecha, hora, segundos, archivoNombre, cargadoPorNombre, createdAt) VALUES ('ORLANT', ?, ?, 9, ?, 'antes', 'antes', 'antes')");
function sembrar() {
  for (const t of ['tipificaciones', 'trafico_whatsapp', 'whatsapp_tiempos', 'calidad_nivel_servicio_diario']) db.prepare(`DELETE FROM ${t} WHERE campana = 'ORLANT'`).run();
  auto.asegurarTablas(db); db.prepare('DELETE FROM wolkvox_auto_corridas').run(); db.prepare("DELETE FROM cargas_versiones WHERE campana = 'ORLANT'").run();
  for (const d of DIAS) { CHATS[d].forEach((n, i) => { for (let k = 0; k < n; k++) ins.run(d, '08:' + String(k).padStart(2, '0') + ':00', i ? TI : VE, i ? '4345' : '4346'); }); trf.run('ORLANT', P3, d, d, 50, 40); }
  trf.run('ORLANT', VE, '2026-08-03', '2026-08-03', 9, 9); trf.run('ORLANT', P3, '2026-06-30', '2026-06-30', 8, 8); tie.run(P3, '2026-07-01', 77); tie.run(VE, '2026-08-03', 55);
  db.prepare("INSERT INTO calidad_nivel_servicio_diario (campana, fecha, skillName, totalLlamadas, contestadas, createdAt) VALUES ('ORLANT', '2026-07-16', 'CALL INBOUND ORLANT 3P', 99, 90, 'x')").run();
}
// Todo lo que NO debe cambiar: las llamadas, las otras colas y los otros meses.
const resto = () => JSON.stringify([db.prepare("SELECT * FROM trafico_whatsapp WHERE campana = 'ORLANT' AND NOT (colaWhatsapp IN (?, ?) AND substr(fechaInicio, 1, 7) = '2026-07') ORDER BY id").all(VE, TI),
  db.prepare("SELECT * FROM whatsapp_tiempos WHERE campana = 'ORLANT' AND NOT (skill IN (?, ?) AND substr(fecha, 1, 7) = '2026-07') ORDER BY id").all(VE, TI), db.prepare("SELECT * FROM calidad_nivel_servicio_diario WHERE campana = 'ORLANT'").all(), db.prepare("SELECT * FROM tipificaciones WHERE campana = 'ORLANT' ORDER BY id").all()]);
const trafico = () => db.prepare("SELECT fechaInicio d, colaWhatsapp c, totalWhatsapp t, contestados k, abandonados a FROM trafico_whatsapp WHERE campana = 'ORLANT' AND colaWhatsapp IN (?, ?) AND substr(fechaInicio, 1, 7) = '2026-07' ORDER BY 1, 2 DESC").all(VE, TI).map((x) => [x.d.slice(8), x.c.slice(9), x.t, x.k, x.a]);
const o = (f, paso, mas) => Object.assign({ db, env: ENV, ahora: new Date('2026-12-29T19:00:00Z'), fetchImpl: f.fetch, logEvent: () => {}, dormir: async () => {}, leerInterruptor: async () => true, destino: 'orlant_real', paso }, mas);

test('la lista cerrada: 24 consultas, 23 días y el 16 de julio de prueba', () => {
  assert.deepEqual(Object.assign({}, D.RECUPERAR_COLA.orlant_real.julio), { mes: '2026-07', desde: '2026-07-01', hasta: '2026-07-31', maxConsultas: 24, maxDias: 23, diaPrueba: '2026-07-16' });
  assert.deepEqual(Object.keys(D.RECUPERAR_COLA), ['orlant_real']); assert.deepEqual(Object.keys(D.RECUPERAR_COLA.orlant_real), ['particulares', 'julio']);
});

test('la prueba de un día y después el resto: una consulta por día con chats, todo por código, y nada más cambia', async () => {
  sembrar(); const antes = resto(), f = falso();
  assert.equal((await auto.recuperarJulio(o(f, 'resto'))).estado, 'sin_prueba'); assert.equal(f.apis.length, 0, 'sin la prueba no consulta');
  const p = await auto.recuperarJulio(o(f, 'prueba'));
  assert.equal(p.estado, 'ok', p.detalle); assert.deepEqual(f.apis, ['skill_1 2026-07-16']);
  assert.deepEqual(p.prueba.colas, [{ cola: TI, recibidos: 5, contestados: 5, abandonados: 0, chats: 5 }, { cola: VE, recibidos: 13, contestados: 12, abandonados: 1, chats: 12 }]);
  assert.equal(p.prueba.parecido, true); assert.deepEqual(p.prueba.otrasDistintas, []); assert.equal(p.prueba.otrasColas, 1);
  assert.deepEqual(trafico(), [['16', 'VESTIBULAR', 13, 12, 1], ['16', 'TINNITUS', 5, 5, 0]]); assert.equal(resto(), antes);
  assert.equal((await auto.recuperarJulio(o(f, 'prueba'))).estado, 'con_datos', 'no se repite'); assert.equal(f.apis.length, 1);
  const r = await auto.recuperarJulio(o(f, 'resto'));
  assert.equal(r.estado, 'ok', r.detalle); assert.equal(r.consultas, 4);
  assert.deepEqual(f.apis.slice(1), ['skill_1 2026-07-01', 'skill_1 2026-07-15', 'skill_1 2026-07-30', 'skill_10 2026-07-01'], 'el día de la prueba no se vuelve a pedir');
  assert.deepEqual(trafico(), [['01', 'VESTIBULAR', 11, 10, 1], ['01', 'TINNITUS', 2, 2, 0], ['15', 'VESTIBULAR', 7, 6, 1], ['16', 'VESTIBULAR', 13, 12, 1], ['16', 'TINNITUS', 5, 5, 0], ['30', 'VESTIBULAR', 4, 3, 1], ['30', 'TINNITUS', 1, 1, 0]], 'el día de la prueba sigue');
  assert.deepEqual(db.prepare("SELECT skill s, fecha d, segundos g FROM whatsapp_tiempos WHERE campana = 'ORLANT' AND archivoNombre LIKE 'API%' ORDER BY fecha").all().map((x) => [x.s.slice(9), x.d, x.g]), [['VESTIBULAR', '2026-07-01', 100], ['TINNITUS', '2026-07-16', 30], ['VESTIBULAR', '2026-07-30', 700]], 'ni la 4079 «LIBRE», ni agosto');
  assert.equal(resto(), antes, 'llamadas, otras colas, otros meses y Tipificación, iguales');
  assert.equal((await auto.recuperarJulio(o(f, 'resto'))).estado, 'con_datos'); assert.equal(f.apis.length, 5);
  assert.ok(!/300000002|FICTICIA/.test(JSON.stringify([p, r])), 'la respuesta no trae teléfonos ni nombres');
  // Se revierte con «Deshacer»: la versión más vieja de cada carga devuelve julio a como estaba.
  const V = require('../cargas-versiones');
  for (const t of ['trafico_whatsapp', 'whatsapp_tiempos']) V.deshacer(db, db.prepare("SELECT MIN(id) id FROM cargas_versiones WHERE campana = 'ORLANT' AND tabla = ? AND mes = '2026-07'").get(t).id, { actorNombre: 'X' });
  assert.deepEqual(trafico(), []); assert.equal(db.prepare("SELECT COUNT(*) n FROM whatsapp_tiempos WHERE campana = 'ORLANT' AND skill IN (?, ?) AND fecha LIKE '2026-07%'").get(VE, TI).n, 0);
});

test('si la prueba no se parece a la Tipificación, o si otra cola cambió, no guarda nada y no sigue', async () => {
  for (const [caso, mal] of [['el doble de chats', { por: 2 }], ['otra cola distinta', { otra: 60 }]]) {
    sembrar(); const antes = resto(), f = falso(mal), p = await auto.recuperarJulio(o(f, 'prueba'));
    assert.equal(p.estado, 'no_coherente', caso); assert.deepEqual(trafico(), [], caso); assert.equal(resto(), antes, caso);
    assert.equal(p.prueba.otrasDistintas.length, mal.otra ? 1 : 0);
    assert.equal((await auto.recuperarJulio(o(f, 'resto'))).estado, 'sin_prueba'); assert.equal((await auto.recuperarJulio(o(f, 'prueba'))).estado, 'ya_corrida'); assert.equal(f.apis.length, 1);
  }
});

test('si un día falla: quedan los que llegaron, dice cuáles faltan, no lo repite y no pide el Nivel de servicio; otro día sigue con lo que falta', async () => {
  sembrar(); const antes = resto(), f = falso({ falla: '2026-07-15' });
  await auto.recuperarJulio(o(f, 'prueba')); const r = await auto.recuperarJulio(o(f, 'resto'));
  assert.equal(r.estado, 'parcial'); assert.deepEqual(r.pendientes, ['2026-07-15', '2026-07-30']); assert.deepEqual(r.dias.map((x) => x.dia), ['2026-07-01']); assert.match(r.detalle, /faltan 15\/07, 30\/07/);
  assert.deepEqual(f.apis, ['skill_1 2026-07-16', 'skill_1 2026-07-01', 'skill_1 2026-07-15']);
  assert.deepEqual(trafico().map((x) => x[0]), ['01', '01', '16', '16']); assert.equal(resto(), antes);
  assert.equal((await auto.recuperarJulio(o(f, 'resto'))).estado, 'ya_corrida', 'el mismo día no insiste');
  const g = falso(), s = await auto.recuperarJulio(o(g, 'resto', { ahora: new Date('2026-12-30T19:00:00Z') }));
  assert.equal(s.estado, 'ok'); assert.deepEqual(g.apis, ['skill_1 2026-07-15', 'skill_1 2026-07-30', 'skill_10 2026-07-01']); assert.equal(trafico().length, 7);
});

test('un 403 bloquea lo demás del día; sin el código en skill_10 no guarda los tiempos; más de 23 días no se consulta', async () => {
  sembrar(); let f = falso({ sinCodigo: true }); await auto.recuperarJulio(o(f, 'prueba'));
  const r = await auto.recuperarJulio(o(f, 'resto'));
  assert.equal(r.error, 'sin_codigo'); assert.ok(r.campos.includes('answer_time') && !JSON.stringify(r).includes('3000000029'), 'solo los nombres de los campos'); assert.equal(trafico().length, 7);
  assert.equal(db.prepare("SELECT COUNT(*) n FROM whatsapp_tiempos WHERE campana = 'ORLANT' AND archivoNombre LIKE 'API%'").get().n, 0);
  sembrar(); f = falso(); f.fetch = (u) => { f.apis.push(u); return Promise.resolve({ status: 403, json: () => Promise.resolve({}) }); };
  assert.equal((await auto.recuperarJulio(o(f, 'prueba'))).estado, 'error'); assert.equal((await auto.recuperarCola(o(f))).estado, 'bloqueada_403'); assert.equal(f.apis.length, 1);
  sembrar(); f = falso(); for (let d = 2; d < 30; d++) ins.run('2026-07-' + String(d).padStart(2, '0'), '10:00:00', VE, '4346');
  assert.equal((await auto.recuperarJulio(o(f, 'prueba'))).estado, 'no_permitido'); assert.equal(f.apis.length, 0);
});

test('la ruta: solo el administrador, solo ORLANT y solo esos pasos', async () => {
  const token = await tokenFor('admin', MASTER_PASSWORD), pedir = (b, t = token) => request(app).post('/api/wolkvox/recuperar-cola').set(t ? { Authorization: 'Bearer ' + t } : {}).send(b);
  for (const b of [{ campana: 'ORLANT', cola: 'julio' }, { campana: 'ORLANT', cola: 'julio', paso: 'todo' }, { campana: 'ORLANT', cola: 'toString', paso: 'prueba' }, { campana: 'ORLANT', paso: 'prueba' }, { campana: 'CLINICA AURORA', cola: 'julio', paso: 'prueba' }, {}]) assert.equal((await pedir(b)).status, 400, JSON.stringify(b));
  assert.equal((await pedir({ campana: 'ORLANT', cola: 'julio', paso: 'prueba' }, null)).status, 401);
  sembrar(); const f = falso(), L = app.locals; Object.assign(process.env, { WOLKVOX_ORLANT_TOKEN: ENV.WOLKVOX_ORLANT_TOKEN, WOLKVOX_ORLANT_SERVIDOR: ENV.WOLKVOX_ORLANT_SERVIDOR });
  Object.assign(L, { wolkvoxFetch: f.fetch, wolkvoxInterruptor: async () => true, wolkvoxDormir: async () => {} });
  try {
    const sin = await pedir({ campana: 'ORLANT', cola: 'julio', paso: 'resto' }); assert.equal(sin.status, 409); assert.equal(sin.body.codigo, 'sin_prueba');
    const p = await pedir({ campana: 'ORLANT', cola: 'julio', paso: 'prueba' }); assert.equal(p.status, 200, JSON.stringify(p.body)); assert.equal(p.body.ok, true); assert.equal(p.body.prueba.colas.length, 2);
    const r = await pedir({ campana: 'ORLANT', cola: 'julio', paso: 'resto' }); assert.equal(r.body.ok, true, JSON.stringify(r.body)); assert.equal(r.body.dias.length, 3); assert.equal(r.body.tiempos, 3);
  } finally { for (const k of ['wolkvoxFetch', 'wolkvoxInterruptor', 'wolkvoxDormir']) delete L[k]; delete process.env.WOLKVOX_ORLANT_TOKEN; delete process.env.WOLKVOX_ORLANT_SERVIDOR; }
});
