'use strict';
// Fase AUR1 (Edwin aprobó, transmitido por el usuario el 03/12/2026; plan: docs/plan-aurora-real-api.md): la Aurora
// REAL con la API, igual que la réplica y con el reloj del ORLANT real. APAGADA mientras no exista
// WOLKVOX_AURORA_REAL_ACTIVO=1 (lo crea el usuario en SSM). Datos y token inventados.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { db } = require('./helpers');
const auto = require('../wolkvox-auto');
const D = require('../wolkvox-destinos');

const AU = 'CLINICA AURORA';
const ENV = { NODE_ENV: 'test', WOLKVOX_AURORA_TOKEN: 'TOKEN-FALSO-AUR1-no-es-real', WOLKVOX_AURORA_SERVIDOR: 'servidorfalsoaur1' };

test('destino aurora_real: la Aurora real, no interna, operación AURORA, con interruptor y lista propios', () => {
  const d = D.DESTINOS.aurora_real;
  assert.equal(d.campana, AU);
  assert.equal(d.interna, false);
  assert.equal(d.operacion, 'AURORA');
  assert.equal(d.interruptor, 'WOLKVOX_AURORA_REAL_ACTIVO');
  assert.equal(d.modulos, 'WOLKVOX_AURORA_REAL_MODULOS');
  assert.notEqual(d.interruptor, D.DESTINOS.aurora_replica.interruptor, 'encender la réplica no enciende la real');
  assert.notEqual(d.modulos, D.DESTINOS.aurora_replica.modulos);
  assert.equal(D.destinoAuto(AU), d);
  assert.equal(D.destinoInterno(AU), null);
  assert.equal(D.destinoAuto('CLINICA AURORA PRUEBAS API'), D.DESTINOS.aurora_replica);
  assert.equal(D.destinoAuto('ORLANT'), D.DESTINOS.orlant_real);
  for (const otro of ['HOSPITAL LA MARIA', 'SURA', 'MOBILIZE', '']) assert.equal(D.destinoAuto(otro), null, otro);
});

test('módulos: los de la réplica, nunca skill_7 ni lo que no está en el mapeo de Edwin', () => {
  const d = D.DESTINOS.aurora_real;
  for (const m of ['flujo', 'cdr', 'whatsapp', 'whatsapp_nivel']) assert.equal(D.moduloPermitido(d, m), true, m);
  for (const m of ['flujo_hora', 'encuesta', 'no_conectadas', 'abandonadas', 'ocupacion']) assert.equal(D.moduloPermitido(d, m), false, m);
  assert.equal(D.flujoEnLista(d, 'cdr,whatsapp'), false, 'el Flujo también va por la lista');
  assert.equal(D.flujoEnLista(d, 'flujo,cdr'), true);
  assert.equal(d.filtros, D.FILTROS_AURORA);
  for (const k of ['soloSkillFlujo', 'colaNivelWa', 'colasPropiasWa', 'tiemposDesdeSkill10', 'saltarDiaValidate', 'cdrDiasPorConsulta', 'esperaDesdeAsa', 'ahtDesdeCdr', 'cdrEsperaMs', 'perfilCdr', 'cuentasPrueba', 'flujoPorModulos']) {
    assert.equal(d[k], D.DESTINOS.aurora_replica[k], k);
  }
  assert.ok(!d.flujoHoraSoloAht && !d.skill7PorDia && !d.esperaEjecutarMs && !d.diagnosticoAhtCdr, 'nada de skill_7 ni de la espera corta de la réplica');
});

test('reloj del ORLANT real (7:00, día anterior, 5 s, al primer 403 se para) y solo desde diciembre de 2026', () => {
  const d = D.DESTINOS.aurora_real;
  assert.deepEqual([...d.horasProgramadas], [7]);
  assert.deepEqual([...d.horasProgramadas], [...D.DESTINOS.orlant_real.horasProgramadas], 'mismo reloj que el ORLANT real');
  assert.equal(d.diaAnterior, true);
  assert.equal(d.porDia, true);
  assert.equal(d.esperaEntreConsultasMs, 5000);
  assert.equal(d.pararEn403, true);
  assert.equal(d.ejecutarAhora, true);
  assert.equal(d.desdeMes, '2026-12');
  assert.deepEqual(D.recortarPlan(d, [{ mes: '2026-10' }, { mes: '2026-11' }, { mes: '2026-12' }]).map((m) => m.mes), ['2026-12']);
});

test('programador APAGADO (sin WOLKVOX_AURORA_REAL_ACTIVO, con 0 o con otro valor): ni una consulta y la Aurora real no cambia', async () => {
  const huella = () => ['calidad_nivel_servicio_diario', 'tipificaciones', 'trafico_whatsapp', 'whatsapp_tiempos']
    .map((t) => t + ':' + db.prepare('SELECT COUNT(*) n FROM ' + t + ' WHERE campana = ?').get(AU).n).join(' ');
  const antes = huella();
  for (const v of [undefined, '0', 'true']) {
    const llamadas = [];
    const env = Object.assign({}, ENV, v === undefined ? {} : { WOLKVOX_AURORA_REAL_ACTIVO: v }, { WOLKVOX_AURORA_REAL_MODULOS: 'flujo,cdr,whatsapp,whatsapp_nivel' });
    const p = auto.iniciar(db, {
      reloj: () => new Date('2026-12-05T12:05:00Z'), cadaMs: 3600 * 1000, env,
      fetchImpl: (url) => { llamadas.push(String(url)); return Promise.reject(new Error('no debía consultar')); },
      logEvent: require('../routes/shared').logEvent,
    });
    try { await p.tick(); } finally { p.detener(); }
    assert.equal(llamadas.length, 0, String(v));
    db.prepare("DELETE FROM wolkvox_auto_corridas WHERE franja LIKE '2026-12-05%'").run();
  }
  assert.equal(huella(), antes);
});

test('programador: la Aurora real va con el reloj del ORLANT real, después de él y antes de la réplica (nunca dos consultas a la vez)', () => {
  const src = fs.readFileSync(path.join(__dirname, '..', 'wolkvox-auto.js'), 'utf8');
  const a = src.indexOf("correrReplicaInterna('orlant_real'");
  const b = src.indexOf("correrReplicaInterna('aurora_real'");
  const c = src.indexOf("correrReplicaInterna('aurora_replica'");
  assert.ok(a > 0 && b > a && c > b);
  assert.match(src, /if \(corrOrl\) await correrReplicaInterna\('aurora_real', \{ db, env, ahora, franja: f2, deps, leer \}\);/);
});

test('meses por pestaña: la Aurora real como ORLANT (Fase E2); la réplica y los demás no', () => {
  const src = fs.readFileSync(path.join(__dirname, '..', '..', 'public', 'js', 'mes-global-logic.js'), 'utf8');
  assert.match(src, /var GD_CLIENTES_MESES_POR_PESTANA = \['ORLANT', 'CLINICA AURORA'\];/);
});
