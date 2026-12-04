// xlsx-perezoso.js — Lentitud 04/12, parte 2 (punto 8): SheetJS (js/vendor/xlsx-0.20.3.full.min.js, 952 KB) ya
// no se descarga en cada página: se carga la primera vez que hace falta, al subir o al exportar un archivo.
//  - Subir: al elegir un archivo en un <input type="file"> de Excel/CSV, el aviso «change» espera a que SheetJS
//    esté listo y se vuelve a lanzar (el código de cada carga no cambia). También se adelanta al arrastrar un archivo.
//  - Exportar: las funciones que arman un Excel (GD_XLSX_EXPORTAN) esperan a SheetJS antes de correr.
//  - STA y Televentas de SURA (apps de Edwin, en Shadow DOM): sus envoltorios llaman asegurarXLSX() al abrirse.
// Mismo archivo y misma huella (integrity) de siempre (Fase 114, public/js/vendor/README.md), con el ?v= del build.
// Si no se puede cargar, cada función sigue con su propio aviso («No se pudo cargar el generador de Excel»).
var XLSX_PEREZOSO_SRC = 'js/vendor/xlsx-0.20.3.full.min.js';
var XLSX_PEREZOSO_SRI = 'sha384-EnyY0/GSHQGSxSgMwaIPzSESbqoOLSexfnSMN2AP+39Ckmn92stwABZynq1JyzdT';
var _xlsxPromesa = null;

function asegurarXLSX() {
  if (typeof XLSX !== 'undefined') return Promise.resolve(XLSX);
  if (_xlsxPromesa) return _xlsxPromesa;
  _xlsxPromesa = new Promise(function (ok, mal) {
    var s = document.createElement('script');
    s.src = XLSX_PEREZOSO_SRC + (window.__BUILD_ID__ ? '?v=' + encodeURIComponent(window.__BUILD_ID__) : '');
    s.integrity = XLSX_PEREZOSO_SRI;
    s.onload = function () { typeof XLSX !== 'undefined' ? ok(XLSX) : mal(new Error('SheetJS no quedó disponible')); };
    s.onerror = function () { mal(new Error('No se pudo cargar SheetJS')); };
    document.head.appendChild(s);
  });
  // Si falla (sin red), el siguiente intento vuelve a probar.
  _xlsxPromesa.catch(function () { _xlsxPromesa = null; });
  return _xlsxPromesa;
}

// Envuelve una función global para que corra con SheetJS cargado. Devuelve la envoltura (o la original si ya estaba).
function xlsxConCarga(fn) {
  if (typeof fn !== 'function' || fn.__conXlsx) return fn;
  var envuelta = function () {
    var self = this, args = arguments;
    if (typeof XLSX !== 'undefined') return fn.apply(self, args);
    return asegurarXLSX().then(function () { return fn.apply(self, args); }, function () { return fn.apply(self, args); });
  };
  envuelta.__conXlsx = true;
  return envuelta;
}

// Funciones (globales) que arman un Excel al hacer clic en «Exportar», «Excel» o «Descargar plantilla».
var GD_XLSX_EXPORTAN = [
  'activosExportar', 'activosImportarPlantilla', '_auExportExcel', 'descargarPlantillaMonitoreos', 'descargarReporteGeneral',
  'descargarPlantillaConsolidada', 'ccDescargarCargado', '_gdExportExcel', '_encuestaExportExcel', 'gerDescargarPlantilla',
  'exportHistorial', 'invDescargarPlantillaItems', 'invDescargarPlantillaMovimientos', 'otExcel', '_traficoWppExportExcel',
  '_traficoExportExcel', '_wppTiemposExportExcel',
];

// ¿Este <input type="file"> recibe un Excel o CSV? (sin «accept», por si acaso, también).
function xlsxInputDeExcel(el) {
  if (!el || el.tagName !== 'INPUT' || String(el.type).toLowerCase() !== 'file') return false;
  var acc = el.getAttribute('accept') || '';
  return !acc || /xls|csv|sheet|excel/i.test(acc);
}

if (typeof window !== 'undefined' && window.addEventListener) {
  var _xlsxReenviados = typeof WeakSet === 'function' ? new WeakSet() : null;
  // En CAPTURA y en window: corre antes que el onchange del propio input. Si SheetJS no está, se detiene el aviso,
  // se carga y se vuelve a lanzar el mismo «change» (una sola vez), con los mismos archivos ya elegidos.
  window.addEventListener('change', function (e) {
    var el = e.target;
    if (typeof XLSX !== 'undefined' || !_xlsxReenviados || !xlsxInputDeExcel(el) || !el.files || !el.files.length) return;
    if (_xlsxReenviados.has(el)) { _xlsxReenviados.delete(el); return; }
    e.stopImmediatePropagation();
    var reenviar = function () { _xlsxReenviados.add(el); el.dispatchEvent(new Event('change', { bubbles: true })); };
    asegurarXLSX().then(reenviar, reenviar);
  }, true);
  // Arrastrar un archivo: se adelanta la carga (al soltarlo ya suele estar lista).
  window.addEventListener('dragenter', function (e) {
    var tipos = e.dataTransfer && e.dataTransfer.types;
    if (tipos && Array.prototype.indexOf.call(tipos, 'Files') !== -1) asegurarXLSX().catch(function () {});
  }, true);
  // Al terminar de cargar la página (todas las funciones ya existen), se envuelven las que exportan.
  window.addEventListener('DOMContentLoaded', function () {
    GD_XLSX_EXPORTAN.forEach(function (n) { if (typeof window[n] === 'function') window[n] = xlsxConCarga(window[n]); });
  });
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { asegurarXLSX: asegurarXLSX, xlsxConCarga: xlsxConCarga, xlsxInputDeExcel: xlsxInputDeExcel, GD_XLSX_EXPORTAN: GD_XLSX_EXPORTAN, XLSX_PEREZOSO_SRC: XLSX_PEREZOSO_SRC, XLSX_PEREZOSO_SRI: XLSX_PEREZOSO_SRI };
}
