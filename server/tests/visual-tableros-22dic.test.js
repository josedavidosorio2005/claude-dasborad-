// visual-tableros-22dic.test.js — 22/12/2026: los 11 fallos de docs/revision-visual-tableros.md y las dos mejoras (que en el
// teléfono se note que hay más pestañas, y que el mes de arriba sea el de adentro), arreglados en la pieza común.
'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const JS = (f) => fs.readFileSync(path.join(__dirname, '..', '..', 'public', 'js', f), 'utf8');
const CSS = fs.readFileSync(path.join(__dirname, '..', '..', 'public', 'css', 'styles.css'), 'utf8');
// Las funciones (y variables) de nivel superior con esos nombres, hasta su «}» en la columna 0.
function sacar(src, nombres) {
  return nombres.map((n) => {
    const m = new RegExp('^(?:function ' + n + '\\([\\s\\S]*?\\n\\}|var ' + n + ' = [^\\n]*|function ' + n + '\\([^\\n]*\\}$)', 'm').exec(src);
    assert.ok(m, 'falta ' + n);
    return m[0];
  }).join('\n');
}
function correr(codigo, extra) { const ctx = Object.assign({}, extra); vm.createContext(ctx); vm.runInContext(codigo, ctx); return ctx; }

// ── Gráficas de línea ──
const lineas = correr(sacar(JS('charts.js'), ['gdOpcionesGraficaLineas', 'GD_CIFRA_LINEA_ALTO', 'gdAlinearCifraLinea']));
const config = (datasets, options, type) => ({ type: type || 'line', data: { datasets }, options: options || {} });

test('líneas: el primer y el último punto dejan aire a los lados; barras, mixtas y horizontales quedan igual', () => {
  assert.equal(lineas.gdOpcionesGraficaLineas(config([{ data: [1] }, { data: [2] }])).options.scales.x.offset, true);
  assert.equal(lineas.gdOpcionesGraficaLineas(config([{ data: [1] }], { scales: { x: { offset: false } } })).options.scales.x.offset, false, 'si la gráfica lo pide, manda ella');
  for (const c of [config([{ data: [1] }], {}, 'bar'), config([{ type: 'bar', data: [1] }, { data: [2] }]), config([{ data: [1] }], { indexAxis: 'y' }), config([])]) {
    assert.equal((lineas.gdOpcionesGraficaLineas(c).options.scales || {}).x, undefined);
  }
});

test('líneas: la cifra va encima de su punto, y debajo solo en la línea más baja que tiene otra encima', () => {
  const c = lineas.gdOpcionesGraficaLineas(config([{ data: [1] }], { plugins: { datalabels: { align: 'top', offset: 2 } } }));
  assert.equal(c.options.plugins.datalabels.align, lineas.gdAlinearCifraLinea);
  assert.equal(c.options.plugins.datalabels.offset, 7, 'la cifra no tapa su punto');
  assert.equal(lineas.gdOpcionesGraficaLineas(config([{ data: [1] }], { plugins: { datalabels: { align: 'end' } } })).options.plugins.datalabels.align, 'end');
  // Un eje de 0 a 100 en 200 px, con el área de 0 a 200: 100 está arriba (0 px) y 0 abajo (200 px).
  const chart = (datasets) => ({ chartArea: { bottom: 200 }, data: { datasets }, scales: { y: { getPixelForValue: (v) => 200 - v * 2 } }, isDatasetVisible: (k) => !datasets[k].oculta });
  const lado = (datasets, k) => lineas.gdAlinearCifraLinea({ chart: chart(datasets), dataIndex: 0, datasetIndex: k });
  assert.equal(lado([{ data: [80] }, { data: [70] }], 0), 'top');
  assert.equal(lado([{ data: [80] }, { data: [70] }], 1), 'bottom', 'Total tráfico: 2.426 y 2.077 ya no se tapan');
  assert.equal(lado([{ data: [80] }], 0), 'top', 'una sola línea');
  assert.equal(lado([{ data: [80] }, { data: [5] }], 1), 'top', 'pegada al eje no cabe abajo');
  assert.equal(lado([{ data: [80], borderDash: [4, 4] }, { data: [70] }], 1), 'top', 'la meta punteada no cuenta');
  assert.equal(lado([{ data: [80], oculta: true }, { data: [70] }], 1), 'top', 'ni una línea apagada en la leyenda');
  assert.equal(lado([{ data: [null] }, { data: [70] }], 1), 'top');
  assert.equal(lado([{ data: [70] }, { data: [70] }], 0) + lado([{ data: [70] }, { data: [70] }], 1), 'bottomtop', 'dos iguales: una a cada lado');
});

test('líneas: todas las gráficas de los tableros pasan por ahí antes que por el ajuste del teléfono', () => {
  assert.match(JS('dashboard-generic.js'), /gdOpcionesGraficaLineas\(cfg\)[\s\S]{0,400}gdOpcionesGraficaMovil\(cfg/);
});

test('cifras sobre las barras: con fondo casi opaco, en claro y en oscuro', () => {
  const fondos = [...JS('charts.js').matchAll(/CHART_DL_BG\s*=[^;]*/g)].map((m) => m[0]).join(' ');
  const opacidad = [...fondos.matchAll(/rgba\([^)]*,\s*([\d.]+)\)/g)].map((m) => Number(m[1]));
  assert.ok(opacidad.length >= 2 && opacidad.every((o) => o >= 0.95), fondos);
});

// ── Teléfono ──
test('teléfono: los nombres pedidos salen todos si caben, aunque queden más parados', () => {
  const { gdOpcionesGraficaMovil } = require('../../public/js/filtros-movil-logic.js');
  const c = (n, ticks) => gdOpcionesGraficaMovil({ type: 'bar', data: { labels: Array(n).fill('Medicina general') }, options: { scales: { x: { ticks } } } }, 340).options.scales.x.ticks;
  assert.deepEqual(c(6, { autoSkip: false }), { autoSkip: false, maxRotation: 90 });
  assert.equal(c(30, { autoSkip: false }).autoSkip, true, 'si no caben, se saltan como siempre');
  assert.deepEqual(c(6, {}), { autoSkip: true, maxRotation: 45, minRotation: 0 });
});

test('teléfono: las cifras de líneas internas van giradas y con aire arriba; en el computador, igual que antes', () => {
  const { liEtiquetasBarras } = require('../../public/js/lineas-internas-logic.js');
  assert.deepEqual(liEtiquetasBarras(5, 300), { display: true, tamano: 10, rotacion: -90, aire: '45%' });
  assert.deepEqual(liEtiquetasBarras(5, 1100), { display: true, tamano: 12, rotacion: 0, aire: '15%' });
  assert.deepEqual(liEtiquetasBarras(31, 1100), { display: true, tamano: 9, rotacion: -90, aire: '30%' });
});

test('teléfono: «N más ›» cuenta las pestañas que faltan por ver a cada lado', () => {
  const { gdPestanasFuera } = require('../../public/js/gd-menu-lateral.js');
  const p = [[0, 100], [100, 200], [200, 300], [300, 400]].map(([izq, der]) => ({ izq, der }));
  assert.deepEqual(gdPestanasFuera(p, 0, 250), { izq: 0, der: 2 });
  assert.deepEqual(gdPestanasFuera(p, 0, 400), { izq: 0, der: 0 });
  assert.deepEqual(gdPestanasFuera(p, 150, 401), { izq: 2, der: 0 });
  assert.deepEqual(gdPestanasFuera(null, 0, 400), { izq: 0, der: 0 });
});

// ── Tablas y subpestañas (CSS) ──
test('tablas en el teléfono: la columna fija no pinta de blanco el encabezado ni ocupa toda la pantalla', () => {
  assert.match(CSS, /\.gd-tabla-scroll table td:first-child,\.gd-tabla-scroll table th\[scope="row"\]:first-child\{background:var\(--c-surface\);\}/);
  assert.doesNotMatch(CSS, /\.gd-tabla-scroll table th:first-child[^{]*\{[^}]*background/);
  assert.match(CSS, /\.gd-tabla-scroll table\{min-width:0;\}/);
  assert.match(CSS, /\.gd-tabla-scroll table td:first-child\{max-width:46vw;overflow-wrap:break-word;\}/);
  assert.match(CSS, /\n\.cmp-tabla\{min-width:0\}/);
});

test('subpestañas: la elegida no cambia de color al pasar el mouse por encima', () => {
  assert.doesNotMatch(CSS.replace(/^\.au-ag-botones .*$/gm, ''), /\.gd-subtab-btn:hover/); // las de Agendas ponen su «.on» después
  assert.equal((CSS.match(/\.gd-subtab-btn:not\(\.on\):hover/g) || []).length, 2);
});

// ── WhatsApp › Nivel de Servicio: «Total del mes» ──
const wpp = correr(sacar(JS('whatsapp-tiempos.js'), ['_wppTiemposTotales', '_wppTiemposMesesTexto', '_wppTiemposMesesArchivo', '_wppTiemposDatosExport']), {
  _wppTiemposMesLbl: (m) => 'mes ' + m, gdMesesTexto: (l, f) => l.map(f).join(', '), _wppTiemposUltimo: {}, _wppTiemposUltimoResumen: {},
  textoNombreCola: require('../../public/js/texto-formato-logic.js').textoNombreCola,
});
const plano = (x) => JSON.parse(JSON.stringify(x));
const RESUMEN = { porMes: [{ mes: '2026-10', total: 2109 }, { mes: '2026-11', total: 2010 }, { mes: '2026-12', total: 1442 }] };

test('«Total del mes»: con un mes es el de siempre; con varios, uno por mes y el de todos al final', () => {
  assert.deepEqual(plano(wpp._wppTiemposTotales({ mes: '2026-11', total: 2010 }, RESUMEN)), [{ mes: '2026-11', texto: 'Total del mes', n: 2010, pct: 100 }]);
  const l = plano(wpp._wppTiemposTotales({ meses: ['2026-10', '2026-11', '2026-12'], total: 5561 }, RESUMEN));
  assert.deepEqual(l.map((x) => [x.mes, x.texto, x.n]), [['2026-10', 'Total del mes', 2109], ['2026-11', 'Total del mes', 2010], ['2026-12', 'Total del mes', 1442], ['', 'Total de los 3 meses', 5561]]);
  assert.equal(l[0].n + l[1].n + l[2].n, l[3].n);
  assert.ok(Math.abs(l[0].pct + l[1].pct + l[2].pct - 100) < 0.11);
  assert.deepEqual(plano(wpp._wppTiemposTotales({ meses: ['2026-09', '2026-10'], total: 2109 }, RESUMEN)).map((x) => x.n), [0, 2109, 2109], 'un mes sin datos: 0');
  assert.deepEqual(plano(wpp._wppTiemposTotales({ meses: ['2026-10', '2026-11'], total: 9 }, null)), [{ mes: '', texto: 'Total de los 2 meses', n: 9, pct: 100 }], 'sin el resumen: solo el total, que sí se sabe');
});

test('Excel y PDF con varios meses: la columna «Mes» y el nombre del archivo ya no salen vacíos', () => {
  const r = { meses: ['2026-10', '2026-12'], mes: null, total: 3551, rangos: [{ label: '0 a 3 minutos', cantidad: 3551, pct: 100 }] };
  wpp._wppTiemposUltimo.X = r; wpp._wppTiemposUltimoResumen.X = RESUMEN;
  assert.deepEqual(plano(wpp._wppTiemposDatosExport('X')).map((f) => [f.Mes, f['Tiempo de respuesta'], f.Conversaciones]), [['mes 2026-10, mes 2026-12', '0 a 3 minutos', 3551],
    ['mes 2026-10', 'Total del mes', 2109], ['mes 2026-12', 'Total del mes', 1442], ['mes 2026-10, mes 2026-12', 'Total de los 2 meses', 3551]]);
  assert.equal(wpp._wppTiemposMesesArchivo(r), '2026-10_a_2026-12');
  assert.equal(wpp._wppTiemposMesesArchivo({ mes: '2026-10' }), '2026-10', 'con un mes, el nombre de siempre');
});

// ── El mes de arriba es el de adentro ──
function vistaDeMeses(porPestana) {
  const L = require('../../public/js/mes-global-logic.js');
  const pintadas = [];
  const ctx = correr(sacar(JS('dashboard-generic.js'), ['_gdMesesPorPestana', 'gdMesesPestanaHtml', 'gdMesesPestanaClick', '_gdVistaUnMes', '_gdPonerMeses', 'gdUnMesArriba', 'gdVariosMesesArriba', 'gdMarcarMesArriba', '_gdMesesAlCambiarTab']), {
    _gd: { cliente: 'CLINICA AURORA', tab: 'inasistencia', periodos: ['2026-12', '2026-11', '2026-10'], mesesSel: [], config: { layout: { tabs: [{ key: 'inasistencia' }, { key: 'trafico' }] } } },
    gdMesesPorPestanaCliente: () => porPestana, gdTabConMesesPropios: () => true, gdMesesAlternar: L.gdMesesAlternar, esc: String, _gdMesLargo: (m) => m,
    _gdMesesBoton() {}, _gdPintarSubtitulo() {}, _gdPintarCompararContra() {}, renderGenericKpis() { pintadas.push('tarjetas'); }, _gdMesDesdeMeses() { pintadas.push('pestaña'); },
    document: { querySelector: () => null, activeElement: null }, window: {},
  });
  ctx._gdMeses = () => ctx._gd.mesesSel;
  ctx.pintadas = pintadas;
  return ctx;
}

test('vista de un solo mes: arriba queda ese mes, sin «Todos»; al volver, lo que había', () => {
  const c = vistaDeMeses(true), tab = { key: 'inasistencia' }, fila = () => c.gdMesesPestanaHtml(tab);
  assert.ok(fila().includes('>Meses<') && fila().includes('Todos'));
  assert.equal(c.gdUnMesArriba(['2026-10', '2026-11', '2026-12'], ''), '2026-12', 'el último');
  assert.deepEqual(plano(c._gd.mesesSel), ['2026-12']);
  assert.ok(fila().includes('>Mes<') && !fila().includes('Todos'));
  assert.match(fila(), /class="gd-subtab-btn on" data-gdmes="2026-12" aria-pressed="true"/);
  c.gdMesesPestanaClick('2026-10'); // elegir otro mes arriba lo cambia, no lo suma
  assert.deepEqual(plano(c._gd.mesesSel), ['2026-10']);
  assert.equal(c.gdUnMesArriba(['2026-10'], '2026-12'), '2026-10');
  c.gdMesesPestanaClick('2026-10'); // tocar el mismo no lo quita: la vista siempre tiene un mes
  assert.deepEqual(plano(c._gd.mesesSel), ['2026-10']);
  c._gdMesesAlCambiarTab('inasistencia', 'trafico'); c._gd.tab = 'trafico'; // otra pestaña no hereda nada
  assert.deepEqual(plano(c._gd.mesesSel), []);
  assert.ok(fila().includes('Todos'));
  c._gdMesesAlCambiarTab('trafico', 'inasistencia'); c._gd.tab = 'inasistencia';
  assert.deepEqual(plano(c._gd.mesesSel), ['2026-10']);
  assert.equal(c.gdVariosMesesArriba(), true);
  assert.deepEqual(plano(c._gd.mesesSel), [], 'vuelve «Todos», como estaba antes de entrar');
  assert.equal(c.gdVariosMesesArriba(), false);
});

test('un tablero sin los botones de mes arriba sigue usando los de la vista', () => {
  const c = vistaDeMeses(false);
  assert.equal(c.gdUnMesArriba(['2026-10'], ''), '');
  assert.equal(c.gdMarcarMesArriba('2026-10'), false);
  assert.deepEqual(plano(c._gd.mesesSel), []);
});

test('el mes que se elige en los filtros de Nivel de Servicio queda marcado arriba', () => {
  const c = vistaDeMeses(true);
  assert.equal(c.gdMarcarMesArriba('2026-11'), true);
  assert.deepEqual(plano(c._gd.mesesSel), ['2026-11']);
  assert.deepEqual(plano(c.pintadas), ['pestaña']);
  assert.equal(c.gdMarcarMesArriba('2026-11'), false, 'si ya es ese, no se vuelve a dibujar');
  assert.equal(c.gdMarcarMesArriba('2025-01'), false, 'un mes que no está arriba no se marca');
});

// ── Textos ──
test('textos: «WhatsApp abandonados», «solo entrada» y la nota de comparar solo donde se puede comparar', () => {
  assert.match(JS('trafico.js'), /TRAFICO_WPP_SUBTAB_TITULOS[\s\S]{0,300}abandono: 'WhatsApp abandonados'/);
  assert.match(JS('total-trafico.js'), /líneas de ingreso por mes \(solo entrada\)/);
  assert.match(JS('dashboard-generic.js'), /nota\.style\.display = sinComparar && gdDependeDeCargasGenericas\(_gd\.config\.layout\) \? '' : 'none';/);
  assert.match(JS('errores.js'), /son de un solo mes/);
});
