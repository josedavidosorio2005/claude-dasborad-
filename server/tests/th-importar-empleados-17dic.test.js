// th-importar-empleados-17dic.test.js — pedido del usuario (17/12/2026): Talento humano › Empleados › «Importar Excel», con
// vista previa obligatoria (nuevos, ya existen, rechazados y por qué). Una ficha que ya existe NUNCA cambia si no se marca.
// Corre la app GENERADA completa (public/gestion-humana/talento-humano-app.js) en una VM, con un DOM de mentira, el guardado
// de verdad (talento-humano-api.js) contra un servidor falso y archivos .xlsx de verdad. Personas y datos INVENTADOS.
'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const RAIZ = path.join(__dirname, '..', '..');
const leer = (...p) => fs.readFileSync(path.join(RAIZ, ...p), 'utf8').replace(/\r\n/g, '\n');
const APP = leer('public', 'gestion-humana', 'talento-humano-app.js');
const XLSX = require('../../public/js/vendor/xlsx-0.20.3.full.min.js');
const { ghCrearAlmacen } = require('../../public/gestion-humana/talento-humano-api.js');
const GEN = require('../../scripts/gestion-humana/th-importar-empleados.js');
const K = 'inconexion_gh_empleados_v1';
const plano = (x) => JSON.parse(JSON.stringify(x));

function elemento() {
  const hijos = {}, clases = new Set();
  return {
    innerHTML: '', textContent: '', value: '', style: {}, dataset: {}, disabled: false, checked: false,
    classList: { add: (c) => clases.add(c), remove: (c) => clases.delete(c), contains: (c) => clases.has(c), toggle() {} },
    addEventListener() {}, appendChild() {}, focus() {}, remove() {},
    querySelector: (s) => (hijos[s] = hijos[s] || elemento()), querySelectorAll: () => [],
  };
}
// Abre Talento humano con esos empleados. `fallo`: lo que responde el servidor falso al guardar (409, 500 o nada).
function abrir(empleados = [], { fallo = 0 } = {}) {
  const els = {}, puts = [], avisos = [];
  const almacen = ghCrearAlmacen({ esperaMs: 5, local: null, alAviso: (t) => avisos.push(t),
    api: async (m, p, b) => { if (ctx.fallo) throw Object.assign(new Error('falló'), { status: ctx.fallo }); puts.push([decodeURIComponent(p.split('/').pop()), b.valor]); return { version: b.version + 1 }; } });
  almacen.cargar({ [K]: { valor: JSON.stringify(empleados), version: 1 } });
  const ctx = {
    GH_STORE: almacen, XLSX, structuredClone, setTimeout, clearTimeout, console: { error() {} }, fallo: 0, window: {}, URL, Blob,
    ghArchivos: () => ({}), FileReader: class { readAsArrayBuffer(f) { this.onload({ target: { result: f.datos } }); } },
    document: { querySelector: (s) => (els[s] = els[s] || elemento()), querySelectorAll: () => [], addEventListener() {}, body: elemento(),
      createElement: () => { const e = elemento(); Object.defineProperty(e, 'id', { set(v) { els['#' + v] = e; } }); return e; } },
  };
  vm.createContext(ctx);
  // modalX pregunta si el cuadro ya existe: para los que se crean al vuelo, el DOM de mentira dice que no.
  ctx.document.querySelector = (s) => (s === '#ovImpX' && !els[s] ? null : (els[s] = els[s] || elemento()));
  vm.runInContext(APP + '\nObject.assign(this,{F,FK,HMAP,openImpX,impxElegir,impxMarcar,impxTodos,impxGuardar,impxCelda,impxCargoFalta,drawImpX,rowOut,vEmpleados,vPanel,db:()=>DB,cfg:()=>CFG,imp:()=>IMPX});', ctx);
  return Object.assign(ctx, { els, puts, avisos, listo: async () => { await almacen.vaciar(); puts.length = 0; ctx.fallo = fallo; },
    html: () => { ctx.drawImpX(); return els['#ovImpX'].querySelector('.mb').innerHTML; }, aviso: () => els['#toast'].textContent });
}
const BASE = abrir();
const CAMPOS = BASE.F.filter((f) => !['calc', 'adj'].includes(f[2]) && f[3] !== 'interno').map((f) => f[0]);
const DATOS = {
  tipoContrato: 'Término fijo', fIngresoSS: '2026-03-02', fInicio: '2026-03-02', fFinPrueba: '2026-05-01', sede: 'Sede Inventada', cargo: 'Cargo Inventado',
  centro: 'Operación Inventada', nombre: 'Persona Inventada', tipoId: 'CC', numId: '', ciudadId: 'Ciudad', fNac: '1990-05-04', lugarNac: 'Ciudad', carnet: 'Entregado',
  genero: 'Femenino', arl: 'SURA', eps: 'SURA', pension: 'Porvenir', cesantias: 'Porvenir', ccf: 'Comfama', direccion: 'Calle inventada', ciudadRes: 'Ciudad',
  telFijo: '555', celular: '555', correo: 'p@ejemplo.test', cuenta: '123', estadoCivil: 'Soltero(a)', hijos: 0, salario: 1500000, rh: 'O+', talla: 'M',
  contactoNombre: 'Contacto', contactoTel: '555', parentesco: 'Madre',
};
let serie = 0;
const ficha = (c = {}) => { serie += 1; return { ...DATOS, id: 'f' + serie, num: String(serie), estado: 'Activo', nombre: 'Ficha Inventada ' + serie, numId: String(8000000000 + serie), ...c }; };
const fila = (c = {}) => { serie += 1; return { ...DATOS, nombre: 'Fila Inventada ' + serie, numId: String(7000000000 + serie), ...c }; };
// Un .xlsx de verdad con esas filas; `raras`: otros encabezados.
function archivo(filas, { claves = ['num', ...CAMPOS, 'estado', 'fRetiro', 'adjRetiro'], raras = [], antes = [] } = {}) {
  const hoja = XLSX.utils.aoa_to_sheet([...antes, [...claves.map((k) => BASE.FK[k][1]), ...raras], ...filas.map((f) => claves.map((k) => f[k] ?? ''))]);
  const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, hoja, 'Empleados');
  const datos = XLSX.write(wb, { type: 'array', bookType: 'xlsx' });
  return { name: 'prueba.xlsx', size: datos.byteLength, datos };
}
async function previa(empleados, filas, opts) {
  const a = abrir(empleados, opts); await a.listo(); a.openImpX(); a.impxElegir(archivo(filas, opts)); return a;
}
const motivos = (a) => plano(a.imp().R.rech.map((r) => r.err.join(' | ')));
const conteo = (a) => { const R = a.imp().R; return [R.nuevos.length, R.existen.length, R.rech.length, R.iguales]; };

// S8 (21/12/2026): el último paso del generador quita los manejadores en línea (th-acciones-csp.js).
const { CSP_REEMPLAZOS, aData } = require('../../scripts/gestion-humana/th-acciones-csp');
const conCsp = (t) => aData(CSP_REEMPLAZOS.reduce((s, [antes, despues]) => s.split(antes).join(despues), t));

test('el botón está en Empleados y en el Panel vacío, y el cambio vive en el generador', () => {
  const a = abrir();
  a.vPanel(); assert.match(a.els['#main'].innerHTML, /onclick="openImpX\(\)">Importar desde Excel</);
  a.vEmpleados(); assert.match(a.els['#main'].innerHTML, /<button class="btn" data-onclick="openImpX\(\)">⬆ Importar Excel<\/button>/);
  assert.ok(!/importX\(/.test(APP.replace(/openImpX\(/g, '')), 'la importación que guardaba sin preguntar ya no existe');
  assert.equal(APP.split(conCsp(GEN.IMPORTX[2])).length, 2);
  for (const [antes, despues] of GEN.IMPORTAR_EMPLEADOS) { assert.equal(APP.split(conCsp(despues)).length, 2, despues); assert.equal(APP.split(conCsp(antes)).length, 1, antes); }
  assert.ok(leer('public', 'gestion-humana', 'talento-humano.css').endsWith(GEN.CSS_IMPORTAR.trim() + '\n'));
  assert.match(leer('scripts', 'gestion-humana', 'generar-talento-humano.js'), /js = tramo\(js, \.\.\.IMPORTX\);\nfor \(const \[antes, despues\] of IMPORTAR_EMPLEADOS\)/);
});

test('solo el administrador completo y GESTION_HUMANA (con su interruptor) llegan al guardado', () => {
  require('./helpers'); // la configuración de pruebas
  const G = require('../gh-estado');
  for (const rol of ['SISTEMAS', 'GERENCIA', 'AUX_ADMIN', 'SUPERVISOR', 'REPORTES', 'CALIDAD', 'ASESOR', 'CLIENTES_DASH']) assert.equal(G.puede({ id: 5, rol, perms: {} }, { GH_ROL_ACTIVO: '1' }), false, rol);
  assert.equal(G.puede({ id: 5, rol: 'GESTION_HUMANA', perms: {} }, { GH_ROL_ACTIVO: '1' }), true);
  assert.equal(G.puede({ id: 5, rol: 'GESTION_HUMANA', perms: {} }, {}), false);
});

test('la vista previa separa nuevos, ya existen y rechazados, y no guarda nada', async () => {
  const x = ficha(), igual = ficha();
  const a = await previa([x, igual], [fila(), { ...x, celular: '999' }, { ...igual }, fila({ nombre: '' }), {}]);
  const antes = JSON.stringify(a.db());
  assert.deepEqual(conteo(a), [1, 1, 1, 1]);
  assert.deepEqual(motivos(a), ['Falta NOMBRES Y APELLIDOS']);
  assert.equal(a.imp().R.rech[0].fila, 5, 'el número de fila es el del Excel');
  for (const tab of ['nuevos', 'existen', 'rech']) { a.imp().tab = tab; assert.match(a.html(), /Nuevos \(1\)[\s\S]*Ya existen \(1\)[\s\S]*Rechazados \(1\)/); }
  assert.match(a.html(), /Falta NOMBRES Y APELLIDOS/);
  await a.GH_STORE.vaciar();
  assert.equal(JSON.stringify(a.db()), antes);
  assert.deepEqual(a.puts, [], 'ni una escritura antes de confirmar');
});

test('confirmar sin marcar: entran los nuevos y la ficha existente queda idéntica', async () => {
  const x = ficha({ num: '1', log: [{ f: '2026-01-01', tipo: 'creacion', detalle: '' }] });
  const a = await previa([x], [fila({ num: 40 }), fila({ num: 1 }), { ...x, celular: '999', salario: 9000000, cargo: 'Otro cargo' }]);
  const antes = JSON.stringify(a.db()[0]);
  await a.impxGuardar();
  assert.equal(JSON.stringify(a.db()[0]), antes);
  assert.equal(a.db().length, 3);
  assert.ok(!a.cfg().cat.cargo.some((c) => c.n === 'Otro cargo'), 'lo no marcado tampoco cambia las listas');
  const [, n1, n2] = a.db();
  assert.equal(n1.num, '40'); assert.equal(n2.num, '41', 'el número repetido recibe el siguiente libre');
  assert.deepEqual([n1.estado, n1.fInicio, n1.salario, n1.hijos, n1.histCargos.length], ['Activo', '2026-03-02', 1500000, 0, 1]);
  assert.match(n1.log[0].detalle, /^Importado de Excel \(prueba\.xlsx\)/);
  const emp = a.puts.filter(([k]) => k === K);
  assert.equal(emp.length, 1, 'una sola escritura'); assert.equal(JSON.parse(emp[0][1]).length, 3);
  assert.equal(a.aviso(), 'Importación lista: 2 nuevo(s), 0 actualizado(s)');
});

test('marcada: cambian solo los datos que trae el archivo; las celdas vacías no borran; las demás fichas no se tocan', async () => {
  const x = ficha({ adjRetiro: [] }), y = ficha();
  const a = await previa([x, y], [{ ...x, celular: '999', correo: '', talla: '' }, { ...y, celular: '888' }]);
  const otra = JSON.stringify(a.db()[1]);
  a.impxMarcar(0, true); await a.impxGuardar();
  const n = a.db()[0];
  assert.deepEqual([n.id, n.celular, n.correo, n.talla, n.num], [x.id, '999', x.correo, 'M', x.num]);
  assert.match(n.log.at(-1).detalle, /TELEFONO CELULAR: 555 → 999/);
  assert.equal(JSON.stringify(a.db()[1]), otra);
  assert.equal(a.aviso(), 'Importación lista: 0 nuevo(s), 1 actualizado(s)');
});

test('marcada con cambio de cargo o salario: pide fecha, motivo y observación, como la ficha, y queda en el historial', async () => {
  const x = ficha();
  const a = await previa([x], [{ ...x, salario: 1800000 }]);
  a.impxTodos(true); a.impxGuardar();
  assert.match(a.aviso(), /Seleccione el motivo/); assert.equal(a.db()[0].salario, 1500000, 'no guardó');
  Object.assign(a.imp().cc, { f: '2026-03-02', m: 'Ajuste salarial', o: 'Aumento' });
  a.impxGuardar(); assert.match(a.aviso(), /debe ser posterior al/); assert.equal(a.db()[0].salario, 1500000);
  a.imp().cc.f = '2026-12-01'; await a.impxGuardar();
  const h = a.db()[0].histCargos;
  assert.deepEqual([a.db()[0].salario, h.length, h[0].hasta, h[0].salario, h[1].desde, h[1].salario, h[1].motivo], [1800000, 2, '2026-11-30', 1500000, '2026-12-01', 1800000, 'Ajuste salarial']);
});

test('rechaza y dice por qué: fechas, números, listas, correo, documento, repetidos y lo obligatorio', async () => {
  const doble = fila();
  const a = await previa([ficha({ numId: '111' }), ficha({ numId: '1.11' })], [
    fila({ fNac: '31/02/1990' }), fila({ fInicio: 'marzo' }), fila({ salario: 'un millón' }), fila({ salario: 0 }), fila({ sede: '' }), fila({ rh: 'Z+' }), fila({ correo: 'sin-arroba' }),
    fila({ numId: '' }), doble, { ...doble, nombre: 'Otra' }, fila({ numId: '111' }), fila({ fFinPrueba: '2026-01-01' }), fila({ estado: 'Retirado' }), fila({ fRetiro: '2026-06-01', estado: 'Activo' }), fila({ cuenta: 1234567890123456 })]);
  const esperado = [/«31\/02\/1990» no es una fecha válida/, /^FECHA INICIO DE CONTRATO: «marzo» no es una fecha/, /«un millón» no es un número/, /salario es obligatorio/, /^Falta SEDE$/, /«Z\+» no está en la lista \(O\+/,
    /Correo no válido/, /^Falta NÚMERO ID$/, /repetido en el archivo \(filas 10, 11\)/, /repetido en el archivo \(filas 10, 11\)/, /más de una ficha con este documento/, /No puede ser anterior al inicio/, /no trae FECHA RETIRO/, /Activo y trae FECHA RETIRO/, /perdió cifras/];
  const m = motivos(a); assert.equal(m.length, esperado.length);
  esperado.forEach((re, i) => assert.match(m[i], re));
  assert.deepEqual(conteo(a), [0, 0, 15, 0]);
  a.impxGuardar(); await a.GH_STORE.vaciar();
  assert.equal(a.db().length, 2, 'nada que importar: no entra nadie');
});

test('lee bien fechas, plata y listas, sin confundir O+ con O-', () => {
  const v = (k, x) => plano(BASE.impxCelda(k, x));
  for (const [t, n] of [['1.600.000', 1600000], ['$ 1.600.000,00', 1600000], ['1,600,000.00', 1600000], ['1600000', 1600000], [1600000.4, 1600000]]) assert.deepEqual(v('salario', t), { v: n }, String(t));
  for (const t of ['1.60.000', '-5', '1e6', -5]) assert.ok(v('salario', t).err, String(t));
  for (const [t, f] of [['4/5/1990', '1990-05-04'], ['1990-05-04', '1990-05-04'], [32997, '1990-05-04'], ['04-05-90', '1990-05-04']]) assert.deepEqual(v('fNac', t), { v: f }, String(t));
  for (const t of ['31/04/2026', '12/25/2026', '2026-02-30', '1/1/1', 5, 80000000]) assert.ok(v('fNac', t).err, String(t));
  for (const [t, r] of [['O-', 'O-'], ['o +', 'O+'], ['O POSITIVO', 'O+'], ['ab negativo', 'AB-'], ['A\u2212', 'A-']]) assert.deepEqual(v('rh', t), { v: r }, t);
  assert.deepEqual(v('estadoCivil', 'SOLTERA'), { v: 'Soltero(a)' }); assert.deepEqual(v('tipoId', 'Cédula de ciudadanía'), { v: 'CC' }); assert.deepEqual(v('genero', 'f'), { v: 'Femenino' });
  assert.deepEqual(v('tipoContrato', 'termino FIJO'), { v: 'Término fijo' }); assert.deepEqual(v('talla', 'm'), { v: 'M' });
  assert.deepEqual(v('numId', 1000000001), { v: '1000000001' });
});

test('lo que falta y no es indispensable se avisa, no se rechaza; y las listas que crecen se muestran antes', async () => {
  const a = await previa([], [fila({ talla: '', telFijo: '', eps: 'EPS Nueva Inventada' })]);
  assert.deepEqual(conteo(a), [1, 0, 0, 0]);
  assert.deepEqual(plano(a.imp().R.nuevos[0].avisos), ['Quedará en Fichas incompletas, sin: TELEFONO FIJO, TALLA']);
  a.html();
  assert.match(a.els['#impxExtra'].innerHTML, /<b>EPS:<\/b> EPS Nueva Inventada/);
  await a.impxGuardar();
  assert.ok(a.cfg().cat.eps.some((c) => c.n === 'EPS Nueva Inventada'));
});

test('retiro y reintegro no se hacen por Excel; el documento se reconoce con puntos', async () => {
  const act = ficha({ numId: '1.000.000.777' }), ret = ficha({ estado: 'Retirado', fRetiro: '2026-06-01', adjRetiro: [{ id: 's1', name: 'carta.pdf' }] });
  const a = await previa([act, ret], [{ ...act, numId: '1000000777', estado: 'Retirado', fRetiro: '2026-07-01' }, { ...ret, estado: 'Activo', fRetiro: '' }]);
  assert.deepEqual(conteo(a), [0, 0, 2, 0]);
  assert.match(motivos(a)[0], /use “Registrar retiro”/); assert.match(motivos(a)[1], /use “Reintegrar”/);
  const b = await previa([act], [{ ...act, numId: 1000000777, celular: '999' }]);
  assert.deepEqual(plano(b.imp().R.existen[0].cambios), [{ k: 'celular', de: '555', a: '999' }], 'el formato del documento no es un cambio');
});

test('lo que descarga «Exportar vista» se puede volver a importar: todo igual, y los soportes del retiro no se dañan', async () => {
  const E = [ficha(), ficha({ estado: 'Retirado', fRetiro: '2026-06-01', motivoRetiro: 'Renuncia', adjRetiro: [{ id: 's1', name: 'carta.pdf' }] })];
  const a = abrir(E); await a.listo(); a.openImpX();
  const hoja = XLSX.utils.aoa_to_sheet([a.F.map((f) => f[1]), ...a.db().map((e) => plano(a.rowOut(e)))]), wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, hoja, 'Empleados');
  a.impxElegir({ name: 'x.xlsx', size: 1, datos: XLSX.write(wb, { type: 'array', bookType: 'xlsx' }) });
  assert.deepEqual(conteo(a), [0, 0, 0, 2]);
  assert.equal(a.els['#impxOk'].disabled, true);
  assert.deepEqual(plano(a.db()[1].adjRetiro), [{ id: 's1', name: 'carta.pdf' }]);
});

test('si el servidor no guardó (otra persona cambió algo, o falla la red), no dice «lista»', async () => {
  for (const fallo of [409, 500]) {
    const a = await previa([], [fila()], { fallo });
    await a.impxGuardar();
    assert.match(a.aviso(), /todavía no se guardó/, String(fallo));
    assert.deepEqual(a.avisos.at(-1), fallo === 409 ? 'conflicto' : 'error');
  }
});

test('archivo que no sirve: lo dice y no deja nada a medias; columnas desconocidas y títulos arriba, sin problema', async () => {
  const a = abrir(); await a.listo(); a.openImpX();
  a.impxElegir({ name: 'x.xlsx', size: 11 * 1048576, datos: null }); assert.match(a.html(), /pesa más de 10 MB/);
  const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([['OTRA', 'COSA'], [1, 2]]), 'H');
  a.impxElegir({ name: 'x.xlsx', size: 1, datos: XLSX.write(wb, { type: 'array', bookType: 'xlsx' }) }); assert.match(a.html(), /No se encontró la columna NOMBRES Y APELLIDOS/);
  a.impxElegir(archivo([fila()], { claves: ['nombre', 'sede'] })); assert.match(a.html(), /no tiene la columna NÚMERO ID/);
  a.impxElegir(archivo([{}])); assert.match(a.html(), /no trae empleados/);
  assert.equal(a.imp().R, null);
  a.impxElegir(archivo([fila(), fila({ sede: '' })], { antes: [['Listado'], []], raras: ['SIGNO ZODIACAL'] }));
  assert.deepEqual(conteo(a), [1, 0, 1, 0]); assert.equal(a.imp().R.rech[0].fila, 5); assert.match(a.html(), /Columnas que no se usan: SIGNO ZODIACAL/);
});

test('lo que viene del archivo se escapa', async () => {
  const x = ficha(), malo = '<img src=x onerror=1>';
  const a = await previa([x], [fila({ nombre: malo, cargo: malo }), { ...x, direccion: malo }, fila({ nombre: malo, rh: malo })], { raras: [malo] });
  a.impxTodos(true); a.imp().arch = malo;
  for (const tab of ['nuevos', 'existen', 'rech']) { a.imp().tab = tab; assert.ok(!/<img/.test(a.html() + a.els['#impxExtra'].innerHTML), tab); }
});

test('2.000 personas nuevas: ningún id ni número repetido', async () => {
  const a = await previa([ficha()], Array.from({ length: 2000 }, () => fila()));
  await a.impxGuardar();
  assert.equal(new Set(a.db().map((e) => e.id)).size, 2001); assert.equal(new Set(a.db().map((e) => e.num)).size, 2001);
  const b = await previa([], Array.from({ length: 2001 }, () => fila()));
  assert.match(b.html(), /el máximo es 2000/);
});
