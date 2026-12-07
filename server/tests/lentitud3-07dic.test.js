'use strict';
// lentitud3-07dic.test.js — Rendimiento de las pestañas (pedido del usuario, 07/12/2026), sin cambiar lo que se ve:
//  a) «Última actualización» (la espera el primer dibujo de cada tablero) entra a la caché de datos: por usuario y se
//     vacía cuando cambia un dato de cualquiera de sus 24 tablas (todas tienen disparadores de datos_version);
//  b) los umbrales se piden una sola vez al abrir un tablero (antes, el tablero y Calidad los pedían dos veces);
//     la pantalla Umbrales los olvida al cargar, guardar o borrar.
// Datos INVENTADOS.
const { test, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { app, db, request, cleanup, tokenFor, MASTER_PASSWORD } = require('./helpers');
const { RUTAS } = require('../cache-datos');
const { FUENTES } = require('../ultima-actualizacion');
const dbMod = require('../db');

after(cleanup);

const disparadores = (t) => db.prepare("SELECT name FROM sqlite_master WHERE type = 'trigger' AND tbl_name = ? AND name LIKE 'dv_%'").all(t).length;

test('a) las 24 tablas de «Última actualización» tienen sus disparadores de datos_version (la caché se vacía con cualquier dato nuevo)', () => {
  dbMod.asegurarDatosVersion();
  assert.ok(FUENTES.length >= 24);
  for (const f of FUENTES) {
    assert.ok(!dbMod.TABLAS_SIN_VERSION_DATOS.includes(f.tabla), f.tabla + ' no puede quedar fuera de datos_version');
    const existe = db.prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = ?").get(f.tabla);
    if (existe) assert.equal(disparadores(f.tabla), 3, f.tabla);
  }
});

test('a) «Última actualización» sale de la caché la segunda vez y cambia en cuanto llega un dato nuevo', async () => {
  assert.ok(RUTAS.some((r) => r.test('/dashboard/ultima-actualizacion')));
  const H = { Authorization: 'Bearer ' + (await tokenFor('admin', MASTER_PASSWORD)) };
  const pedir = () => request(app).get('/api/dashboard/ultima-actualizacion').query({ campana: 'ORLANT' }).set(H);
  const original = db.prepare;
  let n = 0;
  db.prepare = function (sql) {
    if (/ORDER BY id DESC LIMIT 1/.test(String(sql))) n++;
    return original.apply(this, arguments);
  };
  try {
    const r1 = await pedir();
    assert.equal(r1.status, 200);
    assert.ok(n > 0, 'la primera vez calcula');
    n = 0;
    const r2 = await pedir();
    assert.equal(r2.status, 200);
    assert.equal(n, 0, 'la segunda sale de la caché');
    assert.deepEqual(r2.body, r1.body);
    db.prepare("INSERT INTO calidad_nivel_servicio_diario (campana, fecha, skillName, totalLlamadas, contestadas, llamadasAbandonadas, createdAt) VALUES ('ORLANT', '2026-12-05', 'SKILL FICTICIA LENT3', 5, 5, 0, '07/12/2026 20:00:00')").run();
    n = 0;
    const r3 = await pedir();
    assert.equal(r3.status, 200);
    assert.ok(n > 0, 'un dato nuevo vacía la caché');
    assert.equal(r3.body.fechaColombia, '07/12/2026 15:00:00', 'la fecha del dato nuevo (20:00 UTC = 15:00 en Colombia)');
  } finally {
    db.prepare = original;
  }
});

test('a) la caché no salta los permisos: sin sesión sigue en 401', async () => {
  const r = await request(app).get('/api/dashboard/ultima-actualizacion').query({ campana: 'ORLANT' });
  assert.equal(r.status, 401);
});

// Saca de dashboard-generic.js el bloque de los umbrales y lo corre con un apiRequest falso.
function cargarUmbrales() {
  const src = fs.readFileSync(path.join(__dirname, '..', '..', 'public', 'js', 'dashboard-generic.js'), 'utf8');
  const ini = src.indexOf('var _gdUmbrales = [];');
  const fin = src.indexOf('// Identificador de metrica', ini);
  assert.ok(ini > 0 && fin > ini, 'bloque de umbrales encontrado');
  const llamadas = [];
  const ctx = { Date, falla: false };
  ctx.apiRequest = async (m, p) => { llamadas.push(m + ' ' + p); if (ctx.falla) throw new Error('x'); return [{ metrica: 'm' }]; };
  vm.createContext(ctx);
  vm.runInContext(src.slice(ini, fin), ctx);
  return { ctx, llamadas };
}

test('b) al abrir un tablero los umbrales se piden una sola vez (tablero y Calidad comparten la petición)', async () => {
  const { ctx, llamadas } = cargarUmbrales();
  const [a, b] = await Promise.all([ctx._gdCargarUmbrales(), ctx._gdCargarUmbrales()]);
  assert.deepEqual(llamadas, ['GET /umbrales']);
  assert.equal(a, b);
  assert.equal(JSON.stringify(a), '[{"metrica":"m"}]');
  await ctx._gdCargarUmbrales();
  assert.equal(llamadas.length, 1, 'dentro de los 3 s se reusa');
});

test('b) la pantalla Umbrales los olvida (un cambio se ve al instante) y un error no se queda guardado', async () => {
  const { ctx, llamadas } = cargarUmbrales();
  await ctx._gdCargarUmbrales();
  ctx._gdUmbralesOlvidar();
  await ctx._gdCargarUmbrales();
  assert.equal(llamadas.length, 2, 'después de olvidar se piden otra vez');
  ctx._gdUmbralesOlvidar();
  ctx.falla = true;
  assert.equal(JSON.stringify(await ctx._gdCargarUmbrales()), '[]', 'si falla, sin umbrales (como antes)');
  ctx.falla = false;
  await ctx._gdCargarUmbrales();
  assert.equal(llamadas.length, 4, 'tras un error se vuelve a pedir');
  const umbralesJs = fs.readFileSync(path.join(__dirname, '..', '..', 'public', 'js', 'umbrales.js'), 'utf8');
  assert.match(umbralesJs, /async function renderUmbralesSection\(\)\{\s*if\(typeof _gdUmbralesOlvidar === 'function'\) _gdUmbralesOlvidar\(\);/);
});
