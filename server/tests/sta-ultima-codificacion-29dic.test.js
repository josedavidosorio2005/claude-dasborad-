// sta-ultima-codificacion-29dic.test.js — Gestión STA (pedido de Edwin, 29/12/2026):
//  a) «Regresar por codificación» dice dónde está hoy cada caso que cuenta la torta; la suma da siempre el número de la torta;
//  b) al asignar y en «Ver listado» se filtra por «Última codificación», de cualquier mes; se asignan solo esos y antes dice cuántos son.
// Todo con datos INVENTADOS. Ninguna cifra cambia.
'use strict';
const { test, before } = require('node:test');
const assert = require('node:assert/strict');
const bcrypt = require('bcryptjs');
const { request, app, db, tokenFor } = require('./helpers');
const STA = require('../orlant-sta');
const TABLERO = require('../../public/js/orlant-nuevo-sta-logic');
const pantalla = require('./sta-app-dom');

const B = '/api/orlant/sta', H = (t) => ({ Authorization: 'Bearer ' + t }), NUM = 'Numero Autorizacion', NC = 'No contesta';
const CAB = [NUM, 'Estado', 'Entidad', 'Servicio', 'Descripcion Cups', 'Fecha Ingreso Sta', 'Fecha Autorizacion', 'Fecha Expiracion'];
const ok = (r) => { assert.equal(r.status, 200, r.body && r.body.error); return r.body; };
const texto = (h) => String(h).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
let sup, ana, luisa;
const espera = () => new Promise((r) => setTimeout(r, 5));
const hasta = async (f) => { for (let i = 0; i < 400 && !f(); i++) await espera(); };
async function ventana(p) { for (let i = 0; i < 400 && !p.$('dlg').innerHTML; i++) await espera(); return p.$('dlg').innerHTML; }
const post = (ruta, cuerpo) => request(app).post(B + ruta).set(H(sup)).send(cuerpo || {});
const libres = () => db.prepare("SELECT numero FROM sta_casos WHERE agenteId IS NULL AND estado = 'pendiente' AND retiroId IS NULL ORDER BY numero").all().map((r) => r.numero);
const deQuien = (n) => db.prepare('SELECT agenteId FROM sta_casos WHERE numero = ?').get(n).agenteId;

// Una gestión inventada en la fecha dada y, si se pide, su devolución, como las hace el servidor.
function gestionar(numero, fg, tipi, regresar) {
  db.prepare("UPDATE sta_casos SET agenteId = ?, estado = 'gestionado', tipi = ?, fg = ?, obs = '' WHERE numero = ?").run(ana, tipi, fg, numero);
  STA.registrarGestion(db, { numero, fg, agenteId: ana, tipi, origen: 'asesora' });
  if (regresar) STA.regresarGestionados(db, { numeros: [numero], por: 'Prueba inventada (@prueba)' });
}
before(async () => {
  STA.asegurarTablas(db);
  const crear = (user, nombre, rol) => Number(db.prepare('INSERT INTO users (nombre, user, rol, active, password_hash, perms, asesorCampana, createdAt, debe_cambiar_password) VALUES (?,?,?,1,?,?,?,?,0)')
    .run(nombre, user, rol, bcrypt.hashSync('Clave#2026x', 4), JSON.stringify(rol === 'SUPERVISOR' ? { campana_ORLANT: true, cliente_ORLANT: true } : {}), rol === 'ASESOR' ? 'ORLANT' : null, new Date().toISOString()).lastInsertRowid);
  crear('ult_sup', 'Líder Inventada', 'SUPERVISOR'); ana = crear('ult_ana', 'Ana Inventada', 'ASESOR'); luisa = crear('ult_luisa', 'Luisa Inventada', 'ASESOR');
  sup = await tokenFor('ult_sup', 'Clave#2026x');
  const filas = Array.from({ length: 12 }, (_, i) => ({ [NUM]: 'U' + String(i + 1).padStart(2, '0'), Estado: 'En proceso', Entidad: 'ENT', Servicio: i % 2 ? 'SERV B' : 'SERV A', 'Descripcion Cups': 'CUPS INVENTADO', 'Fecha Ingreso Sta': `2026-10-${String(i + 1).padStart(2, '0')} 08:00:00`, 'Fecha Autorizacion': '', 'Fecha Expiracion': '' }));
  const datos = { archivo: 'base inventada.xlsx', columnas: CAB, filas }, v = ok(await post('/cargas', { ...datos, dryRun: true })); ok(await post('/cargas', { ...datos, firma: v.firma }));
  gestionar('U01', '2026-12-02 09:00:00', NC);                                                             // sigue en Gestionados
  gestionar('U02', '2026-12-03 09:00:00', NC, true);                                                       // disponible, diciembre
  gestionar('U03', '2026-12-03 10:00:00', NC, true); gestionar('U03', '2026-12-10 10:00:00', NC, true);     // dos en diciembre: la torta lo cuenta una vez
  gestionar('U04', '2026-12-04 09:00:00', NC, true); ok(await post('/asignar', { agenteId: ana, cantidad: 1, filtros: { ingD: '2026-10-04', ingH: '2026-10-04' } })); // en una bandeja
  gestionar('U05', '2026-12-04 10:00:00', NC, true); ok(await post('/estados', { archivo: 'e.xlsx', filas: [{ numero: 'U05', estado: 'Agendada' }] }));               // fuera de gestión
  gestionar('U06', '2026-11-05 09:00:00', NC, true);                                                       // disponible, noviembre
  gestionar('U07', '2026-11-06 09:00:00', NC, true); gestionar('U07', '2026-12-06 09:00:00', 'Ocupado');    // noviembre No contesta y hoy con otra de diciembre
  gestionar('U08', '2026-11-07 09:00:00', NC, true); gestionar('U08', '2026-12-07 09:00:00', NC, true);     // en los dos meses
  gestionar('U09', '2026-12-08 09:00:00', NC, true); gestionar('U09', '2026-12-09 09:00:00', 'Ocupado', true); // después, otra codificación el mismo mes: no cuenta
});

test('a) dónde están hoy: la suma da siempre el número de la torta, con cualquier codificación, fecha y servicio', async () => {
  const p = pantalla.montar(sup); await p.inst.iniciar(); p.app.tabSup('gestionados');
  const T = TABLERO.onStaPreparar(ok(await request(app).get(B + '/estado?vista=cliente').set(H(sup))));
  let revisadas = 0;
  for (const cod of [NC, 'Ocupado']) for (const [desde, hasta] of [['2026-12-01', '2026-12-31'], ['2026-11-01', '2026-11-30'], ['', ''], ['2026-12-04', '2026-12-08']]) for (const serv of ['', 'SERV A', 'SERV B']) {
    p.$('gsRegServ').value = serv; p.$('gsRegD').value = desde; p.$('gsRegH').value = hasta;
    const r = p.app.dondeEstan(cod), torta = (TABLERO.onStaCodificacion(T, { serv, desde, hasta }).filas.find((x) => x.nombre === cod) || { n: 0 }).n;
    assert.equal(r.total, torta, `${cod} ${desde} ${serv}`); assert.equal(r.aqui + r.bandeja + r.libres + r.fuera + r.otra, torta); revisadas += torta;
  }
  assert.ok(revisadas > 30);
  p.$('gsRegServ').value = ''; p.$('gsRegD').value = '2026-12-01'; p.$('gsRegH').value = '2026-12-31';
  assert.deepEqual({ ...p.app.dondeEstan(NC) }, { total: 6, aqui: 1, bandeja: 1, libres: 3, fuera: 1, otra: 0, repetidos: 0 });
  p.app.explicarRegresar(NC); let t = texto(p.$('gsRegExp').innerHTML);
  assert.match(t, /^Dónde están hoy: la torta de codificaciones cuenta 6 casos «No contesta» con estas fechas\. 1 sigue aquí, en Gestionados 1 en bandejas de asesoras, pendientes 3 disponibles, sin asignar 1 fuera de gestión, por su Estado /);
  assert.match(t, /Qué cuenta «No contesta»: los casos que hoy siguen en Gestionados/); assert.doesNotMatch(t, /mes posterior|más de un mes/);
  p.$('gsRegD').value = p.$('gsRegH').value = ''; p.app.explicarRegresar(NC); t = texto(p.$('gsRegExp').innerHTML);
  assert.match(t, /1 en Gestionados, con otra gestión de un mes posterior/); assert.match(t, /1 caso cuenta en más de un mes, igual que en la torta/);
});

test('b) la página y el servidor filtran igual, de cualquier mes, y dicen de qué mes es', async () => {
  const p = pantalla.montar(sup); await p.inst.iniciar();
  const casos = ok(await request(app).get(B + '/estado').set(H(sup))).casos.filter((c) => c._agente == null && c._estado === 'pendiente');
  for (const v of ['', 'sin', '|' + NC, '2026-12|' + NC, '2026-11|' + NC, '|Ocupado', '2026-10|' + NC]) {
    const pag = casos.filter((c) => p.app.pasaUltima(c, v)).map((c) => c._id).sort();
    assert.deepEqual(STA.disponiblesFiltrados(db, { ultima: v }).map((x) => x.numero).sort(), pag, v);
  }
  assert.deepEqual(STA.disponiblesFiltrados(db, { ultima: '|' + NC }).map((x) => x.numero), ['U02', 'U03', 'U06', 'U08']);
  assert.deepEqual(STA.disponiblesFiltrados(db, { ultima: '2026-11|' + NC }).map((x) => x.numero), ['U06']);
  assert.deepEqual(STA.disponiblesFiltrados(db, { ultima: 'sin' }).map((x) => x.numero), ['U10', 'U11', 'U12']);
  assert.deepEqual(STA.disponiblesFiltrados(db, {}).map((x) => x.numero), libres(), 'sin el filtro, lo de siempre');
  const op = texto(p.app.opcionesUltima(casos, '|' + NC).replace(/<optgroup[^>]*>/g, ' ').replace(/<\/option>/g, ' / '));
  assert.match(op, /Todas \/ Sin gestiones \(3\) \/ No contesta · todos los meses \(4\) \/ No contesta · diciembre de 2026 \(3\) \/ No contesta · noviembre de 2026 \(1\) \/ Ocupado · todos los meses \(1\)/);
  assert.match(p.app.opcionesUltima([], '2026-10|' + NC), /selected>No contesta · octubre de 2026 \(0\)/, 'la elegida se queda aunque ya no tenga casos');
  for (const malo of ['x', '2026|x', 7, ['|' + NC], '|', '|' + 'a'.repeat(300)]) assert.equal((await post('/asignar', { agenteId: luisa, cantidad: 1, filtros: { ultima: malo } })).status, 400, String(malo).slice(0, 20));
});

test('b) «Ver listado» y su Excel: solo los filtrados, con la codificación y su mes', async () => {
  const p = pantalla.montar(sup); await p.inst.iniciar(); p.app.verSinAsignar();
  assert.match(p.$('modal').innerHTML, /id="saUlt"/); assert.match(p.$('saInfo').textContent, /^8 casos sin asignar$/);
  p.$('saUlt').value = '|' + NC; p.app.pintarSinAsignar();
  assert.equal(p.$('saInfo').textContent, '4 casos sin asignar con última codificación «No contesta» de cualquier mes');
  assert.match(texto(p.$('saTabla').innerHTML), /Estado Última codificación Fecha Ingreso Sta .*U02 .*No contesta diciembre de 2026.*U06 .*No contesta noviembre de 2026/);
  await p.app.exportarSinAsignar(); const x = p.excel.at(-1), filas = pantalla.XLSX.utils.sheet_to_json(x.wb.Sheets['Sin asignar']);
  assert.match(x.nombre, /^Sin_asignar_STA_\d{4}-\d{2}-\d{2}_.*No contesta/);
  assert.deepEqual(filas.map((f) => [f[NUM], f['Última codificación'], f['Mes última codificación']]), [['U02', NC, 'diciembre de 2026'], ['U03', NC, 'diciembre de 2026'], ['U06', NC, 'noviembre de 2026'], ['U08', NC, 'diciembre de 2026']]);
  p.$('saUlt').value = ''; await p.app.exportarSinAsignar(); assert.equal(pantalla.XLSX.utils.sheet_to_json(p.excel.at(-1).wb.Sheets['Sin asignar']).length, 8);
});

test('b) al asignar: dice cuántos hay antes de confirmar, y toma solo los filtrados', async () => {
  const p = pantalla.montar(sup); await p.inst.iniciar(); p.app.tabSup('asignar'); p.app.selAgente(String(luisa));
  assert.match(p.$('asigPanel').innerHTML, /Última codificación<select class="inp" id="fUlt"/);
  p.app.elegirUltima('|' + NC); p.app.setF('cant', '2');
  assert.equal(p.$('dispN').textContent, '4'); assert.match(p.$('asigInfo').textContent, /^Se asignarán 2 casos con última codificación «No contesta» de cualquier mes \(los más antiguos/);
  const antes = libres();
  let va = p.app.asignar(), v = texto(await ventana(p)); assert.match(v, /Con estos filtros hay 4 casos sin asignar con última codificación «No contesta» de cualquier mes\. Se asignarán 2 a Luisa Inventada, empezando por los más antiguos\. ¿Continuar\?/);
  p.cancelar(); await va; assert.deepEqual(libres(), antes, 'cancelar no asigna nada');
  va = p.app.asignar(); await ventana(p); p.aceptar(); await va; await hasta(() => p.$('toast').textContent.includes('2 casos asignados'));
  assert.deepEqual(antes.filter((n) => !libres().includes(n)), ['U02', 'U03']); assert.equal(deQuien('U02'), luisa);
  // Piden más de los que hay: la ventana de siempre, que ahora también dice el filtro; asigna solo esos.
  p.app.elegirUltima('2026-11|' + NC); p.app.setF('cant', '50'); await p.app.asignar();
  assert.match(texto(p.$('modal').innerHTML), /solo existen 1 disponibles con última codificación «No contesta» de noviembre de 2026/); await p.app.aceptarExistentes(1); await hasta(() => deQuien('U06'));
  assert.equal(deQuien('U06'), luisa); assert.equal(deQuien('U08'), null);
  // Sin el filtro, asignar sigue igual: sin ventana y los más antiguos de todos.
  p.app.limpiarFiltros(); p.app.setF('cant', '1'); await p.app.asignar(); await hasta(() => deQuien('U08')); assert.equal(deQuien('U08'), luisa);
});
