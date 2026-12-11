'use strict';
// HLM real, prueba de UN día (decisión del usuario, 09/12/2026): «Ejecutar ahora» de un solo día del mes en curso, hasta
// ayer, SIN poner WOLKVOX_HLM_REAL_ACTIVO=1. El candado: WOLKVOX_HLM_PRUEBA_DIA en SSM con ese mismo día (lo crea y lo
// borra el usuario). El programador de las 7:00 sigue apagado. Token, servidor y datos INVENTADOS.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { db, app, request, tokenFor, MASTER_PASSWORD } = require('./helpers');
const auto = require('../wolkvox-auto');
const D = require('../wolkvox-destinos');
const { fechaLimitesHoyColombia } = require('../fecha-limites');

const CAS = 'HOSPITAL LA MARIA - CASTILLA';
const S33 = 'HOSPITAL LA MARIA - SEDE 33';
const ENV = { NODE_ENV: 'test', WOLKVOX_HLM_TOKEN: 'TOKEN-FALSO-HLM-prueba-dia', WOLKVOX_HLM_SERVIDOR: 'servidorfalsohlmdia' };
const MODS = 'flujo,cdr,whatsapp,whatsapp_nivel';
const AHORA = new Date('2026-12-09T20:00:00Z'); // 15:00 en Colombia
const DIA = '2026-12-07';
const N_CAS = 'LINEA CASTILLA INVENTADA DIA';

function wolkvoxFalso() {
  const f = { log: [] };
  f.fetch = async (url) => {
    const u = new URL(url);
    const api = u.searchParams.get('api');
    const ini = u.searchParams.get('date_ini').slice(0, 8);
    f.log.push(api + ' ' + ini + '-' + u.searchParams.get('date_end').slice(0, 8));
    const d = ini.slice(0, 4) + '-' + ini.slice(4, 6) + '-' + ini.slice(6, 8);
    if (api === 'skill_1') return { status: 200, json: () => Promise.resolve({ code: 200, msg: '2 records were found', data: [
      { skill_id: '4032', skill_name: N_CAS, inbound_calls: '50', answer_calls: '45', abandon_calls: '5', asa: '14.4' },
      { skill_id: '4316', skill_name: 'LINEA SEDE 33 INVENTADA DIA', inbound_calls: '20', answer_calls: '18', abandon_calls: '2', asa: '7' }] }) };
    if (api === 'cdr_1') return { status: 200, json: () => Promise.resolve({ code: 200, msg: '2 records were found', data: [
      { agent_id: '1', agent_name: 'AGENTE INVENTADO DIA', description_cod_act: 'CITA INVENTADA', skill_name: N_CAS, skill_id: '4032', telephone: '3000000077', type_interaction: 'inbound', date: d + ' 10:00:00', time_min: 1, time_seg: 90, cod_act: '1', hang_up: 'agent' },
      { agent_id: '1', agent_name: 'AGENTE INVENTADO DIA', description_cod_act: 'SALIDA INVENTADA', skill_name: '', skill_id: '', telephone: '3000000078', type_interaction: 'outbound_ma', date: d + ' 11:00:00', time_min: 1, time_seg: 30, cod_act: '2', hang_up: 'agent' }] }) };
    return { status: 200, json: () => Promise.resolve({ code: 200, msg: '0 records were found', data: [] }) };
  };
  return f;
}
const valores = (prueba) => async (env, n) => (n === 'WOLKVOX_HLM_PRUEBA_DIA' ? prueba : n === 'WOLKVOX_HLM_REAL_MODULOS' ? MODS : n === 'WOLKVOX_HLM_REAL_ACTIVO' ? '0' : undefined);
const interruptorProhibido = async () => { throw new Error('la prueba de un día no lee el interruptor'); };
const correr = (f, opts) => auto.ejecutarAhora(Object.assign({ db, env: ENV, ahora: AHORA, fetchImpl: f.fetch, logEvent: () => {}, dormir: async () => {}, leerInterruptor: interruptorProhibido,
  destino: D.DESTINOS.hlm_castilla, modulo: 'todos', mes: DIA.slice(0, 7), desde: DIA, hasta: DIA, diaPrueba: DIA, leerValor: valores(DIA) }, opts || {}));
const filasFlujo = (c, f) => db.prepare('SELECT skillName, totalLlamadas, contestadas, llamadasAbandonadas, waitTimeSegundos, archivoNombre FROM calidad_nivel_servicio_diario WHERE campana = ? AND fecha = ? ORDER BY skillName').all(c, f);

test('destinos: solo las dos sedes de HLM tienen la prueba de un día, con su propio parámetro', () => {
  assert.equal(D.DESTINOS.hlm_castilla.pruebaDia, 'WOLKVOX_HLM_PRUEBA_DIA');
  assert.equal(D.DESTINOS.hlm_sede33.pruebaDia, 'WOLKVOX_HLM_PRUEBA_DIA');
  for (const k of Object.keys(D.DESTINOS)) if (!D.DESTINOS[k].sedeHlm) assert.equal(D.DESTINOS[k].pruebaDia, undefined, k);
});

test('planDiaPrueba: un día de este mes hasta ayer, desde diciembre; nada más', () => {
  const c = D.DESTINOS.hlm_castilla;
  assert.deepEqual(auto.planDiaPrueba(c, DIA, AHORA), [{ mes: '2026-12', dias: [DIA], desde: DIA, hasta: DIA }]);
  assert.ok(auto.planDiaPrueba(c, '2026-12-08', AHORA), 'ayer vale');
  for (const d of ['2026-12-09', '2026-12-10', '2026-11-30', '2026-12-32', '2026-02-30', '7/12/2026', '', null, undefined]) assert.equal(auto.planDiaPrueba(c, d, AHORA), null, String(d));
  assert.equal(auto.planDiaPrueba(c, '2026-11-15', new Date('2026-11-20T20:00:00Z')), null, 'noviembre: antes del corte');
  assert.equal(auto.planDiaPrueba(D.DESTINOS.aurora_real, DIA, AHORA), null, 'la Aurora real no tiene prueba de un día');
});

test('sin el parámetro (o con otro día): ni una consulta, ni una fila', async () => {
  const antes = JSON.stringify(filasFlujo(CAS, DIA));
  for (const v of [undefined, '', '2026-12-06', '1', ' 2026-12-08 ']) {
    const f = wolkvoxFalso();
    const r = await correr(f, { leerValor: valores(v) });
    assert.equal(r.estado, 'sin_prueba_dia', String(v));
    assert.equal(f.log.length, 0);
  }
  assert.equal(JSON.stringify(filasFlujo(CAS, DIA)), antes);
});

test('con el parámetro en ese día: solo ese día de la sede, Flujo y CDR (2 consultas), con respaldo, sin el interruptor y sin WhatsApp', async () => {
  const ins = db.prepare("INSERT INTO calidad_nivel_servicio_diario (campana, fecha, skillName, totalLlamadas, contestadas, llamadasAbandonadas, archivoNombre, createdAt) VALUES (?, ?, ?, ?, ?, ?, 'Carga manual HLM', 'x')");
  ins.run(CAS, DIA, N_CAS, 48, 44, 4);
  ins.run(CAS, '2026-12-06', N_CAS, 30, 29, 1);
  ins.run(S33, DIA, 'LINEA SEDE 33 INVENTADA DIA', 21, 19, 2);
  const otros = JSON.stringify([filasFlujo(CAS, '2026-12-06'), filasFlujo(S33, DIA)]);
  const respaldos = db.prepare("SELECT COUNT(*) n FROM cargas_versiones WHERE campana = ? AND mes = '2026-12'").get(CAS).n;
  const f = wolkvoxFalso();
  const r = await correr(f);
  assert.equal(r.estado, 'ok', JSON.stringify(r));
  assert.deepEqual(f.log, ['skill_1 20261207-20261207', 'cdr_1 20261207-20261207'], 'sin skill_7 y sin WhatsApp (sin colas)');
  const fl = filasFlujo(CAS, DIA);
  assert.equal(fl.length, 1);
  assert.deepEqual([fl[0].totalLlamadas, fl[0].contestadas, fl[0].llamadasAbandonadas], [50, 45, 5]);
  assert.notEqual(fl[0].archivoNombre, 'Carga manual HLM');
  assert.equal(JSON.stringify([filasFlujo(CAS, '2026-12-06'), filasFlujo(S33, DIA)]), otros, 'otro día y la otra sede, igual');
  assert.ok(db.prepare("SELECT COUNT(*) n FROM cargas_versiones WHERE campana = ? AND mes = '2026-12'").get(CAS).n > respaldos, 'respaldo antes de reemplazar');
  const tip = db.prepare("SELECT tipificacion, skill FROM tipificaciones WHERE campana = ? AND canal = 'LLAMADAS' AND fecha = ?").all(CAS, DIA);
  assert.deepEqual(tip.map((t) => t.tipificacion), ['CITA INVENTADA'], 'solo la entrada de la sede; la salida no se asigna');
  const h = db.prepare("SELECT detalle FROM historial WHERE detalle LIKE '%prueba de un día, 2026-12-07%' ORDER BY id DESC LIMIT 1").get();
  assert.ok(!h || !/3000000077|3000000078/.test(h.detalle));
});

test('pedidos que no valen: no_permitido y ni una consulta', async () => {
  for (const o of [{ diaPrueba: '2026-12-09', desde: '2026-12-09', hasta: '2026-12-09' }, { diaPrueba: '2026-11-30', mes: '2026-11', desde: '2026-11-30', hasta: '2026-11-30' },
    { desde: '2026-12-06' }, { mes: '2026-11' }, { destino: D.DESTINOS.aurora_real }]) {
    const f = wolkvoxFalso();
    const r = await correr(f, o);
    assert.equal(r.estado, 'no_permitido', JSON.stringify(o));
    assert.equal(f.log.length, 0);
  }
});

test('el programador sigue apagado aunque exista el parámetro de la prueba', async () => {
  const f = wolkvoxFalso();
  const env = Object.assign({}, ENV, { WOLKVOX_HLM_PRUEBA_DIA: DIA, WOLKVOX_HLM_REAL_ACTIVO: '0', WOLKVOX_HLM_REAL_MODULOS: MODS });
  const p = auto.iniciar(db, { reloj: () => new Date('2026-12-08T12:01:00Z'), cadaMs: 3600 * 1000, env, fetchImpl: f.fetch, logEvent: () => {}, dormir: async () => {} });
  try { await p.tick(); } finally { p.detener(); }
  assert.equal(f.log.length, 0);
});

test('ruta: «dia» solo para HLM, solo, y de este mes hasta ayer; sin el parámetro responde 409 sin consultar', async () => {
  const admin = await tokenFor('admin', MASTER_PASSWORD);
  const H = { Authorization: 'Bearer ' + admin };
  const hoy = fechaLimitesHoyColombia();
  const f = wolkvoxFalso();
  Object.assign(app.locals, { wolkvoxFetch: f.fetch, wolkvoxValor: valores(undefined), wolkvoxInterruptor: interruptorProhibido, wolkvoxDormir: async () => {} });
  const malo = (body) => request(app).post('/api/wolkvox/auto/ejecutar').set(H).send(Object.assign({ modulo: 'todos' }, body));
  assert.equal((await malo({ campana: CAS, dia: hoy })).status, 400, 'hoy no');
  assert.equal((await malo({ campana: CAS, dia: '2026-12-07', mes: '2026-12' })).status, 400, 'el día va solo');
  assert.equal((await malo({ campana: 'CLINICA AURORA', dia: '2026-12-07' })).status, 400, 'solo HLM');
  const ayer = new Date(hoy + 'T12:00:00Z'); ayer.setUTCDate(ayer.getUTCDate() - 1);
  const dia = ayer.toISOString().slice(0, 10);
  if (dia.slice(0, 7) === hoy.slice(0, 7) && dia.slice(0, 7) >= '2026-12') {
    const r = await malo({ campana: S33, dia });
    assert.equal(r.status, 409, JSON.stringify(r.body));
    assert.equal(r.body.codigo, 'sin_prueba_dia');
    assert.match(r.body.error, /WOLKVOX_HLM_PRUEBA_DIA/);
    assert.equal(f.log.length, 0);
  }
});
