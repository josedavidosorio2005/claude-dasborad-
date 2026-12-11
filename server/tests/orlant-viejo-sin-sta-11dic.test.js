// orlant-viejo-sin-sta-11dic.test.js — pedido de Edwin (11/12/2026), con OK escrito del usuario: el STA del cliente pasó
// al ORLANT nuevo (sección «STA») y el ORLANT de siempre ya no destapa su pestaña «Gestión de la base STA». La ven los
// mismos roles en los dos tableros, así que se oculta para todos. Nada se borra y se devuelve con un solo valor.
'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.join(__dirname, '..', '..');
const SRC = fs.readFileSync(path.join(ROOT, 'public', 'js', 'orlant-sta-dashboard.js'), 'utf8');

async function destapar(enViejo) {
  const pedidos = [];
  const ctx = { module: undefined, console, Promise, apiRequest: (m, u) => { pedidos.push(u); return Promise.resolve({ hay: true }); } };
  vm.createContext(ctx);
  vm.runInContext(SRC.replace(/var STA_PESTANA_EN_TABLERO_VIEJO = (true|false);/, 'var STA_PESTANA_EN_TABLERO_VIEJO = ' + enViejo + ';'), ctx);
  const tabs = [{ key: 'flujo' }, { key: 'sta_gestion', oculta: true }];
  await ctx.staResumenDestapar(tabs);
  return { oculta: tabs[1].oculta, pedidos };
}

test('el tablero de siempre ya no destapa «Gestión de la base STA» (ni pregunta /hay), aunque haya base STA', async () => {
  assert.match(SRC, /^var STA_PESTANA_EN_TABLERO_VIEJO = false;$/m);
  const r = await destapar(false);
  assert.equal(r.oculta, true);
  assert.deepEqual(r.pedidos, []);
});

test('se devuelve con un solo valor: en true vuelve a destaparse como antes', async () => {
  const r = await destapar(true);
  assert.equal(r.oculta, false);
  assert.deepEqual(r.pedidos, ['/orlant/sta/hay']);
});

test('no se borra nada: la pestaña, su panel y su exportación siguen; el STA sigue en el nuevo y «Gestión STA» no cambia', () => {
  const db = fs.readFileSync(path.join(ROOT, 'server', 'db.js'), 'utf8');
  assert.match(db, /const tab = \{ key: 'sta_gestion', label: 'Gestión de la base STA', oculta: true, panels: \[\{ tipo: 'sta_resumen_panel'/);
  const gd = fs.readFileSync(path.join(ROOT, 'public', 'js', 'dashboard-generic.js'), 'utf8');
  assert.match(gd, /if\(p\.tipo === 'sta_resumen_panel'\)\{ _staResumenRenderPanel\(p, i\); return; \}/);
  assert.match(gd, /_gdExportarStaResumen\(p, i\)/);
  const nuevo = fs.readFileSync(path.join(ROOT, 'public', 'js', 'orlant-nuevo.js'), 'utf8');
  assert.match(nuevo, /apiRequest\('GET', '\/orlant\/sta\/hay'\)/);
  assert.match(nuevo, /staMontarCliente\(el\)/);
  const sta = fs.readFileSync(path.join(ROOT, 'public', 'js', 'orlant-sta.js'), 'utf8');
  assert.ok(!/STA_PESTANA_EN_TABLERO_VIEJO/.test(sta), '«Gestión STA» no depende del interruptor');
});
