// orlant-nuevo-salida-15dic.test.js — «Tráfico Outbound» del ORLANT nuevo (HTML de Edwin del 15/12/2026): llamadas y chats
// de salida, contactabilidad, TMO, talk, citas, chats al mismo tiempo y «Codificaciones». Datos SIEMPRE inventados.
'use strict';
const { test, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { db, cleanup } = require('./helpers');
const ON = require('../orlant-nuevo');
const OC = require('../ocupacion');
const PUB = path.join(__dirname, '..', '..', 'public');
for (const f of ['orlant-nuevo-logic.js', 'orlant-nuevo-svg.js', 'orlant-nuevo-salida-logic.js', 'orlant-nuevo-salida.js', 'orlant-nuevo.js']) vm.runInThisContext(fs.readFileSync(path.join(PUB, 'js', f), 'utf8'), { filename: f });
const S = require('../../public/js/orlant-nuevo-salida-logic.js');

after(cleanup);
const C = 'ORLANT', t = new Date().toISOString(), ADMIN = { rol: 'ADMIN' };
const seg = (d, h) => Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10), +h.slice(0, 2), +h.slice(3, 5), 0) / 1000;
const TP = db.prepare("INSERT INTO tipificaciones (campana, canal, agente, fecha, hora, tipificacion, skill, skillId, tipoInteraccion, duracionSeg, createdAt) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)");
const SAL = 'LLAMADAS DE SALIDA', D1 = '2026-11-03', D2 = '2026-11-04', DIC = '2026-12-01';
// Llamadas: 4 manuales y 1 de campaña el 3/11, 1 sin clasificar el 4/11, 1 en diciembre; 2 de entrada que no son de aquí.
TP.run(C, 'LLAMADAS', 'ANA PRUEBA', D1, '08:00:00', 'AGENDADA_InConexion', SAL, '-', 'outbound_ma', 200, t);
TP.run(C, 'LLAMADAS', 'ANA PRUEBA', D1, '08:10:00', 'BUZON', SAL, '-', 'outbound_ma', 20, t);
TP.run(C, 'LLAMADAS', 'BETO PRUEBA', D1, '08:20:00', 'NO_CONTESTAN', SAL, '0', 'outbound_ma', null, t);
TP.run(C, 'LLAMADAS', 'BETO PRUEBA', D1, '08:30:00', 'INFORMACION_EPS', SAL, null, 'outbound_ma', 100, t);
TP.run(C, 'LLAMADAS', 'BETO PRUEBA', D1, '08:40:00', 'CONFIRMACION_CITA', SAL, '4070', 'outbound_ma', 60, t);
TP.run(C, 'LLAMADAS', 'BETO PRUEBA', D2, '08:40:00', 'CODIGO_NUEVO', SAL, '-', 'outbound_ma', 40, t);
TP.run(C, 'LLAMADAS', 'BETO PRUEBA', DIC, '08:40:00', 'BUZON', SAL, '-', 'outbound_ma', 10, t);
TP.run(C, 'LLAMADAS', 'ANA PRUEBA', D1, '09:00:00', 'AGENDADA_InConexion', 'CALL INBOUND ORLANT 3P', '4001', 'inbound', 300, t);
TP.run(C, 'LLAMADAS', 'ANA PRUEBA', D1, '09:30:00', '-', '-', '-', null, 5, t);
// WhatsApp: 3 chats de salida (uno abierto 24 h) y uno de entrada.
TP.run(C, 'WHATSAPP', 'ANA PRUEBA', D1, '10:10:00', 'AGENDA_NUTRICION', 'WHATSAPP DE SALIDA', '0', 'outbound_ma', null, t);
TP.run(C, 'WHATSAPP', 'ANA PRUEBA', D1, '10:30:00', 'NO_CONTESTAN', 'WHATSAPP DE SALIDA', '0', 'outbound_ma', null, t);
TP.run(C, 'WHATSAPP', 'BETO PRUEBA', D1, '11:00:00', 'INFORMACION_EPS', 'WHATSAPP DE SALIDA', '0', 'outbound_ma', null, t);
TP.run(C, 'WHATSAPP', 'ANA PRUEBA', D1, '10:20:00', 'INFORMACION_EPS', 'WHATSAPP ORLANT 3P', '4034', 'inbound', null, t);
OC.cargarChats(db, { campana: C, desde: '2026-11-01', hasta: '2026-11-30', archivoNombre: 'prueba', filas: [
  { cierre: D1, agente: 'ANA PRUEBA', ini: seg(D1, '10:00'), fin: seg(D1, '10:10') },
  { cierre: D1, agente: 'ANA PRUEBA', ini: seg(D1, '10:00'), fin: seg(D1, '10:30') },
  { cierre: D1, agente: 'BETO PRUEBA', ini: seg('2026-11-02', '10:00'), fin: seg(D1, '11:00') },
  { cierre: D1, agente: 'ANA PRUEBA', ini: seg(D1, '10:00'), fin: seg(D1, '10:20') },
] });
const datos = ON.datos(db, ADMIN, C), sal = datos.salida;
const F = (x) => Object.assign({ lineas: [], anio: '2026', meses: ['2026-11'], dia: '', desde: '', hasta: '' }, x || {});
const R = (canal, f, cfg, porMes) => S.onSalResumen(sal, canal, f || F(), cfg || S.onSalCfgInicial(), datos.agendaCodigos, porMes);

test('servidor: ninguna llamada cuenta en las dos pestañas; campaña = SKILL_ID propio', () => {
  assert.equal(sal.call.reduce((a, r) => a + r[2] + r[3], 0), 7);
  assert.deepEqual(sal.call.filter((r) => r[3]), [[D1, 'CONFIRMACION_CITA', 0, 1, 60]]);
  assert.equal(datos.mot.reduce((a, m) => a + m[3], 0), 1, 'en Inbound, solo la de entrada (la de skill «-» sin tipo no es de ninguna)');
  assert.equal(sal.wpp.reduce((a, r) => a + r[2], 0), 3, 'el chat de entrada no entra');
});

test('servidor: el tiempo y los chats al mismo tiempo son solo de los chats de salida (los de 24 h o más, aparte)', () => {
  assert.deepEqual(sal.tmo, [[D1, 2, 2400, 1]]);
  assert.deepEqual(sal.sim.filas, [[D1, 'ANA PRUEBA', 2400, 1800, 2]], '10 min con 2 chats y 20 con 1; el de entrada no suma');
  assert.equal(datos.tmw.reduce((a, r) => a + r[2], 0), 1, 'el TMO de Inbound sigue con su chat de entrada');
});

test('llamadas: contactabilidad, TMO, talk y citas con las fórmulas del HTML', () => {
  const r = R('call'), T = r.total;
  assert.deepEqual([T.n, T.m, T.c, T.si, T.no, T.nc, T.ag], [6, 5, 1, 3, 2, 1, 1]);
  assert.equal(T.contacto, 60, '3 ÷ 5: la que falta por clasificar no cuenta');
  assert.equal(T.tmo, 420 / 6);
  assert.equal(T.talk, 360 / 3);
  assert.deepEqual(r.serie.map((x) => [x.k, x.n, x.contacto]), [[D1, 5, 60], [D2, 1, null]], 'sin clasificadas no hay %, no es 0');
  assert.deepEqual(R('call', F({ meses: [] }), null, true).serie.map((x) => [x.k, x.n]), [['2026-11', 6], ['2026-12', 1]]);
  assert.equal(R('call', F({ meses: ['2026-01'] })), null);
});

test('WhatsApp: contactabilidad, tasa de agenda y TMO sin los chats de 24 h o más', () => {
  const T = R('wpp').total;
  assert.deepEqual([T.n, T.si, T.no, T.ag, T.tn, T.ts, T.tx, T.tmo, T.tasa], [3, 2, 1, 1, 2, 2400, 1, 1200, 50]);
  assert.equal(T.talk, null);
});

test('domingos y festivos se muestran como llegan (decisión del 10/12/2026)', () => {
  const s = { call: [['2026-11-08', 'BUZON', 2, 0, 10], ['2026-12-25', 'BUZON', 3, 0, 10]] };
  assert.equal(S.onSalResumen(s, 'call', F({ meses: [] }), S.onSalCfgInicial(), [], false).total.n, 5);
});

test('«Codificaciones»: clasificar una nueva cambia la contactabilidad; lo guardado dañado vuelve a las listas del HTML', () => {
  const c = S.onSalClasificar(S.onSalCfgInicial(), 'CODIGO_NUEVO', 'si');
  assert.deepEqual([R('call', F(), c).total.nc, R('call', F(), c).total.si], [0, 4]);
  const c2 = S.onSalClasificar(c, 'CODIGO_NUEVO', 'no');
  assert.ok(c2.no.includes('CODIGO_NUEVO') && !c2.si.includes('CODIGO_NUEVO'), 'nunca en las dos');
  for (const malo of [null, '', '{', '{"no":1,"si":[]}', '{"no":[1],"si":[]}']) assert.deepEqual(S.onSalCfgLeer(malo), S.onSalCfgInicial());
  assert.deepEqual(S.onSalCfgLeer(JSON.stringify(c)), c);
  assert.equal(S.onSalCodigos(sal, 'call', F(), S.onSalCfgInicial())[0].cod, 'CODIGO_NUEVO', 'las que faltan, primero');
});

// ── Pantalla ──
const abrir = (d, canal, met) => { Object.assign(_on, { seccion: 'outbound', canal, f: F({ anio: '' }) }); _on.sal = { met: met || null, mes: false }; onIniciar(d); _on.f.meses = ['2026-11']; return onSalidaHtml(); }; // eslint-disable-line no-undef
const metricas = (h) => [...h.matchAll(/data-on-salmet="(\w+)" aria-pressed/g)].map((m) => m[1]);

test('pantalla: las tarjetas de cada canal, cada vista dibuja y no hay filtro de línea', () => {
  globalThis.localStorage = { getItem: () => null, setItem() {} };
  let h = abrir(datos, 'call');
  assert.deepEqual(metricas(h), ['flujo', 'flujo', 'tmo', 'talk', 'ag', 'mot']);
  assert.ok(!h.includes('data-on-linea') && !h.includes('Línea / Canal'));
  h = abrir(datos, 'wpp');
  assert.deepEqual(metricas(h), ['flujo', 'flujo', 'tmo', 'sim', 'ag', 'tasa', 'mot']);
  for (const [canal, l] of [['call', [null, 'tmo', 'talk', 'ag', 'mot']], ['wpp', [null, 'tmo', 'sim', 'ag', 'tasa', 'mot']]]) for (const met of l) {
    h = abrir(Object.assign({}, datos, { salida: Object.assign({}, sal) }), canal, met);
    assert.match(h, /<svg class="on-sv/, canal + ' ' + met);
    assert.ok(!/undefined|NaN|\[object/.test(h), canal + ' ' + met);
    assert.equal(/← Ver flujo de salida/.test(h), !!met);
  }
});

test('pantalla: sin datos de salida hay aviso y no se inventa un 0; lo que llega de los datos va escapado', () => {
  const vacio = abrir(Object.assign({}, datos, { salida: { call: [], wpp: [], tmo: [], sim: { filas: [], chats: [] } } }), 'call');
  assert.match(vacio, /Todavía no hay llamadas de salida/);
  const malo = '<img src=x onerror=alert(1)>';
  const d = Object.assign({}, datos, { salida: { call: [[D1, malo, 3, 0, 30]], wpp: [], tmo: [], sim: null } });
  for (const met of [null, 'mot']) assert.ok(!abrir(d, 'call', met).toLowerCase().includes('<img'), String(met));
  assert.ok(/on-kpi-val">—<\/span><span class="on-kpi-lbl">Contactabilidad/.test(abrir(d, 'call')), 'todo sin clasificar: contactabilidad «—»');
});

test('pantalla: los scripts de salida se cargan antes del tablero y el diseño no trae colores fijos', () => {
  const html = fs.readFileSync(path.join(PUB, 'index.html'), 'utf8'), pos = (f) => html.indexOf('<script src="js/' + f + '"></script>');
  assert.ok(pos('orlant-nuevo-logic.js') !== -1 && pos('orlant-nuevo-logic.js') < pos('orlant-nuevo-salida-logic.js') && pos('orlant-nuevo-salida-logic.js') < pos('orlant-nuevo-salida.js') && pos('orlant-nuevo-salida.js') < pos('orlant-nuevo.js'));
  assert.doesNotMatch(fs.readFileSync(path.join(PUB, 'js', 'orlant-nuevo-salida.js'), 'utf8').replace(/&#\d+;/g, ''), /#[0-9a-fA-F]{6}\b/);
});

test('WhatsApp: el chat cuenta el día en que se abrió, y sale del TMO si estuvo abierto 24 h o más (regla del HTML)', () => {
  const A = '2026-12-03', B = '2026-12-04';
  const api = db.prepare("INSERT INTO tipificaciones (campana, canal, agente, fecha, hora, tipificacion, skill, skillId, tipoInteraccion, archivoNombre, createdAt) VALUES (?, 'WHATSAPP', 'ANA PRUEBA', ?, ?, 'INFORMACION_EPS', ?, ?, ?, 'API Wolkvox chat_1', ?)");
  api.run(C, A, '23:50:00', 'WHATSAPP DE SALIDA', '0', 'outbound_ma', t);
  api.run(C, A, '10:00:00', 'WHATSAPP DE SALIDA', '0', null, t); // sin marca de salida, pero con código de skill 0
  api.run(C, A, '11:00:00', 'WHATSAPP ORLANT 3P', '4034', 'inbound', t);
  OC.cargarChats(db, { campana: C, desde: A, hasta: B, archivoNombre: 'prueba', filas: [
    { cierre: B, agente: 'ANA PRUEBA', ini: seg(B, '00:10'), fin: seg(B, '00:20'), abre: seg(A, '23:50') },
    { cierre: B, agente: 'ANA PRUEBA', ini: seg(B, '15:00'), fin: seg(B, '16:00'), abre: seg(A, '10:00') }, // 30 h abierto, 1 h con el asesor
    { cierre: B, agente: 'ANA PRUEBA', ini: seg(B, '11:00'), fin: seg(B, '12:00'), abre: seg(A, '11:00') }, // de entrada, 25 h abierto
  ] });
  const d = ON.datos(db, ADMIN, C);
  assert.deepEqual(d.salida.tmo.filter((r) => r[0] >= A), [[A, 1, 600, 1]]);
  assert.deepEqual(d.salida.sim.filas.filter((r) => r[0] >= A), [[B, 'ANA PRUEBA', 600, 600, 1]], 'el tramo sigue en las horas en que estuvo abierto');
  assert.deepEqual(d.tmw.filter((r) => r[1] >= A).map((r) => r.slice(1)), [[A, 0, 0, 1]], 'Inbound, con la misma regla');
});
