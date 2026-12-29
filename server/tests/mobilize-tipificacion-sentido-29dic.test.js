// mobilize-tipificacion-sentido-29dic.test.js — MOBILIZE en el tablero nuevo, Tipificación (29/12/2026): como en Clínica Aurora, «Entrada o salida» va de
// primero y la lista de skills la sigue. Aquí ese filtro manda el tipo guardado de cada llamada (inbound, outbound_ma u otro), así que el servidor dice los
// skills de cada tipo con esa misma columna: la lista nunca ofrece uno sin nada, ni esconde uno que sí tenga. Ninguna cifra cambia. Datos inventados.
'use strict';
const { test, before } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { app, db, request, tokenFor, MASTER_PASSWORD } = require('./helpers');
const comparadorC = require('./helpers/mobilize-comparar-c');
const { plano, num } = comparadorC;

const C = 'MOBILIZE', AS = ['ANA INVENTADA', 'BETO INVENTADO', 'CARO INVENTADA'], TIPOS = ['inbound', 'outbound_ma', 'otro'];
let admin, X;
const get = async (u) => { const r = await request(app).get('/api' + u).set({ Authorization: 'Bearer ' + admin }); assert.equal(r.status, 200, u); return r.body; };
const opciones = (campana, canal = 'LLAMADAS') => get('/calidad/tipificacion/opciones?campana=' + encodeURIComponent(campana) + '&canal=' + canal);
const total = async (f) => (await get('/calidad/tipificacion/totales?campana=' + C + '&canal=LLAMADAS&desde=2026-10-01&hasta=2026-11-30' + Object.entries(f).filter((x) => x[1]).map(([k, v]) => '&' + k + '=' + encodeURIComponent(v)).join(''))).porTipo.total;

before(async () => {
  admin = await tokenFor('admin', MASTER_PASSWORD);
  const T = db.prepare("INSERT INTO tipificaciones (campana, canal, agente, fecha, hora, tipificacion, skill, tipoInteraccion, skillId, createdAt) VALUES (?,?,?,?,'09:00:00',?,?,?,?,'x')");
  // Como llegan: la entrada con su skill; la salida con «-» o con su nombre; una interna con «-»; y una de salida que sí trae el skill de una línea.
  const LL = [['SKILL SAC', 'inbound'], ['Skill Key Account', 'inbound'], ['-', 'outbound_ma'], ['LLAMADAS DE SALIDA', 'outbound_ma'], ['-', 'otro'], ['SKILL SAC', 'inbound'], ['Skill Key Account', 'outbound_ma']];
  for (const campana of [C, 'ORLANT', 'CLINICA AURORA', 'HOSPITAL LA MARIA - CASTILLA']) for (let k = 0; k < 210; k++) {
    const l = LL[k % LL.length]; T.run(campana, 'LLAMADAS', AS[k % 3], (k % 2 ? '2026-10-' : '2026-11-') + String(1 + (k * 5) % 28).padStart(2, '0'), 'MOTIVO ' + (k % 6), l[0], l[1], '1');
  }
  X = comparadorC({ pedir: (u) => get(u), periodos: ['2026-10', '2026-11'] });
});

test('los skills de cada tipo salen de la misma columna que usa el filtro: ninguno de más ni de menos', async () => {
  const op = await opciones(C);
  assert.deepEqual(op.skillsPorTipo, { inbound: ['SKILL SAC', 'Skill Key Account'], outbound_ma: ['LLAMADAS DE SALIDA', 'Skill Key Account'], otro: ['-'] });
  assert.deepEqual([...new Set(Object.values(op.skillsPorTipo).flat())].sort(), op.skills.slice().sort(), 'la lista completa es la de siempre');
  let todas = 0;
  for (const tipoInteraccion of TIPOS) {
    let suma = 0;
    for (const skill of op.skills) { const n = await total({ skill, tipoInteraccion }); suma += n; assert.equal(n > 0, op.skillsPorTipo[tipoInteraccion].includes(skill), skill + ' ' + tipoInteraccion); }
    assert.equal(suma, await total({ tipoInteraccion }), 'la suma de la lista es el total de ' + tipoInteraccion); todas += suma;
  }
  assert.equal(todas, await total({}));
  // Las campañas que filtran con la regla de salida no lo llevan: su respuesta es la misma.
  for (const c of ['ORLANT', 'CLINICA AURORA', 'HOSPITAL LA MARIA - CASTILLA']) { const o = await opciones(c); assert.ok(!('skillsPorTipo' in o), c); assert.deepEqual(Object.keys(o.skillsPorSentido), ['entrada', 'salida'], c); }
});

const valores = (html) => [...html.matchAll(/<option value="([^"]*)"/g)].map((m) => m[1]);
const filtros = (html) => [...html.matchAll(/<span>([^<]*)<\/span><select data-oa-f="(\w+)">([\s\S]*?)<\/select>/g)].map((m) => ({ nombre: m[1], k: m[2], opciones: valores(m[3]) }));
const params = (u) => Object.fromEntries(new URLSearchParams(u.split('?')[1]));

test('«Entrada o salida» va de primero y la lista de skills la sigue; si el elegido no es de ese tipo, vuelve a «Todos»', async () => {
  const w = X.N.w; w.onUsarCampana(C);
  const T = w.OA_TIPOS.tipllam, op = await opciones(C), s = Object.assign({ tipo: 'tipllam', filas: op }, T.estado()), pintar = () => filtros(w.oaFiltrosHtml(s)), pide = () => params(plano(T.rutas(s))[0]);
  s.f.meses = ['2026-11'];
  assert.deepEqual(plano(pintar().map((x) => [x.nombre, x.k])), [['Entrada o salida', 'tipo'], ['Agente', 'agente'], ['Skill', 'skill']]);
  assert.deepEqual(plano(pintar()[0].opciones), ['', ...TIPOS]); assert.deepEqual(plano(pintar()[2].opciones), ['', ...op.skills], 'con «Todos», salen todos');
  for (const t of TIPOS) { s.f.tipo = t; assert.deepEqual(plano(pintar()[2].opciones), ['', ...op.skillsPorTipo[t]], t); assert.equal(pide().tipoInteraccion, t, 'manda lo mismo que hoy'); }
  // El elegido no es de salida: vuelve a «Todos» antes de pedir, y lo que se pide ya no lo lleva. El agente se queda.
  s.f.tipo = 'inbound'; s.f.skill = 'SKILL SAC'; s.f.agente = AS[1]; pintar(); assert.deepEqual([pide().skill, pide().agente], ['SKILL SAC', AS[1]]);
  s.f.tipo = 'outbound_ma'; pintar(); assert.equal(s.f.skill, ''); assert.equal(pide().skill, undefined); assert.equal(pide().agente, AS[1]);
  // Uno que está en los dos tipos se queda; con «Todos» vuelve la lista entera y el elegido sigue.
  s.f.skill = 'Skill Key Account'; s.f.tipo = 'inbound'; pintar(); assert.equal(s.f.skill, 'Skill Key Account');
  s.f.tipo = ''; assert.deepEqual(plano(pintar()[2].opciones), ['', ...op.skills]); assert.equal(s.f.skill, 'Skill Key Account');
  s.f.tipo = 'otro'; pintar(); T.limpiar(s); assert.deepEqual(plano(pintar()[2].opciones), ['', ...op.skills], '«Limpiar» la deja completa');
  // Una respuesta guardada antes de esta versión no trae los tipos: la lista sigue completa.
  const { skillsPorTipo, ...vieja } = op; assert.ok(skillsPorTipo); s.filas = vieja; s.f.tipo = 'inbound'; assert.deepEqual(plano(pintar()[2].opciones), ['', ...op.skills]);
});

test('ninguna cifra cambia: con cada tipo, skill y agente, lo mismo que el tablero de siempre', async () => {
  let n = 0;
  for (const meses of [[], ['2026-11'], ['2026-10', '2026-11']]) for (const tipo of ['', ...TIPOS]) {
    const op = await opciones(C), lista = tipo ? op.skillsPorTipo[tipo] : op.skills;
    for (const skill of ['', ...lista]) for (const agente of ['', AS[2]]) {
      const f = { meses, agente, skill, tipo }, V = await X.viejaTipificacion(f), U = await X.nuevaTipificacion(f), que = JSON.stringify(f);
      assert.equal(U.s.f.skill, skill, 'el skill de la lista no se pierde ' + que); assert.deepEqual(U.tarjetas, V.tarjetas, que); assert.deepEqual(U.lista, V.lista, que); assert.equal(U.total, V.total, que); assert.deepEqual(U.hojas, V.hojas, que);
      if (!agente) assert.ok(U.total > 0, 'ningún skill de la lista sale vacío ' + que);
      assert.equal(U.lista.reduce((t, x) => t + num(x[1]), 0), U.total, que); n++;
    }
  }
  assert.ok(n > 60, String(n));
});

test('con el teclado: al cambiar la lista de skills, el foco sigue en «Entrada o salida»', () => {
  // El componente real (oaCrear) con una página mínima: se mira a qué casilla vuelve el foco cuando los filtros se pintan otra vez.
  const js = fs.readFileSync(path.join(__dirname, '..', '..', 'public', 'js', 'orlant-nuevo-aurora.js'), 'utf8'), enfocadas = [], oyentes = {}, piezas = {};
  const casilla = (sel) => piezas[sel] || (piezas[sel] = { sel, innerHTML: '', open: false, value: '', focus() { enfocadas.push(sel); }, setAttribute() {}, getAttribute: () => null });
  const el = { className: '', innerHTML: '', isConnected: true, dataset: {}, querySelector: casilla, querySelectorAll: () => [], contains: () => true, addEventListener: (ev, fn) => { oyentes[ev] = fn; } };
  const foco = (attr, v) => ({ getAttribute: (a) => (a === attr ? v : null) }), documento = { activeElement: null, createElement: () => el };
  const w = { console, document: documento, module: undefined, ON_PROPIAS: { prueba: { nombre: 'Prueba' } }, ON_DD_FLECHA: '', _onEsc: String, onMesTxt: String, ocPonerVerDatos() {}, onCampanaActual: () => C, _onSel: (a, v) => '[' + a + '="' + v + '"]' };
  w.window = w; vm.createContext(w); vm.runInContext(js, w);
  let lista = 'todos';
  w.OA_TIPOS.prueba = { estado: () => ({}), hay: () => true, meses: () => ['2026-11'], filtros: (s) => { lista = s.f.tipo || 'todos'; return '<select data-oa-f="tipo"></select><select data-oa-f="skill">' + lista + '</select>'; }, cuerpo: () => '' };
  const app = w.oaCrear('prueba'); app.estado.filas = {}; app.mostrar(); assert.deepEqual(enfocadas, [], 'al abrir no se mueve el foco');
  documento.activeElement = foco('data-oa-f', 'tipo'); oyentes.change({ target: { dataset: { oaF: 'tipo' }, value: 'inbound', type: 'select-one' } });
  assert.equal(lista, 'inbound'); assert.deepEqual(enfocadas, ['[data-oa-f="tipo"]']);
  // Un mes, como siempre: vuelve a su casilla. Y si nada cambió, no se toca.
  documento.activeElement = foco('data-oa-mes', '2026-11'); app.estado.f.tipo = 'otro'; app.mostrar(); assert.deepEqual(enfocadas.slice(1), ['[data-oa-mes="2026-11"]']);
  app.mostrar(); assert.equal(enfocadas.length, 2);
});
