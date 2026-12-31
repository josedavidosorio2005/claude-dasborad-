// inventario-todo-en-uno-28dic.test.js — pedido de Bryan (Sistemas, 28/12/2026): «Torre / Todo en uno» en un solo registro, con el serial de la torre y el de la pantalla,
// procesador, RAM y disco. Todo opcional, y avisa si un serial ya lo tiene otro equipo. El sistema operativo, el teclado y el mouse salieron el mismo día (corrección de Bryan). Corre lo que se sirve, con una pantalla simulada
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
const NUEVOS = { serialpan: 'PAN-1' };
// Lo que salió del formulario: si un equipo alcanzó a guardarlo, lo conserva; pero no se muestra, no se busca y no se exporta.
const SALIO = { so: 'Windows 11 Pro', marcatec: 'LOGITECH', serialtec: 'TEC-1', marcamou: 'GENIUS', serialmou: 'MOU-1' }, QUITADO = /sistema operativo|windows|teclado|mouse|logitech|genius|TEC-1|MOU-1/i;
const guardado = (r) => Object.fromEntries(Object.keys(SALIO).map((k) => [k, r[k]]));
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
  assert.doesNotMatch(antes, /serialpan/, 'sin la lista no queda nada de esto');
});

test('el formulario: Torres y el todo en uno que creó Sistemas piden lo mismo (la pantalla, solo el todo en uno desde el 31/12/2026), y todo eso es opcional; ningún tipo pide sistema operativo, y los demás siguen igual', () => {
  const a = abrir(DATOS()), PC = ['Procesador', 'Velocidad', 'RAM', 'Disco', 'Tipo de disco'], SERIAL = { torre: 'Serial de la torre', taio1: 'Serial del todo en uno' };
  for (const sk of ['torre', 'taio1']) {
    const f = a.formulario(sk), n = Object.keys(f);
    assert.deepEqual(n.filter((k) => f[k] === 'opc'), [SERIAL[sk], ...PC, ...(sk === 'taio1' ? ['Serial de la pantalla'] : []), 'Motivo / novedad', 'Adicionales'], sk);
    for (const k of ['Marca', 'Modelo', 'Sede', 'Departamento / operación', 'Precio']) assert.equal(f[k], 'req', sk + ' · ' + k);
    assert.ok(!n.some((k) => QUITADO.test(k)), sk + ': ' + n);
  }
  const p = a.formulario('portatil'); for (const k of ['Serial', 'Procesador', 'Velocidad', 'RAM', 'Disco', 'Tipo de disco']) assert.equal(p[k], 'req', 'portátil · ' + k);
  assert.ok(!Object.keys(p).some((k) => /pantalla|teclado|mouse/i.test(k)));
  const tipos = a.run('KINDS.join()').split(','); assert.ok(tipos.length >= 7 && ['torre', 'portatil', 'monitor', 'teclado', 'mouse', 'taio1'].every((k) => tipos.includes(k)), tipos.join());
  for (const sk of tipos) assert.ok(!Object.keys(a.formulario(sk)).some((k) => /sistema operativo/i.test(k)), sk);
  // El teclado y el mouse se registran en su apartado, con su marca y su serial, como siempre.
  for (const sk of ['teclado', 'mouse']) { const f = Object.keys(a.formulario(sk)); assert.ok(f.includes('Marca') && f.includes('Serial'), sk + ': ' + f); }
  // Un tipo propio de otro rango no cambia.
  const c = abrir({ ...DATOS(), tipos: [{ ...AIO, rango: 'telefonia' }] }).formulario('taio1'); assert.equal(c.Serial, 'req'); assert.ok(!Object.keys(c).some((k) => /pantalla|teclado|mouse|Sistema|Procesador/.test(k)));
});

test('lo ya guardado no cambia; la pantalla sale en la ficha, en el buscador, en el acta y en su PDF; lo que salió del formulario, en ninguna parte y sin borrarse', async () => {
  const v = abrir(DATOS()); assert.equal(v.run('JSON.stringify(DB.torre)'), JSON.stringify(DATOS().torre), 'abrir el Inventario no toca los equipos');
  assert.equal(v.run("itemsEq('torre',DB.torre[0])[0].desc"), 'UNO M1 · i5 · 8 GB · 256 GB', 'el acta de una torre de antes dice lo mismo');
  const a = abrir({ ...DATOS(), torre: [torre({ ...NUEVOS, ...SALIO })], taio1: [{ id: 'u1', codigo: '20002', marca: 'TRES', modelo: 'M3', serial: 'TOR-2', ram: '16 GB', so: 'Windows 10', serialpan: 'PAN-2', estado: 'Libre', propiedad: 'InConexion' }] });
  for (const [sk, id, dice] of [['torre', 't1', ['Torre Marca UNO', 'Serial de la torre TOR-1', 'Serial de la pantalla PAN-1']], ['taio1', 'u1', ['Todo en uno Marca TRES', 'Serial del todo en uno TOR-2', 'RAM 16 GB', 'Serial de la pantalla PAN-2']]]) {
    a.run(`openDetail('${sk}','${id}')`); const f = texto(a.el('#mbody').innerHTML); a.run(`printFicha('${sk}','${id}')`); const p = texto(a.el('#print').innerHTML);
    for (const d of dice) { assert.ok(f.includes(d), 'ficha: ' + d); assert.ok(p.includes(d), 'ficha impresa: ' + d); }
    assert.doesNotMatch(f, QUITADO); assert.doesNotMatch(p, QUITADO);
  }
  // El buscador de la lista y el de «Libres».
  const busca = (q) => { a.run(`UI.torre.q=${JSON.stringify(q)};CUI.libres.q=${JSON.stringify(q)}`); return [a.run("filterRows('torre').map((r)=>r.codigo).join()"), a.run("comboRows('libres').map((x)=>x.r.codigo).join()")]; };
  assert.deepEqual(busca('pan-1'), ['20001', '20001']);
  for (const q of ['TEC-1', 'mou-1', 'logitech', 'genius', 'windows 11']) assert.deepEqual(busca(q), ['', ''], q);
  // El acta: un solo renglón, con la pantalla; en el PDF, en su propia línea.
  const [it] = JSON.parse(a.run("JSON.stringify(itemsEq('torre',DB.torre[0]))"));
  assert.deepEqual([it.elem, it.serial, it.desc], ['Torre / CPU', 'TOR-1', 'UNO M1 · i5 · 8 GB · 256 GB · Pantalla: serial PAN-1']);
  assert.equal(a.run("itemsEq('torre',{...DB.torre[0],serialpan:'N/A'})[0].desc"), 'UNO M1 · i5 · 8 GB · 256 GB', 'lo que falta no se nombra');
  a.run("var celdas=[];window.jspdf={jsPDF:function(){return new Proxy({},{get:(_,k)=>k==='splitTextToSize'?(t)=>{celdas.push(String(t));return String(t).split('\\n')}:k==='getNumberOfPages'?()=>1:()=>{}})}};download=()=>{}");
  a.run("pdfActa({numero:'ACT-2026-0001',tipo:'entrega',fecha:'2026-12-28',nombre:'Ana Inventada',cedula:'1',items:itemsEq('torre',DB.torre[0]).map(strip)})");
  assert.ok(a.run('celdas').includes('UNO M1 · i5 · 8 GB · 256 GB\nPantalla: serial PAN-1')); assert.ok(!a.run('celdas').some((x) => QUITADO.test(x)));
  // Editar el equipo no borra lo que tenía guardado en esos campos.
  a.formulario('torre', 't1'); a.escribir({ marcat: 'CAMBIO' }); await a.run('saveForm()'); assert.equal(a.run('DB.torre[0].marcat'), 'CAMBIO'); assert.deepEqual(guardado(a.run('DB.torre[0]')), SALIO);
});

test('Excel: el serial de la pantalla se exporta y se vuelve a importar; la plantilla lo trae en el todo en uno; y un archivo de antes sigue sirviendo sin borrar nada', async () => {
  const a = abrir({ ...DATOS(), torre: [torre({ ...NUEVOS, ...SALIO }), torre({ id: 't2', codigo: '', serialt: 'TOR-9', serialpan: '' })], taio1: [{ id: 'u1', codigo: '20002', marca: 'TRES', modelo: 'M3', serial: 'TOR-2', so: 'Windows 10', serialpan: 'PAN-2', estado: 'Libre', propiedad: 'InConexion' }] });
  a.run('exportAll()'); const hojas = a.hojas(), [f] = hojas.Torres, [u] = hojas['Todo en Uno (AIO)'];
  assert.deepEqual([f['serial pantalla'], f.serialt, u.serial, u['serial pantalla']], ['PAN-1', 'TOR-1', 'TOR-2', 'PAN-2']); for (const x of [f, u]) assert.doesNotMatch(JSON.stringify(x), QUITADO);
  // Se vuelve a subir en un inventario vacío: queda lo mismo.
  const b = abrir({ tipos: [AIO], taio1: [] }); await b.importar({ Torres: hojas.Torres.slice(0, 1), 'Todo en Uno (AIO)': hojas['Todo en Uno (AIO)'] });
  for (const k of ['serialpan', 'serialt', 'procesador', 'ram', 'discod']) assert.equal(b.run('DB.torre[0]')[k], a.run('DB.torre[0]')[k], k);
  assert.deepEqual([b.run('DB.taio1[0]').serial, b.run('DB.taio1[0]').serialpan], ['TOR-2', 'PAN-2']);
  // La plantilla: los nombres que se ven en el formulario, y cada uno se reconoce.
  a.run('ACT.invPlantilla()'); const titulos = (h) => XLSX.utils.sheet_to_json(a.libro.Sheets[h], { header: 1 })[0], COL = ['Procesador', 'RAM', 'Disco'], SERIAL = { Torres: 'Serial de la torre', 'Todo en Uno (AIO)': 'Serial del todo en uno' };
  for (const h of ['Torres', 'Todo en Uno (AIO)']) { assert.deepEqual([SERIAL[h], ...COL].filter((c) => !titulos(h).includes(c)), [], h); assert.ok(!titulos(h).some((x) => QUITADO.test(x)), h); assert.equal(titulos(h).includes('Serial de la pantalla'), h !== 'Torres', h); }
  assert.ok(!a.libro.SheetNames.some((h) => titulos(h).some((x) => /sistema operativo/i.test(x))), 'en ninguna hoja');
  const c = abrir(DATOS()), dice = await c.importar({ 'Todo en Uno (AIO)': [Object.fromEntries(titulos('Todo en Uno (AIO)').map((t) => [t, /serial/i.test(t) ? 'Z-' + t : '']))] });
  assert.doesNotMatch(dice, /no se reconocen|ya no usa/); assert.deepEqual(['serial', 'serialpan'].map((k) => c.run('DB.taio1[0]')[k]), ['Z-Serial del todo en uno', 'Z-Serial de la pantalla']);
  // Un Excel de antes, sin esa columna y con «Serial» o «serialt»: carga igual; con «Combinar» no borra nada, y una fila sin código sigue siendo la misma.
  const viejas = hojas.Torres.map((r) => Object.fromEntries(Object.entries(r).filter(([k]) => k !== 'serial pantalla'))), antes = a.run('JSON.stringify(DB.torre)');
  const previa = await a.importar({ Torres: viejas }, 'merge');
  assert.equal(previa.split('Actualiza el que ya existe').length - 1, 2, previa); assert.equal(a.run('JSON.stringify(DB.torre)'), antes);
  const d = abrir(DATOS()); await d.importar({ Torres: [{ 'Código torre': '', Marca: 'CUATRO', Serial: 'VIEJO-1' }, { 'codigo torre': '', marcat: 'CINCO', serialt: 'VIEJO-2' }] });
  assert.deepEqual(d.run("DB.torre.slice(1).map((r)=>r.marcat+' '+r.serialt).join()"), 'CUATRO VIEJO-1,CINCO VIEJO-2');
});

test('Excel con las columnas que salieron (sistema operativo, teclado y mouse): se sube igual, sin ellas y con un aviso, y lo guardado no se borra', async () => {
  const a = abrir({ ...DATOS(), torre: [torre({ ...NUEVOS, ...SALIO })] });
  const dice = await a.importar({ Torres: [{ 'Código de la torre': '20001', Marca: 'UNO', 'Serial de la torre': 'TOR-1', 'sistema operativo': 'Windows 10', 'marca teclado': 'OTRA', 'serial teclado': 'TEC-9', 'marca mouse': 'OTRA', 'serial mouse': 'MOU-9', Rareza: 'x' }],
    'Todo en Uno (AIO)': [{ Marca: 'TRES', 'Serial de la torre': 'TOR-3', 'Marca del teclado': 'OTRA', 'Serial del teclado': 'TOR-1', 'Marca del mouse': 'OTRA', 'Serial del mouse': 'TOR-1', 'Sistema operativo': 'Windows 11' }] }, 'merge');
  assert.match(dice, /Columnas que el inventario ya no usa: el archivo se carga sin ellas\. Torres: sistema operativo, marca teclado, serial teclado, marca mouse, serial mouse · Todo en Uno \(AIO\): Marca del teclado, Serial del teclado, Marca del mouse, Serial del mouse, Sistema operativo\. El teclado y el mouse se registran en su propio apartado\./);
  assert.match(dice, /Columnas que no se reconocen y no se cargan\. Torres: Rareza/); assert.doesNotMatch(dice, /serial(es)? repetido/, 'un serial que no se carga no se compara');
  assert.deepEqual(guardado(a.run('DB.torre[0]')), SALIO); const u = a.run('DB.taio1[0]'); assert.deepEqual([u.marca, u.serial, ...Object.values(guardado(u)).filter(Boolean)], ['TRES', 'TOR-3']);
  assert.doesNotMatch(await abrir(DATOS()).importar({ Torres: [{ Marca: 'A', 'Serial de la torre': 'Z-1' }] }), /ya no usa/);
});

test('un serial que ya tiene otro equipo se avisa al escribirlo y antes de guardar; la persona decide', async () => {
  const nuevo = { nom: 'x', marcat: 'NUEVA', modelot: 'M9', marca: 'NUEVA', modelo: 'M9', propiedad: 'InConexion' };
  const guardar = async (v, responde, sk = 'torre', id) => {
    const a = abrir({ ...DATOS(), torre: [torre({ ...NUEVOS, ...SALIO })] }); a.responde = responde; a.formulario(sk, id); a.escribir({ ...nuevo, ...v }); await a.run('saveForm()'); return a;
  };
  // El serial de la pantalla es el de un monitor; el del todo en uno, el de una torre.
  const no = await guardar({ serialpan: ' mon-1 ', serial: 'TOR-1' }, false, 'taio1');
  assert.deepEqual(no.preguntas, ['Serial del todo en uno: el TOR-1 ya lo tiene Torre 20001. Serial de la pantalla: el mon-1 ya lo tiene Monitor 30001. ¿Guardar de todas formas?']); assert.equal(no.run('DB.taio1.length'), 0, 'no se guardó');
  const si = await guardar({ serialpan: 'MON-1' }, true, 'taio1'); assert.equal(si.run('DB.taio1.length'), 1, 'dijo que sí: se guarda');
  // Vale para todos los tipos: un monitor con el serial de la pantalla de un todo en uno.
  const mon = await guardar({ codigom: '', marcam: 'X', modelom: 'Y', serialm: 'PAN-1' }, false, 'monitor'); assert.match(mon.preguntas[0], /^Serial: el PAN-1 ya lo tiene Torre 20001 \(pantalla\)\./);
  // Sin nada repetido, o con lo que no es un serial, no pregunta. Tampoco al editar algo que ya estaba así.
  for (const v of [{ serialpan: 'OTRO-1' }, { serialpan: '' }, { serialpan: 'N/A' }, { serialpan: 'no tiene', serial: 'S/N' }]) { const a = await guardar(v, false, 'taio1'); assert.deepEqual(a.preguntas, [], JSON.stringify(v)); assert.equal(a.run('DB.taio1.length'), 1); }
  // Al pasar a su apartado un teclado que había quedado anotado en una torre, no dice que ese serial ya lo tiene la torre: ahí ya no se ve.
  const tec = await guardar({ codigotcd: '', marcatcd: 'LOGITECH', modelotcd: 'K1', serialtcd: 'TEC-1' }, false, 'teclado'); assert.deepEqual(tec.preguntas, []); assert.equal(tec.run('DB.teclado.length'), 1);
  const doble = { ...DATOS(), torre: [torre(NUEVOS), torre({ id: 't2', codigo: '20002', serialt: 'TOR-1' })] }, b = abrir(doble);
  b.escribir({ serialt: 'TOR-1' }); b.formulario('torre', 't2'); assert.equal(b.el('#ser_serialt').textContent, 'Este serial ya lo tiene Torre 20001.', 'se ve al abrirlo'); b.escribir({ marcat: 'CAMBIO' }); await b.run('saveForm()');
  assert.deepEqual([b.preguntas.length, b.run('DB.torre[1].marcat')], [0, 'CAMBIO']);
  // Al escribirlo.
  b.formulario('taio1'); b.el('#i_serialpan').value = 'PAN-1'; b.el('#i_serialpan').oye.change.forEach((f) => f()); assert.equal(b.el('#ser_serialpan').textContent, 'Este serial ya lo tiene Torre 20001 (pantalla).');
  b.el('#i_serialpan').value = 'PAN-7'; b.el('#i_serialpan').oye.change.forEach((f) => f()); assert.equal(b.el('#ser_serialpan').textContent, '');
});

test('Excel: la vista previa avisa de los seriales que ya tiene otro equipo, de cualquier tipo, y de los que vienen dos veces en el archivo', async () => {
  const a = abrir({ ...DATOS(), torre: [torre(NUEVOS)] });
  const dice = await a.importar({ Torres: [{ Marca: 'A', 'Serial de la torre': 'NVO-1', 'Serial de la pantalla': 'MON-1' }, { Marca: 'B', 'Serial de la torre': 'NVO-2', 'Serial de la pantalla': 'NVO-1' }, { Marca: 'C', 'Serial de la torre': 'S/N', 'Serial de la pantalla': 'S/N' }], Monitores: [{ Marca: 'D', Serial: 'PAN-1' }] });
  assert.match(dice, /3 seriales repetidos: Torre MON-1 \(lo tiene Monitor 30001\), Torre NVO-1 \(dos veces en el archivo\), Monitor PAN-1 \(lo tiene Torre 20001 \(pantalla\)\)\. Si es el mismo elemento/);
  // Al combinar, un equipo no se repite con él mismo; con otro, sí.
  const b = abrir({ ...DATOS(), torre: [torre(NUEVOS), torre({ id: 't2', codigo: '20002', serialt: 'TOR-2' })] });
  assert.doesNotMatch(await b.importar({ Torres: [{ 'Código de la torre': '20001', Marca: 'A', 'Serial de la torre': 'TOR-1', 'Serial de la pantalla': 'PAN-1' }] }, 'merge'), /repetido/);
  assert.match(await b.importar({ Torres: [{ 'Código de la torre': '20002', Marca: 'A', 'Serial de la pantalla': 'PAN-1' }] }, 'merge'), /1 serial repetido: Torre PAN-1 \(lo tiene Torre 20001 \(pantalla\)\)/);
});

test('«Cambiar tipo»: de torre a todo en uno pasa todo y conserva el código; a portátil pasa el serial, y lo que no tiene lugar queda en el Historial', async () => {
  const a = abrir({ ...DATOS(), torre: [torre({ ...NUEVOS, ...SALIO }), torre({ ...NUEVOS, ...SALIO, id: 't2', codigo: '20002' })] });
  a.el('#ctA').value = 'taio1'; await a.run("ACT.invHacerCambio('torre','t1')"); const u = a.run('DB.taio1[0]');
  assert.deepEqual([u.codigo, u.serial, u.marca, u.modelo, u.procesador, u.ram, u.discod, u.serialpan], ['20001', 'TOR-1', 'UNO', 'M1', 'i5', '8 GB', '256 GB', 'PAN-1']); assert.deepEqual(guardado(u), SALIO);
  a.el('#ctA').value = 'portatil'; await a.run("ACT.invHacerCambio('torre','t2')"); const p = a.run('DB.portatil[0]'); assert.deepEqual([p.serialp, p.serialpan], ['TOR-1', undefined]); assert.deepEqual(guardado(p), SALIO, 'lo que ya no se muestra tampoco se pierde aquí');
  assert.match(a.run('DB.log[0].detalle'), /Serial de la pantalla: PAN-1/); assert.doesNotMatch(a.run('DB.log[0].detalle'), QUITADO);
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
