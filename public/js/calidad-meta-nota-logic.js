// calidad-meta-nota-logic.js — 09/12/2026 (decisión de Edwin): cumplimiento de la META DE NOTA de Calidad por asesor.
// Cada asesor tiene la meta de su campaña (85 % si un administrador no la cambió) o la suya, puesta a mano, que siempre
// gana. Cumple si su nota promedio del mes es igual o mayor que su meta. Se calcula sobre los monitoreos que ya muestra
// el módulo de Calidad (para CALIDAD y SUPERVISOR, los suyos: Fase 334). La configuración la da
// GET /api/calidad/meta-nota (server/calidad-meta-nota.js). Sin DOM: lo prueban las pruebas del servidor.
'use strict';

var _cmnClave = (typeof calClaveNombre === 'function') ? calClaveNombre : require('./calidad-nombre-clave.js').calClaveNombre;
var CMN_META_DEFECTO = 85;

function cmnR1(n) { return Math.round(n * 10) / 10; }

// Un nombre que no es de un asesor (vacío, o el «Invalid Date» de las cargas viejas, Fases 332-333).
function cmnSinAsesor(clave) { return !clave || clave === 'invalid date'; }

// La meta de un asesor y de dónde sale: 'asesor' (puesta a mano), 'campana' (la puso un administrador) o 'defecto'.
function cmnMetaDe(asesor, conf) {
  var c = conf || {};
  var k = _cmnClave(asesor);
  var lista = c.asesores || [];
  for (var i = 0; i < lista.length; i++) {
    var m = Number(lista[i].metaPct);
    if (k && _cmnClave(lista[i].asesor) === k && isFinite(m) && m > 0) return { metaPct: m, de: 'asesor' };
  }
  var mc = Number(c.metaCampana);
  if (c.metaCampana !== null && c.metaCampana !== undefined && isFinite(mc) && mc > 0) {
    return { metaPct: mc, de: c.metaCampanaDe === 'admin' ? 'campana' : 'defecto' };
  }
  return { metaPct: CMN_META_DEFECTO, de: 'defecto' };
}

// El último mes ('AAAA-MM') con monitoreos, o null.
function cmnUltimoMes(monitoreos) {
  var ultimo = null;
  (monitoreos || []).forEach(function (m) {
    var mes = String((m && m.fecha) || '').slice(0, 7);
    if (/^\d{4}-\d{2}$/.test(mes) && (!ultimo || mes > ultimo)) ultimo = mes;
  });
  return ultimo;
}

// Una fila por asesor con monitoreos en el mes (sin mes: todos), de mayor a menor promedio. El promedio es el mismo
// del resumen por asesor (calidad-analisis-logic.js): la nota de cada monitoreo, sin nota cuenta 0.
function cmnCumplimiento(monitoreos, mes, conf) {
  var by = {};
  (monitoreos || []).forEach(function (m) {
    if (!m) return;
    if (mes && String(m.fecha || '').slice(0, 7) !== mes) return;
    var k = _cmnClave(m.asesor);
    if (cmnSinAsesor(k)) return;
    if (!by[k]) by[k] = { asesor: m.asesor, suma: 0, n: 0 };
    by[k].suma += Number(m.puntaje) || 0;
    by[k].n++;
  });
  var filas = Object.keys(by).map(function (k) {
    var a = by[k];
    var meta = cmnMetaDe(a.asesor, conf);
    var prom = cmnR1(a.suma / a.n);
    return { asesor: a.asesor, monitoreos: a.n, promedio: prom, metaPct: meta.metaPct, metaDe: meta.de,
      cumple: prom >= meta.metaPct, diferencia: cmnR1(prom - meta.metaPct) };
  });
  filas.sort(function (x, y) { return (y.promedio - x.promedio) || String(x.asesor).localeCompare(String(y.asesor)); });
  var cumplen = filas.filter(function (f) { return f.cumple; }).length;
  var mc = cmnMetaDe('', conf);
  return { filas: filas, total: filas.length, cumplen: cumplen, noCumplen: filas.length - cumplen,
    pctCumplen: filas.length ? Math.round(cumplen / filas.length * 100) : null, metaCampana: mc.metaPct, metaCampanaDe: mc.de };
}

// Texto corto de dónde sale la meta, para tablas y tooltips.
function cmnMetaDeTexto(de) {
  return de === 'asesor' ? 'Puesta a mano' : (de === 'campana' ? 'De la campaña' : 'De la campaña (por defecto)');
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { CMN_META_DEFECTO: CMN_META_DEFECTO, cmnMetaDe: cmnMetaDe, cmnUltimoMes: cmnUltimoMes,
    cmnCumplimiento: cmnCumplimiento, cmnMetaDeTexto: cmnMetaDeTexto };
}
