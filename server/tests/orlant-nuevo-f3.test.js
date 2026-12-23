// orlant-nuevo-f3.test.js — «ORLANT nuevo», fase 3 (10/12/2026): Agendas, Inasistencia y Citas asistidas con los cálculos
// del HTML de Edwin. Agendas: en el formato anterior, la línea es la del archivo (TIPO DE LINEA; la base cruda, en orlant-nuevo-agendas-cruda-10dic). Inasistencia: base mensual sin línea;
// programadas = T + I + P (las canceladas no cuentan). Datos SIEMPRE inventados.
'use strict';
const { test, after } = require('node:test');
const assert = require('node:assert/strict');
const { app, db, request, tokenFor, MASTER_PASSWORD, cleanup } = require('./helpers');
const ON = require('../orlant-nuevo');
const L = require('../../public/js/orlant-nuevo-logic.js');

after(cleanup);
const C = 'ORLANT';
const t = new Date().toISOString();
const S3P = 'CALL INBOUND ORLANT 3P', SGEN = 'CALL INBOUND ORLANT GENERAL', SREG = 'REGIMEN ESPECIALES';

const A = db.prepare("INSERT INTO agendas (campana, asesor, sede, examen, especialidad, profesional, fechaSolicitud, tipoLinea, entidad, createdAt) VALUES (?, ?, ?, 'E', ?, 'P', ?, ?, ?, ?)");
A.run(C, 'ANA PRUEBA', 'SEDE NORTE', 'AUDIOLOGIA', '2026-11-02 08:00:00', '3P', 'EPS UNO', t);
A.run(C, 'ANA PRUEBA', 'SEDE NORTE', 'AUDIOLOGIA', '2026-11-02 09:00:00', '3P', 'EPS UNO', t);
A.run(C, 'BETO PRUEBA', 'SEDE SUR', 'FONIATRIA', '2026-11-02 10:00:00', 'GENERAL', 'EPS DOS', t);
A.run(C, 'BETO PRUEBA', 'SEDE NORTE', 'AUDIOLOGIA', '2026-11-03 10:00:00', 'GENERAL', 'EPS UNO', t);
A.run(C, 'CARLA PRUEBA', 'SEDE SUR', 'FONIATRIA', '2026-12-01 10:00:00', '3P', 'PARTICULAR / OTRA', t);
A.run(C, 'ANA PRUEBA', 'SEDE NORTE', 'AUDIOLOGIA', '2025-12-15 10:00:00', '3P', 'EPS UNO', t); // otro año

const I = db.prepare(`INSERT INTO inasistencias (campana, mes, sede, especialidad, entidad, cancelada, inasistencia, pendiente, atendidas, total,
  archivoNombre, cargadoPorNombre, createdAt) VALUES (?,?,?,?,?,?,?,?,?,?,'prueba','prueba',?)`);
// [mes, sede, especialidad, entidad, C, I, P, T]
for (const [m, s, e, en, c, i, p, tt] of [
  ['2026-10', 'SEDE NORTE', 'AUDIOLOGIA', 'EPS UNO', 5, 10, 5, 80],
  ['2026-10', 'SEDE SUR', 'FONIATRIA', 'EPS DOS', 0, 2, 0, 18],
  ['2026-11', 'SEDE NORTE', 'AUDIOLOGIA', 'EPS UNO', 4, 3, 1, 46],
  ['2026-11', 'SEDE SUR', 'AUDIOLOGIA', 'PARTICULAR / OTRA', 1, 0, 0, 0], // solo canceladas: no es «programada»
  ['2025-12', 'SEDE NORTE', 'AUDIOLOGIA', 'EPS UNO', 0, 1, 0, 9],
]) I.run(C, m, s, e, en, c, i, p, tt, c + i + p + tt, t);

const ADMIN = { rol: 'ADMIN' }, CLIENTE = { rol: 'CLIENTES_DASH', isMasterAdmin: false };
const F = (extra) => Object.assign({ lineas: [S3P, SGEN, SREG], anio: '2026', meses: [], dia: '', desde: '', hasta: '' }, extra || {});

test('agendas por mes, línea y sede / especialidad / entidad (la línea es la del archivo)', () => {
  const d = ON.datos(db, ADMIN, C);
  assert.deepEqual(d.agx.sede, [
    ['2025-12', '3P', 'SEDE NORTE', 1],
    ['2026-11', '3P', 'SEDE NORTE', 2],
    ['2026-11', 'GENERAL', 'SEDE NORTE', 1], ['2026-11', 'GENERAL', 'SEDE SUR', 1],
    ['2026-12', '3P', 'SEDE SUR', 1],
  ]);
  const ent = L.onAgendasPor(d.agx.ent, '2026', ['3P', 'GENERAL']);
  assert.deepEqual(ent.map((x) => [x.valor, x.n, x['3P'], x.GENERAL]), [['EPS UNO', 3, 2, 1], ['EPS DOS', 1, 0, 1], ['PARTICULAR / OTRA', 1, 1, 0]]);
  assert.deepEqual(L.onAgendasPor(d.agx.esp, '2026', ['GENERAL']).map((x) => [x.valor, x.n]), [['AUDIOLOGIA', 1], ['FONIATRIA', 1]]);
  assert.deepEqual(L.onAgendasPor(d.agx.esp, '', ['3P']).map((x) => [x.valor, x.n]), [['AUDIOLOGIA', 3], ['FONIATRIA', 1]], 'sin año: todos');
});

test('agendas: las tarjetas cuentan las líneas elegidas y las gráficas solo las de sus botones', () => {
  const d = ON.datos(db, ADMIN, C);
  assert.deepEqual(L.onAgdDisponibles([S3P, SGEN, SREG]), ['3P', 'GENERAL']);
  assert.deepEqual(L.onAgdDisponibles([SREG]), ['GENERAL'], 'Régimen Especiales va con General');
  const A1 = L.onAgendas(d.agd, '2026', ['3P', 'GENERAL'], ['3P'], false);
  assert.deepEqual([A1.total, A1.dias, A1.asesores, A1.porDia, A1.totalCats], [5, 3, 3, 5 / 3, 3]);
  assert.deepEqual(A1.serie.map((x) => [x.periodo, x['3P'], x.GENERAL, x.t]), [['2026-11-02', 2, 0, 2], ['2026-11-03', 0, 0, 0], ['2026-12-01', 1, 0, 1]],
    'el día de solo General sigue en el eje, con 0');
  assert.deepEqual(A1.porAsesor.map((a) => [a.agente, a.n]), [['ANA PRUEBA', 2], ['CARLA PRUEBA', 1]]);
  const M = L.onAgendas(d.agd, '2026', ['3P', 'GENERAL'], ['3P', 'GENERAL'], true);
  assert.deepEqual(M.serie.map((x) => [x.periodo, x.t]), [['2026-11', 4], ['2026-12', 1]]);
  assert.equal(L.onAgendas(d.agd, '2026', ['GENERAL'], ['GENERAL'], false).total, 2);
  assert.equal(L.onAgendas(d.agd, '2024', ['3P'], ['3P'], false), null);
  assert.deepEqual(L.onAniosAgendas(d), ['2025', '2026']);
});

test('inasistencia como el HTML: (I + P) ÷ (T + I + P), las canceladas no cuentan', () => {
  const d = ON.datos(db, ADMIN, C);
  assert.deepEqual(d.ina.mes, [['2025-12', '', 9, 1, 0, 0], ['2026-10', '', 98, 12, 5, 5], ['2026-11', '', 46, 3, 1, 5]]);
  const R = L.onInasistencia(d.ina, F());
  assert.deepEqual([R.A.t, R.A.i, R.A.p, R.A.c, R.A.prog, R.A.ina], [144, 15, 6, 10, 165, 21]);
  assert.equal(R.A.pct, 21 / 165 * 100, 'no 21 ÷ 175 (con canceladas)');
  assert.equal(R.A.asis, 144 / 165 * 100);
  assert.deepEqual(R.serie.map((x) => [x.mes, x.prog]), [['2026-10', 115], ['2026-11', 50]]);
  const sede = R.sede.find((x) => x.valor === 'SEDE SUR');
  assert.deepEqual([sede.t, sede.ina, sede.prog, sede.c], [18, 2, 20, 1]);
  const part = R.ent.find((x) => x.valor === 'PARTICULAR / OTRA');
  assert.equal(part.prog, 0, 'solo canceladas: 0 programadas (la pantalla no la muestra)');
  assert.equal(R.parcial, false);
});

test('inasistencia: la base es mensual, así que un día o un rango toman el mes completo', () => {
  const d = ON.datos(db, ADMIN, C);
  const dia = L.onInasistencia(d.ina, F({ meses: ['2026-11'], dia: '2026-11-15' }));
  assert.deepEqual([dia.A.prog, dia.parcial], [50, true]);
  const rango = L.onInasistencia(d.ina, F({ desde: '2026-10-20', hasta: '2026-11-03' }));
  assert.deepEqual([rango.A.prog, rango.parcial], [165, true]);
  assert.equal(L.onInasistencia(d.ina, F({ meses: ['2026-12'] })), null);
  assert.equal(L.onInasistencia(d.ina, F({ anio: '2025' })).A.prog, 10);
  assert.equal(L.onMesOk('2026-11', F({ dia: '15' })), true, 'un día sin mes («Día 15») no recorta meses');
});

test('cuenta de cliente: agendas por día con el nombre real del asesor (cambio del 10/12); agx e ina no traen asesores', () => {
  const d = ON.datos(db, CLIENTE, C);
  const sinAsesor = JSON.stringify({ agx: d.agx, ina: d.ina });
  for (const n of ['ANA PRUEBA', 'BETO PRUEBA', 'CARLA PRUEBA']) assert.ok(!sinAsesor.includes(n), n);
  assert.ok(d.agd.some((r) => r[2] === 'ANA PRUEBA'));
  assert.equal(L.onAgendas(d.agd, '2026', ['3P', 'GENERAL'], ['3P', 'GENERAL'], false).asesores, 3);
});

test('ruta: /api/orlant/nuevo/datos trae agendas e inasistencia con el mismo permiso', async () => {
  const admin = await tokenFor('admin', MASTER_PASSWORD);
  const r1 = await request(app).get('/api/orlant/nuevo/datos').set('Authorization', 'Bearer ' + admin);
  assert.equal(r1.status, 200);
  assert.ok(Array.isArray(r1.body.agx.sede) && Array.isArray(r1.body.ina.ent));
  const inv = await tokenFor('mlopez', 'inv123');
  assert.equal((await request(app).get('/api/orlant/nuevo/datos').set('Authorization', 'Bearer ' + inv)).status, 403);
});

test('pantalla: sección «Agendas» en el menú y vistas de inasistencia y citas asistidas', () => {
  const front = require('../../public/js/orlant-nuevo.js');
  assert.deepEqual(front.ON_SECCIONES.map((x) => x.key).filter((k) => L.ON_CAMPANAS.ORLANT.secciones.includes(k)).slice(0, 4), ['inbound', 'servicio', 'outbound', 'agendas'], 'Servicio Inbound (18/12) después de Inbound; Outbound (15/12) antes de Agendas; Calidad (fase 4) va después');
  const fs = require('fs'), path = require('path');
  const js = fs.readFileSync(path.join(__dirname, '../../public/js/orlant-nuevo.js'), 'utf8');
  // Revisión visual de Edwin (10/12/2026): «Más indicadores» con los íconos de su HTML y las vistas en SVG (onInaHtml).
  for (const k of ["['ina', '🚫', 'Inasistencia'", "['asi', '✅', 'Citas asistidas'", 'function onAgendasHtml', 'function onInaHtml']) assert.ok(js.includes(k), k);
  assert.ok(/soloLlamadas = \[[^\]]*'ina', 'asi', 'nc'\]/.test(js), 'inasistencia, citas asistidas y no conectadas (15/12) son solo de llamadas');
});
