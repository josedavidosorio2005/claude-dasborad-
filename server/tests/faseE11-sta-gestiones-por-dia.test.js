// faseE11-sta-gestiones-por-dia.test.js — Fase E11 (Edwin, reunión 03/12/2026), Gestión STA › Gráficas › «Gestiones
// por día» (panel del administrador y vista del cliente, mismo código):
//  1) los días hábiles seguidos del rango, en 0 si no hubo gestión (hasta el 22/12/2026 iban también sábados y domingos: Edwin y Jairo
//     pidieron solo de lunes a viernes, sin festivos, y lo de esos días sumado al siguiente hábil; orlant-dias-habiles-22dic);
//  2) cada día con su etiqueta: derechas si caben; si no, giradas; si ni giradas caben, la gráfica se ensancha y se
//     desliza de lado (nunca se salta una etiqueta);
//  3) los días después de hoy no se pintan en 0: la línea se corta en hoy.
// Se prueban las funciones reales del archivo con un ancho de tarjeta simulado. Sin datos reales.
'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { diasHabilesGrafica } = require('../../public/js/orlant-dias-habiles.js');

const SRC = fs.readFileSync(path.join(__dirname, '..', '..', 'public', 'js', 'orlant-sta-app.js'), 'utf8');
const trozo = (desde, hasta) => SRC.slice(SRC.indexOf(desde), SRC.indexOf(hasta, SRC.indexOf(desde)));
const CODIGO = [
  SRC.match(/const esc = s => [^\n]*/)[0], SRC.match(/const p2 = [^\n]*/)[0],
  SRC.match(/const dm=[^\n]*/)[0], SRC.match(/const fmt=[^\n]*/)[0], SRC.match(/function nice\(m\)\{[^\n]*/)[0],
  trozo('const LINEA_PX_RECTA', '/* Columnas apiladas */'),
].join('\n');
function armar(ancho) {
  // eslint-disable-next-line no-new-func
  return new Function('$', CODIGO + '\nconst anchoDe=id=>Math.max(280,($(id).clientWidth||600));\nreturn { lineaSVG };')(() => ({ clientWidth: ancho }));
}
const DIC = Array.from({ length: 31 }, (_, i) => '2026-12-' + String(i + 1).padStart(2, '0')); // más días de los que puede tener un mes hábil
const etiquetas = (svg) => (svg.match(/>\d\d\/\d\d</g) || []).map((t) => t.slice(1, -1));

test('E11: los días hábiles seguidos del rango, sin saltarse ninguno y sin sábados, domingos ni festivos', () => {
  const dias = (desde, hasta) => diasHabilesGrafica([], { desde, hasta, tope: hasta, festivos: ['2026-12-08', '2026-12-25'] }).dias;
  assert.deepEqual(dias('2026-12-01', '2026-12-31').map((d) => Number(d.slice(8))), [1, 2, 3, 4, 7, 9, 10, 11, 14, 15, 16, 17, 18, 21, 22, 23, 24, 28, 29, 30, 31]);
  assert.deepEqual(dias('2026-12-04', '2026-12-07'), ['2026-12-04', '2026-12-07']);
});

test('E11: cada día lleva su etiqueta, en escritorio, tableta y celular (derechas, giradas o con desliz)', () => {
  const vals = DIC.map((_, i) => i % 3);
  for (const [ancho, giradas, desliza] of [[1300, false, false], [700, true, false], [330, true, true]]) {
    const svg = armar(ancho).lineaSVG('grDia', DIC, [{ nombre: 'Gestiones', color: '#123', vals }]);
    assert.deepEqual(etiquetas(svg), DIC.map((d) => d.slice(8, 10) + '/' + d.slice(5, 7)), ancho + ' px: las 31 etiquetas, en orden');
    assert.equal(/rotate\(-55 /.test(svg), giradas, ancho + ' px: giradas = ' + giradas);
    assert.equal(svg.startsWith('<div class="sta-scroll-x"'), desliza, ancho + ' px: desliz = ' + desliza);
  }
});

test('E11: los días futuros (null) no se pintan: la línea, los puntos y los avisos llegan hasta hoy', () => {
  const vals = DIC.map((d, i) => (d > '2026-12-03' ? null : [4, 0, 7][i]));
  const svg = armar(1300).lineaSVG('grDia', DIC, [{ nombre: 'Gestiones', color: '#123', vals }]);
  const puntos = svg.match(/points="([^"]*)"/)[1].trim().split(' ');
  assert.equal(puntos.length, 3, 'la línea tiene 3 puntos (01 al 03/12), no 31');
  assert.equal((svg.match(/<circle /g) || []).length, 3);
  assert.equal((svg.match(/data-tip=/g) || []).length, 3);
  assert.ok(puntos.every((p) => !p.includes('NaN')));
  assert.equal(etiquetas(svg).length, 31, 'el eje sigue mostrando el mes completo');
});

test('E11: el día sin gestión (pasado o de hoy) sí sale en 0', () => {
  assert.match(SRC, /vals:dias\.map\(x=>x>hoyD\? null : fechas\.filter\(f=>H\.de\[f\]===x\)\.length\)/);
  assert.match(SRC, /const H=diasHabilesGrafica\(fechas,\{desde:d\|\|fechas\[0\],hasta:h\|\|fechas\[fechas\.length-1\],tope:h&&h<hoyD\?h:hoyD,festivos:S\.festivos\}\), dias=H\.dias;/);
});

test('E11b: en el celular la tarjeta no se estira al ancho de la gráfica (la grilla deja encoger sus tarjetas)', () => {
  // Visto en producción el 03/12: con columnas 1fr, la tarjeta tomaba el ancho del SVG y el desliz nunca se activaba.
  const css = fs.readFileSync(path.join(__dirname, '..', '..', 'public', 'css', 'orlant-sta-app.css'), 'utf8');
  assert.match(css, /\.gr-grid \.ancho\{grid-column:1\/-1\}\n\.gr-grid>\.card\{min-width:0\}/);
  const gen = fs.readFileSync(path.join(__dirname, '..', '..', 'scripts', 'orlant', 'generar-sta.js'), 'utf8');
  assert.ok(gen.includes(".gr-grid>.card{min-width:0}"), 'el cambio vive en el generador');
});
