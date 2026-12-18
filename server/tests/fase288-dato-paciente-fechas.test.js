// fase288-dato-paciente-fechas.test.js — Fase 288 (revision del 07/11, hallazgo #11):
// una fecha («15-10-2026», «2026-10-15», con o sin hora) no es un dato de paciente, y el
// mensaje dice que numero se rechazo. Textos INVENTADOS.
'use strict';
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { db, app, request, tokenFor, MASTER_PASSWORD } = require('./helpers');
const D = require('../datos-paciente');

const H = (t) => ({ Authorization: 'Bearer ' + t });

// 18/12/2026 (auditoría #12): la asesora tiene que estar en la lista del formulario. Estas asesoras inventadas entran como
// alias de la campaña durante la prueba (la lista los incluye) y se quitan al terminar.
const ASESORAS_DE_LA_LISTA = ["Asesora Inventada"];
before(() => { const ins = db.prepare("INSERT OR IGNORE INTO alias_asesores (campana, alias, canonico, createdAt) VALUES (?, ?, ?, '2031-12-18')"); ASESORAS_DE_LA_LISTA.forEach((n) => ins.run('CLINICA AURORA', n, n)); });
after(() => { const del = db.prepare("DELETE FROM alias_asesores WHERE campana = 'CLINICA AURORA' AND alias = ? AND createdAt = '2031-12-18'"); ASESORAS_DE_LA_LISTA.forEach((n) => del.run(n)); });

test('las fechas pasan; documentos y telefonos no (tambien junto a una fecha)', () => {
  for (const t of ['Cita del 15-10-2026 mal agendada', 'cita 2026-10-15 10:30', '15 10 2026', '15.10.2026', '15/10/2026', '1-2-2026', 'ID 4062 y 4063', '']) {
    assert.equal(D.datoPacienteEncontrado(t), null, t);
  }
  const casos = { 'cédula 1036555777': '1036555777', 'Llamar al 300 123 4567': '300 123 4567', 'doc 1.036.555.777': '1.036.555.777',
    'el 2026-10-15 llamó al 3001234567': '3001234567', 'número 99-99-2026': '99-99-2026' };
  for (const [t, n] of Object.entries(casos)) assert.equal(D.datoPacienteEncontrado(t), n, t);
});

test('el mensaje dice el campo y el numero rechazado', () => {
  const m = D.mensajeDatoPaciente('La observación', 'Paciente con cédula 1036555777');
  assert.match(m, /^La observación tiene «1036555777»/);
  assert.match(m, /datos de pacientes/);
});

test('Errores y monitoreos: la fecha con guiones se guarda; en ORLANT el documento se guarda y el plan de accion de Errores lo rechaza con el numero en el mensaje', async () => {
  const admin = await tokenFor('admin', MASTER_PASSWORD);
  const ok = await request(app).post('/api/calidad/errores').set(H(admin)).send({ campana: 'CLINICA AURORA', mes: '2026-10', asesor: 'Asesora Inventada', observacion: 'Cita del 15-10-2026 en la sede equivocada' });
  assert.equal(ok.status, 201, JSON.stringify(ok.body));
  // Fase 347: en Errores la observacion con documento ya se guarda (ver fase347-errores-observacion-documentos).
  const answers = Object.fromEntries(Array.from({ length: 17 }, (_, i) => [String(i + 1), 'SI']));
  const base = { campana: 'ORLANT', asesor: 'Asesor Inventado', fecha: '2026-10-15', answers };
  assert.equal((await request(app).post('/api/monitoreos').set(H(admin)).send({ ...base, observaciones: 'Llamada del 2026-10-15 10:30, bien.' })).status, 201);
  // 16/12/2026: en los monitoreos de ORLANT tambien se guarda; SURA lo sigue rechazando (ver calidad-observaciones-documento-16dic).
  assert.equal((await request(app).post('/api/monitoreos').set(H(admin)).send({ ...base, observaciones: 'Llamar al 3001234567' })).status, 201);
  const plan = await request(app).put('/api/calidad/errores/plan').set(H(admin)).send({ campana: 'CLINICA AURORA', mes: '2026-10', texto: 'Llamar al 3001234567' });
  assert.equal(plan.status, 400, JSON.stringify(plan.body));
  assert.match(plan.body.error, /^El plan de acción tiene «3001234567»/);
});
