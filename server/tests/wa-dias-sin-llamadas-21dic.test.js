// wa-dias-sin-llamadas-21dic.test.js — 21/12/2026 (OK del usuario). Los domingos 6, 13 y 20/12 el WhatsApp de ORLANT se
// perdió: la corrida de un día sin llamadas salía antes de guardarlo. En Aurora, además, si chat_1 no traía chats no se
// agregaban las filas de skill_1. Y el encabezado dice «Consultado: …, sin datos nuevos». Wolkvox FALSO, datos INVENTADOS.
'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { db, request, app, tokenFor, MASTER_PASSWORD } = require('./helpers');
const auto = require('../wolkvox-auto');
const UA = require('../ultima-actualizacion');
auto.asegurarTablas(db);

const ENV = {
  NODE_ENV: 'test', WOLKVOX_ORLANT_TOKEN: 'TOKEN-FALSO-21D', WOLKVOX_ORLANT_SERVIDOR: 'servidorfalso21', WOLKVOX_ORLANT_AUTO_ACTIVO: '1', WOLKVOX_ORLANT_AUTO_MODULOS: 'flujo',
  WOLKVOX_AURORA_TOKEN: 'TOKEN-FALSO-21D-A', WOLKVOX_AURORA_SERVIDOR: 'servidorfalso22', WOLKVOX_AURORA_REAL_ACTIVO: '1', WOLKVOX_AURORA_REAL_MODULOS: 'flujo,whatsapp',
};
const s = (id, skill, rec, con) => ({ skill_id: id, skill_name: skill, inbound_calls: String(rec), answer_calls: String(con), abandon_calls: String(rec - con), service_level_20seg: '0.0 %', asa: '0', ata: '42' });
async function corre(ahora, env, porServidor) {
  const L = [];
  const p = auto.iniciar(db, {
    reloj: () => ahora, cadaMs: 3600e3, env, logEvent: (a, b, c, d) => L.push(d), dormir: async () => {},
    fetchImpl: (url) => {
      const u = new URL(url);
      const c = porServidor(u.hostname.includes('22') ? 'aurora' : 'orlant', u.searchParams.get('api'));
      return Promise.resolve({ status: 200, json: () => Promise.resolve({ code: 200, msg: 'ok', data: c || [] }) });
    },
  });
  try { await p.tick(); } finally { p.detener(); }
  return L.join('\n');
}
const wa = (campana, dia) => db.prepare('SELECT colaWhatsapp c, totalWhatsapp t, contestados k, abandonados a FROM trafico_whatsapp WHERE campana = ? AND fechaInicio = ? AND fechaFin = ? ORDER BY c').all(campana, dia, dia);
const llamadas = (campana, dia) => db.prepare('SELECT COUNT(*) n FROM calidad_nivel_servicio_diario WHERE campana = ? AND fecha = ?').get(campana, dia).n;
const SOLO_ORLANT = Object.assign({}, ENV, { WOLKVOX_AURORA_REAL_ACTIVO: '0' });
const DOMINGO = new Date('2026-12-21T12:00:00Z'); // lunes 7:00 en Colombia: pide el domingo 20

test('ORLANT: un domingo sin llamadas guarda igual el WhatsApp de skill_1, sin inventar llamadas; al repetir no se duplica', async () => {
  const datos = (srv, api) => (api === 'skill_1' ? [s('1', 'CALL INBOUND ORLANT 3P', 0, 0), s('2', 'CONFIRMACIONES', 2, 0), s('3', 'WHATSAPP ORLANT 3P', 10, 0), s('4', 'OTRA SKILL INVENTADA', 5, 5)] : []);
  const h = await corre(DOMINGO, SOLO_ORLANT, datos);
  assert.match(h, /ORLANT · skill_1 .*no trajo filas con llamadas \(1 en cero\), Flujo sin cambios .*Tráfico de WhatsApp: 2 filas día-cola \(12 recibidos\), con respaldo/);
  assert.deepEqual(wa('ORLANT', '2026-12-20'), [{ c: 'CONFIRMACIONES', t: 2, k: 0, a: 2 }, { c: 'WHATSAPP ORLANT 3P', t: 10, k: 0, a: 10 }]);
  assert.equal(llamadas('ORLANT', '2026-12-20'), 0);
  db.prepare("DELETE FROM wolkvox_auto_corridas WHERE franja LIKE '2026-12-21%'").run();
  await corre(DOMINGO, SOLO_ORLANT, datos);
  assert.equal(wa('ORLANT', '2026-12-20').length, 2);
});

test('ORLANT: sin llamadas ni WhatsApp no se toca nada de lo guardado', async () => {
  const antes = db.prepare('SELECT COUNT(*) n FROM trafico_whatsapp').get().n;
  const h = await corre(new Date('2026-12-14T12:00:00Z'), SOLO_ORLANT, (srv, api) => (api === 'skill_1' ? [s('1', 'CALL INBOUND ORLANT 3P', 0, 0), s('3', 'WHATSAPP ORLANT 3P', 0, 0)] : []));
  assert.doesNotMatch(h, /Tráfico de WhatsApp/);
  assert.equal(db.prepare('SELECT COUNT(*) n FROM trafico_whatsapp').get().n, antes);
});

test('Aurora: domingo sin llamadas y sin chats con asesor: recibidos y abandonadas de skill_1 entran al Tráfico', async () => {
  const env = Object.assign({}, ENV, { WOLKVOX_ORLANT_AUTO_ACTIVO: '0' });
  const h = await corre(new Date('2026-12-07T12:00:00Z'), env, (srv, api) => (srv === 'aurora' && api === 'skill_1' ? [s('4009', 'LINEA DE ENTRADA', 0, 0), s('4100', 'WhatsApp', 7, 0), s('4165', 'AREA FARMACIA', 3, 1)] : []));
  assert.match(h, /CLINICA AURORA · whatsapp .*1 filas día-cola de skill_1 \(7 recibidos\)/);
  assert.deepEqual(wa('CLINICA AURORA', '2026-12-06'), [{ c: 'WHATSAPP', t: 7, k: 0, a: 7 }]);
  assert.equal(llamadas('CLINICA AURORA', '2026-12-06'), 0);
});

test('«consultado»: solo si la última corrida programada terminó bien, consultó y no trajo nada nuevo', () => {
  const T = db.prepare('INSERT OR REPLACE INTO wolkvox_auto_corridas (franja, inicio, fin, estado, consultas, detalle) VALUES (?, ?, ?, ?, ?, ?)');
  const borrar = () => db.prepare('DELETE FROM wolkvox_auto_corridas').run();
  const c = () => UA.obtenerUltimaActualizacion(db, 'ORLANT').consultado;
  db.prepare("DELETE FROM trafico_whatsapp WHERE campana = 'ORLANT'").run();
  for (const f of UA.FUENTES) assert.equal(db.prepare(`SELECT COUNT(*) n FROM ${f.tabla} WHERE ${f.campoCampana} = 'ORLANT' AND ${f.campoFecha} LIKE '%/12/2027%'`).get().n, 0);
  db.prepare("INSERT INTO trafico_whatsapp (campana, colaWhatsapp, fechaInicio, fechaFin, totalWhatsapp, contestados, createdAt) VALUES ('ORLANT', 'WHATSAPP INVENTADA', '2027-12-18', '2027-12-18', 1, 1, '19/12/2027 12:01:14')").run();
  borrar();
  T.run('2027-12-20 07 orlant real', '2027-12-20T12:00:46.000Z', '2027-12-20T12:00:49.000Z', 'ok', 1, 'x');
  T.run('2027-12-20 07 orlant real cdr', '2027-12-20T12:00:54.000Z', '2027-12-20T12:01:14.000Z', 'ok', 1, 'x');
  assert.equal(c(), '20/12/2027 07:01:14');
  T.run('2027-12-20 07 aurora real', '2027-12-20T12:01:16.000Z', '2027-12-20T12:05:00.000Z', 'error', 1, 'x');
  T.run('manual 2027-12-20T13:00:00.000Z ivr', '2027-12-20T13:00:00.000Z', '2027-12-20T13:01:00.000Z', 'ok', 20, 'x');
  assert.equal(c(), '20/12/2027 07:01:14', 'ni otra campaña ni «Ejecutar ahora»');
  T.run('2027-12-20 07 orlant real whatsapp', '2027-12-20T12:01:14.000Z', '2027-12-20T12:01:20.000Z', 'error', 1, 'x');
  assert.equal(c(), undefined, 'con un error no se dice «sin datos nuevos»');
  T.run('2027-12-20 07 orlant real whatsapp', '2027-12-20T12:01:14.000Z', null, 'corriendo', 0, null);
  assert.equal(c(), undefined, 'a medias, tampoco');
  T.run('2027-12-20 07 orlant real whatsapp', '2027-12-20T12:01:14.000Z', '2027-12-20T12:01:20.000Z', 'ok', 1, 'x');
  db.prepare("INSERT INTO trafico_whatsapp (campana, colaWhatsapp, fechaInicio, fechaFin, totalWhatsapp, contestados, createdAt) VALUES ('ORLANT', 'WHATSAPP INVENTADA', '2027-12-19', '2027-12-19', 1, 1, '20/12/2027 12:00:46')").run();
  assert.equal(c(), undefined, 'la corrida trajo datos');
});

test('la ruta lo manda y la caché no se queda con el texto viejo cuando termina una corrida', async () => {
  const H = { Authorization: 'Bearer ' + (await tokenFor('admin', MASTER_PASSWORD)) };
  const pedir = async () => (await request(app).get('/api/dashboard/ultima-actualizacion').query({ campana: 'ORLANT' }).set(H)).body;
  assert.equal((await pedir()).consultado, undefined);
  db.prepare("INSERT INTO wolkvox_auto_corridas (franja, inicio, fin, estado, consultas, detalle) VALUES ('2027-12-21 07 orlant real', '2027-12-21T12:00:46.000Z', '2027-12-21T12:01:09.000Z', 'ok', 1, 'x')").run();
  const r = await pedir();
  assert.equal(r.consultado, '21/12/2027 07:01:09');
  assert.equal(r.fechaColombia, '20/12/2027 07:00:46');
});

test('encabezado: los dos tableros usan el mismo texto; una fecha rara no pinta nada', () => {
  const PUB = path.join(__dirname, '..', '..', 'public', 'js');
  const gd = fs.readFileSync(path.join(PUB, 'dashboard-generic.js'), 'utf8');
  const i = gd.indexOf('function gdConsultadoHtml(');
  const f = new Function(gd.slice(i, gd.indexOf('\n}', i) + 2) + '; return gdConsultadoHtml;')();
  assert.match(f({ consultado: '21/12/2026 07:01:14' }), /gd-ua-largo"> · Consultado: 21\/12 07:01, sin datos nuevos</);
  for (const x of [null, {}, { consultado: null }, { consultado: '<img src=x>' }]) assert.equal(f(x), '');
  assert.match(gd, /gdConsultadoHtml\(_gd\.ultimaActualizacion\)/);
  assert.match(fs.readFileSync(path.join(PUB, 'orlant-nuevo.js'), 'utf8'), /gdConsultadoHtml\(r\)/);
});
