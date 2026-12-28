// infondo-bivett-carga-21dic.test.js — Infondo (skill 4157) y Clínica Bivett (4343, sin la 4398 «PRUEBA») con la API de Wolkvox, el
// camino de HLM: Flujo (skill_1) y Tipificación de llamadas (cdr_1, desde el 28/12/2026 también la salida) a las 7:00 con el día anterior. APAGADAS mientras no exista
// WOLKVOX_<OP>_REAL_ACTIVO=1 (lo crea el usuario). Token, servidor y datos INVENTADOS; Wolkvox es FALSO.
'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { db } = require('./helpers');
const auto = require('../wolkvox-auto');
const D = require('../wolkvox-destinos');

const INF = 'INFONDO', BIV = 'CLINICA BIVETT';
const TEL = '3000000021', CLIENTE = 'CLIENTE INVENTADO 21D', NOTA = 'COMENTARIO INVENTADO 21D';
const APAGADAS = { NODE_ENV: 'test', WOLKVOX_INFONDO_TOKEN: 'TOKEN-FALSO-INF', WOLKVOX_INFONDO_SERVIDOR: 'servidorfalsoinf', WOLKVOX_BIVETT_TOKEN: 'TOKEN-FALSO-BIV', WOLKVOX_BIVETT_SERVIDOR: 'servidorfalsobiv',
  WOLKVOX_INFONDO_REAL_ACTIVO: '0', WOLKVOX_BIVETT_REAL_ACTIVO: '0', WOLKVOX_INFONDO_REAL_MODULOS: 'flujo,cdr', WOLKVOX_BIVETT_REAL_MODULOS: 'flujo,cdr' };
const ENCENDIDAS = Object.assign({}, APAGADAS, { WOLKVOX_INFONDO_REAL_ACTIVO: '1', WOLKVOX_BIVETT_REAL_ACTIVO: '1' });

function falso(op) {
  const f = { log: [] };
  f.fetch = (url, o) => {
    const u = new URL(url), api = u.searchParams.get('api'), srv = u.hostname.split('.')[0], ini = u.searchParams.get('date_ini').slice(0, 8);
    const d = ini.slice(0, 4) + '-' + ini.slice(4, 6) + '-' + ini.slice(6, 8);
    f.log.push({ srv, api, ini, token: o && o.headers && o.headers['wolkvox-token'] });
    if (op && op.falla === srv) return Promise.resolve({ status: 403, json: () => Promise.resolve({ code: 403, msg: 'forbidden' }) });
    const id = srv === 'servidorfalsoinf' ? '4157' : '4343';
    const s = (i, n, r, c) => ({ skill_id: i, skill_name: n, inbound_calls: String(r), answer_calls: String(c), abandon_calls: String(r - c), asa: '9.7' });
    const c = (x) => Object.assign({ agent_id: '1', agent_name: 'AGENTE INVENTADO 21D', description_cod_act: 'INFORMACION INVENTADA', skill_name: 'LINEA DE ENTRADA', skill_id: id, telephone: TEL, customer_id: CLIENTE, comment: NOTA, type_interaction: 'inbound', date: d + ' 10:00:00', time_seg: 100, cod_act: '1' }, x);
    const data = api === 'skill_1' ? [s(id, 'LINEA DE ENTRADA', 10, 9)].concat(srv === 'servidorfalsobiv' ? [s('4398', 'PRUEBA', 3, 3)] : [])
      : api === 'cdr_1' ? [c(), c({ time_seg: 200 }), c({ skill_id: '4398', skill_name: 'PRUEBA' }), c({ type_interaction: 'outbound_ma', skill_id: '', skill_name: '' })] : [];
    return Promise.resolve({ status: 200, json: () => Promise.resolve({ code: 200, msg: 'ok', data }) });
  };
  return f;
}
async function tick(iso, env, f) {
  const p = auto.iniciar(db, { reloj: () => new Date(iso), cadaMs: 3600e3, env, fetchImpl: f.fetch, logEvent: () => {}, dormir: async () => {} });
  try { await p.tick(); } finally { p.detener(); }
}
const TABLAS = [['calidad_nivel_servicio_diario', 'campana'], ['tipificaciones', 'campana'], ['trafico_whatsapp', 'campana'], ['whatsapp_tiempos', 'campana']];
const filas = (c) => TABLAS.map(([t, k]) => db.prepare(`SELECT COUNT(*) n FROM ${t} WHERE ${k} = ?`).get(c).n);

test('destinos: operación, interruptor y lista propios; solo flujo y cdr; desde diciembre; nunca skill_7; HLM no cambia', () => {
  for (const [clave, c, op, cod] of [['infondo_real', INF, 'INFONDO', '4157'], ['bivett_real', BIV, 'BIVETT', '4343']]) {
    const d = D.DESTINOS[clave];
    assert.equal(D.destinoAuto(c), d);
    assert.deepEqual([d.campana, d.operacion, d.interruptor, d.modulos, d.pruebaDia, d.desdeMes], [c, op, `WOLKVOX_${op}_REAL_ACTIVO`, `WOLKVOX_${op}_REAL_MODULOS`, `WOLKVOX_${op}_PRUEBA_DIA`, '2026-12']);
    assert.deepEqual([...d.sedeHlm.codigosLlamadas], [cod]);
    assert.deepEqual([...d.sedeHlm.codigosWhatsapp], []);
    assert.ok(D.moduloPermitido(d, 'flujo') && D.moduloPermitido(d, 'cdr'));
    for (const m of ['flujo_hora', 'whatsapp', 'whatsapp_nivel', 'no_conectadas', 'ocupacion', 'ivr', 'encuesta', 'abandonadas']) assert.equal(D.moduloPermitido(d, m), false, m);
    assert.ok(d.pararEn403 && d.diaAnterior && d.porDia && d.esperaEntreConsultasMs === 5000 && !d.interna);
    assert.equal(D.campanaLista(db, d), true);
  }
  const h = D.DESTINOS.hlm_castilla;
  assert.deepEqual([h.operacion, h.interruptor, h.sufijo403, [...h.modulosPermitidos].join()], ['HLM', 'WOLKVOX_HLM_REAL_ACTIVO', ' hlm real ', 'cdr,whatsapp,whatsapp_nivel']);
  const sufijos = Object.values(D.DESTINOS).map((d) => d.sufijoFranja);
  assert.equal(new Set(sufijos).size, sufijos.length);
  assert.equal(auto.campanaDeFranja('2026-12-22 07 infondo real cdr'), INF);
  assert.equal(auto.campanaDeFranja('2026-12-22 07 bivett real'), BIV);
});

test('APAGADAS (REAL_ACTIVO=0): ni una consulta, ni una fila, ni rastro en las corridas', async () => {
  const antes = JSON.stringify([filas(INF), filas(BIV)]), f = falso();
  await tick('2026-12-08T12:00:00Z', APAGADAS, f);
  assert.equal(f.log.length, 0);
  assert.equal(JSON.stringify([filas(INF), filas(BIV)]), antes);
  assert.equal(db.prepare("SELECT COUNT(*) n FROM wolkvox_auto_corridas WHERE franja LIKE '%infondo%' OR franja LIKE '%bivett%'").get().n, 0);
});

test('ENCENDIDAS: 2 consultas cada una, con su token; solo su skill (Bivett sin PRUEBA) y su salida, sin datos del cliente', async () => {
  const f = falso();
  await tick('2026-12-09T12:00:00Z', ENCENDIDAS, f);
  assert.deepEqual(f.log.map((x) => x.srv.slice(-3) + ' ' + x.api + ' ' + x.ini + ' ' + x.token), ['inf skill_1 20261208 TOKEN-FALSO-INF', 'inf cdr_1 20261208 TOKEN-FALSO-INF', 'biv skill_1 20261208 TOKEN-FALSO-BIV', 'biv cdr_1 20261208 TOKEN-FALSO-BIV']);
  for (const c of [INF, BIV]) {
    const fl = db.prepare("SELECT skillName s, totalLlamadas t, contestadas k, waitTimeSegundos w, ahtSegundos a FROM calidad_nivel_servicio_diario WHERE campana = ? AND fecha = '2026-12-08'").all(c);
    assert.deepEqual(fl, [{ s: 'LINEA DE ENTRADA', t: 10, k: 9, w: 9, a: 150 }], c);
    const t = db.prepare("SELECT * FROM tipificaciones WHERE campana = ? AND fecha LIKE '2026-12-08%'").all(c);
    assert.deepEqual(t.map((x) => x.canal + '|' + x.skill), ['LLAMADAS|LINEA DE ENTRADA', 'LLAMADAS|LINEA DE ENTRADA', 'LLAMADAS|LLAMADAS DE SALIDA']);
    for (const x of [TEL, CLIENTE, NOTA]) assert.ok(!JSON.stringify(t).includes(x), x);
    assert.deepEqual(filas(c).slice(2), [0, 0], 'nada de WhatsApp');
  }
  const det = db.prepare("SELECT detalle FROM wolkvox_auto_corridas WHERE franja = '2026-12-09 07 bivett real cdr'").get().detalle;
  assert.match(det, /2 llamadas de entrada de su skill y 1 de salida \(fuera: 1 de otras skills y 0 de salida con otra skill\)/);
});

test('un 403 en Infondo la para ese día y no frena a Bivett (otro token)', async () => {
  const f = falso({ falla: 'servidorfalsoinf' });
  await tick('2026-12-10T12:00:00Z', ENCENDIDAS, f);
  assert.deepEqual(f.log.map((x) => x.srv.slice(-3) + ' ' + x.api), ['inf skill_1', 'biv skill_1', 'biv cdr_1']);
  const base = { db, env: ENCENDIDAS, fetchImpl: f.fetch, logEvent: () => {}, dormir: async () => {}, ahora: new Date('2026-12-10T15:00:00Z'), leerInterruptor: async () => true, leerValor: async (e, n) => ENCENDIDAS[n] };
  assert.equal((await auto.ejecutarAhora(Object.assign({ destino: D.DESTINOS.infondo_real }, base))).estado, 'bloqueada_403');
  assert.equal((await auto.ejecutarAhora(Object.assign({ destino: D.DESTINOS.bivett_real, modulo: 'whatsapp' }, base))).estado, 'no_permitido');
  assert.equal(f.log.length, 3);
});
