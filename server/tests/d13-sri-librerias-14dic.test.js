// d13-sri-librerias-14dic.test.js — revisión de seguridad del 11/12/2026 (D13): las librerías de terceros que las páginas
// cargan de js/vendor/ (Chart.js, su plugin de etiquetas, SheetJS y jsPDF) llevan `integrity` (SRI, sha384), como ya lo
// hacía la carga perezosa de SheetJS (js/xlsx-perezoso.js). Si el archivo servido cambia (en el servidor o en el camino),
// el navegador no lo ejecuta. La huella se recalcula aquí del archivo del repo: cambiar una librería sin cambiar su
// `integrity` (en la página y en su generador) hace fallar esta prueba, antes de que la librería deje de cargar.
'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { request, app } = require('./helpers');

const RAIZ = path.join(__dirname, '..', '..');
const PUBLIC = path.join(RAIZ, 'public');
const VENDOR = path.join(PUBLIC, 'js', 'vendor');
const huella = (archivo) => 'sha384-' + crypto.createHash('sha384').update(fs.readFileSync(path.join(VENDOR, archivo))).digest('base64');

// Las etiquetas <script> que cargan algo de js/vendor/ (en una página o en el texto de un generador).
function etiquetasVendor(texto) {
  return [...texto.matchAll(/<script\b[^>]*\bsrc="[^"]*js\/vendor\/([^"?]+)(?:\?[^"]*)?"[^>]*>/g)].map((m) => ({ tag: m[0], archivo: m[1] }));
}
const integrityDe = (tag) => (tag.match(/\bintegrity="([^"]+)"/) || [])[1] || null;
function paginasHtml(dir) {
  const fuera = [];
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) fuera.push(...paginasHtml(p));
    else if (e.name.endsWith('.html')) fuera.push(p);
  }
  return fuera;
}
function revisar(nombre, texto) {
  const etiquetas = etiquetasVendor(texto);
  for (const { tag, archivo } of etiquetas) {
    assert.ok(fs.existsSync(path.join(VENDOR, archivo)), nombre + ': ' + archivo + ' no existe en js/vendor/');
    assert.equal(integrityDe(tag), huella(archivo), nombre + ': ' + archivo + ' sin su integrity (o con otra huella)');
  }
  return etiquetas.map((e) => e.archivo);
}

test('D13: toda etiqueta de js/vendor/ en public/ lleva la integrity sha384 de su archivo', () => {
  const vistas = {};
  for (const p of paginasHtml(PUBLIC)) {
    const rel = path.relative(PUBLIC, p).split(path.sep).join('/');
    const archivos = revisar(rel, fs.readFileSync(p, 'utf8'));
    if (archivos.length) vistas[rel] = archivos;
  }
  // Las 5 de hoy (así la prueba no pasa en vacío si cambia la forma de las etiquetas).
  assert.deepEqual(vistas, {
    'index.html': ['chart.umd.min.js', 'chartjs-plugin-datalabels.min.js'],
    'gestion-humana/inventario.html': ['xlsx-0.20.3.full.min.js', 'jspdf-4.2.1.umd.min.js'],
    'gestion-humana/talento-humano.html': ['xlsx-0.20.3.full.min.js'],
  });
});

test('D13: los generadores de las páginas de Gestión Humana escriben la misma integrity (regenerar no la pierde)', () => {
  const gen = (n) => fs.readFileSync(path.join(RAIZ, 'scripts', 'gestion-humana', n), 'utf8');
  assert.deepEqual(revisar('generar-inventario.js', gen('generar-inventario.js')), ['xlsx-0.20.3.full.min.js', 'jspdf-4.2.1.umd.min.js']);
  assert.deepEqual(revisar('generar-talento-humano.js', gen('generar-talento-humano.js')), ['xlsx-0.20.3.full.min.js']);
});

test('D13: la carga perezosa de SheetJS sigue con la huella de su archivo', () => {
  const src = fs.readFileSync(path.join(PUBLIC, 'js', 'xlsx-perezoso.js'), 'utf8');
  assert.equal((src.match(/XLSX_PEREZOSO_SRI = '([^']+)'/) || [])[1], huella('xlsx-0.20.3.full.min.js'));
});

test('D13: el index.html servido (con el ?v= del deploy) conserva la integrity', async () => {
  const r = await request(app).get('/');
  assert.equal(r.status, 200);
  const etiquetas = etiquetasVendor(r.text);
  assert.deepEqual(etiquetas.map((e) => e.archivo), ['chart.umd.min.js', 'chartjs-plugin-datalabels.min.js']);
  for (const { tag, archivo } of etiquetas) {
    assert.match(tag, /\?v=\d+"/, archivo + ' con el ?v= del deploy');
    assert.equal(integrityDe(tag), huella(archivo), archivo);
  }
});
