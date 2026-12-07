// faseN24-orlant-aht-cdr-guardado.test.js — Fase N24 (OK del usuario, 07/12/2026): en el ORLANT real, si el Flujo
// crea un día SIN AHT y el CDR de ese día ya está guardado, el AHT sale de ese CDR y el Historial lo dice. Hallazgo
// real: el 01/12 el `cdr` de noviembre corrió (14:04) antes que el Flujo del 24 al 30 (14:27), y como el AHT solo se
// escribía en filas que ya existían, 17 filas (6 días) quedaron sin AHT con su CDR guardado. Wolkvox FALSO y datos
// INVENTADOS (ningún dato real).
'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { db } = require('./helpers');
const auto = require('../wolkvox-auto');
const M = require('../wolkvox-modulos');
const D = require('../wolkvox-destinos');

const ENV = { NODE_ENV: 'test', WOLKVOX_ORLANT_TOKEN: 'TOKEN-FALSO-N24-no-es-real', WOLKVOX_ORLANT_SERVIDOR: 'servidorfalson24', WOLKVOX_ORLANT_AUTO_ACTIVO: '1', WOLKVOX_ORLANT_AUTO_MODULOS: 'flujo,cdr' };
const AHORA = new Date('2026-12-07T14:00:00Z'); // 9:00 de Colombia: noviembre ya cerró
const P3 = 'CALL INBOUND ORLANT 3P';
const GEN = 'CALL INBOUND ORLANT GENERAL';
auto.asegurarTablas(db);

const ok = (c) => Promise.resolve({ status: 200, json: () => Promise.resolve(c) });
const vacio = () => ok({ code: 200, msg: '0 records were found', data: [] });
const apiDe = (url) => new URL(url).searchParams.get('api');
const diaDe = (url) => { const d = new URL(url).searchParams.get('date_ini').slice(0, 8); return d.slice(0, 4) + '-' + d.slice(4, 6) + '-' + d.slice(6, 8); };
const s1 = (skill, rec, con) => ({ skill_name: skill, inbound_calls: String(rec), answer_calls: String(con), abandon_calls: String(rec - con), service_level_20seg: '90.0 %', asa: '5.0' });
const cdr = (dia, skill, seg, tipo, tip) => ({ agent_id: '1', agent_name: 'ASESORA N24', description_cod_act: tip === undefined ? 'CITA' : tip, skill_name: skill, skill_id: '9', type_interaction: tipo || 'inbound', date: dia + ' 09:00:00', time_seg: String(seg), time_min: 1, cod_act: '1', hang_up: 'agent' });
const aht = (dia, skill) => { const r = db.prepare("SELECT ahtSegundos a FROM calidad_nivel_servicio_diario WHERE campana = 'ORLANT' AND fecha = ? AND skillName = ?").get(dia, skill); return r ? r.a : undefined; };
const filaFlujo = (dia, skill, cont, a) => db.prepare("INSERT INTO calidad_nivel_servicio_diario (campana, fecha, skillName, totalLlamadas, contestadas, ahtSegundos, createdAt) VALUES ('ORLANT', ?, ?, ?, ?, ?, 'x')").run(dia, skill, cont, cont, a);
const guardarCdr = (dia, filas) => {
  const st = db.prepare("INSERT INTO tipificaciones (campana, canal, agente, fecha, hora, tipificacion, skill, duracionSeg, tipoInteraccion, archivoNombre, cargadoPorNombre, createdAt) VALUES ('ORLANT', 'LLAMADAS', 'ASESORA N24', ?, '09:00:00', 'CITA', ?, ?, ?, 'prueba', 'Prueba N24', 'x')");
  for (const [skill, seg, tipo] of filas) st.run(dia, skill, seg, tipo || 'inbound');
};

test('el CDR se guardó ANTES que el Flujo (como el 24–30/11): el día nuevo toma el AHT de ese CDR y el Historial lo dice', async () => {
  const D1 = '2026-11-09';
  const fetch = (url) => {
    const dia = diaDe(url);
    if (apiDe(url) === 'cdr_1') return ok({ code: 200, msg: '6 records were found', data: [
      cdr(dia, P3, 100), cdr(dia, P3, 200),
      cdr(dia, P3, 300, 'internalcall_que'), // entra a la cola por transferencia: se guarda como «otro» y cuenta
      cdr(dia, P3, 900, 'inbound', ''), // sin tipificación: el lector del ORLANT no la guarda
      cdr(dia, '', 50, 'outbound_ma'), // salida: nunca cuenta
      cdr(dia, 'CANCELACIONES Y REPROGRAMACION', 400), // otra skill
    ] });
    if (apiDe(url) === 'skill_1') return ok({ code: 200, msg: '2 records were found', data: [s1(P3, 4, 4), s1('CANCELACIONES Y REPROGRAMACION', 1, 1)] });
    return vacio();
  };
  const notas = [];
  const base = { db, env: ENV, ahora: AHORA, mes: '2026-11', desde: D1, hasta: D1, fetchImpl: fetch, logEvent: (a, b, c, d) => notas.push(String(d)), destino: 'orlant_real', dormir: async () => {} };
  // 1) El `cdr` primero: todavía no hay fila del Flujo, así que no escribe ningún AHT.
  const rc = await M.correrModulo('cdr', Object.assign({ franja: 'prueba n24 cdr' }, base));
  assert.equal(rc.estado, 'ok', rc.detalle);
  assert.match(rc.detalle, /AHT desde el detalle de llamadas en 0 filas del Flujo/);
  assert.equal(aht(D1, P3), undefined, 'sin fila del Flujo todavía');
  // 2) Después el Flujo: crea el día y le pone el AHT del CDR guardado.
  const rf = await auto.correrUnaVez(Object.assign({ franja: 'prueba n24 flujo' }, base));
  assert.equal(rf.estado, 'ok', rf.detalle);
  assert.equal(aht(D1, P3), 200, 'promedio de lo guardado (100, 200 y la internalcall_que de 300), sin la sin tipificación, la salida ni Cancelaciones');
  assert.match(rf.detalle, /2026-11: AHT de 1 fila nueva desde el CDR ya guardado \(sin las llamadas sin tipificación\), con respaldo/);
  assert.equal(rf.meses[0].ahtCdrGuardado, 1);
  assert.ok(notas.some((d) => /desde el CDR ya guardado/.test(d)), 'queda en el Historial');
  // 3) Un `cdr` posterior de ese día lo cambia por el de la API (que sí incluye la llamada sin tipificación).
  const rc2 = await M.correrModulo('cdr', Object.assign({ franja: 'prueba n24 cdr 2' }, base));
  assert.equal(rc2.estado, 'ok', rc2.detalle);
  assert.equal(aht(D1, P3), 375, '(100 + 200 + 300 + 900) / 4, como el resto del mes');
});

test('nunca toca un AHT que ya está, ni un día con 0 contestadas, ni otra skill', async () => {
  const D2 = '2026-11-10';
  guardarCdr(D2, [[P3, 100], [P3, 200], ['ATENCION TUTELAS', 500], [GEN, 80]]);
  filaFlujo(D2, P3, 4, 999); // AHT que ya estaba (de la API o del archivo)
  filaFlujo(D2, 'ATENCION TUTELAS', 2, null); // fila manual de otra skill
  const fetch = (url) => (apiDe(url) === 'skill_1' ? ok({ code: 200, msg: '2 records were found', data: [s1(P3, 4, 4), s1(GEN, 3, 0)] }) : vacio());
  const r = await auto.correrUnaVez({ db, env: ENV, ahora: AHORA, mes: '2026-11', desde: D2, hasta: D2, fetchImpl: fetch, logEvent: () => {}, destino: 'orlant_real', franja: 'prueba n24 b', dormir: async () => {} });
  assert.equal(r.estado, 'ok', r.detalle);
  assert.equal(aht(D2, P3), 999, 'el AHT que ya estaba se conserva');
  assert.equal(aht(D2, GEN), null, 'día con 0 contestadas: sin AHT (no hay nada que promediar)');
  assert.equal(aht(D2, 'ATENCION TUTELAS'), null, 'otra skill: intacta');
  assert.doesNotMatch(r.detalle, /desde el CDR ya guardado|sin AHT/);
  assert.equal(r.meses[0].ahtCdrGuardado, 0);
});

test('el Flujo suelto («Ejecutar ahora») avisa si un día queda sin AHT porque su CDR no está guardado', async () => {
  const D3 = '2026-11-11';
  const fetch = (url) => (apiDe(url) === 'skill_1' ? ok({ code: 200, msg: '1 records were found', data: [s1(P3, 5, 5)] }) : vacio());
  const r = await auto.ejecutarAhora({ db, env: ENV, ahora: AHORA, fetchImpl: fetch, logEvent: () => {}, destino: 'orlant_real', mes: '2026-11', desde: D3, hasta: D3, modulo: 'flujo', leerInterruptor: async () => true, leerValor: async () => 'flujo,cdr', dormir: async () => {} });
  assert.equal(r.estado, 'ok', r.detalle);
  assert.equal(aht(D3, P3), null, 'nunca se inventa');
  assert.match(r.detalle, /2026-11: 1 fila queda sin AHT: el CDR de esos días no está guardado \(corre «cdr» para ese rango\)/);
});

test('la corrida de las 7:00 no avisa: el `cdr` corre después en la misma corrida y pone el AHT', async () => {
  const D4 = '2026-11-12';
  const notas = [];
  const env = Object.assign({}, ENV, { WOLKVOX_ORLANT_AUTO_MODULOS: 'flujo' }); // solo el Flujo, para ver su línea sola
  const fetch = (url) => (apiDe(url) === 'skill_1' ? ok({ code: 200, msg: '1 records were found', data: [s1(P3, 6, 6)] }) : vacio());
  const p = auto.iniciar(db, { reloj: () => new Date('2026-11-13T12:00:00Z'), cadaMs: 3600 * 1000, env, fetchImpl: fetch, logEvent: (a, b, c, d) => notas.push(String(d)), dormir: async () => {} });
  try { await p.tick(); } finally { p.detener(); }
  assert.ok(notas.some((d) => d.includes('ORLANT · skill_1') && d.includes('día ' + D4)), notas.join('\n'));
  assert.equal(aht(D4, P3), null);
  assert.ok(!notas.some((d) => /sin AHT|desde el CDR ya guardado/.test(d)), 'sin avisos en la corrida diaria');
});

test('solo el ORLANT real: en Aurora la Tipificación guardada solo tiene sus agentes, y no sirve para el AHT', () => {
  assert.equal(D.DESTINOS.orlant_real.ahtDesdeCdrGuardado, true);
  for (const k of Object.keys(D.DESTINOS)) if (k !== 'orlant_real') assert.ok(!D.DESTINOS[k].ahtDesdeCdrGuardado, k);
  assert.deepEqual(M.completarAhtDesdeCdrGuardado(db, 'aurora_real', { desde: '2026-12-01', hasta: '2026-12-31' }), { completadas: 0, sinCdr: 0 });
});
