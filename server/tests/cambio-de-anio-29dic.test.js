// cambio-de-anio-29dic.test.js — 29/12/2026 (revisión pedida por el usuario): lo que fallaba al pasar de 2026 a 2027, con datos INVENTADOS.
//  1. ORLANT nuevo › Agendas: el Año es el de Tráfico Inbound, que en Agendas no se ve. Con tráfico de enero y la base de agendas todavía sin él,
//     la sección quedaba vacía.
//  2. Cargar datos: en enero todas las tarjetas decían «Falta diciembre», aunque estuviera cargado, y Equidad decía «Pendiente».
'use strict';
const { test, after } = require('node:test');
const assert = require('node:assert/strict');
const { db, cleanup } = require('./helpers');
after(cleanup);
const L = require('../../public/js/orlant-nuevo-logic.js');
Object.assign(globalThis, L, require('../../public/js/orlant-nuevo-svg.js'));
globalThis.window = globalThis.window || { addEventListener() {} };
globalThis.document = globalThis.document || { getElementById: () => null, querySelector: () => null, body: { style: {} } };
const ON = require('../../public/js/orlant-nuevo.js');
const CL = require('../../public/js/centro-cargas-logic.js');
Object.assign(globalThis, CL);
const EQ = require('../../public/js/centro-equidad.js');
const CC = require('../centro-cargas');
const { CATALOGO } = require('../plantillas-cliente');

// ── 1. Agendas ──
const DIC = [['2026-11-03', '3P', 'ANA PRUEBA', 7], ['2026-12-01', 'GENERAL', 'BETO PRUEBA', 5]];
function agendas(agd, diasLlamadas) {
  const F = (s, d) => ({ s, d, i: 10, a: 9, b: 1, n10: null, n20: null, n30: null, asa: null, ata: null, aht: null });
  ON._on.agd.mes = null; ON._on.agd.meses = []; ON._on.f.anio = ''; ON._on.f.lineas = [];
  ON.onIniciar({ call: diasLlamadas.flatMap((d) => [F('CALL INBOUND ORLANT 3P', d), F('CALL INBOUND ORLANT GENERAL', d)]), mot: [], ocu: [], agd, wpp: [], wppSoloMes: [], wans: [], motw: [], agw: [], tmw: [], chatsInfo: {}, ocw: [], agx: { sede: agd.map((r) => [r[0].slice(0, 7), r[1], 'SEDE PRUEBA', r[3]]), esp: [], ent: [] },
    ina: { mes: [], sede: [], esp: [], ent: [] }, agendaCodigos: [], salida: { call: [], wpp: [], tmo: [], sim: { filas: [], chats: [] }, nc: { a: [], r: [], t: [] } } });
  const h = ON.onAgendasHtml();
  return { anio: ON._on.f.anio, h, texto: h.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ') };
}

test('Agendas: con tráfico de enero y la base de agendas hasta diciembre, sigue mostrando lo de 2026, igual que el 31/12', () => {
  const antes = agendas(DIC, ['2026-12-30']), despues = agendas(DIC, ['2026-12-30', '2027-01-01']);
  assert.deepEqual([antes.anio, despues.anio], ['2026', '2027'], 'el tráfico ya abre en 2027');
  assert.equal(despues.h, antes.h, 'la sección no cambia');
  assert.match(despues.texto, /Todas las líneas · 2026 ·.* 12 Citas agendadas/);
});

test('Agendas: con agendas de los dos años sigue al Año, como siempre; con «Todos» en Año, las dos; un mes elegido, solo ese', () => {
  const x = agendas(DIC.concat([['2027-01-02', '3P', 'ANA PRUEBA', 3]]), ['2026-12-30', '2027-01-02']);
  const ver = () => ON.onAgendasHtml().replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ');
  assert.match(x.texto, / · 2027 ·.* 3 Citas agendadas/);
  ON._on.f.anio = '2026'; assert.match(ver(), / · 2026 ·.* 12 Citas agendadas/);
  ON._on.f.anio = 'todos'; assert.match(ver(), / · todos los meses ·.* 15 Citas agendadas/);
  ON._on.f.anio = '2027'; ON._on.agd.meses = ['2026-11', '2027-01']; assert.match(ver(), /Noviembre 2026, Enero 2027 ·.* 10 Citas agendadas/);
});

// ── 2. Cargar datos ──
const llamada = (fecha) => db.prepare("INSERT INTO calidad_nivel_servicio_diario (campana, fecha, skillName, totalLlamadas, contestadas, archivoNombre, cargadoPorNombre, createdAt) VALUES ('ORLANT',?,'LINEA INVENTADA',10,9,'inventado.xlsx','Prueba','2026-12-31T00:00:00.000Z')").run(fecha);
const inas = (mes) => db.prepare("INSERT INTO salida_mensual (campana, mes, llamadas3p, llamadasGeneral, wpp3p, wppGeneral, archivoNombre, cargadoPorNombre, createdAt) VALUES ('MOBILIZE',?,1,1,1,1,'x','Prueba','x')").run(mes);
const modulo = (iso, anio, id = 'flujo_llamadas') => CC.resumenCliente(db, 'ORLANT', anio, CATALOGO, new Date(iso)).find((m) => m.id === id);
const pildora = (iso, anio, id) => CL.centroPildora(modulo(iso, anio, id), anio, iso.slice(0, 7), iso.slice(5, 7) === '01' ? '2026-12' : iso.slice(5, 7) === '02' ? '2027-01' : '2026-11').t;

test('Cargar datos en enero: con diciembre cargado dice «Al día»; sin él, «Falta diciembre»', () => {
  llamada('2026-11-30');
  assert.equal(pildora('2027-01-04T15:00:00Z', 2027), 'Falta diciembre');
  llamada('2026-12-31');
  assert.equal(pildora('2027-01-01T15:00:00Z', 2027), 'Al día', 'el 1 de enero, sin nada de 2027');
  llamada('2027-01-03');
  assert.equal(pildora('2027-01-04T15:00:00Z', 2027), 'Al día');
  assert.equal(pildora('2027-01-04T15:00:00Z', 2027, 'agendas'), 'Sin datos todavía', 'nunca se ha cargado');
});

test('Cargar datos: los demás meses y los demás años dicen lo de siempre', () => {
  assert.equal(pildora('2026-12-29T15:00:00Z', 2026), 'Al día');
  assert.equal(pildora('2027-01-04T15:00:00Z', 2026), 'Al día');
  assert.equal(pildora('2027-02-02T15:00:00Z', 2027), 'Al día', 'en febrero, enero ya es de este año');
  assert.deepEqual(Object.keys(modulo('2026-12-29T15:00:00Z', 2026).cargas[0].estado), ['hasta', 'auto'], 'la respuesta no cambia fuera de enero');
  assert.deepEqual(modulo('2027-01-01T04:30:00Z', 2027).cargas[0].estado.diciembre, undefined, 'el 31/12 a las 11:30 p. m. en Colombia todavía es diciembre');
});

test('Cargar datos: vale también para las bases que solo guardan el mes', () => {
  const E = require('../centro-cargas-estado'), carga = CC.cargaPorId('salida');
  inas('2026-12');
  assert.deepEqual(['2026-11', '2026-12', '2027-01'].map((m) => E.hayMes(db, 'MOBILIZE', carga, m)), [false, true, false]);
});

test('Equidad en enero: «Al día» si cada base tiene diciembre; si falta una, no', () => {
  const g = (...meses) => ({ meses: meses.map((mes) => ({ mes, citas: 4, cargadoEn: 'x' })) });
  const alDia = (r, anio, hoy) => EQ.ccEquidadResumenAnio(r, anio, hoy).alDia;
  assert.equal(alDia({ grupos: [g('2026-12'), g('2026-11', '2026-12')] }, 2027, '2027-01'), true);
  assert.equal(alDia({ grupos: [g('2026-12'), g('2026-11')] }, 2027, '2027-01'), false);
  assert.equal(alDia({ grupos: [] }, 2027, '2027-01'), false);
  assert.equal(alDia({ grupos: [g('2026-11'), g('2026-11')] }, 2026, '2026-12'), true, 'como siempre');
  assert.equal(alDia({ grupos: [g('2026-11')] }, 2026, '2027-01'), true, 'un año pasado con datos');
});
