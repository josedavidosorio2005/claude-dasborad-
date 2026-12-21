// molano-carga-21dic.test.js — Consultorio Dr. Julián Molano (skill 4054 «linea entrada») con la API de Wolkvox, por el camino de Infondo y
// Bivett. APAGADO: el programador solo corre con WOLKVOX_MOLANO_REAL_ACTIVO=1, y la prueba de un día, solo con WOLKVOX_MOLANO_PRUEBA_DIA
// con ese mismo día (los crea el usuario). Sus dos colas de WhatsApp (4044 y 4371) vienen en skill_1 y quedan fuera: ni filas de
// llamadas ni Tráfico de WhatsApp. Token, servidor y datos INVENTADOS; Wolkvox es FALSO.
'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { db } = require('./helpers');
const auto = require('../wolkvox-auto');
const D = require('../wolkvox-destinos');

const MOL = 'CONSULTORIO DR. JULIAN MOLANO', d = D.DESTINOS.molano_real;
const TEL = '3000000054', CLIENTE = 'CLIENTE INVENTADO MOL', NOTA = 'COMENTARIO INVENTADO MOL';
const APAGADO = { NODE_ENV: 'test', WOLKVOX_MOLANO_TOKEN: 'TOKEN-FALSO-MOL', WOLKVOX_MOLANO_SERVIDOR: 'servidorfalsomol', WOLKVOX_MOLANO_REAL_ACTIVO: '0', WOLKVOX_MOLANO_REAL_MODULOS: 'flujo,cdr' };
const ENCENDIDO = Object.assign({}, APAGADO, { WOLKVOX_MOLANO_REAL_ACTIVO: '1' });

function falso() {
  const f = { log: [] };
  f.fetch = (url, o) => {
    const u = new URL(url), api = u.searchParams.get('api'), ini = u.searchParams.get('date_ini').slice(0, 8);
    const dia = ini.slice(0, 4) + '-' + ini.slice(4, 6) + '-' + ini.slice(6, 8);
    f.log.push([u.hostname.split('.')[0], api, ini, o && o.headers && o.headers['wolkvox-token']].join(' '));
    // Las esperas de WhatsApp llegan con separador de miles, como en su «Probar» del 18/12 (aquí, valores inventados).
    const s = (id, n, r, c, asa) => ({ skill_id: id, skill_name: n, inbound_calls: String(r), answer_calls: String(c), abandon_calls: String(r - c), asa, ata: '1.00' });
    const c = (x) => Object.assign({ agent_id: '1', agent_name: 'AGENTE INVENTADO MOL', description_cod_act: 'CITA INVENTADA', skill_name: 'linea entrada', skill_id: '4054', telephone: TEL, customer_id: CLIENTE, comment: NOTA, type_interaction: 'inbound', date: dia + ' 10:00:00', time_seg: 100, cod_act: '1' }, x);
    const data = api === 'skill_1' ? [s('4371', 'WHATSAPP 3000000001', 6, 6, '1,234.56'), s('4044', 'WHATSAPP 3000000002', 8, 7, '12,345.67'), s('4054', 'linea entrada', 10, 9, '9.75')]
      : api === 'cdr_1' ? [c(), c({ time_seg: 200 }), c({ type_interaction: 'outbound_ma', skill_id: '', skill_name: '' })] : [];
    return Promise.resolve({ status: 200, json: () => Promise.resolve({ code: 200, msg: 'ok', data }) });
  };
  return f;
}
async function tick(iso, env, f) {
  const p = auto.iniciar(db, { reloj: () => new Date(iso), cadaMs: 3600e3, env, fetchImpl: f.fetch, logEvent: () => {}, dormir: async () => {} });
  try { await p.tick(); } finally { p.detener(); }
}
const filas = () => ['calidad_nivel_servicio_diario', 'tipificaciones', 'trafico_whatsapp', 'whatsapp_tiempos'].map((t) => db.prepare(`SELECT COUNT(*) n FROM ${t} WHERE campana = ?`).get(MOL).n);
// Lo que tiene que quedar de un día: su única skill de llamadas, con la espera (ASA) y el AHT del CDR; nada de WhatsApp ni del cliente.
function revisarDia(dia) {
  const fl = db.prepare('SELECT skillName s, totalLlamadas t, contestadas k, llamadasAbandonadas b, waitTimeSegundos w, ahtSegundos a FROM calidad_nivel_servicio_diario WHERE campana = ? AND fecha = ?').all(MOL, dia);
  assert.deepEqual(fl, [{ s: 'linea entrada', t: 10, k: 9, b: 1, w: 9, a: 150 }], dia);
  const t = db.prepare('SELECT * FROM tipificaciones WHERE campana = ? AND fecha LIKE ?').all(MOL, dia + '%');
  assert.deepEqual(t.map((x) => x.canal + '|' + x.skill), ['LLAMADAS|linea entrada', 'LLAMADAS|linea entrada']);
  for (const x of [TEL, CLIENTE, NOTA]) assert.ok(!JSON.stringify(t).includes(x), x);
  assert.deepEqual(filas().slice(2), [0, 0], 'nada de WhatsApp');
}

test('destino propio: operación MOLANO, skill 4054, solo flujo y cdr, desde diciembre, sin colas de WhatsApp y nunca skill_7', () => {
  assert.equal(D.destinoAuto(MOL), d);
  assert.deepEqual([d.campana, d.operacion, d.interruptor, d.modulos, d.pruebaDia, d.desdeMes], [MOL, 'MOLANO', 'WOLKVOX_MOLANO_REAL_ACTIVO', 'WOLKVOX_MOLANO_REAL_MODULOS', 'WOLKVOX_MOLANO_PRUEBA_DIA', '2026-12']);
  assert.deepEqual([[...d.sedeHlm.codigosLlamadas], [...d.sedeHlm.codigosWhatsapp]], [['4054'], []]);
  for (const m of ['flujo', 'cdr']) assert.ok(D.moduloPermitido(d, m), m);
  for (const m of ['flujo_hora', 'whatsapp', 'whatsapp_nivel', 'no_conectadas', 'ocupacion', 'ivr', 'encuesta', 'abandonadas']) assert.equal(D.moduloPermitido(d, m), false, m);
  assert.ok(d.pararEn403 && d.diaAnterior && d.porDia && d.esperaEntreConsultasMs === 5000 && !d.interna);
  assert.equal(D.campanaLista(db, d), true);
  assert.equal(D.backfillPermitido(d, '2026-11'), false, 'sin histórico: otro mes = autorización nueva');
  assert.equal(auto.campanaDeFranja('2026-12-22 07 molano real cdr'), MOL);
});

test('APAGADO (REAL_ACTIVO=0): el programador no consulta, no escribe y no deja rastro', async () => {
  const antes = filas(), f = falso();
  await tick('2026-12-08T12:00:00Z', APAGADO, f);
  assert.deepEqual([f.log, filas()], [[], antes]);
  assert.equal(db.prepare("SELECT COUNT(*) n FROM wolkvox_auto_corridas WHERE franja LIKE '%molano%'").get().n, 0);
});

test('prueba de un día: apagado, solo corre si WOLKVOX_MOLANO_PRUEBA_DIA trae ese mismo día; 2 consultas', async () => {
  const DIA = '2026-12-18', f = falso();
  const correr = (prueba) => auto.ejecutarAhora({ db, env: APAGADO, ahora: new Date('2026-12-21T22:00:00Z'), fetchImpl: f.fetch, logEvent: () => {}, dormir: async () => {},
    leerInterruptor: async () => { throw new Error('la prueba de un día no lee el interruptor'); }, leerValor: async (env, n) => (n === 'WOLKVOX_MOLANO_PRUEBA_DIA' ? prueba : APAGADO[n]),
    destino: d, modulo: 'todos', mes: '2026-12', desde: DIA, hasta: DIA, diaPrueba: DIA });
  for (const p of [undefined, '', '2026-12-17']) assert.equal((await correr(p)).estado, 'sin_prueba_dia', String(p));
  assert.equal(f.log.length, 0);
  const r = await correr(DIA);
  assert.equal(r.estado, 'ok', JSON.stringify(r));
  assert.deepEqual(f.log, ['servidorfalsomol skill_1 20261218 TOKEN-FALSO-MOL', 'servidorfalsomol cdr_1 20261218 TOKEN-FALSO-MOL']);
  revisarDia(DIA);
});

test('ENCENDIDO: a las 7:00 pide el día anterior, 2 consultas con su token', async () => {
  const f = falso();
  await tick('2026-12-09T12:00:00Z', ENCENDIDO, f);
  assert.deepEqual(f.log, ['servidorfalsomol skill_1 20261208 TOKEN-FALSO-MOL', 'servidorfalsomol cdr_1 20261208 TOKEN-FALSO-MOL']);
  revisarDia('2026-12-08');
});
