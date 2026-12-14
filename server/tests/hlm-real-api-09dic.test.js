'use strict';
// HLM real por API (pedido escrito del usuario, 09/12/2026; plan: docs/plan-hlm-real-api.md): Hospital La María con la
// API de Wolkvox, como la Aurora real, una sede por destino (4032 = Castilla, 4316 = Sede 33). APAGADA mientras no
// exista WOLKVOX_HLM_REAL_ACTIVO=1 (lo crea el usuario en SSM). Nunca skill_7. Token, servidor y datos INVENTADOS.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { db, app, request, tokenFor, MASTER_PASSWORD } = require('./helpers');
const auto = require('../wolkvox-auto');
const D = require('../wolkvox-destinos');
const H = require('../wolkvox-hlm');
const wv = require('../wolkvox');

const CAS = 'HOSPITAL LA MARIA - CASTILLA';
const S33 = 'HOSPITAL LA MARIA - SEDE 33';
const SRV = 'servidorfalsohlm09dic';
const ENV = { NODE_ENV: 'test', WOLKVOX_HLM_TOKEN: 'TOKEN-FALSO-HLM-no-es-real', WOLKVOX_HLM_SERVIDOR: SRV };
const ENC = Object.assign({}, ENV, { WOLKVOX_HLM_REAL_ACTIVO: '1', WOLKVOX_HLM_REAL_MODULOS: 'flujo,cdr,whatsapp,whatsapp_nivel,flujo_hora,encuesta,no_conectadas,abandonadas,ocupacion' });
const UNO = 'AGENTE INVENTADO HLM UNO', DOS = 'AGENTE INVENTADO HLM DOS';
const TEL = '3000000099', CLIENTE = 'PACIENTE INVENTADO HLM', NOTA = 'COMENTARIO INVENTADO HLM';
const N_CAS = 'LINEA CASTILLA INVENTADA', N_S33 = 'LINEA SEDE 33 INVENTADA';

test('destinos: una por sede, operación HLM, interruptor y lista propios, desde diciembre, nunca skill_7', () => {
  const c = D.DESTINOS.hlm_castilla, s = D.DESTINOS.hlm_sede33;
  assert.equal(c.campana, CAS);
  assert.equal(s.campana, S33);
  for (const d of [c, s]) {
    assert.equal(d.interna, false);
    assert.equal(d.operacion, 'HLM');
    assert.equal(d.interruptor, 'WOLKVOX_HLM_REAL_ACTIVO');
    assert.equal(d.modulos, 'WOLKVOX_HLM_REAL_MODULOS');
    assert.equal(d.desdeMes, '2026-12');
    assert.deepEqual([...d.horasProgramadas], [7]);
    assert.equal(d.diaAnterior && d.porDia && d.pararEn403 && d.ejecutarAhora && d.saltarDiaValidate, true);
    assert.equal(d.esperaEntreConsultasMs, 5000);
    for (const m of ['flujo', 'cdr', 'whatsapp', 'whatsapp_nivel']) assert.equal(D.moduloPermitido(d, m), true, m);
    for (const m of ['flujo_hora', 'encuesta', 'no_conectadas', 'abandonadas', 'ocupacion', 'ocupacion_whatsapp']) assert.equal(D.moduloPermitido(d, m), false, m);
    assert.ok(!d.flujoHoraSoloAht && !d.skill7PorDia, 'nada de skill_7');
    assert.equal(d.sufijo403, ' hlm real ', 'un 403 en una sede para las dos');
    assert.ok(d.sufijoFranja.includes(d.sufijo403.trimEnd()));
    assert.deepEqual(D.recortarPlan(d, [{ mes: '2026-11' }, { mes: '2026-12' }]).map((m) => m.mes), ['2026-12']);
  }
  assert.deepEqual([...c.sedeHlm.codigosLlamadas], ['4032']);
  assert.deepEqual([...s.sedeHlm.codigosLlamadas], ['4316']);
  assert.deepEqual([...c.sedeHlm.codigosWhatsapp], [], 'colas de WhatsApp vacías hasta que Edwin las diga');
  assert.deepEqual([...s.sedeHlm.codigosWhatsapp], []);
  assert.equal(D.destinoAuto(CAS), c);
  assert.equal(D.destinoAuto(S33), s);
  assert.equal(D.destinoAuto('HOSPITAL LA MARIA'), null, 'el padre («Sin sede») no tiene API');
  assert.equal(wv.operacionDeCampana(CAS), 'HLM');
  assert.equal(wv.operacionDeCampana(S33), 'HLM');
  assert.equal(wv.operacionDeCampana('HOSPITAL LA MARIA'), null);
  assert.equal(D.campanaLista(db, c), true, 'la sede existe y no es interna');
  assert.equal(D.campanaLista(db, s), true);
});

test('programador: HLM va a las 7:00, después del ORLANT real y de la Aurora real, Castilla y luego Sede 33', () => {
  const src = fs.readFileSync(path.join(__dirname, '..', 'wolkvox-auto.js'), 'utf8');
  const a = src.indexOf("correrReplicaInterna('aurora_real'");
  const b = src.indexOf("correrReplicaInterna('hlm_castilla'");
  const c = src.indexOf("correrReplicaInterna('hlm_sede33'");
  assert.ok(a > 0 && b > a && c > b);
  // B1 (14/12/2026): cada destino va en su propio try (paso); el reloj y el orden no cambian.
  assert.match(src, /if \(corrOrl\) await paso\('hlm_sede33', \(\) => correrReplicaInterna\('hlm_sede33', \{ db, env, ahora, reloj, franja: f2, deps, leer \}\)\);/);
});

const VACIO = { code: 200, msg: '0 records were found', data: [] };
function cuerpoFalso(api, d, f) {
  if (f.falla403 && api === 'skill_1') return { status: 403, cuerpo: { code: 403, msg: 'forbidden' } };
  if (api === 'skill_1') return { status: 200, cuerpo: { code: 200, msg: '4 records were found', data: [
    { skill_id: '4032', skill_name: N_CAS, inbound_calls: '10', answer_calls: '9', abandon_calls: '1', asa: '12.6' },
    { skill_id: '4316', skill_name: N_S33, inbound_calls: '20', answer_calls: '18', abandon_calls: '2', asa: '7.2' },
    { skill_id: '999', skill_name: 'OTRA SKILL INVENTADA', inbound_calls: '5', answer_calls: '5', abandon_calls: '0' },
    { skill_id: '77', skill_name: 'WHATSAPP HLM INVENTADO', inbound_calls: '4', answer_calls: '4', abandon_calls: '0' }] } };
  const cdr = (x) => Object.assign({ agent_id: '1', agent_name: UNO, description_cod_act: 'CITA INVENTADA', skill_name: N_CAS, skill_id: '4032', telephone: TEL, customer_id: CLIENTE, comment: NOTA, type_interaction: 'inbound', date: d + ' 10:11:12', time_min: 1, time_seg: 60, cod_act: '1', hang_up: 'agent' }, x);
  if (api === 'cdr_1') return { status: 200, cuerpo: { code: 200, msg: '5 records were found', data: [
    cdr(),
    cdr({ agent_name: DOS, skill_name: N_S33, skill_id: undefined, time_seg: 120 }), // sin skill_id: entra por el nombre que anotó el Flujo
    cdr({ type_interaction: 'outbound_ma', skill_name: '', skill_id: '', date: d + ' 09:00:00', description_cod_act: 'SALIDA INVENTADA' }),
    cdr({ skill_name: 'OTRA SKILL INVENTADA', skill_id: '999' }),
    cdr({ agent_name: DOS, skill_name: N_S33, skill_id: '4316', time_seg: 30 })] } };
  return { status: 200, cuerpo: VACIO };
}
function wolkvoxFalso(extra) {
  const f = Object.assign({ log: [], enVuelo: 0, maxEnVuelo: 0 }, extra || {});
  f.fetch = async (url, opts) => {
    const u = new URL(url);
    const ini = u.searchParams.get('date_ini').slice(0, 8), fin = u.searchParams.get('date_end').slice(0, 8);
    f.log.push({ host: u.hostname.split('.')[0], api: u.searchParams.get('api'), ini, fin, token: opts && opts.headers && opts.headers['wolkvox-token'] });
    f.enVuelo++; f.maxEnVuelo = Math.max(f.maxEnVuelo, f.enVuelo);
    try { await new Promise((ok) => setTimeout(ok, 2)); } finally { f.enVuelo--; }
    const r = cuerpoFalso(f.log[f.log.length - 1].api, ini.slice(0, 4) + '-' + ini.slice(4, 6) + '-' + ini.slice(6, 8), f);
    return { status: r.status, json: () => Promise.resolve(r.cuerpo) };
  };
  return f;
}
async function tickEn(iso, env, f) {
  const p = auto.iniciar(db, { reloj: () => new Date(iso), cadaMs: 3600 * 1000, env, fetchImpl: f.fetch, logEvent: () => {}, dormir: async () => {} });
  try { await p.tick(); } finally { p.detener(); }
}
const huella = (c) => ['calidad_nivel_servicio_diario', 'tipificaciones', 'trafico_whatsapp', 'whatsapp_tiempos']
  .map((t) => t + ':' + db.prepare('SELECT COUNT(*) n FROM ' + t + ' WHERE campana = ?').get(c).n).join(' ');

test('APAGADA (sin WOLKVOX_HLM_REAL_ACTIVO, con 0 o con otro valor): ni una consulta y las sedes no cambian', async () => {
  const antes = huella(CAS) + huella(S33);
  for (const v of [undefined, '0', 'true']) {
    const f = wolkvoxFalso();
    const env = Object.assign({}, ENV, v === undefined ? {} : { WOLKVOX_HLM_REAL_ACTIVO: v }, { WOLKVOX_HLM_REAL_MODULOS: 'flujo,cdr' });
    await tickEn('2026-12-05T12:01:00Z', env, f);
    assert.equal(f.log.length, 0, String(v));
    db.prepare("DELETE FROM wolkvox_auto_corridas WHERE franja LIKE '2026-12-05%'").run();
  }
  assert.equal(huella(CAS) + huella(S33), antes);
});

let NOVIEMBRE = null;
function noviembre() {
  return JSON.stringify([CAS, S33].map((c) => [
    db.prepare("SELECT fecha, skillName, totalLlamadas, contestadas, archivoNombre FROM calidad_nivel_servicio_diario WHERE campana = ? AND fecha < '2026-12-01' ORDER BY fecha, skillName").all(c),
    db.prepare("SELECT agente, fecha, tipificacion FROM tipificaciones WHERE campana = ? AND fecha < '2026-12-01' ORDER BY id").all(c),
  ]));
}

test('ENCENDIDA: a las 7:00 del 01/12 el día anterior es noviembre y HLM no consulta nada', async () => {
  db.prepare("INSERT INTO calidad_nivel_servicio_diario (campana, fecha, skillName, totalLlamadas, contestadas, archivoNombre, createdAt) VALUES (?, '2026-11-30', ?, 4, 4, 'Carga manual HLM', 'x')").run(CAS, N_CAS);
  db.prepare("INSERT INTO tipificaciones (campana, canal, agente, fecha, hora, tipificacion, skill, archivoNombre, cargadoPorNombre, createdAt) VALUES (?, 'LLAMADAS', ?, '2026-11-30', '10:00:00', 'SALIDA MANUAL INVENTADA', '-', 'Carga manual HLM', 'Prueba HLM', 'x')").run(S33, DOS);
  NOVIEMBRE = noviembre();
  const f = wolkvoxFalso();
  await tickEn('2026-12-01T12:00:00Z', ENC, f);
  assert.equal(f.log.length, 0, JSON.stringify(f.log));
  assert.equal(noviembre(), NOVIEMBRE);
});

test('ENCENDIDA: a las 7:00 del 02/12, Castilla y después Sede 33, cada una con SU skill; sin WhatsApp; una consulta a la vez; nunca skill_7', async () => {
  // Una fila manual de otra skill en la sede: la API no la toca.
  db.prepare("INSERT INTO calidad_nivel_servicio_diario (campana, fecha, skillName, totalLlamadas, contestadas, archivoNombre, createdAt) VALUES (?, '2026-12-01', 'LINEA MANUAL INVENTADA', 3, 3, 'Carga manual HLM', 'x')").run(CAS);
  const f = wolkvoxFalso();
  await tickEn('2026-12-02T12:00:00Z', ENC, f);
  assert.deepEqual(f.log.map((x) => x.api + ' ' + x.ini + '-' + x.fin), ['skill_1 20261201-20261201', 'cdr_1 20261201-20261201', 'skill_1 20261201-20261201', 'cdr_1 20261201-20261201'],
    'Castilla (Flujo y CDR) y después Sede 33; whatsapp y whatsapp_nivel no consultan sin colas');
  assert.ok(f.log.every((x) => x.host === SRV && x.token === ENV.WOLKVOX_HLM_TOKEN), 'con el token y el servidor de HLM');
  assert.equal(f.maxEnVuelo, 1);
  assert.ok(!f.log.some((x) => x.api === 'skill_7'));
  const flujo = (c) => db.prepare("SELECT skillName, totalLlamadas t, contestadas c, waitTimeSegundos w FROM calidad_nivel_servicio_diario WHERE campana = ? AND fecha = '2026-12-01' ORDER BY skillName").all(c).map((x) => [x.skillName, x.t, x.c, x.w]);
  assert.deepEqual(flujo(CAS), [[N_CAS, 10, 9, 12], ['LINEA MANUAL INVENTADA', 3, 3, null]], 'Castilla: solo 4032 (espera = ASA truncado); la fila manual sigue');
  assert.deepEqual(flujo(S33), [[N_S33, 20, 18, 7]], 'Sede 33: solo 4316');
  const tip = (c) => db.prepare("SELECT agente, skill FROM tipificaciones WHERE campana = ? AND canal = 'LLAMADAS' AND fecha >= '2026-12-01' ORDER BY agente, skill").all(c).map((x) => x.agente + '|' + x.skill);
  assert.deepEqual(tip(CAS), [UNO + '|' + N_CAS], 'Castilla: solo la entrada de su skill (ni salida ni otra skill)');
  assert.deepEqual(tip(S33), [DOS + '|' + N_S33, DOS + '|' + N_S33], 'Sede 33: sus dos llamadas (una sin skill_id, por el nombre)');
  for (const c of [CAS, S33]) {
    assert.equal(db.prepare("SELECT COUNT(*) n FROM trafico_whatsapp WHERE campana = ? AND fechaInicio >= '2026-12-01'").get(c).n, 0, 'sin colas de WhatsApp: nada');
    assert.equal(db.prepare("SELECT COUNT(*) n FROM whatsapp_tiempos WHERE campana = ? AND fecha >= '2026-12-01'").get(c).n, 0);
  }
  const txt = JSON.stringify([CAS, S33].map((c) => db.prepare('SELECT * FROM tipificaciones WHERE campana = ?').all(c)));
  for (const x of [TEL, CLIENTE, NOTA]) assert.ok(!txt.includes(x), 'sin datos sensibles: ' + x);
  assert.equal(noviembre(), NOVIEMBRE, 'noviembre, igual');
  assert.equal(huella('HOSPITAL LA MARIA'), 'calidad_nivel_servicio_diario:0 tipificaciones:0 trafico_whatsapp:0 whatsapp_tiempos:0', 'el padre («Sin sede») no recibe nada');
  const det = db.prepare("SELECT detalle FROM wolkvox_auto_corridas WHERE franja LIKE '2026-12-02 07 hlm real castilla%' AND franja LIKE '%whatsapp'").get();
  assert.match(det.detalle, /sin colas de WhatsApp definidas para la sede \(pendiente de Edwin\), no se consultó · 0 consultas/);
});

test('un 403 en Castilla para también la Sede 33 ese día (mismo token)', async () => {
  const f = wolkvoxFalso({ falla403: true });
  await tickEn('2026-12-03T12:00:00Z', ENC, f);
  assert.deepEqual(f.log.map((x) => x.api), ['skill_1'], 'una sola consulta: Castilla dio 403 y la Sede 33 no consulta');
  const base = { db, env: ENC, fetchImpl: f.fetch, logEvent: () => {}, dormir: async () => {}, destino: D.DESTINOS.hlm_sede33, ahora: new Date('2026-12-03T15:00:00Z'), leerInterruptor: async () => true, leerValor: async () => 'flujo,cdr' };
  assert.equal((await auto.ejecutarAhora(base)).estado, 'bloqueada_403', '«Ejecutar ahora» de la otra sede tampoco insiste');
  assert.equal(f.log.length, 1);
});

test('«Ejecutar ahora»: noviembre no consulta; flujo_hora no; WhatsApp sin colas no consulta; diciembre hasta ayer sí', async () => {
  const f = wolkvoxFalso();
  const base = { db, env: ENC, fetchImpl: f.fetch, logEvent: () => {}, dormir: async () => {}, destino: D.DESTINOS.hlm_castilla, ahora: new Date('2026-12-04T15:00:00Z'), leerInterruptor: async (env, n) => n === 'WOLKVOX_HLM_REAL_ACTIVO', leerValor: async () => 'flujo,cdr,whatsapp,whatsapp_nivel' };
  const pausa = () => new Promise((ok) => setTimeout(ok, 3));
  for (const extra of [{ mes: '2026-11' }, { mes: '2026-11', modulo: 'cdr' }, { mes: '2026-11', modulo: 'todos' }]) {
    await pausa();
    assert.equal((await auto.ejecutarAhora(Object.assign({}, base, extra))).estado, 'omitida', JSON.stringify(extra));
  }
  assert.equal((await auto.ejecutarAhora(Object.assign({}, base, { modulo: 'flujo_hora' }))).estado, 'no_permitido');
  for (const modulo of ['whatsapp', 'whatsapp_nivel']) {
    await pausa();
    const r = await auto.ejecutarAhora(Object.assign({}, base, { modulo }));
    assert.equal(r.consultas, 0, modulo);
    assert.match(r.detalle, /pendiente de Edwin/);
  }
  assert.equal(f.log.length, 0);
  await pausa();
  const r = await auto.ejecutarAhora(base);
  assert.equal(r.estado, 'ok', r.detalle);
  assert.deepEqual(f.log.map((x) => x.api + ' ' + x.ini), ['skill_1 20261201', 'skill_1 20261202', 'skill_1 20261203']);
  assert.equal(noviembre(), NOVIEMBRE);
});

test('wolkvox-hlm: la sede por skill_id (o por el nombre que anotó el Flujo); la salida y el id 0 nunca', () => {
  const dest = { operacion: 'HLM', sedeHlm: { codigosLlamadas: ['4032'], codigosWhatsapp: ['77'] } };
  const nombres = H.nombresSkills(db, dest, 'llamadas', ['4032 - OTRA FORMA DE NOMBRE', 'X4032 NO']);
  assert.ok(nombres.has(require('../wolkvox-agentes').norm(N_CAS)), 'del mapa id → nombre de skill_1');
  assert.ok(nombres.has('4032 - OTRA FORMA DE NOMBRE'));
  assert.ok(!nombres.has('X4032 NO'));
  assert.ok(H.nombresSkills(db, dest, 'whatsapp').has('WHATSAPP HLM INVENTADO'));
  assert.equal(H.filaDeSede({ skill_id: '4032' }, ['4032'], nombres), true);
  assert.equal(H.filaDeSede({ SKILL_ID: '4316', skill_name: N_CAS }, ['4032'], nombres), false, 'el id manda sobre el nombre');
  assert.equal(H.filaDeSede({ skill_id: '0', skill_name: '' }, ['4032'], nombres), false);
  assert.equal(H.filaDeSede({ skill_name: N_CAS }, ['4032'], nombres), true);
  assert.equal(H.hayColasWhatsapp(D.DESTINOS.hlm_castilla), false);
  assert.equal(H.hayColasWhatsapp(dest), true);
});

test('rutas y pantalla: panel de Wolkvox de cada sede solo para el administrador; skill_7 rechazado en «Probar»', async () => {
  const admin = await tokenFor('admin', MASTER_PASSWORD);
  const A = { Authorization: 'Bearer ' + admin };
  for (const c of [CAS, S33]) {
    const r = await request(app).get('/api/wolkvox/estado').query({ campana: c }).set(A);
    assert.equal(r.status, 200, c);
    assert.equal(r.body.autoDisponible, true);
    assert.equal(r.body.agentesDisponible, false, 'sin lista de agentes (todos los de la skill)');
    assert.equal(r.body.auto.interruptor, 'WOLKVOX_HLM_REAL_ACTIVO');
  }
  assert.equal((await request(app).get('/api/wolkvox/estado').query({ campana: 'HOSPITAL LA MARIA' }).set(A)).status, 404, 'el padre no');
  const p = await request(app).post('/api/wolkvox/probar').set(A).send({ campana: CAS, reporte: 'skill_7', fecha: '2026-12-01' });
  assert.equal(p.status, 400);
  assert.match(p.body.error, /skill_7/);
  global.isFullAdmin = () => true; global.esClienteInterno = () => false;
  try {
    delete require.cache[require.resolve('../../public/js/wolkvox-prueba.js')];
    const W = require('../../public/js/wolkvox-prueba.js');
    assert.equal(W.wvPruebaVisible(CAS), true);
    assert.equal(W.wvPruebaVisible(S33), true);
    assert.equal(W.wvPruebaVisible('HOSPITAL LA MARIA'), false);
    global.isFullAdmin = () => false;
    assert.equal(W.wvPruebaVisible(CAS), false);
  } finally { delete global.isFullAdmin; delete global.esClienteInterno; }
});

test('CLAUDE.md y el plan dejan escrita la excepción de HLM', () => {
  const md = fs.readFileSync(path.join(__dirname, '..', '..', 'CLAUDE.md'), 'utf8');
  assert.match(md, /HLM real por API/);
  assert.match(md, /WOLKVOX_HLM_REAL_ACTIVO/);
  assert.ok(fs.existsSync(path.join(__dirname, '..', '..', 'docs', 'plan-hlm-real-api.md')));
});
