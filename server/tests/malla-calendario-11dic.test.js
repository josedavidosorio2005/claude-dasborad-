// malla-calendario-11dic.test.js — 11/12/2026 (rediseño de la Malla de turnos en calendario): reglas puras del panel del
// día (errores por campo, lista de cambios, atajos), horario de una persona (grupo + festivos + especiales) y la versión
// corta «Desc.» para el celular. Datos INVENTADOS (semana de 2030, lejos de hoy).
'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const L = require('../../public/js/malla-logic.js');

global.esc = require('../../public/js/esc.js').esc;
Object.assign(global, L);
const CAL = require('../../public/js/malla-cal.js');
const PUB = path.join(__dirname, '..', '..', 'public');
const LUNES = '2030-02-04';
const T = { entrada: '08:00', salida: '17:00', almuerzo: '12:00', almuerzoMin: 60 };
const SEMANA = { 1: T, 2: T, 3: T, 4: T, 5: T, 6: null, 7: null };

test('errores del día, por campo: entrada, salida, pausas fuera del turno y orden (las mismas reglas que al guardar)', () => {
  assert.deepEqual(L.mallaErroresDia(null), {});
  assert.deepEqual(L.mallaErroresDia(T), {});
  assert.equal(L.mallaErroresDia({ entrada: '', salida: '17:00' }).entrada, 'Escribe la hora de entrada');
  assert.equal(L.mallaErroresDia({ entrada: '08:00', salida: '07:00' }).salida, 'La salida debe ser después de la entrada (no hay turnos nocturnos)');
  assert.match(L.mallaErroresDia(Object.assign({}, T, { pausa1: '07:50' })).pausa1, /queda fuera del turno/);
  assert.match(L.mallaErroresDia(Object.assign({}, T, { pausa1: '11:50' })).pausa1, /va antes del almuerzo/, '11:50 + 15 min se cruza con el almuerzo de 12:00');
  assert.deepEqual(L.mallaErroresDia(Object.assign({}, T, { pausa1: '10:00', pausa1Min: 15 })), {}, 'una pausa bien puesta no marca error');
});

test('lista de cambios antes de guardar: solo los días que cambian, con su rango de antes → después', () => {
  const antes = { 1: { entrada: '08:00', salida: '17:00' }, 2: null };
  const despues = { 1: { entrada: '07:00', salida: '16:00' }, 2: null };
  assert.deepEqual(L.mallaDiasCambiados(antes, despues), [1]);
  assert.deepEqual(CAL.mallaCambiosTexto(antes, despues), ['Lunes: 08:00–17:00 → 07:00–16:00']);
  assert.deepEqual(L.mallaDiasCambiados({ 1: T }, { 1: Object.assign({}, T) }), [], 'el mismo horario no cuenta como cambio');
  assert.deepEqual(CAL.mallaCambiosTexto({ 3: T }, { 3: null }), ['Miércoles: 08:00–17:00 (almuerzo 12:00) → descanso']);
});

test('atajos «Igual que el lunes» y «Aplicar a lunes–viernes»: copian el día sin tocar el festivo ni compartir objetos', () => {
  const h = { 1: T, 2: null, festivo: { entrada: '09:00', salida: '13:00' } };
  const c = L.mallaCopiarDia(h, 1, [2, 3]);
  assert.deepEqual(c[2], T);
  assert.deepEqual(c[3], T);
  assert.notStrictEqual(c[2], c[3], 'cada día es su propia copia');
  assert.deepEqual(c.festivo, h.festivo, 'el horario de festivo no cambia');
  assert.equal(h[2], null, 'el horario original no cambia');
  assert.equal(L.mallaCopiarDia(h, 2, [1])[1], null, 'copiar un descanso lo deja de descanso');
});

test('bloque del calendario: rango, detalle (almuerzo y pausas) y horas; sin turno es descanso', () => {
  const b = L.mallaBloqueDia({ entrada: '07:00', salida: '16:00', almuerzo: '12:00', almuerzoMin: 60, pausa1: '10:00', pausa2: '14:30' });
  assert.deepEqual([b.rango, b.detalle, b.horas], ['07:00–16:00', 'Almuerzo 12:00 · 2 pausas', '8 h']);
  assert.equal(L.mallaBloqueDia(null), null);
  assert.equal(L.mallaBloqueDia({ entrada: '', salida: '' }), null);
});

test('horario de una persona: el del grupo, luego los festivos (descansa salvo horario de festivo) y encima sus horarios especiales', () => {
  const festivos = [{ fecha: '2030-02-06', nombre: 'Festivo inventado' }]; // miércoles
  const r = L.mallaHorarioPersona(SEMANA, LUNES, festivos, [{ fecha: '2030-02-05', turno: { entrada: '10:00', salida: '18:00' } }, { fecha: '2030-02-04', turno: null }]);
  assert.equal(r.horario[3], null, 'festivo: descansa');
  assert.deepEqual(r.horario[2], { entrada: '10:00', salida: '18:00' }, 'el horario especial manda');
  assert.equal(r.horario[1], null, 'descanso especial del lunes');
  assert.deepEqual(r.especiales.slice().sort(), [1, 2]);
  const conFestivo = L.mallaHorarioPersona(Object.assign({}, SEMANA, { festivo: { entrada: '09:00', salida: '13:00' } }), LUNES, festivos, []);
  assert.deepEqual(conFestivo.horario[3], { entrada: '09:00', salida: '13:00' }, 'con horario de festivo, trabaja');
});

test('celular: «Descanso» se ve como «Desc.» (la palabra completa queda en el escritorio y para el lector de pantalla)', () => {
  const d = { campana: 'ORLANT', puedeEditar: false, festivos: [], grupos: [{ id: 1, nombre: 'G', horario: SEMANA, asesoras: [] }], asesoras: [] };
  const html = CAL.mallaCalGruposHtml(d, LUNES, null, false);
  assert.match(html, /<span class="mc-largo">Descanso<\/span><span class="mc-corto" aria-hidden="true">Desc\.<\/span>/);
  assert.match(html, /aria-label="G, [^"]*9 de feb: descansa"/, 'el nombre para el lector de pantalla no cambia');
  const css = fs.readFileSync(path.join(PUB, 'css', 'malla-calendario.css'), 'utf8');
  assert.match(css, /@media \(max-width:700px\)\{[\s\S]*?\.mc-largo\{display:none\}\s*\.mc-corto\{display:inline\}/, 'en el celular se oculta «Descanso» y se muestra «Desc.»');
  assert.match(css, /\.mc-corto\{display:none\}/, 'en el escritorio no se ve «Desc.»');
});
