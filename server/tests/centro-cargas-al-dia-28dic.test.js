// Cargar datos, qué tan al día está cada carga (28/12/2026, pedido de Edwin: veía fechas distintas y no sabía qué estaba al día). Datos inventados.
'use strict';
const { test, after } = require('node:test');
const assert = require('node:assert/strict');
const { db, cleanup } = require('./helpers');
after(cleanup);
const E = require('../centro-cargas-estado');
const CC = require('../centro-cargas');
const L = require('../../public/js/centro-cargas-logic.js');
require('../wolkvox-auto').asegurarTablas(db);

const carga = (id) => Object.values(CC.CARGAS_POR_MODULO).flat().find((c) => c.id === id);
const AHORA = new Date('2026-12-28T21:00:00Z'); // lunes 28/12, 16:00 en Colombia: la de las 7:00 pidió el domingo 27
const corrida = (franja, estado, consultas, detalle) => db.prepare('INSERT OR REPLACE INTO wolkvox_auto_corridas (franja, inicio, fin, estado, consultas, detalle) VALUES (?,?,?,?,?,?)').run(franja, franja.slice(0, 10) + 'T12:00:05.000Z', franja.slice(0, 10) + 'T12:01:00.000Z', estado, consultas, detalle || '');
const borrar = () => db.exec("DELETE FROM wolkvox_auto_corridas; DELETE FROM calidad_nivel_servicio_diario WHERE campana IN ('ORLANT','MOBILIZE','CLINICA AURORA'); DELETE FROM tipificaciones WHERE campana IN ('ORLANT','CLINICA AURORA'); DELETE FROM agendas WHERE campana = 'ORLANT'");
const flujo = (campana, fecha) => db.prepare("INSERT INTO calidad_nivel_servicio_diario (campana, fecha, skillName, totalLlamadas, contestadas, archivoNombre, cargadoPorNombre, createdAt) VALUES (?,?,'LINEA INVENTADA',10,9,'API Wolkvox (consulta automática)','Consulta automática Wolkvox','x')").run(campana, fecha);
const tipif = (campana, fecha) => db.prepare("INSERT INTO tipificaciones (campana, canal, agente, fecha, hora, tipificacion, skill, createdAt) VALUES (?,'LLAMADAS','ASESORA INVENTADA',?,'09:00:00','CITA','LINEA','x')").run(campana, fecha);
const estado = (campana, id, ahora) => E.estadoCarga(db, campana, carga(id), E.corridasDe(db, campana, ahora || AHORA), ahora || AHORA);

test('Domingo sin llamadas: la consulta salió bien, los datos llegan hasta el sábado y no es una falla', () => {
  borrar();
  for (const d of ['2026-12-26', '2026-12-27', '2026-12-28']) { corrida(d + ' 07 orlant real', 'ok', 1); corrida(d + ' 07 orlant real cdr', 'ok', 1); }
  flujo('ORLANT', '2026-12-26'); tipif('ORLANT', '2026-12-26');
  assert.deepEqual(estado('ORLANT', 'flujo_llamadas'), { hasta: '2026-12-26', auto: { consulta: '2026-12-28T12:01:00.000Z', pide: '2026-12-27', fallo: null, faltan: [] } });
  const x = L.centroAlDia({ estado: estado('ORLANT', 'tipificacion_llamadas'), meses: [] });
  assert.deepEqual(x, { solo: true, mal: false, como: 'Se carga solo · última consulta: 28/12/2026 07:01', datos: 'Datos hasta el 26/12/2026', nota: 'El 27/12/2026 no hubo datos en Wolkvox' });
});

test('Festivo y fin de semana seguidos: dice el rango, y tampoco es una falla', () => {
  borrar();
  for (const d of ['2026-12-25', '2026-12-26', '2026-12-27', '2026-12-28']) corrida(d + ' 07 infondo real', 'ok', 1);
  const c = E.automatica(db, 'INFONDO', carga('flujo_llamadas'), E.corridasDe(db, 'INFONDO', AHORA), AHORA);
  assert.equal(c.fallo, null); assert.deepEqual(c.faltan, []);
  assert.equal(L.centroAlDia({ estado: { hasta: '2026-12-24', auto: c } }).nota, 'Del 25/12/2026 al 27/12/2026 no hubo datos en Wolkvox');
});

test('La última consulta falló: lo dice y nombra el día que falta', () => {
  borrar();
  corrida('2026-12-27 07 orlant real', 'ok', 1); corrida('2026-12-28 07 orlant real', 'error', 1); flujo('ORLANT', '2026-12-26');
  const e = estado('ORLANT', 'flujo_llamadas'), x = L.centroAlDia({ estado: e });
  assert.equal(e.auto.fallo, 'error'); assert.deepEqual(e.auto.faltan, ['2026-12-27']);
  assert.equal(x.mal, true); assert.match(x.como, /la última consulta falló: 28\/12\/2026 07:01/); assert.equal(x.nota, 'Falta traer el 27/12/2026');
});

test('Un día que falló en medio sigue avisando aunque después todo haya salido bien; al traerlo, deja de avisar', () => {
  borrar();
  corrida('2026-12-24 07 orlant real', 'ok', 1); corrida('2026-12-25 07 orlant real', 'error', 1);
  for (const d of ['2026-12-26', '2026-12-27', '2026-12-28']) corrida(d + ' 07 orlant real', 'ok', 1);
  flujo('ORLANT', '2026-12-23'); flujo('ORLANT', '2026-12-26');
  assert.deepEqual(estado('ORLANT', 'flujo_llamadas').auto, { consulta: '2026-12-28T12:01:00.000Z', pide: '2026-12-27', fallo: null, faltan: ['2026-12-24'] });
  flujo('ORLANT', '2026-12-24');
  assert.deepEqual(estado('ORLANT', 'flujo_llamadas').auto.faltan, []);
});

test('La de hoy no se hizo: lo dice pasada media hora; antes de eso no', () => {
  borrar();
  corrida('2026-12-27 07 orlant real', 'ok', 1); flujo('ORLANT', '2026-12-26');
  assert.equal(estado('ORLANT', 'flujo_llamadas', new Date('2026-12-28T12:10:00Z')).auto.fallo, null, '7:10: puede estar corriendo');
  const e = estado('ORLANT', 'flujo_llamadas').auto;
  assert.equal(e.fallo, 'no_se_hizo'); assert.deepEqual(e.faltan, ['2026-12-27']);
  // Lo mismo si la corrida paró antes de llegar a ese módulo.
  corrida('2026-12-28 07 orlant real', 'error', 1); corrida('2026-12-27 07 orlant real cdr', 'ok', 1);
  assert.equal(estado('ORLANT', 'tipificacion_llamadas').auto.fallo, 'no_se_hizo');
});

test('MOBILIZE pide el mes entero tres veces al día: un día sin datos no falta y la siguiente consulta cubre una que falló', () => {
  borrar();
  corrida('2026-12-28 00 real', 'ok', 27); corrida('2026-12-28 07 real', 'error', 3); corrida('2026-12-28 13 real', 'ok', 27); flujo('MOBILIZE', '2026-12-24');
  const e = estado('MOBILIZE', 'flujo_llamadas');
  assert.deepEqual(e.auto, { consulta: '2026-12-28T12:01:00.000Z', pide: '2026-12-27', fallo: null, faltan: [] });
  assert.equal(L.centroAlDia({ estado: e }).nota, 'Del 25/12/2026 al 27/12/2026 no hubo datos en Wolkvox', 'la de las 13:00 también pide hasta ayer: de hoy no se dice nada');
});

test('Nunca habla de un día que no se ha preguntado: todas las campañas piden hasta ayer, a cualquier hora y también el primer día del mes', () => {
  const reales = Object.values(require('../wolkvox-destinos').DESTINOS).filter((d) => d && !d.interna);
  for (const [hora, ayer, ahora] of [['2026-12-28 07', '2026-12-27', '2026-12-28T21:00:00Z'], ['2026-12-28 13', '2026-12-27', '2026-12-28T21:00:00Z'], ['2026-12-28 00', '2026-12-27', '2026-12-28T06:00:00Z'], ['2027-01-01 07', '2026-12-31', '2027-01-01T12:20:00Z']]) {
    borrar(); for (const d of reales) corrida(hora + d.sufijoFranja, 'ok', 1);
    for (const d of reales) assert.equal(E.automatica(db, d.campana, carga('flujo_llamadas'), E.corridasDe(db, d.campana, new Date(ahora)), new Date(ahora)).pide, ayer, d.campana + ' ' + hora);
  }
  // Una corrida anterior al primer mes de la campaña no pide nada, y no apaga el aviso de los días que sí faltan.
  borrar(); const h = new Date('2026-12-03T13:00:00Z');
  corrida('2026-12-01 07 aurora real', 'ok', 0); corrida('2026-12-02 07 aurora real', 'error', 1); corrida('2026-12-03 07 aurora real', 'ok', 1);
  assert.deepEqual(E.automatica(db, 'CLINICA AURORA', carga('flujo_llamadas'), E.corridasDe(db, 'CLINICA AURORA', h), h).faltan, ['2026-12-01']);
});

test('A mano: lo que no tiene consulta, la que no pide nada y la que lleva tres días apagada', () => {
  borrar();
  corrida('2026-12-28 07 orlant real', 'ok', 1);
  assert.equal(estado('ORLANT', 'agendas').auto, null);
  corrida('2026-12-28 07 hlm real castilla whatsapp', 'ok', 0); corrida('2026-12-28 07 hlm real castilla cdr', 'ok', 1);
  assert.equal(E.automatica(db, 'HOSPITAL LA MARIA - CASTILLA', carga('tipificacion_whatsapp'), E.corridasDe(db, 'HOSPITAL LA MARIA - CASTILLA', AHORA), AHORA), null, 'sin colas no consulta');
  assert.equal(E.automatica(db, 'HOSPITAL LA MARIA - CASTILLA', carga('tipificacion_llamadas'), E.corridasDe(db, 'HOSPITAL LA MARIA - CASTILLA', AHORA), AHORA).fallo, null);
  borrar(); corrida('2026-12-20 07 orlant real', 'ok', 1);
  assert.equal(estado('ORLANT', 'flujo_llamadas').auto, null);
  const x = L.centroAlDia({ estado: { hasta: '2026-12-24', auto: null }, meses: [{ mes: '2026-12', registros: 5, ultimaCarga: '2026-12-24T14:29:00.000Z', cargadoPor: 'Persona inventada' }] });
  assert.deepEqual(x, { solo: false, mal: false, como: 'Se carga a mano · última carga: 24/12/2026 09:29', datos: 'Datos hasta el 24/12/2026', nota: '' });
  assert.equal(L.centroAlDia({ estado: { hasta: '2026-11', auto: null }, meses: [] }).datos, 'Datos hasta noviembre de 2026');
  assert.equal(L.centroAlDia({ estado: { hasta: null, auto: null }, meses: [] }).datos, 'Sin datos todavía');
});

test('Cada campaña con consulta automática: sus corridas se reconocen por su nombre real, con su módulo', () => {
  const reales = Object.values(require('../wolkvox-destinos').DESTINOS).filter((d) => d && !d.interna); assert.ok(reales.length >= 8);
  borrar();
  for (const d of reales) for (const m of ['', ' cdr', ' whatsapp_nivel']) corrida('2026-12-28 07' + d.sufijoFranja + m, 'ok', 1);
  for (const d of reales) {
    assert.deepEqual(E.corridasDe(db, d.campana, AHORA).map((c) => c.modulo).sort(), ['cdr', 'flujo', 'whatsapp_nivel'], d.campana);
    assert.ok(E.automatica(db, d.campana, carga('flujo_llamadas'), E.corridasDe(db, d.campana, AHORA), AHORA), d.campana);
  }
});

test('Las líneas internas de Aurora solo cuentan como automáticas si sus corridas las nombran', () => {
  borrar();
  corrida('2026-12-28 07 aurora real cdr', 'ok', 1, 'CLINICA AURORA · cdr (cdr_1) · sin cambios');
  assert.equal(estado('CLINICA AURORA', 'cdr_li').auto, null);
  corrida('2026-12-27 07 aurora real cdr', 'ok', 1, 'CLINICA AURORA · cdr (cdr_1) · líneas internas (CDR llamadas): 0 registros');
  assert.equal(estado('CLINICA AURORA', 'cdr_li').auto.fallo, null);
});

test('La tarjeta con varios archivos: un renglón si van igual, uno por archivo si no', () => {
  const auto = { consulta: '2026-12-28T12:01:00.000Z', pide: '2026-12-27', fallo: null, faltan: [] }, c = (id, hasta, a) => ({ id, nombre: id, meses: [], estado: { hasta, auto: a } });
  assert.deepEqual(L.centroAlDiaModulo({ cargas: [c('tipificacion_llamadas', '2026-12-26', auto), c('tipificacion_whatsapp', '2026-12-26', auto)] }), [{ t: 'Se carga solo · última consulta: 28/12/2026 07:01', mal: false }, { t: 'Datos hasta el 26/12/2026. El 27/12/2026 no hubo datos en Wolkvox', mal: false }]);
  assert.deepEqual(L.centroAlDiaModulo({ cargas: [c('tipificacion_llamadas', '2026-12-26', auto), c('tipificacion_whatsapp', '2026-12-27', auto)] }).map((x) => x.t), ['Se carga solo · última consulta: 28/12/2026 07:01', 'Llamadas: datos hasta el 26/12/2026. El 27/12/2026 no hubo datos en Wolkvox', 'WhatsApp: datos hasta el 27/12/2026']);
  assert.deepEqual(L.centroAlDiaModulo({ cargas: [c('tipificacion_llamadas', '2026-12-26', auto), c('tipificacion_whatsapp', null, null)] }).map((x) => x.t), ['Llamadas: se carga solo · última consulta: 28/12/2026 07:01. Datos hasta el 26/12/2026. El 27/12/2026 no hubo datos en Wolkvox', 'WhatsApp: se carga a mano. Sin datos todavía']);
  assert.deepEqual(L.centroAlDiaModulo({ cargas: [c('inasistencia', null, null)] }).map((x) => x.t), ['Se carga a mano'], 'sin datos: no lo repite');
  const mala = c('tipificacion_whatsapp', '2026-12-26', { consulta: '2026-12-28T12:01:00.000Z', pide: '2026-12-27', fallo: 'error', faltan: ['2026-12-27'] }), m = { cargas: [c('tipificacion_llamadas', '2026-12-26', auto), mala] };
  assert.equal(L.centroModuloFalla(m), true);
  assert.deepEqual(L.centroAlDiaModulo(m).map((x) => x.mal), [true, false, true]);
});
