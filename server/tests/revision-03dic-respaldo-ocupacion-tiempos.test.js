// revision-03dic-respaldo-ocupacion-tiempos.test.js — Revisión del 03/12/2026: antes de reemplazar un día de ocupación
// (corrida de las 7:00 o «Ejecutar ahora») se respalda lo que había, pero el respaldo no guardaba los dos tiempos de la
// fórmula de Wolkvox (Fase OC3: tiempo ocupado y base = conectado − auxiliares). Un día restaurado desde ahí ya no
// cuadraría con Wolkvox. Ahora el respaldo los guarda; a una tabla de respaldo vieja solo se le agregan las columnas.
// Datos INVENTADOS.
'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { db } = require('./helpers');
const OC = require('../ocupacion');

test('Respaldo de la ocupación: guarda también el tiempo ocupado y la base (Fase OC3)', () => {
  const fecha = '2026-10-07';
  const dia = (a, b) => [
    { agenteId: '71', agente: 'ASESORA UNO', ocupacion: 25, loginSeg: 28800, ocupadoSeg: a, baseSeg: 24000 },
    { agenteId: '72', agente: 'ASESOR DOS', ocupacion: 50, loginSeg: 28800, ocupadoSeg: b, baseSeg: 20000 },
  ];
  OC.cargarDia(db, { campana: 'ORLANT', fecha, filas: dia(6000, 10000), archivoNombre: 'prueba' });
  // Se repite el día (como la corrida de las 7:00 o «Ejecutar ahora»): reemplaza, con respaldo de lo anterior.
  OC.cargarDia(db, { campana: 'ORLANT', fecha, filas: dia(7000, 11000), archivoNombre: 'prueba' });
  const resp = db.prepare("SELECT agente, ocupacion, loginSeg, ocupadoSeg, baseSeg FROM wolkvox_ocupacion_respaldo WHERE campana = 'ORLANT' AND fecha = ? ORDER BY agente").all(fecha);
  assert.deepEqual(resp, [
    { agente: 'ASESOR DOS', ocupacion: 50, loginSeg: 28800, ocupadoSeg: 10000, baseSeg: 20000 },
    { agente: 'ASESORA UNO', ocupacion: 25, loginSeg: 28800, ocupadoSeg: 6000, baseSeg: 24000 },
  ]);
  // Lo vigente es la segunda carga.
  assert.deepEqual(db.prepare("SELECT ocupadoSeg FROM wolkvox_ocupacion WHERE campana = 'ORLANT' AND fecha = ? ORDER BY agente").all(fecha).map((r) => r.ocupadoSeg), [11000, 7000]);
});

test('Respaldo de la ocupación: una tabla de respaldo vieja recibe las dos columnas sin perder filas', () => {
  const Database = require('better-sqlite3');
  const mem = new Database(':memory:');
  mem.exec(`CREATE TABLE wolkvox_ocupacion_respaldo (id INTEGER PRIMARY KEY AUTOINCREMENT, campana TEXT NOT NULL, fecha TEXT NOT NULL,
      agenteId TEXT, agente TEXT, ocupacion REAL, loginSeg INTEGER, guardadoEn TEXT NOT NULL);
    INSERT INTO wolkvox_ocupacion_respaldo (campana, fecha, agenteId, agente, ocupacion, loginSeg, guardadoEn)
      VALUES ('ORLANT', '2026-09-01', '1', 'ASESOR VIEJO', 40, 3600, '2026-12-02T00:00:00Z');`);
  OC.asegurarTabla(mem);
  OC.asegurarTabla(mem); // idempotente
  const cols = mem.prepare('PRAGMA table_info(wolkvox_ocupacion_respaldo)').all().map((c) => c.name);
  assert.ok(cols.includes('ocupadoSeg') && cols.includes('baseSeg'));
  assert.deepEqual(mem.prepare('SELECT agente, ocupacion, loginSeg, ocupadoSeg, baseSeg FROM wolkvox_ocupacion_respaldo').all(),
    [{ agente: 'ASESOR VIEJO', ocupacion: 40, loginSeg: 3600, ocupadoSeg: null, baseSeg: null }]);
  mem.close();
});
