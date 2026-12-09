// quitar-replica-mobilize-09dic.test.js — 09/12/2026 (Edwin lo autorizó, por escrito del usuario): sale de la app el
// código de la réplica «MOBILIZE PRUEBAS API» (borrada de producción en la Fase W10): sus migraciones (crear, retirar y
// borrar al arrancar), el inventario de solo lectura y su ruta, el respaldo de Eficacia por `replicaDe` y la escritura de
// logins por API (agent_7). No se borra ninguna tabla ni dato. El MOBILIZE REAL no cambia: sigue programado a las
// 00:05, 7:00 y 13:00 (Colombia) con SU interruptor. Wolkvox FALSO, datos INVENTADOS.
'use strict';
const { test, before } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { request, app, db, tokenFor, MASTER_PASSWORD } = require('./helpers');
const dbMod = require('../db');
const auto = require('../wolkvox-auto');
const D = require('../wolkvox-destinos');
const E = require('../eficacia');
const R = require('../clientes-registro');
const P = require('../puntualidad');
const { crearCampanaInterna } = require('./fixture-campana-interna');

const SERVER = path.join(__dirname, '..');
const ENV_MOB = { NODE_ENV: 'test', WOLKVOX_MOBILIZE_TOKEN: 'TOKEN-FALSO-09DIC-no-es-real-0123456789', WOLKVOX_MOBILIZE_SERVIDOR: 'servidorfalso09dic' };
const INTERNA = crearCampanaInterna('CAMPANA INTERNA 09DIC');
let admin;
before(async () => { admin = await tokenFor('admin', MASTER_PASSWORD); });

function crearFalso() {
  const f = { urls: [] };
  f.fetch = (url) => {
    f.urls.push(url);
    return Promise.resolve({ status: 200, json: () => Promise.resolve({ code: 200, msg: '0 records were found', data: [] }) });
  };
  return f;
}
const apiDe = (url) => new URL(url).searchParams.get('api');
async function tick(ahora, deps) {
  const p = auto.iniciar(db, Object.assign({ reloj: () => ahora, cadaMs: 3600 * 1000 }, deps));
  try { return await p.tick(); } finally { p.detener(); }
}
auto.asegurarTablas(db);

test('la app ya no trae el código de la réplica de MOBILIZE', () => {
  for (const k of ['crearReplicaMobilizeApi', 'retirarReplicaMobilizeApi', 'borrarReplicaMobilizeApi', 'REPLICA_API']) {
    assert.equal(dbMod[k], undefined, 'db.js ya no exporta ' + k);
  }
  for (const f of ['borrar-replica-mobilize.js', 'inventario-replica-mobilize.js']) {
    assert.equal(fs.existsSync(path.join(SERVER, f)), false, f + ' ya no existe');
  }
  // Ningún archivo de la app (servidor y navegador) la llama, la carga ni la sirve.
  const archivos = [];
  for (const dir of [SERVER, path.join(SERVER, 'routes'), path.join(SERVER, '..', 'public', 'js')]) {
    for (const f of fs.readdirSync(dir)) if (f.endsWith('.js')) archivos.push(path.join(dir, f));
  }
  const prohibido = /crearReplicaMobilizeApi|retirarReplicaMobilizeApi|borrarReplicaMobilizeApi|require\(['"][./]*(borrar|inventario)-replica-mobilize|['"]\/wolkvox\/replica-mobilize/;
  const con = archivos.filter((f) => prohibido.test(fs.readFileSync(f, 'utf8'))).map((f) => path.relative(SERVER, f));
  assert.deepEqual(con, []);
  // db.js ya no borra nada al arrancar por la réplica (antes: respaldo + borrado en cada arranque si la encontraba).
  const src = fs.readFileSync(path.join(SERVER, 'db.js'), 'utf8');
  assert.ok(!/faseW10-replica-mobilize-|antes-de-borrar/.test(src), 'sin el borrado al arrancar');
  // La puntualidad: solo SURA, por archivo; la escritura por API (agent_7) era de la réplica.
  assert.deepEqual(Object.keys(P.CAMPANAS), ['SURA']);
  assert.equal(P.guardarResumen, undefined);
  assert.equal(typeof P.cargarArchivo, 'function');
  assert.equal(typeof P.resumirSesiones, 'function');
});

test('la ruta del inventario de la réplica ya no existe (404, también para el administrador)', async () => {
  const r = await request(app).get('/api/wolkvox/replica-mobilize/inventario').set({ Authorization: 'Bearer ' + admin });
  assert.equal(r.status, 404);
});

test('MOBILIZE real: sigue programado a las 00:05, 7:00 y 13:00 (Colombia), con SU interruptor y SU lista', async () => {
  // El destino real no cambia.
  const real = D.DESTINOS.real;
  assert.equal(real.campana, 'MOBILIZE');
  assert.equal(real.operacion, 'MOBILIZE');
  assert.equal(real.interruptor, 'WOLKVOX_REAL_ACTIVO');
  assert.equal(real.modulos, 'WOLKVOX_REAL_MODULOS');
  assert.equal(real.desdeMes, '2026-11');
  assert.deepEqual([...real.modulosPermitidos], ['flujo_hora', 'cdr', 'encuesta', 'no_conectadas', 'abandonadas']);
  assert.deepEqual([...auto.HORAS_COLOMBIA], [0, 7, 13]);
  // Corre en las 3 franjas (4/12/2026: 00:05 = 05:05 UTC, 7:00 = 12:00 UTC, 13:00 = 18:00 UTC).
  const env = Object.assign({}, ENV_MOB, { WOLKVOX_REAL_ACTIVO: '1', WOLKVOX_REAL_MODULOS: '' });
  for (const [iso, franja] of [['2026-12-04T05:05:00Z', '2026-12-04 00 real'], ['2026-12-04T12:00:00Z', '2026-12-04 07 real'], ['2026-12-04T18:00:00Z', '2026-12-04 13 real']]) {
    const falso = crearFalso();
    await tick(new Date(iso), { env, fetchImpl: falso.fetch });
    assert.ok(falso.urls.length > 0, 'consultó a Wolkvox a las ' + franja);
    assert.ok(falso.urls.every((u) => apiDe(u) === 'skill_1'), 'solo el Flujo (la lista de módulos está vacía)');
    assert.ok(db.prepare('SELECT 1 FROM wolkvox_auto_corridas WHERE franja = ?').get(franja), 'quedó la corrida ' + franja);
  }
  // Fuera de esas franjas no corre (00:04, 9:00, 12:59 y 22:00 Colombia).
  for (const iso of ['2026-12-05T05:04:00Z', '2026-12-05T14:00:00Z', '2026-12-05T17:59:00Z', '2026-12-06T03:00:00Z']) {
    const falso = crearFalso();
    await tick(new Date(iso), { env, fetchImpl: falso.fetch });
    assert.equal(falso.urls.length, 0, 'no corre a las ' + iso);
  }
});

test('los interruptores viejos de la réplica (WOLKVOX_AUTO_ACTIVO, WOLKVOX_AUTO_MODULOS, WOLKVOX_LOGIN_ACTIVO) ya no encienden nada', async () => {
  const viejos = { WOLKVOX_AUTO_ACTIVO: '1', WOLKVOX_AUTO_MODULOS: 'flujo,flujo_hora,cdr,encuesta', WOLKVOX_LOGIN_ACTIVO: '1' };
  assert.equal(await auto.leerInterruptor(viejos), false, 'sin nombre, apagado (antes leía WOLKVOX_AUTO_ACTIVO)');
  assert.equal(await auto.leerInterruptor(viejos, undefined), false);
  // Con solo los viejos encendidos (sin WOLKVOX_REAL_ACTIVO), a las 7:00 no se consulta nada ni queda corrida del real.
  const falso = crearFalso();
  await tick(new Date('2026-12-07T12:00:00Z'), { env: Object.assign({}, ENV_MOB, viejos), fetchImpl: falso.fetch });
  assert.equal(falso.urls.length, 0);
  assert.equal(db.prepare("SELECT COUNT(*) n FROM wolkvox_auto_corridas WHERE franja LIKE '2026-12-07 07%'").get().n, 0);
  // Ningún destino los usa.
  for (const d of Object.values(D.DESTINOS)) {
    assert.ok(!['WOLKVOX_AUTO_ACTIVO', 'WOLKVOX_LOGIN_ACTIVO'].includes(d.interruptor), d.clave);
    assert.notEqual(d.modulos, 'WOLKVOX_AUTO_MODULOS', d.clave);
  }
});

test('Eficacia: cada campaña usa solo su lista (sin el respaldo por réplica); MOBILIZE igual que siempre', () => {
  const ins = db.prepare(`INSERT INTO tipificaciones (campana, canal, agente, fecha, tipificacion, skill, createdAt) VALUES (?, 'LLAMADAS', 'Asesora Inventada', ?, ?, ?, ?)`);
  const ahora = new Date().toISOString();
  for (const c of ['MOBILIZE', INTERNA]) {
    ins.run(c, '2026-11-04', E.EFICACIA_CODIGOS_POSITIVOS.MOBILIZE[0], 'SKILL SAC 09DIC', ahora);
    ins.run(c, '2026-11-04', 'Consulta general inventada', 'SKILL SAC 09DIC', ahora);
    ins.run(c, '2026-11-04', E.EFICACIA_CODIGOS_POSITIVOS.MOBILIZE[0], 'LLAMADAS DE SALIDA', ahora); // la salida no cuenta
  }
  const mob = E.eficaciaPorMes(db, { campana: 'MOBILIZE', desde: '2026-11-04', hasta: '2026-11-04' });
  assert.deepEqual(mob.codigos, E.EFICACIA_CODIGOS_POSITIVOS.MOBILIZE);
  assert.deepEqual([mob.meses[0].contestadas, mob.meses[0].positivas, mob.meses[0].pct], [2, 1, 50]);
  assert.equal(R.replicaDe(db, INTERNA), 'MOBILIZE', 'la marca replicaDe sigue (la usan las réplicas de ORLANT y Aurora)');
  assert.deepEqual(E.eficaciaPorMes(db, { campana: INTERNA }), { codigos: null, meses: [] }, 'una interna ya no toma los códigos de MOBILIZE');
  assert.equal(E.eficaciaPorMes(db, { campana: 'ORLANT' }).codigos, null, 'una campaña sin lista sigue sin Eficacia');
});

test('replicaDe sigue igual para las réplicas que quedan (de la Fase A10)', () => {
  assert.equal(R.replicaDe(db, 'MOBILIZE'), null);
  assert.equal(R.replicaDe(db, 'ORLANT'), null);
  assert.equal(R.replicaDe(db, ''), null);
  assert.equal(R.replicaDe(db, 'ORLANT PRUEBAS API'), 'ORLANT');
  // Los reportes candidatos siguen en la lista cerrada de «Probar» (antes en faseA10-eficacia-replica).
  const { REPORTES } = require('../wolkvox');
  for (const k of ['skill_9', 'cdr_2', 'cdr_3', 'chat_13', 'diagram_1', 'ivr_1', 'diagram_5', 'cdr_5', 'chat_1']) assert.ok(REPORTES[k], k);
});
