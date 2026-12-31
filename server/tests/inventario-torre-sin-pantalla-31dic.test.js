// inventario-torre-sin-pantalla-31dic.test.js — pedido del usuario (31/12/2026): el formulario de Torre ya no pide «Serial de la pantalla» (su monitor es un elemento aparte). En «Todo en uno» se queda.
// Lo que alguna torre ya tuviera guardado no se borra: se ve en su ficha, en el buscador, en el acta y en el Excel. Un Excel de antes se importa igual. Datos INVENTADOS.
'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { abrir: pantalla } = require('./inventario-pantalla');
const XLSX = require('../../public/js/vendor/xlsx-0.20.3.full.min.js');

const tipo = (key, label, one) => ({ key, label, one, gen: 'm', desc: '', icon: 'otro', rango: 'torres', asig: true, fields: [] });
const HOJA = 'Todo en Uno (AIO)', TIPOS = [tipo('taio1', HOJA, 'Todo en Uno (AIO)'), tipo('tserv1', 'Servidores', 'Servidor')], CAMPO = 'Serial de la pantalla';
const torre = (n, mas) => ({ id: 't' + n, codigo: String(20000 + n), nom: 'equipo-' + (20000 + n), marcat: 'UNO', modelot: 'M1', serialt: 'TOR-' + n, procesador: 'i5', ram: '8 GB', discod: '256 GB', estado: 'Libre', propiedad: 'InConexion', ...mas });
const DATOS = (torres) => ({ torre: torres, tipos: TIPOS, taio1: [{ id: 'u1', codigo: '20009', nom: 'equipo-20009', marca: 'TRES', modelo: 'M3', serial: 'AIO-1', ram: '16 GB', serialpan: 'PAN-9', estado: 'Libre', propiedad: 'InConexion' }], tserv1: [], monitor: [], portatil: [] });
const texto = (h) => String(h || '').replace(/<[^>]*>/g, ' ').replace(/&quot;/g, '"').replace(/\s+/g, ' ').trim();
function abrir(torres = [torre(1)]) {
  const a = pantalla(DATOS(torres), async () => ({ soportes: [], tipos: [] }), undefined, (ctx) => { ctx.SINCO_INV.codigos.leer = async () => ({ rangos: [], cargas: [] }); });
  a.poner('#sopTipo'); a.run('globalThis').XLSX = XLSX; a.run('globalThis').alLibro = (wb) => { a.libro = wb; }; a.run('writeWB=(wb)=>alLibro(wb);ask=async()=>true');
  a.formulario = (sk, id) => { a.run(`CUR='ingreso';openForm('${sk}',${id ? `'${id}'` : "''"})`); return a.el('#mbody').innerHTML; };
  a.partes = (h) => [...h.matchAll(/<legend>([^<]*)<\/legend>/g)].map((m) => m[1]);
  a.titulos = (h) => XLSX.utils.sheet_to_json(a.libro.Sheets[h], { header: 1 })[0];
  a.importar = async (hojas, modo = 'agregar') => {
    let n = 0; a.run('SINCO_INV.codigos').revisar = async (piezas) => ({ piezas: piezas.map((p) => { const x = modo === 'merge' && p.codigo && a.run(`(DB['${p.seccion}']||[]).find((r)=>r[INV_RANGOS.llave('${p.seccion}')]===${JSON.stringify(p.codigo)})`); return x ? { codigo: p.codigo, id: x.id } : { codigo: p.codigo || String(21000 + n++), nuevo: true }; }) });
    await a.run('INV_COD').cargar('antes.xlsx', hojas, modo); const previa = texto(a.el('#mbody').innerHTML); await a.run('ACT.invCargarYa()'); return previa;
  };
  return a;
}
const SIN_AVISOS = /no se reconocen|ya no usa/;

test('el formulario de Torre no lo pide, ni al registrar ni al editar, y no queda una parte vacía; el todo en uno lo sigue pidiendo', () => {
  const a = abrir([torre(1), torre(2, { serialpan: 'PAN-2' })]);
  for (const h of [a.formulario('torre'), a.formulario('torre', 't1'), a.formulario('torre', 't2'), a.formulario('tserv1')]) { assert.ok(!/serialpan/.test(h) && !h.includes(CAMPO), 'sin la casilla'); assert.ok(!a.partes(h).includes('Pantalla'), a.partes(h).join()); }
  assert.deepEqual(a.partes(a.formulario('torre')), ['Identificación', 'Torre', 'Propiedad y costo', 'Ubicación']);
  for (const h of [a.formulario('taio1'), a.formulario('taio1', 'u1')]) { assert.match(h, /id="i_serialpan"/); assert.ok(h.includes(CAMPO)); assert.ok(a.partes(h).includes('Pantalla')); }
  // Tampoco sale en «Editar formulario» de Torre, para no ofrecer un campo que no se ve; en el del todo en uno, sí.
  const editor = (sk) => { a.run(`openTipoEditor('${sk}')`); return a.el('#mbody').innerHTML; };
  assert.ok(!editor('torre').includes(CAMPO)); assert.ok(editor('taio1').includes(CAMPO));
});

test('lo que una torre ya tenía guardado no se borra: sigue al editarla y se ve en la ficha, en la impresa, en el buscador y en el acta', async () => {
  const a = abrir([torre(1), torre(2, { serialpan: 'PAN-2' })]), antes = a.run('JSON.stringify(DB.torre)');
  const ficha = (id) => { a.run(`openDetail('torre','${id}');printFicha('torre','${id}')`); return [texto(a.el('#mbody').innerHTML), texto(a.el('#print').innerHTML)]; };
  for (const f of ficha('t2')) assert.ok(f.includes(CAMPO + ' PAN-2'), f); for (const f of ficha('t1')) assert.ok(!f.includes(CAMPO), 'si no lo tiene, no se nombra: ' + f);
  a.run("UI.torre.q='pan-2'"); assert.equal(a.run("filterRows('torre').map((r)=>r.codigo).join()"), '20002');
  assert.equal(a.run("itemsEq('torre',DB.torre[1])[0].desc"), 'UNO M1 · i5 · 8 GB · 256 GB · Pantalla: serial PAN-2'); assert.equal(a.run("itemsEq('torre',DB.torre[0])[0].desc"), 'UNO M1 · i5 · 8 GB · 256 GB');
  assert.equal(a.run('JSON.stringify(DB.torre)'), antes, 'mirar no cambia nada');
  // En la página de verdad esa casilla no existe: se quita también de la simulada antes de guardar.
  a.quitar('#i_serialpan'); a.formulario('torre', 't2'); a.el('#i_marcat').value = 'CAMBIO'; await a.run('saveForm()');
  assert.deepEqual([a.run('DB.torre[1].marcat'), a.run('DB.torre[1].serialpan')], ['CAMBIO', 'PAN-2']); assert.doesNotMatch(a.run('DB.log[0].detalle'), /pantalla/i);
});

// Los títulos de los Excel hechos hasta la 1.451.0: la plantilla y «Exportar».
const PLANTILLA = ['Código de la torre', 'Nombre de equipo', 'Estado', 'Marca', 'Modelo', 'Serial de la torre', 'Procesador', 'Velocidad', 'RAM', 'Disco', 'Tipo de disco', CAMPO, 'Propietario / proveedor', 'Precio', 'Sede'];
const EXPORTADO = ['codigo torre', 'nom equipo', 'estado', 'marcat', 'modelot', 'serialt', 'procesador', 'velocidad', 'ram', 'discod', 'tipod', 'serial pantalla', 'propiedad', 'precio', 'sede'];
const fila = (titulos, v) => Object.fromEntries(titulos.map((t, i) => [t, v[['codigo', 'nom', 'estado', 'marcat', 'modelot', 'serialt', 'procesador', 'velocidad', 'ram', 'discod', 'tipod', 'serialpan', 'propiedad', 'precio', 'sede'][i]] || '']));

test('un Excel de antes se importa igual: la columna se reconoce, no sale ningún aviso y el dato no se pierde, en los tres modos', async () => {
  for (const [de, titulos] of [['la plantilla', PLANTILLA], ['lo exportado', EXPORTADO]]) {
    const a = abrir([torre(1, { serialpan: 'PAN-1' })]), nueva = { marcat: 'DOS', modelot: 'M2', serialt: 'TOR-8', ram: '16 GB', serialpan: 'PAN-8', estado: 'Libre' };
    assert.doesNotMatch(await a.importar({ Torres: [fila(titulos, nueva), fila(titulos, { ...nueva, serialt: 'TOR-7', serialpan: '' })] }), SIN_AVISOS, de);
    assert.deepEqual(JSON.parse(a.run('JSON.stringify(DB.torre.map((r)=>[r.serialt,r.serialpan||""]))')), [['TOR-1', 'PAN-1'], ['TOR-8', 'PAN-8'], ['TOR-7', '']], de + ' · agregar');
    // Combinar: una celda vacía no borra lo que había; una con dato lo cambia.
    const b = abrir([torre(1, { serialpan: 'PAN-1' }), torre(2)]); assert.doesNotMatch(await b.importar({ Torres: [fila(titulos, { codigo: '20001', marcat: 'UNO', ram: '32 GB' }), fila(titulos, { codigo: '20002', marcat: 'UNO', serialpan: 'PAN-5' })] }, 'merge'), SIN_AVISOS, de);
    assert.deepEqual(JSON.parse(b.run('JSON.stringify(DB.torre.map((r)=>[r.codigo,r.ram,r.serialpan]))')), [['20001', '32 GB', 'PAN-1'], ['20002', '8 GB', 'PAN-5']], de + ' · combinar');
    const c = abrir([torre(1)]); await c.importar({ Torres: [fila(titulos, { ...nueva, codigo: '20003' })] }, 'replace'); assert.deepEqual(JSON.parse(c.run('JSON.stringify(DB.torre.map((r)=>[r.codigo,r.serialpan]))')), [['20003', 'PAN-8']], de + ' · reemplazar');
  }
});

test('Excel de hoy: la plantilla de Torres ya no lo trae y lo exportado solo si alguna torre lo tiene; el todo en uno, siempre', async () => {
  const a = abrir([torre(1)]); a.run('ACT.invPlantilla()'); assert.ok(!a.titulos('Torres').includes(CAMPO)); assert.ok(a.titulos(HOJA).includes(CAMPO)); assert.ok(!a.titulos('Servidores').includes(CAMPO));
  a.run('exportAll()'); assert.ok(!a.titulos('Torres').includes('serial pantalla')); assert.ok(a.titulos(HOJA).includes('serial pantalla'));
  // Con una que lo tiene guardado: sale, y al volver a subir ese archivo en un inventario vacío queda lo mismo.
  const b = abrir([torre(1), torre(2, { serialpan: 'PAN-2' })]); b.run('exportAll()'); assert.ok(b.titulos('Torres').includes('serial pantalla'));
  const c = abrir([]); assert.doesNotMatch(await c.importar({ Torres: XLSX.utils.sheet_to_json(b.libro.Sheets.Torres, { defval: '' }) }), SIN_AVISOS); assert.deepEqual(JSON.parse(c.run('JSON.stringify(DB.torre.map((r)=>[r.codigo,r.serialt,r.serialpan||""]))')), [['20001', 'TOR-1', ''], ['20002', 'TOR-2', 'PAN-2']]);
  // «Exportar» desde la lista de Torres, y la hoja sin ningún equipo: los mismos títulos, sin el que ya no se pide.
  c.run("DB.torre=[];exportView('torre')"); assert.ok(c.titulos('Torres').includes('serialt') && !c.titulos('Torres').includes('serial pantalla'));
});

test('«Cambiar tipo»: de todo en uno a torre lo conserva, y si de ahí pasa a portátil queda escrito en el Historial', async () => {
  const a = abrir([torre(1)]), pasa = async (de, id, b) => { a.el('#ctA').value = b; await a.run(`ACT.invHacerCambio('${de}','${id}')`); return a.run(`DB.${b}[DB.${b}.length-1]`); };
  assert.equal((await pasa('taio1', 'u1', 'torre')).serialpan, 'PAN-9'); const p = await pasa('torre', 'u1', 'portatil');
  assert.deepEqual([p.serialp, p.serialpan], ['AIO-1', undefined]); assert.match(a.run('DB.log[0].detalle'), /Serial de la pantalla: PAN-9/);
});

test('el equipo completo se cuenta igual; el texto que lo explica nombra a la torre con pantalla solo si hay alguna', () => {
  const vista = (torres) => { const a = abrir(torres); a.run("go('equipos')"); return [texto(a.el('#view').innerHTML), (sk, r) => [...a.run('INV_EQUIPOS').vale(sk, r)]]; };
  const [sin, vale] = vista([torre(1)]), [con] = vista([torre(1, { serialpan: 'PAN-1' })]);
  assert.match(sin, /Un «Todo en uno» vale por la torre y el monitor\./); assert.match(con, /Un «Todo en uno» \(o una torre con el serial de su pantalla\) vale por la torre y el monitor\./);
  assert.deepEqual([vale('torre', {}), vale('torre', { serialpan: 'P' }), vale('taio1', {})], [['torre'], ['torre', 'monitor'], ['torre', 'monitor']]);
});
