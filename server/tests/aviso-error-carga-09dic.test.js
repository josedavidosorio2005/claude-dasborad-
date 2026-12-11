// 09/12/2026 (OK del usuario): cuando la API FALLA, las pestañas del tablero muestran «No se pudo cargar, intenta de
// nuevo» con un botón Reintentar, distinto del «Sin datos» real. No cambia datos ni números: solo el aviso.
// Cada archivo del navegador se corre en un vm con una página falsa y la API fallando (o respondiendo vacío).
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const JS = path.join(__dirname, '..', '..', 'public', 'js');
const leer = (f) => fs.readFileSync(path.join(JS, f), 'utf8');
const generico = leer('dashboard-generic.js');
const TXT = 'No se pudo cargar, intenta de nuevo.';

// El bloque de ayudas del aviso, tal cual está en dashboard-generic.js.
function bloqueAyudas() {
  const ini = generico.indexOf("var GD_ERROR_CARGA_TXT");
  const fin = generico.indexOf('function _gdAvisoSinDatosMesHtml');
  assert.ok(ini > 0 && fin > ini, 'no encontré las ayudas del aviso');
  return generico.slice(ini, fin);
}

function pagina() {
  const els = {};
  const el = (id) => (els[id] = els[id] || { id, innerHTML: '', value: '', dataset: {}, style: {}, textContent: '',
    setAttribute() {}, querySelector() { return null; }, querySelectorAll() { return []; }, appendChild() {}, classList: { add() {}, remove() {}, toggle() {} } });
  return { els, document: { addEventListener() {}, getElementById: el, querySelector: () => null, querySelectorAll: () => [], createElement: () => el('x' + Math.random()) } };
}

function sandbox(archivos, api) {
  const pg = pagina();
  const llamadas = [];
  const sb = {
    console, URLSearchParams, Promise, Math, JSON, Number, String, Array, Object, Date, isNaN, encodeURIComponent,
    window: { location: { search: '' } }, document: pg.document,
    esc: (s) => String(s == null ? '' : s),
    showToast: () => {},
    avisoPendienteHtml: (et, msg) => '<div class="aviso-pendiente">' + msg + '</div>',
    apiRequest: (m, url) => { llamadas.push(url); return api(url); },
    _gd: { cliente: 'ORLANT', tab: 't1', config: { layout: { tabs: [{ key: 't1', panels: [] }] } } },
    _gdRenderPanel: () => {},
    gdMesesTarjetasActual: () => [], _gdMeses: () => [], gdAplicarFiltroMeses: (a) => a,
    totalTraficoCanalAplica: () => false, mesNombreLargo: (m) => m,
  };
  vm.createContext(sb);
  vm.runInContext(bloqueAyudas(), sb);
  archivos.forEach((f) => vm.runInContext(leer(f), sb));
  return { sb, els: pg.els, llamadas };
}

const falla = () => Promise.reject(new Error('Error 500'));
const vacio = (url) => Promise.resolve(/opciones/.test(url) ? { meses: [] } : []);

// [archivo, función del panel, panel, texto del «sin datos» real]
const CASOS = [
  ['total-trafico.js', '_totalTraficoRenderPanel', { campana: 'ORLANT' }, 'Sin tráfico cargado'],
  ['efectividad-citas.js', '_efectividadCitasRenderPanel', { campana: 'ORLANT' }, 'Sin Efectividad de citas'],
  ['salida.js', '_salidaRenderPanel', { campana: 'ORLANT' }, 'Sin datos de Llamadas y WhatsApp de salida'],
  ['inasistencia.js', '_inasistenciaRenderPanel', { campana: 'ORLANT' }, 'Sin inasistencia cargada'],
  ['efectividad-agendamiento.js', '_efectividadAgendamientoRenderPanel', { campana: 'ORLANT' }, null],
  ['agendas.js', '_agendasRenderPanel', { campana: 'ORLANT' }, 'Sin agendas cargadas'],
  ['tipificacion.js', '_tipificacionRenderPanel', { campana: 'ORLANT' }, 'Sin tipificación cargada'],
  ['trafico.js', '_traficoRenderPanel', { campana: 'ORLANT' }, null],
  ['trafico-whatsapp.js', '_traficoWppRenderPanel', { campana: 'ORLANT' }, null],
];

for (const [archivo, fn, panel, sinDatos] of CASOS) {
  test(`${archivo}: si la API falla, aviso «${TXT}» con Reintentar, y el fallo no queda guardado`, async () => {
    const { sb, els, llamadas } = sandbox([archivo], falla);
    try { await sb[fn](panel, 0); } catch (e) { assert.fail(`${fn} lanzó: ${e.message}`); }
    const html = els['gd-p0'].innerHTML;
    assert.match(html, /No se pudo cargar, intenta de nuevo\./);
    assert.match(html, /role="alert"/);
    assert.match(html, /onclick="gdReintentarPanel\(0\)">Reintentar<\/button>/);
    assert.doesNotMatch(html, /Sin (datos|tráfico|agendas|inasistencia|tipificación|Efectividad)/);
    // Reintentar vuelve a preguntar al servidor (el fallo no se guardó como «sin datos»).
    const antes = llamadas.length;
    await sb[fn](panel, 0);
    assert.ok(llamadas.length > antes, 'el segundo intento no volvió a consultar');
  });
  if (sinDatos) {
    test(`${archivo}: sin datos de verdad sigue diciendo «${sinDatos}» (no el aviso de error)`, async () => {
      const { sb, els } = sandbox([archivo], vacio);
      await sb[fn](panel, 0);
      const html = els['gd-p0'].innerHTML;
      assert.ok(html.includes(sinDatos), html.slice(0, 200));
      assert.ok(!html.includes(TXT));
    });
  }
}

test('Llamadas únicas y de salida: cada mitad muestra el aviso con Reintentar si su consulta falla', async () => {
  const { sb, els } = sandbox(['llamadas-unicas.js'], falla);
  sb._llamadasUnicasTituloHtml = sb._llamadasUnicasTituloHtml || (() => '');
  await sb._llamadasUnicasRenderPanel({ campana: 'MOBILIZE' }, 0);
  for (const id of ['lu-ing-0', 'ls-sal-0']) {
    assert.match(els[id].innerHTML, /No se pudo cargar, intenta de nuevo\./, id);
    assert.match(els[id].innerHTML, /Reintentar/, id);
  }
  const v = sandbox(['llamadas-unicas.js'], vacio);
  await v.sb._llamadasUnicasRenderPanel({ campana: 'MOBILIZE' }, 0);
  assert.match(v.els['lu-ing-0'].innerHTML, /Sin llamadas únicas cargadas/);
  assert.match(v.els['ls-sal-0'].innerHTML, /Sin llamadas de salida cargadas/);
  assert.ok(!v.els['lu-ing-0'].innerHTML.includes(TXT));
});

test('gdReintentarPanel vuelve a dibujar solo ese panel de la pestaña abierta', () => {
  const { sb } = sandbox([], falla);
  const dibujados = [];
  sb._gdRenderPanel = (p, i) => dibujados.push([p.tipo, i]);
  sb._gd.config.layout.tabs[0].panels = [{ tipo: 'a' }, { tipo: 'b' }];
  sb.gdReintentarPanel(1);
  sb.gdReintentarPanel(7); // no existe: no hace nada
  assert.deepEqual(dibujados, [['b', 1]]);
});

test('Exportar: una consulta que falla deja «No se pudo cargar» en la hoja, nunca «Sin datos»', () => {
  const vacios = generico.match(/apiRequest\([^\n]*\)\s*\|\|\s*\[\];\s*\}catch\(e\)\{\}/g) || [];
  assert.deepEqual(vacios, [], 'quedó una consulta de la exportación que se traga el error');
  const n = (generico.match(/_gdAvisoErrorExport\(/g) || []).length;
  assert.ok(n >= 11, 'faltan avisos de error en la exportación: ' + n);
  assert.match(generico, /mensaje: 'No se pudo cargar, intenta de nuevo \(vuelve a exportar\)\.'/);
});

test('Estilo del aviso: colores del sistema de diseño y botón de 44 px', () => {
  const css = fs.readFileSync(path.join(JS, '..', 'css', 'styles.css'), 'utf8');
  assert.match(css, /\.gd-aviso-error\{[^}]*color:var\(--c-danger-text\);[^}]*background:var\(--c-danger-bg\)/);
  assert.match(css, /\.gd-aviso-error \.gd-reintentar\{min-height:44px;min-width:44px;\}/);
});
