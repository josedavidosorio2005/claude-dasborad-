// orlant-nuevo-sta-11dic.test.js — sección «STA» del ORLANT nuevo. Nació el 11/12/2026 con la app de Gestión STA dentro del
// tablero; el 21/12/2026 (pedido de Edwin: «choca» con el resto) pasó al diseño del tablero, y al tocar una codificación se
// abren sus servicios con su cantidad. Mismos datos, permisos y cifras: GET /orlant/sta/estado?vista=cliente, y solo aparece
// si /orlant/sta/hay dice que hay casos (sin permiso, 403: no se ve; los permisos los prueba fase118-matriz-acceso).
'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const PUB = path.join(__dirname, '..', '..', 'public');
const leer = (...p) => fs.readFileSync(path.join(PUB, ...p), 'utf8');
const JS = leer('js', 'orlant-nuevo.js');
const STA = leer('js', 'orlant-nuevo-sta.js');
const T = require('../../public/js/orlant-nuevo-sta-logic.js');

// Las piezas del tablero en una ventana mínima (como en la página).
function ventana(pedir) {
  const w = { console, setTimeout, module: undefined, document: { getElementById: () => null, querySelector: () => null, activeElement: null }, apiRequest: pedir || (() => new Promise(() => {})) };
  w.window = w;
  vm.createContext(w);
  for (const f of ['orlant-dias-habiles.js', 'orlant-nuevo-logic.js', 'orlant-nuevo-svg.js', 'orlant-nuevo-sta-logic.js', 'orlant-nuevo-sta.js', 'orlant-nuevo.js']) vm.runInContext(leer('js', f), w);
  return w;
}
const caso = (x) => Object.assign({ _agente: null, _estado: 'pendiente', _tipi: '', _fg: '', _citas: 0, Entidad: 'EPS A', Servicio: 'AUDIFONOS', Estado: 'En proceso', 'Descripcion Cups': 'CONSULTA' }, x);
const ges = (tipi, serv, fg, extra) => caso(Object.assign({ _estado: 'gestionado', _agente: 7, _tipi: tipi, Servicio: serv, _fg: fg + ' 09:00' }, extra));
const RESP = {
  vista: 'cliente', ahora: '2026-12-21 10:00', festivos: ['2026-12-08', '2026-12-25'], agentes: [{ id: 7, nombre: 'Asesora Uno' }, { id: 8, nombre: 'Asesora Dos' }],
  config: { tipis: ['Agendado', 'Sin agenda'], efectivas: ['Agendado'] },
  casos: [
    ges('Sin agenda', 'AUDIFONOS', '2026-12-01'), ges('Sin agenda', 'AUDIFONOS', '2026-12-02'), ges('Sin agenda', 'EXAMENES  ESPECIALES', '2026-12-02', { _agente: 8 }),
    ges('Agendado', 'AUDIFONOS', '2026-12-02', { _citas: 3 }), ges('Agendado', '', '2026-11-30', { _citas: 0, Entidad: 'EPS B' }),
    caso({ _agente: 8 }), caso({ _prev: [{ cuenta: true, agente: 7, tipi: 'Sin agenda', fg: '2026-12-03 08:00', citas: 0 }, { agente: 7, tipi: 'No cuenta', fg: '2026-12-03 08:00' }] }), caso({ _estado: 'fuera', Estado: 'Cerrado' }),
  ],
};
const DIC = { ag: '', ent: '', serv: '', desde: '2026-12-01', hasta: '2026-12-31' };

test('la entrada de la STA va después de Calidad (y antes de Equidad) y solo se muestra cuando el servidor dijo que puede verla', () => {
  const w = ventana();
  const keys = (hay) => { w.hay = hay; return vm.runInContext('onSeccionesVisibles(hay).map(function (x) { return x.key; }).join(",")', w); };
  assert.equal(keys(true), 'inbound,servicio,outbound,agendas,calidad,proactivas');
  assert.equal(keys(false), 'inbound,servicio,outbound,agendas,calidad', 'sin casos o con 403');
  assert.equal(keys(null), 'inbound,servicio,outbound,agendas,calidad', 'mientras no responde');
  assert.match(JS, /_on\.sta\.hay = staHay; _onTrasHay\('sta'\);/); // si estaba abierta y ya no hay, vuelve a Tráfico Inbound (orlant-nuevo-cache-15dic)
});

test('usa las rutas de STA de siempre (vista cliente, solo lectura) y no toca Gestión STA', () => {
  assert.match(JS, /apiRequest\('GET', '\/orlant\/sta\/hay'\)/);
  // 22/12/2026: «Ver gestiones» se pide aparte. Es un POST que solo lee, para no dejar en la dirección lo que se busca (orlant-sta-detalle-22dic).
  // 23/12/2026: lo único que escribe es el interruptor del cliente, del administrador completo (ver-gestiones-cliente-23dic).
  assert.deepEqual([...STA.matchAll(/apiRequest\('(\w+)', '([^']*)'/g)].map((m) => m[1] + ' ' + m[2]), ['GET /orlant/sta/estado?vista=cliente', 'POST /orlant/sta/casos-codificacion', 'PUT /orlant/sta/ver-gestiones-cliente']);
  assert.equal((STA.match(/apiRequest\(/g) || []).length, 3, 'ninguno más');
  assert.ok(!/staMontarCliente|STAapp/.test(JS + STA.replace(/^\/\/.*$/gm, '')), 'ya no monta la app de Edwin dentro del tablero');
  assert.match(leer('js', 'orlant-sta.js'), /var app = staCrearApp\(root, _staApi\('cliente'\)/, 'la pestaña del ORLANT de siempre sigue igual');
  const idx = leer('index.html'), pos = (f) => idx.indexOf('js/' + f + '"');
  assert.ok(pos('orlant-dias-habiles.js') > 0 && pos('orlant-dias-habiles.js') < pos('orlant-nuevo-sta-logic.js') && pos('orlant-nuevo-sta-logic.js') < pos('orlant-nuevo-sta.js') && pos('orlant-nuevo-sta.js') < pos('orlant-nuevo.js'));
  assert.doesNotMatch(STA, /#[0-9a-fA-F]{6}\b/, 'solo colores de la paleta');
});

test('cifras: gestiones (con las del histórico que cuentan), citas, efectividad, pendientes y sin asignar', () => {
  const S = T.onStaPreparar(RESP);
  assert.deepEqual(T.onStaMeses(S), ['2026-12', '2026-11']);
  const r = T.onStaResumen(S, DIC);
  assert.deepEqual([r.gestiones, r.citas, r.efectividad, r.pendientes, r.sinAsignar], [5, 3, 60, 1, 1]);
  assert.equal(T.onStaResumen(S, Object.assign({}, DIC, { ag: '7' })).gestiones, 4);
  assert.equal(T.onStaResumen(S, Object.assign({}, DIC, { ag: '7' })).pendientes, 0);
  assert.equal(T.onStaResumen(S, Object.assign({}, DIC, { serv: 'EXAMENES ESPECIALES' })).gestiones, 1);
  assert.equal(T.onStaResumen(S, Object.assign({}, DIC, { ent: 'NINGUNA' })).efectividad, null, 'sin gestiones no hay porcentaje');
});

test('codificación: todas, de mayor a menor, y cada una con sus servicios; las partes suman el total', () => {
  const C = T.onStaCodificacion(T.onStaPreparar(RESP), DIC);
  assert.equal(C.total, 5);
  assert.deepEqual(C.filas.map((x) => [x.nombre, x.n]), [['Sin agenda', 4], ['Agendado', 1]]);
  assert.deepEqual(C.filas[0].servicios.map((x) => [x.nombre, x.n]), [['AUDIFONOS', 3], ['EXAMENES ESPECIALES', 1]]);
  for (const x of C.filas) assert.equal(x.servicios.reduce((t, s) => t + s.n, 0), x.n);
  const nov = T.onStaCodificacion(T.onStaPreparar(RESP), Object.assign({}, DIC, { desde: '2026-11-01', hasta: '2026-11-30' }));
  assert.deepEqual(nov.filas[0].servicios.map((x) => x.nombre), ['(vacío)']);
});

test('por día salen todos los días hábiles hasta hoy (también en 0); por mes, uno por mes; agendas = el mayor entre casos y citas', () => {
  const S = T.onStaPreparar(RESP);
  const d = T.onStaSerie(S, DIC, false);
  // 22/12/2026 (Edwin y Jairo): solo de lunes a viernes y sin el festivo del 8. Lo demás no cambia: ninguno falta y se corta en hoy.
  assert.deepEqual(d.map((x) => Number(x.k.slice(8))), [1, 2, 3, 4, 7, 9, 10, 11, 14, 15, 16, 17, 18, 21]);
  assert.deepEqual(d.map((x) => x.n), [1, 3, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
  assert.equal(d[3].pct, null, 'un día sin gestiones no inventa un porcentaje');
  assert.deepEqual(T.onStaSerie(S, { ag: '', ent: '', serv: '', desde: '', hasta: '' }, true).map((x) => [x.k, x.n]), [['2026-11', 1], ['2026-12', 5]]);
  assert.deepEqual(T.onStaPor(S, DIC, 'serv', true), [{ nombre: 'AUDIFONOS', n: 3 }]);
  assert.deepEqual(T.onStaAsesores(S, DIC).map((x) => [x.nombre, x.gestiones, x.n, x.pct]), [['Asesora Uno', 4, 3, 75], ['Asesora Dos', 1, 0, 0]]);
  assert.deepEqual(T.onStaComposicion(S, DIC, 'est').map((x) => [x.nombre, x.partes]), [['En proceso', [4 + 1, 1, 1, 0]], ['Cerrado', [0, 0, 0, 1]]]);
  assert.deepEqual(T.onStaRangoMes('2028-02'), ['2028-02-01', '2028-02-29']);
});

test('pantalla: carga, pinta y al tocar una codificación se abren sus servicios; al tocarla otra vez se cierra', async () => {
  let pedidos = 0;
  const w = ventana((m, r) => { pedidos++; assert.equal(m + ' ' + r, 'GET /orlant/sta/estado?vista=cliente'); return Promise.resolve(RESP); });
  vm.runInContext("_on.abierto = false; _on.seccion = 'proactivas'; var html1 = onStaHtml(); onStaHtml();", w);
  assert.match(w.html1, /role="status"/);
  await new Promise((r) => setImmediate(r));
  assert.equal(pedidos, 1, 'un solo pedido');
  const html = () => vm.runInContext('onStaHtml()', w);
  assert.match(html(), /data-on-stacod="Sin agenda"[^>]*aria-expanded="false"/);
  assert.doesNotMatch(html(), /por servicio · /);
  vm.runInContext("onRender = function () {}; onStaClic({ onStacod: 'Sin agenda' })", w);
  assert.match(html(), /data-on-stacod="Sin agenda"[^>]*aria-expanded="true"/);
  assert.match(html(), /Sin agenda por servicio · 4 gestiones[\s\S]*AUDIFONOS[\s\S]*EXAMENES ESPECIALES/);
  vm.runInContext("onStaClic({ onStacod: 'Sin agenda' })", w);
  assert.doesNotMatch(html(), /por servicio · /);
  vm.runInContext("onStaCambio({ id: 'on-sta-mes', value: '2026-11' })", w);
  assert.deepEqual([w._on.sta.f.desde, w._on.sta.f.hasta], ['2026-11-01', '2026-11-30']);
  vm.runInContext("onStaClic({ onAccion: 'sta-limpiar' })", w);
  assert.equal(w._on.sta.f.desde, '2026-12-01');
});

test('los textos de la base salen escapados y un error ofrece intentar de nuevo', async () => {
  const malo = '<img src=x onerror=alert(1)>';
  const w = ventana(() => Promise.resolve(Object.assign({}, RESP, { casos: [ges(malo, malo, '2026-12-01', { Entidad: malo, Estado: malo, 'Descripcion Cups': malo })], agentes: [{ id: 7, nombre: malo }] })));
  vm.runInContext("_on.seccion = 'proactivas'; onStaHtml();", w);
  await new Promise((r) => setImmediate(r));
  w.malo = malo;
  assert.ok(!vm.runInContext('_on.sta.cod = malo; onStaHtml()', w).includes('<img'));
  const e = ventana(() => Promise.reject(new Error('sin red')));
  vm.runInContext("_on.seccion = 'proactivas'; onStaHtml();", e);
  await new Promise((r) => setImmediate(r));
  assert.match(vm.runInContext('onStaHtml()', e), /role="alert"><p>No se pudo leer la base STA: sin red<\/p><button[^>]*data-on-accion="sta-reintentar"/);
});
