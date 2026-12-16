// sura-cumplimiento-contactos-16dic.test.js — pedidos de Edwin (16/12/2026) para Televentas de SURA:
//  1) «Cumplimiento de la meta individual»: los asesores por ventas (pólizas), de mayor a menor, y no por producción,
//     en Odontológico y en Salud para ti.
//  2) El cuadro de aptos por asesor trae los contactos (tipificación con Contacto = 1 en «Códigos») y dos
//     efectividades: ventas ÷ aptos y ventas ÷ contactos, con los filtros de siempre.
// Corre el tablero publicado con un DOM mínimo y datos inventados.
'use strict';
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

const RAIZ = path.join(__dirname, '..', '..');
const RUTA_APP = path.join(RAIZ, 'public', 'js', 'sura-televentas-app.js');

// ── DOM mínimo: cada elemento recuerda lo que se le escribe y sus oyentes; lo demás no hace nada ──
function nada() {
  return new Proxy(function () {}, {
    get: (t, k) => (k === Symbol.toPrimitive ? () => '' : k === Symbol.iterator ? function* () {} : k === 'forEach' ? () => {} : k === 'length' ? 0 : nada()),
    set: () => true,
    apply: () => nada(),
  });
}
function elemento() {
  const p = { value: '', innerHTML: '', textContent: '', hidden: false, dataset: {}, style: {}, oyentes: {} };
  p.addEventListener = (t, f) => { (p.oyentes[t] = p.oyentes[t] || []).push(f); };
  p.querySelectorAll = () => [];
  p.querySelector = () => nada();
  return new Proxy(p, { get: (t, k) => (k in t ? t[k] : nada()), set: (t, k, v) => { t[k] = v; return true; } });
}

const O = 'odontologico', S = 'salud_para_ti';
// Venta: [asesor, fecha, pólizas, valor, producto, campos, validación, campaña, departamento, ciudad, edad, id]
const venta = (a, mes, polizas, valor, camp, val = 'venta_expedida') => [a, mes + '-05', polizas, valor, 'Plan', [], val, camp, 'antioquia', 'medellin', 40, '9000000001'];
const CODIGOS = [ // Código, Descripción, Indicador, Contacto, RPC, APTO, NO APTO, RPC +, Titular, Cerrado, PROSPECTO, Contador, VOLVER A LLAMAR
  ['001', 'venta', 'RPC', '1', '1', '1', '0', '1', '1', '1', '0', '1', 'NO'],
  ['002', 'cliente prospecto', 'RPC', '1', '1', '1', '0', '0', '1', '0', '1', '1', 'SI'],
  ['003', 'contesta_otra_persona', 'WPC', '1', '0', '0', '1', '0', '0', '0', '0', '1', 'SI'],
  ['004', 'no_contesta', 'NC', '0', '0', '0', '1', '0', '0', '0', '0', '1', 'SI'],
];
function bases() {
  return {
    '2026-10': {
      v: 18, file: 'octubre.xlsx', at: '2026-11-01T10:00:00Z', strat: {}, geo: {}, sh: [], ct: {},
      // asesor_c vende más pólizas con menos producción; asesor_a y asesor_b empatan en pólizas.
      rows: [venta('asesor_a', '2026-10', 5, 9000000, O), venta('asesor_b', '2026-10', 5, 12000000, O), venta('asesor_c', '2026-10', 8, 1000000, O),
        venta('asesor_a', '2026-10', 1, 7000000, S), venta('asesor_b', '2026-10', 3, 500000, S, 'venta_devuelta')],
      ag: {
        [O]: {
          asesor_a: { venta: 5, cliente_prospecto: 5, contesta_otra_persona: 10, no_contesta: 100 },
          asesor_b: { venta: 5, contesta_otra_persona: 5, no_contesta: 40 },
          asesor_c: { venta: 8, 'Cliente Prospecto': 32, no_contesta: 7, codigo_sin_tabla: 9 },
          asesor_d: { no_contesta: 30 },
        },
        [S]: { asesor_a: { venta: 1, contesta_otra_persona: 3 }, asesor_b: { venta: 3, no_contesta: 2 } },
      },
    },
    '2026-11': {
      v: 18, file: 'noviembre.xlsx', at: '2026-12-01T10:00:00Z', strat: {}, geo: {}, sh: [], ct: {},
      rows: [venta('asesor_a', '2026-11', 2, 100000, O)],
      ag: { [O]: { asesor_a: { venta: 2, contesta_otra_persona: 8 } } },
    },
  };
}

const antes = {};
let els, app;
async function montar(config = {}) {
  els = {};
  const $ = (id) => els[id] || (els[id] = elemento());
  const ROOT = { getElementById: $, querySelector: () => elemento(), querySelectorAll: () => [], addEventListener() {} };
  const B = bases();
  const API = {
    resumen: async () => ({ config: Object.assign({ tip: CODIGOS }, config), bases: Object.keys(B).map((mes) => ({ tipo: 'ventas', mes })) }),
    base: async (tipo, mes) => B[mes],
  };
  app = require(RUTA_APP).stvCrearApp(ROOT, API, () => true);
  await app.cargar();
  return $;
}
// Quita una casilla de un filtro general (Mes = mf, Resultado de validación = vf) como lo hace el usuario.
const desmarcar = (id, value) => els[id].oyentes.change.forEach((f) => f({ target: { value, checked: false, dataset: {} } }));

const texto = (h) => h.replace(/<[^>]*>/g, '').replace(/ /g, ' ').replace(/\s+/g, ' ').trim();
const filas = (html) => [...html.matchAll(/<tr>(.*?)<\/tr>/gs)].map((m) => [...m[1].matchAll(/<t[dh][^>]*>(.*?)<\/t[dh]>/gs)].map((c) => texto(c[1])));
const aptos = () => { els.apbtn.oyentes.click[0](); return els.mbody.innerHTML; };
const porAsesor = (html) => Object.fromEntries(filas(html).map((f) => [f[0], f.slice(1)]));

before(() => {
  for (const k of ['document', 'localStorage', 'XLSX', 'window', 'innerWidth', 'innerHeight']) antes[k] = Object.getOwnPropertyDescriptor(global, k);
  Object.assign(global, { document: nada(), localStorage: { getItem: () => null, setItem() {} }, XLSX: {}, innerWidth: 1440, innerHeight: 900 });
});
after(() => { for (const k in antes) { if (antes[k]) Object.defineProperty(global, k, antes[k]); else delete global[k]; } });

test('Cumplimiento: por ventas (pólizas) de mayor a menor, no por producción; en las dos pestañas', async () => {
  const $ = await montar({ metasI: { '2026-10': { [O]: { v: 10, p: 10000000 }, [S]: { v: 10, p: 1000000 } } } });
  desmarcar('mf', '2026-11');
  $('c1m').oyentes.click.forEach((f) => f({ target: { closest: () => ({ dataset: { m: 'c' } }) } })); // botón «Cumplimiento»
  const orden = () => filas($('mbody').innerHTML).slice(2).map((f) => [f[0], f[1]]);
  assert.deepEqual(orden(), [['Asesor C', '8 / 10'], ['Asesor B', '5 / 10'], ['Asesor A', '5 / 10'], ['Asesor D', '0 / 10']],
    'primero el de más pólizas aunque tenga la menor producción; con las mismas, el de más producción');
  assert.match($('mbody').innerHTML, /Van en orden de ventas \(pólizas\), de mayor a menor\./);

  $('mbody').oyentes.click.forEach((f) => f({ target: { dataset: {}, closest: (s) => (s === '[data-cc]' ? { dataset: { cc: S } } : null) } }));
  assert.deepEqual(orden(), [['Asesor B', '3 / 10'], ['Asesor A', '1 / 10']], 'Salud para ti: igual (asesor_a produce más y va segundo)');
});

test('Aptos y contactos: columna «Contactos» (Contacto = 1 en Códigos) y las dos efectividades', async () => {
  await montar();
  const html = aptos(), T = porAsesor(html);
  assert.match(html, /<h3>👥 Contactos, aptos y efectividad por asesor<\/h3>/);
  assert.deepEqual(T.Agente, ['Contactos', 'Aptos', 'Ventas (pólizas)', 'Efectividad de aptos', 'Efectividad de contacto']);
  // asesor_a: oct Odonto 5+5+10, oct Salud 1+3, nov 2+8 = 34 contactos; aptos 5+5+1+2 = 13; pólizas 5+1+2 = 8.
  assert.deepEqual(T['Asesor A'], ['34', '13', '8', '61,54%', '23,53%']);
  assert.deepEqual(T['Asesor B'], ['13', '8', '8', '100,00%', '61,54%']);
  assert.deepEqual(T['Asesor C'], ['40', '40', '8', '20,00%', '20,00%'], '«Cliente Prospecto» es el mismo código que «cliente prospecto»; un resultado sin código no cuenta');
  assert.deepEqual(T['Asesor D'], ['0', '0', '0', '—', '—'], 'sin contactos ni aptos no se divide por cero');
  assert.deepEqual(T['Total · 4 asesores'], ['87', '61', '24', '39,34%', '27,59%']);
  assert.match(html, /Efectividad de aptos<\/b> = ventas ÷ aptos · <b>Efectividad de contacto<\/b> = ventas ÷ contactos/);
});

test('Aptos y contactos: respetan los filtros de meses, resultado, campaña y agente', async () => {
  const $ = await montar();
  desmarcar('mf', '2026-11');
  assert.deepEqual(porAsesor(aptos())['Asesor A'], ['24', '11', '6', '54,55%', '25,00%'], 'sin noviembre');
  desmarcar('vf', 'venta_devuelta');
  assert.deepEqual(porAsesor(aptos())['Asesor B'], ['13', '8', '5', '62,50%', '38,46%'], 'el resultado de validación solo cambia las ventas, como antes');
  $('cf').value = O;
  assert.deepEqual(porAsesor(aptos())['Asesor A'], ['20', '10', '5', '50,00%', '25,00%'], 'solo Odontológico');
  $('ra').value = 'asesor_c';
  const T = porAsesor(aptos());
  assert.deepEqual(Object.keys(T), ['Agente', 'Asesor C', 'Total · 1 asesor']);
});

test('«Contacto» sale de Códigos: si cambia ahí, cambia el cuadro', async () => {
  await montar({ tip: CODIGOS.map((r) => (r[1] === 'contesta_otra_persona' ? Object.assign(r.slice(), { 3: '0' }) : r)) });
  assert.deepEqual(porAsesor(aptos())['Asesor A'], ['13', '13', '8', '61,54%', '61,54%']);
});

test('va por el generador (no a mano) y el botón dice lo mismo que el cuadro', () => {
  const gen = fs.readFileSync(path.join(RAIZ, 'scripts', 'sura', 'generar-televentas.js'), 'utf8');
  const pub = fs.readFileSync(RUTA_APP, 'utf8');
  for (const s of ['X.sort((a,b)=>b.v-a.v||b.p-a.p||', '<b>Efectividad de contacto</b> = ventas ÷ contactos']) {
    assert.ok(gen.includes(s) && pub.includes(s), s);
  }
  assert.equal(pub.split('👥 Contactos, aptos y efectividad por asesor').length - 1, 2, 'botón y título');
  assert.ok(!pub.includes('👥 Aptos y efectividad por asesor'));
});
