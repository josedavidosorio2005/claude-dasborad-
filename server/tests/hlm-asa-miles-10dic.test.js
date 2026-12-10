// hlm-asa-miles-10dic.test.js — 10/12/2026: el «Probar» de skill_1 del 07/12 en HLM Castilla mostró el ASA con coma de
// miles («9,999.99»): 1.000 s o más. aSegundos lo lee; una coma decimal u otra forma rara sigue sin leerse (vacío,
// nunca inventado). Datos SIEMPRE inventados.
'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const A = require('../wolkvox-auto');

test('aSegundos: coma de miles (1,234.56 y 12,345.6), además de lo de siempre', () => {
  assert.equal(A.aSegundos('1,234.56'), 1234.56);
  assert.equal(A.aSegundos(' 12,345.6 '), 12345.6);
  assert.equal(A.aSegundos('1,234'), 1234);
  assert.equal(A.aSegundos('1,234,567.5'), 1234567.5);
  assert.equal(A.aSegundos('7.83'), 7.83);
  assert.equal(A.aSegundos('0:01:05'), 65);
  assert.equal(A.aSegundos(65), 65);
});

test('aSegundos: lo que no es coma de miles sigue sin leerse', () => {
  for (const v of ['7,83', '1,23.4', '12,34', '1234,567', ',123', '1,234.', 'x', '']) assert.ok(Number.isNaN(A.aSegundos(v)), v);
});

test('convertirFila: el ASA y el ATA con coma de miles llegan a la fila (antes, ASA vacío)', () => {
  const r = A.convertirFila({ skill_id: '9001', skill_name: 'LINEA INVENTADA', total_calls: '10', answered_calls: '6', asa: '1,050.40', ata: '1,200.00' }, '2026-12-07');
  assert.ok(r.fila, JSON.stringify(r));
  assert.equal(r.fila.asaSegundos, 1050.4);
  assert.equal(r.fila.ataSegundos, 1200);
});
