'use strict';
// 15/12/2026: arreglos de la revisión de la Malla de turnos. El más serio: «Mi malla», abierta desde Calidad, salía encima
// pero inerte (no bajaba, la X no respondía y Escape no la cerraba): había que recargar la página.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const PUB = path.join(__dirname, '..', '..', 'public');
const leer = (f) => fs.readFileSync(path.join(PUB, f), 'utf8');
const mh = require('../../public/js/motion-helpers.js');
const CV = require('../../public/js/cerrar-ventanas.js');

// La Malla real (malla-logic.js + malla.js) con un DOM mínimo y un apiRequest que responde cuando la prueba quiere.
function montar() {
  const els = {};
  const el = (id) => els[id] || (els[id] = { id, value: '', textContent: '', innerHTML: '', title: '', _c: new Set(['hidden']),
    classList: { add: (c) => els[id]._c.add(c), remove: (c) => els[id]._c.delete(c), contains: (c) => els[id]._c.has(c), toggle: (c, v) => { if (v) els[id]._c.add(c); else els[id]._c.delete(c); } },
    setAttribute() {}, focus() {} });
  const pedidos = [], pintadas = [], cerradas = [];
  const ctx = { console, setTimeout, Promise, encodeURIComponent, document: { getElementById: el }, window: {},
    esc: String, showToast() {}, openModal() {}, closeModal: (id) => cerradas.push(id),
    apiRequest: (m, ruta) => new Promise((ok, mal) => pedidos.push({ ruta, semana: (ruta.match(/semana=([^&]+)/) || [])[1], ok, mal })) };
  vm.createContext(ctx);
  vm.runInContext(leer('js/malla-logic.js') + '\n' + leer('js/malla.js'), ctx);
  ctx.mallaCalPintar = () => pintadas.push(ctx._ml.datos.semana);
  Object.assign(ctx._ml, { campana: 'A', semana: '2026-12-14', actual: '2026-12-14' });
  el('ml-campana').value = 'A';
  return { ctx, el, pedidos, pintadas, cerradas };
}
const datos = (semana) => ({ semana, campana: 'A', grupos: [], asesoras: [], festivos: [], novedades: [], puedeEditar: true });
const espera = () => new Promise((r) => setTimeout(r, 5));

test('«Mi malla» está entre los diálogos con foco propio: deja de quedar inerte sobre Calidad y Escape la cierra', () => {
  assert.equal(typeof mh.MOTION_DIALOGOS_SIMPLES['modal-malla-mia'], 'function');
  assert.equal(mh.esVentanaModulo('modal-malla-mia'), false, 'no es una ventana de módulo: Escape sí la cierra');
  const antes = global.closeModal, cerradas = [];
  global.closeModal = (id) => cerradas.push(id);
  try { mh._modalesEsc()['modal-malla-mia'](); } finally { global.closeModal = antes; }
  assert.deepEqual(cerradas, ['modal-malla-mia']);
  assert.match(leer('index.html'), /id="cal-btn-mi-malla" data-onclick="mallaMiaAbrir\(\)"/, 'se abre desde dentro de Calidad');
});

test('el aviso de versión nueva no queda inerte («Recargar ahora» responde con una ventana abierta)', () => {
  assert.match(leer('js/motion-helpers.js'), /h\.id === 'toast' \|\| h\.id === 'version-nueva-aviso' \|\|/);
});

test('cambiar de semana rápido: una respuesta atrasada no pinta la semana que no es', async () => {
  const { ctx, pedidos, pintadas } = montar();
  ctx.mallaMoverSemana(1); ctx.mallaMoverSemana(1);
  assert.deepEqual(pedidos.map((p) => p.semana), ['2026-12-21', '2026-12-28']);
  pedidos[1].ok(datos('2026-12-28')); await espera();
  pedidos[0].ok(datos('2026-12-21')); await espera();
  assert.deepEqual(pintadas, ['2026-12-28']);
  assert.equal(ctx._ml.datos.semana, ctx._ml.semana, 'lo que se edita es la semana del título');
});

test('un error atrasado no borra la semana buena; un error de la última sí avisa y quita lo de la semana anterior', async () => {
  const { ctx, el, pedidos } = montar();
  ctx.mallaMoverSemana(1); ctx.mallaMoverSemana(1);
  pedidos[1].ok(datos('2026-12-28')); await espera();
  pedidos[0].mal(new Error('tarde')); await espera();
  assert.equal(ctx._ml.datos.semana, '2026-12-28');
  assert.equal(el('ml-error').textContent, '');
  el('ml-novedades').classList.remove('hidden'); el('ml-festivos').classList.remove('hidden');
  ctx.mallaMoverSemana(1); pedidos[2].mal(new Error('sin red')); await espera();
  assert.equal(ctx._ml.datos, null);
  assert.equal(el('ml-error').textContent, 'sin red');
  assert.ok(el('ml-novedades').classList.contains('hidden') && el('ml-festivos').classList.contains('hidden'));
});

test('«Ir a la fecha»: escribir el año dígito por dígito no pide semanas que no existen', () => {
  const { ctx, el, pedidos } = montar();
  for (const v of ['0002-12-25', '0020-12-25', '0202-12-25', '']) { el('ml-fecha').value = v; ctx.mallaIrAFecha(); }
  assert.equal(pedidos.length, 0);
  el('ml-fecha').value = '2026-12-25'; ctx.mallaIrAFecha();
  assert.deepEqual(pedidos.map((p) => p.semana), ['2026-12-21']);
});

test('cerrar sesión o vencer «Ver como» cierra primero el panel de un día, sin preguntar', () => {
  assert.equal(CV.CERRAR_VENTANAS_FUNCIONES['modal-malla'], 'mallaCerrarSinPreguntar');
  const { ctx, cerradas } = montar(), orden = [];
  ctx._mcCerrarPanel = (forzar) => { orden.push(['panel', forzar]); return true; };
  const closeModal = ctx.closeModal; ctx.closeModal = (id) => { orden.push(['ventana', id]); closeModal(id); };
  ctx.mallaCerrarSinPreguntar();
  assert.deepEqual(orden, [['panel', true], ['ventana', 'modal-malla']]);
  assert.deepEqual(cerradas, ['modal-malla']);
});

test('panel: Esc se atiende en el teclado, Enter en «Buscar» no guarda, un doble toque no repite y avisa lo que falta', () => {
  const js = leer('js/malla-cal.js');
  assert.match(js, /if \(ev\.key === 'Escape'\) \{ ev\.preventDefault\(\); _mcCerrarPanel\(false\); \}/);
  assert.match(js, /ev\.key === 'Enter' && ev\.target && ev\.target\.id === 'mc-buscar'\) ev\.preventDefault\(\)/);
  assert.match(js, /tipo === 'persona' && !_mc\.ocupado/);
  assert.match(js, /\.finally\(function \(\) \{ _mc\.ocupado = false; \}\)/);
  assert.match(js, /if \(p\.tipo === 'persona'\) return JSON\.stringify\(_mcLeerPersona\(\)\)/);
  assert.match(js, /Escribe a qué hora empieza o quita la marca/);
});

test('la X sigue a la vista al bajar: la Malla en tableta y escritorio, y «Mi malla» en todo ancho', () => {
  const css = leer('css/styles.css');
  assert.match(css, /@media \(min-width:601px\)\{\s*#modal-malla \.tk-cerrar\{position:sticky;top:-22px;right:auto;display:block;margin:-22px -22px -22px auto;/);
  assert.match(css, /#modal-malla-mia \.tk-cerrar\{position:sticky;top:-22px;right:auto;display:block;margin:-22px -22px -22px auto;/);
  assert.match(css, /@media \(max-width:600px\)\{\s*#modal-malla-mia \.tk-cerrar\{top:-12px;margin:-12px -2px -32px auto;/);
  // Los márgenes salen del padding de la ventana: si cambia, la X se corre.
  assert.match(css, /\n\.modal\{[^}]*padding:32px 32px 26px/);
  assert.match(css, /@media \(max-width:600px\)\{\s*\.modal-malla\{padding:22px 12px\}/);
});
