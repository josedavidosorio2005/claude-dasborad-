// aurora-outbound-textos-29dic.test.js — Clínica Aurora en el tablero nuevo, Tráfico Outbound (29/12/2026): sus textos dicen qué cuenta cada cifra. La
// tarjeta de llamadas, que son marcadas; la de WhatsApp, las partes que suma; con varios meses, que es una suma; y las gráficas no comparan el mes en
// curso con uno completo. Ninguna cifra cambia y Hospital La María, que usa la misma pantalla, sigue igual. Datos inventados.
'use strict';
const { test, before } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { app, db, request, tokenFor, MASTER_PASSWORD } = require('./helpers');
const ONS = require('../orlant-nuevo');
const { SALIDA_POR_CLIENTE } = require('../tipificaciones');

const AUR = 'CLINICA AURORA', HLM = 'HOSPITAL LA MARIA - CASTILLA', RUTA = { [AUR]: '/aurora/nuevo/datos', [HLM]: '/hlm-castilla/nuevo/datos' };
const leer = (f) => fs.readFileSync(path.join(__dirname, '..', '..', 'public', 'js', f), 'utf8').replace(/\r\n/g, '\n');
const PAGINA = ['mes-nombre-logic.js', 'fecha-limites-logic.js', 'trafico-logic.js', 'trafico-whatsapp-logic.js', 'whatsapp-tiempos-logic.js', 'mes-global-logic.js', 'graficas-lineas-logic.js', 'orlant-dias-habiles.js', 'orlant-nuevo-logic.js', 'orlant-nuevo-svg.js',
  'orlant-nuevo-salida-logic.js', 'orlant-nuevo-salida.js', 'orlant-nuevo-siempre.js', 'kpi-tarjeta-logic.js', 'orlant-nuevo-comun.js', 'orlant-nuevo.js'];
const plano = (x) => JSON.parse(JSON.stringify(x)), num = (t) => Number(String(t).replace(/\./g, '')), texto = (h) => h.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
let admin;
const get = async (u) => { const r = await request(app).get('/api' + u).set({ Authorization: 'Bearer ' + admin }); assert.equal(r.status, 200, u); return r.body; };

before(async () => {
  admin = await tokenFor('admin', MASTER_PASSWORD);
  const T = db.prepare("INSERT INTO tipificaciones (campana, canal, agente, fecha, hora, tipificacion, skill, skillId, tipoInteraccion, createdAt) VALUES (?,?,'PRIVASESORA',?,'09:00:00',?,?,?,?,'x')");
  const pon = (campana, canal, d, n, skill, id, tipo, motivo = 'X') => { for (let i = 0; i < n; i++) T.run(campana, canal, d, motivo, skill, id, tipo); };
  for (const c of [AUR, HLM]) {
    pon(c, 'LLAMADAS', '2026-10-05', 40, '-', '-', 'outbound_ma'); pon(c, 'LLAMADAS', '2026-11-05', 30, '-', '-', 'outbound_ma'); pon(c, 'LLAMADAS', '2026-12-05', 12, '-', '-', 'outbound_ma');
    // Cada parte como llega: de una carga manual («Skill 4062», con o sin código) y de la API (con su nombre). El código 0, marcado o no como salida.
    pon(c, 'WHATSAPP', '2026-10-06', 9, 'Skill 4062', '4062', 'inbound'); pon(c, 'WHATSAPP', '2026-10-06', 2, 'Skill 4062', '', 'inbound'); pon(c, 'WHATSAPP', '2026-10-07', 4, 'Skill 4063', '4063', 'inbound'); pon(c, 'WHATSAPP', '2026-10-07', 5, 'WHATSAPP DE SALIDA', '0', 'outbound_ma');
    pon(c, 'WHATSAPP', '2026-11-06', 21, 'CONFIRMACIONES WHATSAPP', '4062', 'inbound'); pon(c, 'WHATSAPP', '2026-11-07', 3, 'RECORDACIONES 3 DIAS', '4063', 'inbound'); pon(c, 'WHATSAPP', '2026-11-07', 7, 'WHATSAPP DE SALIDA', '0', 'inbound'); pon(c, 'WHATSAPP', '2026-11-08', 1, 'WHATSAPP DE SALIDA', null, 'outbound_ma');
    pon(c, 'WHATSAPP', '2026-12-04', 6, 'CONFIRMACIONES WHATSAPP', '4062', 'inbound'); pon(c, 'WHATSAPP', '2026-12-04', 2, 'WHATSAPP DE SALIDA', '0', 'outbound_ma');
    pon(c, 'WHATSAPP', '2026-11-09', 50, 'WHATSAPP', '4019', 'inbound'); // la cola de entrada: no es salida
  }
  pon(AUR, 'WHATSAPP', '2026-11-06', 4, 'CONFIRMACIONES WHATSAPP', '4062', 'inbound', 'PRUEBA'); // «PRUEBA» no cuenta en Aurora
  // Agosto, solo del archivo mensual: el total, sin sus partes.
  db.prepare("INSERT INTO salida_mensual (campana, mes, llamadas3p, llamadasGeneral, wpp3p, wppGeneral, createdAt) VALUES (?,'2026-08',100,23,40,7,'x')").run(AUR);
});

function abrir(campana, meses, hoy = '2026-12-29') {
  const w = { console, setTimeout, clearTimeout, module: undefined, innerWidth: 1440, _gdUmbralPara: () => null };
  w.window = w; vm.createContext(w);
  for (const f of PAGINA) vm.runInContext(leer(f), w, { filename: f });
  w.gdHoyLocal = () => hoy;
  w.onUsarCampana(campana); w._on.seccion = 'outbound'; w.onIniciar(JSON.parse(ONS.datosTexto(db, campana))); w._on.f.meses = meses;
  return w;
}
const tarjetas = (html) => [...html.matchAll(/<div class="on-card on-kpi">([\s\S]*?)<\/div>/g)].map((m) => ({ v: num(/on-kpi-val">([^<]*)</.exec(m[1])[1]), nombre: /on-kpi-lbl">([^<]*)</.exec(m[1])[1], que: (/on-kpi-que">([^<]*)</.exec(m[1]) || [])[1] || '', de: /on-kpi-hint">([^<]*)</.exec(m[1])[1],
  partes: [...m[1].matchAll(/<li><span>([^<]*)<\/span><b>([^<]*)<\/b><\/li>/g)].map((x) => [x[1], num(x[2])]) }));
const graficas = (html) => html.split('on-chart-card').slice(1, 3), flechas = (g) => [...g.matchAll(/>([▲▼] [−+\d][^<]*)</g)].map((m) => m[1].replace(/\s/g, ' ')); // la variación bajo cada punto
const PARTES = ['Código 0 (la salida en Wolkvox)', 'Confirmaciones (4062)', 'Recordaciones 3 días (4063)'];

test('el servidor: las partes de cada mes suman el total de siempre, con la misma regla; un mes del archivo mensual no las trae', async () => {
  const d = await get(RUTA[AUR]), siempre = await get('/calidad/salida/mensual?campana=' + encodeURIComponent(AUR));
  assert.deepEqual(d.salm, [['2026-08', 123, 'archivo', 47, 'archivo'], ['2026-10', 40, 'cdr', 20, 'cdr', { 0: 5, 4062: 11, 4063: 4 }], ['2026-11', 30, 'cdr', 32, 'cdr', { 0: 8, 4062: 21, 4063: 3 }], ['2026-12', 12, 'cdr', 8, 'cdr', { 0: 2, 4062: 6, 4063: 0 }]]);
  const t = (f, c) => (f[c + '3p'] || 0) + (f[c + 'General'] || 0) + (f[c + 'SinAsignar'] || 0);
  assert.deepEqual(d.salm.map((r) => [r[0], r[1], r[3]]), siempre.map((f) => [f.mes, t(f, 'llamadas'), t(f, 'wpp')]), 'las cifras son las del tablero de siempre');
  for (const r of d.salm) if (r[5]) assert.equal(Object.values(r[5]).reduce((a, b) => a + b, 0), r[3], r[0]);
  assert.doesNotMatch(JSON.stringify(d.salm), /PRIVASESORA/);
  // Cada código que cuenta el servidor tiene su nombre en la pantalla, y en el mismo orden.
  const w = abrir(AUR, []); assert.deepEqual(plano(w.onFicha().salidaPartes.map((x) => x[0])), SALIDA_POR_CLIENTE[AUR].whatsappSalidaSkillIds); assert.deepEqual(plano(w.onFicha().salidaPartes.map((x) => x[1])), PARTES);
});

test('las tarjetas: qué cuentan, de qué meses y, en WhatsApp, sus tres partes', () => {
  const de = (meses) => tarjetas(abrir(AUR, meses).onSalMesHtml());
  assert.deepEqual(de(['2026-11']), [{ v: 30, nombre: 'Llamadas de salida', que: 'Marcadas, contesten o no', de: 'Noviembre 2026', partes: [] }, { v: 32, nombre: 'WhatsApp de salida', que: '', de: 'Noviembre 2026', partes: [[PARTES[0], 8], [PARTES[1], 21], [PARTES[2], 3]] }]);
  const dos = de(['2026-10', '2026-11']); assert.deepEqual(dos.map((x) => [x.v, x.de]), [[70, 'Suma de octubre 2026 y noviembre 2026'], [52, 'Suma de octubre 2026 y noviembre 2026']]); assert.deepEqual(dos[1].partes.map((x) => x[1]), [13, 32, 7]);
  assert.equal(de(['2026-10', '2026-11', '2026-12'])[0].de, 'Suma de octubre 2026, noviembre 2026 y diciembre 2026');
  for (const x of [dos[1], de(['2026-11'])[1], de(['2026-12'])[1]]) assert.equal(x.partes.reduce((t, p) => t + p[1], 0), x.v);
  // Con agosto, que salió del archivo mensual, las partes no sumarían el total: se queda solo el total, y dice que es una suma.
  const todos = de([]); assert.deepEqual(todos.map((x) => [x.v, x.de, x.partes]), [[205, 'Suma de todos los meses de 2026', []], [107, 'Suma de todos los meses de 2026', []]]);
});

test('las gráficas: el mes en curso no se compara, y se dice; cuando cierra, se compara como siempre', () => {
  const [ll, wa] = graficas(abrir(AUR, ['2026-12']).onSalMesHtml());
  for (const g of [ll, wa]) {
    assert.equal((g.match(/>En curso</g) || []).length, 1); assert.match(g, /no es un porcentaje del total\)\. Diciembre 2026 está en curso: no se compara\.<\/p>/);
    assert.match(g, /Variación contra noviembre 2026: sin comparación \(mes en curso\)/);
  }
  assert.deepEqual(flechas(ll), ['▼ −25 %'], 'noviembre contra octubre; octubre no, porque no hay septiembre');
  // El 15 de enero, diciembre ya cerró.
  const [enero] = graficas(abrir(AUR, ['2026-12'], '2027-01-15').onSalMesHtml()); assert.deepEqual(flechas(enero), ['▼ −25 %', '▼ −60 %']); assert.doesNotMatch(enero, /[Ee]n curso/); assert.match(enero, /no es un porcentaje del total\)\.<\/p>/);
  // Con meses que ya cerraron, la nota es la de siempre.
  assert.doesNotMatch(graficas(abrir(AUR, ['2026-10', '2026-11']).onSalMesHtml()).join(''), /[Ee]n curso/);
});

test('«Ver datos» trae las partes de cada mes, y la hoja de Exportar no cambia', () => {
  const w = abrir(AUR, []), globos = [...graficas(w.onSalMesHtml())[1].matchAll(/data-tip="([^"]*)"/g)].map((m) => plano(w.ocLeerGlobo(m[1].replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&'))));
  assert.deepEqual(globos.find((g) => g.t === 'Noviembre 2026').v.map((x) => x[0]), ['WhatsApp de salida', ...PARTES, 'Variación contra el mes anterior']);
  assert.deepEqual(globos.find((g) => g.t === 'Diciembre 2026').v.map((x) => x.map((y) => y.replace(/\s/g, ' '))), [['WhatsApp de salida', '8'], [PARTES[0], '2'], [PARTES[1], '6'], [PARTES[2], '0'], ['Variación contra el mes anterior', 'sin comparación (mes en curso)']]);
  assert.deepEqual(globos.find((g) => g.t === 'Agosto 2026').v.map((x) => x[0]), ['WhatsApp de salida'], 'del archivo mensual, solo el total');
  assert.deepEqual(plano(w.OC_HOJAS.outbound()).map((h) => [h.titulo, h.filas[2]]), [['Llamadas de salida', { Mes: 'Noviembre 2026', Total: 30, Fuente: 'CDR' }], ['WhatsApp de salida', { Mes: 'Noviembre 2026', Total: 32, Fuente: 'CDR' }]]);
});

test('la tabla de «Ver datos» con las partes usa dos renglones en sus encabezados; las demás quedan como estaban', () => {
  const clase = (campana, columnas) => {
    const w = abrir(campana, []), cajas = {}; w.document = { getElementById: (id) => cajas[id] || (cajas[id] = {}) }; w.openModal = () => {}; w.verDatosHtml = () => '<table class="aurora-table ver-datos-tabla">';
    w.ocTablaDe = () => ({ columnas, filas: [] }); w._ocCajaEntera = (c) => c; w._ocTitulo = () => 'X'; w._ocSalirPantallaCompleta = () => {}; w.ocVerDatos({ previousElementSibling: null, closest: () => ({}) });
    return cajas['ver-datos-tabla'].innerHTML.match(/class="([^"]*)"/)[1];
  };
  assert.equal(clase(AUR, ['Período', 'WhatsApp de salida', ...PARTES]), 'aurora-table ver-datos-tabla on-vd-partes');
  for (const [c, cols] of [[AUR, ['Período', 'Llamadas de salida']], [HLM, ['Período', 'WhatsApp de salida']]]) assert.equal(clase(c, cols), 'aurora-table ver-datos-tabla', c);
  assert.match(leer('../css/orlant-nuevo.css'), /\.on-vd-partes :is\(thead th,td:last-child\)\{white-space:normal;\}/);
});

test('Hospital La María, con la misma pantalla, sigue igual: sin partes, sin aclaraciones y con la misma comparación', async () => {
  const d = await get(RUTA[HLM]); assert.ok(d.salm.length && d.salm.every((r) => r.length === 5));
  const w = abrir(HLM, []), html = w.onSalMesHtml(); assert.ok(!w.onFicha().salidaPartes);
  assert.deepEqual(tarjetas(html).map((x) => [x.que, x.de, x.partes]), [['', 'Todos los meses de 2026', []], ['', 'Todos los meses de 2026', []]]);
  assert.doesNotMatch(texto(html), /Suma de|Marcadas|En curso|está en curso|Código 0/); assert.equal(flechas(graficas(html)[0]).length, 2, 'noviembre y diciembre');
});
