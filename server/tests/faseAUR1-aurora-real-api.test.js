'use strict';
// Fase AUR1 (Edwin aprobó, transmitido por el usuario el 03/12/2026; plan: docs/plan-aurora-real-api.md): la Aurora
// REAL con la API, igual que la réplica y con el reloj del ORLANT real. APAGADA mientras no exista
// WOLKVOX_AURORA_REAL_ACTIVO=1 (lo crea el usuario en SSM). Datos y token inventados.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { db, app, request, tokenFor, MASTER_PASSWORD } = require('./helpers');
const auto = require('../wolkvox-auto');
const D = require('../wolkvox-destinos');
const AG = require('../wolkvox-agentes');

const AU = 'CLINICA AURORA';
const R = 'CLINICA AURORA PRUEBAS API';
const ENV = { NODE_ENV: 'test', WOLKVOX_AURORA_TOKEN: 'TOKEN-FALSO-AUR1-no-es-real', WOLKVOX_AURORA_SERVIDOR: 'servidorfalsoaur1' };

test('destino aurora_real: la Aurora real, no interna, operación AURORA, con interruptor y lista propios', () => {
  const d = D.DESTINOS.aurora_real;
  assert.equal(d.campana, AU);
  assert.equal(d.interna, false);
  assert.equal(d.operacion, 'AURORA');
  assert.equal(d.interruptor, 'WOLKVOX_AURORA_REAL_ACTIVO');
  assert.equal(d.modulos, 'WOLKVOX_AURORA_REAL_MODULOS');
  assert.notEqual(d.interruptor, D.DESTINOS.aurora_replica.interruptor, 'encender la réplica no enciende la real');
  assert.notEqual(d.modulos, D.DESTINOS.aurora_replica.modulos);
  assert.equal(D.destinoAuto(AU), d);
  assert.equal(D.destinoInterno(AU), null);
  assert.equal(D.destinoAuto('CLINICA AURORA PRUEBAS API'), D.DESTINOS.aurora_replica);
  assert.equal(D.destinoAuto('ORLANT'), D.DESTINOS.orlant_real);
  for (const otro of ['HOSPITAL LA MARIA', 'SURA', 'MOBILIZE', '']) assert.equal(D.destinoAuto(otro), null, otro);
});

test('módulos: los de la réplica, nunca skill_7 ni lo que no está en el mapeo de Edwin', () => {
  const d = D.DESTINOS.aurora_real;
  for (const m of ['flujo', 'cdr', 'whatsapp', 'whatsapp_nivel']) assert.equal(D.moduloPermitido(d, m), true, m);
  for (const m of ['flujo_hora', 'encuesta', 'no_conectadas', 'abandonadas', 'ocupacion']) assert.equal(D.moduloPermitido(d, m), false, m);
  assert.equal(D.flujoEnLista(d, 'cdr,whatsapp'), false, 'el Flujo también va por la lista');
  assert.equal(D.flujoEnLista(d, 'flujo,cdr'), true);
  assert.equal(d.filtros, D.FILTROS_AURORA);
  for (const k of ['soloSkillFlujo', 'colaNivelWa', 'colasPropiasWa', 'tiemposDesdeSkill10', 'saltarDiaValidate', 'cdrDiasPorConsulta', 'esperaDesdeAsa', 'ahtDesdeCdr', 'cdrEsperaMs', 'perfilCdr', 'cuentasPrueba', 'flujoPorModulos']) {
    assert.equal(d[k], D.DESTINOS.aurora_replica[k], k);
  }
  assert.ok(!d.flujoHoraSoloAht && !d.skill7PorDia && !d.esperaEjecutarMs && !d.diagnosticoAhtCdr, 'nada de skill_7 ni de la espera corta de la réplica');
});

test('reloj del ORLANT real (7:00, día anterior, 5 s, al primer 403 se para) y solo desde diciembre de 2026', () => {
  const d = D.DESTINOS.aurora_real;
  assert.deepEqual([...d.horasProgramadas], [7]);
  assert.deepEqual([...d.horasProgramadas], [...D.DESTINOS.orlant_real.horasProgramadas], 'mismo reloj que el ORLANT real');
  assert.equal(d.diaAnterior, true);
  assert.equal(d.porDia, true);
  assert.equal(d.esperaEntreConsultasMs, 5000);
  assert.equal(d.pararEn403, true);
  assert.equal(d.ejecutarAhora, true);
  assert.equal(d.desdeMes, '2026-12');
  assert.deepEqual(D.recortarPlan(d, [{ mes: '2026-10' }, { mes: '2026-11' }, { mes: '2026-12' }]).map((m) => m.mes), ['2026-12']);
});

test('programador APAGADO (sin WOLKVOX_AURORA_REAL_ACTIVO, con 0 o con otro valor): ni una consulta y la Aurora real no cambia', async () => {
  const huella = () => ['calidad_nivel_servicio_diario', 'tipificaciones', 'trafico_whatsapp', 'whatsapp_tiempos']
    .map((t) => t + ':' + db.prepare('SELECT COUNT(*) n FROM ' + t + ' WHERE campana = ?').get(AU).n).join(' ');
  const antes = huella();
  for (const v of [undefined, '0', 'true']) {
    const llamadas = [];
    const env = Object.assign({}, ENV, v === undefined ? {} : { WOLKVOX_AURORA_REAL_ACTIVO: v }, { WOLKVOX_AURORA_REAL_MODULOS: 'flujo,cdr,whatsapp,whatsapp_nivel' });
    const p = auto.iniciar(db, {
      reloj: () => new Date('2026-12-05T12:05:00Z'), cadaMs: 3600 * 1000, env,
      fetchImpl: (url) => { llamadas.push(String(url)); return Promise.reject(new Error('no debía consultar')); },
      logEvent: require('../routes/shared').logEvent,
    });
    try { await p.tick(); } finally { p.detener(); }
    assert.equal(llamadas.length, 0, String(v));
    db.prepare("DELETE FROM wolkvox_auto_corridas WHERE franja LIKE '2026-12-05%'").run();
  }
  assert.equal(huella(), antes);
});

test('programador: la Aurora real va con el reloj del ORLANT real, después de él y antes de la réplica (nunca dos consultas a la vez)', () => {
  const src = fs.readFileSync(path.join(__dirname, '..', 'wolkvox-auto.js'), 'utf8');
  const a = src.indexOf("correrReplicaInterna('orlant_real'");
  const b = src.indexOf("correrReplicaInterna('aurora_real'");
  const c = src.indexOf("correrReplicaInterna('aurora_replica'");
  assert.ok(a > 0 && b > a && c > b);
  // B1 (14/12/2026): cada destino va en su propio try (paso); el reloj y el orden no cambian.
  assert.match(src, /if \(corrOrl\) await paso\('aurora_real', \(\) => correrReplicaInterna\('aurora_real', \{ db, env, ahora, reloj, franja: f2, deps, leer \}\)\);/);
});

test('meses por pestaña: la Aurora real como ORLANT (Fase E2); la réplica y los demás no', () => {
  const src = fs.readFileSync(path.join(__dirname, '..', '..', 'public', 'js', 'mes-global-logic.js'), 'utf8');
  assert.match(src, /var GD_CLIENTES_MESES_POR_PESTANA = \['ORLANT', 'CLINICA AURORA'[,\]]/); // 15/12: después vienen MOBILIZE y HLM
});

// ── Revisión del 04/12/2026 (pedido del usuario): la conexión ENCENDIDA contra un Wolkvox FALSO ──
// Demuestra que la Aurora real solo pide desde diciembre, que corre después del ORLANT real (y antes de la réplica),
// una consulta a la vez, y que nunca usa skill_7 aunque la lista de SSM lo pida. Token, servidores y datos INVENTADOS.
const SRV_ORL = 'servidorfalsoorlantaur1';
const UNO = 'AGENTE INVENTADO AUR1 UNO', DOS = 'AGENTE INVENTADO AUR1 DOS';
const TEL = '3000000041', CLIENTE = 'PACIENTE INVENTADO AUR1', NOTA = 'COMENTARIO INVENTADO AUR1';
// ORLANT real y Aurora real ENCENDIDOS. La lista de la Aurora real pide de más a propósito (skill_7 y reportes que no son suyos).
const ENC = Object.assign({}, ENV, {
  WOLKVOX_ORLANT_TOKEN: 'TOKEN-FALSO-AUR1-ORLANT-no-es-real', WOLKVOX_ORLANT_SERVIDOR: SRV_ORL, WOLKVOX_ORLANT_AUTO_ACTIVO: '1', WOLKVOX_ORLANT_AUTO_MODULOS: 'flujo',
  WOLKVOX_AURORA_REAL_ACTIVO: '1', WOLKVOX_AURORA_REAL_MODULOS: 'flujo,cdr,whatsapp,whatsapp_nivel,flujo_hora,encuesta,no_conectadas,abandonadas,ocupacion',
});
const VACIO = { code: 200, msg: '0 records were found', data: [] };
function cuerpoFalso(op, api, d) {
  if (op === 'ORLANT') return api === 'skill_1' ? { code: 200, msg: '1 records were found', data: [{ skill_name: 'CALL INBOUND ORLANT 3P', inbound_calls: '10', answer_calls: '9', abandon_calls: '1', asa: '7.0' }] } : VACIO;
  if (api === 'skill_1') return { code: 200, msg: '5 records were found', data: [
    { skill_id: '4009', skill_name: 'LINEA DE ENTRADA', inbound_calls: '10', answer_calls: '9', abandon_calls: '1', service_level_20seg: '90.0 %', asa: '12.6' },
    { skill_id: '50', skill_name: 'WHATSAPP', inbound_calls: '5', answer_calls: '5', abandon_calls: '0' },
    { skill_id: '51', skill_name: 'CONFIRMACIONES WHATSAPP', inbound_calls: '3', answer_calls: '3', abandon_calls: '0' },
    { skill_id: '52', skill_name: 'RECORDACIONES 3 DIAS', inbound_calls: '2', answer_calls: '2', abandon_calls: '0' },
    { skill_id: '60', skill_name: 'AREA PATOLOGIA', inbound_calls: '7', answer_calls: '7', abandon_calls: '0' }] };
  const cdr = (x) => Object.assign({ agent_id: '1', agent_name: UNO, description_cod_act: 'CITA INVENTADA', skill_name: 'LINEA DE ENTRADA', skill_id: '4009', telephone: TEL, customer_id: CLIENTE, comment: NOTA, type_interaction: 'inbound', date: d + ' 10:11:12', time_min: 1, time_seg: 60, cod_act: '1', hang_up: 'agent' }, x);
  if (api === 'cdr_1') return { code: 200, msg: '4 records were found', data: [
    cdr(), cdr({ agent_name: DOS, time_seg: 120 }), cdr({ type_interaction: 'outbound_ma', skill_name: '', skill_id: '', date: d + ' 09:00:00', description_cod_act: 'LLAMADA DE SALIDA INVENTADA' }), cdr({ skill_name: 'AREA PATOLOGIA', skill_id: '60' })] };
  const chat = (x) => Object.assign({ conn_id: 'c1', channel: 'whatsapp', date: d + ' 08:00:00', date_close: d + ' 08:30:00', customer_name: CLIENTE, customer_phone: TEL, customer_email: 'x@inventado.test', comment: NOTA, comments: NOTA, extra_field: NOTA, agent_id: '1', agent_name: UNO, skill_id: '50', first_response_time: '30', cod_act: '7', description_cod_act: 'CONFIRMA CITA INVENTADA' }, x);
  if (api === 'chat_1') return { code: 200, msg: '2 records were found', data: [chat(), chat({ agent_name: DOS, skill_id: '51' })] };
  if (api === 'skill_10') return { code: 200, msg: '3 records were found', data: [
    { skill_name: 'WHATSAPP', date: d + ' 09:10:00', answer_time: '00:01:30', customer_phone: TEL },
    { skill_name: 'CONFIRMACIONES WHATSAPP', date: d + ' 09:20:00', answer_time: '20' },
    { skill_name: 'LINEA DE ENTRADA', date: d + ' 09:30:00', answer_time: '12' }] };
  return VACIO;
}
// Anota cada consulta (operación por el servidor, reporte y rango) y cuántas van a la vez (cada respuesta tarda 2 ms).
function wolkvoxFalso() {
  const f = { log: [], enVuelo: 0, maxEnVuelo: 0 };
  f.fetch = async (url, opts) => {
    const u = new URL(url);
    const host = u.hostname.split('.')[0];
    const op = host === ENV.WOLKVOX_AURORA_SERVIDOR ? 'AURORA' : host === SRV_ORL ? 'ORLANT' : '?';
    const ini = u.searchParams.get('date_ini').slice(0, 8), fin = u.searchParams.get('date_end').slice(0, 8);
    f.log.push({ op, api: u.searchParams.get('api'), ini, fin, token: opts && opts.headers && opts.headers['wolkvox-token'] });
    f.enVuelo++; f.maxEnVuelo = Math.max(f.maxEnVuelo, f.enVuelo);
    try { await new Promise((ok) => setTimeout(ok, 2)); } finally { f.enVuelo--; }
    const cuerpo = cuerpoFalso(op, f.log[f.log.length - 1].api, ini.slice(0, 4) + '-' + ini.slice(4, 6) + '-' + ini.slice(6, 8));
    return { status: 200, json: () => Promise.resolve(cuerpo) };
  };
  return f;
}
async function tickEn(iso, env, f) {
  const p = auto.iniciar(db, { reloj: () => new Date(iso), cadaMs: 3600 * 1000, env, fetchImpl: f.fetch, logEvent: () => {}, dormir: async () => {} });
  try { await p.tick(); } finally { p.detener(); }
}
// Noviembre (y antes) de la Aurora real: lo manual que nunca debe cambiar.
function noviembreReal() {
  return JSON.stringify([
    db.prepare("SELECT fecha, skillName, totalLlamadas, contestadas, ahtSegundos, waitTimeSegundos, archivoNombre FROM calidad_nivel_servicio_diario WHERE campana = ? AND fecha < '2026-12-01' ORDER BY fecha, skillName").all(AU),
    db.prepare("SELECT canal, agente, fecha, tipificacion, skill, archivoNombre FROM tipificaciones WHERE campana = ? AND fecha < '2026-12-01' ORDER BY id").all(AU),
    db.prepare("SELECT skill, fecha, segundos, archivoNombre FROM whatsapp_tiempos WHERE campana = ? AND fecha < '2026-12-01' ORDER BY id").all(AU),
    db.prepare("SELECT colaWhatsapp, fechaInicio, totalWhatsapp, contestados FROM trafico_whatsapp WHERE campana = ? AND fechaInicio < '2026-12-01' ORDER BY id").all(AU),
  ]);
}
let NOVIEMBRE = null;
const dormirUnPoco = () => new Promise((ok) => setTimeout(ok, 3)); // «Ejecutar ahora» nombra su corrida por el milisegundo

test('ENCENDIDA (Wolkvox falso): a las 7:00 del 01/12 el día anterior es noviembre y la Aurora real no consulta nada; noviembre queda igual', async () => {
  assert.equal(D.campanaLista(db, D.DESTINOS.aurora_real), true, 'la Aurora real existe y no es interna');
  db.prepare("INSERT INTO calidad_nivel_servicio_diario (campana, fecha, skillName, totalLlamadas, contestadas, ahtSegundos, waitTimeSegundos, archivoNombre, createdAt) VALUES (?, '2026-11-30', 'LINEA DE ENTRADA', 4, 4, 218, 9, 'Carga manual AUR1', 'x')").run(AU);
  db.prepare("INSERT INTO whatsapp_tiempos (campana, skill, fecha, hora, segundos, archivoNombre, cargadoPorNombre, createdAt) VALUES (?, 'WHATSAPP', '2026-11-30', 9, 45, 'Carga manual AUR1', 'Prueba AUR1', 'x')").run(AU);
  db.prepare("INSERT INTO tipificaciones (campana, canal, agente, fecha, hora, tipificacion, skill, archivoNombre, cargadoPorNombre, createdAt) VALUES (?, 'LLAMADAS', ?, '2026-11-30', '10:00:00', 'CITA MANUAL INVENTADA', 'LINEA DE ENTRADA', 'Carga manual AUR1', 'Prueba AUR1', 'x')").run(AU, DOS);
  NOVIEMBRE = noviembreReal();
  const f = wolkvoxFalso();
  await tickEn('2026-12-01T12:00:00Z', ENC, f); // 7:00 de Colombia del 01/12
  assert.deepEqual(f.log.map((x) => x.op + ' ' + x.api + ' ' + x.ini), ['ORLANT skill_1 20261130'], 'solo el ORLANT real (su corte es agosto); la Aurora real, nada');
  assert.equal(noviembreReal(), NOVIEMBRE);
  const corridas = db.prepare("SELECT franja, consultas FROM wolkvox_auto_corridas WHERE franja LIKE '2026-12-01 07 aurora real%'").all();
  assert.ok(corridas.length >= 1 && corridas.every((c) => c.consultas === 0), JSON.stringify(corridas));
});

test('ENCENDIDA: a las 7:00 del 02/12 va primero el ORLANT real, después la Aurora real (solo el 01/12) y al final la réplica; una consulta a la vez; nunca skill_7', async () => {
  AG.guardar(db, AU, { incluidos: [], agregar: [UNO] }, 'Prueba AUR1'); // la lista de la Aurora real
  AG.guardar(db, R, { incluidos: [], agregar: [DOS] }, 'Prueba AUR1'); // la de la réplica: otra
  const f = wolkvoxFalso();
  await tickEn('2026-12-02T12:00:00Z', Object.assign({}, ENC, { WOLKVOX_AURORA_AUTO_ACTIVO: '1', WOLKVOX_AURORA_AUTO_MODULOS: 'flujo' }), f);
  const ops = f.log.map((x) => x.op);
  const k = ops.indexOf('AURORA');
  assert.ok(k > 0, ops.join(','));
  assert.ok(ops.slice(0, k).every((o) => o === 'ORLANT') && ops.slice(k).every((o) => o === 'AURORA'), 'todo el ORLANT real antes: ' + ops.join(','));
  const au = f.log.slice(k);
  assert.deepEqual(au.slice(0, 4).map((x) => x.api + ' ' + x.ini + '-' + x.fin), ['skill_1 20261201-20261201', 'cdr_1 20261201-20261201', 'skill_10 20261201-20261201', 'chat_1 20261201-20261201'], 'la Aurora real: solo el día anterior');
  assert.equal(au[4].api + ' ' + au[4].ini, 'skill_1 20261101', 'después, la réplica (su plan empieza en noviembre)');
  assert.ok(au.slice(4).every((x) => x.api === 'skill_1'), 'la réplica, solo con su lista');
  assert.ok(au.every((x) => x.token === ENV.WOLKVOX_AURORA_TOKEN), 'con el token de Aurora');
  assert.equal(f.maxEnVuelo, 1, 'nunca dos consultas a la vez');
  assert.ok(!f.log.some((x) => x.api === 'skill_7'), 'nunca skill_7, aunque la lista lo pida');
  assert.deepEqual([...new Set(au.slice(0, 4).map((x) => x.api))].sort(), ['cdr_1', 'chat_1', 'skill_1', 'skill_10'], 'ni encuesta, ni no conectadas, ni abandonadas, ni ocupación');
  // Lo que escribió en la Aurora real: el 01/12, con el mapeo de Edwin y SU lista de agentes.
  const flujo = db.prepare("SELECT fecha, skillName, totalLlamadas t, contestadas c, waitTimeSegundos w, ahtSegundos a FROM calidad_nivel_servicio_diario WHERE campana = ? AND fecha >= '2026-12-01' ORDER BY fecha, skillName").all(AU);
  assert.deepEqual(flujo.map((x) => [x.fecha, x.skillName, x.t, x.c, x.w, x.a]), [['2026-12-01', 'LINEA DE ENTRADA', 10, 9, 12, 90]], 'solo LINEA DE ENTRADA; espera = ASA truncado; AHT del CDR con todas las de entrada');
  const agentes = (canal) => db.prepare("SELECT DISTINCT agente FROM tipificaciones WHERE campana = ? AND canal = ? AND fecha >= '2026-12-01' ORDER BY agente").all(AU, canal).map((x) => x.agente);
  assert.deepEqual(agentes('LLAMADAS'), [UNO], 'Tipificación de llamadas: solo la lista de la Aurora real');
  assert.deepEqual(agentes('WHATSAPP'), [UNO], 'Tipificación de WhatsApp: igual');
  assert.deepEqual(db.prepare("SELECT skill, segundos FROM whatsapp_tiempos WHERE campana = ? AND fecha >= '2026-12-01'").all(AU).map((x) => [x.skill, x.segundos]), [['WHATSAPP', 90]], 'nivel de WhatsApp de skill_10, sin Confirmaciones');
  assert.deepEqual(db.prepare("SELECT colaWhatsapp FROM trafico_whatsapp WHERE campana = ? AND fechaInicio >= '2026-12-01' ORDER BY colaWhatsapp").all(AU).map((x) => x.colaWhatsapp), ['CONFIRMACIONES WHATSAPP', 'RECORDACIONES 3 DIAS', 'WHATSAPP'], 'tráfico de sus 3 colas (sin AREA PATOLOGIA), sin filtro de agente');
  const txt = JSON.stringify(['tipificaciones', 'trafico_whatsapp', 'whatsapp_tiempos'].map((t) => db.prepare('SELECT * FROM ' + t + ' WHERE campana = ?').all(AU)));
  for (const x of [TEL, CLIENTE, NOTA, 'x@inventado.test']) assert.ok(!txt.includes(x), 'sin datos sensibles: ' + x);
  assert.equal(noviembreReal(), NOVIEMBRE, 'noviembre de la Aurora real, igual');
});

test('«Ejecutar ahora» ENCENDIDO: noviembre (mes, tanda, módulo o «todos») no consulta nada; sin mes, del 01/12 a ayer (6 consultas); flujo_hora no; nunca skill_7', async () => {
  const f = wolkvoxFalso();
  const base = {
    db, env: ENC, fetchImpl: f.fetch, logEvent: () => {}, dormir: async () => {}, destino: D.DESTINOS.aurora_real, ahora: new Date('2026-12-04T15:00:00Z'),
    leerInterruptor: async (env, nombre) => nombre === 'WOLKVOX_AURORA_REAL_ACTIVO', leerValor: async () => 'flujo,cdr,whatsapp,whatsapp_nivel',
  };
  for (const extra of [{ mes: '2026-11' }, { mes: '2026-11', desde: '2026-11-16', hasta: '2026-11-30' }, { mes: '2026-11', modulo: 'cdr' }, { mes: '2026-11', modulo: 'whatsapp' }, { mes: '2026-11', modulo: 'whatsapp_nivel' }, { mes: '2026-11', modulo: 'todos' }, { mes: '2026-10', modulo: 'todos' }]) {
    await dormirUnPoco();
    const r = await auto.ejecutarAhora(Object.assign({}, base, extra));
    assert.equal(r.estado, 'omitida', JSON.stringify(extra) + ': ' + r.estado);
  }
  assert.equal((await auto.ejecutarAhora(Object.assign({}, base, { modulo: 'flujo_hora' }))).estado, 'no_permitido', 'skill_7 nunca');
  assert.equal(f.log.length, 0, 'noviembre y antes: ni una consulta');
  assert.equal(noviembreReal(), NOVIEMBRE);
  for (const modulo of [undefined, 'cdr', 'whatsapp', 'whatsapp_nivel']) {
    await dormirUnPoco();
    const r = await auto.ejecutarAhora(Object.assign({}, base, modulo ? { modulo } : {}));
    assert.equal(r.estado, 'ok', String(modulo) + ': ' + r.detalle);
  }
  assert.deepEqual(f.log.map((x) => x.api + ' ' + x.ini + '-' + x.fin), ['skill_1 20261201-20261201', 'skill_1 20261202-20261202', 'skill_1 20261203-20261203', 'cdr_1 20261201-20261203', 'chat_1 20261201-20261203', 'skill_10 20261201-20261203'], 'del 01/12 a ayer, 6 consultas');
  assert.ok(f.log.every((x) => x.op === 'AURORA') && !f.log.some((x) => x.api === 'skill_7'));
  assert.deepEqual(db.prepare("SELECT fecha FROM calidad_nivel_servicio_diario WHERE campana = ? AND fecha >= '2026-12-01' ORDER BY fecha").all(AU).map((x) => x.fecha), ['2026-12-01', '2026-12-02', '2026-12-03']);
  assert.equal(noviembreReal(), NOVIEMBRE, 'noviembre de la Aurora real, igual');
});

test('rutas y pantalla: la Aurora real guarda SU lista de agentes (la de la réplica no cambia); el panel de Wolkvox sale solo para el administrador', async () => {
  const admin = await tokenFor('admin', MASTER_PASSWORD);
  const H = { Authorization: 'Bearer ' + admin };
  const antesReplica = JSON.stringify(AG.listar(db, R));
  const r = await request(app).put('/api/wolkvox/agentes').set(H).send({ campana: AU, incluidos: [UNO], agregar: ['AGENTE INVENTADO AUR1 TRES'] });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  const l = await request(app).get('/api/wolkvox/agentes').query({ campana: AU }).set(H);
  assert.equal(l.status, 200);
  assert.equal(l.body.campana, AU);
  assert.ok(l.body.agentes.some((a) => a.nombre === 'AGENTE INVENTADO AUR1 TRES' && a.incluido));
  assert.ok(AG.incluidos(db, AU).has(AG.norm('AGENTE INVENTADO AUR1 TRES')));
  assert.equal(JSON.stringify(AG.listar(db, R)), antesReplica, 'la lista de la réplica no cambia');
  assert.equal((await request(app).get('/api/wolkvox/agentes').query({ campana: 'ORLANT' }).set(H)).status, 404, 'el ORLANT real no tiene lista');
  global.isFullAdmin = () => true; global.esClienteInterno = () => false;
  try {
    const W = require('../../public/js/wolkvox-prueba.js');
    assert.equal(W.wvPruebaVisible(AU), true);
    for (const c of ['HOSPITAL LA MARIA', 'SURA']) assert.equal(W.wvPruebaVisible(c), false, c); // el ORLANT real sí, desde el 21/12 (pendiente #2)
    global.isFullAdmin = () => false;
    assert.equal(W.wvPruebaVisible(AU), false, 'solo el administrador completo');
  } finally { delete global.isFullAdmin; delete global.esClienteInterno; }
});
