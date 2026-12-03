// faseOC4-ocupacion-lineas-asesores.test.js — Fase OC4 (Edwin, 02/12/2026) y OC6 (Edwin, 03/12/2026, revierte la parte
// por línea): pestaña Ocupación de ORLANT con la ocupación general por mes y una línea con los asesores en el eje X y su
// % encima (sin «Días con dato»; «Ver datos» da la tabla); solo el filtro de meses; sin los usuarios excluidos (Fase OC5: lista en configuración). Datos INVENTADOS.
'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { request, app, db, tokenFor, MASTER_PASSWORD } = require('./helpers');
const L = require('../../public/js/trafico-logic.js');
const OC = require('../ocupacion');
const T = fs.readFileSync(path.join(__dirname, '..', '..', 'public', 'js', 'trafico.js'), 'utf8');

test('OC6: general por mes y por asesor del período, solo con el filtro de meses (misma fórmula)', () => {
  const f = [
    { fecha: '2026-11-03', agente: 'Asesora A', ocupacion: 40, loginSeg: 3600 },
    { fecha: '2026-11-04', agente: 'Asesora A', ocupacion: 60, loginSeg: 3600 },
    { fecha: '2026-11-03', agente: 'Asesor B', ocupacion: 20, loginSeg: 3600 },
    { fecha: '2026-10-04', agente: 'Asesora A', ocupacion: 90, loginSeg: 3600 },
  ];
  const nov = L.ocupacionAgregar(f, { meses: ['2026-11'], granularidad: 'mes' });
  assert.deepEqual(nov.serie.map((x) => [x.periodo, x.promedio]), [['2026-11', 40]]);
  assert.deepEqual(nov.porAsesor.map((x) => [x.agente, x.promedio]), [['Asesor B', 20], ['Asesora A', 50]], 'un punto por asesor');
  const todos = L.ocupacionAgregar(f, { meses: [], granularidad: 'mes' });
  assert.deepEqual(todos.serie.map((x) => x.periodo), ['2026-10', '2026-11'], 'Todos = todos los meses, en el tiempo');
  assert.equal(L.ocupacionSeries, undefined, 'sin series por línea');
  assert.equal(L.ocupacionLineaTexto, undefined, 'sin agrupación por línea');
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

test('OC6: pantalla: ocupación general por mes, asesores en el eje X con su %, solo el filtro de meses', () => {
  assert.ok(T.includes("gdGraficaHtml('Ocupación de llamadas',"), 'gráfica general');
  assert.ok(!T.includes('Ocupación de llamadas por línea') && !T.includes('porLinea') && !T.includes("'Promedio general'"), 'sin la agrupación por línea');
  assert.ok(T.includes("labels: v.porAsesor.map(function(a){ return a.agente; })"), 'asesores (nombre completo) en el eje X');
  assert.ok(T.includes("{ autoSkip: false, maxRotation: 60, minRotation: 45 }"), 'todos los nombres en el eje X');
  assert.ok(T.includes('data-ver-datos-col="Asesor"'), '«Ver datos»: columna Asesor');
  assert.ok(T.includes("wrapAs.style.minWidth = (v.porAsesor.length * TRAFICO_OCUP_PX_ASESOR) + 'px'") && T.includes('<div class="gd-tabla-scroll"><div class="aurora-chart-wrap" id="tv-ocup-as-wrap-'), 'OC6b: en el celular se desplaza a lo ancho');
  assert.ok(T.includes('tension: 0, fill: false'), 'OC6b: línea recta, sin curvas que bajen entre puntos');
  assert.ok(fs.readFileSync(path.join(__dirname, '..', '..', 'public', 'js', 'dashboard-generic.js'), 'utf8').includes('el.dataset.verDatosCol'), 'Ver datos lee la columna del canvas');
  assert.ok(T.includes("display: true, align: 'top', anchor: 'end', formatter: fmt"), '% encima de cada punto');
  assert.ok(T.includes("ocupacionAgregar(filas, { meses: _gdMeses().slice(), granularidad: 'mes' })"), 'solo el filtro de meses, por mes');
  assert.ok(T.includes("host.classList.toggle('tv-solo-meses', soloMeses)"), 'se esconden los demás filtros (línea, fechas, granularidad)');
  const CSS = fs.readFileSync(path.join(__dirname, '..', '..', 'public', 'css', 'styles.css'), 'utf8');
  assert.ok(CSS.includes('.tv-solo-meses .trafico-filtros,.tv-solo-meses .gd-filtros-toggle,.tv-solo-meses [id^="tv-rango-"]{display:none !important;}'), 'también el botón «Filtros (N)» del celular');
  assert.ok(!T.includes('Días con dato') && !T.includes('tv-ocup-tabla-'), 'sin «Días con dato» ni tabla fija («Ver datos» la da)');
  assert.ok(!T.includes('TRAFICO_NOTA_OCUPACION') && !T.includes('OCCUPANCY): (tiempo'), 'Fase E9 (Edwin, 03/12): sin la nota explicativa de la fórmula');
});
