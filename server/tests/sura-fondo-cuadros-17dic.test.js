// sura-fondo-cuadros-17dic.test.js — 17/12/2026: en pantallas anchas, el fondo oscuro de los cuadros de Televentas
// («Cumplimiento de la meta individual», «Contactos, aptos y efectividad por asesor») medía 1180px, el ancho máximo del
// contenido, y dejaba una franja clara a la derecha. La regla vive en el generador y en la hoja publicada.
'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

const RAIZ = path.join(__dirname, '..', '..');
for (const f of ['public/css/sura-televentas-app.css', 'scripts/sura/generar-televentas.js']) {
  test(f + ': el cuadro no hereda el ancho máximo del contenido', () => {
    const css = fs.readFileSync(path.join(RAIZ, f), 'utf8').replace(/\r\n/g, '\n');
    const ancho = css.indexOf('.wrap>*{grid-column:2;max-width:1180px;width:100%}');
    const cuadro = css.indexOf('.wrap>.mdl{max-width:none}');
    assert.ok(ancho > 0, 'el contenido sigue con su ancho máximo');
    assert.ok(cuadro > ancho, 'la excepción del cuadro va después');
    const medio = css.lastIndexOf('@media', ancho);
    assert.ok(css.startsWith('@media(min-width:901px){', medio) && css.lastIndexOf('@media', cuadro) === medio, 'las dos en el mismo @media');
  });
}
