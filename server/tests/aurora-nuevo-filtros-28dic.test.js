// aurora-nuevo-filtros-28dic.test.js — Revisión de los filtros de Clínica Aurora en el tablero nuevo (28/12/2026). Datos INVENTADOS, de dos años.
//  · Manda lo último que se elige: una fecha de otro mes o de otro año abre esos filtros en vez de dejar el tablero sin datos.
//  · Con datos de varios años, «Año» trae «Todos», y las sumas de los dos canales cuadran con la base.
//  · Salida por mes: con varios meses elegidos, las gráficas, la tabla y el Excel traen solo esos.
//  · Las metas se piden al abrir. Una fecha escrita con el teclado no se borra a medias. «Ver datos» de una lista recortada trae todas las filas.
// Lo de las fechas vale también en ORLANT, MOBILIZE, Infondo y Bivett (fechas-tableros-nuevos-28dic.test.js); las metas al abrir y la salida por mes son solo
// de Aurora, y Hospital La María sigue igual (está en pausa): se comprueba aquí mismo.
'use strict';
const { test, before } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { db } = require('./helpers');
const { pagina } = require('./dom-minimo');
const ONS = require('../orlant-nuevo');

const AUR = 'CLINICA AURORA', LE = 'LINEA DE ENTRADA', WA = 'WHATSAPP', CONF = 'CONFIRMACIONES WHATSAPP';
const leer = (f) => fs.readFileSync(path.join(__dirname, '..', '..', 'public', 'js', f), 'utf8');
const PAGINA = ['esc.js', 'mes-nombre-logic.js', 'fecha-limites-logic.js', 'trafico-logic.js', 'trafico-whatsapp-logic.js', 'whatsapp-tiempos-logic.js', 'mes-global-logic.js', 'graficas-lineas-logic.js', 'orlant-dias-habiles.js',
  'orlant-nuevo-logic.js', 'orlant-nuevo-svg.js', 'orlant-nuevo-salida-logic.js', 'orlant-nuevo-salida.js', 'orlant-nuevo-sta-logic.js', 'orlant-nuevo-sta.js', 'orlant-nuevo-siempre.js', 'kpi-tarjeta-logic.js', 'orlant-nuevo-comun.js', 'orlant-nuevo.js'];
const plano = (x) => JSON.parse(JSON.stringify(x)), num = (t) => Number(String(t).replace(/\./g, ''));
// [día, línea o cola, recibidas, contestadas, abandonadas]
const LLAM = [['2025-11-10', 40, 30, 10], ['2025-12-15', 70, 61, 9], ['2025-12-31', 11, 11, 0], ['2026-09-10', 120, 100, 20], ['2026-10-05', 88, 80, 8], ['2026-11-20', 65, 60, 5], ['2026-12-01', 33, 30, 3], ['2026-12-10', 52, 41, 11], ['2026-12-22', 18, 18, 0]];
const CHATS = [['2025-12-15', WA, 90, 71, 19], ['2025-12-31', CONF, 8, 8, 0], ['2026-10-05', WA, 140, 122, 18], ['2026-11-20', WA, 77, 70, 7], ['2026-12-10', WA, 61, 50, 11], ['2026-12-10', CONF, 14, 14, 0]];
const SALIDA = [['2025-12', 80, 187], ['2026-09', 73, 174], ['2026-10', 78, 183], ['2026-11', 71, 166], ['2026-12', 68, 157]];

before(() => {
  const L = db.prepare("INSERT INTO calidad_nivel_servicio_diario (campana, fecha, skillName, totalLlamadas, contestadas, llamadasAbandonadas, serviceLevel20secPct, asaSegundos, ataSegundos, ahtSegundos, archivoNombre, cargadoPorNombre, createdAt) VALUES (?,?,?,?,?,?,80,10,20,200,'prueba','prueba','2026-12-28')");
  for (const x of LLAM) L.run(AUR, x[0], LE, x[1], x[2], x[3]);
  const W = db.prepare("INSERT INTO trafico_whatsapp (campana, colaWhatsapp, fechaInicio, fechaFin, totalWhatsapp, contestados, abandonados, serviceLevel20secPct, asaSegundos, ataSegundos, ahtSegundos, createdAt) VALUES (?,?,?,?,?,?,?,50,60,70,null,'2026-12-28')");
  for (const x of CHATS) W.run(AUR, x[1], x[0], x[0], x[2], x[3], x[4]);
  const S = db.prepare("INSERT INTO salida_mensual (campana, mes, llamadas3p, llamadasGeneral, wpp3p, wppGeneral, createdAt) VALUES (?,?,?,0,?,0,'2026-12-28')");
  for (const x of SALIDA) S.run(AUR, x[0], x[1], x[2]);
});

// La página, sin navegador: la lógica y las pantallas de verdad, con lo que entrega el servidor. `cambiar(id, valor)` es lo que hace la persona.
function abrir({ campana = AUR, seccion = 'inbound', canal = 'call', extra = {} } = {}) {
  const oyentes = [], esperas = [];
  const w = Object.assign({ console, module: undefined, innerWidth: 1440, addEventListener() {}, clearTimeout: (i) => { if (esperas[i - 1]) esperas[i - 1] = null; }, setTimeout: (f, ms) => esperas.push({ f, ms }),
    document: { activeElement: null, querySelector: () => null, getElementById: () => null }, Event: class { constructor(t) { this.type = t; } } }, extra);
  w.window = w; vm.createContext(w);
  for (const f of PAGINA) vm.runInContext(leer(f), w, { filename: f });
  let pintadas = 0; w.onRender = () => { pintadas++; };
  w._onEventos({ dataset: {}, contains: () => true, addEventListener: (t, f, c) => oyentes.push({ t, f, c: c === true }) });
  w.onUsarCampana(campana); w._on.seccion = seccion; w._on.canal = canal; w.onIniciar(JSON.parse(ONS.datosTexto(db, campana)));
  // Como en el navegador: primero los de captura; si uno detiene el evento, los demás no lo ven.
  const lanzar = (tipo, target) => { let sigue = true; const ev = { type: tipo, target, stopPropagation: () => { sigue = false; } }; for (const c of [true, false]) for (const o of oyentes) if (o.t === tipo && o.c === c && sigue) o.f(ev); };
  const P = { w, on: w._on, lanzar, pintadas: () => pintadas, esperas,
    f: () => { const { lineas, ...x } = plano(w._on.f); return x; },
    cambiar: (id, value) => lanzar('change', { id, value, type: /desde|hasta/.test(id) ? 'date' : 'select-one', dataset: {}, isConnected: true }),
    mes: (m, checked = true) => lanzar('change', { dataset: { onMes: m }, checked, type: 'checkbox' }),
    suma: () => { const A = w.onAgregar(w.onFiltrarFlujo(w._onFilas(), w._on.f), w._on.canal); return [A.i, A.a, A.b]; },
    correr: () => { for (let i = 0; i < esperas.length; i++) if (esperas[i]) { const x = esperas[i]; esperas[i] = null; x.f(); } } };
  return P;
}
const total = (filas, cual) => filas.filter(cual).reduce((t, x) => { const n = x.length - 3; return [t[0] + x[n], t[1] + x[n + 1], t[2] + x[n + 2]]; }, [0, 0, 0]);

test('manda lo último: una fecha de otro mes abre el filtro de meses, y el rango cuadra con la base', () => {
  const P = abrir();
  assert.deepEqual(P.f(), { anio: '2026', meses: ['2026-12'], dia: '', desde: '', hasta: '' }, 'abre en el último mes');
  P.cambiar('on-desde', '2026-12-05');
  assert.deepEqual(P.f().meses, ['2026-12'], 'dentro del mes elegido, el mes sigue');
  assert.deepEqual(P.suma(), total(LLAM, (x) => x[0] >= '2026-12-05'));
  P.cambiar('on-desde', '2026-09-10');
  assert.deepEqual(P.f(), { anio: '2026', meses: [], dia: '', desde: '2026-09-10', hasta: '' });
  P.cambiar('on-hasta', '2026-11-20');
  assert.deepEqual(P.suma(), total(LLAM, (x) => x[0] >= '2026-09-10' && x[0] <= '2026-11-20'));
  assert.equal(P.w._onPeriodoTxt(), 'Desde 10/09/2026 hasta 20/11/2026');
});

test('un mes o un día quitan el rango; quitar una fecha no cambia lo demás; y una fecha al revés quita la otra', () => {
  const P = abrir();
  P.cambiar('on-desde', '2026-09-10'); P.cambiar('on-hasta', '2026-10-05'); P.mes('2026-12');
  assert.deepEqual(P.f(), { anio: '2026', meses: ['2026-12'], dia: '', desde: '', hasta: '' }, 'el mes elegido se ve completo');
  P.cambiar('on-hasta', '2026-12-10'); P.cambiar('on-dia', '2026-12-22');
  assert.deepEqual(P.f(), { anio: '2026', meses: ['2026-12'], dia: '2026-12-22', desde: '', hasta: '' });
  assert.deepEqual(P.suma(), [18, 18, 0]);
  P.cambiar('on-desde', '2026-12-01'); assert.equal(P.f().dia, '', 'la fecha quita el día');
  P.cambiar('on-hasta', '2026-11-20');
  assert.deepEqual(P.f(), { anio: '2026', meses: [], dia: '', desde: '', hasta: '2026-11-20' }, 'Hasta antes que Desde: queda la última');
  P.cambiar('on-desde', '2026-11-01'); P.cambiar('on-hasta', '');
  assert.deepEqual(P.f(), { anio: '2026', meses: [], dia: '', desde: '2026-11-01', hasta: '' });
});

test('dos años: «Todos» en Año, un rango que cruza diciembre y enero, y las sumas de los dos canales', () => {
  for (const [canal, filas] of [['call', LLAM], ['wpp', CHATS]]) {
    const P = abrir({ canal });
    assert.deepEqual([...P.w.onFiltrosHtml().matchAll(/<option value="([^"]+)"[^>]*>([^<]+)<\/option>/g)].slice(0, 3).map((m) => m.slice(1).join(' ')), ['2026 2026', '2025 2025', 'todos Todos'], canal);
    P.cambiar('on-desde', '2025-12-31');
    assert.deepEqual([P.f().anio, P.f().meses], ['todos', []], canal + ': la fecha de otro año abre el año');
    assert.deepEqual(P.suma(), total(filas, (x) => x[0] >= '2025-12-31'), canal);
    P.cambiar('on-anio', 'todos');
    assert.deepEqual(P.f(), { anio: 'todos', meses: [], dia: '', desde: '', hasta: '' }, 'elegir el año empieza de cero');
    assert.deepEqual(P.suma(), total(filas, () => true), canal + ': los dos años juntos');
    assert.equal(P.w._onPeriodoTxt(), 'Todo el periodo');
    P.mes('2025-12'); P.mes('2026-10');
    assert.deepEqual(P.suma(), total(filas, (x) => /^(2025-12|2026-10)/.test(x[0])), canal + ': meses de años distintos');
    P.cambiar('on-anio', '2025'); assert.deepEqual(P.f().meses, ['2025-12']);
    assert.deepEqual(P.suma(), total(filas, (x) => x[0].startsWith('2025-12')), canal);
  }
});

test('el calendario deja elegir cualquier día con datos, no solo los del mes elegido', () => {
  const caja = (P) => /id="on-desde"[^>]*min="([^"]*)" max="([^"]*)"/.exec(P.w.onFiltrosHtml()).slice(1);
  assert.deepEqual(caja(abrir()), ['2025-11-10', '2026-12-22']);
});

test('sin datos de dos años no hay «Todos»; y al pasar a un canal de un solo año, se queda con ese', () => {
  const P = abrir(), d = plano(P.on.datos);
  P.cambiar('on-anio', 'todos'); d.wpp = d.wpp.filter((r) => r.d > '2026'); d.wrg = [];
  P.w.onIniciar(d); assert.equal(P.f().anio, 'todos', 'las llamadas siguen con los dos años');
  P.on.lineasPor = {}; P.w.onCambiarCanal('wpp');
  assert.equal(P.f().anio, '2026'); assert.deepEqual(P.suma(), total(CHATS, (x) => x[0] > '2026'));
  assert.doesNotMatch(P.w.onFiltrosHtml(), />Todos<\/option>[^<]*<\/select><\/label>.*on-dia/s);
  assert.ok(!/value="todos"/.test(P.w.onFiltrosHtml()));
});

test('salida por mes: con varios meses, las gráficas, la tabla y el Excel traen solo esos; con uno, el año y ese resaltado', () => {
  const P = abrir({ seccion: 'outbound' }), w = P.w, hojas = () => plano(w.OC_HOJAS.outbound()).map((h) => h.filas.map((f) => f.Total)), cifras = (h) => [...h.matchAll(/on-kpi-val">([^<]*)</g)].map((m) => num(m[1]));
  const de = (ms) => [1, 2].map((i) => SALIDA.filter((x) => ms.includes(x[0])).map((x) => x[i])), suma = (l) => l.map((x) => x.reduce((a, b) => a + b, 0)), A26 = SALIDA.map((x) => x[0]).filter((m) => m > '2026');
  let h = w.onSalMesHtml();
  assert.deepEqual(hojas(), de(A26)); assert.deepEqual(cifras(h), [68, 157]); assert.match(h, /Meses de 2026 · Diciembre 2026 resaltado/); assert.equal(w.onSalMesesTxt(), 'Meses de 2026');
  P.mes('2026-09'); P.mes('2026-10');
  const tres = ['2026-09', '2026-10', '2026-12']; h = w.onSalMesHtml();
  assert.deepEqual(hojas(), de(tres)); assert.deepEqual(cifras(h), suma(de(tres)));
  assert.doesNotMatch(h.slice(h.indexOf('on-chart-card')), /Noviembre 2026<|Meses de 2026/); assert.equal(w.onSalMesesTxt(), 'Septiembre 2026, Octubre 2026, Diciembre 2026');
  P.cambiar('on-anio', 'todos');
  assert.deepEqual(hojas(), de(SALIDA.map((x) => x[0]))); assert.deepEqual(cifras(w.onSalMesHtml()), suma(de(SALIDA.map((x) => x[0])))); assert.equal(w.onSalMesesTxt(), 'Todos los meses');
});

test('las metas se piden al abrir Clínica Aurora, y solo en ella', async () => {
  const pide = async (campana) => {
    let n = 0; const d = ONS.datosTexto(db, campana);
    const P = abrir({ campana, extra: { _gdCargarUmbrales: async () => { n++; }, apiRequest: async (m, u) => (/\/datos$/.test(u) ? JSON.parse(d) : null) } });
    P.w.onStaReiniciar = () => {}; P.on.abierto = true; await P.w.onCargar(); return n;
  };
  assert.equal(await pide(AUR), 1); assert.equal(await pide('MOBILIZE'), 0);
});

test('una fecha escrita con el teclado espera a que se termine; con el calendario es al instante', () => {
  const P = abrir(), t = { id: 'on-desde', type: 'date', value: '', dataset: {}, isConnected: true, dispatchEvent(ev) { P.lanzar(ev.type, t); } };
  const tecla = (v) => { P.lanzar('keydown', t); t.value = v; P.lanzar('change', t); };
  tecla('0002-10-05'); tecla('0020-10-05'); tecla('0202-10-05'); tecla('2026-10-05');
  assert.equal(P.f().desde, '', 'todavía se está escribiendo'); assert.equal(P.pintadas(), 0, 'y no se vuelve a pintar');
  P.correr(); assert.deepEqual([P.f().desde, P.f().meses, P.pintadas()], ['2026-10-05', [], 1]);
  tecla('0002-10-05'); P.correr(); assert.equal(P.f().desde, '2026-10-05', 'un año a medias nunca se aplica');
});

test('«Ver datos» de Encuestas por entidad trae todas, aunque la lista muestre diez y «Ver más»', () => {
  const P = abrir({ seccion: 'encuestas' }), w = P.w, d = pagina();
  w.document = d; for (const f of ['agendas-usuaria-logic.js', 'aurora-bases-logic.js', 'orlant-nuevo-aurora.js', 'orlant-nuevo-aurora-mas.js']) vm.runInContext(leer(f), w, { filename: f });
  const filas = Array.from({ length: 13 }, (_, i) => ({ mes: '2026-12', fecha: '2026-12-01', entidad: 'ENTIDAD INVENTADA ' + (i + 1), n: 50 - i }));
  const estado = Object.assign({ tipo: 'encuestas', filas, f: { meses: [] } }, w.OA_TIPOS.encuestas.estado()); P.on.propias = { encuestas: { estado } };
  const caja = () => { const c = d.createElement('div'); c.innerHTML = w.oaEncuestasHtml(estado); return c.querySelectorAll('.on-card').find((x) => w._ocTitulo(x) === 'Encuestas por entidad'); };
  assert.equal(caja().querySelectorAll('li').length, 10); assert.match(caja().textContent, /Ver más \(13\)/);
  const t = plano(w.ocTablaDe(w._ocCajaEntera(caja()))); assert.equal(t.filas.length, 13); assert.deepEqual(t.filas[12].map(String), ['ENTIDAD INVENTADA 13', '38']);
  estado.mas = true; const c = caja(); assert.equal(w._ocCajaEntera(c), c, 'si ya está completa, es la misma');
});

test('los demás tableros: su salida por mes sigue con todo el año; y Hospital La María no cambia en nada, está en pausa', () => {
  const P = abrir({ campana: 'MOBILIZE', seccion: 'outbound' });
  P.w.onIniciar(Object.assign(plano(P.on.datos), { salm: SALIDA.map((x) => [x[0], x[1], 'cdr', x[2], 'cdr']) })); // MOBILIZE saca su salida del CDR
  P.on.f.anio = '2026'; // aquí no hay llamadas de entrada, y sin ellas abre en el año de hoy: desde enero sería 2027
  assert.ok(!P.w.onFicha().filtrosDeSiempre);
  P.mes('2026-09'); assert.equal(P.w.onSalMeses().length, 4); assert.match(P.w.onSalMesHtml(), /Meses de 2026<\/small>/);
  for (const c of ['ORLANT', 'HOSPITAL LA MARIA - CASTILLA', 'HOSPITAL LA MARIA - SEDE 33', 'INFONDO', 'CLINICA BIVETT']) { P.w.onUsarCampana(c); assert.ok(!P.w.onFicha().filtrosDeSiempre, c); }
  P.w.onUsarCampana('HOSPITAL LA MARIA - CASTILLA'); P.on.seccion = 'inbound'; Object.assign(P.on.f, { anio: '2026', meses: ['2026-12'], dia: '', desde: '', hasta: '' });
  assert.ok(!P.w.onFicha().fechasLibres); assert.ok(!/value="todos"/.test(P.w.onFiltrosHtml()));
  P.cambiar('on-desde', '2026-09-10'); assert.deepEqual(P.f(), { anio: '2026', meses: ['2026-12'], dia: '', desde: '2026-09-10', hasta: '' });
});
