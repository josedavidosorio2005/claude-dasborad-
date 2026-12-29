'use strict';
// colas-nuevas-29dic.test.js — 29/12/2026 (pedido del usuario): el aviso de las colas y skills de Wolkvox que ningún tablero muestra
// (wolkvox-colas-nuevas.js). Wolkvox FALSO; asesoras, clientes, colas nuevas y cifras INVENTADOS.
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const bcrypt = require('bcryptjs');
const { request, app, db, cleanup, tokenFor, MASTER_PASSWORD } = require('./helpers');
after(cleanup);
const auto = require('../wolkvox-auto');
const CN = require('../wolkvox-colas-nuevas');
const D = require('../wolkvox-destinos');
auto.asegurarTablas(db);

const NUEVA = ['4990', 'COLA INVENTADA C29'], PRIV = ['CLIENTE PRIVADO C29', '3990000029', 'COMENTARIO PRIVADO C29', 'ASESORA INVENTADA C29'];
const ENV = { NODE_ENV: 'test' };
for (const [op, pre] of [['ORLANT', 'WOLKVOX_ORLANT_AUTO'], ['AURORA', 'WOLKVOX_AURORA_REAL'], ['INFONDO', 'WOLKVOX_INFONDO_REAL'], ['BIVETT', 'WOLKVOX_BIVETT_REAL']]) Object.assign(ENV, { ['WOLKVOX_' + op + '_TOKEN']: 'TOKEN-FALSO-C29-no-es-real', ['WOLKVOX_' + op + '_SERVIDOR']: 'servidorfalsoc29', [pre + '_ACTIVO']: '1', [pre + '_MODULOS']: 'flujo,cdr,whatsapp' });
const s1 = (id, n, t) => ({ skill_id: id, skill_name: n, inbound_calls: String(t), answer_calls: String(t), abandon_calls: '0', asa: '5' });
const ll = (id, n, x) => Object.assign({ skill_id: id, skill_name: n, agent_name: PRIV[3], date: '2026-12-10 09:00:00', time_min: '2', time_seg: '120', type_interaction: 'inbound', description_cod_act: 'CITA FICTICIA', cod_act: '1', telephone: PRIV[1], customer_name: PRIV[0], comments: PRIV[2] }, x);
const ch = (id, n) => ({ skill_id: id, skill_name: n, agent_name: PRIV[3], channel: 'whatsapp', date: '2026-12-10 09:00:00', date_close: '2026-12-10 09:30:00', cod_act: '1', description_cod_act: 'CITA_FICTICIA', time_on_agent: '00:10:00', first_response_time: '00:01:00', customer_name: PRIV[0], customer_phone: PRIV[1], comments: PRIV[2] });
let LLEGA = {}, pedidos = [];
const fetchFalso = async (url) => { const q = new URL(url).searchParams, api = q.get('api'); pedidos.push(api); const data = (LLEGA[api] || []).map((x) => Object.assign({}, x)); return { status: 200, json: async () => ({ code: 200, msg: data.length + ' records were found', data }) }; };
async function siete(dia) {
  const p = auto.iniciar(db, { reloj: () => new Date(dia + 'T12:00:00Z'), cadaMs: 3600e3, env: ENV, fetchImpl: fetchFalso, logEvent: () => {}, dormir: async () => {} });
  try { await p.tick(); } finally { p.detener(); }
  return db.prepare('SELECT detalle FROM wolkvox_auto_corridas WHERE franja LIKE ? ORDER BY inicio').all(dia + ' 07%').map((x) => x.detalle).join(' || ');
}
const limpiar = () => { for (const t of ['wolkvox_colas_dia', 'wolkvox_colas_nombres', 'wolkvox_auto_corridas', 'tipificaciones', 'calidad_nivel_servicio_diario', 'trafico_whatsapp', 'whatsapp_tiempos']) db.prepare('DELETE FROM ' + t).run(); };
const pend = () => CN.listar(db).pendientes, breve = (l) => l.map((c) => [c.campana, c.codigo, c.nombre, c.desde, c.cantidades]);
const guardado = () => ['calidad_nivel_servicio_diario', 'trafico_whatsapp', 'tipificaciones'].map((t) => db.prepare('SELECT * FROM ' + t + ' ORDER BY id').all().map((r) => { const x = Object.assign({}, r); delete x.id; delete x.createdAt; return x; }));

test('la corrida de las 7:00 anota código, nombre, día y cantidad de lo que ningún tablero muestra, y nada más', async () => {
  CN.asegurarTablas(db); limpiar();
  LLEGA = {
    skill_1: [s1('4308', 'CALL INBOUND ORLANT 3P', 9), s1('4306', 'WHATSAPP ORLANT 3P', 7), s1(NUEVA[0], NUEVA[1], 12), s1('4991', 'SKILL SIN LLAMADAS C29', 0)],
    cdr_1: [ll('4308', 'CALL INBOUND ORLANT 3P'), ll('', '', { type_interaction: 'outbound_ma' }), ll('4992', 'LINEA NUEVA C29')],
    chat_1: [ch('4306', 'WHATSAPP 3P'), ch('0', ''), ch(NUEVA[0], NUEVA[1]), ch(NUEVA[0], NUEVA[1])],
  };
  pedidos = [];
  const detalle = await siete('2026-12-11');
  const orlant = pend().filter((c) => c.campana === 'ORLANT');
  assert.deepEqual(breve(orlant), [['ORLANT', '4990', NUEVA[1], '2026-12-10', { recibidos: 12, chats: 2 }], ['ORLANT', '4992', 'LINEA NUEVA C29', '2026-12-10', { llamadas: 1 }]]);
  assert.match(detalle, /cola nueva sin tablero: 4990 COLA INVENTADA C29 \(12 recibidos\) \(se revisa en Cargar datos\)/, 'el Historial dice cuál es');
  assert.equal(detalle.split('cola nueva sin tablero: 4990').length - 1 <= 2, true, 'una vez por campaña, no por reporte');
  const todo = JSON.stringify(['wolkvox_colas_dia', 'wolkvox_colas_nombres'].map((t) => db.prepare('SELECT * FROM ' + t).all()));
  for (const x of PRIV) assert.ok(!todo.includes(x), 'no se guarda: ' + x);
});

test('las cifras y las consultas son las mismas con el aviso y sin él, aunque el aviso falle', async () => {
  const con = guardado(), consultas = pedidos.slice(), original = CN.anotar;
  for (const roto of [() => null, null]) {
    limpiar(); pedidos = [];
    const error = console.error; console.error = () => {};
    if (roto) CN.anotar = roto; else db.exec('ALTER TABLE wolkvox_colas_dia RENAME TO colas_rota; CREATE VIEW wolkvox_colas_dia AS SELECT 1 AS x');
    try { await siete('2026-12-11'); } finally { CN.anotar = original; console.error = error; if (!roto) db.exec('DROP VIEW wolkvox_colas_dia; ALTER TABLE colas_rota RENAME TO wolkvox_colas_dia'); }
    assert.ok(con[0].length && con[2].length);
    assert.deepEqual(guardado(), con);
    assert.deepEqual(pedidos, consultas, 'ninguna consulta de más');
  }
});

test('repetir un día no suma dos veces, y otro día suma y conserva el primero', () => {
  limpiar();
  const f = (dia, n) => [{ codigo: '4990', nombre: NUEVA[1], dia, n }];
  assert.equal(CN.guardar(db, 'ORLANT', 'chat_1', f('2026-12-10', 5), ['2026-12-10']).length, 1, 'es nueva');
  assert.equal(CN.guardar(db, 'ORLANT', 'chat_1', f('2026-12-10', 6), ['2026-12-10']).length, 0, 'ya no');
  CN.guardar(db, 'ORLANT', 'chat_1', f('2026-12-12', 4), ['2026-12-11', '2026-12-12']);
  assert.deepEqual(pend().map((c) => [c.desde, c.hasta, c.cantidades]), [['2026-12-10', '2026-12-12', { chats: 10 }]]);
});

test('cada campaña: lo que su tablero muestra no avisa; lo demás sí. Las réplicas y Hospital La María, nunca', () => {
  limpiar();
  db.prepare("INSERT OR IGNORE INTO trafico_skill_mapeo (skillName, campana, createdAt, updatedAt) VALUES ('SKILL MOB C29', 'MOBILIZE', 'x', 'x')").run();
  const no = { ORLANT: ['CALL INBOUND ORLANT GENERAL', 'REGIMEN ESPECIALES', 'CONFIRMACIONES', 'WHATSAPP NUEVA C29'], AURORA: ['Línea de entrada', 'WHATSAPP', 'Recordaciones 3 Días', 'AREA INVENTADA C29'], MOBILIZE: ['SKILL MOB C29'] };
  for (const op in no) { CN.guardar(db, op, 'skill_1', no[op].map((nombre, i) => ({ codigo: '70' + i, nombre, dia: '2026-12-10', n: 3 })), ['2026-12-10']); }
  CN.guardar(db, 'INFONDO', 'skill_1', [{ codigo: '4157', nombre: 'LINEA DE ENTRADA', dia: '2026-12-10', n: 3 }], ['2026-12-10']);
  assert.deepEqual(pend(), []);
  for (const op of Object.keys(CN.CAMPANAS)) CN.guardar(db, op, 'skill_1', [{ codigo: '900', nombre: 'OTRA C29', dia: '2026-12-10', n: 3 }], ['2026-12-10']);
  assert.deepEqual(pend().map((c) => c.campana), ['CLINICA AURORA', 'CLINICA BIVETT', 'INFONDO', 'MOBILIZE', 'ORLANT']);
  const n = () => db.prepare('SELECT COUNT(*) n FROM wolkvox_colas_dia').get().n, antes = n();
  for (const d of ['orlant_replica', 'aurora_replica', 'hlm_castilla', 'hlm_sede33', 'molano_real']) assert.equal(CN.anotar(db, D.DESTINOS[d], 'skill_1', () => [{ codigo: '901', nombre: 'X', dia: '2026-12-10', n: 1 }], ['2026-12-10']), null, d);
  assert.equal(n(), antes);
});

test('el día que un tablero la muestra, el aviso desaparece solo; y un código con otro nombre vuelve a avisar y dice cómo se llamaba', () => {
  limpiar();
  CN.guardar(db, 'MOBILIZE', 'skill_1', [{ codigo: '55', nombre: 'SKILL NUEVA C29', dia: '2026-12-10', n: 3 }], ['2026-12-10']);
  assert.equal(pend().length, 1);
  db.prepare("INSERT INTO trafico_skill_mapeo (skillName, campana, createdAt, updatedAt) VALUES ('SKILL NUEVA C29', 'MOBILIZE', 'x', 'x')").run();
  assert.deepEqual(pend(), []);
  CN.guardar(db, 'ORLANT', 'chat_1', [{ codigo: '4346', nombre: 'WHATSAPP VESTIBULAR', dia: '2026-12-09', n: 2 }], ['2026-12-09']);
  assert.deepEqual(pend(), [], 'con su nombre, sale en el tablero');
  CN.guardar(db, 'ORLANT', 'chat_1', [{ codigo: '4346', nombre: 'LIBRE', dia: '2026-12-10', n: 2 }], ['2026-12-10']);
  assert.deepEqual(pend().map((c) => [c.nombre, c.tambien]), [['LIBRE', ['WHATSAPP VESTIBULAR']]]);
  CN.marcar(db, { campana: 'ORLANT', codigo: '4346', nombre: 'LIBRE', revisada: true, quien: 'X' });
  CN.guardar(db, 'ORLANT', 'chat_1', [{ codigo: '4346', nombre: 'OTRA VEZ C29', dia: '2026-12-11', n: 2 }], ['2026-12-11']);
  assert.deepEqual(pend().map((c) => c.nombre), ['OTRA VEZ C29'], 'revisar «LIBRE» no revisa el nombre nuevo');
  db.prepare("DELETE FROM wolkvox_colas_revisadas WHERE clave = 'LIBRE'").run();
});

test('la migración: lo ya decidido entra revisado y lo guardado sin tablero entra con su primer día; no cambia las bases', () => {
  limpiar();
  const T = db.prepare("INSERT INTO tipificaciones (campana, canal, agente, fecha, hora, tipificacion, skill, skillId, tipoInteraccion, createdAt) VALUES (?,?,'ASESORA INVENTADA C29',?,'09:00:00','CITA',?,?,?,'x')");
  for (const d of ['2026-12-23', '2026-12-28', '2026-12-28']) T.run('ORLANT', 'WHATSAPP', d, 'PACIENTES PARTICULARES', '4324', null);
  T.run('ORLANT', 'WHATSAPP', '2026-07-01', 'LIBRE', '4345', null); T.run('ORLANT', 'WHATSAPP', '2026-08-01', 'WHATSAPP TINNITUS', '4345', null);
  T.run('ORLANT', 'WHATSAPP', '2026-12-01', 'WHATSAPP DE SALIDA', '0', 'outbound_ma'); T.run('ORLANT', 'LLAMADAS', '2026-12-01', 'LLAMADAS DE SALIDA', '4309', 'outbound_ma');
  T.run('ORLANT', 'WHATSAPP', '2026-10-30', 'CANCELACIONES Y REPROGRAMACION', '4070', null); T.run('ORLANT', 'WHATSAPP', '2026-09-09', 'CALL INBOUND ORLANT 3P', '4308', null);
  T.run('CLINICA AURORA', 'WHATSAPP', '2026-10-09', 'Skill 4166', '4166', 'inbound'); T.run('CLINICA AURORA', 'WHATSAPP', '2026-10-09', 'Skill 4062', '4062', 'inbound');
  const F = db.prepare("INSERT INTO calidad_nivel_servicio_diario (campana, fecha, skillName, totalLlamadas, contestadas, createdAt) VALUES ('ORLANT',?,?,?,1,'x')");
  F.run('2026-08-02', 'CONFIRMACIONES', 40); F.run('2026-08-03', 'CANCELACIONES Y REPROGRAMACION', 30); F.run('2026-08-03', 'CALL INBOUND ORLANT 3P', 99);
  const antes = guardado();
  CN.importarGuardado(db); CN.importarGuardado(db); // repetirla da lo mismo
  assert.deepEqual(guardado(), antes);
  const r = CN.listar(db);
  assert.deepEqual(breve(r.pendientes), [['ORLANT', '4324', 'PACIENTES PARTICULARES', '2026-12-23', { chats: 3 }], ['ORLANT', '4345', 'LIBRE', '2026-07-01', { chats: 1 }]]);
  assert.deepEqual(r.pendientes[1].tambien, ['WHATSAPP TINNITUS']);
  assert.deepEqual(r.revisadas.map((c) => [c.campana, c.codigo, c.nombre, c.cantidades]), [
    ['CLINICA AURORA', '4166', '', { chats: 1 }], ['CLINICA AURORA', '4009', '', {}], ['CLINICA AURORA', '4041', '', {}], ['CLINICA AURORA', '4169', '', {}], ['CLINICA AURORA', '4171', '', {}],
    ['CLINICA BIVETT', '4398', 'PRUEBA', {}], ['ORLANT', '4070', 'CANCELACIONES Y REPROGRAMACION', { llamadas: 30, chats: 1 }], ['ORLANT', '', 'CONFIRMACIONES', { llamadas: 40 }], ['ORLANT', '4362', 'ATENCION TUTELAS', {}],
  ]);
  assert.ok(r.revisadas.every((c) => /decisión|prueba/i.test(c.motivo)));
  assert.equal(CN.guardar(db, 'AURORA', 'chat_1', [{ codigo: '4166', nombre: 'CON NOMBRE C29', dia: '2026-12-10', n: 1 }], ['2026-12-10']).length, 0, 'un código de Aurora ya decidido no avisa, traiga el nombre que traiga');
  assert.ok(!CN.listar(db).pendientes.some((c) => c.campana === 'CLINICA AURORA'));
});

// ── Permisos, deshacer e Historial ──
const T = {}, H = (t) => (t ? { Authorization: 'Bearer ' + t } : {});
const ver = (t) => request(app).get('/api/wolkvox/colas-nuevas').set(H(t));
const revisar = (t, b) => request(app).post('/api/wolkvox/colas-nuevas/revisar').set(H(t)).send(b);
before(async () => {
  T.admin = await tokenFor('admin', MASTER_PASSWORD);
  for (const rol of ['SUPERVISOR', 'CALIDAD', 'GERENCIA', 'AUX_ADMIN', 'SISTEMAS', 'ASESOR', 'CLIENTE']) {
    const u = 'c29' + rol.toLowerCase().replace('_', '');
    db.prepare('INSERT INTO users (nombre, user, rol, active, password_hash, perms, asesorCampana, createdAt, debe_cambiar_password) VALUES (?,?,?,1,?,?,?,?,0)').run('PRUEBA C29 ' + rol, u, rol, bcrypt.hashSync('Clave#2026x', 4), JSON.stringify({ cargarDatos: true, campana_ORLANT: true, cliente_ORLANT: true }), 'ORLANT', new Date().toISOString());
    T[rol] = await tokenFor(u, 'Clave#2026x');
  }
});

test('solo el administrador la ve y la marca; los demás reciben 403 y sin sesión, 401', async () => {
  assert.ok(Object.values(T).filter(Boolean).length === 8, Object.keys(T).join());
  const b = { campana: 'ORLANT', codigo: '4324', nombre: 'PACIENTES PARTICULARES', revisada: true };
  for (const rol of Object.keys(T).filter((x) => x !== 'admin')) { assert.equal((await ver(T[rol])).status, 403, rol); assert.equal((await revisar(T[rol], b)).status, 403, rol); }
  assert.equal((await ver()).status, 401); assert.equal((await revisar(null, b)).status, 401);
  assert.equal((await ver(T.admin)).body.pendientes.length, 2, 'nadie más la cambió');
});

test('«Ya lo revisé, no cuenta» se deshace y las dos cosas quedan en el Historial', async () => {
  const hist = () => db.prepare("SELECT actor, detalle FROM historial WHERE accion = 'WOLKVOX_COLA' ORDER BY id").all(), b = { campana: 'ORLANT', codigo: '4324', nombre: 'PACIENTES PARTICULARES' };
  const si = await revisar(T.admin, Object.assign({ revisada: true }, b));
  assert.equal(si.status, 200); assert.ok(!si.body.pendientes.some((c) => c.codigo === '4324'));
  const x = si.body.revisadas.find((c) => c.codigo === '4324'); assert.ok(x.revisadaPor && x.revisadaEn && !x.motivo);
  assert.equal((await revisar(T.admin, Object.assign({ revisada: true }, b))).status, 409, 'ya estaba');
  const no = await revisar(T.admin, Object.assign({ revisada: false }, b));
  assert.ok(no.body.pendientes.some((c) => c.codigo === '4324') && !no.body.revisadas.some((c) => c.codigo === '4324'));
  assert.deepEqual(hist().map((h) => h.detalle), ['ORLANT · cola 4324 PACIENTES PARTICULARES · revisada: no cuenta en los tableros', 'ORLANT · cola 4324 PACIENTES PARTICULARES · se deshizo la revisión: vuelve a avisar']);
  assert.ok(hist().every((h) => h.actor));
  const dec = { campana: 'CLINICA AURORA', codigo: '4166', nombre: '' }; // lo decidido antes también se deshace
  const una = (await ver(T.admin)).body.revisadas.find((c) => c.codigo === '4166'); dec.nombre = una.nombre;
  assert.ok((await revisar(T.admin, Object.assign({ revisada: false }, dec))).body.pendientes.some((c) => c.codigo === '4166'));
  for (const malo of [{}, Object.assign({}, b, { revisada: 'si' }), Object.assign({}, b, { nombre: 5, revisada: true }), Object.assign({}, b, { nombre: 'x'.repeat(300), revisada: true })]) assert.equal((await revisar(T.admin, malo)).status, 400);
  assert.equal((await revisar(T.admin, { campana: 'SURA', codigo: '1', nombre: 'X', revisada: true })).status, 409);
});

// ── La pantalla ──
test('pantalla: el título, las cantidades, los botones y lo ya revisado; sin nada, no pinta', () => {
  Object.assign(globalThis, { esc: require('../../public/js/esc.js').esc, iconoSvg: () => '', centroFechaCorta: (x) => 'F' + x });
  const U = require('../../public/js/centro-colas.js');
  assert.equal(U.ccColasCantidad({ chats: 1, recibidos: 1290 }), '1.290 recibidos · 1 chat'); assert.equal(U.ccColasCantidad({}), '—');
  const c = (x) => Object.assign({ campana: 'ORLANT', codigo: '4990', nombre: 'COLA <C29>', tambien: ['ANTES C29'], desde: '2026-12-10', hasta: '2026-12-11', cantidades: { chats: 81 } }, x);
  const d = { pendientes: [c()], revisadas: [c({ codigo: '', nombre: 'OTRA', tambien: [], motivo: 'Decisión anterior' })] };
  assert.equal(U.ccColasHtml({ pendientes: [], revisadas: [] }, {}), '');
  assert.match(U.ccColasHtml(d, {}), /1 cola de Wolkvox no sale en ningún tablero/); assert.doesNotMatch(U.ccColasHtml(d, {}), /<table/);
  const h = U.ccColasHtml(d, { abierto: true, revisadas: true });
  assert.match(h, /COLA &lt;C29&gt;/); assert.match(h, /también se ha llamado ANTES C29/); assert.match(h, /10\/12\/2026/); assert.match(h, /81 chats/);
  assert.match(h, /ccColasMarcar\(0,true\)/); assert.match(h, /ccColasMarcar\(0,false\)/); assert.match(h, /Decisión anterior/);
  assert.ok(!/ on(?:click|change|input)=/.test(h), 'sin manejadores en línea');
  assert.match(U.ccColasHtml({ pendientes: [], revisadas: d.revisadas }, {}), /Sin colas nuevas de Wolkvox por revisar/);
  assert.match(fs.readFileSync(path.join(__dirname, '../../public/index.html'), 'utf8'), /id="cc-colas" hidden/);
});
