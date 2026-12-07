// faseP5-retiro-inventario.test.js — P5 de docs/plan-gh-sistemas-desde-cero.md (07/12/2026): el inventario anterior
// (Fases 369 a INV7) y el de inmuebles se retiran. Sus rutas responden 410; sus tablas y lo guardado NO se tocan.
'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { request, app, db, tokenFor, MASTER_PASSWORD } = require('./helpers');

const PUB = path.join(__dirname, '..', '..', 'public');
const TABLAS = ['activos', 'activos_actas', 'activos_agentes', 'activos_asignaciones', 'activos_estados', 'activos_historial', 'activos_listas', 'activos_textos', 'activos_tipos'];
const foto = () => JSON.stringify(TABLAS.map((t) => [t, db.prepare('SELECT * FROM ' + t).all()]));

test('toda ruta /activos/* responde 410 con el aviso (401 sin sesión) y no escribe nada', async () => {
  const auth = { Authorization: 'Bearer ' + (await tokenFor('admin', MASTER_PASSWORD)) };
  db.prepare("INSERT INTO activos (tipo, codigo, createdAt, updatedAt) VALUES ('TORRE', 'P5-INVENTADA', '2026-12-07', '2026-12-07')").run();
  const antes = foto();
  for (const [m, u] of [['get', ''], ['post', ''], ['put', '/1'], ['post', '/1/estado'], ['get', '/config'], ['get', '/resumen?ambito=inmuebles'], ['get', '/agentes'], ['post', '/agentes'],
    ['get', '/actas'], ['post', '/actas/1/firmada'], ['get', '/actas/1/firmada'], ['post', '/importar'], ['put', '/listas/sedes'], ['get', '/copia'], ['get', '/gh-personas'], ['delete', '/1']]) {
    const r = await request(app)[m]('/api/activos' + u).set(auth).send(m === 'get' ? undefined : {});
    assert.equal(r.status, 410, m + ' ' + u);
    assert.equal(r.body.codigo, 'retirado');
    assert.match(r.body.error, /Inventario de sistemas/);
    assert.equal((await request(app)[m]('/api/activos' + u).send(m === 'get' ? undefined : {})).status, 401, m + ' ' + u + ' sin sesión');
  }
  assert.equal(foto(), antes, 'las 9 tablas quedan igual');
});

test('las 9 tablas siguen existiendo, con los tipos de siempre', () => {
  const hay = db.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name LIKE 'activos%' ORDER BY name").all().map((t) => t.name);
  assert.deepEqual(hay, TABLAS);
  assert.deepEqual(db.prepare('SELECT codigo FROM activos_tipos ORDER BY orden').all().map((t) => t.codigo), ['TORRE', 'MONITOR', 'TECLADO', 'MOUSE', 'DIADEMA', 'PORTATIL', 'ADMINISTRABLE', 'SILLA', 'MESA', 'PAPELERA']);
});

test('arrancar otra vez no borra ni cambia lo guardado', () => {
  const antes = foto();
  require('../activos').crearTablas(db);
  assert.equal(foto(), antes);
  const src = fs.readFileSync(path.join(__dirname, '..', 'activos.js'), 'utf8');
  assert.doesNotMatch(src, /DROP TABLE|DELETE FROM/i);
});

test('menú: sin inmuebles; «Inventario de sistemas» abre el de Edwin', () => {
  const L = require(path.join(PUB, 'js', 'dashboards-logic.js'));
  for (const t of [L.dashTarjetasEntrada('ADMIN', true, true), L.dashTarjetasEntrada('SISTEMAS', false, false)]) {
    assert.ok(!t.some((x) => x.key === 'inmuebles' || /inmuebles/i.test(x.label)));
    assert.equal(t.find((x) => x.key === 'activos').accion, 'inventarioSistemasAbrir');
  }
});

test('la página ya no carga ni menciona el inventario anterior', () => {
  assert.ok(!fs.existsSync(path.join(PUB, 'js', 'activos.js')));
  const html = fs.readFileSync(path.join(PUB, 'index.html'), 'utf8');
  assert.doesNotMatch(html, /activos-overlay|js\/activos\.js|onclick="activos[A-Z]/);
  for (const f of fs.readdirSync(path.join(PUB, 'js')).filter((x) => x.endsWith('.js'))) {
    assert.doesNotMatch(fs.readFileSync(path.join(PUB, 'js', f), 'utf8'), /activos-overlay|activosAbrir|['"`]\/activos\b/, f);
  }
  for (const f of ['styles.css', 'paleta.css']) assert.doesNotMatch(fs.readFileSync(path.join(PUB, 'css', f), 'utf8'), /activos-overlay|modal-activos/, f);
});
