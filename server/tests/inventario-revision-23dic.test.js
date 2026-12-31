// inventario-revision-23dic.test.js — 23/12/2026 (revisión a fondo del Inventario de sistemas, pedida por el usuario): una
// prueba por cada arreglo. Corre el código que se sirve (inventario-app.js, -gh.js y -codigos.js) con una pantalla simulada:
// cada prueba hace lo que haría la persona y lee lo que se ve, el Excel o el PDF. Datos INVENTADOS.
'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const XLSX = require('../../public/js/vendor/xlsx-0.20.3.full.min.js');
const Database = require('better-sqlite3');
const E = require('../inv-estado');
const API = require('../../public/gestion-humana/inventario-api.js');
const G = require('../../scripts/gestion-humana/generar-inventario.js');

const PUB = path.join(__dirname, '..', '..', 'public', 'gestion-humana');
const lee = (f) => fs.readFileSync(path.join(PUB, f), 'utf8');
const GUIONES = ['inventario-rangos.js', 'inventario-equipos.js', 'inventario-acta.js', 'inventario-acta-unica.js', 'inventario-app.js', 'inventario-gh.js', 'inventario-codigos.js'].map((f) => new vm.Script(lee(f), { filename: f }));
const GH = 'inconexion_gh_empleados_v1';

// La pantalla: cada selector es una caja que guarda lo que el código escribe en ella.
function caja(sel) {
  const c = { sel, innerHTML: '', textContent: '', value: '', checked: false, disabled: false, readOnly: false, dataset: {}, options: [], files: [], style: {}, junto: '',
    classList: { add() {}, remove() {}, toggle() {}, contains: () => true }, querySelector: () => null, querySelectorAll: () => [], closest: () => caja('padre'),
    insertAdjacentHTML(_, h) { c.junto += h; }, appendChild() {}, prepend() {}, replaceWith(x) { c.reemplazo = x; }, remove() {}, setAttribute() {}, removeAttribute() {}, addEventListener() {}, focus() {}, click() {} };
  return c;
}
// Abre el Inventario con esos datos, como lo hace inventario-api.js. Con `servidor` (api(método, ruta, cuerpo)), los lee y los guarda ahí de verdad.
function abrir(datos, personas = [], ausencias = {}, servidor = null) {
  const cajas = {}, listas = {}, descargas = [], oyentes = {}, ventana = {}, avisos = [], el = (sel) => (cajas[sel] = cajas[sel] || caja(sel));
  let blob = null;
  const guardado = { inventario_activos_inconexion_v1: JSON.stringify({ v: 2, ...datos }), [GH]: JSON.stringify(personas), [GH + '_vac']: JSON.stringify(ausencias.vac || []), [GH + '_nov']: JSON.stringify(ausencias.nov || []) };
  const nada = () => {};
  const ctx = vm.createContext({
    console, XLSX, setTimeout: () => 0, clearTimeout: nada, addEventListener: (t, fn) => { (ventana[t] = ventana[t] || []).push(fn); }, dispatchEvent: nada, NodeFilter: {}, scrollTo: nada, print: nada, innerWidth: 1440, innerHeight: 900,
    location: { hash: '', href: 'http://localhost/' }, history: { replaceState: nada }, Blob: class { constructor(p) { this.partes = p; } }, URL: { createObjectURL: (b) => { blob = b; return 'blob:x'; }, revokeObjectURL: nada }, Event: class {},
    document: { createTreeWalker: () => ({ nextNode: () => false }), body: caja('body'), head: caja('head'), addEventListener: (t, fn) => { (oyentes[t] = oyentes[t] || []).push(fn); }, getElementById: (id) => el('#' + id), querySelector: el, querySelectorAll: (s) => listas[s] || [], createElement: (t) => { const c = caja(t); c.click = () => descargas.push({ nombre: c.download, blob }); return c; } },
    INV_STORE: { getItem: (k) => (k in guardado ? guardado[k] : null), setItem: (k, v) => { guardado[k] = String(v); } },
    INV_FIRMA: { qr: () => null }, // inventario-firma.js no se carga aquí
    SINCO_INV: { CONFIRMAR: {}, revisarCopia: nada, archivos: () => ({ put: async () => {}, get: async () => null, del: async () => {} }), codigos: { leer: async () => ({ rangos: [], cargas: [] }),
      // El servidor le pone su número a cada acta nueva.
      guardarAhora: async () => { const c = {}; vm.runInContext('DB.actas', ctx).forEach((x) => { if (/^Por asignar/.test(x.numero)) c[x.id] = 'ACT-DE-PRUEBA'; }); ctx.INV_COD.tomar(c); return { ok: true }; } } },
  });
  ctx.window = vm.runInContext('globalThis', ctx);
  if (servidor) {
    const almacen = API.crearAlmacen({ api: servidor, local: { getItem: () => null, setItem: nada }, esperaMs: 1, ocupada: () => true, alAviso: (t, x) => avisos.push([t, x]), codigos: (c) => ctx.INV_COD.tomar(c),
      pintar: (d) => ventana.storage.forEach((f) => f({ key: API.LLAVE, newValue: d })) });
    almacen.cargar(datos); ctx.INV_STORE = almacen; Object.assign(ctx.SINCO_INV.codigos, { guardarAhora: almacen.guardarAhora });
  }
  for (const g of GUIONES) g.runInContext(ctx);
  const run = (js) => vm.runInContext(js, ctx);
  return { run, el, listas, descargas, avisos, tecla: (key) => oyentes.keydown.forEach((f) => f({ key })),
    escribir: (sel, v) => { el(sel).value = v; el(sel).oninput({ target: { value: v } }); },
    // Lo que muestra una tabla: una lista por fila, con el texto de cada celda.
    filas: (sel) => filas(el(sel).innerHTML),
    excel: () => { const d = descargas.at(-1), wb = XLSX.read(d.blob.partes[0]); return { nombre: d.nombre, filas: XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1, defval: '' }) }; },
    guardado: () => JSON.parse(guardado.inventario_activos_inconexion_v1) };
}
const texto = (h) => h.replace(/<[^>]*>/g, '').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();
const filas = (h) => (h.split('<tbody>')[1] || '').split('</tbody>')[0].split('<tr').slice(1).map((f) => f.split('<td').slice(1).map((c) => texto('<td' + c)));

// ── Buscadores ──
test('el buscador mira lo que se ve: ni los códigos internos ni [object Object], y las fechas como se muestran', () => {
  const a = abrir({ torre: [{ id: 'zzinterno1', codigo: '20001', marcat: 'MARCA UNO', estado: 'Libre', fecha: '2026-11-30T23:59' }, { id: 'zzinterno2', codigo: '20002', marcat: 'MARCA DOS', estado: 'Malo', ultimoAgente: { nombre: 'Ana Inventada' }, ultResp: 'Ana Inventada' },
    { id: 'zzinterno5', codigo: '20003', estado: 'Asignado', persona: 'Beto Inventado', identificacion: '900000123' }],
    admin: [{ id: 'zzinterno3', tipo: 'Servidor', codigo: '70001', estado: 'Disponible', fecha: '2026-12-01T08:00' }] });
  const de = { torre: ['#q', '#tw'], libres: ['#cq', '#cw'], asignados: ['#cq', '#cw'], malos: ['#cq', '#cw'], admin: ['#admq', '#admw'] };
  const busca = (vista, q) => { a.run(`go('${vista}')`); a.escribir(de[vista][0], q); return a.filas(de[vista][1]).length; };
  for (const vista of Object.keys(de)) for (const q of ['zzinterno', '[object']) assert.equal(busca(vista, q), 0, `${vista}: «${q}»`);
  assert.deepEqual([busca('torre', '30/11/2026 23:59'), busca('libres', '30/11/2026'), busca('admin', '01/12/2026')], [1, 1, 1], 'la fecha como se ve');
  assert.deepEqual([busca('asignados', '900000123'), busca('asignados', '900.000.123'), busca('torre', '900.000.123'), busca('asignados', '900.000.124')], [1, 1, 1, 0], 'la cédula, con puntos o sin ellos');
  assert.deepEqual([busca('torre', 'marca'), busca('torre', '  MARCA dos '), busca('malos', 'ana inventada'), busca('libres', '20001'), busca('libres', 'servidor')], [2, 1, 1, 1, 1], 'lo de siempre se sigue encontrando');
});

// ── Filtros ──
test('los filtros ofrecen también la sede, la operación, el estado y el propietario que hay en los datos y no en Ajustes', () => {
  const a = abrir({ torre: [{ id: 't1', codigo: '20001', estado: 'Perdido', sede: 'Bello', operacion: 'Campaña "Ñu"', propiedad: 'Otro proveedor' }, { id: 't2', codigo: '20002', estado: 'Libre', sede: 'Jerico' }], admin: [{ id: 'a1', tipo: 'UPS', codigo: '70001', estado: 'Activo', sede: 'Itagüí' }] });
  const opciones = (h, campo) => texto(h.split(`<select ${campo}>`)[1].split('</select>')[0].replace(/<\/option>/g, '|')).split('|').filter(Boolean);
  a.run("go('torre')");
  const h = a.el('#view').innerHTML;
  assert.deepEqual(opciones(h, 'data-f="sede"'), ['Todas', 'Sin sede', 'Jerico', 'Sonson', 'Medellin', 'Bello', 'Itagüí']);
  assert.equal(opciones(h, 'data-f="operacion"').at(-1), 'Campaña "Ñu"');
  assert.deepEqual(opciones(h, 'data-f="estado"'), ['Todos', 'Asignado', 'Libre', 'En reparación', 'Malo', 'Dado de baja', 'Perdido'], 'sin los de un administrable');
  assert.deepEqual(opciones(h, 'data-f="propiedad"'), ['Todas', 'InConexion', 'Alcom', 'Otro proveedor']);
  // Al llegar desde una gráfica, el desplegable dice qué filtro está puesto.
  a.run("goF('torre','operacion','Campaña \"Ñu\"')");
  assert.match(a.el('#view').innerHTML, /<option value="Campaña &quot;Ñu&quot;" selected>/);
  assert.equal(a.filas('#tw').length, 1);
  a.run("go('libres')"); assert.ok(opciones(a.el('#view').innerHTML, 'data-cf="sede"').includes('Bello'));
  a.run("go('admin')"); assert.ok(opciones(a.el('#view').innerHTML, 'id="admsede"').includes('Itagüí'));
});

// ── Gráficas y totales ──
// Las barras de una gráfica: { etiqueta: número }.
const barras = (h, titulo) => Object.fromEntries(h.split('<div class="card chartcard"').find((c) => texto(c.split('</span>')[0].split('class="ttl">')[1] || '') === titulo).split('<div class="hrow"').slice(1).map((r) => [texto(r.split('class="hl"')[1].split('</span>')[0].replace(/^[^>]*>/, '')), texto(r.split('class="hv">')[1].split('</span>')[0])]));

test('las gráficas por sede cuentan también las sedes que no están en Ajustes: la suma da el total', () => {
  const a = abrir({ torre: [{ id: 't1', codigo: '20001', estado: 'Libre', sede: 'Bello' }, { id: 't2', codigo: '20002', estado: 'Malo', sede: 'Jerico' }, { id: 't3', codigo: '20003', estado: 'Malo' }], admin: [{ id: 'a1', tipo: 'UPS', codigo: '70001', estado: 'Activo', sede: 'Itagüí' }, { id: 'a2', tipo: 'UPS', codigo: '70002', estado: 'Activo', sede: 'Bello' }] });
  assert.deepEqual(barras(a.el('#view').innerHTML, 'Elementos por sede'), { Jerico: '1', Bello: '2', 'Itagüí': '1', 'Sin sede': '1' });
  a.run("setPT('torre')"); assert.deepEqual(barras(a.el('#view').innerHTML, 'Equipos por sede'), { Jerico: '1', Bello: '1', 'Sin sede': '1' });
  a.run("go('admin')"); assert.deepEqual(barras(a.el('#view').innerHTML, 'Equipos por sede'), { Jerico: '0', Sonson: '0', Medellin: '0', 'Itagüí': '1', Bello: '1', 'Sin sede': '0' });
});

test('«Marcas más comunes» cuenta la marca de cada tipo, no solo la de torres y portátiles', () => {
  const uno = (id, campo) => [{ id, [campo]: 'MARCA Ñ', estado: 'Libre' }];
  const a = abrir({ torre: uno('t', 'marcat'), portatil: uno('p', 'marcap'), monitor: uno('m', 'marcam'), teclado: uno('k', 'marcatcd'), mouse: uno('r', 'marcamouse'), diadema: uno('d', 'marcadiadema').concat({ id: 'd2', estado: 'Libre' }), admin: [{ id: 'a', tipo: 'UPS', marca: 'MARCA Ñ', estado: 'Activo' }] });
  assert.deepEqual(barras(a.el('#view').innerHTML, 'Marcas más comunes'), { 'MARCA Ñ': '7', 'Sin dato': '1' });
  for (const t of ['monitor', 'teclado', 'mouse']) { a.run(`setPT('${t}')`); assert.deepEqual(barras(a.el('#view').innerHTML, 'Marcas más comunes'), { 'MARCA Ñ': '1' }, t); }
});

// Las tarjetas de arriba del Panel: { nombre: [número, lo que dice debajo] }.
const tarjetas = (h) => Object.fromEntries(h.split('<div class="card kpi').slice(1).map((c) => [texto('<x' + c.split('<div class="l"')[1].split('</div>')[0]), [texto('<x' + c.split('<div class="v"')[1].split('</div>')[0]), texto('<x' + c.split('<div class="d"')[1].split('</div>')[0])]]));

test('la tarjeta «Portátiles» cuenta como alquilados los de cualquier proveedor', () => {
  const a = abrir({ portatil: ['InConexion', 'Alcom', 'Otro proveedor', ''].map((propiedad, i) => ({ id: 'p' + i, codigo: '1000' + i, estado: 'Libre', propiedad })) });
  assert.deepEqual(tarjetas(a.el('#view').innerHTML)['Portátiles'], ['4', '2 propios · 2 alquilados'], 'sin propietario escrito, la app pone InConexion');
});

// La dona de estado: { nombre: número }.
test('la tarjeta «Agentes» y el número del menú cuentan a las mismas personas que la lista que abren: las activas', () => {
  const p = (n, estado) => ({ id: 'e' + n, nombre: 'Persona Inventada ' + n, numId: '90000010' + n, estado, centro: 'Infondo' });
  const mon = (id, n) => ({ id, codigom: '3000' + n, estado: 'Asignado', agenteId: 'gh-e' + n, persona: 'Persona Inventada ' + n, identificacion: '90000010' + n });
  // La 3 se retiró y todavía tiene un monitor: no sale en la lista. Sigue contando en «Equipos asignados» y en «Novedades de GH».
  const a = abrir({ agentes: [{ id: 'gh-e3', ghId: 'e3', nombre: 'Persona Inventada 3', cedula: '900000103', estado: 'Activo' }], monitor: [mon('m1', 1), mon('m3', 3)] }, [p(1, 'Activo'), p(2, 'Activo'), p(3, 'Retirado')]);
  a.run("go('panel')"); const t = tarjetas(a.el('#view').innerHTML);
  assert.deepEqual([t.Agentes, t['Equipos asignados']], [['2', '1 con equipo asignado'], ['0 completos', '2 personas con el equipo incompleto2 elementos asignados']]);
  assert.match(a.el('#menu').innerHTML, /Agentes<\/span><span class="n">2</, 'el menú'); assert.equal(a.run('DB.agentes.length'), 3);
  pulsar(a, '<div class="card kpi"', 'Agentes'); assert.equal(a.filas('#ag2w').length, 2, 'y la lista muestra esas dos');
});

test('una RAM escrita sin «GB» cuenta en su rango; lo que no se entiende sigue «Sin dato»', () => {
  const a = abrir({ torre: ['4', '7,8', '8', '16', ' 32 ', '16 GB', '8GB', '512 MB', '4096', '0', 'PENDIENTE', '', 'DDR4'].map((ram, i) => ({ id: 't' + i, codigo: '2000' + i, estado: 'Libre', ram })) });
  assert.equal(a.run("DB.torre.map(rendOf).join()"), 'bajo,bajo,medio,alto,alto,alto,medio,sin,sin,sin,sin,sin,sin');
  a.run("go('torre');UI.torre.rend='alto';vList('torre')"); assert.equal(a.filas('#tw').length, 3, 'y el filtro por rendimiento los encuentra');
});

const dona = (h) => Object.fromEntries(h.split('¿En qué estado están')[1].split('class="card chartcard"')[0].split('class="drow"').slice(1).map((r) => [texto('<x' + r.split('class="dl1"')[1].split('</span>')[0]), texto('<x' + r.split('<b')[1].split('</b>')[0])]));

test('la dona de estado: un estado propio de Ajustes no cuenta como «Libre», que es lo que se puede entregar', () => {
  const torre = [['t1', 'Libre'], ['t2', ''], ['t3', 'En préstamo'], ['t4', 'Malo'], ['t5', 'Dado de baja'], ['t6', 'Asignado']].map(([id, estado], i) => ({ id, codigo: '2000' + i, estado, sede: 'Jerico' }));
  const a = abrir({ torre }), h = a.el('#view').innerHTML;
  assert.deepEqual(dona(h), { 'En uso': '1', Libres: '2', 'En reparación': '0', Malos: '1', 'Dados de baja': '1', 'Otro estado': '1' });
  a.run("go('libres')"); assert.equal(a.filas('#cw').length, 2, 'lo mismo que la lista de Libres');
  assert.match(h, /Otro estado: 1/, 'también en las barras, para que sumen el total');
  // Con un tipo elegido, el clic abre esos.
  a.run("go('panel');setPT('torre')"); pulsar(a, DONA, 'Otro estado');
  assert.deepEqual(a.filas('#tw').map((f) => f[0]), ['20002']); assert.match(a.el('#view').innerHTML, /<option value="__otro" selected>Otro estado/);
  // Sin estados propios, el Panel queda como estaba.
  assert.deepEqual(Object.keys(dona(abrir({ torre: torre.filter((r) => r.id !== 't3') }).el('#view').innerHTML)), ['En uso', 'Libres', 'En reparación', 'Malos', 'Dados de baja']);
});

// ── Lo que se abre desde el Panel ──
// Hace clic en lo que se ve con ese texto. `pieza`: cómo empieza ese pedazo de la pantalla (una tarjeta, una barra, un renglón…).
const TARJETA = '<div class="card kpi', RENGLON = '<li>', DONA = 'class="drow"', BARRA = '<div class="hrow"', BOTON = '<button';
const pulsar = (a, pieza, dice) => { const h = a.el('#view').innerHTML.split(pieza).slice(1).find((c) => texto('<x' + c).startsWith(dice)); assert.ok(h, 'no se ve ' + dice);
  const [, act, , arg] = /data-act="(\w+)"( data-a="([^"]*)")?/.exec(h); a.run(`ACT.${act}(...${JSON.stringify(arg == null ? [] : texto(arg).split('|'))})`); };

test('una tarjeta o una gráfica del Panel abre su lista completa, sin los filtros que hubieran quedado puestos', () => {
  const t = (id, x) => ({ id, codigo: id, estado: 'Libre', sede: 'Jerico', ...x });
  const a = abrir({ torre: [t('20001'), t('20002', { sede: 'Sonson' }), t('20003', { estado: 'Malo' })], monitor: [{ id: 'm1', codigom: '30001', estado: 'Libre' }], admin: [{ id: 'a1', tipo: 'UPS', codigo: '70001', estado: 'Activo', sede: 'Sonson' }, { id: 'a2', tipo: 'Servidor', codigo: '70002', estado: 'Activo' }], log: [{ id: 'l1', ts: '2026-12-01T08:00', accion: 'Registro nuevo', tipo: 'torre', codigo: '20001' }] });
  const sucios = "Object.assign(CUI.libres,{q:'zz',tipo:'monitor',sede:'Medellin',operacion:'Infondo'});Object.assign(UI.torre,{q:'zz',sede:'Medellin',dup:true});Object.assign(AUI2,{q:'zz',tipo:'UPS',sede:'Medellin',estado:'Disponible'});LOGQ='zz';";
  const abre = (pieza, dice, tabla, n, tipo = '') => { a.run(`${sucios}go('panel');setPT('${tipo}')`); pulsar(a, pieza, dice); assert.equal(a.filas(tabla).length, n, `${tipo || 'todos'} › ${dice}`); };
  abre(TARJETA, 'Libres', '#cw', 3); abre(DONA, 'Libres', '#cw', 3); abre(BOTON, 'Ver libres', '#cw', 3); abre(TARJETA, 'Torres', '#tw', 3); abre(BOTON, 'Ver historial', '#lw', 1);
  abre(DONA, 'Activos', '#admw', 2, 'admin'); abre(BOTON, 'Ver datos', '#admw', 2, 'admin'); abre(BOTON, 'Ver datos', '#tw', 3, 'torre');
  // Agentes: su buscador también llega vacío.
  a.run("go('agentes')"); a.escribir('#ag2q', 'zz'); a.run("go('panel');setPT('')"); pulsar(a, TARJETA, 'Agentes'); assert.match(a.el('#view').innerHTML, /id="ag2q"[^>]*value=""/);
  // Por el menú, cada lista conserva los filtros que la persona dejó; y dentro de Equipos administrables, las tarjetas se siguen sumando al tipo elegido.
  a.run(sucios + "go('panel');go('libres')"); assert.equal(a.filas('#cw').length, 0);
  a.run("Object.assign(AUI2,{q:'',sede:'',estado:''});go('admin')"); pulsar(a, TARJETA, '1Activo'); assert.deepEqual(a.filas('#admw').map((f) => f[1]), ['UPS']);
});

test('«Actas pendientes» y «Actas atrasadas» del Panel abren esas actas, aunque antes se estuviera en Firmadas o en Novedades de GH', () => {
  const acta = (id, x) => ({ id, numero: 'ACT-2026-000' + id, tipo: 'entrega', creada: '2026-11-02T08:00', nombre: 'Ana Inventada', cedula: '900000123', items: [], ...x });
  const a = abrir({ actas: [acta('1'), acta('2'), acta('3', { firmada: { fileId: 'x', fileName: 'x.pdf', fecha: '2026-11-03T08:00' } })] });
  for (const modo of ["ACMODE='firm';ACUI.est='firmada'", "ACMODE='gh'", "ACMODE='pend';ACUI.est='generar';ACUI.q='zz';ACUI.tipo='baja'"]) {
    for (const [pieza, dice, est] of [[TARJETA, 'Actas pendientes', 'pend'], [RENGLON, 'Actas pendientes', 'pend'], [RENGLON, 'Actas atrasadas', 'late']]) {
      a.run(`${modo};go('panel')`); pulsar(a, pieza, dice);
      assert.deepEqual([a.run('CUR'), a.run('ACMODE'), a.run('ACUI.est'), a.filas('#acw').length], ['actas', 'pend', est, 2], `${modo} → ${dice}`);
    }
  }
});

test('Panel con «Administrables»: las barras por sede y por operación abren los administrables, no las torres', () => {
  const a = abrir({ torre: [{ id: 't1', codigo: '20001', estado: 'Libre', sede: 'Jerico' }], admin: [{ id: 'a1', tipo: 'UPS', codigo: '70001', estado: 'Activo', sede: 'Jerico' }, { id: 'a2', tipo: 'Servidor', codigo: '70002', estado: 'Disponible', sede: 'Jerico' }, { id: 'a3', tipo: 'Servidor', codigo: '70003', estado: 'Activo' }] });
  for (const [dice, codigos] of [['Jerico', ['70001', '70002']], ['Sin sede', ['70003']], ['Sin operación', ['70001', '70002', '70003']]]) {
    a.run("go('panel');setPT('admin')"); pulsar(a, BARRA, dice);
    assert.deepEqual([a.run('CUR'), a.filas('#admw').map((f) => f[0]).sort()], ['admin', codigos], dice);
  }
});

test('«Agentes sin nombre o sin cédula» › Ver muestra solo a esos, y desde ahí se abre cada uno', () => {
  const a = abrir({ agentes: [{ id: 'g1', nombre: 'Ana Inventada', cedula: '900000123', estado: 'Activo' }, { id: 'g2', nombre: 'Beto Inventado', cedula: '', estado: 'Activo' }, { id: 'g3', nombre: '', cedula: '900000456', estado: 'Activo' }] }, [{ id: 'e1', nombre: 'Ana Inventada', numId: '900.000.123', estado: 'Activo' }]);
  pulsar(a, RENGLON, 'Agentes sin nombre o sin cédula2');
  const h = a.el('#mbody').innerHTML;
  assert.deepEqual(filas(h).map((f) => f.slice(0, 2)), [['Beto Inventado', 'FALTA CÉDULA'], ['FALTA NOMBRE', '900000456']]);
  assert.ok(h.includes('data-act="openAgDetail" data-a="g2"'));
});

// ── Listas, fichas y PDF ──
test('el PDF de la lista dice lo mismo que la pantalla: el rendimiento, y los campos propios (Sí / No, fecha y número)', () => {
  const a = abrir({ torre: [{ id: 't1', codigo: '20001', estado: 'Libre', ram: '4 GB' }, { id: 't2', codigo: '20002', estado: 'Libre' }],
    tipos: [{ key: 'tcam', label: 'Cámaras', one: 'cámara', gen: 'm', desc: '', icon: 'camara', asig: true, rango: 'telefonia', fields: [{ k: 'xgar', l: 'Garantía hasta', t: 'date' }, { k: 'xnoc', l: 'Visión nocturna', t: 'chk' }, { k: 'xmpx', l: 'Megapíxeles', t: 'num' }] }],
    tcam: [{ id: 'c1', codigo: '50001', estado: 'Libre', xgar: '2027-03-31', xnoc: '1', xmpx: 12, precio: 150000 }, { id: 'c2', codigo: '50002', estado: 'Libre', xnoc: '' }] });
  const col = (h, nombre) => { const i = h.split(/<th(?=[ >])/).slice(1).map((x) => texto('<th' + x.split('</th>')[0]).replace(/ [▲▼]$/, '')).indexOf(nombre); return filas(h).map((f) => f[i]); };
  for (const [sk, nombre, dice] of [['torre', 'Rendimiento', ['Bajo', 'Sin dato']], ['tcam', 'Garantía hasta', ['31/03/2027', '']], ['tcam', 'Visión nocturna', ['Sí', '']]]) {
    a.run(`go('${sk}');printList('${sk}')`);
    assert.deepEqual([col(a.el('#tw').innerHTML, nombre), col(a.el('#print').innerHTML, nombre)], [dice, dice], nombre);
  }
  // La ficha: el precio es plata; un número propio, no.
  a.run("openDetail('tcam','c1')"); const ficha = texto(a.el('#mbody').innerHTML);
  assert.match(ficha, /Megapíxeles12(?!\d)/); assert.match(ficha, /Precio\$\s?150\.000/);
  a.run("printFicha('tcam','c1')"); assert.match(texto(a.el('#print').innerHTML), /Megapíxeles12(?!\d)/);
});

test('Historial: el buscador, el conteo y el Excel dicen lo mismo, también con más de 1.000 movimientos', () => {
  const log = Array.from({ length: 1205 }, (_, i) => ({ id: 'zzinterno' + i, ts: i < 3 ? '2026-11-30T23:59' : '2026-12-01T08:00', usuario: 'Sistemas Uno', accion: i % 5 ? 'Edición' : 'Registro nuevo', tipo: 'torre', codigo: String(20001 + i), detalle: '' }));
  const a = abrir({ log }), ver = () => [a.el('#lc').textContent, a.filas('#lw').length];
  const excel = () => { a.run('exportLog()'); return a.excel().filas.length - 1; };
  a.run("go('historial')");
  assert.deepEqual([...ver(), excel()], ['1205 movimiento(s) (se ven los primeros 1000; el Excel los trae todos)', 1000, 1205]);
  for (const [q, n] of [['registro', 241], ['30/11/2026', 3], ['20001', 1]]) { a.escribir('#lq', q); assert.deepEqual([...ver(), excel()], [n + ' movimiento(s)', n, n], q); }
  a.escribir('#lq', 'zzinterno'); assert.deepEqual(ver(), ['0 movimiento(s)', 0], 'sin los códigos internos');
  // El Excel completo del Panel sigue trayendo todo el historial.
  a.run('exportAll()'); const wb = XLSX.read(a.descargas.at(-1).blob.partes[0]);
  assert.equal(XLSX.utils.sheet_to_json(wb.Sheets.Historial).length, 1205);
});

// ── Excel ──
test('el Excel de una lista sin filas trae los títulos, los mismos y en el mismo orden que con filas', () => {
  const titulos = (a, js) => { a.run(js); return a.excel().filas[0]; };
  const lleno = abrir({ torre: [{ id: 't1', codigo: '20001', serialt: 'S1', estado: 'Libre' }, { id: 't2', codigo: '20002', estado: 'Malo' }, { id: 't3', codigo: '20003', estado: 'En reparación' }, { id: 't4', codigo: '20004', estado: 'Asignado', persona: 'Ana Inventada' }], admin: [{ id: 'a1', tipo: 'UPS', codigo: '70001', estado: 'Activo' }], log: [{ id: 'l1', ts: '2026-12-01T08:00', accion: 'Edición' }] });
  const vacio = abrir({});
  for (const js of ["exportCombo('libres')", "exportCombo('malos')", "exportCombo('reparacion')", "exportCombo('asignados')", 'exportAdmin()', 'exportLog()', "exportView('torre')"]) {
    const con = titulos(lleno, js), sin = titulos(vacio, js);
    assert.ok(con.length > 5 && !con.includes(''), js); assert.deepEqual(sin, con, js);
  }
});

// ── Agentes ──
test('Agentes: la cédula se encuentra con puntos o sin ellos, y se ve todo lo que tiene cada persona', () => {
  const p = (id, nombre, numId) => ({ id, nombre, numId, estado: 'Activo', centro: 'Infondo' });
  const mon = (id) => ({ id, codigom: 'M' + id, estado: 'Asignado', agenteId: 'gh-e1', persona: 'Ana Inventada', identificacion: '900000123' });
  const a = abrir({ agentes: [{ id: 'gh-e1', ghId: 'e1', nombre: 'Ana Inventada', cedula: '900000123', estado: 'Activo' }], monitor: [mon('1'), mon('2')], torre: [{ ...mon('3'), codigo: 'T3' }] }, [p('e1', 'Ana Inventada', '900.000.123'), p('e2', 'Beto Inventado', '900000456'), p('e3', 'Caro 77 Inventada', 'PPT-901')]);
  a.run("go('agentes')");
  const busca = (q) => { a.escribir('#ag2q', q); return a.filas('#ag2w').map((f) => f[1]); };
  for (const q of ['900000123', '900.000.123', '900.000.12', '000123', 'ana inv']) assert.deepEqual(busca(q), ['Ana Inventada'], q);
  for (const q of ['900000456', '900.000.456']) assert.deepEqual(busca(q), ['Beto Inventado'], q);
  assert.deepEqual([busca('77'), busca('ppt-901'), busca('900').length, busca('900.000.999').length], [['Caro 77 Inventada'], ['Caro 77 Inventada'], 2, 0]);
  busca(''); assert.equal(a.filas('#ag2w')[0][4], 'T3M1M2', 'la torre y los dos monitores');
});

// ── Actas ──
test('Actas: el buscador encuentra lo que se ve en el renglón y el serial de los elementos', () => {
  const item = { elem: 'Torre', codigo: '20001', eqCode: '20001', desc: 'MARCA UNO', serial: 'SER-77' };
  const a = abrir({ actas: [{ id: 'zzinterno1', numero: 'ACT-2026-0001', tipo: 'entrega', creada: '2026-11-30T08:00', nombre: 'Ana Inventada', cedula: '900000123', obs: 'Ingreso a la campaña', items: [item] }, { id: 'zzinterno2', numero: 'ACT-2026-0002', tipo: 'devolucion', creada: '2026-12-01T08:00', nombre: 'Beto Inventado', cedula: '900000456', motivo: 'Cambio de puesto', items: [] }] });
  a.run("go('actas')");
  const busca = (q) => { a.escribir('#acq', q); return a.filas('#acw').map((f) => f[0].slice(0, 13).trim()); };
  for (const q of ['campaña', '30/11/2026', 'entrega', 'ser-77', 'marca uno', '900.000.123', 'ana inventada', 'act-2026-0001', '20001']) assert.deepEqual(busca(q), ['ACT-2026-0001'], q);
  assert.deepEqual([busca('puesto'), busca('zzinterno'), busca('').length], [['ACT-2026-0002'], [], 2]);
  // Las firmadas, también por el día en que se cerraron.
  a.run("DB.actas[0].firmada={fileId:'x',fileName:'x.pdf',fecha:'2026-12-15T10:00'};acF('firmada')");
  assert.deepEqual([busca('15/12/2026'), busca('firmada'), busca('14/12/2026')], [['ACT-2026-0001'], ['ACT-2026-0001'], []]);
});

test('Panel: el título de la gráfica de un tipo propio dice «las sillas» y «los celulares»', () => {
  const tipo = (key, label, one) => ({ key, label, one, gen: 'm', desc: '', icon: 'otro', asig: true, rango: 'mobiliario', fields: [] });
  const a = abrir({ tipos: [tipo('t1', 'Sillas', 'silla'), tipo('t2', 'Celulares', 'celular'), tipo('t3', 'Memorias USB', 'memoria USB')] });
  for (const [t, dice] of [['t1', 'las sillas'], ['t2', 'los celulares'], ['t3', 'las memorias usb'], ['diadema', 'las diademas'], ['torre', 'las torres'], ['portatil', 'los portátiles']]) {
    a.run(`setPT('${t}')`); assert.ok(texto(a.el('#view').innerHTML).includes(`¿En qué estado están ${dice}?`), dice);
  }
});

test('«Limpiar filtros» está en todas las vistas con filtros y las deja completas, sin cambiar de pestaña', () => {
  const acta = (id, firmada) => ({ id, numero: 'ACT-' + id, tipo: 'entrega', creada: '2026-12-01T08:00', items: [], ...(firmada ? { firmada: { fileId: 'x', fileName: 'x.pdf', fecha: '2026-12-02T08:00' } } : {}) });
  const a = abrir({ torre: ['Libre', 'Asignado', 'En reparación', 'Malo'].flatMap((estado, i) => [1, 2].map((n) => ({ id: 't' + i + n, codigo: 'T' + i + n, estado }))), admin: [1, 2].map((n) => ({ id: 'a' + n, tipo: 'UPS', codigo: '7000' + n, estado: 'Activo' })), actas: [acta('1'), acta('2'), acta('3', true), acta('4', true)] },
    [1, 2].map((n) => ({ id: 'e' + n, nombre: 'Persona ' + n, numId: '90000' + n, estado: 'Activo' })));
  for (const [vista, q, tabla, antes] of [['torre', '#q', '#tw', 8], ['libres', '#cq', '#cw', 2], ['asignados', '#cq', '#cw', 2], ['reparacion', '#cq', '#cw', 2], ['malos', '#cq', '#cw', 2], ['admin', '#admq', '#admw', 2], ['agentes', '#ag2q', '#ag2w', 2], ['actas', '#acq', '#acw', 2]]) {
    a.run(`go('${vista}')`); a.escribir(q, 'nada de nada'); assert.equal(a.filas(tabla).length, 0, vista);
    pulsar(a, BOTON, 'Limpiar filtros'); assert.deepEqual([a.run('CUR'), a.filas(tabla).length], [vista, antes], vista);
  }
  a.run("invActasModo('firm')"); a.escribir('#acq', 'nada'); pulsar(a, BOTON, 'Limpiar filtros');
  assert.deepEqual([a.run('ACMODE'), a.filas('#acw').map((f) => f[0].slice(0, 5))], ['firm', ['ACT-3', 'ACT-4']], 'en Actas firmadas se queda en firmadas');
});

test('dos personas a la vez: cada acta con su número, el mismo que sale en el PDF; lo que no quedó guardado no descarga ningún acta', async () => {
  const db = new Database(':memory:'), Y = new Date().getFullYear(), suyo = { estado: 'Asignado', agenteId: 'g1', persona: 'Ana Inventada', identificacion: '900000123' }; let red = true;
  E.crearTablas(db);
  const api = async (metodo, ruta, cuerpo) => {
    if (!red) throw new Error('sin red');
    if (metodo === 'GET') return { secciones: E.leerTodo(db) };
    const r = E.guardar(db, cuerpo, 'x'); if (r.status !== 200) throw Object.assign(new Error(r.error), { status: r.status, data: r }); return r;
  };
  const datos = { agentes: [{ id: 'g1', nombre: 'Ana Inventada', cedula: '900000123' }], monitor: [1, 2, 3, 4, 5].map((n) => ({ id: 'm' + n, codigom: '3000' + n, propiedad: 'InConexion', ...suyo })), actas: [{ id: 'x1', numero: `ACT-${Y}-0007`, creada: Y + '-01-02T08:00', tipo: 'entrega', items: [] }] };
  assert.equal(E.guardar(db, { copia: true, cambios: Object.fromEntries(Object.entries(datos).map(([k, v]) => [k, { valor: JSON.stringify(v), version: 0 }])) }, 'x').status, 200);
  const persona = () => { const p = abrir(E.leerTodo(db), [], {}, api); p.run('var pdf=[];pdfActa=(a)=>pdf.push(a.numero);var dijo=[];toast=(t)=>dijo.push(t)'); return p; };
  const recibir = (p, id, motivo = 'Retiro') => { p.run(`ACT.openRecibo('g1','monitor','${id}')`); p.el('#rcM').value = motivo; p.el('#rcPdf').files = []; return p.run(`ACT.doRecibo('g1','monitor','${id}')`); };
  const guardadas = () => JSON.parse(E.leerTodo(db).actas.valor), deEquipo = (id) => guardadas().filter((a) => a.items.some((i) => i.eqId === id || i.key.startsWith(id + ':'))).map((a) => a.numero);
  const A = persona(), B = persona();
  await Promise.all([recibir(A, 'm1'), recibir(B, 'm2')]); // A y B abrieron antes de que la otra guardara
  assert.deepEqual([...A.run('pdf'), ...B.run('pdf')].sort(), [`ACT-${Y}-0008`, `ACT-${Y}-0009`], 'dos números seguidos');
  assert.deepEqual([deEquipo('m1'), deEquipo('m2')], [[...A.run('pdf')], [...B.run('pdf')]], 'cada PDF lleva el número que quedó guardado');
  assert.match(texto(B.el('#mbody').innerHTML), new RegExp(`Acta ${B.run('pdf[0]')} generada`), 'y es el que se ve');
  // La misma devolución, las dos: queda la primera; a la segunda no le sale un acta de algo que no se guardó.
  await recibir(A, 'm3'); await recibir(B, 'm3', 'Se dañó');
  assert.deepEqual([A.run('pdf').length, B.run('pdf').length, deEquipo('m3').length], [2, 1, 1]); assert.equal(B.avisos.at(-1)[0], 'choque');
  // Sin red: el movimiento queda pendiente y el acta se descarga cuando se guarde.
  red = false; await recibir(A, 'm4');
  assert.equal(A.run('pdf').length, 2, 'sin red no hay PDF'); assert.match(A.run('dijo').at(-1), /No hay conexión con SinCo/); assert.equal(deEquipo('m4').length, 0);
  red = true; await A.run('INV_STORE').vaciar(); assert.deepEqual(deEquipo('m4'), [`ACT-${Y}-0011`]);
  A.run(`ACT.dlActa(DB.actas.find(a=>a.items.some(i=>i.key.startsWith('m4:'))).id)`); assert.equal(A.run('pdf').at(-1), `ACT-${Y}-0011`);
  // El acta manual, igual; y su número queda también en el Historial.
  const C = persona(); C.run("ACT.openActaGen('g1')"); Object.assign(C.el('#agSel'), { value: 'g1' }); C.el('#agTipo').value = 'entrega'; C.el('#agFecha').value = ''; C.listas['[data-item]:checked'] = [{ dataset: { item: 'm5:equipo' } }];
  await C.run('ACT.doActaGen()'); assert.deepEqual([[...C.run('pdf')], deEquipo('m5')], [[`ACT-${Y}-0012`], [`ACT-${Y}-0012`]]);
  const todo = E.leerTodo(db); assert.ok(JSON.parse(todo.log.valor).some((l) => l.accion === 'Acta generada' && l.detalle.startsWith(`ACT-${Y}-0012 ·`))); assert.ok(!JSON.stringify(todo).includes('Por asignar'));
  assert.equal(new Set(guardadas().map((a) => a.numero)).size, 6, 'ninguno se repite');
});

// ── 24/12/2026 (aprobado por el usuario): el número de un acta eliminada no se vuelve a usar nunca ──
const Y = new Date().getFullYear();
// Una base vacía con lo que se le pida, y personas que la abren cada una en su navegador.
function conServidor(datos) {
  const db = new Database(':memory:'); E.crearTablas(db);
  const poner = (cambios, extra) => { const hay = E.leerTodo(db); return E.guardar(db, { ...extra, cambios: Object.fromEntries(Object.entries(cambios).map(([k, v]) => [k, { valor: JSON.stringify(v), version: hay[k] ? hay[k].version : 0 }])) }, 'x'); };
  const api = async (metodo, ruta, cuerpo) => {
    if (metodo === 'GET') return { secciones: E.leerTodo(db) };
    const r = E.guardar(db, cuerpo, 'x'); if (r.status !== 200) throw Object.assign(new Error(r.error), { status: r.status, data: r }); return r;
  };
  assert.equal(poner(datos, { copia: true }).status, 200);
  return { db, poner,
    de: (k) => { const s = E.leerTodo(db)[k]; return s ? JSON.parse(s.valor) : []; },
    numeros() { return this.de('actas').map((a) => a.numero); },
    persona() { const p = abrir(E.leerTodo(db), [], {}, api); p.run('var pdf=[];pdfActa=(a)=>pdf.push(a.numero);var dijo=[];toast=(t)=>dijo.push(t);var pregunto=[];ask=async(t)=>{pregunto.push(t);return true}'); return p; } };
}
const recibir = (p, id) => { p.run(`ACT.openRecibo('g1','monitor','${id}')`); p.el('#rcM').value = 'Retiro'; p.el('#rcPdf').files = []; return p.run(`ACT.doRecibo('g1','monitor','${id}')`); };
const eliminar = async (p, numero) => { await p.run(`ACT.delActa(DB.actas.find(a=>a.numero==='${numero}').id)`); await p.run('INV_STORE').guardarAhora(); };
const MONITORES = [1, 2, 3, 4, 5, 6, 7, 8].map((n) => ({ id: 'm' + n, codigom: '3000' + n, propiedad: 'InConexion', estado: 'Asignado', agenteId: 'g1', persona: 'Ana Inventada', identificacion: '900000123' }));
const ANA = [{ id: 'g1', nombre: 'Ana Inventada', cedula: '900000123' }];
const N = (n) => `ACT-${Y}-${String(n).padStart(4, '0')}`;

test('el número de un acta eliminada no lo toma la siguiente: ni al eliminar la última, ni entre dos personas a la vez, ni con «Borrar todo»', async () => {
  const s = conServidor({ agentes: ANA, monitor: MONITORES }), A = s.persona();
  await recibir(A, 'm1'); await recibir(A, 'm2'); assert.deepEqual([...A.run('pdf')], [N(1), N(2)]);
  await eliminar(A, N(2)); assert.deepEqual(s.numeros(), [N(1)]);
  assert.match(texto(A.run('pregunto[0]')), new RegExp(`¿Eliminar el registro del acta ${N(2)}\\? Su número no se vuelve a usar\\.$`), 'y al eliminarla lo dice');
  await recibir(A, 'm3'); assert.equal(A.run('pdf').at(-1), N(3), 'antes volvía a salir el 2, que puede estar impreso y firmado');
  // Dos personas a la vez: una elimina la última y la otra genera una nueva sin haberse enterado.
  const B = s.persona(); await Promise.all([eliminar(A, N(3)), recibir(B, 'm4')]);
  assert.deepEqual([s.numeros(), [...B.run('pdf')]], [[N(4), N(1)], [N(4)]], 'la nueva no toma el de la eliminada, y las demás siguen igual');
  // Se eliminan todas, y después «Borrar todo»: tampoco vuelve a empezar.
  const C = s.persona(); await eliminar(C, N(4)); await eliminar(C, N(1)); assert.deepEqual(s.numeros(), []);
  await recibir(C, 'm5'); assert.deepEqual(s.numeros(), [N(5)]);
  await C.run('wipe()'); await C.run('INV_STORE').guardarAhora(); assert.deepEqual([s.numeros(), s.de('monitor').length], [[], 0]);
  assert.equal(s.poner({ agentes: ANA, monitor: MONITORES }, { copia: true }).status, 200);
  const D = s.persona(); await recibir(D, 'm6'); assert.deepEqual(s.numeros(), [N(6)]);
  // Cada año tiene su cuenta.
  assert.equal(s.poner({ actas: [{ id: 'z1', numero: 'Por asignar (z1)', creada: `${Y + 1}-01-02T08:00`, items: [] }, { id: 'z2', numero: 'Por asignar (z2)', creada: `${Y}-12-31T08:00`, items: [] }, ...s.de('actas')] }).status, 200);
  assert.deepEqual(s.numeros(), [`ACT-${Y + 1}-0001`, N(7), N(6)]);
});

test('«Restaurar copia» y «Revertir carga»: cada acta vuelve con su número, y los que ya se usaron no se repiten', async () => {
  const s = conServidor({ agentes: ANA, monitor: MONITORES }), A = s.persona();
  await recibir(A, 'm1'); await recibir(A, 'm2'); const copia = JSON.stringify(E.documento(s.db));
  await eliminar(A, N(2)); await recibir(A, 'm3'); assert.deepEqual(s.numeros(), [N(3), N(1)]);
  // La copia de antes: vuelve la 2 (con su número) y se va la 3, que también queda usada.
  const { v, ...doc } = JSON.parse(copia); assert.equal(v, 2); assert.equal(s.poner(doc, { copia: true }).status, 200); assert.deepEqual(s.numeros(), [N(2), N(1)]);
  const B = s.persona(); await recibir(B, 'm4'); assert.deepEqual(s.numeros(), [N(4), N(2), N(1)]);
  // Una copia de otro computador, con un acta que allá se eliminó (solo queda en su historial): ese papel también existe.
  assert.equal(s.poner({ actas: s.de('actas'), log: [{ id: 'l1', accion: 'Acta eliminada', detalle: N(9) }, { id: 'l2', accion: 'Edición', detalle: N(500) }] }, { copia: true }).status, 200);
  const C = s.persona(); await recibir(C, 'm5'); assert.equal(s.numeros()[0], N(10));
  // Una carga de Excel que entrega algo crea su acta. Al revertirla, el acta se va y su número queda usado.
  const nueva = { id: 'k1', numero: 'Por asignar (k1)', creada: `${Y}-12-24T08:00`, items: [] };
  const r = s.poner({ actas: [nueva, ...s.de('actas')] }, { carga: { archivo: 'x.xlsx', modo: 'agregar', filas: 1, cargadas: 1, rechazadas: 0, orden: [] } }); assert.deepEqual([r.status, s.numeros()[0]], [200, N(11)]);
  assert.equal(E.revertirCarga(s.db, r.carga, 'x').status, 200); assert.deepEqual(s.numeros(), [N(10), N(4), N(2), N(1)]);
  const D = s.persona(); await recibir(D, 'm6'); assert.equal(s.numeros()[0], N(12));
  // Y si la carga quitó un acta (no hay forma en la pantalla, pero por si acaso), al revertirla vuelve con el suyo.
  const q = s.poner({ actas: s.de('actas').slice(1) }, { carga: { archivo: 'y.xlsx', modo: 'reemplazar', filas: 0, cargadas: 0, rechazadas: 0, orden: [] } });
  assert.equal(E.revertirCarga(s.db, q.carga, 'x').status, 200); assert.deepEqual(s.numeros().sort(), [N(1), N(10), N(12), N(2), N(4)].sort());
});

test('dos actas con el mismo número en una copia de antes: a la más nueva el servidor le pone uno que nadie ha usado', async () => {
  const acta = (id, n, dia) => ({ id, numero: N(n), creada: `${Y}-01-0${dia}T08:00`, tipo: 'entrega', items: [] });
  const s = conServidor({ agentes: ANA, monitor: MONITORES, actas: [acta('a3', 3, 3), acta('a2', 2, 2), acta('a1', 1, 1)] }), A = s.persona();
  await eliminar(A, N(3)); assert.equal(s.poner({ actas: [acta('b2', 2, 4), acta('a2', 2, 2), acta('a1', 1, 1)] }, { copia: true }).status, 200);
  const B = s.persona(); await B.run('INV_STORE').vaciar(); // al abrir, la app de Edwin arregla las repetidas
  assert.deepEqual(s.de('actas').map((a) => [a.id, a.numero]), [['b2', N(4)], ['a2', N(2)], ['a1', N(1)]], 'antes le ponía el 3, el de la eliminada');
});

test('una página abierta desde antes, que todavía le pone ella el número al acta, no puede usar uno que ya se usó', () => {
  const s = conServidor({ actas: [{ id: 'a1', numero: N(5), items: [] }] }), nueva = (id, n) => ({ id, numero: N(n), items: [] });
  assert.equal(s.poner({ actas: [] }).status, 200, 'se elimina la 5');
  const r = s.poner({ actas: [nueva('a2', 5)], agentes: ANA }); assert.equal(r.status, 422); assert.match(r.error, new RegExp(`^El número ${N(5)} ya es de otra acta\\. Recarga la página .* no la uses\\.$`));
  assert.deepEqual([s.numeros(), s.de('agentes')], [[], []], 'no se guarda nada');
  assert.equal(s.poner({ actas: [nueva('a2', 6)] }).status, 200, 'con uno que no se ha usado, sí'); assert.equal(s.poner({ actas: [{ ...nueva('a2', 6), obs: 'con una nota' }] }).status, 200, 'y la que ya está se edita como siempre');
});

test('la migración anota los números que ya se usaron, también los de actas eliminadas, y no cambia ninguna acta', () => {
  const db = new Database(':memory:'); E.crearTablas(db);
  const sec = db.prepare("INSERT INTO inv_estado (seccion, valor, version, actualizadoAt) VALUES (?,?,3,'x')"), actas = JSON.stringify([{ id: 'a', numero: 'ACT-2026-0003' }, null, { id: 'b', numero: 'sin número' }]);
  sec.run('actas', actas); sec.run('monitor', 'esto no es JSON');
  sec.run('log', JSON.stringify([{ accion: 'Acta eliminada', detalle: 'ACT-2026-0007' }, { accion: 'Acta generada', detalle: 'ACT-2025-0002 · Acta de entrega' }, { accion: 'Edición', detalle: 'ACT-2026-0900' }, { accion: 'Acta firmada subida', detalle: 'ACT-2026-0800.pdf · 1 elemento(s)' }]));
  assert.deepEqual(E.anotarActas(db), [{ anio: '2025', mayor: 2 }, { anio: '2026', mayor: 7 }], 'lo escrito a mano en otra parte no cuenta');
  db.prepare("INSERT INTO inv_respaldo (fecha, afectados, valor) VALUES ('x', 1, ?)").run(JSON.stringify({ v: 2, actas: [{ id: 'c', numero: 'ACT-2026-0011' }], log: [{ accion: 'Acta eliminada', detalle: 'ACT-2024-0004' }] }));
  db.prepare("INSERT INTO inv_respaldo (fecha, afectados, valor) VALUES ('x', 1, 'roto')").run();
  db.prepare("INSERT INTO inv_cargas (fecha, modo, filas, cargadas, rechazadas, cambios) VALUES ('x', 'agregar', 1, 1, 0, ?)").run(JSON.stringify({ torre: { t: [null, { id: 't' }] }, actas: { d: [null, { id: 'd', numero: 'ACT-2026-0015' }] } }));
  assert.deepEqual(E.anotarActas(db), [{ anio: '2024', mayor: 4 }, { anio: '2025', mayor: 2 }, { anio: '2026', mayor: 15 }], 'y los de las copias y las cargas');
  assert.deepEqual(db.prepare("SELECT valor, version FROM inv_estado WHERE seccion = 'actas'").get(), { valor: actas, version: 3 });
});

test('el botón «PDF» de un acta que todavía no se ha guardado lo explica; no la saca con «Por asignar» impreso', () => {
  const acta = { creada: '2026-12-24T08:00', tipo: 'entrega', fecha: '2026-12-24', nombre: 'Ana Inventada', cedula: '900000123', items: [] };
  const a = abrir({ actas: [{ ...acta, id: 'k1', numero: 'Por asignar (k1)' }, { ...acta, id: 'k2', numero: 'ACT-2026-0002' }] });
  a.run(`var escrito=[],dijo=[];toast=(t)=>dijo.push(t);window.jspdf={jsPDF:function(){return new Proxy({},{get:(_,k)=>k==='text'?(t)=>escrito.push([].concat(t).join(' ')):k==='splitTextToSize'?(t)=>[String(t)]:k==='getNumberOfPages'?()=>1:()=>{}})}}`);
  a.run("ACT.dlActa('k1')"); assert.deepEqual([a.descargas.length, a.run('escrito').length], [0, 0]); assert.match(a.run('dijo').at(-1), /todavía no se ha guardado en SinCo, así que no tiene número/);
  a.run("ACT.dlActa('k2')"); assert.match(a.descargas.at(-1).nombre, /^ACT-2026-0002_/, 'la que ya tiene número sale como siempre'); assert.ok([...a.run('escrito')].includes('ACT-2026-0002')); assert.equal(a.run('dijo').length, 1);
});

// ── En el celular ──
test('celular: el título y el texto no quedan debajo de los botones, y el código de cada equipo se ve', () => {
  const css = lee('inventario.css').replace(/\r\n/g, '\n'), nueva = G.CSS_REVISION.trim().replace(/\r\n/g, '\n'), app = lee('inventario-app.js'), gh = lee('inventario-gh.js');
  assert.ok(css.trim().endsWith(nueva), 'lo servido es lo que pone el generador, y va al final');
  const en = (ancho) => nueva.split(`@media (max-width:${ancho}px){`)[1].split('\n}')[0], siempre = nueva.split('@media')[0];
  assert.match(siempre, /\.f \.dest input\{width:auto;flex:none\}/, '«¿A dónde pasa?»: la opción no se parte, en ningún ancho');
  assert.match(en(768), /\.headrow>div:first-child:not\(:only-child\)\{flex:1 1 260px!important\}/); assert.match(en(768), /\.mbody fieldset>table\.t[^{]*\{display:block;overflow-x:auto\}/, 'la tabla de una ficha no se sale de su recuadro');
  assert.match(en(640), /#cw td\.act[^{]*#admw td\.act\{position:static/); assert.match(en(640), /\.hb\.money \.hrow\{grid-template-columns:minmax\(0,1fr\) auto!important\}/, 'los valores en pesos caben en su tarjeta');
  // Y son los nombres que usa el código de Edwin: si su HTML los cambia, hay que volver a mirarlo.
  assert.match(app, /class="headrow"><div style="flex:1;min-width:280px"/); assert.match(gh, /<div class="dest">/); assert.ok(app.includes("class=\"hb ${fmt.money?'money':''}\"") && app.includes('id="admw"') && (app + gh).includes('id="cw"'));
});

// ── Botones y ventanas ──
test('«Ir a Asignados de esta persona» muestra todo lo que tiene, aunque hubieran quedado filtros puestos', () => {
  const suyo = { estado: 'Asignado', agenteId: 'g1', persona: 'Ana Inventada', identificacion: '900000123' };
  const a = abrir({ agentes: [{ id: 'g1', nombre: 'Ana Inventada', cedula: '900000123' }], torre: [{ id: 't1', codigo: '20001', sede: 'Jerico', ...suyo }], mouse: [{ id: 'm1', codigomouse: '40001', sede: 'Sonson', ...suyo }], monitor: [{ id: 'm2', codigom: '30001', estado: 'Asignado', persona: 'Otra Persona', identificacion: '900000124' }] });
  a.run("Object.assign(CUI.asignados,{tipo:'mouse',sede:'Medellin',operacion:'Infondo'});ACT.irAsignados('g1')");
  assert.equal(a.run('CUR'), 'asignados'); assert.deepEqual(a.filas('#cw').map((f) => f[1]).sort(), ['20001', '40001']);
});

test('recibir con el acta ya firmada: si el PDF no se pudo guardar, lo dice; ya no dice «guardada firmada»', async () => {
  const suyo = { estado: 'Asignado', agenteId: 'g1', persona: 'Ana Inventada', identificacion: '900000123' };
  const recibir = async (una, falla) => {
    const a = abrir({ agentes: [{ id: 'g1', nombre: 'Ana Inventada', cedula: '900000123' }], monitor: [{ id: 'm1', codigom: '30001', ...suyo }] }), pdf = [{ name: 'firmada.pdf', type: 'application/pdf', size: 10 }];
    if (falla) a.run("IDB.put=async()=>{throw new Error('sin conexión')}");
    a.listas['.rtChk'] = [{ checked: true, dataset: { v: 'monitor|m1' } }]; a.listas['.rtDest'] = [{ value: 'Libre', dataset: { v: 'monitor|m1' } }];
    a.run(una ? "ACT.openRecibo('g1','monitor','m1')" : "ACT.openReciboTodo('g1')");
    a.el(una ? '#rcM' : '#rtM').value = 'Retiro'; a.el(una ? '#rcPdf' : '#rtPdf').files = pdf;
    await a.run(una ? "ACT.doRecibo('g1','monitor','m1')" : "ACT.doReciboTodo('g1')");
    assert.deepEqual([a.guardado().monitor[0].estado, a.guardado().actas.length, !!a.guardado().actas[0].firmada], ['Libre', 1, !falla], 'el elemento sí se recibió');
    return texto(a.el('#mbody').innerHTML);
  };
  for (const una of [true, false]) {
    assert.match(await recibir(una, false), /guardada firmada/);
    const dice = await recibir(una, true); assert.match(dice, /el PDF firmado no se guardó: súbalo en Actas/); assert.doesNotMatch(dice, /guardada firmada/);
  }
});

test('«Historial y actas» de una persona: después de subir o quitar un PDF, o de guardar sus datos, sigue en su ficha', async () => {
  const a = abrir({ agentes: [{ id: 'g1', nombre: 'Ana Inventada', cedula: '900000123', estado: 'Activo' }], monitor: [{ id: 'm1', codigom: '30001', estado: 'Asignado', agenteId: 'g1', persona: 'Ana Inventada', identificacion: '900000123' }] });
  const abierta = () => { a.el('#modal').classList.contains = (c) => c !== 'hide'; }, enFicha = (que) => { const t = texto(a.el('#mbody').innerHTML); assert.match(t, /Historial de asignaciones/, que); a.el('#mbody').innerHTML = ''; return t; };
  a.run("ACT.verHistAg('g1')"); abierta(); a.run("UPL={aid:'g1',keys:['m1:equipo'],actaId:''}");
  await a.run("onPdf({name:'firmada.pdf',type:'application/pdf',size:10})"); assert.match(enFicha('subir'), /1 con acta firmada/);
  a.run('ask=async()=>true'); await a.run('ACT.delFirma(DB.firmas[0].id)'); assert.match(enFicha('quitar'), /0 con acta firmada/);
  Object.entries({ nombre: 'Ana Inventada Ñ', cedula: '900000123', operacion: '', sede: '', cargo: 'Agente', telefono: '', estado: 'Activo', notas: '' }).forEach(([k, v]) => { a.el('#ag_' + k).value = v; });
  await a.run("ACT.saveAgente('g1')"); assert.match(enFicha('guardar sus datos'), /Ana Inventada Ñ/);
});

test('«Cambiar PDF» muestra el nuevo, también si se cambia en el mismo minuto', async () => {
  const a = abrir({ agentes: [{ id: 'g1', nombre: 'Ana Inventada', cedula: '900000123', estado: 'Activo' }], monitor: [{ id: 'm1', codigom: '30001', estado: 'Asignado', agenteId: 'g1', persona: 'Ana Inventada', identificacion: '900000123' }],
    firmas: [{ id: 'f0', agenteId: 'g1', itemKey: 'm1:equipo', fileId: 'x0', fileName: 'de ayer.pdf', fecha: '2026-12-01T08:00' }] });
  const muestra = () => { a.run("ACT.verHistAg('g1')"); return /<span class="pill g" title="([^"]*)">✓ Firmada/.exec(a.el('#mbody').innerHTML)[1]; };
  for (const name of ['equivocada.pdf', 'la buena.pdf']) { a.run("UPL={aid:'g1',keys:['m1:equipo'],actaId:''}"); await a.run(`onPdf({name:'${name}',type:'application/pdf',size:10})`); a.run("DB.firmas.slice(1).forEach(f=>{f.fecha='2026-12-23T10:15'})"); assert.equal(muestra(), name); }
});

test('«¿Eliminar la torre…?» y «Torre … recibida»: cada tipo con su artículo', async () => {
  const suyo = { estado: 'Asignado', agenteId: 'g1', persona: 'Ana Inventada', identificacion: '900000123' };
  const a = abrir({ tipos: [{ key: 'tsilla1', label: 'Sillas', one: 'silla', gen: 'f', desc: '', icon: 'otro', asig: true, fields: [], rango: 'mobiliario' }], agentes: [{ id: 'g1', nombre: 'Ana Inventada', cedula: '900000123' }], torre: [{ id: 't1', codigo: '20001', ...suyo }], monitor: [{ id: 'm1', codigom: '30001', ...suyo }], tsilla1: [{ id: 's1', codigo: '60001', ...suyo }] });
  a.run('var pregunto="";ask=async(t)=>{pregunto=t;return false}');
  for (const [sk, id, dice, recibe] of [['torre', 't1', '¿Eliminar la torre 20001?', 'Torre 20001 recibida'], ['monitor', 'm1', '¿Eliminar el monitor 30001?', 'Monitor 30001 recibido'], ['tsilla1', 's1', '¿Eliminar la silla 60001?', 'Silla 60001 recibida']]) {
    await a.run(`ACT.delRec('${sk}','${id}')`); assert.ok(texto(a.run('pregunto')).startsWith(dice), texto(a.run('pregunto')));
    a.run(`ACT.openRecibo('g1','${sk}','${id}')`); a.el('#rcM').value = 'Retiro'; a.el('#rcPdf').files = []; await a.run(`ACT.doRecibo('g1','${sk}','${id}')`); assert.ok(texto(a.el('#mbody').innerHTML).startsWith(recibe), texto(a.el('#mbody').innerHTML));
  }
});

test('«Borrar todo» y «Restaurar datos de la plantilla» no deshacen lo que se cambió en «Editar formulario»', async () => {
  for (const que of ['wipe', 'resetSeed']) {
    const a = abrir({ torre: [{ id: 't1', codigo: '20001', estado: 'Libre' }], tipos: [{ key: 'tcelu1', label: 'Celulares', one: 'celular', desc: '', icon: 'celular', asig: true, fields: [], rango: 'telefonia' }], extra: { torre: [{ k: 'x1', l: 'Garantía', t: 'text' }] },
      baseMods: { torre: { marcat: { l: 'Marca de la CPU' }, velocidad: { removed: true } }, tcelu1: { serial: { l: 'IMEI' } } }, lastBackup: '2026-12-01T08:00' });
    a.run('ask=async()=>true'); await a.run(`ACT.${que}()`);
    assert.deepEqual([a.guardado().torre.length, a.guardado().tipos.length], [0, 1], que);
    assert.deepEqual(['marcat', 'velocidad', 'x1'].map((k) => a.run(`(S.torre.F['${k}']||{}).l||''`)), ['Marca de la CPU', '', 'Garantía'], `${que}: el formulario de torres queda como estaba`);
    assert.equal(a.run('S.tcelu1.F.serial.l'), 'IMEI', `${que}: y el de un tipo propio`); assert.equal(a.guardado().lastBackup, '2026-12-01T08:00', `${que}: y la fecha de la última copia`);
  }
});

test('Escape cancela la pregunta y deja abierta la ventana de abajo; sin pregunta, cierra la ventana', async () => {
  const a = abrir({ torre: [{ id: 't1', codigo: '20001', estado: 'Libre' }] });
  const abierta = (sel) => { const c = new Set(['hide']); a.el(sel).classList = { add: (x) => c.add(x), remove: (x) => c.delete(x), contains: (x) => c.has(x) }; return () => !c.has('hide'); };
  const pregunta = abierta('#ask'), ventana = abierta('#modal');
  a.run('document.body.classList.contains=()=>false'); a.el('#ano').click = () => a.el('#ano').onclick();
  a.run("openDetail('torre','t1')"); const fin = a.run("ACT.delRec('torre','t1')");
  assert.deepEqual([pregunta(), ventana()], [true, true]);
  a.tecla('Escape'); assert.deepEqual([pregunta(), ventana()], [false, true], 'cancela la pregunta'); await fin;
  assert.equal(a.run('DB.torre.length'), 1, 'y no elimina nada');
  a.tecla('Escape'); assert.equal(ventana(), false, 'otra vez: cierra la ventana');
});

// ── Excel ──
test('Excel: un estado que no se reconoce se avisa en la vista previa, y al combinar no cambia el que tenía', async () => {
  const datos = () => ({ torre: [{ id: 't1', codigo: '20001', marcat: 'UNO', estado: 'Perdido' }, { id: 't2', codigo: '20002', marcat: 'DOS', estado: 'Malo' }, { id: 't3', codigo: '20003', marcat: 'TRES', estado: 'Malo' }], admin: [{ id: 'a1', tipo: 'Servidor', codigo: '70001', estado: 'Disponible' }] });
  const hojas = { Torres: [{ 'Código torre': '20001', Estado: 'Perdido' }, { 'Código torre': '20002', Estado: 'Dañado' }, { 'Código torre': '20003', Estado: 'en reparacion' }, { 'Código torre': '', Marca: 'NUEVA', Estado: 'Dañado' }], 'Equipos Administrables': [{ Tipo: 'Servidor', 'Código': '70001', Estado: 'Libre' }] };
  const ids = { 20001: 't1', 20002: 't2', 20003: 't3', 70001: 'a1' };
  const cargar = async (modo) => {
    const a = abrir(datos());
    a.run('SINCO_INV.codigos').revisar = async (piezas) => ({ piezas: piezas.map((p) => (modo === 'merge' && ids[p.codigo] ? { codigo: p.codigo, id: ids[p.codigo] } : { codigo: '2999' + p.n })) });
    await a.run('INV_COD').cargar('prueba.xlsx', hojas, modo); return a;
  };
  const m = await cargar('merge');
  assert.match(texto(m.el('#mbody').innerHTML), /Estados que no se reconocen, y cómo quedan esas filas\. Torres: Perdido → sigue el que tenía \(1\) · Torres: Dañado → sigue el que tenía \(1\) · Torres: Dañado → Libre \(1\) · Equipos Administrables: Libre → sigue el que tenía \(1\)/);
  await m.run('ACT.invCargarYa()');
  assert.deepEqual([...m.run("DB.torre.map(r=>r.estado)"), m.run('DB.admin[0].estado')], ['Perdido', 'Malo', 'En reparación', 'Libre', 'Disponible']);
  const g = await cargar('agregar');
  assert.match(texto(g.el('#mbody').innerHTML), /Torres: Perdido → Libre \(1\) · Torres: Dañado → Libre \(2\) · Equipos Administrables: Libre → Activo \(1\)/);
});

test('Excel: volver a subir con «Combinar» lo que se acaba de exportar no crea nada ni cambia nada, tampoco lo que no tiene código', async () => {
  const datos = { torre: [{ id: 't1', codigo: '20001', marcat: 'UNO', serialt: 'SER-1', estado: 'Libre', precio: 1500000, fecha: '2026-12-01T08:30', adicionales: 'Cable\ny base', propiedad: 'InConexion' }, { id: 't2', codigo: '', marcat: 'DOS', serialt: 'PENDIENTE', estado: 'En préstamo', ram: '16 GB', propiedad: 'InConexion' },
      { id: 't3', codigo: '', marcat: 'DOS', serialt: 'PENDIENTE', estado: 'En préstamo', ram: '16 GB', propiedad: 'InConexion' }], monitor: [{ id: 'm1', codigom: 'ALC-7', marcam: 'TRES', estado: 'Malo', propiedad: 'Alcom', precio: 90000 }],
    admin: [{ id: 'a1', tipo: 'Servidor', codigo: '70001', marca: 'CUATRO', serial: 'SER-4', estado: 'Disponible', obs: 'Uno\nDos', propiedad: 'InConexion', fecha: '2026-12-01T08:00' }, { id: 'a2', tipo: 'UPS', codigo: '', estado: 'Activo', propiedad: 'InConexion', fecha: '2026-12-01T08:00' }] };
  const ids = { 20001: 't1', 'ALC-7': 'm1', 70001: 'a1' };
  const subir = async (a, cambia, modo = 'merge', nombre = 'inventario.xlsx') => {
    a.run('exportAll()'); const wb = XLSX.read(a.descargas.at(-1).blob.partes[0], { cellDates: true }), hojas = {};
    for (const h of wb.SheetNames) hojas[h] = XLSX.utils.sheet_to_json(wb.Sheets[h], { defval: '', raw: true });
    if (cambia) cambia(hojas);
    a.run('SINCO_INV.codigos').leer = async () => ({ rangos: [], cargas: [{ id: 1, archivo: 'inventario.xlsx', fecha: '2026-12-01T08:00', cargadas: 6 }] });
    a.run('SINCO_INV.codigos').revisar = async (piezas) => ({ piezas: piezas.map((p) => (modo === 'merge' && ids[p.codigo] ? { codigo: p.codigo, id: ids[p.codigo], ...(p.codigo === 'ALC-7' ? { propiedad: 'Alcom' } : {}) } : p.codigo ? { motivo: 'El código ya está' } : { codigo: '2999' + p.n, nuevo: true })) });
    await a.run('INV_COD').cargar(nombre, hojas, modo); return texto(a.el('#mbody').innerHTML);
  };
  const a = abrir(datos), antes = JSON.stringify(['torre', 'monitor', 'admin'].map((k) => a.run(`JSON.stringify(DB.${k})`)));
  const dice = await subir(a);
  assert.match(dice, /6 filas=6 cargadas\+0 rechazadas/); assert.equal(dice.split('Actualiza el que ya existe').length - 1, 6, 'las seis se reconocen'); assert.doesNotMatch(dice, /dos veces/, 'y no avisa que quedarían dos veces');
  await a.run('ACT.invCargarYa()');
  assert.equal(JSON.stringify(['torre', 'monitor', 'admin'].map((k) => a.run(`JSON.stringify(DB.${k})`))), antes, 'todo queda igual, también los saltos de línea');
  // Si a la fila sin código le cambiaron algo, no se sabe cuál es: es una nueva, como siempre.
  const b = abrir(datos), otra = await subir(b, (h) => { const f = h[Object.keys(h).find((k) => /torre/i.test(k))][1]; f[Object.keys(f).find((k) => /ram/i.test(k))] = '32 GB'; });
  assert.equal(otra.split('Actualiza el que ya existe').length - 1, 5); assert.match(otra, /Ya se cargó un archivo con este nombre/);
  // Un serial que ya está en el sistema se avisa, en «Combinar» y en «Agregar»: el archivo puede tener otro nombre.
  for (const modo of ['merge', 'agregar']) {
    const c = abrir(datos), aviso = await subir(c, (h) => { for (const k in h) h[k] = /torre/i.test(k) ? [{ 'Código torre': '', Marca: 'UNO', Serial: ' ser-1 ' }, { 'Código torre': '', Marca: 'NUEVA', Serial: 'SER-99' }, { 'Código torre': '', Marca: 'NUEVA', Serial: 'PENDIENTE' }] : []; }, modo, 'otro nombre.xlsx');
    assert.match(aviso, /1 serial repetido: Torre ser-1 \(lo tiene Torre 20001\)\. Si es el mismo elemento, quedaría dos veces/, modo);
  }
});

test('Excel: un archivo grande no deja pegada la vista previa: cada fila no se compara con todo el inventario', async () => {
  const N = 300, a = abrir({ torre: Array.from({ length: N }, (_, n) => ({ id: 't' + n, codigo: n % 2 ? String(20001 + n) : '', marcat: 'UNO', serialt: 'SER-' + n, estado: 'Libre', propiedad: 'InConexion' })) });
  a.run('SINCO_INV.codigos').leer = async () => ({ rangos: [], cargas: [] }); a.run('SINCO_INV.codigos').revisar = async (p) => ({ piezas: p.map((x) => ({ codigo: '2' + (5000 + x.n), nuevo: true })) });
  a.run("var veces=0;DB.torre.forEach((r)=>{const v=r.serialt;Object.defineProperty(r,'serialt',{enumerable:true,get(){veces++;return v}})})"); // cuántas veces se mira el serial de los que ya están
  await a.run('INV_COD').cargar('grande.xlsx', { Torres: Array.from({ length: N }, (_, n) => ({ 'Código torre': '', Marca: 'NUEVA', Serial: n ? 'OTRO-' + n : 'SER-9' })) }, 'merge');
  assert.match(texto(a.el('#mbody').innerHTML), /1 serial repetido: Torre SER-9 \(lo tiene Torre 20010\)/);
  assert.ok(a.run('veces') < 20 * N, `${a.run('veces')} veces para ${N} equipos`);
});

// ── El generador ──
// ── 24/12/2026 (pedido del usuario): «Flamingo» y «Practicantes» para asignar equipos. Solo en el Inventario ──
const NUEVAS = ['Flamingo', 'Practicantes'];
test('«Flamingo» y «Practicantes» están en el formulario, en los filtros, en lo que se exporta y en la plantilla; y un Excel se puede volver a importar', async () => {
  const gente = NUEVAS.map((centro, i) => ({ id: 'e' + i, nombre: 'Persona Inventada ' + 'AB'[i], numId: '90000010' + i, estado: 'Activo', centro, sede: 'Jerico' }));
  const datos = { torre: [{ id: 't1', codigo: '20001', marcat: 'UNO', estado: 'Libre', operacion: 'Flamingo', propiedad: 'InConexion' }, { id: 't2', codigo: '20002', marcat: 'DOS', estado: 'Libre', propiedad: 'InConexion' }, { id: 't3', codigo: '20003', marcat: 'TRES', estado: 'Libre', operacion: 'Infondo', propiedad: 'InConexion' }] };
  const a = abrir(datos, gente), opciones = (h, campo) => texto(h.split(`<select ${campo}>`)[1].split('</select>')[0].replace(/<\/option>/g, '|')).split('|').filter(Boolean);
  const estan = (l, donde) => { for (const n of NUEVAS) assert.equal(l.filter((x) => x === n).length, 1, `${n} · ${donde}`); };
  // Donde se elige: el formulario de cada tipo.
  for (const sk of ['torre', 'portatil', 'monitor', 'teclado', 'mouse', 'diadema']) { a.run(`go('ingreso');openForm('${sk}')`); estan(texto(/<select id="i_operacion"[^>]*>(.*?)<\/select>/.exec(a.el('#mbody').innerHTML)[1].replace(/<\/option>/g, '|')).split('|'), 'formulario de ' + sk); }
  // Al entregar, la campaña es la de esa persona en Gestión humana (el filtro de Agentes también sale de ahí).
  a.run("go('agentes')"); estan(opciones(a.el('#view').innerHTML, 'id="ag2op"'), 'filtro de Agentes');
  for (const [i, sk] of [['e0', 't1'], ['e1', 't2']]) { a.listas['.entSel'] = [{ value: 'torre|' + sk }]; a.el('#entObs').value = 'Ingreso'; a.el('#entF').value = ''; await a.run(`ACT.doEntrega('gh-${i}')`); }
  assert.deepEqual(['t1', 't2', 't3'].map((id) => a.run(`find('torre','${id}').operacion`)), ['Flamingo', 'Practicantes', 'Infondo'], 'y las que ya estaban no cambian');
  // Donde se filtra: cada lista y las de Libres, Asignados, En reparación y Malos.
  for (const v of ['torre', 'portatil', 'monitor']) { a.run(`go('${v}')`); estan(opciones(a.el('#view').innerHTML, 'data-f="operacion"'), 'filtro de ' + v); }
  for (const v of ['libres', 'asignados', 'reparacion', 'malos']) { a.run(`go('${v}')`); estan(opciones(a.el('#view').innerHTML, 'data-cf="operacion"'), 'filtro de ' + v); }
  a.run("go('asignados')"); for (const [i, n] of NUEVAS.entries()) { a.run(`CUI.asignados.operacion='${n}';vCombo('asignados')`); assert.equal(a.filas('#cw').length, 1); assert.match(a.filas('#cw')[0].join(' '), new RegExp(`2000${i + 1}.*${n}`)); a.run("exportCombo('asignados')"); assert.deepEqual(a.excel().filas.slice(1).map((f) => f[a.excel().filas[0].indexOf('Operación')]), [n], 'el Excel de esa lista'); }
  for (const n of NUEVAS) { a.run("go('panel')"); pulsar(a, '<div class="hrow"', n); assert.deepEqual([a.run('UI.torre.operacion'), a.filas('#tw').length], [n, 1], 'la barra de esa operación, en el Panel'); }
  // La plantilla las nombra, y el Excel que se exporta se puede volver a subir: también escrita de otra forma queda con su nombre.
  a.run('ACT.invPlantilla()'); assert.ok(NUEVAS.every((n) => a.excel().filas.find((f) => f[0] === 'Operaciones')[1].split(', ').includes(n)));
  a.run('exportAll()'); const wb = XLSX.read(a.descargas.at(-1).blob.partes[0], { cellDates: true }), hojas = Object.fromEntries(wb.SheetNames.map((h) => [h, XLSX.utils.sheet_to_json(wb.Sheets[h], { defval: '', raw: true })]));
  const torres = hojas[wb.SheetNames.find((h) => /torre/i.test(h))], col = Object.keys(torres[0]).find((k) => /operaci/i.test(k)); assert.deepEqual(torres.map((f) => f[col]), [...NUEVAS, 'Infondo']);
  torres[0][col] = 'FLAMINGO'; torres[1][col] = ' practicantes ';
  const b = abrir({}); b.run('SINCO_INV.codigos').leer = async () => ({ rangos: [], cargas: [] }); b.run('SINCO_INV.codigos').revisar = async (p) => ({ piezas: p.map((x) => ({ codigo: x.codigo, nuevo: true })) });
  await b.run('INV_COD').cargar('inventario.xlsx', { Torres: torres }, 'agregar'); await b.run('ACT.invCargarYa()');
  assert.deepEqual(b.run('DB.torre.map(r=>r.operacion).join()'), [...NUEVAS, 'Infondo'].join());
});

test('la migración agrega las dos operaciones a la lista guardada, al final y una sola vez, sin tocar nada más', () => {
  const con = (operaciones) => conServidor({ lists: { sedes: ['Jerico'], operaciones, estados: ['Libre'], propiedades: ['InConexion'] }, torre: [{ id: 't1', codigo: '20001', operacion: 'Infondo', estado: 'Libre' }] });
  const s = con(['Infondo', 'Tecnologia', 'Una propia']), torre = E.leerTodo(s.db).torre;
  assert.deepEqual(E.agregarOperaciones(s.db, NUEVAS), NUEVAS);
  assert.deepEqual(s.de('lists'), { sedes: ['Jerico'], operaciones: ['Infondo', 'Tecnologia', 'Una propia', ...NUEVAS], estados: ['Libre'], propiedades: ['InConexion'] }); assert.equal(E.leerTodo(s.db).lists.version, 2, 'quien la tenga abierta se entera');
  assert.deepEqual(E.agregarOperaciones(s.db, NUEVAS), [], 'otra vez no hace nada'); assert.equal(E.leerTodo(s.db).lists.version, 2); assert.deepEqual(E.leerTodo(s.db).torre, torre);
  // Si Sistemas ya la puso, con otras mayúsculas o tildes, no se repite.
  const t = con([' FLAMINGÓ ', 'Infondo']); assert.deepEqual(E.agregarOperaciones(t.db, NUEVAS), ['Practicantes']); assert.deepEqual(t.de('lists').operaciones, [' FLAMINGÓ ', 'Infondo', 'Practicantes']);
  // Sin una lista guardada (o si no se puede leer), nada: vale la de la app, que ya las trae.
  const u = conServidor({ agentes: ANA }); assert.deepEqual(E.agregarOperaciones(u.db, NUEVAS), []); assert.equal(E.leerTodo(u.db).lists, undefined);
  assert.ok(NUEVAS.every((n) => abrir({}).run('DB.lists.operaciones').includes(n)));
});

test('el generador: cada arreglo está una sola vez en lo que se sirve; si Edwin manda otro HTML, vuelven solos', () => {
  for (const [f, lista] of [['inventario-app.js', G.REVISION_APP], ['inventario-gh.js', G.REVISION_GH]]) {
    const hoy = lee(f).replace(/\r\n/g, '\n');
    let antes = hoy; // se deshacen del último al primero, y se vuelven a hacer como los hace el generador
    for (const [a, b] of lista.slice().reverse()) { assert.equal(antes.split(b).length, 2, `${f}: ${b.slice(0, 80)}`); antes = antes.replace(b, () => a); }
    assert.ok(G.conRevision(antes, lista) === hoy, f);
  }
});
