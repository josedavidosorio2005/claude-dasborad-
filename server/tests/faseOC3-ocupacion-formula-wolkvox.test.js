// faseOC3-ocupacion-formula-wolkvox.test.js — Fase OC3 (02/12/2026): la ocupación del tablero usa la fórmula del informe
// de Wolkvox «1. Agente tiempo por estado», validada contra noviembre (20 asesores, error medio 0,02 pts):
// OCCUPANCY = Σ (entrante + saliente + ACW) ÷ Σ (conectado − auxiliares). Datos INVENTADOS.
'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const OC = require('../ocupacion');
const L = require('../../public/js/trafico-logic.js');

test('OC3: agent_1 guarda tiempo ocupado (entrante + saliente + ACW) y base (conectado − aux), sin la cédula', () => {
  const p = OC.filasDeAgent1([{ agent_name: 'ASESORA OC3', agent_dni: '1000000333', occupancy: '50 %', login_time: '08:00:00', aux_time: '02:00:00', inbound_time: '02:00:00', outbound_time: '00:30:00', acw_time: '00:30:00' }]);
  assert.deepEqual(p.filas.map((f) => [f.ocupacion, f.loginSeg, f.ocupadoSeg, f.baseSeg]), [[50, 28800, 10800, 21600]]);
  assert.ok(!JSON.stringify(p).includes('1000000333'));
});

test('OC3: el mes es Σ ocupado ÷ Σ base (como Wolkvox), no el promedio de los días', () => {
  // Día 1: 1 h ocupada de 2 h base (50 %); día 2: 1 h de 8 h (12,5 %). Wolkvox: 2 h ÷ 10 h = 20 %; promedio de días: 31,3 %.
  const f = [{ fecha: '2026-11-03', agente: 'A', ocupacion: 50, loginSeg: 9000, ocupadoSeg: 3600, baseSeg: 7200 },
    { fecha: '2026-11-04', agente: 'A', ocupacion: 12.5, loginSeg: 30000, ocupadoSeg: 3600, baseSeg: 28800 }];
  const a = L.ocupacionAgregar(f, { granularidad: 'mes' });
  assert.equal(a.promedio, 20);
  assert.deepEqual(a.porAsesor, [{ agente: 'A', dias: 2, promedio: 20 }]);
  assert.deepEqual(a.serie, [{ periodo: '2026-11', promedio: 20, n: 2 }]);
});

test('OC3: días cargados antes (sin los dos tiempos) pesan por su tiempo conectado', () => {
  const f = [{ fecha: '2026-11-03', agente: 'A', ocupacion: 50, loginSeg: 3600 }, { fecha: '2026-11-04', agente: 'A', ocupacion: 20, loginSeg: 7200 }];
  assert.equal(L.ocupacionAgregar(f, {}).promedio, 30);
});
