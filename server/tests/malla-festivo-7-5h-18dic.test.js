// malla-festivo-7-5h-18dic.test.js — pedido de Edwin (17/12/2026, confirmado por Jairo; reglas del usuario, 18/12): en la
// Malla, el festivo trabajado cuenta 7,5 h fijas, sin almuerzo; el total de la semana muestra solo lo programado (sin el
// festivo) y su meta baja 7,5 h por cada festivo que cae en un día que el grupo trabaja (42 → 34,5). Grupos, personas y
// festivos INVENTADOS (semanas de 2031).
'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const L = require('../../public/js/malla-logic.js');

const T = (entrada, salida, almuerzo) => (almuerzo ? { entrada, salida, almuerzo, almuerzoMin: 60 } : { entrada, salida });
// Un grupo de 42 h: lunes 9 h, martes a jueves 8,5 h, viernes 7,5 h (todos con 1 h de almuerzo).
const G42 = { 1: T('07:30', '17:30', '12:00'), 2: T('08:00', '17:30', '12:00'), 3: T('08:00', '17:30', '12:00'), 4: T('08:00', '17:30', '12:00'), 5: T('08:00', '16:30', '12:00'), 6: null, 7: null };
const LUNES = '2031-12-22'; // el jueves 25 es Navidad
const NAVIDAD = [{ fecha: '2031-12-25', nombre: 'Navidad (inventado)' }];

test('sin festivo, la semana sigue igual: 42 h contra la meta de 42 h', () => {
  const s = L.mallaHorasSemanaFestivos(G42, {}, G42);
  assert.deepEqual(s, { minutos: 42 * 60, festivoMin: 0, festivosHabiles: 0, meta: 42 * 60, cumple: true });
  assert.equal(L.mallaHorasSemana(G42).minutos, 42 * 60); // la de la plantilla no cambia
});

test('festivo en día de trabajo, el grupo descansa: total solo lo programado y meta 42 − 7,5', () => {
  const r = L.mallaHorarioPersona(G42, LUNES, NAVIDAD, []);
  const s = L.mallaHorasSemanaFestivos(r.horario, r.festivos, G42);
  assert.equal(s.minutos, (42 - 8.5) * 60); // sin el jueves
  assert.equal(s.meta, 34.5 * 60);
  assert.equal(s.festivoMin, 0);
  assert.equal(s.festivosHabiles, 1);
  assert.equal(s.cumple, false); // 33,5 h programadas contra 34,5 de meta
});

test('festivo trabajado (horario de festivo del grupo, aunque traiga almuerzo): cuenta 7,5 h aparte, no en el total', () => {
  const g = Object.assign({}, G42, { festivo: T('07:00', '19:00', '12:00') }); // 12 h con almuerzo: igual cuenta 7,5
  const r = L.mallaHorarioPersona(g, LUNES, NAVIDAD, []);
  const s = L.mallaHorasSemanaFestivos(r.horario, r.festivos, g);
  assert.equal(s.minutos, 33.5 * 60);
  assert.equal(s.festivoMin, 450);
  assert.equal(s.meta, 34.5 * 60);
  // Un horario especial de la persona en el festivo también es festivo trabajado (7,5 h).
  const r2 = L.mallaHorarioPersona(G42, LUNES, NAVIDAD, [{ fecha: '2031-12-25', turno: T('06:00', '10:00') }]);
  assert.equal(L.mallaHorasSemanaFestivos(r2.horario, r2.festivos, G42).festivoMin, 450);
});

test('un festivo en un día que el grupo no trabaja no baja la meta', () => {
  const r = L.mallaHorarioPersona(G42, LUNES, [{ fecha: '2031-12-28', nombre: 'Domingo festivo (inventado)' }], []);
  const s = L.mallaHorasSemanaFestivos(r.horario, r.festivos, G42);
  assert.deepEqual([s.minutos, s.meta, s.cumple], [42 * 60, 42 * 60, true]);
});

test('el calendario «Por grupo» y «Por persona» muestran solo lo programado contra la meta de la semana', () => {
  Object.assign(global, L, { esc: require('../../public/js/esc.js').esc });
  const CAL = require('../../public/js/malla-cal.js');
  const g = { id: 1, nombre: 'Grupo Inventado', horario: Object.assign({}, G42, { festivo: T('08:00', '15:30') }), asesoras: [{ id: 7, nombre: 'Persona Inventada' }] };
  const d = { campana: 'Equipo Calidad', puedeEditar: true, festivos: NAVIDAD, grupos: [g], asesoras: [{ id: 7, nombre: 'Persona Inventada' }], ajustes: [], novedades: [] };
  const horas = (html) => html.match(/<td class="mc-horas[^"]*">(.*?)<\/td>/)[1].replace(/<[^>]+>/g, '|');
  assert.equal(horas(CAL.mallaCalGruposHtml(d, LUNES, null, true)), '|33 h 30 min||meta 34 h 30 min|');
  assert.equal(horas(CAL.mallaCalPersonasHtml(d, LUNES, null, true)), '|33 h 30 min||meta 34 h 30 min|');
  assert.match(CAL.mallaCalPersonasHtml(d, LUNES, null, true), /Festivo trabajado: 7 h 30 min/);
  // Si lo programado llega a la meta de la semana, sale en verde y sin «meta».
  const g2 = Object.assign({}, g, { horario: Object.assign({}, g.horario, { 1: T('07:30', '18:30', '12:00') }) }); // lunes 10 h
  assert.equal(horas(CAL.mallaCalPersonasHtml(Object.assign({}, d, { grupos: [g2] }), LUNES, null, true)), '|34 h 30 min|');
  assert.match(CAL.mallaCalPersonasHtml(Object.assign({}, d, { grupos: [g2] }), LUNES, null, true), /class="mc-horas mc-horas-ok"/);
});

test('«Mi malla»: el total no suma el festivo trabajado', () => {
  Object.assign(global, L, { esc: require('../../public/js/esc.js').esc });
  const UI = require('../../public/js/malla.js');
  const r = L.mallaHorarioPersona(Object.assign({}, G42, { festivo: T('08:00', '15:30') }), LUNES, NAVIDAD, []);
  const html = UI.mallaMiaHtml({ semanas: [{ semana: LUNES, turno: { grupo: 'Grupo Inventado', horario: r.horario, festivos: r.festivos, especiales: [], color: 1 }, novedades: [] }] });
  assert.match(html, /Horas de la semana: <strong>33 h 30 min<\/strong>/);
});
