// wolkvox-boton-orlant-21dic.test.js — pendiente #2 de la auditoría (OK del usuario, 21/12/2026): el botón «Wolkvox» sale
// en el ORLANT real, solo para el administrador completo, con estado, «Probar» (sin skill_7) y «Diagnóstico de red»; sin
// «Ejecutar ahora» (un clic reemplazaría el Flujo del mes en curso). Wolkvox FALSO: ninguna consulta sale de aquí.
'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { app, request, tokenFor, MASTER_PASSWORD } = require('./helpers');

const H = (t) => ({ Authorization: 'Bearer ' + t });

function cargarPantalla(admin) {
  global.isFullAdmin = () => admin; global.esClienteInterno = () => false;
  delete require.cache[require.resolve('../../public/js/wolkvox-prueba.js')];
  return require('../../public/js/wolkvox-prueba.js');
}

test('pantalla: el botón sale en el ORLANT real solo para el administrador completo; los demás igual', () => {
  try {
    let W = cargarPantalla(true);
    assert.equal(W.wvPruebaVisible('ORLANT'), true);
    for (const c of ['MOBILIZE', 'CLINICA AURORA', 'HOSPITAL LA MARIA - CASTILLA', 'HOSPITAL LA MARIA - SEDE 33']) assert.equal(W.wvPruebaVisible(c), true, c);
    for (const c of ['SURA', 'HOSPITAL LA MARIA', 'ORLANT NUEVO']) assert.equal(W.wvPruebaVisible(c), false, c);
    W = cargarPantalla(false);
    assert.equal(W.wvPruebaVisible('ORLANT'), false, 'solo el administrador completo');
  } finally { delete global.isFullAdmin; delete global.esClienteInterno; }
});

test('pantalla: «Ejecutar ahora» oculto en el ORLANT real; Aurora y HLM lo siguen teniendo; el MOBILIZE real no', () => {
  try {
    const W = cargarPantalla(true);
    assert.equal(W.wvEjecutarVisible('ORLANT', { autoDisponible: true }), false);
    assert.equal(W.wvEjecutarVisible('CLINICA AURORA', { autoDisponible: true }), true);
    assert.equal(W.wvEjecutarVisible('HOSPITAL LA MARIA - CASTILLA', { autoDisponible: true }), true);
    assert.equal(W.wvEjecutarVisible('MOBILIZE', { autoDisponible: false }), false);
    assert.equal(W.wvEjecutarVisible('ORLANT', null), false);
  } finally { delete global.isFullAdmin; delete global.esClienteInterno; }
});

test('servidor: el estado del ORLANT real no ofrece skill_7 y «Probar» lo rechaza sin consultar', async () => {
  const admin = await tokenFor('admin', MASTER_PASSWORD);
  const e = await request(app).get('/api/wolkvox/estado').query({ campana: 'ORLANT' }).set(H(admin));
  assert.equal(e.status, 200, JSON.stringify(e.body));
  assert.equal(e.body.autoDisponible, true, 'el servidor sigue igual');
  assert.ok(!Object.prototype.hasOwnProperty.call(e.body.reportesNombres, 'skill_7'));
  assert.ok(!e.body.reportes.includes('skill_7'));
  assert.ok(e.body.reportes.includes('skill_1') && e.body.reportes.includes('diagram_1'));
  let consultas = 0;
  const antes = app.locals.wolkvoxFetch;
  app.locals.wolkvoxFetch = async () => { consultas++; throw new Error('no debía consultar'); };
  try {
    const p = await request(app).post('/api/wolkvox/probar').set(H(admin)).send({ campana: 'ORLANT', reporte: 'skill_7', fecha: '2026-12-01' });
    assert.equal(p.status, 400, JSON.stringify(p.body));
    assert.equal(p.body.codigo, 'reporte');
    assert.match(p.body.error, /skill_7 no se usa en ORLANT/);
  } finally { app.locals.wolkvoxFetch = antes; }
  assert.equal(consultas, 0);
  // El MOBILIZE real conserva skill_7 en su lista (autorización A24).
  const m = await request(app).get('/api/wolkvox/estado').query({ campana: 'MOBILIZE' }).set(H(admin));
  assert.equal(m.status, 200);
  assert.ok(Object.prototype.hasOwnProperty.call(m.body.reportesNombres, 'skill_7'));
});

test('servidor: el panel del ORLANT real sigue cerrado para quien no es administrador completo', async () => {
  const r = await request(app).get('/api/wolkvox/estado').query({ campana: 'ORLANT' });
  assert.equal(r.status, 401);
});
