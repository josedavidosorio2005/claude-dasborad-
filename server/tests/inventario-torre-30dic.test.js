// inventario-torre-30dic.test.js — pedido del usuario (30/12/2026): el formulario de Torres se titulaba «Torre / todo en uno», pero el todo en uno tiene su propio tipo. En Torre todo dice solo «Torre» y en
// Todo en uno, solo «Todo en uno». Lo que de verdad junta los dos (el rango de códigos, la regla del equipo completo, la ayuda del Excel) queda igual, y un Excel de antes se importa igual.
const test = require('node:test'), assert = require('node:assert'), fs = require('node:fs'), path = require('node:path');
const { abrir: pantalla, espera } = require('./inventario-pantalla');
const XLSX = require('../../public/js/vendor/xlsx-0.20.3.full.min.js'), RANGOS = require('../../public/gestion-humana/inventario-rangos.js'), G = require('../../scripts/gestion-humana/generar-inventario.js');
const PUB = path.join(__dirname, '../../public/gestion-humana');

const tipo = (key, label, one, rango = 'torres') => ({ key, label, one, gen: 'm', desc: '', icon: 'otro', rango, asig: true, fields: [] });
const HOJA = 'Equipos Todo en Uno (AIO)', TIPOS = [tipo('taio1', HOJA, 'Equipo Todo en Uno (AIO)'), tipo('tserv1', 'Servidores', 'Servidor')];
const DATOS = () => ({ torre: [{ id: 't1', codigo: '20001', nom: 'equipo-20001', marcat: 'UNO', modelot: 'M1', serialt: 'TOR-1', procesador: 'i5', ram: '8 GB', discod: '256 GB', estado: 'Libre', propiedad: 'InConexion' }], tipos: TIPOS,
  taio1: [{ id: 'u1', codigo: '20002', nom: 'equipo-20002', marca: 'TRES', modelo: 'M3', serial: 'AIO-1', procesador: 'i7', ram: '16 GB', serialpan: 'PAN-2', estado: 'Libre', propiedad: 'InConexion' }], tserv1: [] });
const texto = (h) => String(h || '').replace(/<[^>]*>/g, ' ').replace(/&quot;/g, '"').replace(/\s+/g, ' ').trim();
const sigue = (clave, siguiente) => ({ clave, siguiente, disponibles: 9000, asignados: 2, aviso: false });
function abrir(datos = DATOS()) {
  const a = pantalla(datos, async () => ({ soportes: [], tipos: [] }), undefined, (ctx) => { ctx.SINCO_INV.codigos.leer = async () => ({ rangos: [sigue('torres', '20003'), sigue('monitores', '30001')], cargas: [] }); });
  a.poner('#sopTipo'); a.run('globalThis').XLSX = XLSX; a.run('globalThis').alLibro = (wb) => { a.libro = wb; }; a.run('writeWB=(wb)=>alLibro(wb)');
  a.titulos = (h) => XLSX.utils.sheet_to_json(a.libro.Sheets[h], { header: 1 })[0];
  a.ventana = () => texto(a.el('#mtitle').textContent) + ' ' + texto(a.el('#mbody').innerHTML);
  a.importar = async (hojas) => {
    let n = 0; a.run('SINCO_INV.codigos').revisar = async (p) => ({ piezas: p.map((x) => ({ codigo: x.codigo || String(21000 + n++), nuevo: true })) });
    await a.run('INV_COD').cargar('antes.xlsx', hojas, 'agregar'); const previa = texto(a.el('#mbody').innerHTML); await a.run('ACT.invCargarYa()'); return previa;
  };
  return a;
}
const NO = { torre: /todo en uno|\baio\b/i, taio1: /\btorres?\b/i }, SI = { torre: ['Torre', 'Serial de la torre'], taio1: ['Todo en uno', 'Serial del todo en uno'] };

test('Torre solo dice «Torre» y Todo en uno solo dice «Todo en uno»: el formulario (nuevo y al editar), la ficha, la impresa y «Registrar ingreso»', () => {
  const a = abrir();
  for (const [sk, id] of [['torre', 't1'], ['taio1', 'u1']]) {
    const ve = {}; a.run(`CUR='ingreso';openForm('${sk}','')`); ve.nuevo = a.ventana(); a.run(`openForm('${sk}','${id}')`); ve.editar = a.ventana(); a.run(`openDetail('${sk}','${id}')`); ve.ficha = a.ventana(); a.run(`printFicha('${sk}','${id}')`); ve.impresa = texto(a.el('#print').innerHTML);
    for (const k in ve) { assert.doesNotMatch(ve[k], NO[sk], sk + ' · ' + k); for (const s of [...SI[sk], 'Marca', 'Modelo', 'Procesador', 'RAM']) assert.ok(ve[k].includes(s), `${sk} · ${k}: ${s}`); }
    for (const k of ['nuevo', 'editar']) assert.equal(ve[k].includes('Serial de la pantalla'), sk === 'taio1', 'desde el 31/12/2026, la pantalla solo la pide el todo en uno');
    assert.equal(a.run(`S.${sk}.groups[1][0]`), SI[sk][0], 'el título de esa parte');
  }
  a.run("go('ingreso')"); const t = texto(a.el('#view').innerHTML); assert.match(t, /CPU de escritorio: procesador, RAM y disco\. Entra a Libres y se asigna al agente\./); assert.doesNotMatch(t, /si es un todo en uno/);
});

test('debajo del código dice el tipo del que sigue, no el nombre del rango que comparten; los demás, como siempre', async () => {
  const a = abrir(), nota = async (sk) => { a.run(`CUR='ingreso';openForm('${sk}','')`); await espera(); return a.el('#codNota').textContent; };
  for (const [sk, dice] of [['torre', 'Torres'], ['taio1', 'Todo en uno'], ['tserv1', 'Servidores'], ['monitor', 'Monitores']]) assert.equal(await nota(sk), `Es el que sigue (${dice}). Queda en firme al guardar.`, sk);
});

test('otro tipo de ese rango que no es un todo en uno (Servidores) queda como estaba, y uno de otro rango también', () => {
  const a = abrir(), g = (sk) => [a.run(`S.${sk}.groups[1][0]`), a.run(`S.${sk}.F.serial.l`)];
  assert.deepEqual(g('tserv1'), ['Datos del equipo', 'Serial de la torre']);
  assert.deepEqual([abrir({ ...DATOS(), tipos: [tipo('tcel1', 'Celulares', 'Celular', 'telefonia')] })].map((b) => [b.run('S.tcel1.groups[1][0]'), b.run('S.tcel1.F.serial.l')]), [['Datos del equipo', 'Serial']]);
  // Se reconoce por el nombre del tipo, igual que para el equipo completo.
  for (const [l, si] of [['Todo en Uno', true], ['ALL IN ONE', true], ['Equipos AIO', true], ['Servidores', false], ['Torres viejas', false]]) assert.equal(a.run('INV_EQUIPOS').esTodoEnUno({ label: l, one: l }), si, l);
});

// Los títulos que traían los Excel hechos con la 1.450.1 (la plantilla y «Exportar»), copiados de esos archivos.
const PLANTILLA = ['Código', 'Nombre del equipo', 'Fecha y hora de registro', 'Estado', 'Marca', 'Modelo', 'Serial de la torre', 'Procesador', 'Velocidad', 'RAM', 'Disco', 'Tipo de disco', 'Serial de la pantalla', 'Propietario / proveedor', 'Precio', 'Precio de renta mensual', 'Sede', 'Departamento / operación', 'Motivo / novedad', 'Adicionales', 'Nombre del agente', 'Cédula del agente', 'Fecha de asignación'];
const EXPORTADO = ['codigo', 'nom', 'fecha', 'estado', 'administrable', 'fechaestado', 'tecnico', 'marca', 'modelo', 'serial', 'procesador', 'velocidad', 'ram', 'discod', 'tipod', 'serial pantalla', 'propiedad', 'precio', 'renta', 'sede', 'operacion', 'motivo', 'adicionales', 'persona a cargo', 'cedula agente', 'fechaasig'];
const LLEVA = { marca: 'CUATRO', modelo: 'M4', serial: 'AIO-9', procesador: 'i9', ram: '32 GB', serialpan: 'PAN-9' };
const valor = (t) => ({ marca: 'CUATRO', modelo: 'M4', 'serial de la torre': 'AIO-9', serial: 'AIO-9', 'serial del todo en uno': 'AIO-9', procesador: 'i9', ram: '32 GB', 'serial pantalla': 'PAN-9', 'serial de la pantalla': 'PAN-9' }[t.toLowerCase()] || '');

test('un Excel de antes se importa igual: la plantilla vieja («Serial de la torre») y lo exportado, sin columnas sin reconocer', async () => {
  for (const [de, titulos] of [['la plantilla de antes', PLANTILLA], ['lo exportado antes', EXPORTADO], ['la plantilla de hoy', PLANTILLA.map((t) => (t === 'Serial de la torre' ? 'Serial del todo en uno' : t))]]) {
    const a = abrir(), previa = await a.importar({ [HOJA]: [Object.fromEntries(titulos.map((t) => [t, valor(t)]))] });
    assert.doesNotMatch(previa, /no se reconocen|ya no usa/, de); const r = a.run('DB.taio1[1]'); assert.deepEqual(Object.fromEntries(Object.keys(LLEVA).map((k) => [k, r[k]])), LLEVA, de);
  }
});

test('Excel: lo que se exporta no cambia ni un título, y en la plantilla solo cambia el serial del todo en uno; ida y vuelta queda lo mismo', async () => {
  const a = abrir(); a.run('exportAll()'); assert.deepEqual(a.titulos(HOJA), EXPORTADO); assert.ok(a.titulos('Torres').includes('serialt'));
  const hojas = Object.fromEntries(['Torres', HOJA].map((h) => [h, XLSX.utils.sheet_to_json(a.libro.Sheets[h], { defval: '' })])), b = abrir({ tipos: TIPOS, torre: [], taio1: [], tserv1: [] }); await b.importar(hojas);
  for (const [sk, ks] of [['torre', ['codigo', 'marcat', 'modelot', 'serialt', 'procesador', 'ram', 'discod']], ['taio1', ['codigo', 'marca', 'modelo', 'serial', 'procesador', 'ram', 'serialpan']]]) assert.deepEqual(ks.map((k) => b.run(`DB.${sk}[0]`)[k]), ks.map((k) => a.run(`DB.${sk}[0]`)[k]), sk);
  a.run('ACT.invPlantilla()'); assert.deepEqual(a.titulos(HOJA), PLANTILLA.map((t) => (t === 'Serial de la torre' ? 'Serial del todo en uno' : t))); assert.ok(a.titulos('Torres').includes('Serial de la torre'));
  assert.ok(XLSX.utils.sheet_to_csv(a.libro.Sheets.Instrucciones).includes('Todo en uno: el serial de su pantalla'), 'la ayuda dice quién lo lleva');
});

test('lo que no se toca: los datos y las actas guardadas, los códigos y su rango, y la regla del equipo completo', () => {
  const D = { ...DATOS(), agentes: [{ id: 'a1', nombre: 'Ana Inventada', cedula: '1' }, { id: 'a2', nombre: 'Beto Inventado', cedula: '2' }], teclado: [], mouse: [], diadema: [], actas: [{ id: 'x1', numero: 'ACT-2026-0001', tipo: 'entrega', fecha: '2026-12-29', nombre: 'Ana Inventada', cedula: '1', items: [{ elem: 'Torre / CPU', cod: '20001', serial: 'TOR-1', desc: 'UNO M1 · i5 · 8 GB · 256 GB' }] }] };
  const a = abrir(D); a.run("CUR='ingreso';openForm('torre','t1');openForm('taio1','u1');openDetail('taio1','u1');go('panel');go('ingreso')");
  for (const k of ['torre', 'taio1', 'actas']) assert.equal(a.run(`JSON.stringify(DB.${k})`), JSON.stringify(D[k]), k);
  assert.deepEqual(RANGOS.RANGOS.filter((r) => r.clave === 'torres').map((r) => [r.nombre, r.desde, r.hasta]), [['Torres / todo en uno', 20001, 29999]]);
  for (const sk of ['torre', 'taio1']) assert.equal(a.run(`INV_RANGOS.rangoDe('${sk}',DB.tipos).clave`), 'torres');
  const vale = (sk, r) => [...a.run('INV_EQUIPOS').vale(sk, r)]; assert.deepEqual([vale('torre', {}), vale('torre', { serialpan: 'P' }), vale('taio1', {}), vale('tserv1', {})], [['torre'], ['torre', 'monitor'], ['torre', 'monitor'], ['torre']]);
  assert.deepEqual(JSON.parse(JSON.stringify(a.run('INV_EQUIPOS.REGLA'))), { portatil: ['mouse'], torre: ['monitor', 'teclado', 'mouse', 'diadema'] });
  // Las actas nuevas dicen lo mismo que antes.
  assert.deepEqual(JSON.parse(a.run("JSON.stringify([itemsEq('torre',DB.torre[0])[0],itemsEq('taio1',DB.taio1[0])[0]].map((x)=>[x.elem,x.serial,x.desc]))")), [['Torre / CPU', 'TOR-1', 'UNO M1 · i5 · 8 GB · 256 GB'], ['Equipo Todo en Uno (AIO)', 'AIO-1', 'TRES M3 · i7 · 16 GB · Pantalla: serial PAN-2']]);
});

test('«Cambiar tipo» entre los dos sigue pasando todo, también el serial, en los dos sentidos y con el mismo código', async () => {
  const a = abrir(), pasa = async (de, id, a_) => { a.el('#ctA').value = a_; await a.run(`ACT.invHacerCambio('${de}','${id}')`); return a.run(`DB.${a_}[DB.${a_}.length-1]`); };
  const t = await pasa('taio1', 'u1', 'torre'); assert.deepEqual([t.codigo, t.marcat, t.modelot, t.serialt, t.procesador, t.ram, t.serialpan], ['20002', 'TRES', 'M3', 'AIO-1', 'i7', '16 GB', 'PAN-2']);
  const u = await pasa('torre', 't1', 'taio1'); assert.deepEqual([u.codigo, u.marca, u.modelo, u.serial, u.procesador, u.ram], ['20001', 'UNO', 'M1', 'TOR-1', 'i5', '8 GB']); assert.deepEqual([a.run('DB.torre.length'), a.run('DB.taio1.length')], [1, 1]);
  assert.doesNotMatch(a.run('DB.log.map((l)=>l.detalle).join()'), /Datos del tipo anterior/, 'ningún dato se quedó sin lugar');
});

test('en lo que se sirve no queda «Torre / todo en uno», y el generador tampoco lo vuelve a poner', () => {
  const lee = (f) => fs.readFileSync(f, 'utf8'), app = lee(path.join(PUB, 'inventario-app.js'));
  for (const f of fs.readdirSync(PUB).filter((x) => /^inventario.*\.(js|html|css)$/.test(x))) assert.doesNotMatch(lee(path.join(PUB, f)), /Torre \/ todo en uno/i, f);
  assert.ok(G.TODO_EN_UNO.every(([, d]) => !/Torre \/ todo en uno|si es un todo en uno/i.test(d) && app.split(d).length === 2));
});
