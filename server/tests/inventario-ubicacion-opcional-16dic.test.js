// inventario-ubicacion-opcional-16dic.test.js — pedido de Edwin (reunión del 16/12/2026): en el Inventario de sistemas,
// grupo «Ubicación», dejan de ser obligatorios SOLO «Motivo / novedad», «Fecha de retiro» y «Adicionales». Sede y
// Departamento siguen obligatorios, como todos los demás campos (la regla de su HTML: «Todos los campos son obligatorios»).
// El cambio lo hace scripts/gestion-humana/generar-inventario.js (UBICACION_OPCIONAL) y aquí se prueba lo GENERADO.
'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const app = fs.readFileSync(path.join(__dirname, '..', '..', 'public', 'gestion-humana', 'inventario-app.js'), 'utf8');
const { UBICACION_OPCIONAL } = require('../../scripts/gestion-humana/generar-inventario.js');
const OPCIONALES = ['motivo', 'fecharet', 'adicionales'];

function trozo(desde, hasta) {
  const a = app.indexOf(desde);
  assert.ok(a >= 0 && app.indexOf(desde, a + 1) < 0, 'una sola vez: ' + desde);
  const b = app.indexOf(hasta, a);
  assert.ok(b > a, 'después de ' + desde + ': ' + hasta);
  return app.slice(a, b + hasta.length);
}
// Los esquemas de verdad del archivo generado: S (los de hoy), LEG (los de sus hojas viejas) y buildSchema (los tipos
// que crea Sistemas en «Ajustes»).
function esquemas() {
  const codigo = trozo('function F(k,l,o={})', '\nconst KINDS=').replace(/\nconst KINDS=$/, '') + '\n' +
    trozo('const customField=', 'return sch}') + '\n;({S,LEG,buildSchema})';
  return vm.runInNewContext(codigo, { cap: (s) => s.charAt(0).toUpperCase() + s.slice(1) });
}
function todos() {
  const { S, LEG, buildSchema } = esquemas();
  const lista = [...Object.entries(S), ...Object.entries(LEG).map(([k, s]) => ['LEG.' + k, s])];
  for (const asig of [true, false]) lista.push(['tipo propio ' + (asig ? 'asignable' : 'no asignable'), buildSchema({ label: 'Celulares', one: 'celular', icon: 'celular', asig, fields: [{ k: 'xabc123', l: 'Línea', t: 'text' }] })]);
  return lista;
}
// La clase de cada casilla del formulario (openForm), tal cual el archivo generado.
const claseDe = (() => {
  const m = /<div class="f \$\{(f\.t!=='chk'\?\(f\.req\|\|!\(f\.opc\|\|INV_OPCIONALES\.includes\(f\.k\)\)\?'req':'opc'\):'')\} /.exec(app);
  assert.ok(m, 'la clase de las casillas del formulario');
  return vm.runInNewContext(`const INV_OPCIONALES=${JSON.stringify(OPCIONALES)};(f)=>${m[1]}`);
})();

test('el generador hace el cambio, y lo generado lo tiene una sola vez', () => {
  assert.equal(UBICACION_OPCIONAL.length, 4);
  for (const [antes, despues] of UBICACION_OPCIONAL) {
    assert.equal(app.split(despues).length - 1, 1, despues);
    assert.equal(app.split(antes).length - 1, despues.split(antes).length - 1, 'ya no queda el texto de antes: ' + antes);
  }
  assert.ok(app.includes("\nconst INV_OPCIONALES=['motivo','fecharet','adicionales'];\nfunction reqCheck(root){"));
  new vm.Script(app);
});

test('esas tres llaves solo están en los grupos «Ubicación», y cada «Ubicación» conserva Sede y Departamento obligatorios', () => {
  let ubicaciones = 0;
  const visto = new Set();
  for (const [sk, s] of todos()) {
    for (const [grupo, campos] of s.groups) {
      for (const f of campos) {
        if (OPCIONALES.includes(f.k)) { assert.equal(grupo, 'Ubicación', sk + ' · ' + f.k); visto.add(f.k); }
      }
      if (grupo !== 'Ubicación') continue;
      ubicaciones += 1;
      const clases = Object.fromEntries(campos.filter((f) => !f.hide).map((f) => [f.k, claseDe(f)]));
      assert.equal(clases.sede, 'req', sk + ': Sede');
      assert.equal(clases.operacion, 'req', sk + ': Departamento / operación');
      for (const k of OPCIONALES) if (k in clases) assert.equal(clases[k], 'opc', sk + ' · ' + k);
      assert.deepEqual(Object.keys(clases).filter((k) => clases[k] !== 'req').sort(), OPCIONALES.filter((k) => k in clases).sort(), sk + ': nada más es opcional');
    }
  }
  assert.deepEqual([...visto].sort(), [...OPCIONALES].sort(), 'las tres están en algún formulario');
  assert.ok(ubicaciones >= 9, 'torre, monitor, teclado, mouse, diadema, portátil, los 2 viejos y el tipo propio asignable: ' + ubicaciones);
});

// Desde el 28/12/2026 (Bryan) también es opcional lo de una torre o un todo en uno (`opc`): ver inventario-todo-en-uno-28dic.test.js.
test('fuera de «Ubicación» todo sigue obligatorio (también la «Novedad» de los tipos propios), menos lo de una torre', () => {
  for (const [sk, s] of todos()) {
    for (const [grupo, campos] of s.groups) {
      if (grupo === 'Ubicación') continue;
      for (const f of campos.filter((x) => !x.hide && x.t !== 'chk')) assert.equal(claseDe(f), f.opc && sk === 'torre' ? 'opc' : 'req', sk + ' · ' + grupo + ' · ' + f.k);
    }
  }
  assert.equal(claseDe({ k: 'administrable', t: 'chk' }), '', 'las casillas de sí/no, como antes');
});

test('si Sistemas marca uno de los tres «Obligatorio» en el editor de formularios, se vuelve a pedir', () => {
  for (const k of OPCIONALES) {
    assert.equal(claseDe({ k, t: 'text', req: 1 }), 'req', k);
    assert.equal(claseDe({ k, t: 'text', req: 0 }), 'opc', k + ' desmarcado');
  }
});

// reqCheck tal cual el archivo generado, con un formulario de mentira.
function validar(casillas) {
  const avisos = [];
  const f = (c) => {
    const clases = new Set(['f', c.clase]);
    const el = { id: 'i_' + c.k, value: c.valor, disabled: false, readOnly: false, placeholder: '', addEventListener() {}, focus() {} };
    return { classList: { add: (x) => clases.add(x), remove: (x) => clases.delete(x), contains: (x) => clases.has(x) }, offsetParent: {}, style: { display: '' },
      querySelector: (sel) => (sel === 'label' ? { textContent: c.l } : el), falta: () => clases.has('falta') };
  };
  const fs_ = casillas.map(f);
  const ok = vm.runInNewContext(trozo("const INV_OPCIONALES=", "return false}return true}") + '\n;reqCheck({})', { $$: () => fs_, toast: (m) => avisos.push(m) });
  return { ok, avisos, faltan: casillas.filter((c, i) => fs_[i].falta()).map((c) => c.k) };
}
const UBIC = (sede, operacion, req) => [
  { k: 'sede', l: 'Sede', clase: 'req', valor: sede },
  { k: 'operacion', l: 'Departamento / operación', clase: 'req', valor: operacion },
  { k: 'motivo', l: 'Motivo / novedad', clase: req ? 'req' : 'opc', valor: '' },
  { k: 'fecharet', l: 'Fecha de retiro', clase: 'opc', valor: '' },
  { k: 'adicionales', l: 'Adicionales', clase: 'opc', valor: '  ' },
];

test('al guardar: los tres vacíos ya no detienen el registro; Sede y Departamento vacíos, sí', () => {
  assert.deepEqual(validar(UBIC('Medellin', 'Sistemas')), { ok: true, avisos: [], faltan: [] });
  assert.deepEqual(validar(UBIC('', 'Sistemas')), { ok: false, avisos: ['Todos los campos con * son obligatorios. Falta: Sede.'], faltan: ['sede'] });
  assert.deepEqual(validar(UBIC('', '')), { ok: false, avisos: ['Todos los campos con * son obligatorios. Faltan: Sede, Departamento / operación.'], faltan: ['sede', 'operacion'] });
  assert.deepEqual(validar(UBIC('Medellin', 'Sistemas', true)), { ok: false, avisos: ['Todos los campos con * son obligatorios. Falta: Motivo / novedad.'], faltan: ['motivo'] }, 'marcado «Obligatorio»');
});
