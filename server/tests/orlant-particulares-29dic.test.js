// orlant-particulares-29dic.test.js — 29/12/2026 (Edwin, por escrito del usuario): ORLANT, la cola de WhatsApp «PACIENTES PARTICULARES» (4324) suma en 3P y
// tiene su opción «Particulares 3P»; los «LIBRE» de julio (4346 y 4345) son Vestibular y Tinnitus, y solo en julio. Wolkvox FALSO y datos INVENTADOS.
'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { request, app, db, tokenFor, MASTER_PASSWORD } = require('./helpers');
const auto = require('../wolkvox-auto');
const D = require('../wolkvox-destinos');
const C = require('../orlant-colas');
const CN = require('../wolkvox-colas-nuevas');
const L = require('../../public/js/orlant-nuevo-logic.js');
const TX = require('../../public/js/texto-formato-logic.js');
const P3 = 'WHATSAPP PARTICULARES 3P';
const ENV = { NODE_ENV: 'test', WOLKVOX_ORLANT_TOKEN: 'TOKEN-FALSO-29dic-no-es-real', WOLKVOX_ORLANT_SERVIDOR: 'servidorfalso29', WOLKVOX_ORLANT_AUTO_ACTIVO: '1', WOLKVOX_ORLANT_AUTO_MODULOS: 'flujo,cdr,whatsapp,whatsapp_nivel' };
const ok = (data) => Promise.resolve({ status: 200, json: () => Promise.resolve({ code: 200, msg: data.length + ' records were found', data }) });
const s1 = (skill, id, rec, con) => ({ skill_name: skill, skill_id: id, inbound_calls: String(rec), answer_calls: String(con), abandon_calls: String(rec - con), service_level_20seg: '80.0 %', asa: '7.0', ata: '9.0' });
function falso(falla) {
  const f = { apis: [] };
  f.fetch = (url) => {
    const u = new URL(url), api = u.searchParams.get('api'), x = u.searchParams.get('date_ini').slice(0, 8), d = x.slice(0, 4) + '-' + x.slice(4, 6) + '-' + x.slice(6, 8);
    f.apis.push(api + ' ' + d);
    if (falla && falla(api, d)) return Promise.resolve({ status: 500, json: () => Promise.resolve({}) });
    if (api === 'skill_1') return ok([s1('CALL INBOUND ORLANT 3P', '4308', 99, 90), s1('WHATSAPP ORLANT 3P', '4306', 50, 40), s1('PACIENTES PARTICULARES', '4324', 10, 8)]);
    if (api === 'skill_10') return ok([{ skill_name: 'WHATSAPP ORLANT 3P', date: d + ' 09:10:00', answer_time: '95' }, { skill_name: 'PACIENTES PARTICULARES', date: d + ' 09:12:00', answer_time: '40' }, { skill_name: 'CALL INBOUND ORLANT 3P', date: d + ' 09:30:00', answer_time: '12' }]);
    if (api === 'chat_1') return ok([{ agent_name: 'ASESORA FICTICIA', date: d + ' 08:00:00', date_close: d + ' 08:05:00', description_cod_act: 'AGENDADA_INCONEXION', skill_id: '4324', skill_name: 'PACIENTES PARTICULARES', cod_act: '1', channel: 'whatsapp' }]);
    return ok([]);
  };
  return f;
}
const limpiar = () => { for (const t of ['tipificaciones', 'trafico_whatsapp', 'whatsapp_tiempos', 'calidad_nivel_servicio_diario']) db.prepare(`DELETE FROM ${t} WHERE campana = 'ORLANT'`).run(); };
const ins = db.prepare("INSERT INTO tipificaciones (campana, canal, agente, fecha, hora, tipificacion, skill, skillId, tipoInteraccion, createdAt) VALUES (?, ?, 'ASESORA FICTICIA', ?, '08:00:00', ?, ?, ?, NULL, '2026-12-29T00:00:00Z')");
const cuenta = (skill) => db.prepare("SELECT COUNT(*) n FROM tipificaciones WHERE campana = 'ORLANT' AND skill = ?").get(skill).n;
let token; const get = async (ruta) => { token = token || await tokenFor('admin', MASTER_PASSWORD); const r = await request(app).get('/api' + ruta).set('Authorization', 'Bearer ' + token); assert.equal(r.status, 200, ruta); return r.body; };

test('la regla: 4324 por su nombre; «LIBRE» solo por su código y solo en julio de 2026; las demás y las otras campañas, igual', () => {
  assert.equal(C.nombreDeColaWa('ORLANT', 'Pacientes  Particulares', '4324', '2026-12-23'), P3);
  assert.equal(C.nombreDeColaWa('ORLANT', 'LIBRE', '4324', '2027-01-05'), 'LIBRE', 'el código reutilizado con otro nombre no entra solo');
  assert.equal(C.nombreDeColaWa('ORLANT', 'LIBRE', '4346', '2026-07-31'), 'WHATSAPP VESTIBULAR');
  assert.equal(C.nombreDeColaWa('ORLANT', 'LIBRE', 4345, '2026-07-01 08:00'), 'WHATSAPP TINNITUS');
  for (const [cod, f] of [['4346', '2026-12-02'], ['4345', '2026-08-01'], ['4346', '2026-06-30'], ['4079', '2026-07-28'], ['', '2026-07-28']]) assert.equal(C.nombreDeColaWa('ORLANT', 'LIBRE', cod, f), 'LIBRE', cod + ' ' + f);
  assert.equal(C.nombreDeColaWa('CLINICA AURORA', 'PACIENTES PARTICULARES', '4324', '2026-12-23'), 'PACIENTES PARTICULARES');
  assert.equal(C.nombreDeColaWa('ORLANT', 'WHATSAPP ORLANT 3P', '4306', '2026-12-23'), 'WHATSAPP ORLANT 3P');
  assert.ok(D.colaTraficoWaOrlant('PACIENTES PARTICULARES') && D.colaNivelWaOrlant('PACIENTES PARTICULARES') && !D.skillFlujoOrlant('PACIENTES PARTICULARES'));
});

test('la migración cambia solo el nombre de esos chats, y se puede repetir sin efecto', async () => {
  limpiar();
  const s = [['WHATSAPP', '2026-12-24', 'PACIENTES PARTICULARES', '4324'], ['WHATSAPP', '2026-07-03', 'LIBRE', '4346'], ['WHATSAPP', '2026-07-03', 'LIBRE', '4346'], ['WHATSAPP', '2026-07-31', 'LIBRE', '4345'],
    ['WHATSAPP', '2026-12-02', 'LIBRE', '4346'], ['WHATSAPP', '2026-08-01', 'WHATSAPP TINNITUS', '4345'], ['LLAMADAS', '2026-07-28', 'LIBRE', '4079'], ['WHATSAPP', '2026-07-03', 'WHATSAPP 3P', '4306']];
  for (const [canal, f, sk, id] of s) ins.run('ORLANT', canal, f, 'AGENDADA_INCONEXION', sk, id);
  CN.asegurarTablas(db);
  db.prepare("DELETE FROM wolkvox_colas_dia WHERE operacion = 'ORLANT'").run();
  const col = db.prepare("INSERT INTO wolkvox_colas_dia (operacion, codigo, clave, nombre, fuente, dia, cantidad) VALUES ('ORLANT', ?, ?, ?, 'chat_1', ?, 1)");
  col.run('4346', 'LIBRE', 'LIBRE', '2026-07-03'); col.run('4346', 'LIBRE', 'LIBRE', '2026-12-02'); col.run('4345', 'LIBRE', 'LIBRE', '2026-07-31'); col.run('4324', 'PACIENTES PARTICULARES', 'PACIENTES PARTICULARES', '2026-12-24');
  assert.deepEqual(C.ponerNombres(db), { particulares: 1, vestibular: 2, tinnitus: 1 });
  assert.deepEqual(C.ponerNombres(db), { particulares: 0, vestibular: 0, tinnitus: 0 });
  assert.equal(db.prepare("SELECT COUNT(*) n FROM tipificaciones WHERE campana = 'ORLANT'").get().n, s.length, 'ni un chat más ni uno menos');
  assert.deepEqual([P3, 'WHATSAPP VESTIBULAR', 'WHATSAPP TINNITUS', 'LIBRE', 'WHATSAPP 3P'].map(cuenta), [1, 2, 2, 2, 1], 'el chat suelto del 2/12 y la llamada siguen como LIBRE');
  const jul = await get('/calidad/tipificacion/por-tipo?campana=ORLANT&canal=WHATSAPP&mes=2026-07'), dic = await get('/calidad/tipificacion/por-tipo?campana=ORLANT&canal=WHATSAPP&mes=2026-12');
  assert.equal(jul.total, 4); assert.equal(dic.total, 1, 'el del 2/12 queda por fuera');
  assert.ok((await get('/calidad/tipificacion/opciones?campana=ORLANT&canal=WHATSAPP')).skills.includes(P3));
  assert.deepEqual(CN.listar(db).pendientes.filter((x) => x.campana === 'ORLANT'), [], 'ya no salen en el aviso');
  col.run('4346', 'LIBRE', 'LIBRE', '2027-01-04');
  assert.equal(CN.listar(db).pendientes.filter((x) => x.codigo === '4346').length, 1, 'si vuelve a llegar, avisa');
  db.prepare("DELETE FROM wolkvox_colas_dia WHERE operacion = 'ORLANT'").run();
  CN.guardar(db, 'ORLANT', 'cdr_1', [{ codigo: '4400', nombre: 'PACIENTES PARTICULARES', dia: '2027-01-04', n: 3 }], ['2027-01-04']);
  assert.equal(CN.listar(db).pendientes.filter((x) => x.codigo === '4400').length, 1, 'una línea de LLAMADAS de particulares sí se avisa');
  db.prepare("DELETE FROM wolkvox_colas_dia WHERE operacion = 'ORLANT'").run();
});

test('la corrida de las 7:00 la trae: Tráfico, Nivel de servicio y Tipificación, sin aviso', async () => {
  limpiar();
  const f = falso(), p = auto.iniciar(db, { reloj: () => new Date('2026-12-30T12:00:00Z'), cadaMs: 3600 * 1000, env: ENV, fetchImpl: f.fetch, logEvent: () => {}, dormir: async () => {} });
  try { await p.tick(); } finally { p.detener(); }
  assert.deepEqual(f.apis, ['skill_1 2026-12-29', 'cdr_1 2026-12-29', 'skill_10 2026-12-29', 'chat_1 2026-12-29'], 'las mismas consultas de siempre');
  assert.deepEqual(db.prepare("SELECT colaWhatsapp c, totalWhatsapp t, contestados k, abandonados a FROM trafico_whatsapp WHERE campana = 'ORLANT' ORDER BY c").all().map((x) => [x.c, x.t, x.k, x.a]), [['WHATSAPP ORLANT 3P', 50, 40, 10], [P3, 10, 8, 2]]);
  assert.deepEqual(db.prepare("SELECT skill FROM whatsapp_tiempos WHERE campana = 'ORLANT' ORDER BY skill").all().map((x) => x.skill), ['WHATSAPP ORLANT 3P', P3]);
  assert.equal(cuenta(P3), 1);
  assert.ok(!CN.listar(db).pendientes.some((x) => x.campana === 'ORLANT'));
  const d = await get('/orlant/nuevo/datos');
  assert.deepEqual([d.wpp, d.wans, d.motw, d.agw].map((l) => l.filter((x) => (x.s || x[0]) === P3).length), [1, 1, 1, 1], 'sale en las cuatro partes del tablero nuevo');
  const tt = require('../total-trafico').totalTraficoPorMes(db, 'ORLANT').find((x) => x.mes === '2026-12');
  assert.ok(Object.values(tt).includes(60), 'Total tráfico suma las dos colas: ' + JSON.stringify(tt));
});

test('carga a mano y «Deshacer»: repetir reemplaza (no suma), el aviso previo lo dice, y una versión de antes vuelve con el nombre de la cola', async () => {
  limpiar();
  const fila = (n) => ({ colaWhatsapp: 'PACIENTES PARTICULARES', fechaInicio: '2026-12-24', fechaFin: '2026-12-24', totalWhatsapp: n, contestados: n });
  const cargar = (n) => require('../trafico-whatsapp').cargarTraficoWhatsapp(db, { campana: 'ORLANT', archivoNombre: 'x', cargadoPorNombre: 'x', filas: [fila(n)] });
  cargar(5); cargar(7);
  assert.deepEqual(db.prepare("SELECT colaWhatsapp c, totalWhatsapp t FROM trafico_whatsapp WHERE campana = 'ORLANT'").all().map((x) => [x.c, x.t]), [[P3, 7]]);
  await get('/health');
  const im = await request(app).post('/api/calidad/trafico/whatsapp/carga/impacto').set('Authorization', 'Bearer ' + token).send({ campana: 'ORLANT', archivoNombre: 'x.xlsx', filas: [fila(9)] });
  assert.equal(im.status, 200, JSON.stringify(im.body)); assert.ok(JSON.stringify(im.body).includes(P3), 'dice que reemplaza esa cola: ' + JSON.stringify(im.body));
  const V = require('../cargas-versiones');
  ins.run('ORLANT', 'WHATSAPP', '2026-12-24', 'AGENDADA_INCONEXION', 'PACIENTES PARTICULARES', '4324'); ins.run('ORLANT', 'WHATSAPP', '2026-12-24', 'AGENDADA_INCONEXION', 'WHATSAPP 3P', '4306');
  V.respaldarAntesDeCambiar(db, 'tipificaciones', { campana: 'ORLANT', meses: ['2026-12'], filtro: { canal: 'WHATSAPP' }, guardadoPorNombre: 'X' });
  const id = db.prepare("SELECT MAX(id) id FROM cargas_versiones WHERE campana = 'ORLANT' AND tabla = 'tipificaciones'").get().id;
  assert.equal(V.deshacer(db, id, { actorNombre: 'X' }).restauradas, 2);
  assert.deepEqual(['PACIENTES PARTICULARES', P3, 'WHATSAPP 3P'].map(cuenta), [0, 1, 1]);
});

test('ORLANT nuevo: el botón «WhatsApp 3P» suma las dos colas; cada una sigue sola en la lista y ningún chat se cuenta dos veces', () => {
  L.onUsarCampana('ORLANT');
  const colas = L.onOrdenColas(['CONFIRMACIONES', P3, 'WHATSAPP PAUTAS', 'WHATSAPP ORLANT GENERAL', 'WHATSAPP ORLANT 3P']);
  assert.deepEqual(colas.map(L.onNombreCola), ['WhatsApp 3P', 'Particulares 3P', 'WhatsApp General', 'Confirmaciones', 'WhatsApp Pautas']);
  const g = L.onSkillsDeGrupo('3p', colas, 'wpp'), fila = (s, i, a) => ({ s, d: '2026-12-24', i, a, b: i - a }), filas = [fila('WHATSAPP ORLANT 3P', 50, 40), fila(P3, 10, 8), fila('WHATSAPP ORLANT GENERAL', 20, 20)];
  assert.deepEqual(g, ['WHATSAPP ORLANT 3P', P3]);
  assert.equal(L.onGrupoActivo(g, colas, 'wpp'), '3p'); assert.equal(L.onGrupoActivo([P3], colas, 'wpp'), null); assert.equal(L.onGrupoActivo(colas, colas, 'wpp'), 'all');
  const rec = (lineas) => L.onAgregar(L.onFiltrarFlujo(filas, { anio: '2026', meses: [], lineas })).i;
  assert.deepEqual([rec(g), rec([P3]), rec(['WHATSAPP ORLANT 3P']), rec(colas)], [60, 10, 50, 80]);
  assert.ok(L.onColaEntrada(P3), 'cuenta en la tasa de agenda');
  // Llamadas, igual que siempre: Regímenes con General en el botón, y sin opción de particulares.
  const ll = ['CALL INBOUND ORLANT 3P', 'CALL INBOUND ORLANT GENERAL', 'REGIMEN ESPECIALES'];
  assert.deepEqual(L.onSkillsDeGrupo('gen', ll), ll.slice(1)); assert.deepEqual(L.onSkillsDeGrupo('3p', ll), ll.slice(0, 1)); assert.equal(L.onGrupoActivo(ll.slice(1), ll), 'gen');
});

test('el tablero anterior la muestra como «Particulares 3P»; los demás nombres no cambian', () => {
  assert.equal(TX.textoFormatoNombre(P3), 'Particulares 3P'); assert.equal(TX.textoFormatoNombre('WHATSAPP ORLANT 3P'), 'WhatsApp ORLANT 3P'); assert.equal(TX.textoNombreCola('WHATSAPP PAUTAS'), 'WHATSAPP PAUTAS');
  const { wppTiemposParseFilas } = require('../../public/js/whatsapp-tiempos-logic.js');
  const r = wppTiemposParseFilas([['SKILL_NAME', 'DATE', 'RESULT', 'ANSWER_TIME'], ['PACIENTES PARTICULARES', '2026-12-24 09:00:00', 'ANSWER', 30], ['CALL INBOUND ORLANT 3P', '2026-12-24 09:00:00', 'ANSWER', 30]]);
  assert.deepEqual(r.filas.map((x) => x[0]), [P3], 'la carga manual también');
});

const pedir = async (cuerpo, tk) => request(app).post('/api/wolkvox/recuperar-cola').set('Authorization', 'Bearer ' + (tk || token)).send(cuerpo);
test('recuperar la 4324 del 23 al 28/12: 7 consultas, solo esa cola, y una sola vez', async () => {
  limpiar(); await get('/health');
  db.prepare("DELETE FROM wolkvox_auto_corridas").run();
  const deAntes = db.prepare("INSERT INTO trafico_whatsapp (campana, colaWhatsapp, fechaInicio, fechaFin, totalWhatsapp, contestados, archivoNombre, cargadoPorNombre, createdAt) VALUES ('ORLANT', 'WHATSAPP ORLANT 3P', '2026-12-24', '2026-12-24', 7, 7, 'x', 'x', 'x')");
  deAntes.run();
  db.prepare("INSERT INTO whatsapp_tiempos (campana, skill, fecha, hora, segundos, archivoNombre, cargadoPorNombre, createdAt) VALUES ('ORLANT', 'WHATSAPP ORLANT 3P', '2026-12-24', 9, 5, 'x', 'x', 'x')").run();
  const f = falso(), ahora = new Date('2026-12-29T19:00:00Z'), o = { db, env: ENV, ahora, fetchImpl: f.fetch, logEvent: () => {}, dormir: async () => {}, leerInterruptor: async () => true, destino: 'orlant_real' };
  const r = await auto.recuperarCola(o);
  assert.equal(r.estado, 'ok'); assert.equal(r.consultas, 7); assert.equal(f.apis.filter((x) => x.startsWith('skill_1 ')).length, 6); assert.equal(f.apis[6], 'skill_10 2026-12-23');
  assert.deepEqual([r.trafico.filas, r.trafico.recibidos, r.trafico.abandonados], [6, 60, 12]);
  assert.deepEqual(db.prepare("SELECT colaWhatsapp c, COUNT(*) n, SUM(totalWhatsapp) t FROM trafico_whatsapp WHERE campana = 'ORLANT' GROUP BY 1 ORDER BY 1").all().map((x) => [x.c, x.n, x.t]), [['WHATSAPP ORLANT 3P', 1, 7], [P3, 6, 60]], 'la otra cola no cambia');
  assert.deepEqual(db.prepare("SELECT skill s, COUNT(*) n FROM whatsapp_tiempos WHERE campana = 'ORLANT' GROUP BY 1 ORDER BY 1").all().map((x) => [x.s, x.n]), [['WHATSAPP ORLANT 3P', 1], [P3, 1]]);
  assert.equal(db.prepare("SELECT COUNT(*) n FROM calidad_nivel_servicio_diario WHERE campana = 'ORLANT'").get().n, 0, 'las llamadas no se tocan');
  assert.equal((await auto.recuperarCola(o)).estado, 'con_datos'); assert.equal(f.apis.length, 7);
});

test('recuperar: a la primera falla se para, no guarda a medias y ese día no se repite; solo el administrador y solo ORLANT', async () => {
  limpiar(); db.prepare("DELETE FROM wolkvox_auto_corridas").run();
  const f = falso((api, d) => d === '2026-12-25'), o = { db, env: ENV, ahora: new Date('2026-12-29T19:00:00Z'), fetchImpl: f.fetch, logEvent: () => {}, dormir: async () => {}, leerInterruptor: async () => true, destino: 'orlant_real' };
  const r = await auto.recuperarCola(o);
  assert.equal(r.estado, 'error'); assert.equal(f.apis.length, 3); assert.equal(db.prepare("SELECT COUNT(*) n FROM trafico_whatsapp WHERE campana = 'ORLANT'").get().n, 0);
  assert.equal((await auto.recuperarCola(o)).estado, 'ya_corrida'); assert.equal(f.apis.length, 3);
  assert.equal((await auto.recuperarCola(Object.assign({}, o, { destino: 'aurora_real' }))).estado, 'no_permitido');
  assert.equal((await pedir({ campana: 'CLINICA AURORA' })).status, 400);
  assert.equal((await request(app).post('/api/wolkvox/recuperar-cola').send({ campana: 'ORLANT' })).status, 401);
});
