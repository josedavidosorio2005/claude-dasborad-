// inventario-acta-unica-29dic.test.js — pedido de Sistemas (29/12/2026): «Una sola acta con todo». Un acta de entrega con todo lo que la persona tiene asignado hoy; al subirla firmada, las actas de ENTREGA
// pendientes que cubre por completo quedan «Firmada con el acta N.º X», con el mismo archivo. Si se quita o se anula, vuelven a pendientes. El PDF lista las que reúne (30/12). Los archivos que se sirven, con una pantalla simulada
// (inventario-pantalla.js), contra las rutas de verdad. Personas, elementos y PDF INVENTADOS; S3 falso.
'use strict';
const { test, before, after, beforeEach, afterEach } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { request, app, db, tokenFor, MASTER_PASSWORD } = require('./helpers');
const { PUB, espera, abrir: pantalla, archivo } = require('./inventario-pantalla.js');
const E = require('../inv-estado');
const G = require('../../scripts/gestion-humana/generar-inventario.js');
const { jsPDF } = require('../../public/js/vendor/jspdf-4.2.1.umd.min.js');

const lee = (f) => fs.readFileSync(path.join(PUB, f), 'utf8').replace(/\r\n/g, '\n');
const Y = new Date().getFullYear(), N = (n) => `ACT-${Y}-${String(n).padStart(4, '0')}`;
const PDF = Buffer.concat([Buffer.from('%PDF-1.4\n'), Buffer.alloc(300, 32), Buffer.from('\n%%EOF')]);
const texto = (h) => h.replace(/<[^>]*>/g, ' ').replace(/&quot;/g, '"').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();
const actas = () => Object.fromEntries(JSON.parse(E.leerTodo(db).actas.valor).map((a) => [a.numero, a]));
const vivos = () => db.prepare('SELECT id FROM inv_archivos WHERE borradoAt IS NULL').all().map((x) => x.id);
const BOTON = /data-act="actaUnica"/;
let tk; const abiertos = [];
const GENTE = [{ id: 'e1', nombre: 'Ana Inventada', numId: '900001', estado: 'Activo', centro: 'Infondo', sede: 'Jerico' }, { id: 'e2', nombre: 'Beto Inventado', numId: '900002', estado: 'Activo', centro: 'Infondo', sede: 'Jerico' }];
before(async () => { tk = await tokenFor('admin', MASTER_PASSWORD); process.env.ACTAS_S3_BUCKET = 'prueba'; app.locals.invS3Cliente = { send: async () => ({}) }; });
after(() => { delete process.env.ACTAS_S3_BUCKET; delete app.locals.invS3Cliente; });
afterEach(async () => { for (const a of abiertos.splice(0)) await a.guardarAhora(); });
// Ana y Beto, sin nada asignado; ocho monitores libres.
beforeEach(async () => {
  for (const t of E.TABLAS) db.exec('DELETE FROM ' + t);
  db.prepare("INSERT OR REPLACE INTO gh_estado (clave, valor, version, actualizadoPor, actualizadoAt) VALUES ('inconexion_gh_empleados_v1', ?, 1, 'x', ?)").run(JSON.stringify(GENTE), new Date().toISOString());
  const D = { agentes: GENTE.map((g) => ({ id: 'gh-' + g.id, ghId: g.id, nombre: g.nombre, cedula: g.numId, operacion: g.centro, sede: g.sede, estado: 'Activo' })),
    monitor: [1, 2, 3, 4, 5, 6, 7, 8].map((n) => ({ id: 'm' + n, codigom: '3000' + n, propiedad: 'InConexion', marcam: 'MARCA', estado: 'Libre' })) };
  await request(app).put('/api/inv/estado').set('Authorization', 'Bearer ' + tk).send({ copia: true, cambios: Object.fromEntries(Object.entries(D).map(([k, v]) => [k, { valor: JSON.stringify(v), version: 0 }])) }).expect(200);
});

// Abre el Inventario como el navegador: inventario-api.js lee del servidor y arma lo que usan los demás archivos.
async function abrir() {
  const pedidos = [];
  const api = async (m, ruta, cuerpo) => { pedidos.push(m + ' ' + ruta.split('?')[0]); const r = await request(app)[m.toLowerCase()]('/api' + ruta).set('Authorization', 'Bearer ' + tk).send(cuerpo); if (r.status >= 400) throw Object.assign(new Error(r.body.error), { status: r.status, data: r.body }); return r.body; };
  const w = { localStorage: { getItem: () => null, setItem() {} }, addEventListener() {}, dispatchEvent() {}, parent: { apiRequest: api }, INV_RANGOS: require('../../public/gestion-humana/inventario-rangos.js') };
  vm.runInNewContext(lee('inventario-api.js'), { window: w, console, setTimeout, clearTimeout, Blob, StorageEvent: class {}, location: { search: '' }, document: { getElementById: () => null, createElement: () => ({}), body: { appendChild() {} } },
    FileReader: class { readAsDataURL(b) { b.arrayBuffer().then((x) => { this.result = 'data:;base64,' + Buffer.from(x).toString('base64'); this.onload(); }); } } });
  for (let i = 0; i < 4000 && !w.SINCO_INV; i++) await new Promise((r) => setTimeout(r, 5));
  const listas = {}; abiertos.push(w.INV_STORE);
  const p = pantalla({}, null, null, (ctx) => { ctx.INV_STORE = w.INV_STORE; ctx.SINCO_INV = w.SINCO_INV; ctx.document.querySelectorAll = (s) => listas[s] || []; });
  p.poner('#sopTipo'); w.INV_COD = p.run('INV_COD'); p.run('var pdfReal=pdfActa,pdf=[];pdfActa=(a)=>{if(!INV_COD.sinNumero(a))pdf.push(a.numero)};download=()=>{}');
  const guardar = () => w.INV_STORE.guardarAhora(), id = (n) => p.run(`(DB.actas.find(a=>a.numero==='${n}')||{}).id`), pie = () => p.el('#mfoot').innerHTML;
  // Contesta la pregunta que haya salido; null: no preguntó.
  const contesta = async (q, si) => { let h = null; for (let i = 0; i < 400 && h === null; i++) { await espera(2); if (!p.el('#ask').classList.contains('hide')) h = p.el('#abody').innerHTML; else if (await Promise.race([q.then(() => true), espera(1).then(() => false)])) break; }
    const boton = p.el('#ayes').textContent; if (h !== null) p.el(si ? '#ayes' : '#ano').onclick(); await q; await guardar(); return h === null ? null : { dice: texto(h), boton }; };
  // La hoja de verdad: pdfActa con la librería que se sirve. Anota cada texto: en qué página, dónde empieza y a qué altura termina.
  const hoja = (n) => {
    const T = []; p.run('window').jspdf = { jsPDF: function (o) { const d = new jsPDF(o), poner = d.text; d.text = (t, x, y, ...z) => { const L = [].concat(t); T.push({ pag: d.getCurrentPageInfo().pageNumber, x, y, fin: y + (L.length - 1) * d.getFontSize() * 0.4057, t: L.join(' ') }); return poner.call(d, t, x, y, ...z); }; return d; } };
    p.run(`pdfReal(DB.actas.find(a=>a.numero==='${n}'))`); return T;
  };
  return { ...p, pedidos, guardar, pie, id, hoja, pdf: () => [...p.run('pdf')],
    entregar: async (g, ...m) => { p.run(`ACT.openAgente('gh-${g}')`); listas['.entSel'] = m.map((x) => ({ value: 'monitor|' + x })); p.el('#entObs').value = 'Puesto 12'; p.el('#entF').value = ''; await p.run(`ACT.doEntrega('gh-${g}')`); },
    recibir: async (g, m) => { p.run(`ACT.openRecibo('gh-${g}','monitor','${m}')`); p.el('#rcM').value = 'Ya no lo necesita'; p.el('#rcPdf').files = []; await p.run(`ACT.doRecibo('gh-${g}','monitor','${m}')`); },
    cambiar: async (g, sale, entra) => { p.run(`ACT.openCambio('gh-${g}','monitor','${sale}')`); p.el('#cbN').value = 'monitor|' + entra; p.el('#cbM').value = 'Se dañó'; await p.run(`ACT.doCambio('gh-${g}','monitor','${sale}')`); },
    unica: async (g) => { p.run(`ACT.actaUnica('gh-${g}')`); p.el('#auAg').value = 'gh-' + g; p.el('#auFecha').value = ''; p.el('#auTec').value = 'Sistemas'; p.el('#auObs').value = 'Todo a la fecha'; const v = texto(p.el('#auLo').innerHTML); await p.run('ACT.generarUnica()'); return v; },
    subir: (g, n, si) => { p.run(`ACT.pickFirma('gh-${g}','','${id(n)}')`); return contesta(p.run('onPdf')(archivo('firmada.pdf', PDF)), si); },
    anular: (n, si) => contesta(p.run(`ACT.delActa('${id(n)}')`), si),
    quitarDe: (g, m, si) => contesta(p.run(`ACT.delFirma(firmaDe('gh-${g}','${m}:equipo').id)`), si) };
}
// A Beto le entregan de a uno (N1, N2 y N3) y devuelve el tercero (N4). El acta única (N5) sale con los dos que tiene.
async function conUnica() { const s = await abrir(); for (const m of ['m1', 'm2', 'm3']) await s.entregar('e2', m); await s.recibir('e2', 'm3'); const vio = await s.unica('e2'); return { s, vio }; }

test('sale un acta de entrega, con su número y todo lo que tiene hoy, y antes de generarla se ve qué va a cerrar', async () => {
  const { s, vio } = await conUnica(), A = actas(), u = A[N(5)];
  assert.deepEqual([u.tipo, u.todo, u.nombre, u.entrega, u.obs, u.generada, u.firmada], ['entrega', true, 'Beto Inventado', 'Sistemas', 'Todo a la fecha', true, null]);
  assert.deepEqual(u.items.map((i) => i.codigo), ['30001', '30002']);
  assert.deepEqual(u.cubre, [A[N(2)].id, A[N(1)].id]); assert.equal(s.pdf().at(-1), N(5), 'el PDF sale con el número que puso el servidor');
  assert.match(vio, new RegExp(`Elementos del acta \\(2\\).*Al subirla firmada se cierran \\(2\\) ${N(2)}.*${N(1)}.*Siguen pendientes \\(1\\) ${N(3)}`));
});

test('con doble clic sale una sola acta, y después se puede generar otra', async () => {
  const { s } = await conUnica(); s.run("ACT.actaUnica('gh-e2')"); s.el('#auAg').value = 'gh-e2';
  await Promise.all([s.run('ACT.generarUnica()'), s.run('ACT.generarUnica()')]); await s.guardar(); assert.deepEqual(Object.keys(actas()).sort(), [1, 2, 3, 4, 5, 6].map(N)); assert.equal(s.pdf().filter((n) => n === N(6)).length, 1);
  await s.unica('e2'); assert.ok(actas()[N(7)]);
});

test('el botón está en la ficha, en el historial de la persona y en «Actas pendientes»; no sale si no tiene nada', async () => {
  const s = await abrir(); await s.entregar('e2', 'm1');
  s.run("ACT.openAgente('gh-e2')"); assert.match(s.pie(), BOTON);
  s.run("ACT.verHistAg('gh-e2')"); assert.match(s.pie(), BOTON);
  s.run("ACT.openAgente('gh-e1')"); assert.doesNotMatch(s.pie(), BOTON);
  s.run("ACT.verHistAg('gh-e1')"); assert.doesNotMatch(s.pie(), BOTON);
  s.run("go('actas')"); assert.match(s.el('#view').innerHTML, BOTON);
  s.run('ACT.actaUnica()'); assert.match(texto(s.el('#mbody').innerHTML), /Seleccione la persona… Beto Inventado · CC 900002 · 1 acta de entrega por firmar/);
  assert.doesNotMatch(s.el('#mbody').innerHTML, /Ana Inventada/, 'quien no tiene nada no aparece');
  s.run("ACT.actaUnica('gh-e1')"); assert.match(s.avisos.at(-1), /no tiene elementos asignados/);
});

test('al subirla firmada se ve antes cuáles se cierran; si la persona se devuelve, no se sube ni cambia nada', async () => {
  const { s } = await conUnica(), antes = actas(), n = s.pedidos.length;
  const q = await s.subir('e2', N(5), false);
  assert.match(q.dice, new RegExp(`Al guardar el acta ${N(5)} firmada, estas 2 actas de entrega quedan Firmadas con el mismo archivo: ${N(2)}.*${N(1)}.*Esta sigue pendiente.*${N(3)}`)); assert.equal(q.boton, 'Guardar y cerrar 2 actas de entrega');
  assert.deepEqual(actas(), antes); assert.deepEqual(vivos(), []); assert.equal(s.pedidos.slice(n).filter((x) => /archivos/.test(x)).length, 0);
});

test('cierra solo las de entrega que cubre por completo, con la nota y el mismo archivo, sin cambiarles el número', async () => {
  const { s } = await conUnica(); await s.entregar('e1', 'm5');
  await s.subir('e2', N(5), true); const A = actas(), u = A[N(5)], [f] = vivos();
  assert.equal(u.firmada.fileId, f); assert.equal(u.firmada.nota, undefined);
  for (const n of [N(1), N(2)]) { assert.equal(A[n].firmada.fileId, f, 'el enlace es a ese archivo'); assert.equal(A[n].firmada.nota, 'Firmada con el acta N.º ' + N(5)); assert.equal(A[n].firmada.con, u.id); assert.equal(A[n].tipo, 'entrega'); }
  assert.deepEqual([N(3), N(4), N(6)].map((n) => [A[n].tipo, A[n].firmada]), [['entrega', null], ['devolucion', null], ['entrega', null]], 'la que tiene algo devuelto, la de devolución y la de otra persona siguen pendientes');
  assert.equal(Object.keys(A).length, 6, 'ninguna se borró'); assert.match(s.avisos.at(-1), new RegExp(`Con ella quedaron firmadas: ${N(2)}, ${N(1)}`));
  s.run("go('actas')"); assert.doesNotMatch(s.el('#acw').innerHTML, new RegExp(`${N(1)}|${N(2)}|${N(5)}`), 'ya no están entre las pendientes'); assert.match(s.el('#acw').innerHTML, new RegExp(N(3)));
  s.run("acF('firmada')"); assert.equal(texto(s.el('#acw').innerHTML).split('Firmada con el acta N.º ' + N(5)).length - 1, 2); assert.equal(s.el('#acw').innerHTML.split(`data-a="${f}|firmada.pdf"`).length - 1, 3, '«Ver firmada» abre el mismo archivo en las tres');
  s.run("ACT.verHistAg('gh-e2')"); assert.equal(texto(s.el('#mbody').innerHTML).split('Firmada con el acta N.º ' + N(5)).length - 1, 2);
});

test('lo que se entrega después de generarla sigue pendiente, aunque sea el mismo elemento que ya estaba en ella; un cambio no se cierra', async () => {
  const { s } = await conUnica();
  await s.entregar('e2', 'm4'); await s.recibir('e2', 'm1'); await s.entregar('e2', 'm1'); // N6, N7 (devolución) y N8
  await s.subir('e2', N(5), true); let A = actas();
  assert.deepEqual([1, 2, 3, 4, 6, 7, 8].filter((n) => A[N(n)].firmada), [1, 2]);
  await s.cambiar('e2', 'm2', 'm6'); await s.unica('e2'); A = actas(); // N9 (cambio) y N10
  assert.equal(A[N(9)].tipo, 'cambio'); assert.deepEqual(A[N(10)].cubre, [A[N(8)].id, A[N(6)].id]);
  await s.subir('e2', N(10), true); A = actas(); assert.equal(A[N(9)].firmada, null); assert.equal(A[N(8)].firmada.nota, 'Firmada con el acta N.º ' + N(10)); assert.equal(A[N(1)].firmada.nota, 'Firmada con el acta N.º ' + N(5), 'las que ya estaban firmadas no cambian');
});

test('si se quita el archivo firmado, se quita de todos sus elementos y las que cerró vuelven a pendientes', async () => {
  const { s } = await conUnica(), antes = actas(); await s.subir('e2', N(5), true);
  const no = await s.quitarDe('e2', 'm1', false); assert.match(no.dice, new RegExp(`Es una sola acta con todo \\( ?${N(5)} ?\\): se quita de sus 2 elemento\\(s\\) y queda por firmar. Estas actas vuelven a pendientes: ${N(2)}.*${N(1)}`)); assert.ok(actas()[N(1)].firmada);
  await s.quitarDe('e2', 'm1', true); assert.deepEqual(actas(), antes, 'todo queda como antes de subirla'); assert.deepEqual(vivos(), []); assert.equal(s.run('DB.firmas.length'), 0);
  await s.subir('e2', N(5), true); assert.ok(actas()[N(1)].firmada, 'y se puede volver a subir');
});

test('si se anula el acta única, las que cerró vuelven a pendientes; anular una de las cerradas no borra el archivo', async () => {
  const { s } = await conUnica(); await s.subir('e2', N(5), true); const [f] = vivos();
  const una = await s.anular(N(1), true); assert.match(una.dice, new RegExp(`Firmada con el acta N.º ${N(5)}: ese archivo no se borra`));
  let A = actas(); assert.equal(A[N(1)], undefined); assert.deepEqual(vivos(), [f]); assert.equal(A[N(2)].firmada.fileId, f); assert.equal(A[N(5)].firmada.fileId, f); assert.equal(s.run('DB.firmas.length'), 2);
  const u = await s.anular(N(5), true); assert.match(u.dice, new RegExp(`También se quitará el PDF firmado asociado. Esta acta vuelve a pendientes: ${N(2)}`));
  A = actas(); assert.equal(A[N(5)], undefined); assert.equal(A[N(2)].firmada, null); assert.equal(A[N(2)].numero, N(2)); assert.deepEqual(vivos(), []);
});

test('si se genera otra acta única antes de firmar la primera, la nueva también cierra la primera, y anular la primera no borra el archivo', async () => {
  const { s } = await conUnica(); await s.unica('e2'); // N6, con lo mismo que N5
  assert.deepEqual(actas()[N(6)].cubre, [5, 2, 1].map((n) => actas()[N(n)].id));
  const q = await s.subir('e2', N(6), true); assert.equal(q.boton, 'Guardar y cerrar 3 actas de entrega'); const [f] = vivos(); let A = actas();
  for (const n of [1, 2, 5]) assert.deepEqual([A[N(n)].firmada.fileId, A[N(n)].firmada.nota], [f, 'Firmada con el acta N.º ' + N(6)]);
  const una = await s.anular(N(5), true); assert.match(una.dice, /ese archivo no se borra/); A = actas(); assert.deepEqual(vivos(), [f]); assert.ok(A[N(1)].firmada && A[N(2)].firmada && A[N(6)].firmada);
  await s.quitarDe('e2', 'm2', true); A = actas(); assert.deepEqual([1, 2, 6].map((n) => A[N(n)].firmada), [null, null, null]); assert.deepEqual(vivos(), []);
});

test('un acta cubierta que se firmó por aparte conserva su archivo: el acta única no la vuelve a cerrar ni la reabre', async () => {
  const { s } = await conUnica(); assert.equal(await s.subir('e2', N(1)), null); const [suyo] = vivos(), suya = actas()[N(1)].firmada;
  const q = await s.subir('e2', N(5), true); assert.match(q.dice, new RegExp(`esta acta de entrega queda Firmada con el mismo archivo: ${N(2)}`)); assert.equal(q.boton, 'Guardar y cerrar 1 acta de entrega');
  assert.deepEqual(actas()[N(1)].firmada, suya); assert.equal(vivos().length, 2);
  await s.quitarDe('e2', 'm1', true); const A = actas(); assert.deepEqual(A[N(1)].firmada, suya); assert.equal(A[N(2)].firmada, null); assert.equal(A[N(5)].firmada, null); assert.deepEqual(vivos(), [suyo]);
});

test('«Cambiar PDF» de un solo elemento, y quitarlo después, no toca el archivo del acta única', async () => {
  const { s } = await conUnica(); await s.subir('e2', N(5), true); const [f] = vivos(), antes = actas();
  s.run("ACT.pickFirma('gh-e2','m1:equipo')"); await s.run('onPdf')(archivo('otra.pdf', PDF)); await s.guardar(); assert.equal(vivos().length, 2); assert.deepEqual(actas(), antes);
  const q = await s.quitarDe('e2', 'm1', true); assert.match(q.dice, /¿Quitar el acta firmada otra\.pdf de este elemento\?/); assert.deepEqual(vivos(), [f]); assert.deepEqual(actas(), antes);
});

// Lo que dice el PDF entre los elementos y las observaciones.
const REUNE = 'ACTAS DE ENTREGA QUE REÚNE', entre = (T) => { const L = T.map((x) => x.t), i = L.indexOf(REUNE); return i < 0 ? null : L.slice(i + 1, L.indexOf('OBSERVACIONES')); };
test('el PDF lista las actas que reúne, con su número y su fecha, y dice lo mismo después de firmada; un acta de siempre no trae nada de esto', async () => {
  const { s } = await conUnica(), hoy = new Date().toLocaleDateString('en-GB', { timeZone: 'America/Bogota' }), dos = ['Con la firma de esta acta quedan firmadas también estas:', `${N(1)} · ${hoy}`, `${N(2)} · ${hoy}`];
  s.run("DB.actas.forEach(a=>{a.fecha=today()})"); s.run(`ACT.actaUnica('gh-e2')`); assert.match(texto(s.el('#auLo').innerHTML), /El PDF también las lista\./); s.run('ACT.closeModal()');
  const T = s.hoja(N(5)), L = T.map((x) => x.t); assert.deepEqual(entre(T), dos); assert.ok(L.indexOf('ELEMENTOS ENTREGADOS') < L.indexOf(REUNE)); assert.ok(!L.some((x) => x.includes(N(3))), 'la que sigue pendiente no sale');
  await s.subir('e2', N(5), true); assert.deepEqual(entre(s.hoja(N(5))), dos, 'firmada, la hoja es la misma');
  await s.anular(N(1), true); assert.deepEqual(entre(s.hoja(N(5))), ['Con la firma de esta acta queda firmada también esta:', `${N(2)} · ${hoy}`]);
  for (const n of [N(2), N(4)]) assert.equal(entre(s.hoja(n)), null); assert.deepEqual(['entrega', 'devolucion', 'cambio', 'baja'].map((t) => s.run(`INV_UNICA.hasta(null,{tipo:'${t}'})`)), [222, 222, 222, 222], 'lo demás de su hoja sigue en su lugar');
});

test('con un puesto completo (cinco elementos y cinco actas) sale en una hoja; con más, las firmas van con su texto; con muchas actas no se pierde ninguna ni se sale de la hoja', async () => {
  const { s } = await conUnica(), con = (n) => { s.run(`var u=DB.actas.find(a=>a.numero==='${N(5)}'),b=u.items[0];DB.actas=DB.actas.filter(a=>!/^z/.test(a.id));u.items=[];u.cubre=[];for(let i=0;i<${n};i++){const x={...b,key:'z'+i,desc:i?b.desc:'LENOVO THINKCENTRE M720 · Core i5 · 8 GB · 256 GB'};u.items.push(x);DB.actas.push({id:'z'+i,tipo:'entrega',numero:'ACT-2025-'+String(i+1).padStart(4,'0'),fecha:'2025-12-30',items:[x],firmada:null});u.cubre.push('z'+i)}`); return s.hoja(N(5)); };
  const uno = con(5); assert.ok(uno.every((x) => x.pag === 1), 'una sola hoja'); assert.equal(uno.filter((x) => /^ACT-2025-/.test(x.t)).length, 5);
  for (const n of [1, 6, 7, 8, 9, 12, 20, 90]) {
    const T = con(n), num = T.filter((x) => /^ACT-2025-/.test(x.t)), dice = T.find((x) => x.t.startsWith('El agente')), firmas = T.filter((x) => x.t.startsWith('Nombre: '));
    assert.deepEqual(num.map((x) => x.t.slice(0, 13)), [...Array(n).keys()].map((k) => 'ACT-2025-' + String(k + 1).padStart(4, '0')), n + ': todas, en orden'); assert.equal(new Set(num.map((x) => [x.pag, x.x, x.y].join())).size, n, n + ': ninguna encima de otra');
    assert.ok(firmas.length === 2 && firmas.every((x) => x.pag === dice.pag && x.y > dice.fin + 18), n + ': las firmas, en la hoja de su texto y con espacio para firmar'); assert.ok(T.every((x) => x.y === 272 || x.fin < 268), n + ': nada encima del pie ni por fuera de la hoja');
  }
});

test('las actas de siempre siguen igual: no preguntan, no cierran otras y se quitan de a un elemento', async () => {
  const s = await abrir(); await s.entregar('e2', 'm1', 'm2'); await s.entregar('e2', 'm3');
  assert.equal(await s.subir('e2', N(1)), null); let A = actas(); assert.ok(A[N(1)].firmada); assert.equal(A[N(1)].firmada.nota, undefined); assert.equal(A[N(2)].firmada, null);
  const q = await s.quitarDe('e2', 'm1', true); assert.match(q.dice, /¿Quitar el acta firmada firmada\.pdf de este elemento\?/); assert.equal(s.run('DB.firmas.length'), 1); assert.ok(actas()[N(1)].firmada);
  await s.quitarDe('e2', 'm2', true); A = actas(); assert.equal(A[N(1)].firmada, null); assert.deepEqual(vivos(), []);
});

test('lo generado sale del generador y el archivo se carga antes de la app, que lo usa al pintar', () => {
  for (const [f, L] of [['inventario-app.js', G.UNICA_APP], ['inventario-gh.js', G.UNICA_GH]]) { const js = lee(f); for (const [antes, despues] of L) { assert.equal(js.split(despues).length - 1, 1, despues.slice(0, 80)); if (!despues.includes(antes)) assert.ok(!js.includes(antes), antes.slice(0, 80)); } }
  assert.ok(lee('inventario.css').includes(G.CSS_UNICA.trim())); assert.match(lee('inventario-api.js'), /'inventario-acta-unica\.js', 'inventario-app\.js'/);
  assert.ok(!/\son[a-z]+=["'`]/.test(lee('inventario-acta-unica.js')), 'sin manejadores en línea (CSP)');
});
