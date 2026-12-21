// orlant-ivr-18dic.test.js — IVR del ORLANT real desde Wolkvox diagram_1 (autorización escrita del usuario, 18/12/2026;
// definición de Jhojan para «Servicio Inbound»): 1 consulta por día (corrida de las 7:00 y backfill de diciembre con
// «Ejecutar ahora»), y se guardan SOLO conteos por día: total, OK, hungup y, por opción del menú, también cuántas pasaron a un
// skill (dn_transfer; confirmado por Jhojan el 21/12/2026). Nada de
// teléfonos (ani), customer_id ni conn_id. Nunca skill_7. Wolkvox FALSO y datos INVENTADOS.
'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { db } = require('./helpers');
const auto = require('../wolkvox-auto');
const D = require('../wolkvox-destinos');
const M = require('../wolkvox-modulos');
const IVR = require('../wolkvox-ivr');
const ONS = require('../orlant-nuevo');

const ENV = { NODE_ENV: 'test', WOLKVOX_ORLANT_TOKEN: 'TOKEN-FALSO-IVR18-no-es-real', WOLKVOX_ORLANT_SERVIDOR: 'servidorfalsoivr18', WOLKVOX_ORLANT_AUTO_ACTIVO: '1', WOLKVOX_ORLANT_AUTO_MODULOS: 'ivr' };
const ok = (c) => Promise.resolve({ status: 200, json: () => Promise.resolve(c) });
auto.asegurarTablas(db);
IVR.crearTablas(db);

// Datos INVENTADOS con la forma de diagram_1 (sondeo del 18/12: ani, cod_opc_menu, conn_id, customer_id, date, dn_transfer,
// result, rp_id, rp_name, time).
const ANI = ['3007770011', '3007770022', '3007770033'];
const CLIENTE = 'CLIENTE-INVENTADO-IVR18', CONN = 'CONN-INVENTADO-IVR18';
const DN = '4990011'; // el valor de dn_transfer tampoco se guarda
const fila = (i, result, opcion, dia) => ({ ani: ANI[i % 3], cod_opc_menu: opcion, conn_id: CONN + i, customer_id: CLIENTE + i, date: dia + ' 10:0' + (i % 10) + ':00', dn_transfer: /ok|transfer/i.test(result) ? DN : i % 2 ? '' : null, result, rp_id: '77', rp_name: 'IVR INVENTADO', time: '35' });
function diaFalso(dia) {
  return [fila(1, 'OK', '1', dia), fila(2, 'OK', '1', dia), fila(3, 'ok', '2', dia), fila(4, 'hungup', '1', dia), fila(5, 'Hung Up', '', dia), fila(6, 'TRANSFER', '3', dia),
    fila(7, 'OK', '1234567890', dia), fila(8, 'OK', 'alguien@correo.inventado', dia)];
}
function falso(opciones) {
  const f = { apis: [], dias: [] };
  f.fetch = (url) => {
    const u = new URL(url); const api = u.searchParams.get('api'); const x = u.searchParams.get('date_ini').slice(0, 8);
    const dia = x.slice(0, 4) + '-' + x.slice(4, 6) + '-' + x.slice(6, 8);
    f.apis.push(api); f.dias.push(dia);
    if (opciones && opciones.prohibido) return Promise.resolve({ status: 403, json: () => Promise.resolve({ code: 403, msg: 'Forbidden' }) });
    if (api === 'diagram_1') { const data = diaFalso(dia); return ok({ code: 200, msg: data.length + ' records were found', data }); }
    return ok({ code: 200, msg: '0 records were found', data: [] });
  };
  return f;
}
function buscarEnLaBase(agujas) {
  const hallados = [];
  for (const { name } of db.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'").all()) {
    for (const { name: c } of db.prepare('SELECT name FROM pragma_table_info(?)').all(name)) {
      for (const a of agujas) if (db.prepare('SELECT COUNT(*) n FROM "' + name + '" WHERE CAST("' + c + '" AS TEXT) LIKE ?').get('%' + a + '%').n) hallados.push(name + '.' + c);
    }
  }
  return hallados;
}
const SENSIBLES = ANI.concat(ANI.map((t) => t.slice(-7)), [CLIENTE, CONN, DN, '1234567890', 'alguien@correo']);
const limpiar = () => { for (const t of ['wolkvox_ivr_diario', 'wolkvox_ivr_opcion', 'wolkvox_ivr_respaldo']) db.prepare('DELETE FROM ' + t + " WHERE campana = 'ORLANT'").run(); };
async function correr(extra, f) {
  const eventos = [], consola = [], esperas = [];
  const orig = { log: console.log, warn: console.warn, error: console.error, info: console.info };
  for (const k of Object.keys(orig)) console[k] = (...a) => { consola.push(a.map(String).join(' ')); };
  try {
    const r = await auto.ejecutarAhora(Object.assign({ db, env: ENV, fetchImpl: f.fetch, dormir: async (ms) => { esperas.push(ms); }, destino: 'orlant_real', modulo: 'ivr',
      leerInterruptor: async () => true, leerValor: async () => 'ivr', logEvent: (...a) => eventos.push(JSON.stringify(a)) }, extra));
    return { r, eventos, consola, esperas };
  } finally { Object.assign(console, orig); }
}

test('resumen de un día: total, OK, hang up y opción del menú; un número o un correo no se guarda como opción', () => {
  const r = IVR.resumirDia(diaFalso('2026-11-03'));
  assert.deepEqual([r.total, r.ok, r.colgadas, r.otros], [8, 5, 2, 1]);
  assert.deepEqual(r.opciones, [['1', 3, 2, 1, 2, 2, 0], [IVR.OTRO_VALOR, 2, 2, 0, 2, 2, 0], ['(sin opción)', 1, 0, 1, 0, 0, 0], ['2', 1, 1, 0, 1, 1, 0], ['3', 1, 0, 0, 1, 0, 0]]);
  assert.deepEqual([r.conSkill, r.okConSkill, r.colgadasConSkill], [6, 5, 0]);
  for (const x of ['hungup', 'HUNGUP', ' Hung Up ', 'hung_up', ' hang-up ']) assert.equal(IVR.tipoResultado(x), 'colgada', x);
  for (const x of ['', '  ', null, undefined, '-', '---', '0', 'null', 'N/A']) assert.equal(IVR.pasoASkill(x), false, String(x));
  for (const x of ['4001', 4032, 'SKILL INVENTADA']) assert.equal(IVR.pasoASkill(x), true, String(x));
  const sinDn = IVR.resumirDia([{ result: 'OK', cod_opc_menu: '1' }]);
  assert.deepEqual([sinDn.conSkill, sinDn.opciones[0]], [null, ['1', 1, 1, 0, null, null, null]], 'sin la columna dn_transfer: sin dato, no 0');
  assert.equal(IVR.tipoResultado('OK'), 'ok');
  assert.deepEqual(IVR.resumirDia([]), { total: 0, ok: 0, colgadas: 0, otros: 0, conSkill: null, okConSkill: null, colgadasConSkill: null, opciones: [] });
  assert.ok(IVR.resumirDia([{ ani: '1', cod_opc_menu: '1' }]).error, 'sin la columna result, no sirve');
  // Muchas opciones distintas en un día: tope con «(otras opciones)».
  const muchas = Array.from({ length: 80 }, (_, i) => ({ result: 'OK', cod_opc_menu: 'OPC' + i }));
  const m = IVR.resumirDia(muchas);
  assert.equal(m.opciones.length, IVR.MAX_OPCIONES_DIA);
  assert.deepEqual(m.opciones[m.opciones.length - 1], [IVR.OTRAS, ...Array(2).fill(80 - IVR.MAX_OPCIONES_DIA + 1), 0, null, null, null]);
});

test('solo el ORLANT real tiene el módulo ivr (autorización escrita); ni MOBILIZE, ni Aurora, ni HLM, ni las réplicas', () => {
  assert.deepEqual(Object.keys(D.DESTINOS).filter((k) => D.moduloPermitido(D.DESTINOS[k], 'ivr')), ['orlant_real']);
  assert.deepEqual(Object.keys(D.DESTINOS).filter((k) => D.DESTINOS[k].ivrDiagram), ['orlant_real']);
  assert.equal(M.MODULOS.ivr.api, 'diagram_1');
  assert.deepEqual(M.modulosDe('ivr,skill_7,flujo_hora').filter((x) => x === 'ivr'), ['ivr']);
});

test('«Ejecutar ahora» de una tanda: 1 diagram_1 por día, 5 s entre consultas, solo conteos; nada sensible en la base, el Historial ni la consola', async () => {
  limpiar();
  const f = falso();
  const { r, eventos, consola, esperas } = await correr({ ahora: new Date('2026-12-18T20:00:00Z'), mes: '2026-11', desde: '2026-11-03', hasta: '2026-11-05' }, f);
  assert.equal(r.estado, 'ok', r.detalle);
  assert.deepEqual(f.apis, ['diagram_1', 'diagram_1', 'diagram_1'], 'nunca skill_7 ni otro reporte');
  assert.deepEqual(f.dias, ['2026-11-03', '2026-11-04', '2026-11-05']);
  assert.deepEqual(esperas, [5000, 5000]);
  assert.deepEqual(db.prepare("SELECT fecha, total, ok, colgadas FROM wolkvox_ivr_diario WHERE campana = 'ORLANT' ORDER BY fecha").all().map((x) => [x.fecha, x.total, x.ok, x.colgadas]),
    [['2026-11-03', 8, 5, 2], ['2026-11-04', 8, 5, 2], ['2026-11-05', 8, 5, 2]]);
  assert.equal(db.prepare("SELECT llamadas FROM wolkvox_ivr_opcion WHERE campana = 'ORLANT' AND fecha = '2026-11-03' AND opcion = '1'").get().llamadas, 3);
  assert.ok(r.detalle.includes('IVR de 3 de 3 días, 24 entradas (OK 15, hungup 6, otro resultado 3; pasaron a un skill 18); solo conteos'), r.detalle);
  assert.deepEqual(db.prepare('SELECT name FROM pragma_table_info(?)').all('wolkvox_ivr_diario').map((c) => c.name), ['campana', 'fecha', 'total', 'ok', 'colgadas', 'actualizadoEn']);
  assert.deepEqual(db.prepare('SELECT name FROM pragma_table_info(?)').all('wolkvox_ivr_opcion').map((c) => c.name), ['campana', 'fecha', 'opcion', 'llamadas', 'ok', 'colgadas', 'conSkill', 'okConSkill', 'colgadasConSkill']);
  assert.deepEqual(buscarEnLaBase(SENSIBLES), [], 'ni teléfonos, ni customer_id, ni conn_id, ni lo que marcó la persona');
  const textos = eventos.concat(consola, [r.detalle]).join('\n');
  for (const a of SENSIBLES) assert.ok(!textos.includes(a), 'nada sensible en el Historial, la consola ni el resumen');
  // Repetir el día: reemplaza, con respaldo de lo que había.
  const f2 = falso();
  const r2 = (await correr({ ahora: new Date('2026-12-18T20:00:00Z'), mes: '2026-11', desde: '2026-11-03', hasta: '2026-11-03' }, f2)).r;
  assert.equal(r2.estado, 'ok', r2.detalle);
  assert.equal(db.prepare("SELECT total FROM wolkvox_ivr_diario WHERE campana = 'ORLANT' AND fecha = '2026-11-03'").get().total, 8);
  const resp = db.prepare("SELECT datos FROM wolkvox_ivr_respaldo WHERE campana = 'ORLANT' AND fecha = '2026-11-03'").all();
  assert.equal(resp.length, 1);
  assert.deepEqual(JSON.parse(resp[0].datos).total, 8);
});

test('backfill de diciembre: «Ejecutar ahora» sin mes pide del 1 hasta ayer, un día por consulta (el 18/12 son 17)', async () => {
  limpiar();
  const f = falso();
  const { r } = await correr({ ahora: new Date('2026-12-18T20:00:00Z') }, f);
  assert.equal(r.estado, 'ok', r.detalle);
  assert.equal(f.apis.length, 17);
  assert.ok(f.apis.every((a) => a === 'diagram_1'));
  assert.equal(f.dias[0], '2026-12-01');
  assert.equal(f.dias[16], '2026-12-17');
  assert.equal(db.prepare("SELECT COUNT(*) n FROM wolkvox_ivr_diario WHERE campana = 'ORLANT' AND fecha LIKE '2026-12-%'").get().n, 17);
});

test('corrida de las 7:00: solo el día anterior, 1 consulta', async () => {
  limpiar();
  const f = falso();
  const res = await M.correrModulo('ivr', { db, env: ENV, ahora: new Date('2026-12-19T12:00:00Z'), fetchImpl: f.fetch, dormir: async () => {}, destino: 'orlant_real', programada: true, franja: '2026-12-19 07 prueba-ivr' });
  assert.equal(res.estado, 'ok', res.detalle);
  assert.deepEqual(f.dias, ['2026-12-18']);
});

test('al primer 403 se para: no escribe nada y no sigue con los demás días', async () => {
  limpiar();
  const f = falso({ prohibido: true });
  const { r } = await correr({ ahora: new Date('2026-12-18T20:00:00Z'), mes: '2026-11', desde: '2026-11-03', hasta: '2026-11-05' }, f);
  assert.notEqual(r.estado, 'ok');
  assert.equal(f.apis.length, 1);
  assert.equal(db.prepare("SELECT COUNT(*) n FROM wolkvox_ivr_diario WHERE campana = 'ORLANT'").get().n, 0);
});

test('por opción: OK y hang up de la misma respuesta; lo guardado antes del 21/12 queda sin dato (null), nunca en 0', () => {
  limpiar();
  IVR.guardarDia(db, 'ORLANT', '2026-12-01', IVR.resumirDia(diaFalso('2026-12-01')));
  // Un día como los de antes: la opción sin OK ni hang up.
  IVR.guardarDia(db, 'ORLANT', '2026-12-02', { total: 12, ok: 9, colgadas: 3, otros: 0, opciones: [['1', 7], ['2', 5]] });
  const d = ONS.datos(db, null, 'ORLANT');
  assert.deepEqual(d.ivr, [['2026-12-01', 8, 5, 2], ['2026-12-02', 12, 9, 3]]);
  assert.deepEqual(d.ivrOp.find((x) => x[0] === '2026-12-01' && x[1] === '1'), ['2026-12-01', '1', 3, 2, 1, 2, 2, 0]);
  assert.deepEqual(d.ivrOp.find((x) => x[0] === '2026-12-02' && x[1] === '1'), ['2026-12-02', '1', 7, null, null, null, null, null]);
  // La suma por opción es el total del día.
  const uno = d.ivrOp.filter((x) => x[0] === '2026-12-01');
  assert.deepEqual([2, 3, 4].map((i) => uno.reduce((t, x) => t + x[i], 0)), [8, 5, 2]);
  // El respaldo del día reemplazado lleva los mismos conteos.
  IVR.guardarDia(db, 'ORLANT', '2026-12-01', IVR.resumirDia(diaFalso('2026-12-01')));
  const resp = JSON.parse(db.prepare("SELECT datos FROM wolkvox_ivr_respaldo WHERE campana = 'ORLANT' AND fecha = '2026-12-01'").get().datos);
  assert.deepEqual(resp.opciones.find((x) => x[0] === '1'), ['1', 3, 2, 1, 2, 2, 0]);
  limpiar();
});

test('una base con la tabla de antes gana las columnas nuevas sin perder nada (se puede repetir)', () => {
  const vieja = new (require('better-sqlite3'))(':memory:');
  vieja.exec("CREATE TABLE wolkvox_ivr_opcion (campana TEXT NOT NULL, fecha TEXT NOT NULL, opcion TEXT NOT NULL, llamadas INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (campana, fecha, opcion))");
  vieja.exec("INSERT INTO wolkvox_ivr_opcion VALUES ('ORLANT', '2026-12-01', 'PULSE', 9)");
  IVR.crearTablas(vieja); IVR.crearTablas(vieja);
  assert.deepEqual(IVR.datosTablero(vieja, 'ORLANT').opciones, [['2026-12-01', 'PULSE', 9, null, null, null, null, null]]);
  vieja.close();
});
