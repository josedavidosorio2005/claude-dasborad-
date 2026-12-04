'use strict';
// lentitud-04dic-cache.test.js — Lentitud de los tableros (pedido del usuario, 04/12/2026; eligió los puntos 1, 4 y 7):
//  1) las escrituras de las tablas de la app de STA ya no suben datos_version, así no vacían la caché de los tableros
//     (y sus disparadores viejos se quitan al arrancar, sin tocar datos);
//  4) los JS/CSS pedidos con el ?v= de este proceso se guardan un año e inmutables; index.html, sin caché;
//  7) Total tráfico entra a la caché de datos (por usuario, se vacía cuando cambian los datos).
// Datos INVENTADOS.
const { test, after } = require('node:test');
const assert = require('node:assert/strict');
const { app, db, request, cleanup, tokenFor, MASTER_PASSWORD } = require('./helpers');
const { signToken } = require('../auth');
const dbMod = require('../db');
const { RUTAS } = require('../cache-datos');

after(cleanup);

const STA = ['sta_cargas', 'sta_casos', 'sta_config', 'sta_gestiones'];
const version = () => db.prepare('SELECT n FROM datos_version WHERE id = 1').get().n;
const disparadores = (t) => db.prepare("SELECT name FROM sqlite_master WHERE type = 'trigger' AND tbl_name = ? AND name LIKE 'dv_%' ORDER BY name").all(t).map((r) => r.name);
require('../orlant-sta').asegurarTablas(db);

// Cuenta las consultas a SQLite que nombran alguna de las tablas de Total tráfico (para saber si la respuesta salió de la caché).
function contarConsultas(fn) {
  const original = db.prepare;
  let n = 0;
  db.prepare = function (sql) {
    if (/calidad_nivel_servicio_diario|trafico_whatsapp/.test(String(sql))) n++;
    return original.apply(this, arguments);
  };
  return Promise.resolve().then(fn).finally(() => { db.prepare = original; }).then(() => n);
}
const insFlujo = db.prepare("INSERT INTO calidad_nivel_servicio_diario (campana, fecha, skillName, totalLlamadas, contestadas, llamadasAbandonadas, createdAt) VALUES ('ORLANT', ?, 'CALL INBOUND ORLANT 3P', ?, ?, 0, '2026-12-04')");

test('punto 1: las tablas de STA no tienen disparadores de datos_version; las demás tablas de datos sí', () => {
  for (const t of STA) {
    assert.ok(dbMod.TABLAS_SIN_VERSION_DATOS.includes(t), t);
    assert.deepEqual(disparadores(t), [], t);
  }
  assert.deepEqual(disparadores('calidad_nivel_servicio_diario'), ['dv_calidad_nivel_servicio_diario_delete', 'dv_calidad_nivel_servicio_diario_insert', 'dv_calidad_nivel_servicio_diario_update']);
});

test('punto 1: los disparadores viejos de STA (como los de producción) se quitan al arrancar, sin tocar datos', () => {
  db.prepare("INSERT INTO sta_config (campana, tipis, efectivas, columnas, updatedAt) VALUES ('CAMPANA FICTICIA LENT', '[]', '[]', '[]', 'x')").run();
  for (const t of STA) for (const op of ['insert', 'update', 'delete']) {
    db.exec(`CREATE TRIGGER IF NOT EXISTS dv_${t}_${op} AFTER ${op.toUpperCase()} ON ${t} BEGIN UPDATE datos_version SET n = n + 1 WHERE id = 1; END`);
  }
  assert.equal(disparadores('sta_casos').length, 3, 'como en producción antes del cambio');
  const filas = db.prepare('SELECT COUNT(*) n FROM sta_config').get().n;
  dbMod.asegurarDatosVersion();
  dbMod.asegurarDatosVersion(); // idempotente
  for (const t of STA) assert.deepEqual(disparadores(t), [], t);
  assert.equal(db.prepare('SELECT COUNT(*) n FROM sta_config').get().n, filas, 'no toca datos');
  assert.equal(disparadores('calidad_nivel_servicio_diario').length, 3, 'las demás tablas conservan los suyos');
});

test('punto 1: codificar en STA no cambia datos_version; cargar datos de un tablero sí', () => {
  const v0 = version();
  db.prepare("INSERT INTO sta_casos (campana, numero, datos) VALUES ('ORLANT', 'CASO-FICTICIO-1', '{}')").run();
  db.prepare("INSERT INTO sta_gestiones (campana, numero, fg, asesora, tipi, origen, createdAt) VALUES ('ORLANT', 'CASO-FICTICIO-1', '2026-12-04', 'ASESORA FICTICIA', 'TIPI_FICTICIA', 'prueba', 'x')").run();
  db.prepare("UPDATE sta_casos SET datos = '{\"x\":1}' WHERE numero = 'CASO-FICTICIO-1'").run();
  db.prepare("DELETE FROM sta_gestiones WHERE numero = 'CASO-FICTICIO-1'").run();
  assert.equal(version(), v0, 'STA no vacía la caché de los tableros');
  insFlujo.run('2026-12-01', 10, 9);
  assert.ok(version() > v0, 'un dato de tablero sí');
});

test('punto 7: Total tráfico entra a la caché de datos; punto 1: una codificación de STA no la vacía; un dato nuevo sí', async () => {
  assert.ok(RUTAS.some((r) => r.test('/calidad/total-trafico/mensual')));
  const H = { Authorization: 'Bearer ' + (await tokenFor('admin', MASTER_PASSWORD)) };
  const pedir = () => request(app).get('/api/calidad/total-trafico/mensual').query({ campana: 'ORLANT' }).set(H);
  let primera;
  assert.ok(await contarConsultas(async () => { primera = await pedir(); }) > 0, 'la primera vez calcula');
  assert.equal(primera.status, 200);
  let segunda;
  assert.equal(await contarConsultas(async () => { segunda = await pedir(); }), 0, 'la segunda sale de la caché');
  assert.equal(segunda.text, primera.text);
  db.prepare("INSERT INTO sta_gestiones (campana, numero, fg, asesora, tipi, origen, createdAt) VALUES ('ORLANT', 'CASO-FICTICIO-2', '2026-12-04', 'ASESORA FICTICIA', 'TIPI_FICTICIA', 'prueba', 'x')").run();
  assert.equal(await contarConsultas(pedir), 0, 'después de codificar en STA, sigue en caché');
  insFlujo.run('2026-12-02', 20, 18);
  let nueva;
  assert.ok(await contarConsultas(async () => { nueva = await pedir(); }) > 0, 'un dato nuevo vacía la caché');
  assert.notEqual(nueva.text, primera.text, 'y la respuesta trae el dato nuevo');
});

test('punto 7: la caché es por usuario: quien no tiene acceso a ORLANT sigue recibiendo 403', async () => {
  db.prepare("INSERT INTO users (nombre, user, rol, active, password_hash, perms, createdAt) VALUES ('Persona Lentitud', 'lent04', 'SUPERVISOR', 1, 'x', ?, '2026-12-04')").run(JSON.stringify({ campana_MOBILIZE: true }));
  const u = db.prepare("SELECT * FROM users WHERE user = 'lent04'").get();
  const H = { Authorization: 'Bearer ' + signToken({ isMasterAdmin: false, userId: u.id, rol: u.rol, tokenVersion: u.token_version }) };
  assert.equal((await request(app).get('/api/calidad/total-trafico/mensual').query({ campana: 'ORLANT' }).set(H)).status, 403);
});

test('punto 4: JS y CSS con el ?v= de este proceso, un año e inmutables; sin ?v= o con otro, 5 minutos; index.html sin caché', async () => {
  const raiz = await request(app).get('/');
  assert.equal(raiz.headers['cache-control'], 'no-cache');
  const build = (await request(app).get('/api/health')).body.buildId;
  assert.ok(raiz.text.includes('js/cargas.js?v=' + build) && raiz.text.includes('css/styles.css?v=' + build), 'el índice usa el ?v= de este proceso');
  for (const ruta of ['/js/cargas.js', '/css/styles.css']) {
    const con = await request(app).get(ruta + '?v=' + build);
    assert.equal(con.status, 200);
    assert.equal(con.headers['cache-control'], 'public, max-age=31536000, immutable', ruta);
    for (const q of ['', '?v=1', '?v=' + build + '0', '?v=' + build + '&v=' + build]) {
      assert.equal((await request(app).get(ruta + q)).headers['cache-control'], 'public, max-age=300', ruta + q);
    }
  }
  assert.equal((await request(app).get('/index.html?v=' + build)).headers['cache-control'], 'no-cache', 'el índice nunca se guarda');
  const img = await request(app).get('/img/marca/isotipo-color.png?v=' + build);
  assert.equal(img.status, 200);
  assert.equal(img.headers['cache-control'], 'public, max-age=604800', 'las imágenes, igual que antes');
});
