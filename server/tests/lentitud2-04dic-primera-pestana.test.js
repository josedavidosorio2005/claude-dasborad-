// lentitud2-04dic-primera-pestana.test.js — Lentitud 04/12, parte 2 (punto 3): la primera pestaña del tablero
// se dibuja apenas llegan SUS datos (Tráfico de Llamadas y umbrales), sin esperar las demás peticiones; al
// terminar, el tablero queda igual que antes (pestañas, meses, pestaña elegida). Configuraciones INVENTADAS.
'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const SRC = fs.readFileSync(path.join(__dirname, '..', '..', 'public', 'js', 'dashboard-generic.js'), 'utf8');
function cuerpo(firma) {
  const i = SRC.indexOf(firma);
  assert.ok(i !== -1, firma + ' existe');
  return SRC.slice(i, SRC.indexOf('\n}\n', i) + 2);
}
function cargar(ctx) {
  vm.createContext(ctx);
  ['function _gdPrimeraPestanaTemprana()', 'function _gdMesesDeCargas()', 'function _gdMesesTraficoLlamadas(campanas)', 'function _gdFirmaPestana()']
    .forEach((f) => vm.runInContext(cuerpo(f), ctx));
  return ctx;
}
const base = (layout, cliente) => ({
  _gd: { cliente: cliente || 'CLIENTE X', config: { layout }, cargas: {} },
  GD_TABS_BOTON_APARTE: ['lineas_internas'],
  gdPanelOculto: (p) => !!(p && p.oculto === true),
});
const traf = { key: 'trafico', panels: [{ tipo: 'trafico_combo' }] };

test('Se adelanta solo la primera pestaña (contando las ocultas), visible, sin indicadores arriba y solo con Tráfico de Llamadas', () => {
  let c = cargar(base({ kpis: [], tabs: [traf, { key: 'wpp', panels: [{ tipo: 'trafico_whatsapp_combo' }] }] }));
  assert.equal(c._gdPrimeraPestanaTemprana().key, 'trafico');
  // Una pestaña oculta por delante puede destaparse al llegar sus datos: entonces se espera todo, como antes.
  c = cargar(base({ kpis: [], tabs: [{ key: 'agendas', oculta: true, panels: [{ tipo: 'agendas_panel' }] }, traf] }));
  assert.equal(c._gdPrimeraPestanaTemprana(), null);
  // Primera pestaña oculta (cliente sin datos), con indicadores arriba o con otro tipo de panel: se espera todo.
  c = cargar(base({ kpis: [], tabs: [Object.assign({ oculta: true }, traf)] }));
  assert.equal(c._gdPrimeraPestanaTemprana(), null);
  c = cargar(base({ kpis: [{ titulo: 'K' }], tabs: [traf] }));
  assert.equal(c._gdPrimeraPestanaTemprana(), null);
  c = cargar(base({ kpis: [], tabs: [{ key: 'mix', panels: [{ tipo: 'trafico_combo' }, { tipo: 'tipificacion_panel' }] }] }));
  assert.equal(c._gdPrimeraPestanaTemprana(), null);
  // Un panel oculto (Fase 332) no cuenta.
  c = cargar(base({ kpis: [], tabs: [{ key: 'trafico', panels: [{ tipo: 'trafico_combo' }, { tipo: 'tipificacion_panel', oculto: true }] }] }));
  assert.equal(c._gdPrimeraPestanaTemprana().key, 'trafico');
  // Con orden propio del cliente (pestanasOrdenCliente), manda ese orden.
  c = base({ kpis: [], tabs: [{ key: 'calidad', panels: [{ tipo: 'calidad_monitoreos_panel' }] }, traf] });
  c.pestanasOrdenCliente = (tabs) => tabs.slice().reverse();
  assert.equal(cargar(c)._gdPrimeraPestanaTemprana().key, 'trafico');
});

test('Meses provisionales: los de las cargas y los de Tráfico de Llamadas; la firma cambia si cambian meses o filtros', () => {
  const c = cargar(Object.assign(base({ kpis: [], tabs: [traf] }), { _trafico: { 'CLIENTE X': { filas: [{ fecha: '2026-10-03' }, { fecha: '2026-11-01' }] } } }));
  c._gd.cargas = { s1: [{ periodo: '2026-09' }], s2: [{ periodo: '2026-09' }, { periodo: '2026-10' }] };
  assert.deepEqual([...c._gdMesesDeCargas()].sort(), ['2026-09', '2026-10']);
  assert.deepEqual([...c._gdMesesTraficoLlamadas({ 'CLIENTE X': true })], ['2026-10-03', '2026-11-01']);
  assert.equal(c._gdMesesTraficoLlamadas({ OTRO: true }).length, 0); // (arreglos de otro contexto vm)
  c._gd.periodos = ['2026-10', '2026-11']; c._gd.mesesSel = []; c._gd.compSel = ''; c._gd.vistaSel = '';
  const f = c._gdFirmaPestana();
  assert.equal(c._gdFirmaPestana(), f);
  c._gd.periodos = ['2026-09', '2026-10', '2026-11'];
  assert.notEqual(c._gdFirmaPestana(), f, 'llegó un mes de otra fuente: se vuelve a dibujar');
  c._gd.periodos = ['2026-10', '2026-11']; c._gd.mesesSel = ['2026-11'];
  assert.notEqual(c._gdFirmaPestana(), f, 'la persona eligió un mes mientras cargaba');
});

test('El flujo de _gdBootstrap: dibujo temprano, final igual que antes y sin redibujar si nada cambió', () => {
  const boot = cuerpo('async function _gdBootstrap(conservar)');
  // Solo al abrir (no al «Actualizar datos»), apenas terminan Tráfico de Llamadas y los umbrales.
  assert.match(boot, /var tabTemprana = conservar \? null : _gdPrimeraPestanaTemprana\(\);/);
  assert.match(boot, /Promise\.all\(\[tareaUmbrales\.catch\(function\(\)\{\}\), tareaUltimaActualizacion\]\.concat\(Object\.keys\(tareasTrafico\)/, 'también «Última actualización» (cabecera): sin ella las pestañas saltaban');
  assert.match(boot, /if\(bootstrapListo \|\| _gd\.generacion !== generacion\) return;/);
  // Al terminar todo: mismos cálculos de siempre (meses, pestañas visibles, pestaña elegida)...
  assert.match(boot, /await Promise\.all\(tareasBootstrap\);\n  bootstrapListo = true;/);
  assert.match(boot, /var tabSel = \(conservar && visibles\.some\(function\(t\)\{ return t\.key === conservar\.tab; \}\)\) \? conservar\.tab : \(visibles\[0\] \? visibles\[0\]\.key : null\);/);
  assert.match(boot, /if\(!temprano\)\{\n    switchGenericTab\(tabSel\);/);
  // ... y si la pestaña ya estaba dibujada, solo se redibuja si cambió la firma.
  assert.match(boot, /switchGenericTab\(tabSel, \{ anterior: temprano\.key, siIgual: temprano\.key === tabSel \? temprano\.firma : null \}\);/);
  const sw = cuerpo('function switchGenericTab(key, op)');
  assert.match(sw, /var redibujar = !\(op\.siIgual && op\.siIgual === _gdFirmaPestana\(\) && document\.getElementById\('gd-panels'\)\.children\.length\);/);
  assert.match(sw, /if\(anterior !== key && typeof _gdMesesAlCambiarTab === 'function'\) _gdMesesAlCambiarTab\(anterior, key\);/);
});
