// inventario-revision-soportes-24dic.test.js — 24/12/2026 (v1.427.0): revisión a fondo de los soportes y del Inventario. Una prueba por arreglo; cada
// una falla sin él. Datos INVENTADOS. Corre los archivos que se sirven: los soportes, con la pantalla simulada de inventario-pantalla.js; el teclado
// (inventario-teclado.js), con una página de mentira armada aquí.
'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { PUB, espera, abrir, archivo } = require('./inventario-pantalla');

const PDF = Buffer.from('%PDF-1.4 ficha inventada');
const DATOS = { portatil: [{ id: 'p1', codigo: 'ALC-1', marcap: 'LENOVO', estado: 'Libre', propiedad: 'Alcom' }], log: [] };
const fila = (x) => ({ id: 's1', equipoId: 'p1', actual: 'p1', seccion: 'portatil', codigo: 'ALC-1', equipo: 'Portátil LENOVO', tipo: 'recibido', fecha: '2026-11-05', observacion: '', nombre: 'ficha.pdf', mime: 'application/pdf', bytes: 2048, subidoPor: 'Persona inventada', subidoAt: '2026-12-24T15:00:00.000Z', ...x });

// ── Excel ──
test('un Excel de una sola fila: la vista previa dice «1 fila», no «1 filas»', () => {
  const cifras = vm.runInNewContext('n = String; ' + /const cifras = (.+);\r?\n/.exec(fs.readFileSync(path.join(PUB, 'inventario-codigos.js'), 'utf8'))[1]);
  const dice = (...x) => cifras(...x).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
  assert.equal(dice(1, 1, 0), '1 fila = 1 cargada + 0 rechazadas');
  assert.equal(dice(3, 2, 1), '3 filas = 2 cargadas + 1 rechazada');
});

// ── Soportes ──
// Sube un archivo con el servidor lento y, mientras tanto, la persona hace otra cosa (`mientras`).
async function lento(mientras) {
  let soltar; const espere = new Promise((r) => { soltar = r; }), hay = [];
  const a = abrir(DATOS, async (m, r, c) => { if (m !== 'POST') return { soportes: hay.slice(), activos: true }; await espere; hay.push(fila({ id: c.id, nombre: c.nombre })); return hay.at(-1); });
  a.run("openDetail('portatil','p1')"); a.el('#sopSec').dataset.id = 'p1'; await espera();
  a.poner('#sopTipo'); a.run("ACT.sopAbrir('p1')"); await a.elegir(archivo('ficha.pdf', PDF)); a.el('#sopFecha').value = '2026-11-05';
  const subida = a.run("ACT.sopSubir('p1')"); await espera();
  a.el('#sopSubir').isConnected = false; // cerró la ventana: ese botón ya no está
  mientras(a); await espera();
  soltar(); await subida; await espera();
  assert.ok(a.avisos.includes('Soporte guardado.'));
  return a;
}
test('la ficha que se cierra y se vuelve a abrir mientras sube un soporte lo muestra al terminar; antes seguía diciendo que no tenía', async () => {
  const a = await lento((x) => { x.run("closeModal(); openDetail('portatil','p1')"); x.el('#sopSec').dataset.id = 'p1'; });
  assert.equal(a.el('#sopTitulo').textContent, 'Soportes (1)');
  assert.match(a.el('#sopLista').innerHTML, /ficha\.pdf/);
});
test('la vista «Soportes», abierta mientras sube uno, también lo muestra al terminar', async () => {
  const a = await lento((x) => x.run("closeModal(); go('soportes')"));
  assert.equal(a.el('#sopc').textContent, 'Un soporte');
  assert.match(a.el('#sopw').innerHTML, /ficha\.pdf/);
});
test('dos personas suben a la vez el mismo archivo al mismo equipo: queda uno, y a la otra se le dice; antes quedaban los dos', async () => {
  const E = require('../inv-estado'), SO = require('../inv-soportes'), db = new (require('better-sqlite3'))(':memory:');
  E.crearTablas(db); SO.crearTablas(db); require('../inv-codigos').crearTablas(db);
  assert.equal(E.guardar(db, { copia: true, cambios: { portatil: { valor: JSON.stringify(DATOS.portatil), version: 0 } } }, 'siembra').status, 200);
  let llegaron = 0, seguir; const los2 = new Promise((ok) => { seguir = ok; }); // los dos llegan al almacén antes de que el primero quede en la base
  const opts = { env: { ACTAS_S3_BUCKET: 'inventado' }, cliente: { send: async () => { llegaron += 1; if (llegaron === 2) seguir(); await los2; } } };
  const envio = (id) => SO.subir(db, { id, equipoId: 'p1', tipo: 'recibido', fecha: '2026-11-05', nombre: 'ficha.pdf', base64: PDF.toString('base64') }, id, opts);
  const [ana, luis] = await Promise.all([envio('ana'), envio('luis')]);
  assert.equal(ana.status, 201); assert.deepEqual(luis, { status: 409, error: 'Ese archivo ya está en los soportes de este equipo' });
  assert.deepEqual([(await envio('eva')).status, llegaron], [409, 2], 'uno que ya está ni se manda al almacén');
  assert.deepEqual(SO.listar(db).map((s) => s.subidoPor), ['ana']); db.close();
});
test('doble clic en «Subir soporte» mientras una foto se convierte: sube una vez; antes quedaba dos veces en el Historial', async () => {
  const hay = []; let envios = 0, listo;
  const a = abrir(DATOS, async (m, r, c) => { if (m !== 'POST') return { soportes: hay.slice(), activos: true }; envios += 1; await espera(2); if (!hay.some((x) => x.id === c.id)) hay.push(fila({ id: c.id, nombre: c.nombre })); return hay.find((x) => x.id === c.id); });
  a.run("openDetail('portatil','p1')"); a.el('#sopSec').dataset.id = 'p1'; await espera(); a.poner('#sopTipo'); a.run("ACT.sopAbrir('p1')");
  const lenta = archivo('foto.pdf', PDF), yaEsta = new Promise((ok) => { listo = ok; }), corte = lenta.slice.bind(lenta);
  lenta.slice = (x, y) => ({ arrayBuffer: async () => { await yaEsta; return corte(x, y).arrayBuffer(); } });
  await a.elegir(lenta); a.el('#sopFecha').value = '2026-11-05';
  const dos = [a.run("ACT.sopSubir('p1')"), a.run("ACT.sopSubir('p1')")]; await espera(); assert.equal(envios, 0, 'todavía se convierte');
  listo(); await Promise.all(dos); await espera(30);
  assert.deepEqual([envios, hay.length, a.dato().log.filter((l) => l.accion === 'Soporte subido').length], [1, 1, 1]);
  // Después se puede subir otro.
  a.run("ACT.sopAbrir('p1')"); await a.elegir(archivo('otra.pdf', PDF)); a.el('#sopFecha').value = '2026-11-05'; await a.run("ACT.sopSubir('p1')"); await espera(30); assert.equal(hay.length, 2);
});
test('un archivo de 0 bytes: dice que está vacío, no que «no es un PDF»', async () => {
  const a = abrir(DATOS, async () => ({ soportes: [], activos: true }));
  a.poner('#sopTipo'); a.run("openDetail('portatil','p1'); ACT.sopAbrir('p1')");
  await a.elegir(archivo('ficha.pdf', ''), archivo('otra.pdf', 'texto'));
  assert.match(a.el('#sopNota').innerHTML, /«ficha\.pdf» está vacío \(0 KB\)\. Vuelve a guardarlo o a descargarlo/);
  assert.match(a.el('#sopNota').innerHTML, /«otra\.pdf» no es un PDF, JPG ni PNG/);
});
test('un archivo que apenas pasa de 8 MB: no dice «pesa 8 MB y el máximo es 8 MB»', async () => {
  const a = abrir(DATOS, async () => ({ soportes: [], activos: true })), justo = Buffer.concat([PDF, Buffer.alloc(8 * 1024 * 1024 - PDF.length, 32)]);
  a.poner('#sopTipo'); a.run("openDetail('portatil','p1'); ACT.sopAbrir('p1')");
  await a.elegir(archivo('justo.pdf', justo), archivo('pasado.pdf', Buffer.concat([justo, Buffer.from(' ')])));
  assert.match(a.el('#sopNota').innerHTML, /«pasado\.pdf» pesa un poco más de 8 MB y el máximo es 8 MB/);
  assert.match(a.el('#sopEleg').innerHTML, /justo\.pdf/); assert.doesNotMatch(a.el('#sopNota').innerHTML, /justo/);
});
test('un nombre de archivo largo y sin espacios se parte en el Historial y en «Últimos movimientos»; antes se cortaba', () => {
  assert.match(fs.readFileSync(path.join(PUB, 'inventario-soportes.js'), 'utf8'), /#lw td,#mbody fieldset td\{overflow-wrap:break-word\}/);
});
test('teclado: al quitar un archivo, cancelar o no poder subir, el foco sigue en el formulario de los soportes', async () => {
  const a = abrir(DATOS, async (m) => { if (m === 'POST') throw new Error('No se pudo guardar el soporte.'); return { soportes: [], activos: true }; }), foco = [];
  for (const s of ['#sopEleg button', '.sop-elegir button', '#sopNuevo button', '#sopSubir']) a.el(s).focus = () => foco.push(s);
  a.poner('#sopTipo'); a.run("openDetail('portatil','p1')"); a.el('#sopSec').dataset.id = 'p1'; await espera();
  a.run("ACT.sopAbrir('p1')"); await a.elegir(archivo('ficha.pdf', PDF)); a.el('#sopFecha').value = '2026-11-05';
  await a.run("ACT.sopSubir('p1')"); await espera();
  assert.deepEqual(foco.splice(0), ['#sopSubir'], 'no se pudo: a un Enter de volver a intentarlo');
  a.run('ACT.sopQuitar("otro")'); assert.deepEqual(foco.splice(0), ['#sopEleg button']);
  a.run("ACT.sopCerrar('p1')"); assert.deepEqual(foco.splice(0), ['#sopNuevo button']);
});

// ── El teclado y el lector de pantalla ──
// Una página de mentira: etiquetas anidadas y los selectores que usa el archivo.
class E {
  constructor(tag, at = {}, hijos = []) { this.tag = tag; this.at = { ...at }; this.hijos = []; this.padre = null; this.texto = ''; this.oye = {}; this.poner(hijos); if (tag !== 'svg') this.click = () => E.clic(this); }
  poner(hijos) { this.hijos.forEach((h) => { h.padre = null; }); this.hijos = []; [].concat(hijos).forEach((h) => { if (typeof h === 'string') this.texto += h; else { h.padre = this; this.hijos.push(h); } }); }
  get tagName() { return this.tag.toUpperCase(); } get parentNode() { return this.padre; }
  get id() { return this.at.id || ''; } set id(v) { this.at.id = v; }
  get htmlFor() { return this.at.for || ''; } set htmlFor(v) { this.at.for = v; }
  get tabIndex() { return Number(this.at.tabindex ?? (/^(button|input|select|textarea|a|summary)$/.test(this.tag) ? 0 : -1)); } set tabIndex(v) { this.at.tabindex = String(v); }
  get disabled() { return 'disabled' in this.at; }
  get dataset() { return Object.fromEntries(Object.entries(this.at).filter(([k]) => k.startsWith('data-')).map(([k, v]) => [k.slice(5), v])); }
  get textContent() { return this.texto + this.hijos.map((h) => h.textContent).join(' '); }
  get cellIndex() { return this.padre.hijos.indexOf(this); }
  get isConnected() { let e = this; while (e.padre) e = e.padre; return e.tag === 'html'; }
  get labels() { const l = this.closest('label'); return [...(l ? [l] : []), ...E.doc.todos(`label[for="${this.id}"]`).filter(() => this.id)]; }
  get classList() { const c = () => (this.at.class || '').split(' ').filter(Boolean); return { contains: (x) => c().includes(x), add: (x) => { this.at.class = [...new Set([...c(), x])].join(' '); }, remove: (x) => { this.at.class = c().filter((y) => y !== x).join(' '); } }; }
  hasAttribute(k) { return k in this.at; } setAttribute(k, v) { this.at[k] = String(v); } getAttribute(k) { return this.at[k] ?? null; }
  getClientRects() { return this.isConnected && !this.closest('.hide') && !('hidden' in this.at) ? [1] : []; }
  contains(x) { for (let e = x; e; e = e.padre) if (e === this) return true; return false; }
  una(s) { // etiqueta, #id, .clase, [atributo], [atributo="valor"] y :not(…)
    const no = []; s = s.replace(/:not\(([^)]*)\)/g, (_, x) => { no.push(x); return ''; });
    return !no.some((x) => this.una(x)) && (s.match(/#[\w-]+|\.[\w-]+|\[[^\]]+\]|^[\w-]+/g) || []).every((p) => {
      if (p[0] === '#') return this.id === p.slice(1); if (p[0] === '.') return this.classList.contains(p.slice(1));
      if (p[0] !== '[') return this.tag === p; const [k, v] = p.slice(1, -1).split('='); return k in this.at && (v === undefined || this.at[k] === v.replace(/"/g, ''));
    });
  }
  matches(s) { return s.split(',').some((x) => { const p = x.trim().split(' '); if (!this.una(p.pop())) return false; let e = this.padre; for (const q of p.reverse()) { while (e && !e.una(q)) e = e.padre; if (!e) return false; e = e.padre; } return true; }); }
  closest(s) { for (let e = this; e; e = e.padre) if (e.matches(s)) return e; return null; }
  todos(s) { return this.hijos.flatMap((h) => [...(h.matches(s) ? [h] : []), ...h.todos(s)]); }
  querySelector(s) { return this.todos(s)[0] || null; }
  insertAdjacentHTML(_, h) { this.estilo = h; }
  focus() { if (!this.isConnected || this.disabled || this.tabIndex < 0 && !('tabindex' in this.at)) return; E.activo = this; E.avisa('focusin', { target: this }); }
}
const h = (tag, at, ...hijos) => new E(tag, at, hijos);
function pagina(vista = [], ventana = []) {
  const doc = h('html', {}, h('head', {}), h('body', {}, h('aside', { id: 'side' }, h('button', { id: 'togBtn' }, 'Cerrar menú'), h('nav', { id: 'menu' }, h('button', { 'data-act': 'go', 'data-a': 'libres' }, 'Libres'))), h('main', { id: 'view' }, ...vista), h('button', { id: 'railMenu' }, 'Menú'),
    h('div', { id: 'modal', class: 'ov hide' }, h('div', { class: 'box', id: 'mbox' }, h('h2', { id: 'mtitle' }), h('button', { class: 'x' }, '×'), h('div', { id: 'mbody' }, ...ventana), h('div', { id: 'mfoot' }, h('button', { 'data-act': 'closeModal' }, 'Cancelar'), h('button', { 'data-act': 'saveForm' }, 'Guardar')))),
    h('div', { id: 'ask', class: 'ov hide' }, h('div', { class: 'box' }, h('h2', {}, 'Confirmar'), h('button', { class: 'x', id: 'ano' }, '×'), h('div', { id: 'abody' }), h('button', { id: 'ayes' }, 'Aceptar'))), h('div', { id: 'toast' })));
  const oye = {}, clics = [], $$ = (s, e = doc) => e.todos(s), $ = (s, e = doc) => $$(s, e)[0] || null;
  E.doc = doc; E.activo = null; E.avisa = (t, ev) => (oye[t] || []).forEach((f) => f(ev)); E.clic = (e) => { clics.push(e); if (e.onclick) e.onclick({ target: e }); };
  let ojo;
  vm.runInNewContext(fs.readFileSync(path.join(PUB, 'inventario-teclado.js'), 'utf8'), { $, $$, console, MutationObserver: class { constructor(f) { ojo = f; } observe() {} },
    document: { get activeElement() { return E.activo && E.activo.isConnected ? E.activo : $('body'); }, body: $('body'), head: $('head'), addEventListener: (t, f) => { (oye[t] = oye[t] || []).push(f); } } });
  const pinto = (...ids) => ojo(ids.map((id) => ({ target: { id } })));
  return { $, $$, clics, pinto, foco: () => (E.activo && E.activo.isConnected ? E.activo : null),
    tecla: (key, x = {}) => { let frenada = false; E.avisa('keydown', { key, target: E.activo || $('body'), preventDefault() { frenada = true; }, ...x }); return frenada; }, mouse: () => E.avisa('pointerdown', {}),
    abre: (s) => { $(s).classList.remove('hide'); pinto(); }, cierra: (s) => { $(s).classList.add('hide'); pinto(); } };
}
const renglon = (id, extra = []) => Object.assign(h('tr', { 'data-id': id }, h('td', {}, id), h('td', {}, h('button', { 'data-act': 'openEstado', 'data-a': id }, 'Estado')), ...extra), { onclick() {} });

test('teclado: las filas, las tarjetas y los títulos que ordenan reciben el foco y se abren con Enter o la barra; lo demás no cambia', () => {
  const orden = Object.assign(h('th', {}, 'Código'), { onclick() {} }), acciones = Object.assign(h('th', { class: 'act' }, 'Acciones'), { onclick() {} }), quieta = h('tr', {}, h('td', {}, 'un movimiento'));
  const barra = h('svg', { 'data-act': 'goF' }), tarjeta = h('div', { 'data-act': 'go', 'data-a': 'libres' }, 'Libres 4'), conBoton = h('div', { 'data-act': 'go' }, h('button', {}, 'Ver detalle')), f = renglon('p1');
  const acta = h('label', { class: 'ghdrop' }, h('input', { type: 'file', hidden: '' }), 'Seleccionar el acta firmada'); // su campo está oculto: solo se abría con el mouse
  const p = pagina([h('table', {}, h('thead', {}, h('tr', {}, orden, acciones)), h('tbody', {}, f, quieta)), barra, tarjeta, conBoton], [acta]);
  assert.deepEqual([f, orden, tarjeta, acta].map((e) => [e.tabIndex, e.getAttribute('role')]), [[0, null], [0, null], [0, 'button'], [0, 'button']], 'la fila sigue siendo una fila');
  assert.deepEqual([quieta, acciones, barra, conBoton].map((e) => e.tabIndex), [-1, -1, -1, -1], 'ni lo que no hace nada, ni un paso de más');
  f.focus(); assert.equal(p.tecla('Enter'), true); tarjeta.focus(); assert.equal(p.tecla(' '), true, 'la barra no baja la pantalla');
  assert.deepEqual(p.clics, [f, tarjeta]);
  p.tecla('Enter', { repeat: true }); assert.equal(p.clics.length, 2, 'dejarla oprimida no la abre varias veces');
  p.$('button', f).focus(); assert.equal(p.tecla('Enter'), false, 'un botón ya sabe'); assert.equal(p.clics.length, 2);
});
test('teclado: al abrir una ventana el foco entra y no se sale con Tab; al cerrarla vuelve a donde estaba, aunque la lista se haya vuelto a pintar', () => {
  const cuerpo = h('tbody', {}, renglon('p1'), renglon('p2')), p = pagina([h('table', {}, cuerpo)]), boton = () => p.$$('[data-act="openEstado"]')[1];
  boton().focus(); p.tecla('Enter'); p.abre('#modal');
  assert.equal(p.foco().id, 'mbox');
  p.tecla('Tab', { shiftKey: true }); assert.equal(p.foco().dataset.act, 'saveForm', 'Mayús+Tab: al último');
  assert.equal(p.tecla('Tab'), true); assert.equal(p.foco().classList.contains('x'), true, 'Tab desde el último: al primero');
  assert.equal(p.tecla('Tab'), false, 'en medio lo mueve el navegador');
  // Una pregunta encima: entra en ella y, al cancelar, vuelve al botón de la ventana.
  p.$('[data-act="saveForm"]').focus(); p.abre('#ask'); assert.equal(p.foco().closest('#ask') !== null, true); p.cierra('#ask'); assert.equal(p.foco().dataset.act, 'saveForm');
  // Se guardó: la lista se pinta de nuevo y la ventana se cierra.
  cuerpo.poner([renglon('p1'), renglon('p2')]); p.cierra('#modal');
  assert.equal(p.foco(), boton());
  // Si su botón ya no está, queda en su fila; si la fila tampoco, al comienzo de la vista (no al comienzo de la página).
  boton().focus(); p.abre('#modal'); cuerpo.poner([renglon('p1'), Object.assign(h('tr', { 'data-id': 'p2' }, h('td', {}, 'p2')), { onclick() {} })]); p.cierra('#modal'); assert.equal(p.foco(), p.$$('tr')[1]);
  p.abre('#modal'); cuerpo.poner([renglon('p1')]); p.cierra('#modal'); assert.equal(p.foco().id, 'view');
  // La ventana cambió de contenido (de la ficha a «Editar»): el foco no se queda afuera.
  p.abre('#modal'); p.$('[data-act="saveForm"]').focus(); p.$('#mfoot').poner([h('button', { 'data-act': 'otro' }, 'Otro')]); p.pinto('mfoot'); assert.equal(p.foco().id, 'mbox');
});
test('teclado: con el mouse o en el celular nada se mueve, y al cerrar una ventana no se vuelve a un campo de texto', () => {
  const cuerpo = h('tbody', {}, renglon('p1')), p = pagina([h('input', { id: 'q' }), h('table', {}, cuerpo)]);
  p.$('#q').focus(); p.tecla('a'); p.mouse(); p.abre('#modal'); assert.equal(p.foco().id, 'mbox');
  p.cierra('#modal'); assert.equal(p.foco().id, 'mbox', 'no abre el teclado del celular');
  p.$('[data-act="openEstado"]').focus(); cuerpo.poner([renglon('p1')]); p.pinto('view'); assert.equal(p.foco(), null, 'al volver a pintar no toma el foco');
});
test('teclado: el menú cerrado no recibe el foco; al abrirlo entra, y al elegir sigue en lo que se abrió', () => {
  const p = pagina([h('p', {}, 'vista')]), abre = (si) => p.$('body').classList[si ? 'add' : 'remove']('menuopen');
  assert.match(p.$('head').estilo, /body:not\(\.menuopen\) #side\{visibility:hidden/);
  p.$('#railMenu').focus(); p.tecla('Enter'); abre(true); p.pinto('menu'); assert.equal(p.foco().id, 'togBtn');
  p.$('[data-act="go"]').focus(); assert.equal(p.tecla('Tab'), true); assert.equal(p.foco().id, 'togBtn', 'Tab no sale a lo que está tapado');
  abre(false); p.pinto('body'); assert.equal(p.foco().id, 'railMenu', 'Escape: vuelve a «Menú»');
  abre(true); p.pinto('menu'); abre(false); p.pinto('body', 'view'); assert.equal(p.foco().id, 'view');
});
test('teclado: al cerrar el Inventario, el foco vuelve a la tarjeta de SinCo que lo abrió, no al comienzo de la página', () => {
  const src = fs.readFileSync(path.join(PUB, '..', 'js', 'inventario-sistemas.js'), 'utf8'), foco = [], doc = { getElementById: () => fr };
  const fr = { style: {}, parentNode: { insertBefore() {}, removeChild() {} }, getAttribute: () => 'inventario.html', cloneNode: () => ({ removeAttribute() {} }), focus() { doc.activeElement = fr; } };
  const tarjeta = doc.activeElement = { focus: (o) => foco.push(o && o.preventScroll) }, abrir = 'inventarioSistemasAbrir();', cerrar = 'inventarioSistemasCerrar();';
  const c = vm.createContext({ document: doc, openModal() {}, closeModal() {} }); vm.runInContext(src + abrir + abrir + cerrar, c); assert.deepEqual(foco, [true], 'sin correr la página, aunque se haya pedido abrir dos veces');
  doc.activeElement = tarjeta; vm.runInContext(cerrar, c); assert.equal(foco.length, 1, 'cerrado otra vez (al salir de la sesión) no mueve el foco');
});
test('lector de pantalla: las ventanas dicen qué son, los avisos se leen y cada campo queda unido a su título', () => {
  const campo = h('input', { id: 'stMot' }), sinId = h('input', {}), suyo = h('input', { type: 'radio' }), lista = h('textarea', {}), oculto = h('input', { type: 'hidden' }), chulo = h('input', { type: 'checkbox' }), destino = h('select', {}), pdf = h('input', { id: 'rcPdf', type: 'file' }), dicho = h('input', { 'aria-label': 'Tipo' });
  const p = pagina([h('div', { class: 'card' }, h('h3', {}, 'Sedes'), lista)], [h('div', { class: 'f' }, h('label', {}, 'Motivo'), campo), h('div', { class: 'ghlock' }, h('label', {}, 'Cédula'), sinId), h('label', { class: 'opt' }, suyo, 'Libre'), h('div', { class: 'f' }, h('label', {}, 'Estado'), oculto), h('div', { class: 'f' }, h('label', {}, 'Acta firmada'), h('label', { class: 'ghdrop' }, pdf, 'Adjuntar')), h('div', { class: 'f' }, h('label', {}, 'Otro'), dicho),
    h('table', {}, h('thead', {}, h('tr', {}, h('th', {}, ''), h('th', {}, 'Pasa a'))), h('tbody', {}, h('tr', {}, h('td', {}, chulo), h('td', {}, destino), h('td', {}, 'Torre 20001'))))]);
  assert.deepEqual([campo, sinId].map((c) => c.labels.map((l) => l.textContent)), [['Motivo'], ['Cédula']]);
  assert.deepEqual([suyo, lista, chulo, destino].map((c) => c.getAttribute('aria-label')), [null, 'Sedes', 'Torre 20001', 'Pasa a']);
  for (const l of ['Estado', 'Acta firmada', 'Otro']) assert.equal(p.$$('label').find((x) => x.textContent === l).htmlFor, '', l + ': no es de un campo oculto ni de uno que ya tiene título');
  const at = (s, ...k) => k.map((x) => p.$(s).getAttribute(x));
  assert.deepEqual(at('#mbox', 'role', 'aria-modal', 'aria-labelledby'), ['dialog', 'true', 'mtitle']);
  assert.deepEqual([...at('#ask .box', 'role', 'aria-modal', 'aria-describedby'), p.$('#' + p.$('#ask .box').getAttribute('aria-labelledby')).textContent], ['alertdialog', 'true', 'abody', 'Confirmar']);
  assert.deepEqual([...at('#modal .x', 'aria-label'), ...at('#ask .x', 'aria-label'), ...at('#toast', 'role')], ['Cerrar', 'Cerrar', 'status']);
});
