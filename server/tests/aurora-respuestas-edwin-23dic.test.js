// aurora-respuestas-edwin-23dic.test.js — Respuestas de Edwin para Clínica Aurora (23/12/2026), iguales en su tablero de siempre y en el nuevo:
//   1. Confirmaciones y Recordaciones cuentan SOLO como salida, nunca también como entrada (Total tráfico las sumaba dos veces);
//   2. la codificación «PRUEBA» sale de la Tipificación y de lo que se calcula con ella (la salida y Total tráfico), sin borrar nada.
// Son reglas de lectura y solo de Aurora: ORLANT y Hospital La María siguen igual. Datos INVENTADOS.
'use strict';
const { test, before } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { app, db, request, tokenFor, MASTER_PASSWORD } = require('./helpers');
const { SALIDA_POR_CLIENTE } = require('../tipificaciones');
const ONS = require('../orlant-nuevo');
const TT = require('../../public/js/total-trafico.js');

const AUR = 'CLINICA AURORA', HLM = 'HOSPITAL LA MARIA', MES = '2026-11', q = encodeURIComponent;
let admin;
const get = async (u) => { const r = await request(app).get('/api' + u).set({ Authorization: 'Bearer ' + admin }); assert.equal(r.status, 200, u + ' ' + JSON.stringify(r.body)); return r.body; };
const total = async (c, mes = MES) => (await get('/calidad/total-trafico/mensual?campana=' + q(c))).find((f) => f.mes === mes);
const tip = (c, canal, mas = '') => get('/calidad/tipificacion/por-tipo?campana=' + q(c) + '&canal=' + canal + '&mes=' + MES + mas);

before(async () => {
  admin = await tokenFor('admin', MASTER_PASSWORD);
  const F = db.prepare("INSERT INTO calidad_nivel_servicio_diario (campana, fecha, skillName, totalLlamadas, contestadas, createdAt) VALUES (?,?,?,?,?,'x')");
  const W = db.prepare("INSERT INTO trafico_whatsapp (campana, colaWhatsapp, fechaInicio, fechaFin, totalWhatsapp, contestados, createdAt) VALUES (?,?,?,?,?,?,'x')");
  const T = db.prepare("INSERT INTO tipificaciones (campana, canal, agente, fecha, hora, tipificacion, skill, skillId, tipoInteraccion, createdAt) VALUES (?,?,?,?,'09:00:00',?,?,?,?,'x')");
  const n = (veces, ...a) => { for (let i = 0; i < veces; i++) T.run(...a); };
  for (const c of [AUR, HLM]) {
    F.run(c, MES + '-03', 'LINEA DE ENTRADA', 200, 180);
    // Las mismas colas escritas de varias formas: la regla no depende de mayúsculas ni de tildes.
    W.run(c, 'WHATSAPP', MES + '-03', MES + '-03', 100, 90); W.run(c, 'CONFIRMACIONES WHATSAPP', MES + '-03', MES + '-03', 50, 49);
    W.run(c, 'Confirmaciones  WhatsApp', MES + '-04', MES + '-04', 7, 6); W.run(c, 'Recordaciones 3 Días', MES + '-04', MES + '-04', 10, 10);
    n(60, c, 'WHATSAPP', 'ASESORA UNO', MES + '-03', 'AGENDADA', 'WHATSAPP', '4019', 'inbound');
    n(30, c, 'WHATSAPP', 'ASESORA UNO', MES + '-03', 'CONFIRMADA', 'CONFIRMACIONES WHATSAPP', '4062', 'inbound'); n(5, c, 'WHATSAPP', 'ASESORA DOS', MES + '-04', 'RECORDADA', 'RECORDACIONES 3 DIAS', '4063', 'inbound');
    n(4, c, 'WHATSAPP', 'ASESORA DOS', MES + '-04', 'PRUEBA_DE_AUDICION', 'WHATSAPP DE SALIDA', '0', 'outbound_ma'); // solo empieza igual: sí cuenta
    n(12, c, 'LLAMADAS', 'ASESORA UNO', MES + '-03', 'CONFIRMADA', '-', '-', 'outbound_ma'); n(25, c, 'LLAMADAS', 'ASESORA UNO', MES + '-03', 'AGENDADA', 'LINEA DE ENTRADA', '4009', 'inbound');
    // Las de prueba, en los dos canales, de entrada y de salida, y escritas de otra forma.
    n(2, c, 'WHATSAPP', 'ASESORA UNO', MES + '-05', 'PRUEBA', 'WHATSAPP', '4019', 'inbound'); n(6, c, 'WHATSAPP', 'ASESORA UNO', MES + '-05', 'PRUEBA', 'CONFIRMACIONES WHATSAPP', '4062', 'inbound');
    n(1, c, 'WHATSAPP', 'ASESORA UNO', MES + '-05', ' prueba ', 'WHATSAPP DE SALIDA', '0', 'outbound_ma');
    n(3, c, 'LLAMADAS', 'ASESORA UNO', MES + '-05', 'PRUEBA', '-', '-', 'outbound_ma'); n(1, c, 'LLAMADAS', 'SOLO PRUEBAS', MES + '-05', 'PRUEBA', 'COLA SOLO DE PRUEBA', '4999', 'inbound');
    n(2, c, 'WHATSAPP', 'SOLO PRUEBAS', '2026-10-05', 'PRUEBA', 'WHATSAPP', '4019', 'inbound'); // un mes que solo tiene pruebas
  }
  W.run('ORLANT', 'CONFIRMACIONES', MES + '-03', MES + '-03', 40, 38); W.run('ORLANT', 'WHATSAPP ORLANT 3P', MES + '-03', MES + '-03', 20, 19);
});

test('Total tráfico de Aurora: Confirmaciones y Recordaciones cuentan una sola vez, como salida', async () => {
  const t = await total(AUR);
  assert.deepEqual([t.whatsappEntrada, t.whatsappContestados], [100, 90], 'solo la cola WhatsApp (antes 167 y 155)');
  assert.deepEqual([t.llamadasEntrada, t.llamadasContestadas, t.llamadasSalida, t.whatsappSalida], [200, 180, 12, 39], 'salida: 30 + 5 + 4, sin las de prueba');
  assert.deepEqual([t.ingresados, t.contestados], [200 + 100 + 12 + 39, 180 + 90 + 12 + 39]);
  assert.equal(t.nivelAtencion, 321 / 351);
});

test('la regla es solo de Aurora: Hospital La María y ORLANT siguen sumando todas sus colas en la entrada', async () => {
  const h = await total(HLM), o = await total('ORLANT');
  assert.deepEqual([h.whatsappEntrada, h.whatsappContestados], [167, 155]); assert.deepEqual([o.whatsappEntrada, o.whatsappContestados], [60, 57]);
  assert.equal((await tip(HLM, 'WHATSAPP')).total, 60 + 30 + 5 + 4 + 9); assert.equal(h.llamadasSalida, 15, 'con las 3 de prueba, como siempre');
});

test('la pestaña Tráfico de WhatsApp conserva sus tres colas, cada una con su detalle', async () => {
  const f = await get('/calidad/trafico/whatsapp?campana=' + q(AUR));
  assert.deepEqual(f.map((x) => [x.colaWhatsapp, x.totalWhatsapp]).sort(), [['CONFIRMACIONES WHATSAPP', 50], ['Confirmaciones  WhatsApp', 7], ['Recordaciones 3 Días', 10], ['WHATSAPP', 100]]);
});

test('«PRUEBA» sale de la Tipificación de Aurora: totales, entrada o salida, filtros y meses', async () => {
  const wa = await tip(AUR, 'WHATSAPP'), ll = await tip(AUR, 'LLAMADAS');
  assert.equal(wa.total, 60 + 30 + 5 + 4); assert.equal(ll.total, 12 + 25);
  for (const r of [wa, ll]) assert.ok(!r.todas.some((x) => x.tipificacion.trim().toUpperCase() === 'PRUEBA'));
  assert.ok(wa.todas.some((x) => x.tipificacion === 'PRUEBA_DE_AUDICION' && x.cantidad === 4), 'solo sale la que se llama exactamente PRUEBA');
  assert.equal((await tip(AUR, 'WHATSAPP', '&sentido=entrada')).total, 60); assert.equal((await tip(AUR, 'WHATSAPP', '&sentido=salida')).total, 39);
  const t = await get('/calidad/tipificacion/totales?campana=' + q(AUR) + '&canal=LLAMADAS&mes=' + MES + '&salida=1');
  assert.equal(t.porTipo.total, 37); assert.deepEqual([t.resumenSalida.total, t.resumenSalida.totalLlamadas], [12, 37]);
  const op = await get('/calidad/tipificacion/opciones?campana=' + q(AUR) + '&canal=LLAMADAS'), opWa = await get('/calidad/tipificacion/opciones?campana=' + q(AUR) + '&canal=WHATSAPP');
  assert.deepEqual(op.agentes, ['ASESORA UNO']); assert.ok(!op.skills.includes('COLA SOLO DE PRUEBA'), 'un filtro no ofrece lo que solo tiene pruebas');
  assert.deepEqual(opWa.meses, [MES]); assert.deepEqual((await get('/calidad/tipificacion/meses?campana=' + q(AUR))).WHATSAPP, [MES]);
});

test('la salida cuadra: Tipificación, «Llamadas y WhatsApp de salida», Total tráfico y el tablero nuevo dan lo mismo', async () => {
  const s = (await get('/calidad/salida/mensual?campana=' + q(AUR))).find((f) => f.mes === MES), t = await total(AUR), N = JSON.parse(ONS.datosTexto(db, AUR)).salm.find((f) => f[0] === MES);
  for (const [canal, p, k, i] of [['LLAMADAS', 'llamadas', 'llamadasSalida', 1], ['WHATSAPP', 'wpp', 'whatsappSalida', 3]]) {
    const n = (await tip(AUR, canal, '&sentido=salida')).total;
    assert.deepEqual([s[p + '3p'] + s[p + 'General'] + s[p + 'SinAsignar'], t[k], N[i]], [n, n, n], canal);
    assert.equal((await tip(AUR, canal, '&sentido=entrada')).total + n, (await tip(AUR, canal)).total, canal + ': entrada + salida = total');
  }
});

test('no se borra nada: las filas siguen en la base', () => {
  const n = (sql) => db.prepare(sql).get(AUR).n;
  assert.equal(n("SELECT COUNT(*) n FROM tipificaciones WHERE campana = ? AND UPPER(TRIM(tipificacion)) = 'PRUEBA'"), 15);
  assert.equal(n('SELECT SUM(totalWhatsapp) n FROM trafico_whatsapp WHERE campana = ?'), 167);
});

test('los dos tableros explican en Total tráfico por qué la entrada es menor, y solo en Aurora', async () => {
  const nota = TT.totalTraficoNotaColas(AUR), pub = (f) => fs.readFileSync(path.join(__dirname, '..', '..', 'public', 'js', f), 'utf8');
  for (const c of SALIDA_POR_CLIENTE[AUR].colasDeSalida) assert.match(nota, new RegExp(c.split(' ')[0], 'i'), 'la nota nombra las colas de la regla');
  for (const c of ['ORLANT', HLM, 'HOSPITAL LA MARIA - CASTILLA', 'MOBILIZE']) assert.equal(TT.totalTraficoNotaColas(c), '', c);
  // El de siempre, con la respuesta del servidor.
  const el = { innerHTML: '' }, esc = (s) => String(s).replace(/</g, '&lt;');
  const w = { console, esc, document: { getElementById: () => el, addEventListener() {} }, apiRequest: (m, u) => get(u), gdMesesTarjetasActual: () => [MES], gdMesesTarjetasTexto: () => MES, mesNombreLargo: (m) => m, _gdMeses: () => [MES], gdFmtValor: String, avisoPendienteHtml: () => '' };
  vm.createContext(w); vm.runInContext(pub('graficas-lineas-logic.js') + pub('total-trafico.js') + '\n_ttDibujarGrafica = function(){};', w);
  await w._totalTraficoRenderPanel({ campana: AUR }, 0); assert.ok(el.innerHTML.includes('<p class="lu-aviso tt-nota-colas">' + nota + '</p>'));
  await w._totalTraficoRenderPanel({ campana: HLM }, 0); assert.ok(el.innerHTML.includes('Total ingresados') && !el.innerHTML.includes('tt-nota-colas'));
  // El nuevo.
  let abierta = AUR; const G = Object.assign(w, { _onEsc: esc, onCampanaActual: () => abierta, onFicha: () => ({}), onFmtN: String, onFmtP: String, onSerie: () => '#000', svLineas: () => '', _oaMesesTxt: () => MES, _onEtqMes: String, module: undefined, OA_TIPOS: {} });
  const nuevo = pub('orlant-nuevo-aurora-mas.js'); vm.runInContext(nuevo.slice(0, nuevo.indexOf('// ── Encuestas ──')), G);
  const filas = await get('/calidad/total-trafico/mensual?campana=' + q(AUR));
  assert.ok(G.oaTotalHtml({ filas, f: { meses: [MES] } }).includes('<p class="on-note">' + nota + '</p>')); abierta = 'HOSPITAL LA MARIA - CASTILLA'; assert.ok(!G.oaTotalHtml({ filas, f: { meses: [MES] } }).includes('class="on-note"'));
});
