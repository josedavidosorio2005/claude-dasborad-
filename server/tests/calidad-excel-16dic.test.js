// calidad-excel-16dic.test.js — 16/12/2026: «Exportar › Excel» de la pestaña Calidad salía vacío («Workbook is empty») donde
// solo está el panel de monitoreos (MOBILIZE, Aurora y HLM). Ahora exporta lo que se ve, con los mismos filtros y en lista
// cerrada: nunca lo que el cliente no recibe, y los nombres de asesor solo a quien los ve en pantalla. Datos inventados.
'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const XLSX = require('../../public/js/vendor/xlsx-0.20.3.full.min.js');
const privacidad = require('../privacidad-cliente');

const PUB = (f) => fs.readFileSync(path.join(__dirname, '..', '..', 'public', 'js', f), 'utf8');
const SECRETOS = ['OBS-SECRETA', 'EVALUADOR-SECRETO', 'CAUSA-SECRETA', 'MOTIVO-ESCRITO', 'CODIGO-GESTION', '3001234567'];
const mon = (id, asesor, fecha, puntaje, answers) => ({ id, campana: 'X', asesor, fecha, puntaje, answers, idLlamada: 'LL-' + id, telefono: '3001234567',
  codificacion: 'CODIGO-GESTION', evaluador: 'EVALUADOR-SECRETO', observaciones: 'OBS-SECRETA', extras: { motivo: 'MOTIVO-ESCRITO', causa: 'CAUSA-SECRETA' } });
const DATOS = () => [
  mon(1, 'ana_ficticia', '2026-12-02', 100, { 1: 'SI', 2: 'SI' }),
  mon(2, 'ana_ficticia', '2026-12-05', 60, { 1: 'SI', 2: 'NO' }),
  mon(3, 'beto_ficticio', '2026-12-04', 75.5, { 1: 'NO', 2: 'SI' }),
  mon(4, 'beto_ficticio', '2026-11-04', 10, { 1: 'NO', 2: 'NO' }),
];

function montar({ rol = 'ADMIN', visible = false, monitoreos = DATOS(), asesores = null, tab } = {}) {
  const els = {};
  const ctx = {
    console, esc: (x) => String(x == null ? '' : x), textoFormatoNombre: (x) => String(x).replace(/_/g, ' ').toUpperCase(),
    document: { getElementById: (id) => (els[id] = els[id] || { id, innerHTML: '', style: {}, querySelector: () => null }), addEventListener() {}, querySelector: () => null, querySelectorAll: () => [] },
    currentUser: { rol }, LISTAS_REGISTRO: { asesorVisibleCliente: visible ? ['X'] : [] }, _gdMeses: () => [],
  };
  vm.createContext(ctx);
  for (const f of ['calidad-nombre-clave.js', 'calidad-analisis-logic.js', 'calidad-equipo-logic.js']) vm.runInContext(PUB(f), ctx);
  vm.runInContext("function _caPill(c){return c.t;} function _caPct(n){return n+'%';} function _caTieneNo(m){return Object.keys(m.answers||{}).some(function(k){return m.answers[k]==='NO';});}", ctx);
  vm.runInContext(PUB('calidad-panel.js'), ctx);
  ctx._cmpGraficas = () => {};
  ctx.CAL_PLANTILLAS_TODAS = [{ id: 1, campana: 'X', nombre: 'Plantilla X', principal: true, items: [{ n: 1, label: 'Saludo' }, { n: 2, label: '=Cierre', critico: true }] }];
  ctx.CAL_DB = { X: { monitoreos } };
  ctx._cmpFiltro = { X: { clave: 'todos', meses: ['2026-12'], asesores, q: '' } };
  ctx._cmpRender({ tipo: 'calidad_monitoreos_panel', campana: 'X', mesesPropios: true }, 0);
  // El recorrido real de la pestaña (_gdDatosPanelesTab), tal como está en dashboard-generic.js.
  const gd = PUB('dashboard-generic.js').replace(/\r\n/g, '\n');
  const ini = gd.indexOf('async function _gdDatosPanelesTab(){');
  ctx.gdPanelOculto = (p) => p.oculto === true;
  ctx._gdExportarCalidad = () => [{ titulo: 'Calidad', tipo: 'tabla', filas: [{ a: 1 }] }];
  ctx._gd = { tab: 'calidad', config: { layout: { tabs: [{ key: 'calidad', panels: tab || [{ tipo: 'calidad_monitoreos_panel', campana: 'X' }] }] } } };
  vm.runInContext(gd.slice(ini, gd.indexOf('\n}\n', ini) + 3), ctx);
  return ctx;
}
const exportar = async (ctx) => JSON.parse(JSON.stringify(await ctx._gdDatosPanelesTab()));
const hoja = (hojas, t) => (hojas.find((h) => h.titulo === t) || {}).filas;

test('sesión interna: exporta lo que se ve (tarjetas, meses, clasificación, asesores, ítems y llamadas del mes elegido)', async () => {
  const h = await exportar(montar());
  assert.deepEqual(h.map((x) => x.titulo), ['Calidad - Resumen', 'Calidad - Por mes', 'Calidad - Clasificación', 'Calidad - Por asesor', 'Calidad - Ítems afectados', 'Calidad - Llamadas con fallas']);
  assert.deepEqual(hoja(h, 'Calidad - Resumen'), [{ Meses: 'Diciembre 2026', 'Asesores elegidos': 'Todos', Plantilla: 'Plantilla X', 'Monitoreos calificados': 3,
    'Promedio general (%)': 78.5, 'Clasificación': 'No crítico', 'Con fallos en ítems críticos': 1, 'Asesores evaluados': 2 }]);
  assert.deepEqual(hoja(h, 'Calidad - Por asesor').map((f) => [f.Asesor, f.Monitoreos, f['Calificación definitiva (%)'], f['Fallos críticos']]), [['ANA FICTICIA', 2, 80, 1], ['BETO FICTICIO', 1, 75.5, 0]]);
  assert.deepEqual(hoja(h, 'Calidad - Llamadas con fallas'), [
    { Fecha: '2026-12-05', Asesor: 'ANA FICTICIA', 'ID llamada': 'LL-2', 'Nota (%)': 60, 'Ítems afectados': '2. =Cierre' },
    { Fecha: '2026-12-04', Asesor: 'BETO FICTICIO', 'ID llamada': 'LL-3', 'Nota (%)': 75.5, 'Ítems afectados': '1. Saludo' }], 'noviembre no sale: no está elegido');
  for (const s of SECRETOS) assert.ok(!JSON.stringify(h).includes(s), 'ni al usuario interno: ' + s);
});

test('cuenta de cliente que no ve asesores: ni nombres ni seudónimos, ni la hoja por asesor', async () => {
  const h = await exportar(montar({ rol: 'CLIENTES_DASH', monitoreos: privacidad.monitoreosParaCliente(DATOS(), true) }));
  const txt = JSON.stringify(h);
  assert.deepEqual(h.map((x) => x.titulo), ['Calidad - Resumen', 'Calidad - Por mes', 'Calidad - Clasificación', 'Calidad - Ítems afectados', 'Calidad - Llamadas con fallas']);
  assert.ok(!/ficticia|ficticio/i.test(txt) && !/"Asesor"|Asesores elegidos/.test(txt));
  for (const s of SECRETOS) assert.ok(!txt.includes(s), s);
  // Aunque al navegador le llegara de más, el archivo tampoco lo lleva.
  const demas = JSON.stringify(await exportar(montar({ rol: 'CLIENTES_DASH' })));
  for (const s of SECRETOS.concat('ficticia', 'FICTICIA')) assert.ok(!demas.includes(s), s);
});

test('cliente con los asesores visibles (asesorVisibleCliente): los ve también en el Excel', async () => {
  const h = await exportar(montar({ rol: 'CLIENTES_DASH', visible: true, monitoreos: privacidad.monitoreosParaCliente(DATOS(), false) }));
  assert.equal(hoja(h, 'Calidad - Por asesor').length, 2);
});

test('sigue el filtro de asesor; sin datos, una hoja con el aviso en español; el libro se puede escribir', async () => {
  const uno = await exportar(montar({ asesores: ['beto_ficticio'] }));
  assert.equal(hoja(uno, 'Calidad - Resumen')[0]['Monitoreos calificados'], 1);
  assert.equal(hoja(uno, 'Calidad - Resumen')[0]['Asesores elegidos'], 'BETO FICTICIO');
  for (const vacio of [montar({ monitoreos: [] }), montar({ asesores: [] })]) {
    assert.deepEqual(await exportar(vacio), [{ titulo: 'Calidad', tipo: 'aviso', filas: [], mensaje: 'Sin monitoreos de Calidad para el filtro actual.' }]);
  }
  const wb = XLSX.utils.book_new();
  for (const h of uno) { assert.ok(h.titulo.length <= 31, h.titulo); XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(h.filas), h.titulo); }
  assert.ok(XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' }).length > 1000);
});

test('si la pestaña ya exporta las tarjetas de antes (calidad_kpis visible), no cambia', async () => {
  const p = { tipo: 'calidad_monitoreos_panel', campana: 'X' };
  assert.deepEqual((await exportar(montar({ tab: [{ tipo: 'calidad_kpis', campana: 'X' }, p] }))).map((x) => x.titulo), ['Calidad']);
  assert.equal((await exportar(montar({ tab: [{ tipo: 'calidad_kpis', campana: 'X', oculto: true }, p] })))[0].titulo, 'Calidad - Resumen');
});
