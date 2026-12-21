// orlant-agendas-mes-21dic.test.js — pedido de Edwin (21/12/2026): ORLANT nuevo › Agendas con el filtro por mes de Tráfico
// Inbound (filtra las cifras, las gráficas y las listas) y los botones «Por día / Por mes». Datos INVENTADOS.
'use strict';
const { test, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const L = require('../../public/js/orlant-nuevo-logic.js');
Object.assign(globalThis, L, require('../../public/js/orlant-nuevo-svg.js'));
globalThis.window = globalThis.window || { addEventListener() {} };
globalThis.document = globalThis.document || { getElementById: () => null, querySelector: () => null, body: { style: {} } };
const ON = require('../../public/js/orlant-nuevo.js');

const agd = [
  ['2026-10-05', '3P', 'ANA PRUEBA', 10], ['2026-10-06', 'GENERAL', 'BETO PRUEBA', 5],
  ['2026-11-02', '3P', 'ANA PRUEBA', 7], ['2026-11-03', 'GENERAL', 'CARLA PRUEBA', 4], ['2026-11-04', 'GENERAL', 'CARLA PRUEBA', 1],
  ['2026-12-01', '3P', 'BETO PRUEBA', 2],
];
const agx = {
  sede: [['2026-10', '3P', 'SEDE NORTE', 10], ['2026-10', 'GENERAL', 'SEDE SUR', 5], ['2026-11', '3P', 'SEDE NORTE', 7], ['2026-11', 'GENERAL', 'SEDE SUR', 5], ['2026-12', '3P', 'SEDE NORTE', 2]],
  esp: [['2026-10', '3P', 'AUDIOLOGIA', 15], ['2026-11', '3P', 'FONIATRIA', 12]], ent: [['2026-11', '3P', 'EPS UNO', 12]],
};
const F = (s, d) => ({ s, d, i: 10, a: 9, b: 1, n10: null, n20: null, n30: null, asa: null, ata: null, aht: null });
beforeEach(() => {
  ON._on.agd.mes = null; ON._on.agd.meses = []; ON._on.f.anio = '2026';
  ON.onIniciar({ call: [F('CALL INBOUND ORLANT 3P', '2026-12-01'), F('CALL INBOUND ORLANT GENERAL', '2026-12-01')], mot: [], ocu: [], agd, wpp: [], wppSoloMes: [], wans: [], motw: [], agw: [], tmw: [], chatsInfo: {}, ocw: [], agx,
    ina: { mes: [], sede: [], esp: [], ent: [] }, agendaCodigos: [], salida: { call: [], wpp: [], tmo: [], sim: { filas: [], chats: [] }, nc: { a: [], r: [], t: [] } } });
});

test('lógica: el periodo es un año o una lista de meses, también para sede, especialidad y entidad', () => {
  assert.deepEqual(L.onMesesAgendas({ agd }), ['2026-10', '2026-11', '2026-12']);
  assert.equal(L.onAgendas(agd, '2026', ['3P', 'GENERAL'], ['3P', 'GENERAL'], false).total, 29);
  assert.equal(L.onAgendas(agd, ['2026-11'], ['3P', 'GENERAL'], ['3P', 'GENERAL'], false).total, 12);
  assert.equal(L.onAgendas(agd, ['2026-10', '2026-12'], ['3P', 'GENERAL'], ['3P', 'GENERAL'], true).serie.length, 2);
  assert.equal(L.onAgendas(agd, ['2025-01'], ['3P'], ['3P'], false), null);
  assert.deepEqual(L.onAgendasPor(agx.sede, ['2026-11'], ['3P', 'GENERAL']).map((x) => [x.valor, x.n]), [['SEDE NORTE', 7], ['SEDE SUR', 5]]);
  assert.deepEqual(L.onAgendasPor(agx.sede, '2026', ['3P', 'GENERAL']).map((x) => [x.valor, x.n]), [['SEDE NORTE', 19], ['SEDE SUR', 10]]);
});

test('sin mes elegido: todo el año, como antes, con el filtro y los botones a la vista', () => {
  const h = ON.onAgendasHtml();
  assert.match(h, /<span>Mes<\/span>/);
  assert.match(h, /data-on-agdm="__todos" checked/);
  assert.equal((h.match(/data-on-agdm="2026-/g) || []).length, 3);
  assert.match(h, /data-on-agdper="dia" class="on" aria-pressed="true">Por día/);
  assert.match(h, /data-on-agdper="mes" class="" aria-pressed="false">Por mes/);
  assert.match(h, /Todas las líneas · 2026 ·/);
  assert.match(h, /Promedio por día \(6 días\)/);
  assert.ok(!/ on(?:click|change|input)=/.test(h), 'sin manejadores en línea');
});

test('con un mes elegido cambia toda la sección: cifras, gráficas, asesores y listas', () => {
  ON._on.agd.meses = ['2026-11'];
  const h = ON.onAgendasHtml();
  assert.match(h, /Todas las líneas · Noviembre 2026 ·/);
  assert.match(h, /Promedio por día \(3 días\)/);
  assert.match(h, /CARLA PRUEBA/);
  assert.ok(!h.includes('BETO PRUEBA'), 'solo agendó en octubre y diciembre');
  assert.ok(h.includes('FONIATRIA') && !h.includes('AUDIOLOGIA'));
  assert.match(h, /data-on-agdm="2026-11" checked/);
});

test('un mes que ya no está en los datos no filtra; sin datos en la línea, el filtro sigue para poder salir', () => {
  ON._on.agd.meses = ['2024-01'];
  assert.match(ON.onAgendasHtml(), /Promedio por día \(6 días\)/);
  ON._on.agd.meses = ['2026-12'];
  ON._on.f.lineas = ['CALL INBOUND ORLANT GENERAL'];
  const h = ON.onAgendasHtml();
  assert.match(h, /No hay citas agendadas para Diciembre 2026/);
  assert.match(h, /data-on-accion="agd-limpiar"/);
});
