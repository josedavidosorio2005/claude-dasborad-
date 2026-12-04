'use strict';
// retiro-04dic-replica-aurora.test.js — Retiro del 04/12/2026 (pedido del usuario): la réplica «CLINICA AURORA PRUEBAS
// API» se OCULTA para todos los roles (también el administrador completo) con un solo valor: `activo = 0` en su fila
// del registro de clientes (migración `ret04dic_retirar_replica_aurora_v1`). No se borra nada: su fila, su tablero, sus
// datos y su lista de agentes se quedan. La Aurora real («CLINICA AURORA») no cambia. Volver a mostrarla = `activo = 1`.
// Agentes y datos INVENTADOS.
const { test, after } = require('node:test');
const assert = require('node:assert/strict');
const { app, db, request, cleanup, tokenFor, MASTER_PASSWORD } = require('./helpers');
const { signToken } = require('../auth');
const reg = require('../clientes-registro');
const AG = require('../wolkvox-agentes');
const D = require('../wolkvox-destinos');

after(cleanup);

const R = 'CLINICA AURORA PRUEBAS API', AU = 'CLINICA AURORA';
const AGENTE = 'AGENTE INVENTADO RETIRO 04DIC';

function tokenDe(user, rol, perms) {
  db.prepare(
    "INSERT INTO users (nombre, user, rol, active, password_hash, perms, createdAt) VALUES (?, ?, ?, 1, 'x', ?, '2026-12-04')"
  ).run('Persona ' + user, user, rol, JSON.stringify(perms));
  const row = db.prepare('SELECT * FROM users WHERE user = ?').get(user);
  return signToken({ isMasterAdmin: false, userId: row.id, rol: row.rol, tokenVersion: row.token_version });
}
async function listas(token) {
  const r = await request(app).get('/api/dashboard/clientes').set('Authorization', 'Bearer ' + token);
  assert.equal(r.status, 200);
  return { clientes: r.body.clientes, listaClientes: r.body.listaClientes, campanasCalidad: r.body.campanasCalidad, registro: r.body.registro.map((c) => c.nombre) };
}
// Filas de la réplica en TODAS las tablas que tienen columna campana o cliente (para ver que nada se borra).
function filasDe(nombre) {
  const out = {};
  for (const { name } of db.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'").all()) {
    const cols = db.prepare('SELECT name FROM pragma_table_info(?)').all(name).map((c) => c.name);
    for (const c of ['campana', 'cliente', 'nombre']) {
      if (cols.includes(c)) out[name + '.' + c] = db.prepare('SELECT COUNT(*) n FROM "' + name + '" WHERE "' + c + '" = ?').get(nombre).n;
    }
  }
  return out;
}
const filaRegistro = (n) => db.prepare('SELECT * FROM clientes_registro WHERE nombre = ?').get(n);
const filaTablero = (n) => db.prepare('SELECT * FROM dashboards_config WHERE cliente = ?').get(n);
const activo = (v) => db.prepare('UPDATE clientes_registro SET activo = ? WHERE nombre = ?').run(v, R);

test('después de todas las migraciones la réplica queda retirada (activo = 0), interna, con su tablero; la Aurora real, activa', () => {
  assert.equal(db.prepare('SELECT 1 FROM schema_migrations WHERE name = ?').get('ret04dic_retirar_replica_aurora_v1') ? true : false, true);
  assert.equal(filaRegistro(R).activo, 0);
  assert.equal(reg.esCampanaRetirada(db, R), true);
  assert.equal(reg.esCampanaInterna(db, R), true, 'sigue interna');
  assert.equal(reg.replicaDe(db, R), AU);
  assert.ok(filaTablero(R), 'su tablero sigue en dashboards_config');
  assert.equal(filaTablero(R).activo, 1, 'el tablero no se tocó');
  assert.equal(filaRegistro(AU).activo, 1);
  assert.equal(reg.esCampanaRetirada(db, AU), false);
  for (const n of ['ORLANT', 'MOBILIZE', 'ORLANT PRUEBAS API', 'HOSPITAL LA MARIA', 'SURA']) assert.equal(reg.esCampanaRetirada(db, n), false, n);
  assert.equal(reg.esCampanaRetirada(db, 'NO EXISTE'), false);
  assert.equal(reg.esCampanaRetirada(db, ''), false);
});

test('la migración no borra nada de la réplica (fila, tablero, datos, lista de agentes) y no toca la Aurora real; es idempotente', (t) => {
  activo(1);
  t.after(() => activo(0));
  AG.guardar(db, R, { incluidos: [], agregar: [AGENTE] }, 'Prueba retiro 04/12');
  db.prepare("INSERT INTO calidad_nivel_servicio_diario (campana, fecha, skillName, totalLlamadas, contestadas, llamadasAbandonadas, createdAt) VALUES (?, '2026-12-01', 'LINEA INVENTADA', 10, 9, 1, '2026-12-04')").run(R);
  const antes = { filas: filasDe(R), tablero: filaTablero(R), agentes: JSON.stringify(AG.listar(db, R)), real: filaRegistro(AU), tableroReal: filaTablero(AU), filasReal: filasDe(AU) };
  const { retirarReplicaAuroraApi } = require('../db');
  retirarReplicaAuroraApi();
  assert.equal(filaRegistro(R).activo, 0, 'retirada');
  retirarReplicaAuroraApi(); // otra vez: no cambia nada
  assert.equal(filaRegistro(R).activo, 0);
  assert.deepEqual(filasDe(R), antes.filas, 'ninguna fila de la réplica se borró');
  assert.deepEqual(filaTablero(R), antes.tablero, 'su tablero, igual');
  assert.equal(JSON.stringify(AG.listar(db, R)), antes.agentes, 'su lista de agentes, igual');
  assert.ok(AG.listar(db, R).some((a) => a.nombre === AGENTE));
  assert.deepEqual(filaRegistro(AU), antes.real, 'la fila de la Aurora real, igual');
  assert.deepEqual(filaTablero(AU), antes.tableroReal, 'el tablero de la Aurora real, igual');
  assert.deepEqual(filasDe(AU), antes.filasReal, 'los datos de la Aurora real, iguales');
});

test('nadie la ve: ni el administrador completo, ni quien gestiona usuarios, ni alguien con el permiso metido a mano', async () => {
  const admin = signToken({ isMasterAdmin: true, rol: 'ADMIN' });
  const tokens = [admin, tokenDe('ret04aux', 'AUX_ADMIN', { gestionPermisos: true, editarUsuarios: true }),
    tokenDe('ret04cli', 'CLIENTES_DASH', { Dashboards: true, ['cliente_' + R]: true, cliente_ORLANT: true }),
    tokenDe('ret04sup', 'SUPERVISOR', { cargarDatos: true, ['campana_' + R]: true, ['supervisa_' + R]: true, campana_ORLANT: true })];
  for (const t of tokens) {
    const l = await listas(t);
    for (const [k, v] of Object.entries(l)) assert.ok(!v.includes(R), k + ' no trae la réplica');
  }
  const l = await listas(admin);
  for (const k of ['clientes', 'listaClientes', 'registro']) assert.ok(l[k].includes(AU), 'el administrador sigue viendo la Aurora real en ' + k);
  // Malla y Tickets eligen campaña del registro: tampoco la traen.
  const actorAdmin = { isMasterAdmin: true, rol: 'ADMIN' };
  assert.ok(!require('../malla').campanasDe(db, actorAdmin).includes(R));
  assert.ok(require('../malla').campanasDe(db, actorAdmin).includes(AU));
  assert.ok(!require('../tickets').campanasDe(db, actorAdmin).some((c) => c.valor === R));
});

test('no se abre su tablero ni su panel de Wolkvox (404); la Aurora real sigue igual', async () => {
  const H = { Authorization: 'Bearer ' + (await tokenFor('admin', MASTER_PASSWORD)) };
  assert.equal((await request(app).get('/api/dashboard/' + encodeURIComponent(R)).set(H)).status, 403);
  assert.equal((await request(app).get('/api/dashboard/ultima-actualizacion').query({ campana: R }).set(H)).status, 403);
  const real = await request(app).get('/api/dashboard/' + encodeURIComponent(AU)).set(H);
  assert.equal(real.status, 200);
  assert.ok(real.body.config && Array.isArray(real.body.config.layout.tabs) && real.body.config.layout.tabs.length > 0, 'el tablero de la Aurora real, con sus pestañas');
  for (const [met, ruta, cuerpo] of [
    ['get', '/api/wolkvox/estado', { campana: R }],
    ['get', '/api/wolkvox/agentes', { campana: R }],
    ['put', '/api/wolkvox/agentes', { campana: R, incluidos: [], agregar: ['OTRO AGENTE INVENTADO'] }],
    ['post', '/api/wolkvox/probar', { campana: R }],
    ['post', '/api/wolkvox/diagnostico-red', { campana: R }],
    ['post', '/api/wolkvox/auto/ejecutar', { campana: R, mes: '2026-10', modulo: 'flujo' }],
  ]) {
    const q = met === 'get' ? request(app).get(ruta).query(cuerpo).set(H) : request(app)[met](ruta).set(H).send(cuerpo);
    const r = await q;
    assert.equal(r.status, 404, met + ' ' + ruta + ': ' + JSON.stringify(r.body));
  }
  assert.ok(!AG.listar(db, R).some((a) => a.nombre === 'OTRO AGENTE INVENTADO'), 'su lista no cambió');
  assert.equal((await request(app).get('/api/wolkvox/agentes').query({ campana: AU }).set(H)).status, 200, 'la lista de la Aurora real sigue');
  const estadoReal = await request(app).get('/api/wolkvox/estado').query({ campana: AU }).set(H);
  assert.equal(estadoReal.status, 200, 'el panel de Wolkvox de la Aurora real sigue');
  // La programación de la Aurora real no depende de la réplica.
  assert.equal(D.campanaLista(db, D.DESTINOS.aurora_real), true);
  assert.equal(D.DESTINOS.aurora_real.campana, AU);
});

test('volver a mostrarla es cambiar un solo valor (activo = 1): reaparece en las listas, su tablero y su panel', async () => {
  activo(1);
  try {
    const admin = signToken({ isMasterAdmin: true, rol: 'ADMIN' });
    const l = await listas(admin);
    for (const k of ['clientes', 'listaClientes', 'registro']) assert.ok(l[k].includes(R), k + ' la trae otra vez');
    const H = { Authorization: 'Bearer ' + admin };
    assert.equal((await request(app).get('/api/dashboard/' + encodeURIComponent(R)).set(H)).status, 200);
    assert.equal((await request(app).get('/api/wolkvox/agentes').query({ campana: R }).set(H)).status, 200);
    // Sigue interna: quien gestiona usuarios no la ve.
    const aux = await listas(tokenDe('ret04aux2', 'AUX_ADMIN', { gestionPermisos: true }));
    assert.ok(!aux.clientes.includes(R) && !aux.registro.includes(R));
  } finally { activo(0); }
  assert.equal(reg.esCampanaRetirada(db, R), true);
});
