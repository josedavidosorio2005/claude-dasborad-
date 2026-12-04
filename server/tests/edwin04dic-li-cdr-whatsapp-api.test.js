'use strict';
// edwin04dic-li-cdr-whatsapp-api.test.js — Pedido de Edwin (reunión del 04/12/2026, Aurora real), con autorización escrita
// del usuario: «Gestión líneas internas» › CDR llamadas (cdr_1) y CDR WhatsApp (chat_1) desde la API, SIN consultas nuevas
// (las mismas descargas de la Tipificación). Solo entran las filas cuyo AGENT_NAME esté en la lista de líneas internas,
// guardada en la BASE (nunca en el código), sin distinguir mayúsculas ni tildes; lo demás se omite. Un registro por día; la
// pestaña recibe la suma por mes como con la carga manual. Meses con carga manual no se tocan.
// Token, servidor, líneas, agentes, tipificaciones y cifras INVENTADOS.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { db, app, request, tokenFor, MASTER_PASSWORD } = require('./helpers');
const { signToken } = require('../auth');
const auto = require('../wolkvox-auto');
const D = require('../wolkvox-destinos');
const AG = require('../wolkvox-agentes');
const LIA = require('../wolkvox-lineas-internas');

const AU = 'CLINICA AURORA';
const SRV = 'servidorfalsoli04cdr';
const ENV = { NODE_ENV: 'test', WOLKVOX_AURORA_TOKEN: 'TOKEN-FALSO-LI04-CDR-no-es-real', WOLKVOX_AURORA_SERVIDOR: SRV, WOLKVOX_AURORA_REAL_ACTIVO: '1' };
const conLista = (v) => Object.assign({}, ENV, { WOLKVOX_AURORA_REAL_MODULOS: v });
const LINEAS = ['Línea Ficticia 1', 'LINEA FICTICIA DOS', 'Línea Ficticia Tres'];
const INCONEXION = 'ASESORA INVENTADA INCONEXION LI04';
const TEL = '3000000404', CLIENTE = 'PACIENTE INVENTADO LI04', NOTA = 'COMENTARIO INVENTADO LI04';

function cuerpo(api, d) {
  if (api === 'skill_1') return { code: 200, msg: '2 records were found', data: [
    { skill_id: '4009', skill_name: 'LINEA DE ENTRADA', inbound_calls: '10', answer_calls: '9', abandon_calls: '1', asa: '12' },
    { skill_id: '50', skill_name: 'WHATSAPP', inbound_calls: '5', answer_calls: '5', abandon_calls: '0' }] };
  const cdr = (x) => Object.assign({ agent_id: '9', agent_name: INCONEXION, description_cod_act: 'CITA_FICTICIA', skill_name: 'LINEA DE ENTRADA', skill_id: '4009', telephone: TEL, customer_id: CLIENTE, comment: NOTA, type_interaction: 'inbound', date: d + ' 10:11:12', time_min: 1, time_seg: 60, cod_act: '1', hang_up: 'agent' }, x);
  if (api === 'cdr_1') return { code: 200, msg: '7 records were found', data: [
    cdr(), // asesora de Inconexión: va a la Tipificación, no a líneas internas
    cdr({ agent_name: 'LÍNEA FICTICIA 1', skill_name: 'AREA PROGRAMACION', skill_id: '4166', description_cod_act: 'CITA_FICTICIA' }),
    cdr({ agent_name: 'línea ficticia 1', skill_name: 'AREA PROGRAMACION', skill_id: '4166', description_cod_act: 'CITA_FICTICIA' }),
    cdr({ agent_name: 'linea ficticia dos', type_interaction: 'outbound_ma', skill_name: '', skill_id: '', description_cod_act: 'LLAMADA_SALIDA_FICTICIA' }),
    cdr({ agent_name: 'Línea Ficticia 10', skill_name: 'AREA PATOLOGIA', skill_id: '4169' }), // no está en la lista (nombre completo)
    cdr({ agent_name: 'LINEA FICTICIA DOS', skill_name: 'AREA PATOLOGIA', skill_id: '4169', description_cod_act: 'PRUEBA' }), // de prueba: fuera
    cdr({ agent_name: '', skill_name: 'AREA PATOLOGIA', skill_id: '4169' })] };
  const chat = (x) => Object.assign({ conn_id: 'c1', channel: 'whatsapp', date: d + ' 08:00:00', date_close: d + ' 08:30:00', customer_name: CLIENTE, customer_phone: TEL, customer_email: 'x@inventado.test', comment: NOTA, comments: NOTA, extra_field: NOTA, agent_id: '9', agent_name: INCONEXION, skill_id: '50', first_response_time: '30', cod_act: '7', description_cod_act: 'CONFIRMA_FICTICIA' }, x);
  if (api === 'chat_1') return { code: 200, msg: '4 records were found', data: [
    chat(), // Inconexión
    chat({ agent_name: 'Línea Ficticia Tres', skill_id: '4171', description_cod_act: 'REPORTE_FICTICIO' }),
    chat({ agent_name: 'LINEA FICTICIA TRES', skill_id: '4171', description_cod_act: 'REPORTE_FICTICIO', date_close: '' }), // sin cierre: el día de DATE
    chat({ agent_name: 'Otra Línea Ficticia', skill_id: '4165' })] };
  return { code: 200, msg: '0 records were found', data: [] };
}
function wolkvoxFalso() {
  const f = { log: [] };
  f.fetch = async (url) => {
    const u = new URL(url);
    const api = u.searchParams.get('api');
    const ini = u.searchParams.get('date_ini').slice(0, 8);
    f.log.push(api + ' ' + ini + '-' + u.searchParams.get('date_end').slice(0, 8));
    return { status: 200, json: () => Promise.resolve(cuerpo(api, ini.slice(0, 4) + '-' + ini.slice(4, 6) + '-' + ini.slice(6, 8))) };
  };
  return f;
}
async function tickEn(iso, env, f) {
  const p = auto.iniciar(db, { reloj: () => new Date(iso), cadaMs: 3600 * 1000, env, fetchImpl: f.fetch, logEvent: () => {}, dormir: async () => {} });
  try { await p.tick(); } finally { p.detener(); }
}
const filasLi = (t, desde, hasta) => db.prepare(`SELECT fecha, agente, skill, tipo, tipificacion, n, archivoNombre FROM ${t} WHERE campana = ? AND fecha BETWEEN ? AND ? ORDER BY fecha, agente, skill, tipificacion`).all(AU, desde, hasta);
const detalle = (patron) => db.prepare('SELECT detalle FROM wolkvox_auto_corridas WHERE franja LIKE ? ORDER BY inicio').all(patron).map((r) => r.detalle).join(' || ');
const H = async () => ({ Authorization: 'Bearer ' + (await tokenFor('admin', MASTER_PASSWORD)) });

test('tablas: la lista de líneas internas en la base y `fecha` en el CDR y el WhatsApp de líneas internas (idempotente)', () => {
  LIA.asegurarTablas(db);
  LIA.asegurarTablas(db);
  for (const t of ['aurora_li_cdr', 'aurora_li_whatsapp']) assert.ok(db.prepare('SELECT name FROM pragma_table_info(?)').all(t).some((c) => c.name === 'fecha'), t);
  assert.ok(db.prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'wolkvox_lineas_internas'").get());
  assert.deepEqual(LIA.listar(db, AU), [], 'arranca vacía: los nombres nunca vienen del código');
});

test('la lista se guarda en la base: sin repetidos (mayúsculas y tildes), con límites y mensajes claros', () => {
  assert.deepEqual(LIA.guardar(db, AU, ['Línea Ficticia 1', 'LINEA FICTICIA 1', ' Línea   Ficticia Dos '], 'Prueba LI04'), ['Línea Ficticia 1', 'Línea Ficticia Dos']);
  assert.throws(() => LIA.guardar(db, AU, ['ok', ''], 'x'), /vacío/);
  assert.throws(() => LIA.guardar(db, AU, ['x'.repeat(121)], 'x'), /120/);
  assert.throws(() => LIA.guardar(db, AU, new Array(101).fill('a').map((a, i) => a + i), 'x'), /100/);
  assert.throws(() => LIA.guardar(db, AU, 'no es lista', 'x'), /lista/);
  assert.deepEqual(LIA.listar(db, AU), ['Línea Ficticia 1', 'Línea Ficticia Dos'], 'un error no cambia la lista');
  LIA.guardar(db, AU, [], 'Prueba LI04');
  assert.deepEqual(LIA.listar(db, AU), []);
});

test('rutas del panel: solo el administrador completo y solo la Aurora real; el estado dice si hay lista', async () => {
  const h = await H();
  const put = await request(app).put('/api/wolkvox/lineas-internas').set(h).send({ campana: AU, lineas: LINEAS });
  assert.equal(put.status, 200, JSON.stringify(put.body));
  assert.deepEqual(put.body.lineas.slice().sort(), LINEAS.slice().sort());
  const get = await request(app).get('/api/wolkvox/lineas-internas').query({ campana: AU }).set(h);
  assert.equal(get.status, 200);
  assert.deepEqual(get.body.lineas.slice().sort(), LINEAS.slice().sort());
  assert.equal((await request(app).put('/api/wolkvox/lineas-internas').set(h).send({ campana: AU, lineas: [''] })).status, 400);
  for (const c of ['ORLANT', 'CLINICA AURORA PRUEBAS API', 'HOSPITAL LA MARIA']) {
    assert.equal((await request(app).get('/api/wolkvox/lineas-internas').query({ campana: c }).set(h)).status, 404, c);
  }
  db.prepare("INSERT INTO users (nombre, user, rol, active, password_hash, perms, createdAt) VALUES ('Persona LI04', 'li04sup', 'SUPERVISOR', 1, 'x', ?, '2026-12-04')").run(JSON.stringify({ cargarDatos: true, ['campana_' + AU]: true }));
  const u = db.prepare("SELECT * FROM users WHERE user = 'li04sup'").get();
  const sup = { Authorization: 'Bearer ' + signToken({ isMasterAdmin: false, userId: u.id, rol: u.rol, tokenVersion: u.token_version }) };
  assert.equal((await request(app).get('/api/wolkvox/lineas-internas').query({ campana: AU }).set(sup)).status, 403);
  assert.equal((await request(app).put('/api/wolkvox/lineas-internas').set(sup).send({ campana: AU, lineas: ['X'] })).status, 403);
  assert.deepEqual(LIA.listar(db, AU).slice().sort(), LINEAS.slice().sort(), 'nadie más la cambia');
  const est = await request(app).get('/api/wolkvox/estado').query({ campana: AU }).set(h);
  assert.equal(est.body.lineasInternasDisponible, true);
  assert.equal((await request(app).get('/api/wolkvox/estado').query({ campana: 'ORLANT' }).set(h)).body.lineasInternasDisponible, false);
});

test('7:00 del 02/12 SIN «lineas_internas»: las mismas consultas y nada en líneas internas', async () => {
  AG.guardar(db, AU, { incluidos: [], agregar: [INCONEXION] }, 'Prueba LI04');
  const f = wolkvoxFalso();
  await tickEn('2026-12-02T12:00:00Z', conLista('flujo,cdr,whatsapp'), f);
  assert.deepEqual(f.log, ['skill_1 20261201-20261201', 'cdr_1 20261201-20261201', 'chat_1 20261201-20261201']);
  assert.deepEqual(filasLi('aurora_li_cdr', '2026-12-01', '2026-12-31'), []);
  assert.deepEqual(filasLi('aurora_li_whatsapp', '2026-12-01', '2026-12-31'), []);
  db.prepare("DELETE FROM wolkvox_auto_corridas WHERE franja LIKE '2026-12-02 07%'").run();
});

test('7:00 del 02/12 CON «lineas_internas»: solo las líneas de la lista (sin mayúsculas ni tildes), 0 consultas nuevas, sin datos sensibles', async () => {
  db.prepare("INSERT INTO aurora_li_cdr (campana, mes, agente, skill, tipo, tipificacion, n, archivoNombre, cargadoPorNombre, createdAt) VALUES (?, '2026-11', 'Línea Ficticia 1', '4166', 'entrada', 'CITA_FICTICIA', 30, 'Carga manual inventada', 'Prueba', '30/11/2026 08:00:00')").run(AU);
  const noviembre = JSON.stringify(db.prepare("SELECT * FROM aurora_li_cdr WHERE campana = ? AND mes = '2026-11'").all(AU));
  const f = wolkvoxFalso();
  await tickEn('2026-12-02T12:00:00Z', conLista('flujo,cdr,whatsapp,lineas_internas'), f);
  assert.deepEqual(f.log, ['skill_1 20261201-20261201', 'cdr_1 20261201-20261201', 'chat_1 20261201-20261201'], 'las mismas consultas: 0 nuevas');
  assert.deepEqual(filasLi('aurora_li_cdr', '2026-12-01', '2026-12-31').map((r) => [r.fecha, r.agente, r.skill, r.tipo, r.tipificacion, r.n, r.archivoNombre]), [
    ['2026-12-01', 'linea ficticia dos', 'SALIDA', 'salida', 'LLAMADA_SALIDA_FICTICIA', 1, 'API Wolkvox (cdr_1)'],
    ['2026-12-01', 'LÍNEA FICTICIA 1', '4166', 'entrada', 'CITA_FICTICIA', 1, 'API Wolkvox (cdr_1)'],
    ['2026-12-01', 'línea ficticia 1', '4166', 'entrada', 'CITA_FICTICIA', 1, 'API Wolkvox (cdr_1)'],
  ].sort((a, b) => (a[1] < b[1] ? -1 : 1)), 'la salida con skill vacía es «SALIDA»; «Línea Ficticia 10», «PRUEBA», sin agente y la asesora de Inconexión: fuera');
  assert.deepEqual(filasLi('aurora_li_whatsapp', '2026-12-01', '2026-12-31').map((r) => [r.fecha, r.agente, r.skill, r.tipo, r.tipificacion, r.n, r.archivoNombre]), [
    ['2026-12-01', 'LINEA FICTICIA TRES', '4171', 'entrada', 'REPORTE_FICTICIO', 1, 'API Wolkvox (chat_1)'],
    ['2026-12-01', 'Línea Ficticia Tres', '4171', 'entrada', 'REPORTE_FICTICIO', 1, 'API Wolkvox (chat_1)'],
  ], 'el chat sin cierre toma el día de DATE; la otra línea (no está en la lista) y la asesora de Inconexión: fuera');
  // La Tipificación de siempre no cambia: solo la asesora de Inconexión.
  assert.deepEqual(db.prepare("SELECT DISTINCT canal || ' ' || agente AS x FROM tipificaciones WHERE campana = ? AND fecha = '2026-12-01' ORDER BY x").all(AU).map((r) => r.x), ['LLAMADAS ' + INCONEXION, 'WHATSAPP ' + INCONEXION]);
  // Sin datos sensibles en las tablas de líneas internas.
  const txt = JSON.stringify(['aurora_li_cdr', 'aurora_li_whatsapp'].map((t) => db.prepare('SELECT * FROM ' + t + ' WHERE campana = ?').all(AU)));
  for (const x of [TEL, CLIENTE, NOTA, 'x@inventado.test']) assert.ok(!txt.includes(x), 'sin ' + x);
  assert.equal(JSON.stringify(db.prepare("SELECT * FROM aurora_li_cdr WHERE campana = ? AND mes = '2026-11'").all(AU)), noviembre, 'noviembre (manual): igual');
  assert.ok(db.prepare("SELECT COUNT(*) n FROM cargas_versiones WHERE tabla = 'aurora_li_cdr' AND campana = ?").get(AU).n >= 0);
  const det = detalle('2026-12-02 07%aurora real%');
  assert.match(det, /líneas internas \(CDR llamadas\): 3 registros de 3 líneas en 3 filas, reemplazó 0, con respaldo; 3 de otros agentes omitidas, 1 de prueba fuera/);
  assert.match(det, /líneas internas \(CDR WhatsApp\): 2 registros de 3 líneas en 2 filas, reemplazó 0, con respaldo; 2 de otros agentes omitidas/);
});

test('la pestaña recibe la suma por mes (como la carga manual) y otra corrida del mismo día reemplaza, no suma', async () => {
  const h = await H();
  const f = wolkvoxFalso();
  db.prepare("DELETE FROM wolkvox_auto_corridas WHERE franja LIKE '2026-12-02 07%'").run();
  await tickEn('2026-12-02T12:00:00Z', conLista('cdr,lineas_internas'), f); // el mismo 01/12 otra vez
  assert.equal(filasLi('aurora_li_cdr', '2026-12-01', '2026-12-01').reduce((a, r) => a + r.n, 0), 3, 'reemplazó el día: no duplicó');
  db.prepare("DELETE FROM wolkvox_auto_corridas WHERE franja LIKE '2026-12-03 07%'").run();
  await tickEn('2026-12-03T12:00:00Z', conLista('cdr,lineas_internas'), wolkvoxFalso()); // el 02/12
  const r = await request(app).get('/api/calidad/aurora-li-cdr/datos').query({ campana: AU }).set(h);
  assert.equal(r.status, 200);
  const dic = r.body.filas.filter((x) => x.mes === '2026-12');
  assert.ok(dic.every((x) => !('fecha' in x)), 'la misma forma de siempre');
  const prog = dic.filter((x) => x.agente === 'LÍNEA FICTICIA 1');
  assert.deepEqual(prog.map((x) => [x.skill, x.tipificacion, x.n]), [['4166', 'CITA_FICTICIA', 2]], 'dos días sumados en una fila del mes');
  const nov = r.body.filas.filter((x) => x.mes === '2026-11');
  assert.deepEqual(nov.map((x) => [x.agente, x.n]), [['Línea Ficticia 1', 30]]);
});

test('un mes con carga MANUAL no se toca (sumar días la duplicaría); con la lista vacía tampoco se escribe', async () => {
  db.prepare("INSERT INTO aurora_li_whatsapp (campana, mes, agente, skill, tipo, tipificacion, n, archivoNombre, cargadoPorNombre, createdAt) VALUES (?, '2026-12', 'Línea Ficticia Tres', '4171', 'entrada', 'MANUAL_FICTICIA', 5, 'Carga manual inventada', 'Prueba', '03/12/2026 08:00:00')").run(AU);
  const antes = JSON.stringify(db.prepare("SELECT * FROM aurora_li_whatsapp WHERE campana = ? ORDER BY id").all(AU));
  db.prepare("DELETE FROM wolkvox_auto_corridas WHERE franja LIKE '2026-12-04 07%'").run();
  await tickEn('2026-12-04T12:00:00Z', conLista('whatsapp,lineas_internas'), wolkvoxFalso()); // el 03/12
  assert.equal(JSON.stringify(db.prepare("SELECT * FROM aurora_li_whatsapp WHERE campana = ? ORDER BY id").all(AU)), antes, 'diciembre tiene carga manual: no se toca');
  assert.match(detalle('2026-12-04 07%aurora real%'), /2026-12 tiene carga manual: no se toca/);
  // Lista vacía: no escribe y lo dice.
  LIA.guardar(db, AU, [], 'Prueba LI04');
  const cdrAntes = JSON.stringify(filasLi('aurora_li_cdr', '2026-12-01', '2026-12-31'));
  db.prepare("DELETE FROM wolkvox_auto_corridas WHERE franja LIKE '2026-12-05 07%'").run();
  await tickEn('2026-12-05T12:00:00Z', conLista('cdr,lineas_internas'), wolkvoxFalso()); // el 04/12
  assert.equal(JSON.stringify(filasLi('aurora_li_cdr', '2026-12-01', '2026-12-31')), cdrAntes);
  assert.match(detalle('2026-12-05 07%aurora real%'), /la lista de líneas internas está vacía/);
  LIA.guardar(db, AU, LINEAS, 'Prueba LI04');
});

test('«Ejecutar ahora» (01/12 a ayer) con «lineas_internas»: cada día en su fila, con las mismas consultas', async () => {
  db.prepare("DELETE FROM aurora_li_cdr WHERE campana = ? AND mes = '2026-12'").run(AU);
  const f = wolkvoxFalso();
  const r = await auto.ejecutarAhora({
    db, env: ENV, fetchImpl: f.fetch, logEvent: () => {}, dormir: async () => {}, destino: D.DESTINOS.aurora_real, ahora: new Date('2026-12-04T15:00:00Z'),
    leerInterruptor: async (env, nombre) => nombre === 'WOLKVOX_AURORA_REAL_ACTIVO', leerValor: async () => 'cdr,lineas_internas', modulo: 'cdr',
  });
  assert.equal(r.estado, 'ok', r.detalle);
  assert.deepEqual(f.log, ['cdr_1 20261201-20261203'], 'una sola consulta (tramo de 7 días), como siempre');
  assert.deepEqual([...new Set(filasLi('aurora_li_cdr', '2026-12-01', '2026-12-31').map((x) => x.fecha))], ['2026-12-01'],
    'el Wolkvox falso pone todas las llamadas en el primer día del tramo: solo ese día tiene filas');
});
