// orlant-nuevo-agendas-cruda-10dic.test.js — revisión del 10/12/2026: con la base CRUDA de agendas (usuario y código de
// entidad), el ORLANT nuevo mostraba 1 asesor y todo como 3P porque leía el asesor y la línea tal como se guardan. Ahora
// usa la misma traducción que la pestaña Agendas (AGENDAS_FUENTE): usuario -> asesor (Administrativo › Usuarios),
// código de entidad -> línea (sin código en la lista, 3P) y código de sede -> nombre. Datos SIEMPRE inventados.
'use strict';
const { test, after } = require('node:test');
const assert = require('node:assert/strict');
const { db, cleanup } = require('./helpers');
const ON = require('../orlant-nuevo');
const L = require('../../public/js/orlant-nuevo-logic.js');
const AG = require('../agendas');

after(cleanup);
const C = 'ORLANT';
const t = new Date().toISOString();

// Base cruda: el asesor y la línea guardados no dicen nada (asesor = el usuario, sin TIPO DE LINEA).
const A = db.prepare(`INSERT INTO agendas (campana, asesor, sede, examen, especialidad, profesional, fechaSolicitud, tipoLinea, entidad,
  usuario, codigoEntidad, createdAt) VALUES (?, ?, ?, 'E', 'AUDIOLOGIA', 'P', ?, ?, 'EPS UNO', ?, ?, ?)`);
A.run(C, 'U-ANA', '1', '2026-11-02 08:00:00', '3P', 'U-ANA', 'COD-GEN', t);
A.run(C, 'U-ANA', '1', '2026-11-02 09:00:00', '3P', 'U-ANA', 'COD-3P', t);
A.run(C, 'U-BETO', '2', '2026-11-02 10:00:00', '3P', 'U-BETO', 'COD-GEN', t);
A.run(C, 'U-NADIE', '2', '2026-11-03 10:00:00', '3P', 'U-NADIE', 'COD-OTRO', t); // usuario y código sin lista
// Formato anterior (sin usuario): asesor y línea del archivo, como antes.
A.run(C, 'CARLA PRUEBA', 'SEDE SUR', '2026-11-03 11:00:00', 'GENERAL', null, null, t);
const U = db.prepare("INSERT INTO agendas_usuarios (campana, usuario, asesor, fechaCambio, updatedAt) VALUES (?, ?, ?, NULL, ?)");
U.run(C, 'U-ANA', 'ANA PRUEBA', t); U.run(C, 'U-BETO', 'BETO PRUEBA', t);
const K = db.prepare('INSERT INTO agendas_codigos_entidad (campana, codigo, linea, updatedAt) VALUES (?, ?, ?, ?)');
K.run(C, 'COD-GEN', 'GENERAL', t); K.run(C, 'COD-3P', '3P', t);

test('agd: el asesor del usuario y la línea del código de entidad (como la pestaña Agendas)', () => {
  const d = ON.datos(db, { rol: 'ADMIN' }, C);
  const nov = d.agd.filter((r) => r[0].startsWith('2026-11')).map((r) => r.join('|')).sort();
  assert.deepEqual(nov, [
    '2026-11-02|3P|ANA PRUEBA|1', '2026-11-02|GENERAL|ANA PRUEBA|1', '2026-11-02|GENERAL|BETO PRUEBA|1',
    '2026-11-03|3P|Usuario U-NADIE (sin asesor)|1', '2026-11-03|GENERAL|CARLA PRUEBA|1',
  ]);
  // Mismos totales por línea que la pestaña Agendas (agendasPorLinea).
  const porL = {}; nov.forEach((x) => { const p = x.split('|'); porL[p[1]] = (porL[p[1]] || 0) + Number(p[3]); });
  const viejo = AG.agendasPorLinea(db, { campana: C }).filter((x) => String(x.mes).startsWith('2026-11'));
  const viejoPorL = {}; viejo.forEach((x) => { viejoPorL[x.tipoLinea] = (viejoPorL[x.tipoLinea] || 0) + x.cantidad; });
  assert.equal(porL.GENERAL, 3); assert.equal(porL['3P'], 2);
  assert.deepEqual(porL, viejoPorL, 'igual que la pestaña Agendas');
});

test('pantalla: asesores que agendan y la serie General salen de la traducción', () => {
  const d = ON.datos(db, { rol: 'ADMIN' }, C);
  const R = L.onAgendas(d.agd, '2026', ['3P', 'GENERAL'], ['3P', 'GENERAL'], false);
  assert.equal(R.asesores, 4, 'ANA, BETO, CARLA y el usuario sin asesor');
  assert.equal(L.onAgendas(d.agd, '2026', ['GENERAL'], ['GENERAL'], false).asesores, 3);
});

test('agx: la sede de la base cruda con su nombre (código 1 -> Sede Principal) y la línea traducida', () => {
  const d = ON.datos(db, { rol: 'ADMIN' }, C);
  const sedes = d.agx.sede.filter((r) => r[0].slice(0, 4) === '2026').map((r) => [r[0].slice(0, 4)].concat(r.slice(1)).join('|')).sort();
  assert.ok(sedes.includes('2026|GENERAL|Sede Principal|1'), sedes.join(' · '));
  assert.ok(sedes.includes('2026|3P|Sede Principal|1'));
  assert.ok(sedes.includes('2026|GENERAL|Sede Poblado|1'));
});
