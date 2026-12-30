// tickets-soporte-pantalla-30dic.test.js — 30/12/2026: la pestaña «Soporte» en el navegador (public/js/tickets-soporte.js), con una página de mentira.
// Datos inventados. Lo que decide el servidor está en tickets-soporte-30dic.test.js.
'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const vm = require('node:vm');

const PUB = path.join(__dirname, '..', '..', 'public');
const lee = (f) => fs.readFileSync(path.join(PUB, f), 'utf8');
const INDEX = lee('index.html');
const CODIGO = ['js/tickets-logic.js', 'js/tickets-soporte-logic.js', 'js/tickets-soporte.js'].map(lee).join('\n;\n');

// Una página con los elementos tks-* del index.html de verdad: si falta uno, la prueba falla.
function pagina(contesta) {
  const nodos = {}, radios = {}, pedidos = [], relojes = [], campana = [];
  const nodo = (id) => { const c = new Set(), o = {}; return { id, value: '', textContent: '', innerHTML: '', dataset: {}, files: [], style: {}, offsetParent: {}, _o: o,
    classList: { add: (x) => c.add(x), remove: (x) => c.delete(x), contains: (x) => c.has(x), toggle: (x, si) => (si ? c.add(x) : c.delete(x)) },
    addEventListener: (t, f) => { o[t] = f; }, focus() { this.conFoco = true; }, reset() { for (const k of Object.keys(radios)) delete radios[k]; }, removeAttribute(k) { delete this[k]; }, appendChild() {} }; };
  for (const [, id] of INDEX.matchAll(/id="((?:tks-|tk-|modal-tickets)[\w-]*)"/g)) nodos[id] = nodo(id);
  const ctx = vm.createContext({ console, encodeURIComponent, URL, _tk: { tab: 'soporte' }, API_BASE: '/api', apiHeaders: () => ({}), friendlyHttpError: (s) => 'Error ' + s,
    document: { getElementById: (id) => nodos[id] || null, querySelector: (q) => { const n = q.match(/name="tks-([a-z]+)"/)[1]; return radios[n] ? { value: radios[n] } : null; }, createElement: () => nodo('x'), body: nodo('body') },
    setTimeout: (f, ms) => { relojes.push({ f, ms }); return relojes.length; }, clearTimeout: (n) => { if (relojes[n - 1]) relojes[n - 1].quitado = true; },
    apiRequest: async (m, r, b) => { pedidos.push([m, r, b]); const x = contesta(m, r, b); if (x instanceof Error) throw x; return x; },
    withButtonLoading: async (b, t, f) => f(), showToast: (t) => { ctx.dicho = t; }, _tkError: (t) => { ctx.error = t; }, _tkPintarContador: () => {}, _tkLeerBase64: async () => 'QUJD',
    notifRegistrar: () => {}, notifRecibir: (k, d) => { campana.push([k, d.n]); }, ticketsAbrir: () => {} });
  vm.runInContext(CODIGO, ctx);
  const espera = () => relojes.filter((r) => !r.quitado && r.ms >= 60000).map((r) => r.ms / 60000);
  return { ctx, nodos, radios, pedidos, campana, espera, e: (id) => nodos['tks-' + id], oculto: (id) => nodos['tks-' + id].classList.contains('hidden') };
}
const T = (x) => ({ id: 1, problema: 'DIADEMA', puede: 'A_MEDIAS', varios: false, prioridad: 'ALTA', estado: 'NUEVO', descripcion: 'No se oye', paraNombre: 'Ana Prueba', suyo: true, paraMi: true, foto: false, version: 1, createdAt: '2026-12-30T15:00:00.000Z', ...x });
const detalle = (x, mas) => ({ ticket: T(x), comentarios: [], atiende: false, ...mas });
const mios = (n, abiertos) => ({ mios: { n, ultimo: 5, abiertos } });
const tick = () => new Promise((r) => setImmediate(r));

test('al entrar no hay consultas nuevas; después pregunta solo a quien le sirve', () => {
  const caso = (r) => { const p = pagina(() => ({})); p.ctx.soporteAlEntrar(r); return [p.pedidos.length, p.espera(), p.campana.map((x) => x.join(':'))]; };
  assert.deepEqual(caso({ soporte: false }), [0, [], []], 'un cliente: nada');
  assert.deepEqual(caso({ soporte: true, avisos: mios(0, 0) }), [0, [], []], 'un empleado sin pedidos: nada');
  assert.deepEqual(caso({ soporte: true, avisos: mios(1, 1) }), [0, [5], ['soporte_mios:1']], 'con un pedido abierto: cada 5 minutos');
  assert.deepEqual(caso({ soporte: true, atiende: true, avisos: { bandeja: { n: 3, ultimo: 9 }, ...mios(0, 0) } }), [0, [2], ['soporte:3']], 'Sistemas: cada 2 minutos');
});

test('la campana baja a cero cuando ya no queda nada, y al salir no sigue preguntando', () => {
  const p = pagina(() => ({}));
  p.ctx.soporteAlEntrar({ soporte: true, avisos: mios(1, 1) });
  p.ctx._tksAvisos(mios(0, 0));
  assert.deepEqual(p.campana.map((x) => x.join(':')), ['soporte_mios:1', 'soporte_mios:0']);
  assert.deepEqual([p.espera(), p.ctx.soportePendientes()], [[], 0]);
  p.ctx._tksAvisos(mios(0, 1)); assert.deepEqual(p.espera(), [5]);
  p.ctx.soporteAlSalir(); assert.deepEqual(p.espera(), []);
});

test('quien no ha pedido nada llega al formulario, sin una lista a la cual volver', async () => {
  let lista = [];
  const p = pagina((m, r) => (r === '/tickets/soporte/equipos' ? { equipos: [] } : { tickets: lista, atiende: false }));
  p.nodos['modal-tickets'].classList.add('show');
  p.ctx.soporteAlEntrar({ soporte: true, avisos: mios(0, 0) });
  p.ctx.soporteMostrar(); await tick(); await tick();
  assert.deepEqual([p.oculto('v-form'), p.oculto('v-lista'), p.oculto('form-volver'), p.oculto('equipo-caja')], [false, true, true, true]);
  assert.match(p.e('aviso').textContent, /contraseñas ni datos de pacientes/);
  lista = [T()]; p.ctx.soporteMostrar(); await tick();
  assert.deepEqual([p.oculto('v-lista'), p.oculto('form-volver')], [false, false]);
});

test('si la foto no pasa, el pedido ya quedó y se dice cómo seguir; el equipo y el compañero viajan bien', async () => {
  const p = pagina((m, r, b) => (r.endsWith('/foto') ? new Error('Se cortó.') : r === '/tickets/soporte/avisos' ? mios(0, 1) : m === 'POST' ? detalle() : r.endsWith('/equipos') ? { equipos: ['Diadema 40001'] } : detalle()));
  Object.assign(p.ctx, { createImageBitmap: async () => { throw new Error('no es una imagen'); } });
  p.ctx.soporteAlEntrar({ soporte: true, avisos: mios(0, 0) }); p.ctx.soportePedir(); await tick();
  assert.equal(p.oculto('equipo-caja'), false);
  const llena = (x) => { p.e('problema').value = 'DIADEMA'; p.e('desc').value = 'No se oye'; Object.assign(p.radios, { para: 'mi', puede: 'A_MEDIAS', varios: 'no' }, x); p.e('equipo').value = 'Diadema 40001'; };
  llena(); p.e('foto').files = [{ name: 'IMG.jpg', type: 'image/jpeg', size: 10 }];
  await p.ctx._tksEnviar({ preventDefault() {} });
  assert.deepEqual(JSON.parse(JSON.stringify(p.pedidos.find((x) => x[0] === 'POST')[2])), { problema: 'DIADEMA', puede: 'A_MEDIAS', varios: false, descripcion: 'No se oye', equipo: 'Diadema 40001' });
  assert.match(p.ctx.error, /le llegó a Sistemas, pero la foto no: Se cortó\. Agrégala/);
  assert.deepEqual([p.oculto('v-detalle'), p.oculto('foto-agregar')], [false, false]);
  // Una foto que no sirve se dice antes de enviar nada.
  p.pedidos.length = 0; llena(); p.e('foto').files = [{ name: 'a.pdf', type: 'application/pdf', size: 10 }]; await p.ctx._tksEnviar({ preventDefault() {} });
  assert.deepEqual([p.pedidos.length, p.ctx.error], [0, 'La foto debe ser JPG, PNG o WEBP']);
  // A nombre de otro: su cuenta, y nunca un equipo propio.
  p.e('foto').files = []; llena({ para: 'otro' }); await p.ctx._tksEnviar({ preventDefault() {} }); assert.match(p.ctx.error, /elígelo de la lista/);
  p.ctx._tks.para = { id: 7, nombre: 'Bruno Prueba' }; p.ctx._tksPara(); assert.equal(p.oculto('equipo-caja'), true); await p.ctx._tksEnviar({ preventDefault() {} });
  const b = p.pedidos.find((x) => x[0] === 'POST')[2]; assert.deepEqual([b.paraId, b.equipo], [7, undefined]);
});

test('lo que se está escribiendo no se pierde al guardar otra cosa del mismo pedido', async () => {
  const p = pagina((m) => detalle({ estado: 'EN_PROCESO' }, { atiende: true, responsables: [], historial: [] }));
  await p.ctx.soporteAbrirDetalle(1);
  p.e('resp').value = 'Voy para allá'; p.e('g-estado').value = 'ESPERANDO'; p.e('g-prioridad').value = 'ALTA'; p.e('g-responsable').value = '';
  await p.ctx.soporteGuardar();
  assert.deepEqual([p.pedidos.at(-2)[0], p.e('resp').value], ['PUT', 'Voy para allá']);
  await p.ctx.soporteComentar(); assert.equal(p.e('resp').value, '', 'al enviarlo sí se limpia');
  p.e('resp').value = 'a medias'; p.ctx.soporteVolver(); await p.ctx.soporteAbrirDetalle(1); assert.equal(p.e('resp').value, '', 'y no pasa a otro pedido');
});

test('la foto es del pedido que está abierto, y al salir no queda', async () => {
  const p = pagina((m, r) => detalle({ id: Number(r.split('/')[3]) || 1, foto: true }));
  let suelta; p.ctx.fetch = () => new Promise((ok) => { suelta = () => ok({ ok: true, blob: async () => ({ type: 'image/jpeg' }) }); });
  await p.ctx.soporteAbrirDetalle(1); const primera = suelta;
  await p.ctx.soporteAbrirDetalle(2); primera(); await tick(); await tick();
  assert.equal(p.e('foto-img').src, undefined, 'la del primero llegó tarde: no se muestra');
  suelta(); await tick(); await tick(); assert.equal(p.e('foto-img').src, 'data:image/jpeg;base64,QUJD');
  p.ctx.soporteAlSalir();
  assert.deepEqual([p.e('foto-img').src, p.ctx._tks.foto, p.ctx._tks.detalle, p.e('det-desc').textContent, p.e('g-responsable').textContent], [undefined, null, null, '', '']);
});

test('la tarjeta del menú: el equipo encuentra el soporte; a un cliente no se le nombra', () => {
  const D = require('../../public/js/dashboards-logic.js'), sub = (rol, admin, sin) => (D.dashTarjetasEntrada(rol, admin, false, sin).find((t) => t.key === 'tickets') || {}).sub;
  for (const r of ['ASESOR', 'SUPERVISOR', 'CALIDAD', 'REPORTES', 'GERENCIA', 'GESTION_HUMANA', 'SISTEMAS', 'INVENTARIO', 'AUX_ADMIN']) assert.match(sub(r, false), /soporte a Sistemas/, r);
  assert.match(sub(null, true), /soporte a Sistemas/);
  assert.deepEqual([sub('CLIENTES_DASH', false), sub(undefined, false), sub('CLIENTES_DASH', false, true)], ['Reporta un problema, una pregunta o una idea', 'Reporta un problema, una pregunta o una idea', undefined]);
});

test('la bandeja abierta se pone al día sola cuando llega uno', async () => {
  const p = pagina(() => ({ tickets: [], atiende: true })); p.nodos['modal-tickets'].classList.add('show');
  const b = (ultimo) => ({ bandeja: { n: 1, ultimo }, ...mios(0, 0) });
  p.ctx.soporteAlEntrar({ soporte: true, atiende: true, avisos: b(0) }); assert.equal(p.pedidos.length, 0, 'al entrar, nada');
  p.ctx._tksAvisos(b(0)); assert.equal(p.pedidos.length, 0); p.ctx._tksAvisos(b(8)); assert.deepEqual(p.pedidos.map((x) => x[1]), ['/tickets/soporte']);
});

test('la pestaña y el formulario: qué se pregunta, y el aviso', () => {
  const panel = INDEX.slice(INDEX.indexOf('id="tk-panel-soporte"'), INDEX.indexOf('id="tks-v-detalle"'));
  for (const id of ['tks-problema', 'tks-desc', 'tks-foto', 'tks-equipo', 'tks-buscar']) assert.match(panel, new RegExp('<label[^>]*for="' + id + '"'), id);
  assert.deepEqual([...panel.matchAll(/<input type="radio" name="tks-(\w+)"[^>]*value="(\w+)"/g)].map((m) => m[1] + ':' + m[2]), ['para:mi', 'para:otro', 'puede:SI', 'puede:A_MEDIAS', 'puede:NO', 'varios:no', 'varios:si']);
  assert.match(panel, /id="tks-foto" accept="image\/jpeg,image\/png,image\/webp"/);
  assert.ok(INDEX.indexOf('tickets-soporte-logic.js') < INDEX.indexOf('js/tickets-soporte.js'));
  assert.doesNotMatch(lee('js/tickets-soporte.js'), /localStorage|sessionStorage|https?:\/\//);
});
