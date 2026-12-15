// faseE2-orlant-meses-por-pestana.test.js — Fase E2 (Edwin, reunión 02/12/2026): en ORLANT el filtro de meses sale
// del encabezado (quedaba olvidado) y va DENTRO de cada pestaña (como SURA y Calidad), con selección múltiple:
// Todos, uno o varios meses. Cada pestaña recuerda los suyos. STA, Calidad y Equidad quedan como estaban. Las
// tarjetas de arriba (ingresadas, contestadas, abandono) siguen a los meses de la pestaña abierta.
'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const L = require('../../public/js/mes-global-logic.js');
const G = fs.readFileSync(path.join(__dirname, '..', '..', 'public', 'js', 'dashboard-generic.js'), 'utf8');
const seed = require('../dashboard-config-seed');

test('Fase E2: ORLANT, la Aurora real (Fase AUR1) y, desde el 15/12, MOBILIZE y HLM usan meses por pestaña', () => {
  for (const c of ['ORLANT', 'CLINICA AURORA', 'MOBILIZE', 'HOSPITAL LA MARIA', 'HOSPITAL LA MARIA - CASTILLA', 'HOSPITAL LA MARIA - SEDE 33']) assert.equal(L.gdMesesPorPestanaCliente(c), true, c);
  for (const c of ['CLINICA AURORA PRUEBAS API', 'SURA', 'ORLANT PRUEBAS API', 'mobilize', '']) assert.equal(L.gdMesesPorPestanaCliente(c), false, c);
});

test('Fase E2: las 8 pestañas pedidas llevan el filtro; STA, Calidad y Equidad no', () => {
  const t = (tipo) => ({ panels: [{ tipo }] });
  for (const tipo of ['trafico_combo', 'trafico_whatsapp_combo', 'total_trafico_panel', 'salida_panel', 'agendas_panel', 'inasistencia_panel', 'efectividad_citas_panel', 'efectividad_agendamiento_panel', 'tipificacion_panel']) {
    assert.equal(L.gdTabConMesesPropios('ORLANT', t(tipo)), true, tipo);
  }
  for (const tipo of ['sta_resumen_panel', 'calidad_kpis', 'calidad_resumen_panel', 'calidad_monitoreos_panel', 'equidad_panel']) {
    assert.equal(L.gdTabConMesesPropios('ORLANT', t(tipo)), false, tipo);
  }
  assert.equal(L.gdTabConMesesPropios('SURA', t('trafico_combo')), false, 'otro cliente: igual que antes');
});

test('Fase E2: las pestañas reales de ORLANT (semilla) quedan como pidió Edwin', () => {
  const cfg = seed.CONFIGS.find((c) => c.cliente === 'ORLANT');
  assert.ok(cfg, 'semilla de ORLANT');
  const tabs = (cfg.layout || cfg).tabs || [];
  const con = tabs.filter((tb) => L.gdTabConMesesPropios('ORLANT', tb)).map((tb) => tb.key);
  for (const k of ['trafico', 'trafico_whatsapp', 'salida', 'agendamiento', 'tipificacion', 'inasistencia', 'efectividad']) if (tabs.some((tb) => tb.key === k)) assert.ok(con.includes(k), k);
  for (const k of ['sta', 'calidad']) assert.ok(!con.includes(k), k);
});

test('Fase E2: selección múltiple (Todos, uno o varios meses)', () => {
  assert.deepEqual(L.gdMesesAlternar([], '2026-11'), ['2026-11']);
  assert.deepEqual(L.gdMesesAlternar(['2026-11'], '2026-09'), ['2026-09', '2026-11']);
  assert.deepEqual(L.gdMesesAlternar(['2026-09', '2026-11'], '2026-11'), ['2026-09']);
  assert.deepEqual(L.gdMesesAlternar(['2026-09', '2026-11'], ''), [], 'Todos limpia la selección');
});

test('Fase E2: el encabezado se oculta en ORLANT y cada pestaña dibuja y recuerda sus meses', () => {
  assert.ok(G.includes("if(wrap && wrap.style) wrap.style.display = (typeof _gdMesesPorPestana === 'function' && _gdMesesPorPestana()) ? 'none' : 'flex';"), 'MESES del encabezado oculto en ORLANT');
  assert.ok(G.includes("var html = (typeof gdMesesPestanaHtml === 'function' ? gdMesesPestanaHtml(tab) : '') + subtabsHtml;"), 'la barra de meses va dentro de la pestaña');
  assert.ok(G.includes('aria-label="Meses de esta pestaña"') && G.includes('aria-pressed='), 'accesible: grupo y botones con estado');
  assert.ok(G.includes("if(anterior !== key && typeof _gdMesesAlCambiarTab === 'function') _gdMesesAlCambiarTab(anterior, key);"), 'al cambiar de pestaña se ponen sus meses');
  assert.ok(G.includes("_gd.mesesPorTab[_gd.tab] = _gdMeses().slice();"), 'cada pestaña guarda los suyos');
  assert.ok(G.includes("if(mesBtn) gdMesesPestanaClick(mesBtn.dataset.gdmes);"));
});

test('Fase E2: las tarjetas (ingresadas, contestadas, abandono) responden al filtro de la pestaña', () => {
  // Las tarjetas leen _gd.mesesSel (gdMesesTarjetasActual); el clic en un mes repinta tarjetas y pestaña.
  const clic = G.slice(G.indexOf('function gdMesesPestanaClick'), G.indexOf('function gdMesesPestanaClick') + 400);
  assert.ok(clic.includes('_gd.mesesSel = gdMesesAlternar(_gdMeses(), mes);') && clic.includes('_gdMesDesdeMeses();'));
  const mdm = G.slice(G.indexOf('function _gdMesDesdeMeses'), G.indexOf('function _gdMesDesdeMeses') + 400);
  assert.ok(mdm.includes('renderGenericKpis();') && mdm.includes('renderGenericTab(_gd.tab);'));
  const cambio = G.slice(G.indexOf('function _gdMesesAlCambiarTab'), G.indexOf('function _gdMesesAlCambiarTab') + 900);
  assert.ok(cambio.includes('renderGenericKpis();'), 'al cambiar de pestaña, las tarjetas siguen a sus meses');
  global._gd = { mesesSel: ['2026-10', '2026-11'], periodos: ['2026-11', '2026-10', '2026-09'] };
  assert.deepEqual(L.gdMesesTarjetasActual(), ['2026-10', '2026-11']);
  delete global._gd;
});

// 15/12/2026 (pedido del usuario): MOBILIZE y Hospital La María dejan el MESES del encabezado y usan los botones de mes de
// ORLANT y Aurora, con el mismo visual (gdMesesPestanaHtml). Su pestaña de Calidad queda sin botones, como en ORLANT.
test('15/12: MOBILIZE (semilla) lleva los botones de mes en sus pestañas, menos Calidad', () => {
  const cfg = seed.CONFIGS.find((c) => c.cliente === 'MOBILIZE');
  assert.ok(cfg, 'semilla de MOBILIZE');
  const tabs = (cfg.layout || cfg).tabs || [];
  const con = tabs.filter((tb) => L.gdTabConMesesPropios('MOBILIZE', tb)).map((tb) => tb.key);
  for (const k of ['flujo', 'llamadas_unicas', 'flujo_hora', 'tipificacion', 'encuesta']) if (tabs.some((tb) => tb.key === k)) assert.ok(con.includes(k), k);
  assert.ok(!con.includes('calidad'), 'calidad sin botones');
  for (const c of ['HOSPITAL LA MARIA - CASTILLA', 'HOSPITAL LA MARIA - SEDE 33']) {
    assert.equal(L.gdTabConMesesPropios(c, { key: 'trafico', panels: [{ tipo: 'trafico_combo' }] }), true, c);
    assert.equal(L.gdTabConMesesPropios(c, { key: 'calidad', panels: [{ tipo: 'calidad_monitoreos_panel' }] }), false, c);
  }
});
