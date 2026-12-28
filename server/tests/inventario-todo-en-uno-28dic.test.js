// inventario-todo-en-uno-28dic.test.js — pedido de Bryan (Sistemas, 28/12/2026): «Torre / Todo en uno» en un solo registro, con el serial de la torre y el de la pantalla,
// procesador, RAM, disco, sistema operativo, teclado y mouse. Todo opcional, y avisa si un serial ya lo tiene otro equipo. Corre lo que se sirve, con una pantalla simulada
// (inventario-pantalla.js). Datos INVENTADOS.
'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const Database = require('better-sqlite3');
const XLSX = require('../../public/js/vendor/xlsx-0.20.3.full.min.js');
const { PUB, espera, abrir: pantalla } = require('./inventario-pantalla.js');
const G = require('../../scripts/gestion-humana/generar-inventario.js');
const E = require('../inv-estado');

const AIO = { key: 'taio1', label: 'Todo en Uno (AIO)', one: 'Todo en Uno (AIO)', rango: 'torres', asig: true, fields: [] };
const NUEVOS = { so: 'Windows 11 Pro', serialpan: 'PAN-1', marcatec: 'LOGITECH', serialtec: 'TEC-1', marcamou: 'GENIUS', serialmou: 'MOU-1' };
const torre = (mas) => ({ id: 't1', codigo: '20001', nom: 'equipo-20001', marcat: 'UNO', modelot: 'M1', serialt: 'TOR-1', procesador: 'i5', ram: '8 GB', discod: '256 GB', estado: 'Libre', propiedad: 'InConexion', sede: 'Jerico', ...mas });
const DATOS = () => ({ torre: [torre()], monitor: [{ id: 'm1', codigom: '30001', marcam: 'DOS', serialm: 'MON-1', estado: 'Libre', propiedad: 'InConexion' }], tipos: [AIO], taio1: [], portatil: [] });
const texto = (h) => h.replace(/<[^>]*>/g, ' ').replace(/&quot;/g, '"').replace(/\s+/g, ' ').trim();
function abrir(datos) {
  const a = pantalla(datos, async () => ({ soportes: [], tipos: [] }));
  a.poner('#sopTipo'); a.run('globalThis').XLSX = XLSX; a.run('globalThis').alLibro = (wb, nombre) => { a.libro = wb; a.nombre = nombre; }; a.run('writeWB=(wb,n)=>alLibro(wb,n)');
  // Las hojas del último Excel, como las lee «Importar Excel».
  a.hojas = () => { const wb = XLSX.read(XLSX.write(a.libro, { bookType: 'xlsx', type: 'buffer' }), { cellDates: true }); return Object.fromEntries(wb.SheetNames.map((h) => [h, XLSX.utils.sheet_to_json(wb.Sheets[h], { defval: '', raw: true })])); };
  // Cada casilla del formulario: { nombre: 'req' | 'opc' }.
  a.formulario = (sk, id) => { a.run(`CUR='ingreso';openForm('${sk}',${id ? `'${id}'` : "''"})`); return Object.fromEntries([...a.el('#mbody').innerHTML.matchAll(/<div class="f (req|opc)[^>]*><label for="i_\w+">([^<]*)</g)].map((m) => [m[2], m[1]])); };
  a.escribir = (v) => { for (const k in v) a.el('#i_' + k).value = v[k]; };
  a.preguntas = []; a.responde = true; a.run('globalThis').alPreguntar = (m) => { a.preguntas.push(texto(m)); return a.responde; }; a.run('ask=async(m)=>alPreguntar(m)');
  a.importar = async (hojas, modo = 'agregar') => {
    const codigos = a.run('SINCO_INV.codigos'); let n = 0;
    codigos.revisar = async (piezas) => ({ piezas: piezas.map((p) => { const x = modo === 'merge' && p.codigo && a.run(`(DB['${p.seccion}']||[]).find((r)=>r[INV_RANGOS.llave('${p.seccion}')]===${JSON.stringify(p.codigo)})`); return x ? { codigo: p.codigo, id: x.id } : { codigo: p.codigo || String(21000 + n++), nuevo: true }; }) });
    await a.run('INV_COD').cargar('prueba.xlsx', hojas, modo); const previa = texto(a.el('#mbody').innerHTML);
    await a.run('ACT.invCargarYa()'); return previa;
  };
  return a;
}

test('el generador: cada cambio está una sola vez en lo que se sirve; si Edwin manda otro HTML, vuelven solos', () => {
  const hoy = fs.readFileSync(path.join(PUB, 'inventario-app.js'), 'utf8').replace(/\r\n/g, '\n'); let antes = hoy;
  for (const [a, b] of G.TODO_EN_UNO.slice().reverse()) { assert.equal(antes.split(b).length, 2, b.slice(0, 80)); antes = antes.replace(b, () => a); }
  assert.ok(G.conRevision(antes, G.TODO_EN_UNO) === hoy);
  assert.doesNotMatch(antes, /serialpan|serialtec\b|serialmou\b/, 'sin la lista no queda nada de esto');
});

test('el formulario: Torres y el todo en uno que creó Sistemas piden lo mismo, y todo eso es opcional; los demás siguen igual', () => {
  const a = abrir(DATOS()), PC = ['Serial de la torre', 'Procesador', 'Velocidad', 'RAM', 'Disco', 'Tipo de disco', 'Sistema operativo'], JUNTO = ['Serial de la pantalla', 'Marca del teclado', 'Serial del teclado', 'Marca del mouse', 'Serial del mouse'];
  for (const sk of ['torre', 'taio1']) {
    const f = a.formulario(sk), n = Object.keys(f);
    assert.deepEqual(n.filter((k) => f[k] === 'opc'), [...PC, ...JUNTO, 'Motivo / novedad', 'Adicionales'], sk); assert.equal(n.filter((k) => /serial/i.test(k)).length, 4, 'un serial por cada cosa');
    for (const k of ['Marca', 'Modelo', 'Sede', 'Departamento / operación', 'Precio']) assert.equal(f[k], 'req', sk + ' · ' + k);
  }
  const p = a.formulario('portatil'); for (const k of ['Serial', 'Procesador', 'Velocidad', 'RAM', 'Disco', 'Tipo de disco']) assert.equal(p[k], 'req', 'portátil · ' + k);
  assert.ok(!Object.keys(p).some((k) => /pantalla|teclado|mouse|Sistema/.test(k)));
  // Un tipo propio de otro rango no cambia.
  const c = abrir({ ...DATOS(), tipos: [{ ...AIO, rango: 'telefonia' }] }).formulario('taio1'); assert.equal(c.Serial, 'req'); assert.ok(!Object.keys(c).some((k) => /pantalla|teclado|mouse|Sistema|Procesador/.test(k)));
});

test('lo ya guardado no cambia; y lo nuevo sale en la ficha, en el buscador, en el acta y en su PDF', () => {
  const v = abrir(DATOS()); assert.equal(v.run('JSON.stringify(DB.torre)'), JSON.stringify(DATOS().torre), 'abrir el Inventario no toca los equipos');
  assert.equal(v.run("itemsEq('torre',DB.torre[0])[0].desc"), 'UNO M1 · i5 · 8 GB · 256 GB', 'el acta de una torre de antes dice lo mismo');
  const a = abrir({ ...DATOS(), torre: [torre(NUEVOS)], taio1: [{ id: 'u1', codigo: '20002', marca: 'TRES', modelo: 'M3', serial: 'TOR-2', ram: '16 GB', so: 'Windows 10', serialpan: 'PAN-2', estado: 'Libre', propiedad: 'InConexion' }] });
  for (const [sk, id, dice] of [['torre', 't1', ['Torre / todo en uno', 'Serial de la torre TOR-1', 'Sistema operativo Windows 11 Pro', 'Pantalla, teclado y mouse', 'Serial de la pantalla PAN-1', 'Marca del teclado LOGITECH', 'Serial del teclado TEC-1', 'Marca del mouse GENIUS', 'Serial del mouse MOU-1']],
    ['taio1', 'u1', ['Serial de la torre TOR-2', 'RAM 16 GB', 'Sistema operativo Windows 10', 'Serial de la pantalla PAN-2']]]) {
    a.run(`openDetail('${sk}','${id}')`); const f = texto(a.el('#mbody').innerHTML); a.run(`printFicha('${sk}','${id}')`); const p = texto(a.el('#print').innerHTML);
    for (const d of dice) { assert.ok(f.includes(d), 'ficha: ' + d); assert.ok(p.includes(d), 'ficha impresa: ' + d); }
  }
  // El buscador de la lista y el de «Libres».
  for (const q of ['pan-1', 'TEC-1', 'mou-1', 'logitech', 'windows 11']) {
    a.run(`UI.torre.q=${JSON.stringify(q)};CUI.libres.q=${JSON.stringify(q)}`);
    assert.deepEqual([a.run("filterRows('torre').map((r)=>r.codigo).join()"), a.run("comboRows('libres').map((x)=>x.r.codigo).join()")], ['20001', '20001'], q);
  }
  // El acta: un solo renglón, con todo; en el PDF, cada parte en su línea.
  const [it] = JSON.parse(a.run("JSON.stringify(itemsEq('torre',DB.torre[0]))"));
  assert.deepEqual([it.elem, it.serial, it.desc], ['Torre / CPU', 'TOR-1', 'UNO M1 · i5 · 8 GB · 256 GB · Windows 11 Pro · Pantalla: serial PAN-1 · Teclado LOGITECH: serial TEC-1 · Mouse GENIUS: serial MOU-1']);
  assert.equal(a.run("itemsEq('torre',{...DB.torre[0],so:'',serialpan:'N/A',serialtec:'',marcamou:''})[0].desc"), 'UNO M1 · i5 · 8 GB · 256 GB · Teclado LOGITECH · Mouse: serial MOU-1', 'lo que falta no se nombra');
  a.run("var celdas=[];window.jspdf={jsPDF:function(){return new Proxy({},{get:(_,k)=>k==='splitTextToSize'?(t)=>{celdas.push(String(t));return String(t).split('\\n')}:k==='getNumberOfPages'?()=>1:()=>{}})}};download=()=>{}");
  a.run("pdfActa({numero:'ACT-2026-0001',tipo:'entrega',fecha:'2026-12-28',nombre:'Ana Inventada',cedula:'1',items:itemsEq('torre',DB.torre[0]).map(strip)})");
  assert.ok(a.run('celdas').includes('UNO M1 · i5 · 8 GB · 256 GB · Windows 11 Pro\nPantalla: serial PAN-1\nTeclado LOGITECH: serial TEC-1\nMouse GENIUS: serial MOU-1'));
});

test('Excel: lo nuevo se exporta y se vuelve a importar; la plantilla lo trae; y un archivo de antes sigue sirviendo sin borrar nada', async () => {
  const a = abrir({ ...DATOS(), torre: [torre(NUEVOS), torre({ ...NUEVOS, id: 't2', codigo: '', serialt: 'TOR-9', serialpan: '', serialtec: '', serialmou: '', marcatec: '', marcamou: '', so: '' })], taio1: [{ id: 'u1', codigo: '20002', marca: 'TRES', modelo: 'M3', serial: 'TOR-2', so: 'Windows 10', serialpan: 'PAN-2', estado: 'Libre', propiedad: 'InConexion' }] });
  a.run('exportAll()'); const hojas = a.hojas(), [f] = hojas.Torres, [u] = hojas['Todo en Uno (AIO)'];
  assert.deepEqual([f['sistema operativo'], f['serial pantalla'], f['marca teclado'], f['serial teclado'], f['marca mouse'], f['serial mouse'], f.serialt], ['Windows 11 Pro', 'PAN-1', 'LOGITECH', 'TEC-1', 'GENIUS', 'MOU-1', 'TOR-1']);
  assert.deepEqual([u.serial, u['sistema operativo'], u['serial pantalla']], ['TOR-2', 'Windows 10', 'PAN-2']);
  // Se vuelve a subir en un inventario vacío: queda lo mismo.
  const b = abrir({ tipos: [AIO], taio1: [] }); await b.importar({ Torres: hojas.Torres.slice(0, 1), 'Todo en Uno (AIO)': hojas['Todo en Uno (AIO)'] });
  for (const k of [...Object.keys(NUEVOS), 'serialt']) assert.equal(b.run('DB.torre[0]')[k], a.run('DB.torre[0]')[k], k);
  assert.deepEqual([b.run('DB.taio1[0]').serial, b.run('DB.taio1[0]').serialpan], ['TOR-2', 'PAN-2']);
  // La plantilla: los nombres que se ven en el formulario, y cada uno se reconoce.
  a.run('ACT.invPlantilla()'); const titulos = (h) => XLSX.utils.sheet_to_json(a.libro.Sheets[h], { header: 1 })[0], COL = ['Serial de la torre', 'Procesador', 'RAM', 'Disco', 'Sistema operativo', 'Serial de la pantalla', 'Marca del teclado', 'Serial del teclado', 'Marca del mouse', 'Serial del mouse'];
  for (const h of ['Torres', 'Todo en Uno (AIO)']) assert.deepEqual(COL.filter((c) => !titulos(h).includes(c)), [], h);
  const c = abrir(DATOS()), dice = await c.importar({ Torres: [Object.fromEntries(titulos('Torres').map((t) => [t, /serial/i.test(t) ? 'Z-' + t : '']))] });
  assert.doesNotMatch(dice, /no se reconocen/); assert.deepEqual(['serialt', 'serialpan', 'serialtec', 'serialmou'].map((k) => c.run('DB.torre[1]')[k]), ['Z-Serial de la torre', 'Z-Serial de la pantalla', 'Z-Serial del teclado', 'Z-Serial del mouse']);
  // Un Excel de antes, sin esas columnas y con «Serial» o «serialt»: carga igual; con «Combinar» no borra lo nuevo, y una fila sin código sigue siendo la misma.
  const viejas = hojas.Torres.map((r) => Object.fromEntries(Object.entries(r).filter(([k]) => !['sistema operativo', 'serial pantalla', 'marca teclado', 'serial teclado', 'marca mouse', 'serial mouse'].includes(k)))), antes = a.run('JSON.stringify(DB.torre)');
  const previa = await a.importar({ Torres: viejas }, 'merge');
  assert.equal(previa.split('Actualiza el que ya existe').length - 1, 2, previa); assert.equal(a.run('JSON.stringify(DB.torre)'), antes);
  const d = abrir(DATOS()); await d.importar({ Torres: [{ 'Código torre': '', Marca: 'CUATRO', Serial: 'VIEJO-1' }, { 'codigo torre': '', marcat: 'CINCO', serialt: 'VIEJO-2' }] });
  assert.deepEqual(d.run("DB.torre.slice(1).map((r)=>r.marcat+' '+r.serialt).join()"), 'CUATRO VIEJO-1,CINCO VIEJO-2');
});

test('un serial que ya tiene otro equipo se avisa al escribirlo y antes de guardar; la persona decide', async () => {
  const nuevo = { nom: 'x', marcat: 'NUEVA', modelot: 'M9', propiedad: 'InConexion' };
  const guardar = async (v, responde, sk = 'torre', id) => {
    const a = abrir({ ...DATOS(), torre: [torre(NUEVOS)] }); a.responde = responde; a.formulario(sk, id); a.escribir({ ...nuevo, ...v }); await a.run('saveForm()'); return a;
  };
  // El serial de la pantalla es el de un monitor; el del teclado, el del teclado de otra torre.
  const no = await guardar({ serialpan: ' mon-1 ', serialtec: 'TEC-1', serialt: 'LIBRE-1' }, false);
  assert.deepEqual(no.preguntas, ['Serial de la pantalla: el mon-1 ya lo tiene Monitor 30001. Serial del teclado: el TEC-1 ya lo tiene Torre 20001 (teclado). ¿Guardar de todas formas?']); assert.equal(no.run('DB.torre.length'), 1, 'no se guardó');
  const si = await guardar({ serialpan: 'MON-1' }, true); assert.equal(si.run('DB.torre.length'), 2, 'dijo que sí: se guarda');
  // Vale para todos los tipos: un monitor con el serial de la pantalla de un todo en uno.
  const mon = await guardar({ codigom: '', marcam: 'X', modelom: 'Y', serialm: 'PAN-1' }, false, 'monitor'); assert.match(mon.preguntas[0], /^Serial: el PAN-1 ya lo tiene Torre 20001 \(pantalla\)\./);
  // Sin nada repetido, o con lo que no es un serial, no pregunta. Tampoco al editar algo que ya estaba así.
  for (const v of [{ serialpan: 'OTRO-1' }, { serialpan: '', serialtec: '' }, { serialpan: 'N/A', serialtec: 'S/N', serialmou: 'no tiene' }]) { const a = await guardar(v, false); assert.deepEqual(a.preguntas, [], JSON.stringify(v)); assert.equal(a.run('DB.torre.length'), 2); }
  const doble = { ...DATOS(), torre: [torre(NUEVOS), torre({ id: 't2', codigo: '20002', serialt: 'TOR-1' })] }, b = abrir(doble);
  b.escribir({ serialt: 'TOR-1' }); b.formulario('torre', 't2'); assert.equal(b.el('#ser_serialt').textContent, 'Este serial ya lo tiene Torre 20001.', 'se ve al abrirlo'); b.escribir({ marcat: 'CAMBIO' }); await b.run('saveForm()');
  assert.deepEqual([b.preguntas.length, b.run('DB.torre[1].marcat')], [0, 'CAMBIO']);
  // Al escribirlo.
  b.formulario('torre', 't2'); b.el('#i_serialmou').value = 'MOU-1'; b.el('#i_serialmou').oye.change.forEach((f) => f()); assert.equal(b.el('#ser_serialmou').textContent, 'Este serial ya lo tiene Torre 20001 (mouse).');
  b.el('#i_serialmou').value = 'MOU-2'; b.el('#i_serialmou').oye.change.forEach((f) => f()); assert.equal(b.el('#ser_serialmou').textContent, '');
});

test('Excel: la vista previa avisa de los seriales que ya tiene otro equipo, de cualquier tipo, y de los que vienen dos veces en el archivo', async () => {
  const a = abrir({ ...DATOS(), torre: [torre(NUEVOS)] });
  const dice = await a.importar({ Torres: [{ Marca: 'A', 'Serial de la torre': 'NVO-1', 'Serial de la pantalla': 'MON-1' }, { Marca: 'B', 'Serial de la torre': 'NVO-2', 'Serial del teclado': 'NVO-1' }, { Marca: 'C', 'Serial de la torre': 'S/N', 'Serial de la pantalla': 'S/N' }], Monitores: [{ Marca: 'D', Serial: 'PAN-1' }] });
  assert.match(dice, /3 seriales repetidos: Torre MON-1 \(lo tiene Monitor 30001\), Torre NVO-1 \(dos veces en el archivo\), Monitor PAN-1 \(lo tiene Torre 20001 \(pantalla\)\)\. Si es el mismo elemento/);
  // Al combinar, un equipo no se repite con él mismo; con otro, sí.
  const b = abrir({ ...DATOS(), torre: [torre(NUEVOS), torre({ id: 't2', codigo: '20002', serialt: 'TOR-2' })] });
  assert.doesNotMatch(await b.importar({ Torres: [{ 'Código de la torre': '20001', Marca: 'A', 'Serial de la torre': 'TOR-1', 'Serial de la pantalla': 'PAN-1' }] }, 'merge'), /repetido/);
  assert.match(await b.importar({ Torres: [{ 'Código de la torre': '20002', Marca: 'A', 'Serial de la pantalla': 'PAN-1' }] }, 'merge'), /1 serial repetido: Torre PAN-1 \(lo tiene Torre 20001 \(pantalla\)\)/);
});

test('«Cambiar tipo»: de torre a todo en uno pasa todo y conserva el código; a portátil pasa el serial, y lo que no tiene lugar queda en el Historial', async () => {
  const a = abrir({ ...DATOS(), torre: [torre(NUEVOS), torre({ ...NUEVOS, id: 't2', codigo: '20002' })] });
  a.el('#ctA').value = 'taio1'; await a.run("ACT.invHacerCambio('torre','t1')"); const u = a.run('DB.taio1[0]');
  assert.deepEqual([u.codigo, u.serial, u.marca, u.modelo, u.procesador, u.ram, u.discod, ...Object.keys(NUEVOS).map((k) => u[k])], ['20001', 'TOR-1', 'UNO', 'M1', 'i5', '8 GB', '256 GB', ...Object.values(NUEVOS)]);
  a.el('#ctA').value = 'portatil'; await a.run("ACT.invHacerCambio('torre','t2')"); assert.deepEqual([a.run('DB.portatil[0]').serialp, a.run('DB.portatil[0]').serialpan], ['TOR-1', undefined]);
  assert.match(a.run('DB.log[0].detalle'), /Sistema operativo: Windows 11 Pro; Serial de la pantalla: PAN-1; Marca del teclado: LOGITECH/);
});

test('la migración: en los tipos propios de torres el serial deja de ser obligatorio; lo demás no cambia, y otra vez no hace nada', () => {
  const db = new Database(':memory:'); E.crearTablas(db); assert.deepEqual(E.serialTorreOpcional(db), [], 'sin tipos propios, nada');
  const req = () => ({ marca: { req: true }, serial: { req: true, l: 'Serial del equipo' } }), tipos = [AIO, { ...AIO, key: 'tcel1', label: 'Celulares', one: 'celular', rango: 'telefonia' }], poner = (v) => E.guardar(db, { cambios: Object.fromEntries(Object.entries(v).map(([k, x]) => [k, { valor: JSON.stringify(x), version: 0 }])) }, 'prueba');
  assert.equal(poner({ tipos, baseMods: { taio1: req(), tcel1: req(), torre: { marcat: { req: true } } }, torre: [torre()] }).status, 200);
  const de = (k) => JSON.parse(E.leerTodo(db)[k].valor), equipos = E.leerTodo(db).torre;
  assert.deepEqual(E.serialTorreOpcional(db), [AIO.label]); assert.deepEqual(de('baseMods'), { taio1: { marca: { req: true }, serial: { l: 'Serial del equipo' } }, tcel1: req(), torre: { marcat: { req: true } } });
  assert.equal(E.leerTodo(db).baseMods.version, 2, 'quien lo tenga abierto se entera'); assert.deepEqual(E.serialTorreOpcional(db), []); assert.equal(E.leerTodo(db).baseMods.version, 2); assert.deepEqual(E.leerTodo(db).torre, equipos);
  const a = abrir({ ...DATOS(), baseMods: de('baseMods') }), f = a.formulario('taio1'); assert.deepEqual([f['Serial del equipo'], f.Marca], ['opc', 'req']);
  db.close();
});
