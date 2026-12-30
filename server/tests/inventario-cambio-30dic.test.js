// inventario-cambio-30dic.test.js — pedido del usuario (30/12/2026): «Cambiar» un elemento en un solo paso. La persona devuelve uno y recibe otro de la misma categoría, con el motivo, y sale UNA acta solo de
// ese cambio. Si algo falla, no se guarda nada a medias; las actas de antes no cambian. Los archivos que se sirven, con una pantalla simulada (inventario-pantalla.js), contra las rutas de verdad.
// Personas y elementos INVENTADOS.
'use strict';
const { test, before, after, beforeEach, afterEach } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const bcrypt = require('bcryptjs');
const { request, app, db, tokenFor, MASTER_PASSWORD } = require('./helpers');
const { PUB, espera, abrir: pantalla, archivo } = require('./inventario-pantalla.js');
const E = require('../inv-estado');
const G = require('../../scripts/gestion-humana/generar-inventario.js');
const { jsPDF } = require('../../public/js/vendor/jspdf-4.2.1.umd.min.js');

const lee = (f) => fs.readFileSync(path.join(PUB, f), 'utf8').replace(/\r\n/g, '\n');
const Y = new Date().getFullYear(), N = (n) => `ACT-${Y}-${String(n).padStart(4, '0')}`, ANA = 'gh-e1', BETO = 'gh-e2', CARO = 'gh-e3';
const texto = (h) => h.replace(/<option[^>]*>/g, ' | ').replace(/<[^>]*>/g, ' ').replace(/&quot;/g, '"').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();
const GENTE = [['e1', 'Ana Inventada', 'Activo'], ['e2', 'Beto Inventado', 'Activo'], ['e3', 'Caro Inventada', 'Retirado']].map(([id, nombre, estado], i) => ({ id, nombre, numId: '90000' + (i + 1), estado, centro: 'Infondo', sede: 'Jerico' }));
const de = (g) => ({ estado: 'Asignado', agenteId: 'gh-' + g.id, persona: g.nombre, identificacion: g.numId, operacion: g.centro, fechaasig: Y + '-01-02T08:00' });
const mon = (id, codigom, mas) => ({ id, codigom, propiedad: 'InConexion', marcam: 'MARCA', serialm: 'SN-' + codigom, ...mas });
const it = (id, codigo) => ({ key: id + ':equipo', elem: 'Monitor', codigo, desc: 'MARCA', serial: 'SN-' + codigo, eqCode: codigo, comp: 'equipo', dir: 'recibe' });
const acta = (n, items, firmada) => ({ id: 'v' + n, numero: N(n), tipo: 'entrega', fecha: Y + '-01-02', agenteId: ANA, nombre: GENTE[0].nombre, cedula: '900001', operacion: 'Infondo', sede: 'Jerico', entrega: 'Sistemas', obs: 'Ingreso', motivo: '', items, creada: Y + '-01-02T08:00', generada: true, firmada });
// Ana tiene dos monitores, con un acta de entrega firmada y otra por firmar. Hay tres monitores libres, uno en reparación y uno malo; un mouse libre. Caro ya no está en la empresa.
const DATOS = { agentes: GENTE.map((g) => ({ id: 'gh-' + g.id, ghId: g.id, nombre: g.nombre, cedula: g.numId, operacion: g.centro, sede: g.sede, cargo: '', estado: g.estado })),
  monitor: [mon('a1', '30001', de(GENTE[0])), mon('a2', '30002', de(GENTE[0])), mon('c1', '30003', de(GENTE[2])), mon('l2', '30100', { estado: 'Libre' }), mon('l1', '30011', { estado: 'Libre' }), mon('l3', '30012', { estado: 'Libre' }), mon('r1', '30013', { estado: 'En reparación' }), mon('b1', '30014', { estado: 'Malo' })],
  mouse: [{ id: 'q1', codigomouse: '46001', propiedad: 'InConexion', marcamouse: 'MARCA', estado: 'Libre' }],
  actas: [acta(2, [it('a2', '30002')], null), acta(1, [it('a1', '30001')], { fileId: 'f1', fileName: 'firmada.pdf', size: 300, fecha: Y + '-01-03T08:00' })],
  firmas: [{ id: 'k1', agenteId: ANA, itemKey: 'a1:equipo', fileId: 'f1', fileName: 'firmada.pdf', size: 300, fecha: Y + '-01-03T08:00', actaId: 'v1' }] };
const hay = () => Object.fromEntries(Object.entries(E.leerTodo(db)).map(([k, v]) => [k, JSON.parse(v.valor)])), monitores = () => Object.fromEntries(hay().monitor.map((m) => [m.id, m]));
const quien = () => Object.fromEntries(Object.entries(monitores()).map(([k, m]) => [k, m.persona || m.estado]));
const ASI = { a1: 'Ana Inventada', a2: 'Ana Inventada', c1: 'Caro Inventada', l1: 'Libre', l2: 'Libre', l3: 'Libre', r1: 'En reparación', b1: 'Malo' };
const foto = () => JSON.stringify(db.prepare('SELECT seccion, valor, version FROM inv_estado ORDER BY seccion').all());
const vivos = () => db.prepare('SELECT COUNT(*) n FROM inv_archivos WHERE borradoAt IS NULL').get().n, PDF = Buffer.concat([Buffer.from('%PDF-1.4\n'), Buffer.alloc(300, 32), Buffer.from('\n%%EOF')]);
const tk = {}, abiertos = [];
after(() => { delete process.env.ACTAS_S3_BUCKET; delete app.locals.invS3Cliente; });
before(async () => {
  process.env.ACTAS_S3_BUCKET = 'prueba'; app.locals.invS3Cliente = { send: async () => ({}) };
  tk.uno = await tokenFor('admin', MASTER_PASSWORD);
  db.prepare("INSERT INTO users (nombre, user, rol, active, password_hash, perms, createdAt, debe_cambiar_password) VALUES ('Persona dos','cambio_dos','SISTEMAS',1,?,'{}',?,0)").run(bcrypt.hashSync('Clave#2026x', 4), new Date().toISOString()); tk.dos = await tokenFor('cambio_dos', 'Clave#2026x');
});
afterEach(async () => { for (const s of abiertos.splice(0)) { s.red.falla = null; await s.guardar(); } });
async function datos() {
  for (const t of E.TABLAS) db.exec('DELETE FROM ' + t);
  db.prepare("INSERT OR REPLACE INTO gh_estado (clave, valor, version, actualizadoPor, actualizadoAt) VALUES ('inconexion_gh_empleados_v1', ?, 1, 'x', ?)").run(JSON.stringify(GENTE), new Date().toISOString());
  await request(app).put('/api/inv/estado').set('Authorization', 'Bearer ' + tk.uno).send({ copia: true, cambios: Object.fromEntries(Object.entries(DATOS).map(([k, v]) => [k, { valor: JSON.stringify(v), version: 0 }])) }).expect(200);
}
beforeEach(datos);

// Abre el Inventario con esa cuenta, como el navegador. `red.falla`: lo que contesta el servidor (o el error de no tener red) a lo que se manda a guardar.
async function abrir(token = tk.uno) {
  const red = { falla: null, puts: [] }, avisos = [], oye = {}, eligio = []; let p = null;
  const api = async (m, ruta, cuerpo) => { if (m === 'PUT') { if (red.falla) throw red.falla; red.puts.push(Object.keys(cuerpo.cambios || {}).sort()); } const r = await request(app)[m.toLowerCase()]('/api' + ruta).set('Authorization', 'Bearer ' + token).send(cuerpo); if (r.status >= 400) throw Object.assign(new Error(r.body.error), { status: r.status, data: r.body }); return r.body; };
  // Lo que guardó otra persona llega como en el navegador: con el evento que ya oye la app.
  const w = { localStorage: { getItem: () => null, setItem() {} }, addEventListener() {}, dispatchEvent: (e) => oye.storage(e), modal: () => {}, parent: { apiRequest: api }, INV_RANGOS: require('../../public/gestion-humana/inventario-rangos.js') };
  const aviso = { style: {}, setAttribute() {}, set textContent(t) { if (t) avisos.push(t); } };
  vm.runInNewContext(lee('inventario-api.js'), { window: w, console, setTimeout, clearTimeout, Blob, FileReader: class { readAsDataURL(b) { b.arrayBuffer().then((x) => { this.result = 'data:;base64,' + Buffer.from(x).toString('base64'); this.onload(); }); } }, StorageEvent: class { constructor(t, o) { Object.assign(this, o); } }, location: { search: '' }, document: { getElementById: (id) => (p && id !== 'inv-aviso' ? p.el('#' + id) : aviso), querySelector: () => aviso, createElement: () => ({}), body: { appendChild() {} } } });
  for (let i = 0; i < 4000 && !w.SINCO_INV; i++) await new Promise((r) => setTimeout(r, 5));
  p = pantalla({}, null, null, (ctx) => { ctx.INV_STORE = w.INV_STORE; ctx.SINCO_INV = w.SINCO_INV; ctx.addEventListener = (t, f) => { oye[t] = f; }; ctx.document.querySelectorAll = (sel) => (sel === '.entSel' ? eligio : []); });
  p.poner('#sopTipo'); w.INV_COD = p.run('INV_COD'); p.run('var pdfReal=pdfActa,pdf=[];pdfActa=(a)=>{if(!INV_COD.sinNumero(a))pdf.push(a.numero)};download=()=>{}');
  const s = { ...p, red, avisos: p.avisos, choques: avisos, guardar: () => w.INV_STORE.guardarAhora(), pie: () => texto(p.el('#mfoot').innerHTML), cuerpo: () => texto(p.el('#mbody').innerHTML), titulo: () => p.el('#mtitle').textContent, abierta: () => !p.el('#modal').classList.contains('hide'), pdf: () => [...p.run('pdf')],
    // Pulsa un botón que esté de verdad en lo que se ve: `donde` es la ventana o una lista.
    pulsar: (html, accion) => { const m = new RegExp(`data-act="${accion}"(?: data-a="([^"]*)")?`).exec(html); assert.ok(m, 'no está el botón ' + accion); return p.run(`ACT.${accion}(${(m[1] === undefined ? [] : m[1].split('|')).map((x) => JSON.stringify(x)).join(',')})`); },
    llenar: (entra, motivo, pasa) => { p.el('#cbN').value = entra ? 'monitor|' + entra : ''; p.el('#cbM').value = motivo; p.el('input[name=dest]:checked').value = pasa || 'Libre'; },
    entregar: (ids) => eligio.splice(0, eligio.length, ...ids.map((id) => ({ value: 'monitor|' + id }))), ventana: (sale) => p.run(`ACT.openCambio('${ANA}','monitor','${sale}')`), cambiar: async (sale, entra, motivo = 'Se dañó', pasa) => { s.ventana(sale); s.llenar(entra, motivo, pasa); await s.pulsar(p.el('#mfoot').innerHTML, 'doCambio'); },
    hoja: (n) => { const T = []; p.run('window').jspdf = { jsPDF: function (o) { const d = new jsPDF(o), poner = d.text; d.text = (t, ...z) => { T.push([].concat(t).join(' ')); return poner.call(d, t, ...z); }; T.hojas = () => d.getNumberOfPages(); return d; } }; p.run(`pdfReal(DB.actas.find(a=>a.numero==='${n}'))`); return T; } };
  s.run('save()'); await s.guardar(); red.puts.length = 0; // la primera vez también guarda sus listas: que no se mezcle con el cambio
  abiertos.push(s); return s;
}

test('el botón está en cada elemento que tiene la persona, en su ficha y en «Asignados»; a quien ya no está en la empresa solo se le recibe', async () => {
  const s = await abrir(); s.run(`ACT.openAgente('${ANA}')`); const h = s.el('#mbody').innerHTML;
  assert.deepEqual([...h.matchAll(/data-act="openCambio" data-a="([^"]*)" aria-label="([^"]*)"/g)].map((m) => [m[1], m[2]]), [[ANA + '|monitor|a1', 'Cambiar Monitor 30001'], [ANA + '|monitor|a2', 'Cambiar Monitor 30002']]); assert.doesNotMatch(h, /🔒 Entregado/);
  assert.match(s.cuerpo(), /Si le va a cambiar algo que ya tiene por otro del mismo tipo, dele 🔁 Cambiar : devuelve uno, recibe el otro y sale una sola acta\. Si solo lo devuelve, dele 📥 Recibir en Asignados \. Ir a Asignados/); assert.doesNotMatch(s.cuerpo(), /vuelva a este agente/);
  s.run(`ACT.openAgente('${CARO}')`); assert.doesNotMatch(s.el('#mbody').innerHTML, /openCambio/); assert.match(s.cuerpo(), /30003 .*🔒 Entregado/);
  s.run(`ACT.openAgente('${BETO}')`); assert.doesNotMatch(s.cuerpo(), /🔁/, 'sin elementos, ni botón ni nota');
  const celda = (id) => texto(s.run(`cell('monitor','_asig','',find('monitor','${id}'))`)); assert.equal(celda('a1'), '📥 Recibir 🔁 Cambiar Estado'); assert.equal(celda('l1'), 'Estado');
  assert.equal(texto(s.run("cell('monitor','_asig','',{id:'x',estado:'Asignado',persona:'Alguien'})")), '📥 Recibir Estado', 'sin ficha en Agentes no hay a quién hacerle el acta');
  s.run(`ACT.verHistAg('${ANA}')`); assert.match(s.cuerpo(), /Para cambiar un elemento por otro del mismo tipo, use 🔁 Cambiar en Agentes o en Asignados \./);
});

test('la ventana dice qué devuelve y solo ofrece los libres de la misma categoría, por código', async () => {
  const s = await abrir(); s.ventana('a1'); assert.equal(s.titulo(), 'Cambiar monitor 30001 · Ana Inventada');
  assert.match(s.cuerpo(), /El agente devuelve Monitor 30001 \(MARCA\) y recibe otro\. Se genera un acta solo de este cambio\. Elemento que recibe a cambio \| Seleccione… \| 30011 · MARCA \| 30012 · MARCA \| 30100 · MARCA Motivo del cambio ¿A dónde pasa el elemento que devuelve\?/);
  assert.match(s.pie(), /^← Volver Descargar el acta al guardar Cambiar y generar acta$/); for (const id of ['cbN', 'cbM']) assert.match(s.el('#mbody').innerHTML, new RegExp(`<label for="${id}">.*id="${id}"`, 's'));
  // Sin libres de ese tipo no hay qué guardar.
  s.run("DB.monitor.filter(isLibre).forEach(m=>{m.estado='Malo'})"); s.ventana('a1'); assert.match(s.cuerpo(), /No hay elementos libres de esta categoría\. Regístrelos en “Registrar ingreso”\./); assert.equal(s.pie(), '← Volver');
});

test('en un solo paso: sale una sola acta con el que devuelve, el que recibe y el motivo, en un solo guardado, y lo demás no cambia', async () => {
  const s = await abrir(), antes = hay(); await s.cambiar('a1', 'l1', 'Pantalla rota');
  assert.deepEqual(quien(), { ...ASI, a1: 'Libre', l1: 'Ana Inventada' }); const D = hay(), [a, ...viejas] = D.actas, m = monitores();
  assert.deepEqual([a.numero, a.tipo, a.nombre, a.motivo, a.obs, a.generada, a.firmada], [N(3), 'cambio', 'Ana Inventada', 'Pantalla rota', 'Motivo del cambio: Pantalla rota', true, null]);
  assert.deepEqual(a.items.map((i) => [i.dir, i.elem, i.codigo, i.serial]), [['devuelve', 'Monitor', '30001', 'SN-30001'], ['recibe', 'Monitor', '30011', 'SN-30011']]);
  assert.deepEqual([m.a1.agenteId, m.a1.motivo, m.l1.agenteId, m.l1.identificacion, m.l1.operacion], [undefined, 'Pantalla rota', ANA, '900001', 'Infondo']);
  // Un solo guardado, con todo; y ni las actas de antes (la firmada y la pendiente), ni sus firmas, ni los demás elementos cambian.
  assert.deepEqual(s.red.puts, [['actas', 'asig', 'log', 'monitor']]); assert.deepEqual([viejas, D.firmas, D.mouse, D.agentes], [antes.actas, antes.firmas, antes.mouse, antes.agentes]); for (const id of ['a2', 'c1', 'l2', 'l3', 'r1', 'b1']) assert.deepEqual(m[id], antes.monitor.find((x) => x.id === id));
  assert.deepEqual(D.log.slice(0, D.log.length - (antes.log || []).length).map((l) => [l.accion, l.codigo, l.detalle]), [['Asignación a agente', '30011', 'Ana Inventada · CC 900001 · Cambio de equipo: reemplaza 30001 · Pantalla rota'], ['Devolución de equipo', '30001', 'Ana Inventada · CC 900001 · Cambio por 30011 · Pantalla rota']]);
  // La hoja que se firma dice las tres cosas. Después queda abierta la ficha, con el nuevo.
  assert.deepEqual(s.pdf(), [N(3)]); const T = s.hoja(N(3)), i = (t) => { const k = T.indexOf(t); assert.ok(k >= 0, t); return k; }; assert.equal(T.hojas(), 1);
  assert.ok(i('ACTA DE CAMBIO DE EQUIPO') < i('ELEMENTOS QUE DEVUELVE') && i('ELEMENTOS QUE DEVUELVE') < i('30001') && i('30001') < i('ELEMENTOS QUE RECIBE') && i('ELEMENTOS QUE RECIBE') < i('30011') && i('30011') < i('Motivo del cambio: Pantalla rota')); assert.ok(!T.includes('30002'));
  assert.equal(s.titulo(), 'Agente · Ana Inventada'); assert.match(s.cuerpo(), /30011 .*🔁 Cambiar/); assert.equal(s.avisos.at(-1), `Cambio registrado: 30001 → 30011. Acta ${N(3)} generada.`);
});

test('el que devuelve queda donde se diga, y sigue saliendo una sola acta', async () => {
  const s = await abrir(); await s.cambiar('a1', 'l1', 'No enciende', 'En reparación'); await s.cambiar('a2', 'l2', 'Partido', 'Malo');
  assert.deepEqual(quien(), { ...ASI, a1: 'En reparación', a2: 'Malo', l1: 'Ana Inventada', l2: 'Ana Inventada' }); assert.deepEqual(hay().actas.map((a) => [a.numero, a.tipo]), [[N(4), 'cambio'], [N(3), 'cambio'], [N(2), 'entrega'], [N(1), 'entrega']]);
  // El que recibió también se puede cambiar; el que quedó en reparación ya no se ofrece.
  s.ventana('l1'); assert.match(s.cuerpo(), /Seleccione… \| 30012 · MARCA Motivo/);
});

test('el motivo queda en el acta tal como se escribió, también si empieza por «Cambio por…»', async () => {
  const s = await abrir(), motivo = 'Cambio por daño · urgente'; await s.cambiar('a1', 'l1', motivo); let [a] = hay().actas; assert.deepEqual([a.motivo, a.obs, monitores().a1.motivo], [motivo, 'Motivo del cambio: ' + motivo, motivo]);
  // Lo mismo al recibir y al entregar, con las ventanas de siempre.
  s.run(`ACT.openRecibo('${ANA}','monitor','a2')`); s.el('#rcM').value = 'Cambio por daño'; s.el('#rcPdf').files = []; await s.pulsar(s.el('#mfoot').innerHTML, 'doRecibo'); [a] = hay().actas; assert.deepEqual([a.tipo, a.motivo, a.obs], ['devolucion', 'Cambio por daño', 'Cambio por daño']);
  s.run(`ACT.openAgente('${BETO}')`); s.entregar(['l3']); s.el('#entObs').value = 'Cambio por el del puesto 3'; await s.pulsar(s.el('#mfoot').innerHTML, 'doEntrega'); [a] = hay().actas; assert.deepEqual([a.tipo, a.motivo, a.obs], ['entrega', 'Cambio por el del puesto 3', 'Cambio por el del puesto 3']);
});

test('el elemento que recibe y el motivo son obligatorios', async () => {
  const s = await abrir(), f = foto(); for (const [entra, motivo, dice] of [['', 'Se dañó', 'Seleccione el elemento que recibe a cambio.'], ['l1', '   ', 'Escriba el motivo del cambio.']]) { await s.cambiar('a1', entra, motivo); assert.equal(s.avisos.at(-1), dice); assert.ok(s.abierta()); }
  await s.guardar(); assert.equal(foto(), f); assert.deepEqual(s.pdf(), []);
});

test('si otra persona ya entregó el que iba a recibir, o ya recibió el que iba a devolver, no se guarda nada del cambio', async () => {
  for (const [que, hace] of [['el que iba a recibir', `(()=>{const r=find('monitor','l1');setAgent('monitor',r,findAg('${BETO}'),nowLocal(),'Puesto 3');save()})()`], ['el que iba a devolver', "(()=>{const r=find('monitor','a1');setAgent('monitor',r,null,'','Lo devolvió');save()})()"]]) {
    const s = await abrir(), otra = await abrir(tk.dos); s.ventana('a1'); otra.run(hace); await otra.guardar(); const f = foto(), n = hay().actas.length;
    s.llenar('l1', 'Se dañó'); await s.pulsar(s.el('#mfoot').innerHTML, 'doCambio'); await s.guardar();
    assert.equal(foto(), f, que + ': queda lo de la otra persona, completo'); assert.equal(hay().actas.length, n); assert.deepEqual(s.pdf(), [], 'no sale un acta de algo que no se hizo'); assert.match(s.choques.at(-1), /Otra persona de Sistemas cambió lo mismo que tú y guardó primero\. Tu último cambio no se guardó/);
    assert.equal(s.run('JSON.stringify(DB.monitor)'), JSON.stringify(hay().monitor), 'la pantalla muestra lo que hay'); await datos();
  }
});

test('si la otra persona cambió otra cosa, quedan las dos: el cambio completo y lo de ella', async () => {
  const s = await abrir(), otra = await abrir(tk.dos); s.ventana('a1'); otra.run(`(()=>{setAgent('monitor',find('monitor','l3'),findAg('${BETO}'),nowLocal(),'Puesto 3');save()})()`); await otra.guardar();
  s.llenar('l1', 'Se dañó'); await s.pulsar(s.el('#mfoot').innerHTML, 'doCambio'); assert.deepEqual(quien(), { ...ASI, a1: 'Libre', l1: 'Ana Inventada', l3: 'Beto Inventado' });
  assert.deepEqual(hay().actas.map((a) => [a.numero, a.tipo, a.nombre]).slice(0, 2).sort(), [[N(3), 'entrega', 'Beto Inventado'], [N(4), 'cambio', 'Ana Inventada']]); assert.deepEqual(s.pdf(), [N(4)]);
});

test('sin red, o si el servidor falla, no queda nada a medias; cuando vuelve se guarda completo y una sola vez', async () => {
  for (const falla of [new Error('sin red'), Object.assign(new Error('Error interno'), { status: 500, data: {} })]) {
    const s = await abrir(), f = foto(); s.red.falla = falla; await s.cambiar('a1', 'l1'); assert.equal(foto(), f, 'en el servidor no cambió nada'); assert.deepEqual(s.pdf(), []); assert.match(s.avisos.at(-1), /No hay conexión con SinCo\. El movimiento se guarda cuando vuelva/);
    s.red.falla = null; await s.guardar(); assert.deepEqual(s.red.puts, [['actas', 'asig', 'log', 'monitor']]); assert.deepEqual(quien(), { ...ASI, a1: 'Libre', l1: 'Ana Inventada' }); assert.deepEqual(hay().actas.map((a) => a.tipo), ['cambio', 'entrega', 'entrega']); await datos();
  }
});

test('si algo cambió con la ventana abierta, avisa y no toca nada; con doble clic sale un solo cambio', async () => {
  const s = await abrir(), igual = async (js, dice) => { const antes = s.run('JSON.stringify(DB)'), n = s.run('DB.actas.length'); s.ventana('a1'); s.llenar('l1', 'Se dañó'); s.run(js); const f = s.run('JSON.stringify(DB)'); await s.pulsar(s.el('#mfoot').innerHTML, 'doCambio'); assert.equal(s.avisos.at(-1), dice + ' No se guardó nada.'); assert.equal(s.run('JSON.stringify(DB)'), f); assert.equal(s.run('DB.actas.length+ACTQ.length'), n); s.run(`DB=${antes}`); };
  await igual("find('monitor','l1').estado='Malo'", 'El elemento que recibe ya no está libre: elija otro.'); await igual("DB.monitor=DB.monitor.filter(m=>m.id!=='l1')", 'El elemento que recibe ya no está libre: elija otro.');
  await igual(`find('monitor','a1').agenteId='${BETO}'`, 'Esta persona ya no tiene ese elemento.'); await igual("DB.monitor=DB.monitor.filter(m=>m.id!=='a1')", 'Esta persona ya no tiene ese elemento.');
  // Tampoco se abre la ventana de algo que ya no se puede cambiar.
  s.run('closeModal()'); for (const [g, id, dice] of [[CARO, 'c1', 'Esta persona no está activa en Gestión Humana: solo puede devolver lo que tiene.'], [BETO, 'a1', 'Esta persona ya no tiene ese elemento.'], [ANA, 'noexiste', 'Esta persona ya no tiene ese elemento.']]) { s.run(`ACT.openCambio('${g}','monitor','${id}')`); assert.equal(s.avisos.at(-1), dice); assert.ok(!s.abierta()); }
  s.ventana('a1'); s.llenar('l1', 'Se dañó'); const pie = s.el('#mfoot').innerHTML; await Promise.all([s.pulsar(pie, 'doCambio'), s.pulsar(pie, 'doCambio')]); await s.guardar();
  assert.deepEqual(quien(), { ...ASI, a1: 'Libre', l1: 'Ana Inventada' }); assert.equal(hay().actas.length, 3); assert.deepEqual(s.pdf(), [N(3)]);
});

test('el acta de cambio se firma como las demás; si se quita la firma, vuelve a pendientes', async () => {
  const s = await abrir(), antes = hay(); await s.cambiar('a1', 'l1'); const id = hay().actas[0].id, firma = () => s.run(`firmaDe('${ANA}','l1:equipo')`), otras = () => { const D = hay(); return [D.actas.slice(1), D.firmas.filter((f) => f.id === 'k1')]; };
  s.run(`ACT.pickFirma('${ANA}','','${id}')`); await s.run('onPdf')(archivo('firmada.pdf', PDF)); await s.guardar(); let D = hay(); assert.equal(D.actas[0].firmada.fileName, 'firmada.pdf'); assert.equal(vivos(), 1);
  // La firma es del que recibe: si el que devolvió vuelve a la persona, no sale firmado con un acta que era de devolverlo.
  assert.deepEqual(D.firmas.filter((f) => f.actaId === id).map((f) => [f.agenteId, f.itemKey]), [[ANA, 'l1:equipo']]); assert.deepEqual(otras(), [antes.actas, antes.firmas]);
  const q = s.run(`ACT.delFirma('${firma().id}')`); await espera(); assert.match(texto(s.el('#abody').innerHTML), /¿Quitar el acta firmada firmada\.pdf de este elemento\?/); s.el('#ayes').onclick(); await q; await s.guardar();
  D = hay(); assert.deepEqual([D.actas[0].id, D.actas[0].firmada, firma(), vivos()], [id, null, undefined, 0]); assert.deepEqual(otras(), [antes.actas, antes.firmas]);
});

test('sin la casilla «Descargar el acta al guardar» el acta queda por firmar; desde «Asignados» se vuelve a la lista', async () => {
  const s = await abrir(); s.run('INV_COD.elegirDescarga(false)'); await espera(); await s.pulsar(s.run("cell('monitor','_asig','',find('monitor','a2'))"), 'openCambio'); assert.equal(s.titulo(), 'Cambiar monitor 30002 · Ana Inventada'); assert.match(s.pie(), /^Cancelar /);
  s.llenar('l3', 'Cambio de puesto'); await s.pulsar(s.el('#mfoot').innerHTML, 'doCambio'); assert.ok(!s.abierta(), 'queda en la lista, sin la ficha encima'); assert.deepEqual(s.pdf(), []);
  assert.equal(s.avisos.at(-1), `Cambio registrado: 30002 → 30012. Acta ${N(3)} creada, sin descargar: queda en «Actas pendientes».`); const [a] = hay().actas; assert.deepEqual([a.numero, a.tipo, a.generada, a.firmada], [N(3), 'cambio', true, null]);
  s.run(`ACT.openAgente('${ANA}')`); await s.pulsar(s.el('#mbody').innerHTML, 'openCambio'); assert.match(s.pie(), /^← Volver /, 'desde la ficha, se vuelve a la ficha');
});

test('el generador: cada cambio está una sola vez en lo que se sirve; si Edwin manda otro HTML, vuelven solos', () => {
  for (const [f, L] of [['inventario-app.js', G.CAMBIO_APP], ['inventario-gh.js', G.CAMBIO_GH]]) {
    const hoy = lee(f); let antes = hoy;
    for (const [a, b] of L.slice().reverse()) { assert.equal(antes.split(b).length, 2, b.slice(0, 80)); antes = antes.replace(b, () => a); }
    assert.ok(G.conRevision(antes, L) === hoy, f);
  }
  assert.ok(lee('inventario.css').includes('\n' + G.CSS_CAMBIO.trim() + '\n'));
});
