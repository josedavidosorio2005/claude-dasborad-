// th-festivo-chiquinquira-22dic.test.js — pedido del usuario (22/12/2026): la Virgen de Chiquinquirá (13/07/2026 y 12/07/2027) en el
// calendario de Talento humano. Corre el calendario de lo GENERADO (public/gestion-humana/talento-humano-app.js) en una VM y lo compara,
// año por año, con el de la Malla: son dos calendarios y deben decir lo mismo.
'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const APP = fs.readFileSync(path.join(__dirname, '..', '..', 'public', 'gestion-humana', 'talento-humano-app.js'), 'utf8');
const { FESTIVO_CHIQUINQUIRA } = require('../../scripts/gestion-humana/th-festivo-chiquinquira.js');
const { mallaFestivosColombia } = require('../../public/js/malla-logic.js');

const linea = (inicio) => { const l = APP.split('\n').filter((x) => x.startsWith(inicio)); assert.equal(l.length, 1, 'una sola vez: ' + inicio); return l[0]; };
const desde = APP.indexOf('const FEST_DEMANDADOS='), hasta = APP.indexOf('\n}\n', APP.indexOf('function festivos(y){')) + 3;
assert.ok(desde > 0 && hasta > desde);
const C = vm.runInNewContext([linea('const pd='), linea('const iso='), APP.slice(desde, hasta), linea('const esHabil='), linea('function habiles('), linea('function sigHabil(')].join('\n') + '\n({ festivos, habiles, sigHabil })', { Date, Set, Math, String });

test('el calendario de Talento humano es el mismo de la Malla, de 2024 a 2035', () => {
  // Sin repetir: en 2025 hay dos festivos el mismo lunes (30 de junio) y la Malla los nombra a los dos.
  for (let y = 2024; y <= 2035; y++) assert.deepEqual([...C.festivos(y)].sort(), [...new Set(mallaFestivosColombia(y).map((f) => f.fecha))].sort(), String(y));
  assert.ok(C.festivos(2026).has('2026-07-13') && C.festivos(2027).has('2027-07-12'));
});

test('las vacaciones que pasan por ese lunes tienen un día hábil menos y la fecha de regreso lo salta', () => {
  assert.equal(C.habiles('2026-07-06', '2026-07-17'), 9, 'dos semanas de lunes a viernes, menos el festivo');
  assert.equal(C.habiles('2026-07-06', '2026-07-17', true), 10, 'con sábados');
  assert.equal(C.habiles('2027-07-05', '2027-07-16'), 8, 'en 2027 también cae ahí el lunes 5 (San Pedro y San Pablo)');
  assert.equal(C.habiles('2028-07-10', '2028-07-14'), 5, 'desde 2028 no sale hasta que la ley quede en firme');
  assert.deepEqual([C.sigHabil('2026-07-10'), C.sigHabil('2027-07-09')], ['2026-07-14', '2027-07-13']);
});

test('lo generado sale del generador: cada cambio está puesto una sola vez', () => {
  for (const [antes, despues] of FESTIVO_CHIQUINQUIRA) assert.deepEqual([APP.split(despues).length - 1, APP.split(despues).join('').split(antes).length - 1], [1, 0], antes.trim());
  assert.match(fs.readFileSync(path.join(__dirname, '..', '..', 'scripts', 'gestion-humana', 'generar-talento-humano.js'), 'utf8'), /require\('\.\/th-festivo-chiquinquira'\)\.FESTIVO_CHIQUINQUIRA/);
});
