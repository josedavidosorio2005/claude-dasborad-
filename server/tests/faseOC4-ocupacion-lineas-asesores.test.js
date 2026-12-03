// faseOC4-ocupacion-lineas-asesores.test.js — Fase OC4 (Edwin, 02/12/2026): pestaña Ocupación de ORLANT con una serie por
// línea («Clasificación de asesores») más el promedio general; abajo una gráfica de línea por asesor (sin la tabla ni
// «Días con dato»; «Ver datos» da la tabla); sin los usuarios excluidos (Fase OC5: lista en configuración). Datos INVENTADOS.
'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { request, app, db, tokenFor, MASTER_PASSWORD } = require('./helpers');
const L = require('../../public/js/trafico-logic.js');
const OC = require('../ocupacion');
const T = fs.readFileSync(path.join(__dirname, '..', '..', 'public', 'js', 'trafico.js'), 'utf8');

test('OC4: series por línea y promedio general, con la misma fórmula, meses y granularidad', () => {
  const f = [
    { fecha: '2026-11-03', agente: 'A', linea: '3P', ocupacion: 40, loginSeg: 3600 },
    { fecha: '2026-11-03', agente: 'B', linea: 'GENERAL', ocupacion: 20, loginSeg: 3600 },
    { fecha: '2026-11-04', agente: 'C', linea: null, ocupacion: 10, loginSeg: 3600 },
    { fecha: '2026-10-04', agente: 'A', linea: '3P', ocupacion: 90, loginSeg: 3600 },
  ];
  const s = L.ocupacionSeries(f, { granularidad: 'mes', meses: ['2026-11'] }, (x) => L.ocupacionLineaTexto(x.linea));
  assert.deepEqual(s.periodos, ['2026-11']);
  assert.deepEqual(s.series, [{ nombre: '3P', datos: [40] }, { nombre: 'General', datos: [20] }, { nombre: 'Sin línea', datos: [10] }]);
  assert.deepEqual(s.general, [23.3]);
  assert.equal(L.ocupacionLineaTexto('REGIMEN ESPECIALES'), 'Régimen especiales');
});

test('OC5: los excluidos salen de configuración (OCUPACION_EXCLUIDOS), sin nombres en el código', async () => {
  const antes = process.env.OCUPACION_EXCLUIDOS;
  process.env.OCUPACION_EXCLUIDOS = ['Usuario Ficticio Uno; USUARIO FICTÍCIO  DOS', 'USUARIO TRES'].join(String.fromCharCode(10));
  try {
    OC.cargarDia(db, { campana: 'ORLANT', fecha: '2026-09-11', filas: [
      { agenteId: '1', agente: ' usuario ficticio uno ', ocupacion: 50, loginSeg: 3600 },
      { agenteId: '2', agente: 'Usuario Ficticio Dos', ocupacion: 50, loginSeg: 3600 },
      { agenteId: '3', agente: 'Usuario Tres', ocupacion: 50, loginSeg: 3600 },
      { agenteId: '4', agente: 'ASESORA OC5', ocupacion: 20, loginSeg: 3600 }] });
    const enLista = OC.listar(db, 'ORLANT').filter((f) => f.fecha === '2026-09-11').map((f) => f.agente);
    assert.deepEqual(enLista, ['ASESORA OC5'], 'con o sin tildes, mayúsculas o espacios');
    const t = await tokenFor('admin', MASTER_PASSWORD);
    const r = await request(app).get('/api/calidad/ocupacion?campana=ORLANT').set('Authorization', 'Bearer ' + t);
    assert.deepEqual(r.body.filter((f) => f.fecha === '2026-09-11').map((f) => f.agente), ['ASESORA OC5']);
    assert.equal(db.prepare("SELECT COUNT(*) n FROM wolkvox_ocupacion WHERE campana = 'ORLANT' AND fecha = '2026-09-11'").get().n, 4, 'no se borra nada de la base');
    delete process.env.OCUPACION_EXCLUIDOS;
    assert.equal(OC.listar(db, 'ORLANT').filter((f) => f.fecha === '2026-09-11').length, 4, 'sin configuración no excluye a nadie');
  } finally { if (antes === undefined) delete process.env.OCUPACION_EXCLUIDOS; else process.env.OCUPACION_EXCLUIDOS = antes; }
  assert.equal(L.ocupacionCuenta({ agente: 'ASESORA DE ORLANT', loginSeg: 100 }), true);
  assert.equal(L.ocupacionCuenta({ agente: 'Pruebas', loginSeg: 100 }), false);
  assert.equal(L.OCUPACION_EXCLUIDOS, undefined, 'el navegador ya no trae la lista');
  assert.ok(require('../secrets').SSM_KEYS.includes('OCUPACION_EXCLUIDOS'));
});

test('OC4: la API devuelve la línea de «Clasificación de asesores»', async () => {
  db.prepare("INSERT OR REPLACE INTO asesor_clasificacion (campana, agente, linea, updatedAt) VALUES ('ORLANT', 'ASESORA OC4', '3P', '2026-12-02')").run();
  OC.cargarDia(db, { campana: 'ORLANT', fecha: '2026-09-10', filas: [{ agenteId: '9', agente: 'Asesora OC4 ', ocupacion: 33, loginSeg: 3600 }, { agenteId: '8', agente: 'SIN LINEA OC4', ocupacion: 11, loginSeg: 3600 }] });
  const t = await tokenFor('admin', MASTER_PASSWORD);
  const r = await request(app).get('/api/calidad/ocupacion?campana=ORLANT').set('Authorization', 'Bearer ' + t);
  const de = (n) => r.body.find((f) => f.fecha === '2026-09-10' && f.agente.trim().toUpperCase() === n);
  assert.equal(de('ASESORA OC4').linea, '3P', 'mismo asesor aunque cambien mayúsculas o espacios');
  assert.equal(de('SIN LINEA OC4').linea, null);
});

test('OC4: pantalla: gráfica por línea y gráfica de línea por asesor con leyenda; sin la tabla ni «Días con dato»', () => {
  assert.ok(T.includes("gdGraficaHtml('Ocupación de llamadas por línea'"));
  assert.ok(T.includes("<canvas id=\"tv-canvas-ocup-as-'+i+'\""), 'gráfica por asesor');
  assert.ok(T.includes("serie('Promedio general', porLinea.general"), 'promedio general');
  assert.ok(!T.includes('Días con dato'), 'sin la columna Días con dato');
  assert.ok(!T.includes('tv-ocup-tabla-'), 'sin la tabla (la da «Ver datos»)');
  assert.ok(T.includes("o.plugins.legend = Object.assign({}, o.plugins.legend || {}, { display: true, position: 'bottom' });"), 'leyenda para mostrar u ocultar');
  assert.ok(T.includes("granularidad: estado.granularidad };") && T.includes("meses: estado.granularidad === 'anio' ? [] : mesesGraf"), 'respeta meses y granularidad');
});
