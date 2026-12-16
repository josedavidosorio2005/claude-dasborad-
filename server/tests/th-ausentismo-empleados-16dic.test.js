// th-ausentismo-empleados-16dic.test.js — pedido de Edwin (reunión del 16/12/2026): Talento humano › Costos de ausentismo ›
// «Registrar evento» busca la persona en los EMPLEADOS creados, por nombre o por cédula, y llena nombre, cédula y cargo de
// su ficha; área y tipo de trabajador, del último evento de esa persona (decisión del usuario: la ficha no los tiene).
// Causa, diagnóstico y días siguen a mano. Antes solo buscaba en los eventos ya registrados y la cédula no buscaba nada.
// Ejecuta el formulario de lo GENERADO (public/gestion-humana/talento-humano-app.js) en una VM, con un DOM de mentira.
// Personas, cédulas y cargos INVENTADOS.
'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const APP = fs.readFileSync(path.join(__dirname, '..', '..', 'public', 'gestion-humana', 'talento-humano-app.js'), 'utf8');
const { AUSENTISMO_EMPLEADOS } = require('../../scripts/gestion-humana/th-ausentismo-empleados.js');
const trozo = (a, b) => { const i = APP.indexOf(a); const j = APP.indexOf(b, i + 1); assert.ok(i >= 0 && j > i && APP.indexOf(a, i + 1) < 0, 'no encontré una sola vez ' + a); return APP.slice(i, j); };
const desescapar = (s) => s.replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');

const EMPLEADOS = () => [
  { id: 'e1', nombre: 'María Inventada Pérez', tipoId: 'CC', numId: '1000000001', cargo: 'Asesora inventada', centro: 'CENTRO INVENTADO', estado: 'Activo', salario: 1600000 },
  { id: 'e2', nombre: 'Pedro Inventado Ruiz', tipoId: 'CC', numId: '1.000.000.002', cargo: 'Coordinador inventado', estado: 'Retirado', salario: 2600000 },
  { id: 'e3', nombre: 'Ana Repetida', numId: '1000000003', cargo: 'Cargo de su contrato viejo', estado: 'Retirado' },
  { id: 'e4', nombre: 'Ana Repetida', numId: '1000000004', cargo: 'Cargo actual', estado: 'Activo' },
  { id: 'e5', nombre: 'Luis Doble', numId: '1000000005', cargo: 'Cargo A', estado: 'Activo' },
  { id: 'e6', nombre: 'Luis Doble', numId: '1000000006', cargo: 'Cargo B', estado: 'Activo' },
];
const EVENTOS = () => [
  { id: 'a1', fecha: '2026-03-01', trab: 'María Inventada Pérez', ced: '1000000001', cargo: 'Cargo de antes', area: 'Operativo', tipoT: 'Operativo', causa: 'Incapacidad', sub: 'Enfermedad general', dias: 2, sal: 1500000 },
  { id: 'a2', fecha: '2026-10-05', trab: 'Maria Inventada Perez', ced: '1.000.000.001', cargo: 'Cargo de antes', area: 'Administrativo', tipoT: 'Administrativo', causa: 'Incapacidad', sub: 'Enfermedad general', dias: 1, sal: 1500000 },
  { id: 'a3', fecha: '2026-11-20', trab: 'María Inventada Pérez', ced: '1000000001', area: 'Área anulada', tipoT: 'Tipo anulado', anulado: true, causa: 'Incapacidad', sub: '', dias: 1, sal: 1500000 },
  { id: 'a4', fecha: '2026-08-01', trab: 'Externa Inventada', ced: '1000000099', cargo: 'Cargo externo', area: 'Operativo', tipoT: 'Operativo', causa: 'Incapacidad', sub: '', dias: 1, sal: 1400000 },
];

// El formulario de la app, con un DOM de mentira: cada vez que la app pinta (.mb), se leen sus casillas del HTML.
function formulario({ DB = EMPLEADOS(), AUS = EVENTOS() } = {}) {
  const els = {}, listas = {}, doc = { activeElement: null };
  const elemento = (id, value) => ({ id, value, onchange: null, oninput: null, focus() { doc.activeElement = this; } });
  const mb = {
    set innerHTML(html) {
      for (const k of Object.keys(els)) delete els[k];
      for (const [, attrs] of html.matchAll(/<input\b([^>]*)>/g)) {
        const a = Object.fromEntries([...attrs.matchAll(/([\w-]+)="([^"]*)"/g)].map((m) => [m[1], desescapar(m[2])]));
        if (a.id) els[a.id] = Object.assign(elemento(a.id, a.value || ''), { list: a.list });
      }
      for (const [, id, ops] of html.matchAll(/<select id="(\w+)">([\s\S]*?)<\/select>/g)) {
        const sel = /<option selected>([^<]*)<\/option>/.exec(ops);
        els[id] = Object.assign(elemento(id, sel ? desescapar(sel[1]) : ''), { opciones: [...ops.matchAll(/<option[^>]*>([^<]*)<\/option>/g)].map((m) => desescapar(m[1])) });
      }
      for (const [, id, t] of html.matchAll(/<textarea id="(\w+)"[^>]*>([\s\S]*?)<\/textarea>/g)) els[id] = elemento(id, desescapar(t));
      for (const k of Object.keys(listas)) delete listas[k];
      for (const [, id, ops] of html.matchAll(/<datalist id="(\w+)">([\s\S]*?)<\/datalist>/g)) listas[id] = [...ops.matchAll(/<option value="([^"]*)">([^<]*)/g)].map((m) => [desescapar(m[1]), desescapar(m[2])]);
    },
  };
  const ov = { querySelector: (s) => (s === '.mb' ? mb : { innerHTML: '' }) };
  const ctx = {
    DB, AUS, document: doc, ausCalc: () => null, cop: String, nf: String,
    AUSCFG: { div: 30, diasEmp: 2, pEmpInc: 66.67, pEPS: 66.67, pARL: 100, pOtras: 100, salAnual: { 2026: 1750905 } },
    AF: { id: null, fuente: 'Registro manual', fecha: '2026-12-16', trab: '', ced: '', cargo: '', area: '', tipoT: '', causa: '', sub: '', dias: '', det: '', sal: '' },
    $: (s) => (s === '#ovAus' ? ov : els[s.slice(1)] || null),
  };
  vm.createContext(ctx);
  vm.runInContext([trozo('const esc=', '\nconst today='), trozo('const AUS_CAUSAS=', '\nconst AUS_SUB='), trozo('const AUS_SUB=', '\n'),
    trozo('const ausU=', '\nfunction vAusentismo'), trozo('/* SinCo (Edwin, 16/12/2026): «Registrar evento»', '\nfunction ausGuardar(')].join('\n') + '\ndrawAF();', ctx);
  return {
    ctx, els, listas,
    escribir(id, valor) { const el = els[id]; el.value = valor; doc.activeElement = el; if (el.onchange) el.onchange(); },
    valores: () => Object.fromEntries([['trab', 'afTrab'], ['ced', 'afCed'], ['cargo', 'afCargo'], ['area', 'afArea'], ['tipoT', 'afTipo'], ['causa', 'afCausa'], ['sub', 'afSub'], ['dias', 'afDias'], ['sal', 'afSal']].map(([k, id]) => [k, els[id].value])),
  };
}

test('el generador hace el cambio y lo generado lo tiene una sola vez', () => {
  assert.equal(AUSENTISMO_EMPLEADOS.length, 5);
  for (const [antes, despues] of AUSENTISMO_EMPLEADOS) {
    assert.equal(APP.split(despues).length - 1, 1, despues.slice(0, 80));
    assert.equal(APP.split(antes).length - 1, despues.split(antes).length - 1, 'ya no queda el texto de antes: ' + antes.slice(0, 80));
  }
  const gen = fs.readFileSync(path.join(__dirname, '..', '..', 'scripts', 'gestion-humana', 'generar-talento-humano.js'), 'utf8');
  assert.ok(gen.includes("require('./th-ausentismo-empleados').AUSENTISMO_EMPLEADOS"), 'el generador lo aplica');
  new vm.Script(APP);
});

test('por nombre (sin tildes, en minúscula o con espacios de más): llena nombre, cédula y cargo de la ficha; área y tipo, de su último evento', () => {
  const f = formulario();
  f.escribir('afTrab', '  maria  inventada perez ');
  const v = f.valores();
  assert.deepEqual({ trab: v.trab, ced: v.ced, cargo: v.cargo, area: v.area, tipoT: v.tipoT },
    { trab: 'María Inventada Pérez', ced: '1000000001', cargo: 'Asesora inventada', area: 'Administrativo', tipoT: 'Administrativo' },
    'el último evento NO anulado (05/10), aunque su cédula tenga puntos y el nombre no tenga tildes');
  assert.deepEqual({ causa: v.causa, sub: v.sub, dias: v.dias }, { causa: '', sub: '', dias: '' }, 'causa, diagnóstico y días, a mano');
  assert.notEqual(v.sal, '1600000', 'el salario no sale de la ficha (solo nombre, cédula, cargo, área y tipo)');
});

test('por cédula (con o sin puntos): encuentra al empleado, también retirado; sin eventos, área y tipo quedan para elegir', () => {
  const f = formulario();
  f.escribir('afCed', '1000000002');
  const v = f.valores();
  assert.deepEqual({ trab: v.trab, ced: v.ced, cargo: v.cargo, area: v.area, tipoT: v.tipoT },
    { trab: 'Pedro Inventado Ruiz', ced: '1.000.000.002', cargo: 'Coordinador inventado', area: '', tipoT: '' });
  assert.deepEqual(f.els.afArea.opciones.slice(0, 3), ['Seleccione…', 'Operativo', 'Administrativo'], 'se elige a mano, como antes');
  const g = formulario();
  g.escribir('afCed', '1.000.000.001');
  assert.equal(g.valores().trab, 'María Inventada Pérez');
});

test('al cambiar de persona, área y tipo de la anterior no se quedan; lo elegido a mano sí', () => {
  const f = formulario();
  f.escribir('afTrab', 'María Inventada Pérez');
  assert.equal(f.valores().area, 'Administrativo');
  f.escribir('afCed', '1000000002'); // Pedro no tiene eventos
  assert.deepEqual([f.valores().trab, f.valores().area, f.valores().tipoT], ['Pedro Inventado Ruiz', '', '']);
  const g = formulario();
  g.els.afArea.value = 'Operativo'; g.els.afTipo.value = 'Administrativo'; // elegidos a mano antes del nombre
  g.escribir('afCed', '1000000002');
  assert.deepEqual([g.valores().area, g.valores().tipoT], ['Operativo', 'Administrativo']);
});

test('nombres repetidos: si uno solo está activo, es ese; si hay dos activos, no adivina', () => {
  const f = formulario();
  f.escribir('afTrab', 'Ana Repetida');
  assert.deepEqual([f.valores().ced, f.valores().cargo], ['1000000004', 'Cargo actual']);
  const g = formulario();
  g.escribir('afTrab', 'Luis Doble');
  assert.deepEqual([g.valores().ced, g.valores().cargo], ['', ''], 'la cédula lo resuelve');
  g.escribir('afCed', '1000000006');
  assert.deepEqual([g.valores().trab, g.valores().cargo], ['Luis Doble', 'Cargo B']);
});

test('lo de antes sigue: un nombre que no es de ningún empleado busca en los eventos; una cédula desconocida no cambia nada', () => {
  const f = formulario();
  f.escribir('afTrab', 'Externa Inventada');
  const v = f.valores();
  assert.deepEqual([v.ced, v.cargo, v.area, v.tipoT, v.sal], ['1000000099', 'Cargo externo', 'Operativo', 'Operativo', '1400000']);
  const g = formulario();
  const antes = g.els.afCed;
  g.escribir('afCed', '5555');
  assert.equal(g.els.afCed, antes, 'sin volver a pintar (como antes: la cédula no buscaba)');
  assert.deepEqual([g.valores().trab, g.valores().cargo, g.ctx.AF.ced], ['', '', '5555']);
});

test('las sugerencias: «Trabajador» trae a los empleados y a los de eventos; «Cédula», las de los empleados con su nombre', () => {
  const f = formulario();
  assert.equal(f.els.afTrab.list, 'dlT');
  assert.equal(f.els.afCed.list, 'dlCed');
  const nombres = f.listas.dlT.map(([v]) => v);
  for (const n of ['María Inventada Pérez', 'Pedro Inventado Ruiz', 'Ana Repetida', 'Luis Doble', 'Externa Inventada']) assert.ok(nombres.includes(n), n);
  assert.equal(nombres.filter((n) => n === 'Ana Repetida').length, 1, 'sin repetir');
  assert.deepEqual(f.listas.dlCed.find(([v]) => v === '1.000.000.002'), ['1.000.000.002', 'Pedro Inventado Ruiz (retirado)']);
  assert.equal(f.listas.dlCed.length, 6);
});
