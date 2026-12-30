// lentitud2-04dic-xlsx-perezoso.test.js — Lentitud 04/12, parte 2 (punto 8): SheetJS (952 KB) ya no se carga en
// cada página; js/xlsx-perezoso.js lo carga al subir o exportar un archivo, con la misma huella (integrity).
'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const vm = require('vm');

const PUB = path.join(__dirname, '..', '..', 'public');
const SRC = fs.readFileSync(path.join(PUB, 'js', 'xlsx-perezoso.js'), 'utf8');
const P = require('../../public/js/xlsx-perezoso.js');

test('index.html ya no descarga SheetJS al abrir; el cargador usa el mismo archivo y su huella real', () => {
  const html = fs.readFileSync(path.join(PUB, 'index.html'), 'utf8');
  assert.ok(!/<script src="js\/vendor\/xlsx-/.test(html), 'SheetJS no va como <script> fijo');
  assert.match(html, /<script src="js\/xlsx-perezoso\.js"><\/script>/);
  // Antes de los módulos que exportan y suben (cargas.js, trafico.js, ...).
  assert.ok(html.indexOf('js/xlsx-perezoso.js') < html.indexOf('js/cargas.js'));
  const vendor = fs.readFileSync(path.join(PUB, P.XLSX_PEREZOSO_SRC));
  assert.equal(P.XLSX_PEREZOSO_SRI, 'sha384-' + crypto.createHash('sha384').update(vendor).digest('base64'));
  // La página de Talento humano sigue con su <script> de siempre (D13, 14/12/2026: ahora con su integrity).
  assert.ok(fs.readFileSync(path.join(PUB, 'gestion-humana', 'talento-humano.html'), 'utf8').includes('<script src="../js/vendor/xlsx-0.20.3.full.min.js" integrity="' + P.XLSX_PEREZOSO_SRI + '"></script>'));
});

test('Cada función que exporta existe tal cual (global) y usa SheetJS', () => {
  const js = fs.readdirSync(path.join(PUB, 'js')).filter((f) => f.endsWith('.js')).map((f) => fs.readFileSync(path.join(PUB, 'js', f), 'utf8')).join('\n');
  for (const n of P.GD_XLSX_EXPORTAN) assert.match(js, new RegExp('^(async )?function ' + n.replace('$', '\\$') + '\\(', 'm'), n);
  // STA (Shadow DOM): su envoltorio lo pide al abrirse. Televentas (30/12/2026, internet lento): solo «Cargar información» lo adelanta; el
  // tablero no lo pide al abrir (290 KB que ahí solo hacen falta al exportar) y todo lo que lo usa lo espera (API.excel).
  for (const [f, n] of [['orlant-sta.js', 2], ['sura-televentas.js', 1]]) {
    const s = fs.readFileSync(path.join(PUB, 'js', f), 'utf8');
    assert.equal((s.match(/if \(typeof asegurarXLSX === 'function'\) asegurarXLSX\(\)\.catch\(function \(\) \{\}\);/g) || []).length, n, f);
  }
  const marco = fs.readFileSync(path.join(PUB, 'js', 'sura-televentas.js'), 'utf8');
  assert.ok(marco.indexOf('asegurarXLSX().catch(') > marco.indexOf('async function stvMontarCarga('), 'el que queda es el del Centro de cargas');
});

function entorno() {
  const oyentes = {};
  const agregados = [];
  const ctx = {
    console,
    Promise,
    WeakSet,
    Event: class { constructor(t, o) { this.type = t; this.bubbles = !!(o && o.bubbles); } },
    document: { createElement: () => ({}), head: { appendChild: (s) => { agregados.push(s); } } },
  };
  ctx.window = ctx;
  ctx.window.__BUILD_ID__ = '123';
  ctx.addEventListener = (t, fn, cap) => { (oyentes[t] = oyentes[t] || []).push({ fn, cap }); };
  vm.createContext(ctx);
  vm.runInContext(SRC, ctx);
  return { ctx, oyentes, agregados, cargar: () => { ctx.XLSX = { version: 'x' }; agregados[agregados.length - 1].onload(); } };
}
const tic = () => new Promise((r) => setImmediate(r));

test('asegurarXLSX: un solo <script> con ?v= del build e integrity; si falla, se puede volver a intentar', async () => {
  const e = entorno();
  const a = e.ctx.asegurarXLSX(); const b = e.ctx.asegurarXLSX();
  assert.equal(e.agregados.length, 1, 'dos pedidos seguidos = un solo <script>');
  assert.equal(e.agregados[0].src, 'js/vendor/xlsx-0.20.3.full.min.js?v=123');
  assert.equal(e.agregados[0].integrity, P.XLSX_PEREZOSO_SRI);
  e.cargar();
  assert.equal((await a).version, 'x'); assert.equal((await b).version, 'x');
  const f = entorno();
  const p = f.ctx.asegurarXLSX(); f.agregados[0].onerror();
  await assert.rejects(p);
  await tic();
  f.ctx.asegurarXLSX();
  assert.equal(f.agregados.length, 2, 'tras un error, otro intento');
});

test('Exportar: la función espera a SheetJS; ya cargado, corre igual que antes (mismo this, argumentos y resultado)', async () => {
  const e = entorno();
  const llamadas = [];
  e.ctx.otExcel = function (x, y) { llamadas.push([typeof e.ctx.XLSX, x, y]); return 'hecho'; };
  e.oyentes.DOMContentLoaded.forEach((o) => o.fn());
  const r = e.ctx.otExcel(1, 2);
  assert.equal(llamadas.length, 0, 'todavía no corre');
  e.cargar();
  assert.equal(await r, 'hecho');
  assert.deepEqual(JSON.parse(JSON.stringify(llamadas)), [['object', 1, 2]]);
  assert.equal(e.ctx.otExcel(3, 4), 'hecho', 'con SheetJS ya cargado, sin esperas');
  assert.equal(e.ctx.xlsxConCarga(e.ctx.otExcel), e.ctx.otExcel, 'no se envuelve dos veces');
});

test('Subir: el «change» de un input de Excel espera a SheetJS y se relanza una vez; los demás pasan directo', async () => {
  const e = entorno();
  const [captura] = e.oyentes.change;
  assert.equal(captura.cap, true, 'en captura, antes que el onchange del input');
  const relanzados = [];
  const input = (accept, files) => ({ tagName: 'INPUT', type: 'file', files, getAttribute: () => accept, dispatchEvent(ev) { relanzados.push(ev.type); captura.fn({ target: this, stopImmediatePropagation() { this.parado = true; } }); } });
  const ev = (el) => ({ target: el, parado: false, stopImmediatePropagation() { this.parado = true; } });
  const imagen = ev(input('image/*', [{}]));
  captura.fn(imagen);
  assert.equal(imagen.parado, false, 'una imagen no necesita SheetJS');
  const vacio = ev(input('.xlsx', []));
  captura.fn(vacio);
  assert.equal(vacio.parado, false, 'sin archivo elegido, nada');
  const excel = ev(input('.xlsx,.xls', [{}]));
  captura.fn(excel);
  assert.equal(excel.parado, true, 'se detiene hasta cargar');
  e.cargar();
  await tic();
  assert.deepEqual(relanzados, ['change'], 'se relanza una vez con los mismos archivos');
  const despues = ev(input('.xlsx', [{}]));
  captura.fn(despues);
  assert.equal(despues.parado, false, 'con SheetJS cargado, pasa directo');
  assert.ok(e.ctx.xlsxInputDeExcel({ tagName: 'INPUT', type: 'file', getAttribute: () => '.csv' }));
  assert.ok(!e.ctx.xlsxInputDeExcel({ tagName: 'INPUT', type: 'text', getAttribute: () => '' }));
});
