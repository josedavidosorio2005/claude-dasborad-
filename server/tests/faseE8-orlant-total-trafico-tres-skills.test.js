// faseE8-orlant-total-trafico-tres-skills.test.js — Fase E8 (Edwin, 02/12/2026; OK del usuario): en ORLANT, Total
// tráfico cuenta como llamadas de entrada solo CALL INBOUND ORLANT 3P, CALL INBOUND ORLANT GENERAL y REGIMEN ESPECIALES,
// igual que Tráfico de llamadas (Fase E7). No se borra nada; otros clientes no cambian. Datos INVENTADOS.
'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { db } = require('./helpers');
const { totalTraficoPorMes } = require('../total-trafico');

const ins = db.prepare("INSERT INTO calidad_nivel_servicio_diario (fecha, skillName, campana, totalLlamadas, contestadas, llamadasAbandonadas, createdAt) VALUES (?,?,?,?,?,?,'2026-07-16T00:00:00Z')");
const SKILLS = { 'CALL INBOUND ORLANT 3P': [100, 90], 'CALL INBOUND ORLANT GENERAL': [80, 70], 'REGIMEN ESPECIALES': [20, 19], CONFIRMACIONES: [50, 50], 'CANCELACIONES Y REPROGRAMACION': [30, 30], 'ATENCION TUTELAS': [5, 5] };
for (const [s, [n, c]] of Object.entries(SKILLS)) { ins.run('2026-07-15', s, 'ORLANT', n, c, n - c); ins.run('2026-07-15', s, 'MOBILIZE', n, c, n - c); }

test('Fase E8: ORLANT › Total tráfico, llamadas de entrada solo de las 3 skills de Edwin', () => {
  const jul = totalTraficoPorMes(db, 'ORLANT').find((f) => f.mes === '2026-07');
  assert.equal(jul.llamadasEntrada, 200, 'antes sumaba 285 (con CONFIRMACIONES, CANCELACIONES y TUTELAS)');
  assert.equal(jul.llamadasContestadas, 179);
});

test('Fase E8: no se borra nada y otros clientes no cambian', () => {
  assert.equal(db.prepare("SELECT COUNT(*) n FROM calidad_nivel_servicio_diario WHERE campana = 'ORLANT' AND fecha = '2026-07-15'").get().n, 6);
  const jul = totalTraficoPorMes(db, 'MOBILIZE').find((f) => f.mes === '2026-07');
  assert.equal(jul.llamadasEntrada, 285);
});
