// th-fichas-incompletas-17dic.test.js — pedido del usuario (17/12/2026): Talento humano › Alertas › «Fichas incompletas»
// revisa lo mismo que la ficha exige para guardar (validate(), una sola regla) y dice en cada empleado qué le falta. Antes
// usaba otra lista, que no miraba cesantías, talla, parentesco, RH, correo, dirección, cuenta ni fin del periodo de prueba.
// Ejecuta lo GENERADO (public/gestion-humana/talento-humano-app.js) en una VM. Personas y datos INVENTADOS.
'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const RAIZ = path.join(__dirname, '..', '..');
const APP = fs.readFileSync(path.join(RAIZ, 'public', 'gestion-humana', 'talento-humano-app.js'), 'utf8');
const { FICHAS_INCOMPLETAS } = require('../../scripts/gestion-humana/th-fichas-incompletas.js');
const trozo = (a, b) => { const i = APP.indexOf(a); const j = APP.indexOf(b, i + 1); assert.ok(i >= 0 && j > i && APP.indexOf(a, i + 1) < 0, 'no encontré una sola vez ' + a); return APP.slice(i, j); };

// La app con un DOM de mentira: $('#main') y compañía guardan el HTML que pinta.
function app(empleados = [], cfg = {}) {
  const els = {};
  const $ = (s) => (els[s] = els[s] || { innerHTML: '', classList: { add() {}, remove() {} }, querySelectorAll: () => [], querySelector: () => null });
  const ctx = {
    DB: empleados, $, els, structuredClone, setTimeout: () => 0, vacAlertas: () => ({ sinProg: [], acumulan: [] }),
    enPrueba: () => false, opTag: () => '', ini: () => '', antig: () => '', mesNac: () => '', cop: String, toast() {},
    today: () => new Date(2026, 11, 17), pd: (s) => (s ? new Date(s + 'T00:00:00') : null), days: (a, b) => Math.round((b - a) / 864e5), fmtD: String, iso: String,
    edad: (f) => 2026 - +String(f).slice(0, 4), activos: () => ctx.DB.filter((e) => e.estado !== 'Retirado'), L: {},
  };
  vm.createContext(ctx);
  vm.runInContext([trozo('const esc=', '\nconst today='), trozo('const TABS=', '/* ===================== ALMACENAMIENTO'),
    'let CFG=' + JSON.stringify({ cat: {}, dias: 15, diasVac: 30, meses: 2, ...cfg }) + ';',
    trozo('let EDIT=null,TAB=', 'let lastErrs={};'), 'let lastErrs={};', trozo('function drawState(){', '/* ===================== HISTORIAL DE CARGOS'),
    trozo('function alertas(){', '/* ===================== ADMINISTRATIVO'), trozo('function admFicha(){', 'function render0(){'),
    'Object.assign(this,{F,validate,faltantes,txtFalta,alertas,vAlertas,admFicha,openEmp,editar:(k,v)=>{EDIT[k]=v},barra:()=>drawPendBar(),pend:()=>PEND});'].join('\n'), ctx);
  return ctx;
}
const OBLIGATORIOS = app().F.filter((f) => f[5]).map((f) => f[0]);
let n = 0;
function completa(cambios = {}) {
  n += 1;
  const e = { id: 'e' + n, estado: 'Activo', num: n };
  app().F.forEach((f) => { if (f[5]) e[f[0]] = f[2] === 'date' ? '2026-03-02' : 'Inventado'; });
  return Object.assign(e, { nombre: 'Persona Inventada ' + n, numId: String(9000000000 + n), fNac: '1990-05-04', fFinPrueba: '2026-05-01', correo: 'p' + n + '@ejemplo.test', hijos: 0, salario: 1500000 }, cambios);
}
const plano = (x) => JSON.parse(JSON.stringify(x));
const claves = (ctx) => plano(ctx.alertas().incompletos.map(({ e, m }) => [e.id, m.map((x) => x.k)]));
const chips = (html) => [...html.matchAll(/<button class="pchip"[^>]*>([^<]*)<\/button>/g)].map((m) => m[1]);

test('una ficha completa no sale en la alerta (tampoco con 0 hijos)', () => {
  const ctx = app([completa(), completa()]);
  assert.deepEqual(claves(ctx), []);
  ctx.vAlertas();
  assert.match(ctx.els['#main'].innerHTML, /Fichas incompletas \(0\)/);
});

test('cualquier campo obligatorio vacío hace que la ficha salga, y solo por ese campo', () => {
  assert.ok(OBLIGATORIOS.length > 25);
  for (const k of ['cesantias', 'talla', 'parentesco', 'rh', 'correo', 'direccion', 'cuenta', 'fFinPrueba']) assert.ok(OBLIGATORIOS.includes(k), k);
  for (const k of OBLIGATORIOS) {
    for (const vacio of ['', '  ', null, undefined]) {
      const e = completa({ [k]: vacio });
      assert.deepEqual(claves(app([completa(), e])), [[e.id, [k]]], k);
    }
  }
});

test('la alerta y el guardado coinciden siempre: lo que marca una es lo que exige la otra', () => {
  const casos = [completa({ talla: '', rh: '' }), completa({ fFinPrueba: '2026-01-01' }), completa({ correo: 'sin-arroba' }), completa({ salario: 0 }), completa({ fNac: '2020-01-01' }),
    completa({ numId: '777' }), completa({ numId: '777' }), completa(), { id: 'vacia', estado: 'Activo' }];
  const ctx = app(casos);
  const marcadas = new Map(claves(ctx));
  for (const e of casos) assert.deepEqual((marcadas.get(e.id) || []).slice().sort(), Object.keys(ctx.validate(e)).sort(), e.id);
  assert.equal(marcadas.size, 8);
  assert.equal(claves(ctx)[0][0], 'vacia', 'primero la que más le falta');
});

test('un retirado no sale', () => {
  assert.deepEqual(claves(app([completa({ estado: 'Retirado', talla: '' })])), []);
});

test('dice qué le falta a cada empleado: el campo vacío por su nombre y el dato que no sirve con el motivo', () => {
  const ctx = app([completa({ talla: '', cesantias: '' }), completa({ fFinPrueba: '2026-01-01' })]);
  ctx.vAlertas();
  const html = ctx.els['#main'].innerHTML;
  assert.match(html, /Fichas incompletas \(2\)/);
  assert.match(html, /<th class="ns">Qué le falta<\/th>/);
  assert.deepEqual(chips(html), ['F.CESANTÍAS', 'TALLA', 'FECHA FIN PERIODO PRUEBA: No puede ser anterior al inicio del contrato']);
});

test('el motivo se escapa (trae el nombre de otra persona si el documento está repetido)', () => {
  const ctx = app([completa({ numId: '888', nombre: '<img src=x onerror=1>' }), completa({ numId: '888' })]);
  ctx.vAlertas();
  assert.ok(!/<img/.test(ctx.els['#main'].innerHTML));
});

test('«Completar» abre la ficha con los mismos pendientes y los quita al corregirlos', () => {
  const e = completa({ talla: '', fFinPrueba: '2026-01-01' });
  const ctx = app([e]);
  ctx.openEmp(e.id, true);
  assert.deepEqual(plano(ctx.pend()), ['fFinPrueba', 'talla']);
  assert.match(ctx.els['#empBody'].innerHTML, /class="f\s+pend" data-f="fFinPrueba"[\s\S]*?No puede ser anterior al inicio del contrato/);
  assert.match(ctx.barra(), /Faltan <b>2<\/b>/);
  ctx.editar('talla', 'M');
  assert.deepEqual(chips(ctx.barra()), ['FECHA FIN PERIODO PRUEBA: No puede ser anterior al inicio del contrato']);
  ctx.editar('fFinPrueba', '2026-05-01');
  assert.match(ctx.barra(), /Ya se completaron todos/);
  ctx.openEmp(e.id);
  assert.equal(ctx.pend(), null, 'abierta con «Editar» no marca pendientes');
});

test('la lista vieja guardada en la configuración no cambia nada, y «Ficha completa» muestra lo que exige la ficha', () => {
  const e = completa({ talla: '' });
  const ctx = app([e], { clave: ['nombre'] });
  assert.deepEqual(claves(ctx), [[e.id, ['talla']]]);
  const html = ctx.admFicha();
  assert.equal((html.match(/class="chk"/g) || []).length, OBLIGATORIOS.length);
  assert.ok(html.includes(OBLIGATORIOS.length + ' campos obligatorios') && html.includes('Fichas incompletas: 1'));
  assert.ok(!/type="checkbox"/.test(html), 'no hay casillas que prometan cambiar la regla');
});

// S8 (21/12/2026): el último paso del generador pasa los onclick=… a data-onclick=….
const { aData } = require('../../scripts/gestion-humana/th-acciones-csp');
test('una sola fuente de verdad: la segunda lista ya no existe, y el cambio vive en el generador', () => {
  assert.ok(!/\bCLAVE\b|CFG\.clave|setClave|setGrupo/.test(APP));
  for (const [antes, despues] of FICHAS_INCOMPLETAS) {
    if (despues) assert.equal(APP.split(aData(despues)).length - 1, 1, despues.slice(0, 80));
    assert.equal(APP.split(aData(antes)).length - 1, 0, 'ya no queda el texto de antes: ' + antes.slice(0, 80));
  }
  const gen = fs.readFileSync(path.join(RAIZ, 'scripts', 'gestion-humana', 'generar-talento-humano.js'), 'utf8');
  assert.ok(gen.includes("require('./th-fichas-incompletas').FICHAS_INCOMPLETAS"));
  new vm.Script(APP);
});
