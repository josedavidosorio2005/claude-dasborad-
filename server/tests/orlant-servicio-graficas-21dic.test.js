// orlant-servicio-graficas-21dic.test.js — ORLANT nuevo › Servicio Inbound (pedidos de Edwin, 21/12/2026):
//  - solo llamadas; sin «Contención en autoservicio», «Recontacto en 24 h» ni «Llamadas mal enrutadas»;
//  - seis tarjetas que abren su gráfica (por día o por mes, el total o por línea); abre en «Número de llamadas»;
//  - todo responde a la línea y a las fechas, también el IVR; la tarjeta y su gráfica dicen lo mismo;
//  - uso del menú en %: por línea (3P, General y Regímenes Especiales) y por opción. Desde el 28/12/2026 son dos tarjetas más, que solo se
//    ven al pulsarlas (reunión con Edwin).
// Datos INVENTADOS.
'use strict';
const { test, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const L = require('../../public/js/orlant-nuevo-logic.js');
Object.assign(globalThis, L, require('../../public/js/orlant-nuevo-svg.js'));
globalThis.window = globalThis.window || { addEventListener() {} };
globalThis.document = globalThis.document || { getElementById: () => null, querySelector: () => null, body: { style: {} } };
const ON = require('../../public/js/orlant-nuevo.js');

const S3 = 'CALL INBOUND ORLANT 3P', SG = 'CALL INBOUND ORLANT GENERAL', SR = 'REGIMEN ESPECIALES';
const D1 = '2026-12-01', D2 = '2026-12-02', N1 = '2026-11-30';
const c = (s, d, i) => ({ s, d, i, a: i, b: 0, n10: null, n20: null, n30: null, asa: null, ata: null, aht: null });
const DATOS = {
  call: [c(S3, N1, 100), c(S3, D1, 40), c(SG, D1, 50), c(SR, D1, 10), c(S3, D2, 60), c(SG, D2, 40)],
  mot: [[S3, D1, 'INFORMACION_3P', 20, 0, 0], [S3, D1, 'TRANSFERENCIA_AGENTE', 5, 0, 0], [SG, D1, 'TRANSFERENCIA_AGENTE', 10, 0, 0], [SG, D1, 'CITA', 15, 0, 0], [S3, D2, 'CITA', 25, 0, 0], [SR, D2, 'INFORMACION_EPS', 5, 0, 0]],
  ivr: [[D1, 100, 80, 5], [D2, 60, 48, 12]],
  // El 1/12 se guardó antes (sin resultado por opción); el 2/12, con él: [día, opción, n, OK, hungup, con dn_transfer, …].
  ivrOp: [[D1, 'MENU-OPC-1-3P-ASIGNAR CITA', 50, null, null], [D1, 'OPC-1-SUBMENUGENERAL-AUDIFONOS', 30, null, null], [D1, 'PULSE', 20, null, null],
    [D2, 'MENU-OPC-1-3P-ASIGNAR CITA', 25, 24, 1, 24, 24, 0], [D2, 'OPC-3-GENERAL-3P-OPC-1-ASIGNAR CITAS', 10, 10, 0, 10, 10, 0], [D2, 'OPC-1-SUBMENUGENERAL-AUDIFONOS', 15, 14, 1, 14, 14, 0], [D2, 'PULSE', 10, 0, 10, 0, 0, 0]],
  ocu: [], agd: [], wpp: [], wppSoloMes: [], wans: [], motw: [], agw: [], tmw: [], chatsInfo: {}, ocw: [], agx: {}, ina: { mes: [], sede: [], esp: [], ent: [] }, agendaCodigos: [],
  salida: { call: [], wpp: [], tmo: [], sim: { filas: [], chats: [] }, nc: { a: [], r: [], t: [] } },
};
const _on = ON._on;
beforeEach(() => { _on.canal = 'call'; _on.f.lineas = []; _on.f.anio = ''; _on.f.dia = ''; _on.f.desde = ''; _on.f.hasta = ''; _on.mes = false; _on.si = { met: 'i', porLinea: false }; ON.onIniciar(DATOS); _on.f.meses = ['2026-12']; });
const valores = (h) => [...h.matchAll(/<span class="on-kpi-val[^"]*">([^<]*)/g)].map((m) => m[1]);
const notas = (h) => [...h.matchAll(/<span class="on-kpi-hint">([^<]*)/g)].map((m) => m[1]);
const nombres = (h) => [...h.matchAll(/<span class="on-kpi-lbl">([^<]*)/g)].map((m) => m[1].trim());

test('ocho tarjetas, todas se abren; sin contención, recontacto, mal enrutadas ni WhatsApp', () => {
  const h = ON.onServicioHtml();
  assert.deepEqual(nombres(h), ['Número de llamadas', 'Volumen informativo atendido por asesor', 'Tasa de transferencia', 'Abandono en IVR', 'Enrutamiento correcto', 'Llamadas que pasan por el IVR', 'Uso del menú por línea', 'Uso del menú por opción']);
  assert.deepEqual(valores(h), ['200', '25', '18,8 %', '4,0 %', '80,0 %', '160', '50,0 %', '46,9 %']);
  assert.deepEqual(notas(h).slice(6), ['Más usada: Línea 3P', 'Más usada: ASIGNAR CITA']);
  assert.equal((h.match(/<button type="button" class="on-card on-kpi[^>]*data-on-si=/g) || []).length, 8);
  assert.ok(!/contenci|recontacto|mal enrutad|whatsapp|No aplica|No disponible/i.test(h));
  assert.ok(!/<table/.test(h), 'sin tabla: gráficas');
  assert.ok(!/ on(?:click|change|input)=/.test(h));
});

test('abre en «Número de llamadas» en línea de tiempo; cada tarjeta abre la suya, por día y por mes', () => {
  assert.match(ON.onServicioKpis(), /class="on-card on-kpi sel" data-on-si="i" aria-pressed="true"/);
  assert.match(ON.onServicioGraficaHtml(), /<h3>Número de llamadas por día<\/h3>/);
  _on.f.meses = [];
  for (const [k, t] of Object.entries(L.ON_SI)) {
    _on.si.met = k;
    _on.mes = false;
    assert.ok(ON.onServicioGraficaHtml().includes('<h3>' + t.t + ' por día</h3>'));
    _on.mes = true;
    const m = ON.onServicioGraficaHtml();
    assert.ok(m.includes('<h3>' + t.t + ' por mes</h3>') && /<svg/.test(m), k);
  }
});

test('el detalle del día: la tasa con sus dos cantidades', () => {
  _on.si.met = 'transf';
  const h = ON.onServicioGraficaHtml();
  assert.match(h, /Tasa de transferencia por día/);
  assert.match(h, /Total: &lt;b&gt;30%&lt;\/b&gt;&lt;br&gt;Transferidas: 15&lt;br&gt;Tipificadas: 50/);
  _on.si.porLinea = true;
  const l = ON.onServicioGraficaHtml();
  assert.ok(l.includes('Línea 3P') && l.includes('Línea General'));
});

test('la tarjeta y su gráfica salen de la misma serie: la suma de los periodos es el total', () => {
  const f = Object.assign({}, _on.f, { meses: [] });
  for (const k of Object.keys(L.ON_SI)) for (const porMes of [false, true]) for (const todas of [true, false]) {
    const S = L.onSiSerie(k, DATOS, f, { todas, porMes });
    const g = S.grupos[0];
    assert.equal(g.valores.reduce((t, v) => t + v.num, 0), S.total.num, k);
    assert.equal(g.valores.reduce((t, v) => t + v.den, 0), S.total.den, k);
  }
});

test('las fechas cambian todas las tarjetas, también las del IVR', () => {
  _on.f.dia = D2;
  assert.deepEqual(valores(ON.onServicioKpis()), ['100', '5', '0,0 %', '4,0 %', '80,0 %', '60', '60,0 %', '41,7 %']);
  _on.f.dia = ''; _on.f.meses = ['2026-11'];
  assert.deepEqual(valores(ON.onServicioKpis()), ['100', '—', '—', '—', '—', '—', '100,0 %', '—']);
  assert.match(ON.onServicioKpis(), /Sin datos del IVR para el periodo/);
});

test('la línea cambia también el IVR: cuenta las opciones del menú de esa línea, solo los días con el dato', () => {
  _on.f.lineas = [S3];
  let h = ON.onServicioKpis();
  // IVR 3P: 50 + 25 llamadas; abandono y enrutamiento solo del 2/12 (el 1/12 no se sabe: no es 0).
  assert.deepEqual(valores(h), ['100', '20', '10,0 %', '4,0 %', '96,0 %', '75', '50,0 %', '46,9 %']);
  _on.f.lineas = [SG, SR];
  h = ON.onServicioKpis();
  assert.equal(valores(h)[5], '55', 'General: también «OPC-3-GENERAL-3P-…», que entra por el menú General');
  assert.equal(valores(h)[3], '4,0 %');
  // Solo un día de antes: hay llamadas por línea, pero no su resultado.
  _on.f.dia = D1;
  h = ON.onServicioKpis();
  assert.deepEqual(valores(h).slice(3, 6), ['—', '—', '30']);
  assert.equal(notas(h)[3], 'Falta el resultado del IVR de esos días');
  // Regímenes Especiales: el menú no la nombra; se dice, sin inventar un número.
  _on.f.dia = ''; _on.f.lineas = [SR];
  h = ON.onServicioKpis();
  assert.deepEqual(valores(h), ['10', '5', '0,0 %', '—', '—', '—', '5,0 %', '—']);
  assert.equal(notas(h)[5], 'El menú del IVR no separa Regímenes Especiales');
  _on.f.lineas = [];
  assert.ok(valores(ON.onServicioHtml()).every((v) => v === '—' || v === '0'), 'ninguna línea: sin errores');
});

test('abandono y enrutamiento (Jhojan, 21/12/2026): PULSE fuera del abandono; «Conocer sede» y el WhatsApp de 3P no son abandono ni cuentan en el enrutamiento', () => {
  const fila = (op, n, ok, hu, dn) => [D2, op, n, ok, hu, dn, ok, 0];
  const d = Object.assign({}, DATOS, { ivr: [[D2, 100, 60, 40]], ivrOp: [fila('MENU-OPC-1-3P-ASIGNAR CITA', 50, 45, 5, 45), fila('MENU-OPC-3-3P-CONOCER SEDE', 6, 0, 6, 0), fila('OPC-3-GENERAL-3P-OPC-3-CONOCER SEDES', 3, 0, 3, 0),
    fila('OPC-5-GENERAL-SEDES', 1, 0, 1, 0), fila('MENU-OPC-1-3P-AGENDAR CITAS POR WHATSAPP', 10, 0, 10, 0), fila('OPC-1-SUBMENUGENERAL-AUDIFONOS', 15, 15, 0, 15), fila('PULSE', 15, 0, 15, 0)] });
  const v = (k, lineas) => { const T = L.onSiSerie(k, d, Object.assign({}, _on.f, { lineas: lineas || _on.f.lineas }), { todas: !lineas }).total; return [T.num, T.den]; };
  assert.deepEqual(v('ab'), [5, 85], 'hungup de ASIGNAR CITA (5), sobre las 85 que no son PULSE');
  assert.deepEqual(v('ok'), [60, 80], 'con dn_transfer, sobre las 80 que no son de sede ni del WhatsApp de 3P');
  assert.deepEqual(v('ab', [S3]), [5, 66]);
  assert.deepEqual(v('ok', [S3]), [45, 50]);
  assert.deepEqual(v('ivr'), [100, 100], 'PULSE sigue contando en las llamadas que pasan por el IVR');
  assert.deepEqual(['PULSE', ' pulse ', 'OPC-1-PULSERAS', ''].map(L.onOpcionPulse), [true, true, false, false]);
  assert.deepEqual(['MENU-OPC-1-3P-AGENDAR CITAS POR WHATSAPP', 'OPC-2-GENERAL-WHATSAPP', 'PULSE'].map(L.onOpcionWhatsapp3P), [true, false, false]);
  assert.deepEqual(['MENU-OPC-3-3P-CONOCER SEDE', 'OPC-5-GENERAL-SEDES', 'MENU-OPC-1-3P-ASIGNAR CITA', 'PULSE'].map(L.onOpcionSede), [true, true, false, false]);
});

test('uso del menú por línea en %: 3P, General y Regímenes Especiales sobre todas las llamadas del periodo', () => {
  const P = L.onSiPorLinea(DATOS.call, _on.f, _on.skills);
  assert.deepEqual([P.total, P.filas.map((x) => [x.nombre, x.n, x.pct]), P.otras], [200, [['Línea 3P', 100, 50], ['Línea General', 90, 45], ['Regímenes Especiales', 10, 5]], 0]);
  _on.f.lineas = [SR];
  const R = L.onSiPorLinea(DATOS.call, _on.f, _on.skills);
  assert.deepEqual([R.filas.map((x) => x.pct), R.otras, R.pctOtras], [[5], 190, 95], 'con una línea, su % sigue siendo sobre todas');
  assert.match(ON.onServicioMenuHtml('linea'), /Otras líneas<\/span><span class="on-mot-n">190<\/span><span class="on-mot-p">95,0 %/);
  assert.deepEqual([valores(ON.onServicioKpis())[6], notas(ON.onServicioKpis())[6]], ['5,0 %', 'Regímenes Especiales'], 'la tarjeta dice lo mismo');
});

test('el uso del menú solo se ve al pulsar su tarjeta: nunca debajo de otro indicador, ni las dos partes a la vez', () => {
  const MENU = /on-si-torta|on-hb|Por cuál línea ingresan|Última opción elegida/;
  for (const k of Object.keys(L.ON_SI)) for (const mes of [false, true]) { _on.si.met = k; _on.mes = mes; const h = ON.onServicioHtml(); assert.doesNotMatch(h, MENU, k); assert.equal(h.split('on-chart-card').length - 1, 1, k); }
  for (const [k, t, si, no] of [['linea', 'Uso del menú por línea', /on-si-torta/, /Última opción elegida/], ['opcion', 'Uso del menú por opción', /Última opción elegida/, /on-si-torta/]]) {
    _on.si.met = k; const h = ON.onServicioHtml();
    assert.ok(h.includes('<h3>' + t + '</h3>')); assert.match(h, si); assert.doesNotMatch(h, no); assert.equal(h.split('on-chart-card').length - 1, 1);
    assert.match(h, new RegExp('class="on-card on-kpi sel" data-on-si="' + k + '" aria-pressed="true"')); assert.equal((h.match(/aria-pressed="true" title="Ver/g) || []).length, 1);
  }
});

test('el uso del menú sin datos: la tarjeta dice «—» y por qué; «PULSE» no es la opción más usada', () => {
  _on.f.meses = ['2025-01'];
  assert.deepEqual([valores(ON.onServicioKpis()).slice(6), notas(ON.onServicioKpis()).slice(6)], [['—', '—'], ['Sin llamadas para la línea o el periodo', 'Sin datos del IVR para el periodo']]);
  for (const k of ['linea', 'opcion']) { _on.si.met = k; assert.match(ON.onServicioGraficaHtml(), /on-empty/); }
  _on.f.meses = ['2026-12']; _on.f.lineas = [SR];
  assert.match(notas(ON.onServicioKpis())[7], /no separa Regímenes Especiales/);
  _on.f.lineas = []; ON.onIniciar(Object.assign({}, DATOS, { ivrOp: [[D1, 'PULSE', 90, null, null], [D1, 'MENU-OPC-1-3P-ASIGNAR CITA', 10, null, null]] })); _on.f.meses = ['2026-12'];
  assert.deepEqual([valores(ON.onServicioKpis())[7], notas(ON.onServicioKpis())[7]], ['10,0 %', 'ASIGNAR CITA']);
});

test('uso del menú por opción en %, con su línea y sin los prefijos del menú', () => {
  const O = L.onSiOpciones(DATOS.ivrOp, _on.f, true);
  assert.equal(O.total, 160);
  assert.deepEqual(O.filas.map((x) => [x.nombre, x.linea, x.n]), [['ASIGNAR CITA', '3P', 75], ['AUDIFONOS', 'GENERAL', 45], ['PULSE', null, 30], ['ASIGNAR CITAS', 'GENERAL', 10]]);
  assert.equal(O.filas[0].pct, 75 / 160 * 100);
  _on.f.lineas = [S3];
  const T = L.onSiOpciones(DATOS.ivrOp, _on.f, false);
  assert.deepEqual([T.total, T.filas.map((x) => x.nombre)], [160, ['ASIGNAR CITA']]);
  for (const [op, n] of [['OPC-3-GENERAL-MP,POLIZA,PARTICULAR', 'MP,POLIZA,PARTICULAR'], ['OPC_FINAL_CANCELAR CITA', 'CANCELAR CITA'], ['MENU-OPC-2-3P-CAN Y CONF CITAS', 'CAN Y CONF CITAS'], ['1', '1'], ['', '']]) assert.equal(L.onNombreOpcion(op), n);
});
