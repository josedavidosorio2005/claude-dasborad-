// faseP1-inventario-html.test.js — P1 de docs/plan-gh-sistemas-desde-cero.md (07/12/2026): el Inventario de activos
// tecnológicos de Edwin, tal cual su HTML, dentro de SinCo («Inventario de sistemas»).
// Prueba guardiana de lo GENERADO por scripts/gestion-humana/generar-inventario.js y del adaptador escrito a mano.
// No lee el HTML original de Edwin (vive fuera del repo: su plantilla trae datos reales); usa uno inventado.
'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const REPO = path.join(__dirname, '..', '..');
const PUB = path.join(REPO, 'public');
const leer = (...p) => fs.readFileSync(path.join(PUB, ...p), 'utf8');
const app = leer('gestion-humana', 'inventario-app.js');
const vinculo = leer('gestion-humana', 'inventario-gh.js');
const pagina = leer('gestion-humana', 'inventario.html');
const hoja = leer('gestion-humana', 'inventario.css');
const gen = require('../../scripts/gestion-humana/generar-inventario.js');
const api = require('../../public/gestion-humana/inventario-api.js');

// ── El generador, con un HTML inventado ──
const SECRETO = 'DATO-REAL-INVENTADO-1020304050';
function htmlInventado(cambio) {
  const textos = gen.BLOQUES.map((b) => b.empieza + (b.es === 'plantilla con datos reales' ? `{"Torres":[{"x":"${SECRETO}"}]};` : `/* ${b.es} */`));
  if (cambio) cambio(textos);
  const doc = '<html><head><style>\n:root{\n  --bg:#0a171e;}\n</style></head><body>\n<div>hola</div>' +
    textos.map((t) => `<script>${t}</script>`).join('\n') + '</body></html>';
  return '<html><script type="application/json" id="app-inv">' + JSON.stringify(doc).replace(/<\//g, '<\\/') + '</script></html>';
}

test('el generador: copia solo la app de Edwin; la plantilla con datos reales no sale en ninguna pieza', () => {
  const p = gen.extraer(htmlInventado());
  assert.deepEqual(Object.keys(p).sort(), ['app', 'css', 'entrega', 'marcado', 'vinculo']);
  assert.ok(!JSON.stringify(p).includes(SECRETO));
  assert.ok(p.app.includes('/* app */') && p.vinculo.includes('integración con Gestión humana') && p.entrega.includes('entrega desde Agentes'));
  assert.ok(!/SheetJS|jsPDF|vista previa|volver al menú/.test(JSON.stringify(p)), 'ni sus librerías viejas ni su portada');
});

test('el generador: si el HTML cambió, falla y el mensaje no copia nada de él', () => {
  const falla = (html, re) => assert.throws(() => gen.generar(html), (e) => re.test(e.message) && !e.message.includes('REAL') && !e.message.includes('1020304050'));
  falla(htmlInventado((t) => { t.splice(3, 0, 'const OTRO_SEED="' + SECRETO + '"'); }), /el bloque 4 no es el esperado/); // un bloque nuevo
  falla(htmlInventado((t) => { [t[3], t[4]] = [t[4], t[3]]; }), /el bloque 4 no es el esperado/); // cambió el orden
  falla(htmlInventado((t) => { t.pop(); }), /hay 7 bloques/); // falta uno
  falla(htmlInventado((t) => { t[4] += '\nconst SEED_RAW = {"x":"' + SECRETO + '"}'; }), /quedó la plantilla en una pieza/);
  falla(htmlInventado(), /Menú principal/); // completo, pero no es su app
  falla('<html></html>', /app-inv/);
  falla('<script type="application/json" id="app-inv">{' + SECRETO + '</script>', /no es un JSON válido/);
});

test('el HTML original de Edwin nunca va al repo', () => {
  const gi = fs.readFileSync(path.join(REPO, '.gitignore'), 'utf8');
  assert.ok(gi.split(/\r?\n/).includes('docs/gestion-humana/Plataforma_InConexion.html'));
});

// ── Lo generado ──
test('lo generado: sintaxis válida, empieza vacío y no guarda en el navegador', () => {
  new vm.Script(app); new vm.Script(vinculo);
  for (const t of [app, vinculo]) assert.match(t, /^\/\/ inventario-(app|gh)\.js — GENERADO por scripts\/gestion-humana\/generar-inventario\.js/);
  assert.deepEqual(app.match(/SEED_RAW\s*=[^;]*;/g), ['SEED_RAW={};'], 'la plantilla, vacía');
  assert.ok(app.includes('\nif(!load())DB=blankDB();'), 'nunca carga la plantilla solo');
  assert.doesNotMatch(app + vinculo, /localStorage|indexedDB|\bfetch\(/);
  assert.ok(app.includes('const IDB=SINCO_INV.archivos();') && app.includes('INV_STORE.setItem(LS,JSON.stringify(DB))'));
  assert.ok(!app.includes('>Abrir en otra pestaña<'), 'sin «Abrir en otra pestaña»: la sesión vive en la pestaña de SinCo');
  // Su código sigue en modo estricto: lo primero, después de los comentarios, es "use strict".
  assert.match(app.replace(/^(\s*\/\/[^\n]*\n|\s*\/\*[\s\S]*?\*\/)+/, ''), /^\s*"use strict";/);
});

test('lo generado: sin datos con forma de persona (cédulas, celulares, correos)', () => {
  for (const t of [app, vinculo, pagina, hoja]) {
    assert.equal((t.match(/['"`]\d{7,10}['"`]/g) || []).length, 0, 'cédulas');
    assert.equal((t.match(/\b3\d{9}\b/g) || []).length, 0, 'celulares');
    assert.equal((t.match(/[\w.+-]+@[\w-]+\.(?:com|co|net|org)\b/gi) || []).length, 0, 'correos');
  }
});

test('la página: sin código en línea y con las librerías de SinCo, no las viejas de Edwin', () => {
  assert.doesNotMatch(pagina, /<script>/);
  assert.deepEqual(pagina.match(/<script src="[^"]+"/g).map((s) => s.slice(13, -1)), ['../js/acciones.js', '../js/vendor/xlsx-0.20.3.full.min.js', '../js/vendor/jspdf-4.2.1.umd.min.js', 'inventario-rangos.js', 'inventario-api.js']);
  for (const t of [app, vinculo, pagina]) assert.doesNotMatch(t, /make_xlsx_lib|jsPDF - PDF Document|enMarco/);
  const jspdf = fs.readFileSync(path.join(PUB, 'js', 'vendor', 'jspdf-4.2.1.umd.min.js'));
  const huella = crypto.createHash('sha384').update(jspdf).digest('hex');
  assert.ok(leer('js', 'vendor', 'README.md').includes(huella), 'jsPDF es el archivo documentado');
  assert.equal((pagina.match(/data-onclick="volverMenu\(\)"/g) || []).length, 2, 'sus botones «Menú principal» e «Inicio» siguen');
});

test('«Menú principal» cierra la ventana de SinCo', () => {
  const src = app.match(/window\.volverMenu=function[^\n]+/)[0];
  const llamadas = [];
  const w = { parent: { inventarioSistemasCerrar: () => llamadas.push('cerrar') } };
  vm.runInNewContext(src, { window: w });
  w.volverMenu();
  assert.deepEqual(llamadas, ['cerrar']);
  const sola = {}; sola.parent = sola; // abierta sin SinCo: no falla
  vm.runInNewContext(src, { window: sola });
  sola.volverMenu();
});

test('Edwin, 07/12/2026: una confirmación más antes de «Restaurar» y «Reemplazar todo»; lo demás, como en su HTML', () => {
  // Cada una va justo después de la suya y antes de cambiar datos.
  assert.match(app, /¿Continuar\?`,'Restaurar',true\)\)return;\s*if\(!await ask\(SINCO_INV\.CONFIRMAR\.copia,[^)]*\)\)return;[^\n]*\n\s*const files=/);
  assert.match(app, /'Restaurar',true\)\)return;if\(!await ask\(SINCO_INV\.CONFIRMAR\.plantilla,[^)]*\)\)return;\/\* SinCo \*\/const u=DB\.user/);
  assert.match(app, /'Reemplazar',true\)\)return;\s*if\(mode==='replace'&&!await ask\(SINCO_INV\.CONFIRMAR\.excel,[^)]*\)\)return;[^\n]*\n\s*await INV_COD\.cargar\(/);
  assert.equal((app.match(/SINCO_INV\.CONFIRMAR/g) || []).length, 3, '«Combinar» y «Borrar todo» siguen como en su HTML');
  for (const t of Object.values(api.CONFIRMAR)) assert.match(t, /todas<\/b> las personas de Sistemas/);
  assert.match(app, /<h3>Zona de cuidado<\/h3>/);
  assert.ok(app.includes("estados:['Asignado','Libre','En reparación','Malo','Dado de baja']"), 'sus estados');
});

test('seguridad: los textos de las personas que se pintaban sin pasar por esc()', () => {
  for (const t of ['<div class="ingt">${esc(t)}</div><p>${esc(d)}</p>', '${esc(tipoL(h.sk))} ${esc(h.codigo)}', '<h1>Inventario de ${esc(INV_L[tag].toLowerCase())}</h1>',
    '${esc(S[c].short)} (${DB[c].length})', '${DB.lastBackup?esc(fmtDT(DB.lastBackup)):']) assert.ok(app.includes(t), t);
  assert.ok(vinculo.includes('${esc(cap(S[sk]?S[sk].one:sk))} ${esc(title(sk,r))}'));
  // Lo que reciben los clics en línea son textos fijos: nada de una persona.
  for (const m of (app + vinculo + pagina).match(/ data-on[a-z]+="[^"]*"/g)) assert.ok(!m.includes('${'), m);
});

// ── El adaptador (inventario-api.js, a mano) ──
test('el adaptador: los archivos siempre son PDF (un archivo de una copia no se abre como página)', async () => {
  const b = await api.dataABlob('data:text/html;base64,' + Buffer.from('<script>1</script>').toString('base64'));
  assert.equal(b.type, 'application/pdf');
  assert.equal(await b.text(), '<script>1</script>');
  for (const malo of ['https://ejemplo', 'data:text/html,hola', '', null]) await assert.rejects(api.dataABlob(malo), /archivo no válido/);
  const pedidos = [];
  const ar = api.crearArchivos({ aBase64: () => 'JVBERi0=', api: (m, r, c) => { pedidos.push([m, r, c]); return m === 'GET' ? (r.endsWith('/f1') ? Promise.resolve({ base64: 'JVBERi0=' }) : Promise.reject(Object.assign(new Error('no'), { status: r.endsWith('/f2') ? 404 : 502 }))) : Promise.resolve({}); } });
  await ar.put('f1', { name: 'acta.html', type: 'text/html' });
  assert.deepEqual(pedidos[0], ['POST', '/inv/archivos', { id: 'f1', nombre: 'acta.html', base64: 'JVBERi0=' }]);
  const pdf = await ar.get('f1');
  assert.deepEqual([pdf.type, await pdf.text()], ['application/pdf', '%PDF-']);
  assert.equal(await ar.get('f2'), undefined, 'ya no está');
  await assert.rejects(ar.get('f3'), 'un error del servidor no es «no está»');
  await ar.del('f1');
  assert.deepEqual(pedidos.at(-1).slice(0, 2), ['DELETE', '/inv/archivos/f1']);
});

test('el adaptador: una copia .json con códigos internos alterados no se restaura', () => {
  const buena = () => ({ v: 2, torre: [{ id: 'mf3k2', codigo: 'T-01 <b>', persona: 'Ana "x"', agenteId: 'a1' }], tipos: [{ key: 'tabc1234', label: '<i>Celulares</i>', icon: 'celular', gen: 'm', fields: [{ k: 'xabc123', l: 'Línea & plan', t: 'sel' }] }],
    baseMods: { torre: { marcat: { l: 'Marca <nueva>' } } }, actas: [{ id: 'ac1', items: [{ key: 'mf3k2:equipo', elem: 'Torre / CPU', comp: 'equipo', dir: 'recibe' }], firmada: null }], lists: { opt_xabc123: ['a', 'b'] }, _files: { fmf3: 'data:application/pdf;base64,AA==' } });
  api.revisarCopia(buena()); // los textos libres sí pueden traer cualquier cosa: se pintan con esc()
  const MAL = 'x"><img src=x onerror=1>';
  const malas = [(d) => { d.torre[0].id = MAL; }, (d) => { d.torre[0].agenteId = MAL; }, (d) => { d.tipos[0].key = MAL; }, (d) => { d.tipos[0].fields[0].k = MAL; }, (d) => { d.tipos[0].icon = MAL; },
    (d) => { d.baseMods.torre[MAL] = { l: 'x' }; }, (d) => { d[MAL] = []; }, (d) => { d.actas[0].items[0].key = MAL; }, (d) => { d._files[MAL] = 'x'; }, (d) => { d.torre[0].id = [MAL]; }];
  for (const f of malas) { const d = buena(); f(d); assert.throws(() => api.revisarCopia(d), /códigos internos/, f.toString()); }
  assert.ok(app.includes('SINCO_INV.revisarCopia(d);'), 'se revisa antes de preguntar');
});

test('sin SinCo (suelta) no carga la app; dentro, primero lee del servidor', async () => {
  const src = leer('gestion-humana', 'inventario-api.js');
  const abrir = async (win) => {
    const view = { innerHTML: '', firstChild: { textContent: '' } };
    const cargados = [];
    const doc = { getElementById: (id) => (id === 'view' ? view : null), createElement: () => ({}), body: { appendChild: (s) => cargados.push(s.src) } };
    vm.runInNewContext(src, { window: win, document: doc, location: { search: '?v=1' } });
    await new Promise((ok) => setTimeout(ok, 5));
    return { texto: view.firstChild.textContent, cargados };
  };
  const ventana = (apiRequest) => ({ localStorage: {}, addEventListener() {}, parent: { apiRequest } });
  const suelta = ventana(); suelta.parent = suelta;
  assert.deepEqual(await abrir(suelta), { texto: 'Abre el Inventario desde SinCo (menú principal).', cargados: [] });
  const dentro = ventana((m, r) => Promise.resolve({ m, r, yo: 'admin', secciones: { torre: { valor: '[{"id":"t1"}]', version: 3 } } }));
  assert.deepEqual((await abrir(dentro)).cargados, ['inventario-equipos.js?v=1'], 'primero lo que la app usa al pintar; la app y el vínculo, después, uno detrás de otro');
  assert.deepEqual(JSON.parse(dentro.INV_STORE.getItem(api.LLAVE)), { v: 2, torre: [{ id: 't1' }], user: '', lastBackup: '' });
  assert.ok(dentro.SINCO_INV);
  const no = await abrir(ventana(() => Promise.reject(Object.assign(new Error('x'), { status: 403 }))));
  assert.deepEqual(no, { texto: 'No tienes acceso al Inventario.', cargados: [] });
  assert.match((await abrir(ventana(() => Promise.reject(new Error('sin red'))))).texto, /^No se pudo abrir el Inventario: sin red\./);
});

// ── SinCo: la tarjeta y la ventana ──
test('SinCo: «Inventario de sistemas» abre el de Edwin, para el administrador completo y SISTEMAS (P4)', () => {
  const L = require('../../public/js/dashboards-logic.js');
  const abren = (rol, admin) => L.dashTarjetasEntrada(rol, admin, true).filter((x) => x.accion === 'inventarioSistemasAbrir').map((x) => x.label);
  assert.deepEqual(abren('ADMIN', true), ['Inventario de sistemas']);
  assert.deepEqual(abren('SISTEMAS', false), ['Inventario de sistemas']);
  for (const r of ['GESTION_HUMANA', 'GERENCIA', 'AUX_ADMIN', 'SUPERVISOR', 'REPORTES', 'CALIDAD', 'CLIENTES_DASH', 'ADMIN']) assert.deepEqual(abren(r, false), [], r);
  assert.doesNotMatch(JSON.stringify(L.dashTarjetasEntrada('ADMIN', true, true)), /nuevo|prueba/, 'ya no está en prueba');
  const { inventarioSistemasUrl } = require('../../public/js/inventario-sistemas.js');
  assert.equal(inventarioSistemasUrl(''), 'gestion-humana/inventario.html');
  assert.equal(inventarioSistemasUrl('12 3'), 'gestion-humana/inventario.html?v=12%203');
  const index = leer('index.html');
  assert.ok(index.includes('<iframe id="is-frame" class="th-frame" title="Inventario de sistemas"></iframe>'));
  assert.ok(index.includes('<script src="js/inventario-sistemas.js"></script>'));
  assert.ok(leer('js', 'cerrar-ventanas.js').includes("'is-overlay': 'inventarioSistemasCerrar'"), 'se cierra al salir y con «Ver como»');
  assert.ok(leer('js', 'motion-helpers.js').includes("'is-overlay'"));
});
