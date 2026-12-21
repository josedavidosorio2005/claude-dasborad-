// sta-gestionados-mes-18dic.test.js — pedido de Edwin (17/12/2026): en Gestión STA, vista del asesor, «Gestionados» tiene un
// filtro por mes que abre en el mes actual (antes mostraba todo junto). El buscador por número sigue buscando en todos los meses.
// El cambio vive en scripts/orlant/generar-sta.js (el Gestion_STA.html de Edwin no se toca). Casos y personas INVENTADOS.
'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const RAIZ = path.join(__dirname, '..', '..');
const APP = fs.readFileSync(path.join(RAIZ, 'public', 'js', 'orlant-sta-app.js'), 'utf8');
const HTML_EDWIN = fs.readFileSync(path.join(RAIZ, 'docs', 'orlant', 'sta', 'Gestion_STA.html'), 'utf8');

const hoy = new Date();
const p2 = (n) => String(n).padStart(2, '0');
const MES = `${hoy.getFullYear()}-${p2(hoy.getMonth() + 1)}`;
const NOMBRE = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'][hoy.getMonth()];
const VIEJO = '2025-10'; // siempre anterior al mes actual

function elemento(id) {
  const clases = new Set();
  return { id, innerHTML: '', textContent: '', value: '', checked: false, disabled: false, style: {}, dataset: {},
    classList: { add: (c) => clases.add(c), remove: (c) => clases.delete(c), contains: (c) => clases.has(c), toggle: (c, on) => { const x = on === undefined ? !clases.has(c) : on; if (x) clases.add(c); else clases.delete(c); } },
    addEventListener() {}, focus() {}, select() {}, remove() {}, appendChild() {}, insertAdjacentHTML() {}, querySelector: () => elemento('x'), querySelectorAll: () => [] };
}
// Un <select> de verdad para lo que importa: value solo acepta una opción que exista.
function selector(id) {
  const e = elemento(id); let html = '', v = '';
  const opciones = () => [...html.matchAll(/<option value="([^"]*)"/g)].map((m) => m[1]);
  Object.defineProperty(e, 'innerHTML', { get: () => html, set: (x) => { html = x; v = opciones()[0] ?? ''; } });
  Object.defineProperty(e, 'value', { get: () => v, set: (x) => { v = opciones().includes(x) ? x : ''; } });
  return e;
}
function montar(casos, histCuenta = []) {
  const els = new Map([['agGestMes', selector('agGestMes')]]), $ = (id) => { if (!els.has(id)) els.set(id, elemento(id)); return els.get(id); };
  const raiz = { getElementById: $, addEventListener() {}, querySelectorAll: () => [], querySelector: (s) => $('sel:' + s) };
  const api = { estado: async () => ({ vista: 'asesor', yo: { id: 5, nombre: 'Asesora Inventada' }, config: { tipis: ['Agendado', 'No contesta'], efectivas: ['Agendado'] },
    agentes: [], cargas: [], casos: casos.map((c) => Object.assign({}, c)), histCuenta, rev: null }) };
  const ventana = {};
  const ctx = { window: ventana, console, setTimeout: () => 0, clearTimeout() {}, setInterval: () => 0, clearInterval() {}, addEventListener() {}, innerWidth: 1200, innerHeight: 800,
    document: { title: 'x', addEventListener() {}, removeEventListener() {}, body: { appendChild() {} }, createElement: () => elemento('a') } };
  vm.runInNewContext(APP + '\nthis.crear = staCrearApp;', ctx);
  const inst = ctx.crear(raiz, api, () => true, () => {});
  return { inst, app: ventana.STAapp, $ };
}
let n = 0;
const caso = (fg, c = {}) => { n += 1; return { _id: 'c' + n, _agente: '5', _estado: 'gestionado', _fg: fg, 'Numero Autorizacion': 'AUT-INV-' + n, _tipi: 'Agendado', _citas: 1, ...c }; };
const filas = (s) => (s.$('agGestTabla').innerHTML.match(/<tr><td class="nw">/g) || []).length;

test('el HTML de Edwin no se toca: el filtro lo pone el generador', () => {
  assert.doesNotMatch(HTML_EDWIN, /agGestMes/);
  assert.match(APP, /id=\\"agGestMes\\" aria-label=\\"Mes de las gestiones\\" data-onchange=\\"STAapp\.pintarGestionados\(\)\\"/);
});

test('abre en el mes actual: contador, efectividad y lista solo de ese mes', async () => {
  const s = montar([caso(MES + '-02T09:00:00'), caso(MES + '-03T10:00:00', { _tipi: 'No contesta', _citas: 0 }),
    caso(VIEJO + '-15T11:00:00'), caso(VIEJO + '-16T11:00:00'), caso(VIEJO + '-17T11:00:00'),
    caso(MES + '-04T08:00:00', { _agente: '9' })], // de otra asesora: nunca
  [{ numero: 'HIST-INV-1', tipi: 'Agendado', fg: VIEJO + '-20T08:00:00', citas: 1 }]); // del histórico, cuenta a su nombre
  await s.inst.iniciar();
  s.app.pintarGestionados();
  const sel = s.$('agGestMes');
  assert.equal(sel.value, MES);
  assert.match(sel.innerHTML, new RegExp(`^<option value="${MES}">${NOMBRE} ${MES.slice(0, 4)}</option><option value="${VIEJO}">Octubre 2025</option><option value="">Todos los meses</option>$`));
  assert.equal(s.$('cntGest').textContent, 2);
  assert.equal(filas(s), 2);
  assert.match(s.$('agResumen').innerHTML, /<small>Gestiones<\/small><b>2<\/b>/);
  // Otro mes, y «Todos los meses».
  sel.value = VIEJO; s.app.pintarGestionados();
  assert.equal(sel.value, VIEJO, 'repintar no vuelve al mes actual');
  assert.equal(s.$('cntGest').textContent, 4);
  assert.equal(filas(s), 4);
  sel.value = ''; s.app.pintarGestionados();
  assert.equal(s.$('cntGest').textContent, 6);
  assert.equal(filas(s), 6);
});

test('el buscador busca en todos los meses; un mes sin gestiones lo dice', async () => {
  const s = montar([caso(VIEJO + '-15T11:00:00', { 'Numero Autorizacion': 'AUT-BUSCADA-77' })]);
  await s.inst.iniciar();
  s.app.pintarGestionados();
  assert.equal(s.$('agGestMes').value, MES);
  assert.match(s.$('agGestTabla').innerHTML, /No tienes gestiones en este mes\./);
  s.$('agGestBuscar').value = 'buscada-77';
  s.app.pintarGestionados();
  assert.match(s.$('agGestTabla').innerHTML, /AUT-BUSCADA-77/);
  assert.equal(s.$('agGestInfo').textContent, '1 resultado');
});

test('sin ninguna gestión sigue el mensaje de siempre', async () => {
  const s = montar([]);
  await s.inst.iniciar();
  s.app.pintarGestionados();
  assert.match(s.$('agGestTabla').innerHTML, /Aún no has codificado casos\./);
});
