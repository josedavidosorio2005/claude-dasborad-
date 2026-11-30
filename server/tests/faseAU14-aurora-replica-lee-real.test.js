// faseAU14-aurora-replica-lee-real.test.js — Fase AU14 (OK escrito del usuario, 30/11/2026): la réplica «CLINICA AURORA
// PRUEBAS API» muestra Agendas, Inasistencia y Encuestas LEYENDO (solo GET) la Aurora real: sus paneles apuntan a
// «CLINICA AURORA», sin copiar ni modificar nada de la real y sin módulos de carga nuevos en la réplica.
'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { db } = require('./helpers');
const dbMod = require('../db');

const R = 'CLINICA AURORA PRUEBAS API';
const AU = 'CLINICA AURORA';
const LEEN = ['agendas_usuaria', 'inasistencia_au', 'encuestas_au'];
const lay = (c) => JSON.parse((db.prepare('SELECT layout FROM dashboards_config WHERE cliente = ?').get(c) || { layout: '{}' }).layout);

test('las 3 pestañas leen la real, con la nota, el mismo estado y el orden de la real; idempotente; la real no cambia', () => {
  const antesAu = JSON.stringify(lay(AU));
  const antesReg = JSON.stringify(db.prepare('SELECT * FROM clientes_registro WHERE nombre = ?').get(AU));
  dbMod.pestanasLeenAuroraRealReplica();
  dbMod.pestanasLeenAuroraRealReplica();
  const tabs = lay(R).tabs;
  for (const k of LEEN) {
    const tab = tabs.find((x) => x.key === k);
    const tr = lay(AU).tabs.find((x) => x.key === k);
    assert.ok(tab && tr, k);
    assert.equal(tabs.filter((x) => x.key === k).length, 1);
    assert.equal(tab.label, tr.label);
    assert.equal(!!tab.oculta, !!tr.oculta);
    assert.equal(tab.panels.length, tr.panels.length);
    tab.panels.forEach((p, i) => {
      assert.equal(p.campana, AU, 'lee la real');
      assert.equal(p.leeDeReal, true);
      assert.match(p.notaFuente, /real \(solo lectura\)/);
      assert.equal(p.tipo, tr.panels[i].tipo);
    });
  }
  const real = lay(AU).tabs.map((x) => x.key);
  const pos = tabs.map((x) => real.indexOf(x.key)).filter((i) => i !== -1);
  assert.deepEqual(pos, [...pos].sort((a, b) => a - b), 'orden de la real');
  for (const k of ['calidad', 'errores', 'lineas_internas']) assert.ok(!tabs.some((x) => x.key === k), 'sin ' + k);
  assert.equal(JSON.stringify(lay(AU)), antesAu, 'el tablero real no cambia');
  assert.equal(JSON.stringify(db.prepare('SELECT * FROM clientes_registro WHERE nombre = ?').get(AU)), antesReg, 'el registro real no cambia');
  const mods = JSON.parse(db.prepare('SELECT modulos FROM clientes_registro WHERE nombre = ?').get(R).modulos);
  for (const m of ['agendas_usuaria', 'inasistencia_au', 'encuestas_au']) assert.ok(!mods.includes(m), 'sin casilla de carga: ' + m);
});
