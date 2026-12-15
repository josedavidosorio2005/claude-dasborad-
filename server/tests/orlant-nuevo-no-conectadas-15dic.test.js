// orlant-nuevo-no-conectadas-15dic.test.js — «No conectadas» del ORLANT nuevo (HTML de Edwin del 15/12/2026): el resultado y
// los segundos de timbre del reporte, guardados solo en ORLANT, y el tiempo invertido. Datos SIEMPRE inventados.
'use strict';
const { test, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { app, db, request, tokenFor, MASTER_PASSWORD, cleanup } = require('./helpers');
const ON = require('../orlant-nuevo');
const { cargarLlamadasNoConectadas } = require('../llamadas-salida');
const CV = require('../cargas-versiones');
const LS = require('../../public/js/llamadas-salida-logic.js');
const PUB = path.join(__dirname, '..', '..', 'public');
for (const f of ['orlant-nuevo-logic.js', 'orlant-nuevo-svg.js', 'orlant-nuevo-salida-logic.js', 'orlant-nuevo-salida.js', 'orlant-nuevo.js']) vm.runInThisContext(fs.readFileSync(path.join(PUB, 'js', f), 'utf8'), { filename: f });
const S = require('../../public/js/orlant-nuevo-salida-logic.js');
globalThis.localStorage = { getItem: () => null, setItem() {} };

after(cleanup);
const C = 'ORLANT', TEL = '3001234567', t = new Date().toISOString(), D0 = '2026-11-02', D1 = '2026-11-03', D2 = '2026-11-04';
const H = ['AGENT_NAME', 'DATE', 'DESTINY', 'TELEPHONE', 'RING_TIME', 'RESULT'];
const fila = (a, d, res, ring) => [a, d + ' 09:00:00', 'X', TEL, ring, res];
const F = (x) => Object.assign({ lineas: [], anio: '2026', meses: ['2026-11'], dia: '', desde: '', hasta: '' }, x || {});

test('lector: resultado y segundos de timbre; lo que no se entiende queda sin dato, nunca en 0; el teléfono no sale', () => {
  const r = LS.llamadasNoConectadasParseFilas([H, fila('Ana', D1, 'cancel', 12), fila('Ana', D1, '', ''), fila('Ana', D1, 'BUSY', '0:01:05'), fila('Ana', D1, 'NOANSWER', 'abc'), fila('Ana', D1, 'CANCEL', 0)]);
  assert.deepEqual(r.filas, [[D1, 'Ana', 'CANCEL', 12], [D1, 'Ana', null, null], [D1, 'Ana', 'BUSY', 65], [D1, 'Ana', 'NOANSWER', null], [D1, 'Ana', 'CANCEL', 0]]);
  assert.ok(!JSON.stringify(r).includes(TEL));
});

test('se guarda solo en ORLANT: MOBILIZE sigue con fecha y asesor; la ruta acepta las filas de 2 y de 4 campos', async () => {
  const admin = await tokenFor('admin', MASTER_PASSWORD), enviar = (campana, filas) => request(app).post('/api/calidad/llamadas-no-conectadas/carga').set('Authorization', 'Bearer ' + admin).send({ campana, filas });
  assert.equal((await enviar('MOBILIZE', [['2025-09-02', 'Ana', 'CANCEL', 12]])).status, 201);
  assert.equal((await enviar('MOBILIZE', [['2025-10-02', 'Ana']])).status, 201);
  assert.deepEqual(db.prepare("SELECT resultado, timbreSeg FROM llamadas_no_conectadas WHERE campana = 'MOBILIZE'").all(), [{ resultado: null, timbreSeg: null }, { resultado: null, timbreSeg: null }]);
  assert.equal((await enviar('MOBILIZE', [['2025-09-02', 'Ana', 'CANCEL', -1]])).status, 400);
});

// 2/11: guardadas antes del 15/12 (sin detalle). 3 y 4/11: con detalle.
for (let i = 0; i < 2; i++) db.prepare("INSERT INTO llamadas_no_conectadas (campana, fecha, agente, createdAt) VALUES (?, ?, 'BETO PRUEBA', ?)").run(C, D0, t);
cargarLlamadasNoConectadas(db, { campana: C, archivoNombre: 'prueba', cargadoPorNombre: 'prueba', desde: D1, hasta: D2, filas: [
  [D1, 'ANA PRUEBA', 'CANCEL', 10], [D1, 'ANA PRUEBA', 'CANCEL', 45], [D1, 'BETO PRUEBA', 'NOANSWER', 60], [D2, 'ANA PRUEBA', 'CANCEL', 75], [D2, 'ANA PRUEBA', 'RARO<b>', null]] });
const TP = db.prepare("INSERT INTO tipificaciones (campana, canal, agente, fecha, hora, tipificacion, skill, skillId, tipoInteraccion, duracionSeg, createdAt) VALUES ('ORLANT', 'LLAMADAS', 'ANA PRUEBA', ?, '08:00:00', 'BUZON', 'LLAMADAS DE SALIDA', ?, 'outbound_ma', 10, ?)");
for (let i = 0; i < 9; i++) TP.run(D1, '-', t);
TP.run(D1, '4070', t); // campaña: no es marcación manual
const sal = ON.datos(db, { rol: 'ADMIN' }, C).salida;

test('tiempo invertido, promedio, por resultado, por asesor y tramos de las canceladas', () => {
  const N = S.onSalNc(sal, F(), false), T = N.total;
  assert.deepEqual([T.n, T.seg, T.nt, T.prom], [7, 190, 4, 47.5], 'el promedio es solo de las que tienen timbre');
  assert.deepEqual(N.porRes.map((x) => [x.k, x.n, x.seg]), [['CANCEL', 3, 130], ['NOANSWER', 1, 60], ['RARO<b>', 1, 0], ['', 2, 0]]);
  assert.deepEqual(N.serie.map((x) => [x.k, x.n, x.prom]), [[D0, 2, null], [D1, 3, 115 / 3], [D2, 2, 75]]);
  assert.deepEqual(N.porAsesor.map((x) => [x.k, x.n, x.seg]), [['ANA PRUEBA', 4, 130], ['BETO PRUEBA', 3, 60]]);
  assert.deepEqual(N.tramos, [0, 0, 1, 0, 0, 0, 0, 1, 0, 1]);
  assert.deepEqual(N.manual, { pct: 25, dias: 1, desde: D1, hasta: D1 }, '3 ÷ (9 + 3), solo el día con las dos bases');
  assert.equal(S.onSalNc(sal, F({ meses: ['2026-10'] }), false), null);
});

test('no suman en «Llamadas realizadas»', () => {
  assert.equal(S.onSalResumen(sal, 'call', F(), S.onSalCfgInicial(), [], false).total.n, 10);
});

test('«Deshacer» devuelve el resultado y el timbre', () => {
  cargarLlamadasNoConectadas(db, { campana: C, archivoNombre: 'otra', cargadoPorNombre: 'prueba', desde: D1, hasta: D2, filas: [[D1, 'ANA PRUEBA', 'BUSY', 3]] });
  const v = db.prepare("SELECT id FROM cargas_versiones WHERE tabla = 'llamadas_no_conectadas' AND campana = 'ORLANT' ORDER BY id DESC").get();
  CV.deshacer(db, v.id, { actorNombre: 'prueba' });
  assert.deepEqual(ON.datos(db, { rol: 'ADMIN' }, C).salida.nc, sal.nc);
});

/* eslint-disable no-undef */
const preparar = (seccion, met) => { const d = ON.datos(db, { rol: 'ADMIN' }, C); Object.assign(_on, { seccion, canal: 'call', metrica: seccion === 'inbound' ? met : null, f: F({ anio: '' }) }); _on.sal = { met: seccion === 'outbound' ? met : null, mes: false }; onIniciar(d); _on.f.anio = '2026'; _on.f.meses = ['2026-11']; return d; };
test('pantalla: la tarjeta sale en Outbound y en Inbound › Llamadas, con el tiempo invertido, y abre la misma vista', () => {
  preparar('outbound', 'nc');
  const h = onSalidaHtml();
  assert.match(h, /data-on-salmet="nc" aria-pressed="true"/);
  assert.match(h, /Tiempo invertido: 3:10 min/);
  assert.equal((h.match(/<svg class="on-sv/g) || []).length, 1);
  assert.ok(!h.includes('RARO<b>') && !/undefined|NaN/.test(h));
  assert.match(h, /con dato en 4 de 7/);
  preparar('inbound', null);
  const k = onNcKpiInbound();
  assert.deepEqual([k[0].k, k[0].v, k[0].n], ['nc', '7', 'No conectadas']);
  assert.ok(onNcVista().cuerpo.includes('Tiempo invertido (timbre)'));
});

test('pantalla: sin ninguna no conectada guardada no hay tarjeta en Inbound; un mes sin ellas dice «—», no 0', () => {
  const d = preparar('inbound', null);
  _on.f.meses = ['2026-12'];
  assert.deepEqual([onNcKpiInbound()[0].v, onNcKpiInbound()[0].na], ['—', true]);
  _on.datos = Object.assign({}, d, { salida: Object.assign({}, d.salida, { nc: { a: [], r: [], t: [] } }) });
  assert.deepEqual(onNcKpiInbound(), []);
});

test('días sin cargar: 30 llamadas manuales o más y ninguna no conectada se avisa; con menos no, y nunca se inventa', () => {
  const man = (d, n) => [d, '-', n, 0, 0], con = (call) => Object.assign({}, sal, { call });
  const N = S.onSalNc(con([man(D1, 9), man('2026-11-05', 20), man('2026-11-05', 10), man('2026-11-06', 29), man('2026-12-01', 99)]), F(), false);
  assert.deepEqual(N.faltan, ['2026-11-05'], 'suma las tipificaciones del día y respeta el filtro');
  assert.equal(N.total.n, 7, 'la cifra no cambia');
  assert.deepEqual(S.onSalNc(sal, F(), false).faltan, []);
  const d = preparar('outbound', 'nc');
  assert.ok(!/ncompleto|incompleta/.test(onSalidaHtml()));
  _on.datos = Object.assign({}, d, { salida: con([man(D1, 9), man('2026-11-05', 30), man('2026-11-06', 40)]) });
  const h = onSalidaHtml();
  assert.match(h, /Incompleto: faltan 2 días/);
  assert.match(h, /Cifra incompleta: faltan 2 días por cargar entre el /);
});

test('«canceladas» se mide sobre las que tienen resultado, y el tiempo invertido dice si es parcial', () => {
  preparar('outbound', null);
  assert.match(onSalidaHtml(), /Tiempo invertido: 3:10 min \(en 4 de 7\) · 60,0 % canceladas/, '3 de 5 con resultado, no 3 de 7');
});

test('un mes con solo no conectadas lo dice y no deja pegada esa vista al volver a otro mes', () => {
  const d = preparar('outbound', null);
  _on.datos = Object.assign({}, d, { salida: Object.assign({}, d.salida, { call: [] }) });
  assert.match(onSalidaHtml(), /No hay CDR de llamadas de salida para estos filtros; solo se muestran las no conectadas/);
  assert.equal(_on.sal.met, null);
});

test('al cambiar de canal, un día que ese canal no tiene se quita del filtro', () => {
  const d = preparar('outbound', null);
  _on.datos = Object.assign({}, d, { salida: Object.assign({}, d.salida, { wpp: [['2026-11-04', '-', 2]] }) });
  _on.f = F({ dia: D1 });
  onCambiarCanal('wpp', true);
  assert.equal(_on.f.dia, '');
  _on.f.dia = '2026-11-04';
  onCambiarCanal('call', true);
  assert.equal(_on.f.dia, '2026-11-04', 'ese día sí tiene no conectadas: se queda');
});
