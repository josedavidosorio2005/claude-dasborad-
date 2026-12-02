// faseE4-orlant-whatsapp-salida.test.js — Fase E4 (Edwin, reunión 02/12/2026): en ORLANT el WhatsApp de salida no
// aparecía en ningún mes. Causa: la API (chat_1) arma la hoja CON SKILL_NAME y el lector solo marcaba la salida por
// SKILL_ID 0 cuando faltaba SKILL_NAME (HistChat). Ahora el SKILL_ID 0 es salida en los dos casos, también en los
// meses ya cargados (por el SKILL_ID guardado). Datos INVENTADOS.
'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const T = require('../../public/js/tipificacion-logic.js');
const tip = require('../tipificaciones');
const { salidaCombinadaPorMes } = require('../salida-cdr');
const { db } = require('./helpers');

const C = 'ORLANT';
// La hoja que arma la API para chat_1 (CHAT_TIPIF_COLUMNAS): con SKILL_NAME y SKILL_ID.
const H = ['AGENT_NAME', 'DATE', 'DATE_CLOSE', 'DESCRIPTION_COD_ACT', 'SKILL_NAME', 'COD_ACT', 'SKILL_ID', 'CHANNEL'];
const fila = (k, skill, id) => ['ASESORA E4 ' + (k % 2), '2026-10-0' + (1 + (k % 5)) + ' 09:00:00', '2026-10-0' + (1 + (k % 5)) + ' 09:30:00', 'AGENDADA', skill, '1', id, 'whatsapp'];
const hoja = [H].concat(
  Array.from({ length: 7 }, (_, k) => fila(k, 'WHATSAPP DE SALIDA', '0')),
  Array.from({ length: 12 }, (_, k) => fila(k, 'WHATSAPP 3P', '4400')));

test('Fase E4: la hoja de la API marca el SKILL_ID 0 como salida (outbound_ma) y el resto como entrada', () => {
  const r = T.tipificacionParseFilas(hoja, null, 'WHATSAPP');
  assert.equal(r.error, undefined);
  const sal = r.filas.filter((f) => f.tipoInteraccion === 'outbound_ma');
  assert.equal(sal.length, 7);
  assert.ok(sal.every((f) => f.skill === 'WHATSAPP DE SALIDA'));
});

test('Fase E4: meses YA cargados (sin la marca) cuentan la salida por el SKILL_ID guardado, sin recargar', () => {
  const r = T.tipificacionParseFilas(hoja, null, 'WHATSAPP');
  // Como quedaron antes del arreglo: todas sin tipo de interacción.
  const filas = r.filas.map((f) => T.tipificacionFilaComoArray(Object.assign({}, f, { tipoInteraccion: null })));
  tip.cargarTipificaciones(db, { campana: C, canal: 'WHATSAPP', archivoNombre: 'API Wolkvox (chat_1)', cargadoPorNombre: 'test', filas });
  const base = { campana: C, canal: 'WHATSAPP', mes: '2026-10' };
  assert.equal(tip.tipificacionesPorTipo(db, Object.assign({ sentido: 'salida' }, base)).total, 7, 'Tipificación › salida');
  assert.equal(tip.tipificacionesPorTipo(db, Object.assign({ sentido: 'entrada' }, base)).total, 12, 'Tipificación › entrada sin la salida');
  assert.equal(tip.tipificacionesPorTipo(db, base).total, 19, 'el total no cambia');
  const oct = salidaCombinadaPorMes(db, C).find((f) => f.mes === '2026-10');
  assert.equal(oct.wpp3p + oct.wppGeneral + oct.wppSinAsignar, 7, 'Llamadas y WhatsApp de salida (y Total tráfico) ya no en 0');
});

test('Fase AU17: la réplica de Aurora ya cuenta el código de skill 0 como salida (antes «pendiente»)', () => {
  assert.equal(tip.condSalidaWhatsappSql('CLINICA AURORA PRUEBAS API'), "(tipoInteraccion = 'outbound_ma' OR TRIM(COALESCE(skillId, '')) = '0')");
});
