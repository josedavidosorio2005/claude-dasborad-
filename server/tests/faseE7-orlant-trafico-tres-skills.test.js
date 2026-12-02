// faseE7-orlant-trafico-tres-skills.test.js — Fase E7 (Edwin, 02/12/2026; OK del usuario): en ORLANT, Tráfico de
// llamadas cuenta SOLO CALL INBOUND ORLANT 3P, CALL INBOUND ORLANT GENERAL y REGIMEN ESPECIALES, en todos los meses.
// Las otras skills de las bases manuales siguen guardadas (no se borra nada). Otros clientes no cambian. Datos INVENTADOS.
'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { request, app, db, tokenFor, MASTER_PASSWORD } = require('./helpers');

const ins = db.prepare("INSERT INTO calidad_nivel_servicio_diario (fecha, skillName, campana, totalLlamadas, contestadas, llamadasAbandonadas, createdAt) VALUES (?,?,?,?,?,?,'2026-08-16T00:00:00Z')");
const SKILLS = { 'CALL INBOUND ORLANT 3P': 100, 'CALL INBOUND ORLANT GENERAL': 80, 'REGIMEN ESPECIALES': 20, CONFIRMACIONES: 50, 'CANCELACIONES Y REPROGRAMACION': 30, 'ATENCION TUTELAS': 5 };
for (const [s, n] of Object.entries(SKILLS)) { ins.run('2026-08-15', s, 'ORLANT', n, n, 0); ins.run('2026-08-15', s, 'MOBILIZE', n, n, 0); }

async function filas(campana) {
  const t = await tokenFor('admin', MASTER_PASSWORD);
  const r = await request(app).get('/api/calidad/nivel-servicio/diario?campana=' + encodeURIComponent(campana)).set({ Authorization: 'Bearer ' + t });
  assert.equal(r.status, 200);
  return r.body.filter((f) => String(f.fecha).slice(0, 10) === '2026-08-15');
}

test('Fase E7: ORLANT › Tráfico de llamadas solo trae las 3 skills de Edwin', async () => {
  const f = await filas('ORLANT');
  assert.deepEqual(f.map((x) => x.skillName).sort(), ['CALL INBOUND ORLANT 3P', 'CALL INBOUND ORLANT GENERAL', 'REGIMEN ESPECIALES']);
  assert.equal(f.reduce((s, x) => s + x.totalLlamadas, 0), 200, 'sin CONFIRMACIONES, CANCELACIONES ni TUTELAS');
});

test('Fase E7: no se borra nada (las otras skills siguen guardadas)', () => {
  assert.equal(db.prepare("SELECT COUNT(*) n FROM calidad_nivel_servicio_diario WHERE campana = 'ORLANT' AND fecha = '2026-08-15'").get().n, 6);
});

test('Fase E7: otros clientes no cambian', async () => {
  assert.equal((await filas('MOBILIZE')).length, 6);
});
