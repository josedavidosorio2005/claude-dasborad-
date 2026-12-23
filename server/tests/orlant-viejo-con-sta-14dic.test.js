// orlant-viejo-con-sta-14dic.test.js — pedido de Edwin (reunión del 14/12/2026): «Gestión de la base STA» vuelve a
// verse en el ORLANT de siempre, sin quitarla del ORLANT nuevo (sección «STA»). Reemplaza a orlant-viejo-sin-sta-11dic
// (que la ocultaba). Los roles no cambian: la pestaña se destapa solo si /orlant/sta/hay dice que hay base STA, y esa
// ruta sigue con sus permisos (admin completo y SUPERVISOR, CLIENTES_DASH y GERENCIA con ORLANT).
'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.join(__dirname, '..', '..');
const SRC = fs.readFileSync(path.join(ROOT, 'public', 'js', 'orlant-sta-dashboard.js'), 'utf8');
const TOT = fs.readFileSync(path.join(ROOT, 'public', 'js', 'orlant-totales.js'), 'utf8'); // 22/12: Inasistencia y Ordenamiento 3P

// `tot`: qué tienen Inasistencia y Ordenamiento 3P (aquí, nada); con datos lo prueba orlant-totales-pantalla-22dic.
async function destapar(hay, tot) {
  const pedidos = [];
  const ctx = { module: undefined, console, Promise, apiRequest: (m, u) => { pedidos.push(m + ' ' + u); return Promise.resolve(u === '/orlant/sta/hay' ? { hay } : tot || { ina: false, ord: false, correo: false }); } };
  vm.createContext(ctx);
  vm.runInContext(TOT + '\n' + SRC, ctx);
  const tabs = [{ key: 'flujo' }, { key: 'sta_gestion', label: 'Gestión de la base STA', oculta: true }];
  await ctx.staResumenDestapar(tabs);
  return { oculta: tabs[1].oculta, nombre: tabs[1].label, otra: tabs[0].oculta, pedidos };
}

test('el ORLANT de siempre vuelve a destapar «Gestión de la base STA» cuando hay base STA', async () => {
  assert.match(SRC, /^var STA_PESTANA_EN_TABLERO_VIEJO = true;$/m);
  const r = await destapar(true);
  assert.equal(r.oculta, false);
  assert.equal(r.otra, undefined, 'no toca otras pestañas');
  assert.equal(r.nombre, 'Gestión de la base STA', 'solo con la STA, su nombre de siempre');
  assert.deepEqual(r.pedidos, ['GET /orlant/sta/hay', 'GET /orlant/totales/hay'], 'solo pregunta si hay (sin bajar el resumen)');
});

test('sin base STA (o sin permiso) la pestaña sigue oculta', async () => {
  const r = await destapar(false);
  assert.equal(r.oculta, true);
  const ctx = { module: undefined, console, Promise, apiRequest: () => Promise.reject(new Error('403')) };
  vm.createContext(ctx);
  vm.runInContext(TOT + '\n' + SRC, ctx);
  const tabs = [{ key: 'sta_gestion', oculta: true }];
  await ctx.staResumenDestapar(tabs);
  assert.equal(tabs[0].oculta, true, 'un 403 de /hay no la destapa');
});

test('el ORLANT nuevo sigue con su «STA» y nada se borró: pestaña, panel, exportación y «Gestión STA» siguen', () => {
  const db = fs.readFileSync(path.join(ROOT, 'server', 'db.js'), 'utf8');
  assert.match(db, /const tab = \{ key: 'sta_gestion', label: 'Gestión de la base STA', oculta: true, panels: \[\{ tipo: 'sta_resumen_panel'/);
  const gd = fs.readFileSync(path.join(ROOT, 'public', 'js', 'dashboard-generic.js'), 'utf8');
  assert.match(gd, /if\(p\.tipo === 'sta_resumen_panel'\)\{ _staResumenRenderPanel\(p, i\); return; \}/);
  assert.match(gd, /_gdExportarStaResumen\(p, i\)/);
  const nuevo = fs.readFileSync(path.join(ROOT, 'public', 'js', 'orlant-nuevo.js'), 'utf8');
  assert.match(nuevo, /apiRequest\('GET', '\/orlant\/sta\/hay'\)/);
  assert.match(nuevo, /: k === 'sta' \? onStaHtml\(\) : onTotHuecoHtml\(\)/); // 21/12: con el diseño del tablero (orlant-nuevo-sta.js); 23/12: cada módulo, en su pestaña
  assert.match(nuevo, /\{ key: 'proactivas', label: 'STA y gestiones proactivas'/);
  const sta = fs.readFileSync(path.join(ROOT, 'public', 'js', 'orlant-sta.js'), 'utf8');
  assert.ok(!/STA_PESTANA_EN_TABLERO_VIEJO/.test(sta), '«Gestión STA» no depende del interruptor');
});
