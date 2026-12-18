// th-indicadores-impacto-18dic.test.js — pedido del usuario (18/12/2026): Talento humano › «Indicadores de impacto» se calculan
// solos desde las fichas (hijos) y lo importado del Excel (cabeza de hogar, primer empleo); el formulario 🌱 queda para el
// régimen de origen y, si se llena, manda. Cada indicador se calcula sobre las personas que tienen ese dato.
// Corre la app GENERADA completa (public/gestion-humana/talento-humano-app.js) en una VM, con un DOM de mentira y archivos
// .xlsx de verdad. Personas y datos INVENTADOS.
'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const RAIZ = path.join(__dirname, '..', '..');
const leer = (...p) => fs.readFileSync(path.join(RAIZ, ...p), 'utf8').replace(/\r\n/g, '\n');
const APP = leer('public', 'gestion-humana', 'talento-humano-app.js');
const XLSX = require('../../public/js/vendor/xlsx-0.20.3.full.min.js');
const { ghCrearAlmacen } = require('../../public/gestion-humana/talento-humano-api.js');
const { INDICADORES_IMPACTO } = require('../../scripts/gestion-humana/th-indicadores-impacto.js');
const K = 'inconexion_gh_empleados_v1';
const plano = (x) => JSON.parse(JSON.stringify(x));

function elemento() {
  const hijos = {}, clases = new Set();
  return {
    innerHTML: '', textContent: '', value: '', style: {}, dataset: {}, disabled: false, checked: false,
    classList: { add: (c) => clases.add(c), remove: (c) => clases.delete(c), contains: (c) => clases.has(c), toggle() {} },
    addEventListener() {}, appendChild() {}, focus() {}, remove() {},
    querySelector: (s) => (hijos[s] = hijos[s] || elemento()), querySelectorAll: () => [],
  };
}
function abrir(empleados = []) {
  const els = {};
  const almacen = ghCrearAlmacen({ esperaMs: 5, local: null, alAviso() {}, api: async (m, p, b) => ({ version: b.version + 1 }) });
  almacen.cargar({ [K]: { valor: JSON.stringify(empleados), version: 1 } });
  const ctx = {
    GH_STORE: almacen, XLSX, structuredClone, setTimeout, clearTimeout, console: { error() {} }, window: {}, URL, Blob,
    ghArchivos: () => ({}), FileReader: class { readAsArrayBuffer(f) { this.onload({ target: { result: f.datos } }); } },
    document: { querySelectorAll: () => [], addEventListener() {}, body: elemento(),
      createElement: () => { const e = elemento(); Object.defineProperty(e, 'id', { set(v) { els['#' + v] = e; } }); return e; } },
  };
  ctx.document.querySelector = (s) => (/^#ov(ImpX|Imp)$/.test(s) && !els[s] ? null : (els[s] = els[s] || elemento()));
  vm.createContext(ctx);
  vm.runInContext(APP + '\nObject.assign(this,{FK,openImpX,impxElegir,impxMarcar,impxTodos,impxGuardar,vImpacto,vPanel,impDe,impOk,impSheet,openImp,guardarImp,db:()=>DB,imp:()=>IMPX,impf:()=>IMPF});', ctx);
  return Object.assign(ctx, { els, listo: () => almacen.vaciar(), main: () => els['#main'].innerHTML });
}

let serie = 0;
const ficha = (c = {}) => {
  serie += 1;
  return { id: 'f' + serie, num: String(serie), estado: 'Activo', nombre: 'Ficha Inventada ' + serie, numId: String(8000000000 + serie), tipoId: 'CC',
    genero: 'Femenino', centro: 'Operación A', cargo: 'Cargo Inventado', sede: 'Sede Inventada', fNac: '1995-01-01', ...c };
};
const kpi = (html, titulo) => {
  const i = html.indexOf('<small>' + titulo); assert.ok(i >= 0, 'no está la tarjeta ' + titulo);
  return html.slice(i, html.indexOf('</div></div>', i)).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
};

test('cada reemplazo encuentra su texto una sola vez en lo publicado (ya aplicado)', () => {
  for (const [antes, despues] of INDICADORES_IMPACTO) {
    if (!despues.includes(antes)) assert.equal(APP.split(antes).length - 1, 0, 'quedó el texto viejo: ' + antes.slice(0, 60));
    assert.equal(APP.split(despues).length - 1, 1, 'falta: ' + despues.slice(0, 60));
  }
});

test('sin formulario 🌱: hijos de la ficha, cabeza de hogar y primer empleo de lo importado; el régimen sale «Sin dato»', () => {
  const a = abrir([
    ficha({ hijos: 2, impCabeza: 'Sí', impPrimer: 'No' }),
    ficha({ hijos: 0, impCabeza: 'No', impPrimer: 'Sí' }),
    ficha({ hijos: 1, impCabeza: 'Sí', impPrimer: 'Sí', genero: 'Masculino', centro: 'Operación B' }),
    ficha({ hijos: '', impCabeza: 'No', impPrimer: 'No' }), // sin el dato de hijos
    ficha({ hijos: 3, estado: 'Retirado', impCabeza: 'Sí', impPrimer: 'Sí' }), // retirada: no cuenta
  ]);
  a.vImpacto();
  const h = a.main();
  assert.equal(kpi(h, 'Cabeza de hogar'), 'Cabeza de hogar 2 · 50% 1 madres · 1 padres');
  assert.equal(kpi(h, 'Primer empleo formal'), 'Primer empleo formal 2 · 50% personas que entraron al mercado laboral con nosotros');
  assert.equal(kpi(h, 'Con hijos'), 'Con hijos 2 · 67% 3 de 4 con el dato · 3 hijos beneficiados en total');
  assert.match(kpi(h, 'Venían de régimen'), /Sin dato se llena con 🌱 en cada empleado$/);
  assert.match(h, /0 de 4 empleados activos con todos los indicadores/);
  assert.match(h, /Pendientes por diligenciar \(4\)/);
  assert.equal((h.match(/falta régimen de origen</g) || []).length, 3);
  assert.match(h, /falta régimen de origen, hijos</);
  // Gráficas: cada una con su base; el régimen, vacío.
  assert.match(h, /<h3>Régimen de salud de origen<\/h3><div class="empty">Sin datos<\/div>/);
  // Tarjeta del Panel: cabeza de hogar / primer empleo.
  a.vPanel();
  assert.match(a.main(), /<small>Indicadores de impacto<\/small><b>2 <span>\/<\/span> 2<\/b>/);
});

test('lo escrito en 🌱 manda, y guarda solo lo que difiere de la ficha', async () => {
  const a = abrir([ficha({ hijos: 2, impCabeza: 'No', impPrimer: 'No' })]);
  await a.listo();
  const id = a.db()[0].id;
  a.openImp(id);
  assert.deepEqual(plano(a.impf()), { hijos: 'Sí', numHijos: 2, cabeza: 'No', primer: 'No', empId: id }); // abre con lo de la ficha
  a.impf().regimen = 'Subsidiado';
  a.impf().primer = 'Sí';
  a.els['#impN'] = Object.assign(a.els['#impN'] || {}, { value: '2' }); // la casilla que drawImp pinta con el número de hijos
  a.guardarImp();
  const e = a.db()[0];
  assert.deepEqual(Object.keys(e.imp).sort(), ['fecha', 'primer', 'regimen']); // hijos y cabeza siguen a la ficha
  assert.deepEqual(plano(a.impDe(e)), { hijos: 'Sí', numHijos: 2, cabeza: 'No', primer: 'Sí', regimen: 'Subsidiado' });
  assert.equal(a.impOk(e), true);
  // Si la ficha cambia, lo que no se tocó en 🌱 la sigue.
  e.hijos = 0;
  assert.equal(a.impDe(e).hijos, 'No');
  a.vImpacto();
  const h = a.main();
  assert.equal(kpi(h, 'Venían de régimen'), 'Venían de régimen subsidiado o sin afiliación 1 · 100% pasaron a régimen contributivo');
  assert.doesNotMatch(h, /Pendientes por diligenciar/);
});

test('un formulario 🌱 viejo (las 4 respuestas guardadas) sigue mandando sobre la ficha', () => {
  const a = abrir([ficha({ hijos: 0, impCabeza: 'No', impPrimer: 'No',
    imp: { cabeza: 'Madre cabeza de hogar', primer: 'Sí', regimen: 'Contributivo', hijos: 'Sí', numHijos: 1, fecha: '2026-12-01' } })]);
  assert.deepEqual(plano(a.impDe(a.db()[0])), { hijos: 'Sí', numHijos: 1, cabeza: 'Madre cabeza de hogar', primer: 'Sí', regimen: 'Contributivo' });
});

test('el Excel de impacto exporta lo que se ve', () => {
  const a = abrir([ficha({ hijos: 1, impCabeza: 'Sí', impPrimer: 'No' })]);
  const ws = a.impSheet(a.db());
  const filas = XLSX.utils.sheet_to_json(ws, { header: 1 });
  assert.deepEqual(filas[1].slice(5), ['Madre cabeza de hogar', 'No', 'Sin dato', 'Sí', 1, 'Desde la ficha']);
});

// ── Importar Excel: las columnas de la base demográfica ──
function archivo(encabezados, filas) {
  const hoja = XLSX.utils.aoa_to_sheet([encabezados, ...filas]);
  const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, hoja, 'BD');
  const datos = XLSX.write(wb, { type: 'array', bookType: 'xlsx' });
  return { name: 'base.xlsx', size: datos.byteLength, datos };
}
const ENC = ['NOMBRES Y APELLIDOS', 'NÚMERO ID', 'TIPO ID', 'MADRE  CABEZA DE FAMILIA', 'PRIMER EMPLEO', 'PRIMER EMPLEO FORMAL', 'POBLACIÓN RURAL'];

test('importar: cabeza de hogar y primer empleo (uno u otro) se guardan; vacío = «No»; solo cambian las fichas marcadas', async () => {
  const e1 = ficha({ hijos: 1 }), e2 = ficha({ hijos: 0 }), e3 = ficha({ hijos: 0 });
  const a = abrir([e1, e2, e3]);
  await a.listo();
  a.openImpX();
  a.impxElegir(archivo(ENC, [
    [e1.nombre, e1.numId, 'CC', 1, '', '', 1],
    [e2.nombre, e2.numId, 'CC', '', 1, '', ''],
    [e3.nombre, e3.numId, 'CC', '', '', 1, ''],
  ]));
  const R = a.imp().R;
  assert.deepEqual(plano(R.sinUso), ['POBLACIÓN RURAL']); // las de impacto ya no salen como «no se usan»
  assert.deepEqual(plano(R.existen.map((r) => r.cambios)), [
    [{ k: 'impCabeza', de: '', a: 'Sí' }, { k: 'impPrimer', de: '', a: 'No' }],
    [{ k: 'impCabeza', de: '', a: 'No' }, { k: 'impPrimer', de: '', a: 'Sí' }],
    [{ k: 'impCabeza', de: '', a: 'No' }, { k: 'impPrimer', de: '', a: 'Sí' }],
  ]);
  a.impxMarcar(0, true); a.impxMarcar(1, true); // la tercera no se marca: no cambia
  await a.impxGuardar();
  const [x1, x2, x3] = a.db();
  assert.deepEqual([x1.impCabeza, x1.impPrimer, x2.impCabeza, x2.impPrimer], ['Sí', 'No', 'No', 'Sí']);
  assert.equal('impCabeza' in x3, false);
  assert.match(x1.log.at(-1).detalle, /Cabeza de hogar \(indicadores de impacto\): — → Sí · Primer empleo formal \(indicadores de impacto\): — → No/);
  // Reimportar el mismo archivo: las marcadas quedan iguales.
  a.openImpX();
  a.impxElegir(archivo(ENC, [[e1.nombre, e1.numId, 'CC', 1, '', '', 1], [e2.nombre, e2.numId, 'CC', '', 1, '', '']]));
  assert.equal(a.imp().R.iguales, 2);
});

test('importar: un archivo sin esas columnas no toca los indicadores, y «0» o «No» cuentan como «No»', async () => {
  const e1 = ficha({ impCabeza: 'Sí', impPrimer: 'Sí' }), e2 = ficha();
  const a = abrir([e1, e2]);
  await a.listo();
  a.openImpX();
  a.impxElegir(archivo(['NOMBRES Y APELLIDOS', 'NÚMERO ID', 'TIPO ID'], [[e1.nombre, e1.numId, 'CC']]));
  assert.equal(a.imp().R.iguales, 1);
  a.openImpX();
  a.impxElegir(archivo(ENC, [[e2.nombre, e2.numId, 'CC', '0', 'no', ' ', '']]));
  assert.deepEqual(plano(a.imp().R.existen[0].cambios), [{ k: 'impCabeza', de: '', a: 'No' }, { k: 'impPrimer', de: '', a: 'No' }]);
});

test('importar un empleado nuevo guarda también sus indicadores', async () => {
  const a = abrir([]);
  await a.listo();
  a.openImpX();
  const enc = ['NOMBRES Y APELLIDOS', 'NÚMERO ID', 'TIPO ID', 'TIPO CONTRATO', 'FECHA INICIO DE CONTRATO', 'SEDE', 'CARGO', 'SALARIO MENSUAL', 'MADRE CABEZA DE FAMILIA', 'PRIMER EMPLEO FORMAL'];
  a.impxElegir(archivo(enc, [['Nueva Inventada', '9100000001', 'CC', 'Indefinido', '2026-12-01', 'Sede Nueva', 'Cargo Nuevo', 1500000, 1, '']]));
  const R = a.imp().R;
  assert.equal(R.nuevos.length, 1, JSON.stringify(plano(R.rech)));
  assert.deepEqual([R.nuevos[0].e.impCabeza, R.nuevos[0].e.impPrimer], ['Sí', 'No']);
});
