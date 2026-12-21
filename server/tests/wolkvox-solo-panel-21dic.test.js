// wolkvox-solo-panel-21dic.test.js — Infondo, Clínica Bivett y Consultorio Dr. Julián Molano, primera conexión (OK del usuario,
// 21/12/2026): el panel de Wolkvox (estado, «Diagnóstico de red» y «Probar», nunca skill_7), que no guarda nada. Molano todavía no tiene
// destino (ni programador ni «Ejecutar ahora»); la carga de las otras dos está en infondo-bivett-carga-21dic.
// Wolkvox y la red son FALSOS: nada sale de aquí.
'use strict';
const { test, after } = require('node:test');
const assert = require('node:assert/strict');
process.env.WOLKVOX_INFONDO_TOKEN = 'token-falso-infondo';
process.env.WOLKVOX_INFONDO_SERVIDOR = 'wv9999';
process.env.WOLKVOX_BIVETT_TOKEN = 'token-falso-bivett';
process.env.WOLKVOX_BIVETT_SERVIDOR = 'wv9998';
process.env.WOLKVOX_MOLANO_TOKEN = 'token-falso-molano';
process.env.WOLKVOX_MOLANO_SERVIDOR = 'wv9997';
const { app, db, request, tokenFor, MASTER_PASSWORD, SEED } = require('./helpers');
const wv = require('../wolkvox');
const D = require('../wolkvox-destinos');

const H = (t) => ({ Authorization: 'Bearer ' + t });
after(() => { delete app.locals.wolkvoxFetch; delete app.locals.wolkvoxRed; });

for (const [C, OP, NOMBRE, SIN_DESTINO] of [['INFONDO', 'INFONDO', 'Infondo'], ['CLINICA BIVETT', 'BIVETT', 'Clínica Bivett'], ['CONSULTORIO DR. JULIAN MOLANO', 'MOLANO', 'Consultorio Dr. Julián Molano', true]]) {
test(C + ': operación propia y ' + (SIN_DESTINO ? 'ningún destino' : 'un solo destino, el suyo'), () => {
  assert.equal(wv.operacionDeCampana(C), OP);
  if (SIN_DESTINO) { assert.equal(D.destinoAuto(C), null); for (const d of Object.values(D.DESTINOS)) assert.notEqual(d.operacion, OP); return; }
  assert.deepEqual(Object.values(D.DESTINOS).filter((d) => d.operacion === OP).map((d) => d.campana), [C]);
  assert.equal(D.destinoAuto(C).operacion, OP);
});

test(C + ' · estado: configurado, consulta automática apagada y sin skill_7; el token no sale', async () => {
  const admin = await tokenFor('admin', MASTER_PASSWORD);
  const e = await request(app).get('/api/wolkvox/estado').query({ campana: C }).set(H(admin));
  assert.equal(e.status, 200, JSON.stringify(e.body));
  assert.equal(e.body.configurado, true);
  assert.equal(e.body.autoDisponible, !SIN_DESTINO);
  if (SIN_DESTINO) assert.equal(e.body.auto, null);
  else {
    assert.equal(e.body.auto.interruptor, 'WOLKVOX_' + OP + '_REAL_ACTIVO');
    assert.equal(e.body.auto.activoAlArrancar, false, 'apagada');
  }
  assert.equal(e.body.agentesDisponible, false);
  assert.ok(e.body.reportes.includes('skill_1') && !e.body.reportes.includes('skill_7'));
  assert.ok(!/token-falso|wv999/.test(e.text));
});

test(C + ' · solo el administrador completo, y las otras campañas nuevas siguen sin panel', async () => {
  assert.equal((await request(app).get('/api/wolkvox/estado').query({ campana: C })).status, 401);
  const otro = await tokenFor('lrios', SEED.lrios);
  assert.equal((await request(app).get('/api/wolkvox/estado').query({ campana: C }).set(H(otro))).status, 403);
  const admin = await tokenFor('admin', MASTER_PASSWORD);
  for (const c of ['CONSULTORIO DR. ANDRES YEPES', 'SASCHA FITNESS', 'CARTERA']) assert.equal((await request(app).get('/api/wolkvox/estado').query({ campana: c }).set(H(admin))).status, 404, c);
});

test(C + ' · «Probar»: skill_7 rechazado sin consultar; skill_1 hace UNA consulta, muestra skills y no guarda datos', async () => {
  const admin = await tokenFor('admin', MASTER_PASSWORD);
  const urls = [];
  app.locals.wolkvoxFetch = async (u) => {
    urls.push(String(u));
    const cuerpo = JSON.stringify({ code: '200', error: '', msg: 'ok', data: [{ date: '2026-12-20', skill_id: '111', skill_name: 'LINEA PRUEBA', inbound_calls: '5' }, { date: '2026-12-20', skill_id: '222', skill_name: 'WHATSAPP PRUEBA', inbound_calls: '7' }] });
    return { ok: true, status: 200, text: async () => cuerpo, json: async () => JSON.parse(cuerpo), headers: { get: () => 'application/json' } };
  };
  const p7 = await request(app).post('/api/wolkvox/probar').set(H(admin)).send({ campana: C, reporte: 'skill_7' });
  assert.equal(p7.status, 400);
  assert.match(p7.body.error, new RegExp('skill_7 no se usa en ' + NOMBRE));
  assert.equal(urls.length, 0);
  require('../routes/wolkvox')._reiniciarEspera(); // el rechazo también cuenta para la espera de 30 s entre pruebas
  const contar = () => ['tipificaciones', 'trafico_whatsapp', 'trafico_skill_mapeo'].map((t) => db.prepare(`SELECT COUNT(*) n FROM ${t}`).get().n);
  const antes = contar();
  const p = await request(app).post('/api/wolkvox/probar').set(H(admin)).send({ campana: C, reporte: 'skill_1' });
  assert.equal(p.status, 200, JSON.stringify(p.body));
  assert.equal(urls.length, 1);
  assert.deepEqual(p.body.skills, ['LINEA PRUEBA', 'WHATSAPP PRUEBA']);
  assert.ok(JSON.stringify(p.body).includes('111 · LINEA PRUEBA'));
  assert.deepEqual(contar(), antes);
  const ej = await request(app).post('/api/wolkvox/auto/ejecutar').set(H(admin)).send({ campana: C });
  if (SIN_DESTINO) assert.ok(ej.status >= 400, 'sin «Ejecutar ahora»');
  else { assert.equal(ej.status, 409, 'apagada: «Ejecutar ahora» no consulta'); assert.equal(ej.body.codigo, 'apagada'); }
  assert.equal(urls.length, 1);
});

test(C + ' · «Diagnóstico de red»: 0 consultas', async () => {
  const admin = await tokenFor('admin', MASTER_PASSWORD);
  const uso = wv.usoDelDia(db, OP);
  app.locals.wolkvoxRed = { lookup: async () => [{ address: '192.0.2.10', family: 4 }], tcp: async () => {}, tls: async () => ({ protocolo: 'TLSv1.3' }) };
  const r = await request(app).post('/api/wolkvox/diagnostico-red').set(H(admin)).send({ campana: C });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.equal(wv.usoDelDia(db, OP), uso);
});

test(C + ' · pantalla: el botón sale solo para el administrador completo', () => {
  try {
    for (const admin of [true, false]) {
      global.isFullAdmin = () => admin; global.esClienteInterno = () => false;
      delete require.cache[require.resolve('../../public/js/wolkvox-prueba.js')];
      const W = require('../../public/js/wolkvox-prueba.js');
      assert.equal(W.wvPruebaVisible(C), admin);
      assert.equal(W.wvEjecutarVisible(C, { autoDisponible: false }), false);
    }
  } finally { delete global.isFullAdmin; delete global.esClienteInterno; }
});
}
