// infondo-bivett-tipificacion-28dic.test.js — Infondo y Clínica Bivett (reunión con Edwin, 28/12/2026): se guarda también la salida (en Wolkvox llega sin
// skill), aparte de la entrada; el skill «PRUEBA» no entra; y el tablero trae la Tipificación con su torta, la entrada y la salida por separado y con
// filtro de skill. Las cifras de Tráfico Inbound no cambian. Token, servidor y datos INVENTADOS; Wolkvox es FALSO.
'use strict';
const { test, before } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { app, db, request, tokenFor, MASTER_PASSWORD } = require('./helpers');
const comparador = require('./helpers/mobilize-comparar');
const auto = require('../wolkvox-auto');
const D = require('../wolkvox-destinos');
const T = require('../tipificaciones');
const ONS = require('../orlant-nuevo');

const DOS = [['infondo_real', 'INFONDO', '4157'], ['bivett_real', 'CLINICA BIVETT', '4343']];
const AHORA = new Date('2026-12-28T20:00:00Z'), TEL = '3000000088', NOTA = 'COMENTARIO INVENTADO 28D', { num, texto } = comparador;
const ENV = { NODE_ENV: 'test', WOLKVOX_INFONDO_TOKEN: 'FALSO', WOLKVOX_INFONDO_SERVIDOR: 'falsoinf', WOLKVOX_BIVETT_TOKEN: 'FALSO', WOLKVOX_BIVETT_SERVIDOR: 'falsobiv', WOLKVOX_INFONDO_REAL_ACTIVO: '1', WOLKVOX_BIVETT_REAL_ACTIVO: '1', WOLKVOX_INFONDO_REAL_MODULOS: 'flujo,cdr', WOLKVOX_BIVETT_REAL_MODULOS: 'flujo,cdr' };
const guardar = db.prepare("INSERT INTO tipificaciones (campana, canal, agente, fecha, hora, tipificacion, skill, duracionSeg, tipoInteraccion, skillId, archivoNombre, cargadoPorNombre, createdAt) VALUES (?, 'LLAMADAS', ?, ?, '10:00:00', ?, ?, 60, ?, ?, ?, '-', 'x')");
const flujo = db.prepare("INSERT INTO calidad_nivel_servicio_diario (campana, fecha, skillName, totalLlamadas, contestadas, llamadasAbandonadas, asaSegundos, ahtSegundos, archivoNombre, createdAt) VALUES (?, ?, 'LINEA DE ENTRADA', 10, 9, 1, 5, ?, ?, 'x')");
const filas = (c, mes) => db.prepare("SELECT substr(fecha, 1, 10) d, agente, tipificacion t, skill s, skillId i, tipoInteraccion k FROM tipificaciones WHERE campana = ? AND substr(fecha, 1, 7) = ? ORDER BY 1, id").all(c, mes);
const cuenta = (l, k) => l.filter((x) => x.k === k).length;

// Lo que responde Wolkvox en cdr_1 por cada día pedido: 2 de entrada (una sin tipificar), 2 de salida sin skill, 1 de PRUEBA y 1 de salida de otra skill.
const DIA = (id, d, menos) => {
  const c = (x) => Object.assign({ agent_id: '1', agent_name: 'AGENTE INVENTADO 28D', description_cod_act: 'INFORMACION INVENTADA', skill_name: 'LINEA DE ENTRADA', skill_id: id, telephone: TEL, comment: NOTA, type_interaction: 'inbound', date: d + ' 10:00:00', time_seg: 100, cod_act: '1' }, x);
  const sal = (x) => c(Object.assign({ type_interaction: 'outbound_ma', skill_name: '', skill_id: '', description_cod_act: 'NO CONTESTA INVENTADA', time_seg: 900 }, x));
  return (menos ? [] : [c(), c({ description_cod_act: '', time_seg: 300 })]).concat([sal(), sal({ skill_name: '-', skill_id: '0', description_cod_act: '' }), c({ skill_name: 'PRUEBA', skill_id: '4398' }), sal({ skill_name: 'PRUEBA', skill_id: '4398' })]);
};
function falso(menos) {
  const log = [];
  return { log, fetch: async (url) => {
    const u = new URL(url), api = u.searchParams.get('api'), a = u.searchParams.get('date_ini').slice(0, 8), z = u.searchParams.get('date_end').slice(0, 8), id = u.hostname.startsWith('falsoinf') ? '4157' : '4343', data = [];
    log.push(api + ' ' + a + '-' + z);
    for (let d = new Date(a.replace(/(....)(..)(..)/, '$1-$2-$3') + 'T12:00:00Z'), iso; (iso = d.toISOString().slice(0, 10)).replace(/-/g, '') <= z; d.setUTCDate(d.getUTCDate() + 1)) data.push(...(api === 'cdr_1' ? DIA(id, iso, iso === menos) : [{ skill_id: id, skill_name: 'LINEA DE ENTRADA', inbound_calls: '10', answer_calls: '9', abandon_calls: '1', asa: '5' }]));
    return { status: 200, json: async () => ({ code: 200, msg: 'ok', data }) };
  } };
}
const pedir = (clave, mes, modulo, f) => auto.rellenarBackfill({ db, env: ENV, ahora: AHORA, mes, modulo, destino: D.DESTINOS[clave], fetchImpl: f.fetch, logEvent: () => {}, dormir: async () => {}, leerInterruptor: async () => true, leerValor: async () => 'flujo,cdr' });
const limpiar = () => { for (const t of ['tipificaciones', 'calidad_nivel_servicio_diario']) db.prepare(`DELETE FROM ${t} WHERE campana IN ('INFONDO', 'CLINICA BIVETT')`).run(); db.prepare("DELETE FROM wolkvox_auto_corridas WHERE franja LIKE '%infondo%' OR franja LIKE '%bivett%'").run(); };
// Un mes como el que ya está en producción: solo la entrada tipificada, de la API.
const comoEstaba = (c, mes, origen) => { for (let d = 1; d <= 30; d++) { const f = mes + '-' + String(d).padStart(2, '0'); guardar.run(c, 'AGENTE INVENTADO 28D', f, 'INFORMACION INVENTADA', 'LINEA DE ENTRADA', 'inbound', '1', origen || 'API Wolkvox (cdr_1)'); flujo.run(c, f, 77, 'API Wolkvox (skill_1)'); } };

// ── Servidor ──
test('la corrida de cada día guarda la entrada y la salida aparte; PRUEBA y la salida de otra skill, no; la llamada sin tipificar no se pierde', async () => {
  auto.asegurarTablas(db); limpiar(); const f = falso();
  const p = auto.iniciar(db, { reloj: () => new Date('2026-12-15T12:00:00Z'), cadaMs: 3600e3, env: ENV, fetchImpl: f.fetch, logEvent: () => {}, dormir: async () => {} });
  try { await p.tick(); } finally { p.detener(); }
  assert.deepEqual(f.log, ['skill_1 20261214-20261214', 'cdr_1 20261214-20261214', 'skill_1 20261214-20261214', 'cdr_1 20261214-20261214'], 'sin consultas nuevas');
  for (const [, c, id] of DOS) {
    assert.deepEqual(filas(c, '2026-12').map((x) => [x.t, x.s, x.i, x.k]), [['INFORMACION INVENTADA', 'LINEA DE ENTRADA', id, 'inbound'], ['-', 'LINEA DE ENTRADA', id, 'inbound'],
      ['NO CONTESTA INVENTADA', 'LLAMADAS DE SALIDA', '-', 'outbound_ma'], ['-', 'LLAMADAS DE SALIDA', '-', 'outbound_ma']], c);
    // El TMO sale solo de la entrada: (100 + 300) ÷ 2, nunca los 900 s de la salida.
    assert.deepEqual(db.prepare('SELECT totalLlamadas t, ahtSegundos a FROM calidad_nivel_servicio_diario WHERE campana = ?').all(c), [{ t: 10, a: 200 }]);
    assert.ok(![TEL, NOTA].some((x) => JSON.stringify(db.prepare('SELECT * FROM tipificaciones WHERE campana = ?').all(c)).includes(x)), 'ni teléfono ni comentario');
  }
});

test('un mes ya cargado: al pedir «cdr» se le agrega la salida una sola vez; la entrada, el Flujo y el TMO quedan iguales', async () => {
  for (const [clave, c] of DOS) {
    limpiar(); comoEstaba(c, '2026-11'); const antes = ONS.datosTexto(db, c), f = falso();
    assert.equal(D.faltaSalida(db, D.DESTINOS[clave], '2026-11'), true);
    const todos = await pedir(clave, '2026-11', 'todos', f);
    assert.deepEqual([todos.partes.map((x) => x.estado), f.log.length], [['con_datos', 'con_datos'], 0], 'con «todos» no se repite nada');
    const r = await pedir(clave, '2026-11', 'cdr', f);
    assert.equal(r.estado, 'ok', JSON.stringify(r)); assert.equal(r.consultas, 5); assert.deepEqual([...new Set(f.log.map((x) => x.split(' ')[0]))], ['cdr_1']);
    const l = filas(c, '2026-11');
    assert.deepEqual([cuenta(l, 'inbound'), cuenta(l, 'outbound_ma'), l.filter((x) => x.t === 'INFORMACION INVENTADA').length], [60, 60, 30], 'las 30 de antes, más las 30 sin tipificar, y la salida');
    assert.equal(ONS.datosTexto(db, c), antes, 'Tráfico Inbound, igual');
    assert.match(db.prepare("SELECT detalle FROM wolkvox_auto_corridas WHERE franja LIKE 'backfill 2026-11 2026-12-28%cdr' AND franja LIKE ?").get('%' + D.DESTINOS[clave].sufijoFranja.trim() + '%').detalle, /60 llamadas de entrada de su skill y 60 de salida[\s\S]*el AHT no se toca/);
    assert.equal(D.faltaSalida(db, D.DESTINOS[clave], '2026-11'), false);
    const otra = await pedir(clave, '2026-11', 'cdr', f); assert.deepEqual([otra.partes[0].estado, f.log.length], ['con_datos', 5], 'no se repite');
  }
});

test('no toca una carga manual, ni un mes donde Wolkvox traiga menos entrada que la guardada, ni un mes fuera de la lista', async () => {
  for (const [clave, c] of DOS) {
    limpiar(); comoEstaba(c, '2026-10'); guardar.run(c, 'AGENTE INVENTADO 28D', '2026-10-05', 'A MANO', 'LINEA DE ENTRADA', 'inbound', '1', 'Carga manual inventada'); let f = falso();
    assert.deepEqual([(await pedir(clave, '2026-10', 'cdr', f)).partes[0].estado, f.log.length], ['con_datos', 0], 'carga manual');
    limpiar(); comoEstaba(c, '2026-09'); const antes = JSON.stringify(filas(c, '2026-09')); f = falso('2026-09-08');
    const r = await pedir(clave, '2026-09', 'cdr', f);
    assert.notEqual(r.estado, 'ok'); assert.match(r.partes[0].detalle, /2026-09: 1 día trae menos llamadas de entrada que las guardadas \(08\), sin cambios/); assert.equal(JSON.stringify(filas(c, '2026-09')), antes);
    assert.equal(D.faltaSalida(db, D.DESTINOS[clave], '2026-12'), false); assert.deepEqual([...D.RECARGA_SALIDA[clave]], ['2026-07', '2026-08', '2026-09', '2026-10', '2026-11']);
  }
  assert.deepEqual(Object.keys(D.RECARGA_SALIDA), ['infondo_real', 'bivett_real']);
  for (const k of ['hlm_castilla', 'hlm_sede33', 'molano_real']) if (D.DESTINOS[k]) assert.deepEqual([!!D.DESTINOS[k].sedeHlm.salida, D.DESTINOS[k].perfilCdr], [false, 'orlant'], k + ' no cambia');
});

// ── Pantalla ── La sección, con el código real y lo que responde el servidor.
let admin, N;
const get = async (u, tk = admin) => request(app).get('/api' + u).set({ Authorization: 'Bearer ' + tk });
async function seccion(c, f, clics) {
  N.w.onUsarCampana(c); const S = N.w.OA_TIPOS.tipcdr, s = Object.assign({ tipo: 'tipcdr' }, S.estado()); s.filas = await S.pedir(c);
  Object.assign(s.f, f); if (clics) clics(S, s);
  const rutas = JSON.parse(JSON.stringify(S.rutas(s))), datos = await Promise.all(rutas.map((u) => N.w.apiRequest('GET', u))), html = S.dibujar(s, datos);
  const tarjetas = [...html.matchAll(/data-ob-sentido="(\w+)" aria-pressed="(\w+)"[^>]*><span class="on-kpi-val">([^<]*)<\/span><span class="on-kpi-lbl">([^<]*)</g)].map((m) => [m[4], num(m[3]), m[2] === 'true']);
  const lista = [...html.matchAll(/<div class="on-mot-row(?: on-mot-sub)?"[^>]*><i[^>]*><\/i><span>([^<]*)<\/span><span class="on-mot-n">([^<]*)</g)].map((m) => [texto(m[1]), num(m[2])]);
  return { s, S, html, rutas, tarjetas, lista, titulo: texto(/<h3>([^<]*)<\/h3>/.exec(html)[1]), filtros: N.w.oaFiltrosHtml(s) };
}
before(async () => {
  admin = await tokenFor('admin', MASTER_PASSWORD);
  N = comparador({ pedir: async (u) => { const r = await get(u); assert.equal(r.status, 200, u); return r.body; }, panel: { tipo: 'trafico_combo', campana: 'INFONDO' }, periodos: ['2026-11', '2026-12'] }).N;
  for (const f of ['orlant-nuevo-mobilize-encuesta.js', 'orlant-nuevo-basico.js']) vm.runInContext(fs.readFileSync(path.join(__dirname, '../../public/js', f), 'utf8'), N.w, { filename: f });
});
const ENT = ['INFORMACION_INVENTADA', 'QUEJA_INVENTADA', '-'], SAL = ['NO_CONTESTA_INVENTADA', 'CONTACTO_INVENTADO'];
function sembrar() {
  limpiar();
  for (const [, c, id] of DOS) {
    const fila = (d, t, sale, a) => guardar.run(c, a, d, t, sale ? T.SKILL_SALIDA_LLAMADAS || 'LLAMADAS DE SALIDA' : 'LINEA DE ENTRADA', sale ? 'outbound_ma' : 'inbound', sale ? '-' : id, 'API Wolkvox (cdr_1)');
    for (let k = 0; k < 13; k++) fila('2026-11-' + (10 + k), ENT[k % 3], false, k % 4 ? 'ANA INVENTADA' : 'BETO INVENTADO');
    for (let k = 0; k < 7; k++) fila('2026-12-' + (10 + k), ENT[k % 2], false, 'ANA INVENTADA');
    for (let k = 0; k < 5; k++) fila('2026-12-' + (10 + k), SAL[k % 2], true, k ? 'ANA INVENTADA' : 'BETO INVENTADO');
  }
}

test('la Tipificación: abre en Entrada; Salida es otra tarjeta y su torta va aparte; las dos suman todas las llamadas', async () => {
  sembrar();
  for (const [, c] of DOS) {
    const e = await seccion(c, {}), s = await seccion(c, {}, (S, x) => S.clic(x, { obSentido: 'salida' }));
    assert.deepEqual(e.tarjetas, [['Entrada', 20, true], ['Salida', 5, false]], c); assert.deepEqual(s.tarjetas, [['Entrada', 20, false], ['Salida', 5, true]]);
    assert.equal(e.titulo, 'Tipificación de llamadas de entrada'); assert.equal(s.titulo, 'Tipificación de llamadas de salida');
    assert.deepEqual(e.lista, [['Informacion Inventada', 9], ['Queja Inventada', 7], ['Sin tipificación', 4]].map(([t, n]) => [t, n]).sort((a, b) => b[1] - a[1])); assert.deepEqual(s.lista, [['No Contesta Inventada', 3], ['Contacto Inventado', 2]]);
    for (const h of [e.html, s.html]) { assert.match(h, /class="on-sv"|<svg/); assert.match(h, /Distribución/); assert.doesNotMatch(h, /undefined|NaN|null|PRUEBA|sin comparación/i); }
    assert.deepEqual(e.rutas.map((u) => /sentido=(\w+)/.exec(u)[1]), ['entrada', 'salida'], 'las dos de una vez: cambiar de tarjeta no espera');
    const suma = (await get('/calidad/tipificacion/totales?canal=LLAMADAS&campana=' + encodeURIComponent(c))).body.porTipo.total;
    assert.equal(e.tarjetas[0][1] + e.tarjetas[1][1], suma);
  }
});

test('los filtros: mes, asesor y skill («Línea de entrada» o «Salida»); el skill abre su tarjeta y la otra tarjeta lo quita', async () => {
  sembrar();
  for (const [, c] of DOS) {
    const e = await seccion(c, {});
    const op = (k) => [...new RegExp('data-oa-f="' + k + '"[^>]*>([\\s\\S]*?)</select>').exec(e.filtros)[1].matchAll(/<option[^>]*>([^<]*)</g)].map((m) => texto(m[1]));
    assert.deepEqual(op('skill'), ['Todos', 'Línea de entrada', 'Salida'], c); assert.deepEqual(op('agente'), ['Todos', 'Ana Inventada', 'Beto Inventado']);
    const elegir = (v) => (S, s) => { s.f.skill = v; S.cambio(s, { dataset: { oaF: 'skill' }, value: v }); };
    const sal = await seccion(c, {}, elegir('LLAMADAS DE SALIDA')); assert.deepEqual([sal.titulo, sal.tarjetas], ['Tipificación de llamadas de salida', [['Entrada', 0, false], ['Salida', 5, true]]]);
    const ent = await seccion(c, {}, elegir('LINEA DE ENTRADA')); assert.deepEqual([ent.titulo, ent.tarjetas], ['Tipificación de llamadas de entrada', [['Entrada', 20, true], ['Salida', 0, false]]]);
    const otra = await seccion(c, {}, (S, s) => { elegir('LLAMADAS DE SALIDA')(S, s); S.clic(s, { obSentido: 'entrada' }); }); assert.deepEqual([otra.s.f.skill, otra.tarjetas], ['', [['Entrada', 20, true], ['Salida', 5, false]]]);
    assert.deepEqual((await seccion(c, { meses: ['2026-12'] })).tarjetas, [['Entrada', 7, true], ['Salida', 5, false]]);
    assert.deepEqual((await seccion(c, { meses: ['2026-11', '2026-12'], agente: 'BETO INVENTADO' })).tarjetas, [['Entrada', 4, true], ['Salida', 1, false]]);
    assert.match((await seccion(c, { meses: ['2026-11'] }, (S, s) => S.clic(s, { obSentido: 'salida' }))).html, /Sin llamadas con esos filtros/);
  }
});

test('la ven el administrador y quien tiene la campaña; Gerencia, que entra por su rol, no; y solo existe en estos dos tableros', async () => {
  sembrar();
  const crear = async (rol, perms) => { const user = 'tc28_' + Math.random().toString(36).slice(2, 9), r = await request(app).post('/api/users').set({ Authorization: 'Bearer ' + admin }).send({ nombre: 'Cuenta Inventada ' + user, user, password: 'ClavePrueba1234', rol, perms }); assert.equal(r.status, 201, JSON.stringify(r.body)); return tokenFor(user, 'ClavePrueba1234'); };
  const cuentas = [[admin, [200, 200]], [await crear('SUPERVISOR', { supervisa_INFONDO: true }), [200, 403]], [await crear('GERENCIA', { ClientesDash: true }), [403, 403]]];
  for (const [tk, espera] of cuentas) for (const fin of ['totales?canal=LLAMADAS&', 'opciones?canal=LLAMADAS&']) {
    const r = []; for (const [, c] of DOS) r.push((await get('/calidad/tipificacion/' + fin + 'campana=' + encodeURIComponent(c), tk)).status);
    assert.deepEqual(r, espera, fin);
  }
  const con = Object.keys(N.w.ON_CAMPANAS).filter((c) => (N.w.ON_CAMPANAS[c].secciones || []).includes('tipcdr') || N.w.ON_CAMPANAS[c].detalleTarjeta);
  assert.deepEqual(con, ['INFONDO', 'CLINICA BIVETT']);
});
