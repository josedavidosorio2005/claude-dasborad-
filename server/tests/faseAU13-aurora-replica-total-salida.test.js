// faseAU13-aurora-replica-total-salida.test.js — Fase AU13 (pedido del usuario, 30/11/2026): la réplica «CLINICA AURORA
// PRUEBAS API» tiene, como la Aurora real, «Llamadas y WhatsApp de salida» y «Total tráfico», leyendo de la RÉPLICA. La
// salida de llamadas con la regla de Aurora (solo el total); el WhatsApp de salida en 0 con la nota «pendiente definición
// de colas». La Aurora real no cambia. Datos INVENTADOS.
'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { db } = require('./helpers');
const dbMod = require('../db');
const t = require('../tipificaciones');
const { salidaCombinadaPorMes } = require('../salida-cdr');
const { totalTraficoPorMes } = require('../total-trafico');

const R = 'CLINICA AURORA PRUEBAS API';
const AU = 'CLINICA AURORA';
const lay = (c) => JSON.parse((db.prepare('SELECT layout FROM dashboards_config WHERE cliente = ?').get(c) || { layout: '{}' }).layout);

test('tablero: la réplica tiene Salida y Total tráfico de la réplica, con la nota de WhatsApp, en el orden de la real; idempotente', () => {
  const antesAu = JSON.stringify(lay(AU));
  dbMod.totalSalidaAuroraReplica();
  dbMod.totalSalidaAuroraReplica();
  dbMod.quitarNotaSalidaAuroraReplica(); // Fase AU17: sin la nota «pendiente definición de colas»
  for (const tb of lay(R).tabs) for (const p of tb.panels || []) assert.equal(p.notaWhatsappSalida, undefined, 'Fase AU17: sin nota de salida pendiente');
  const tabs = lay(R).tabs;
  const real = lay(AU).tabs.map((x) => x.key);
  for (const k of ['salida', 'total_trafico']) {
    const tab = tabs.find((x) => x.key === k);
    assert.ok(tab, 'tiene ' + k);
    assert.equal(tabs.filter((x) => x.key === k).length, 1, 'una sola vez: ' + k);
    const tr = lay(AU).tabs.find((x) => x.key === k);
    assert.equal(tab.label, tr.label);
    assert.equal(!!tab.oculta, !!tr.oculta, 'mismo estado que en la real');
    for (const p of tab.panels) { assert.equal(p.campana, R); }
  }
  const pos = tabs.map((x) => real.indexOf(x.key)).filter((i) => i !== -1);
  assert.deepEqual(pos, [...pos].sort((a, b) => a - b), 'orden de la real');
  assert.equal(JSON.stringify(lay(AU)), antesAu, 'la Aurora real no cambia');
});

test('salida y total: llamadas de salida con la regla de Aurora (solo el total); WhatsApp de salida en 0 aunque haya filas de salida', () => {
  const fila = (agente, skill, tipo, skillId, n) => Array.from({ length: n }, (_, k) => [`2026-10-0${k + 1} 08:00:00`, agente, 'GESTION', skill, tipo, skillId]);
  const cargar = (campana, canal, filas) => t.cargarTipificaciones(db, { campana, canal, archivoNombre: 'x.xlsx', cargadoPorNombre: 'test', filas: filas.map((f) => { const o = {}; t.CAMPOS_FILA.forEach((c) => { o[c] = null; }); o.fecha = f[0]; o.agente = f[1]; o.tipificacion = f[2]; o.skill = f[3]; o.tipoInteraccion = f[4]; o.skillId = f[5]; return t.CAMPOS_FILA.map((c) => o[c]); }) });
  cargar(R, 'LLAMADAS', [...fila('ASESOR A', '-', 'out_pre', '-', 4), ...fila('ASESOR A', 'LINEA DE ENTRADA', 'inbound', '4009', 3)]);
  cargar(R, 'WHATSAPP', [...fila('ASESOR A', 'Confirmaciones WhatsApp', 'outbound_ma', '0', 5), ...fila('ASESOR A', 'Skill 4062', 'inbound', '4062', 2)]);
  const oct = salidaCombinadaPorMes(db, R).find((f) => f.mes === '2026-10');
  assert.equal(oct.llamadasSinAsignar, 4);
  assert.deepEqual([oct.llamadas3p, oct.llamadasGeneral], [0, 0]);
  assert.equal(oct.wpp3p + oct.wppGeneral + oct.wppSinAsignar, 5, 'Fase AU17: el código de skill 0 es salida (ya no «pendiente»); 4062 no');
  assert.equal(oct.sinLineas, true);
  assert.equal(oct.asesoresSinAsignar, 0);
  const tt = totalTraficoPorMes(db, R).find((f) => f.mes === '2026-10');
  assert.equal(tt.llamadasSalida, 4);
  assert.equal(tt.whatsappSalida, 5);
  assert.equal(t.condSalidaWhatsappSql(AU).includes('4062'), true, 'la Aurora real sigue con sus colas');
});
