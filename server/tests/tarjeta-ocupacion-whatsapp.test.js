// tarjeta-ocupacion-whatsapp.test.js — pedido del 07/12/2026: ORLANT › Tráfico de WhatsApp › Flujo de WhatsApp lleva la
// tarjeta «Promedio ocupación WhatsApp», igual a la de llamadas, con los filtros de fecha. Datos INVENTADOS.
'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const JS = path.join(__dirname, '..', '..', 'public', 'js');
const leer = (f) => fs.readFileSync(path.join(JS, f), 'utf8');
const L = require(path.join(JS, 'trafico-logic.js'));

const FILAS = [
  { fecha: '2026-10-05', agente: 'A', waSeg: 3000, baseSeg: 6000 },
  { fecha: '2026-11-03', agente: 'A', waSeg: 4500, baseSeg: 6000 },
  { fecha: '2026-11-20', agente: 'B', waSeg: 2000, baseSeg: 3000 },
];

// La página mínima: carga el trafico.js de verdad y guarda lo que se dibuja en las tarjetas.
function pagina(responder) {
  const nodos = {}, pedidos = [];
  const tarjetas = (id) => (nodos[id] = { html: 'TASA', insertAdjacentHTML(donde, h) { assert.equal(donde, 'beforeend'); this.html += h; } });
  const g = { console, Promise, Math, Number, String,
    document: { getElementById: (id) => nodos[id] || (Object.values(nodos).some((n) => n.html.includes('id="' + id + '"')) ? {} : null), addEventListener() {} },
    apiRequest: (m, u) => { pedidos.push(m + ' ' + u); return responder(u); }, esc: String };
  g.window = g;
  vm.createContext(g);
  for (const f of ['fecha-limites-logic.js', 'mes-global-logic.js', 'trafico-logic.js', 'trafico.js']) vm.runInContext(leer(f), g, { filename: f });
  return { g, pedidos, tarjetas };
}

test('cálculo: respeta Desde y Hasta además de los meses', () => {
  const p = (o) => L.ocupacionWhatsappAgregar(FILAS, o).promedio;
  assert.equal(p({}), 63.3);
  assert.equal(p({ desde: '2026-11-01', hasta: '2026-11-30' }), 72.2);
  assert.equal(p({ desde: '2026-11-20', hasta: '2026-11-20' }), 66.7, 'los dos días entran');
  assert.equal(p({ desde: '2026-10-01', hasta: '2026-11-30', meses: ['2026-10'] }), 50);
  assert.equal(p({ desde: '2026-12-01' }), null);
});

test('ORLANT: la tarjeta sale al final, con el mismo % de «Ocupación» y el mismo formato de llamadas', async () => {
  const { g, pedidos, tarjetas } = pagina(async () => FILAS);
  const k = tarjetas('tww-kpis-1');
  await g._traficoOcupacion(1, 'ORLANT', { desde: '2026-10-01', hasta: '2026-11-30' }, ['2026-11'], 'tww');
  const general = L.ocupacionWhatsappAgregar(FILAS, { meses: ['2026-11'] }).promedio;
  assert.equal(k.html, 'TASA' + g._traficoOcupacionCard('tww-ocup-res-1', general, 'Promedio ocupación WhatsApp'));
  assert.match(k.html, /<div class="aurora-kpi" id="tww-ocup-res-1"><div class="kv">72,2 %<\/div><div class="kl">Promedio ocupación WhatsApp<\/div><\/div>$/);
  assert.deepEqual(pedidos, ['GET /calidad/ocupacion-whatsapp?campana=ORLANT']);
});

test('sin datos en el período: «—», nunca 0 %', async () => {
  const { g, tarjetas } = pagina(async () => FILAS);
  const k = tarjetas('tww-kpis-1');
  await g._traficoOcupacion(1, 'ORLANT', { desde: '2026-12-01', hasta: '2026-12-31' }, null, 'tww');
  assert.match(k.html, /<div class="kv">—<\/div>/);
});

test('otra campaña: ni tarjeta ni pedido', async () => {
  const { g, pedidos, tarjetas } = pagina(async () => FILAS);
  for (const c of ['CLINICA AURORA', 'MOBILIZE', 'ORLANT PRUEBAS API']) {
    const k = tarjetas('tww-kpis-1');
    await g._traficoOcupacion(1, c, { desde: '', hasta: '' }, null, 'tww');
    assert.equal(k.html, 'TASA', c);
  }
  assert.deepEqual(pedidos, []);
});

test('la de llamadas sigue igual y no se mezcla con la de WhatsApp', async () => {
  const ll = [{ fecha: '2026-11-03', agente: 'A', ocupacion: 30, loginSeg: 100, baseSeg: 100 }];
  const { g, tarjetas } = pagina(async (u) => (u.includes('ocupacion-whatsapp') ? FILAS : ll));
  const v = tarjetas('tv-kpis-0'), w = tarjetas('tww-kpis-1');
  await g._traficoOcupacion(0, 'ORLANT', { desde: '2026-11-01', hasta: '2026-11-30' }, null);
  await g._traficoOcupacion(1, 'ORLANT', { desde: '2026-11-01', hasta: '2026-11-30' }, null, 'tww');
  assert.match(v.html, /id="tv-ocup-res-0"><div class="kv">30 %<\/div><div class="kl">Promedio ocupación llamadas</);
  assert.match(w.html, /id="tww-ocup-res-1"><div class="kv">72,2 %</);
});

test('si el filtro cambia mientras llegan los datos, vale el último y sale una sola tarjeta', async () => {
  const pend = [];
  const { g, tarjetas } = pagina(() => new Promise((ok) => pend.push(ok)));
  const k = tarjetas('tww-kpis-1');
  const a = g._traficoOcupacion(1, 'ORLANT', { desde: '2026-10-01', hasta: '2026-10-31' }, null, 'tww');
  const b = g._traficoOcupacion(1, 'ORLANT', { desde: '2026-11-01', hasta: '2026-11-30' }, null, 'tww');
  pend.reverse().forEach((ok) => ok(FILAS));
  await Promise.all([a, b]);
  assert.equal(k.html.split('tww-ocup-res-1').length - 1, 1);
  assert.match(k.html, /72,2 %/);
});

test('si se cambia de tablero mientras llegan los datos, no se dibuja en el nuevo', async () => {
  let ok;
  const { g, tarjetas } = pagina(() => new Promise((r) => { ok = r; }));
  tarjetas('tww-kpis-1');
  const a = g._traficoOcupacion(1, 'ORLANT', { desde: '', hasta: '' }, null, 'tww');
  const otro = tarjetas('tww-kpis-1');
  ok(FILAS);
  await a;
  assert.equal(otro.html, 'TASA');
});

test('el panel de WhatsApp la pide después de sus tarjetas, y «Actualizar datos» relee la ocupación', () => {
  const w = leer('trafico-whatsapp.js');
  const tarj = w.indexOf("_traficoDibujarKpis('tww'"), oc = w.indexOf("_traficoOcupacion(i, campana, estado, mesesTarjWpp, 'tww')");
  assert.ok(tarj > 0 && oc > tarj);
  const orden = /TRAFICO_ORDEN_TARJETAS_LLAMADAS = \[([^\]]*)\]/.exec(leer('trafico-logic.js'))[1];
  assert.match(orden, /'tasaAbandono'\s*$/, '«Tasa de abandono» es la última de las de siempre');
  const gd = leer('dashboard-generic.js');
  assert.equal(gd.split("'_traficoOcupWppDatos'").length - 1, 2);
});
