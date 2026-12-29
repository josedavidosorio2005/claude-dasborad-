// inventario-acta-descarga-29dic.test.js — pedido de Sistemas (29/12/2026): la casilla «Descargar el acta al guardar» en las ventanas de entregar, recibir y cambiar. Sin marcarla, el acta
// se crea igual, con su número, y queda en «Actas pendientes». Cada cuenta conserva lo último que eligió. Aquí va todo junto: el arranque y los archivos que se sirven, con una pantalla
// simulada (inventario-pantalla.js), contra las rutas de verdad. Personas, elementos y PDF INVENTADOS; S3 falso.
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

const lee = (f) => fs.readFileSync(path.join(PUB, f), 'utf8').replace(/\r\n/g, '\n');
const Y = new Date().getFullYear(), N = (n) => `ACT-${Y}-${String(n).padStart(4, '0')}`;
const PDF = Buffer.concat([Buffer.from('%PDF-1.4\n'), Buffer.alloc(300, 32), Buffer.from('\n%%EOF')]);
const texto = (h) => h.replace(/<[^>]*>/g, ' ').replace(/&quot;/g, '"').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();
const tk = {}, abiertos = [], OTROS = ['GESTION_HUMANA', 'GERENCIA', 'AUX_ADMIN', 'SUPERVISOR', 'CALIDAD', 'REPORTES', 'ASESOR'];
const H = (t) => ({ Authorization: 'Bearer ' + t });
const crear = (user, rol) => { db.prepare("INSERT INTO users (nombre, user, rol, active, password_hash, perms, createdAt, debe_cambiar_password) VALUES (?,?,?,1,?,'{}',?,0)").run('Persona ' + user, user, rol, bcrypt.hashSync('Clave#2026x', 4), new Date().toISOString()); return tokenFor(user, 'Clave#2026x'); };
const elegir = (t, descargarActa) => request(app).put('/api/inv/preferencias').set(H(t)).send({ descargarActa });
const eleccion = async (t) => (await request(app).get('/api/inv/estado').set(H(t)).expect(200)).body.descargarActa;
const actas = () => JSON.parse(E.leerTodo(db).actas.valor);

const GENTE = [{ id: 'e1', nombre: 'Ana Inventada', numId: '900001', estado: 'Activo', centro: 'Infondo', sede: 'Jerico' }, { id: 'e2', nombre: 'Beto Inventado', numId: '900002', estado: 'Activo', centro: 'Infondo', sede: 'Jerico' }];
const de = (g) => ({ estado: 'Asignado', agenteId: 'gh-' + g.id, persona: g.nombre, identificacion: g.numId, fechaasig: Y + '-01-02T08:00' });
before(async () => {
  tk.admin = await tokenFor('admin', MASTER_PASSWORD);
  tk.uno = await crear('acta_uno', 'SISTEMAS'); tk.dos = await crear('acta_dos', 'SISTEMAS');
  for (const r of OTROS) tk[r] = await crear('acta_' + r.toLowerCase(), r);
  process.env.ACTAS_S3_BUCKET = 'prueba'; app.locals.invS3Cliente = { send: async () => ({}) };
});
after(() => { delete process.env.ACTAS_S3_BUCKET; delete app.locals.invS3Cliente; });
// Lo que quede por guardar se guarda antes de la prueba siguiente.
afterEach(async () => { for (const a of abiertos.splice(0)) await a.guardarAhora(); });
// Ana tiene seis monitores; Beto, nada; hay seis libres.
beforeEach(async () => {
  for (const t of E.TABLAS) db.exec('DELETE FROM ' + t);
  db.prepare("INSERT OR REPLACE INTO gh_estado (clave, valor, version, actualizadoPor, actualizadoAt) VALUES ('inconexion_gh_empleados_v1', ?, 1, 'x', ?)").run(JSON.stringify(GENTE), new Date().toISOString());
  const mon = (id, codigom, mas) => ({ id, codigom, propiedad: 'InConexion', marcam: 'MARCA', ...mas });
  const D = { agentes: GENTE.map((g) => ({ id: 'gh-' + g.id, ghId: g.id, nombre: g.nombre, cedula: g.numId, operacion: g.centro, sede: g.sede, estado: 'Activo' })),
    monitor: [...[1, 2, 3, 4, 5, 6].map((n) => mon('a' + n, '3000' + n, de(GENTE[0]))), ...[1, 2, 3, 4, 5, 6].map((n) => mon('l' + n, '3001' + n, { estado: 'Libre' }))] };
  await request(app).put('/api/inv/estado').set(H(tk.admin)).send({ copia: true, cambios: Object.fromEntries(Object.entries(D).map(([k, v]) => [k, { valor: JSON.stringify(v), version: 0 }])) }).expect(200);
});

// Abre el Inventario con esa cuenta, como el navegador: inventario-api.js lee del servidor y arma lo que usan los demás archivos. `falla`: la ruta que no contesta.
async function abrir(token, falla) {
  const pedidos = [], enCurso = new Set();
  const api = (...a) => { const p = pedir(...a), fin = () => enCurso.delete(p); enCurso.add(p); p.then(fin, fin); return p; };
  // Hasta que el servidor haya contestado todo lo que se le pidió, sin un tiempo fijo.
  const contestado = async () => { for (await espera(); enCurso.size; await espera()) await Promise.allSettled([...enCurso]); };
  const pedir = async (m, ruta, cuerpo) => {
    pedidos.push(m + ' ' + ruta.split('?')[0]);
    if (falla && ruta.includes(falla)) throw new Error('sin red');
    const r = await request(app)[m.toLowerCase()]('/api' + ruta).set(H(token)).send(cuerpo);
    if (r.status >= 400) throw Object.assign(new Error(r.body.error), { status: r.status, data: r.body });
    return r.body;
  };
  const w = { localStorage: { getItem: () => null, setItem() {} }, addEventListener() {}, dispatchEvent() {}, parent: { apiRequest: api }, INV_RANGOS: require('../../public/gestion-humana/inventario-rangos.js') };
  vm.runInNewContext(lee('inventario-api.js'), { window: w, console, setTimeout, clearTimeout, Blob, StorageEvent: class {}, location: { search: '' }, document: { getElementById: () => null, createElement: () => ({}), body: { appendChild() {} } },
    FileReader: class { readAsDataURL(b) { b.arrayBuffer().then((x) => { this.result = 'data:;base64,' + Buffer.from(x).toString('base64'); this.onload(); }); } } });
  for (let i = 0; i < 4000 && !w.SINCO_INV; i++) await new Promise((r) => setTimeout(r, 5));
  const oyentes = [], listas = {}, dijo = []; abiertos.push(w.INV_STORE);
  const p = pantalla({}, null, null, (ctx) => { ctx.INV_STORE = w.INV_STORE; ctx.SINCO_INV = w.SINCO_INV; ctx.document.addEventListener = (t, f) => { if (t === 'change') oyentes.push(f); }; ctx.document.querySelectorAll = (s) => listas[s] || []; });
  p.poner('#sopTipo'); w.INV_COD = p.run('INV_COD'); p.run('var pdf=[];pdfActa=(a)=>{if(!INV_COD.sinNumero(a))pdf.push(a.numero)}'); p.run('window').avisar = (t) => dijo.push(t);
  const ventana = () => { const h = p.el('#mfoot').innerHTML, m = /<label class="bajar"><input type="checkbox" id="bajarActa"( checked)?> Descargar el acta al guardar<\/label>(?=<button class="btn pri")/.exec(h); return m && { marcada: !!m[1] }; };
  return { ...p, pedidos, dijo, ventana, pdf: () => [...p.run('pdf')],
    // La persona pulsa la casilla.
    marcar: async (si) => { oyentes.forEach((f) => f({ target: { id: 'bajarActa', checked: si } })); await contestado(); },
    entregar: (g, ...ids) => { p.run(`ACT.openAgente('gh-${g}')`); const v = ventana(); listas['.entSel'] = ids.map((id) => ({ value: 'monitor|' + id })); p.el('#entObs').value = 'Puesto 12'; p.el('#entF').value = ''; return p.run(`ACT.doEntrega('gh-${g}')`).then(() => v); },
    recibir: async (id, firmada) => { p.run(`ACT.openRecibo('gh-e1','monitor','${id}')`); const v = ventana(); p.el('#rcM').value = 'Se dañó'; p.el('#rcPdf').files = firmada ? [firmada] : []; if (firmada) p.el('#rcPdf').onchange(); await p.run(`ACT.doRecibo('gh-e1','monitor','${id}')`); return v; },
    recibirTodo: async (ids, firmada) => { p.run("ACT.openReciboTodo('gh-e1')"); const v = ventana(); listas['.rtChk'] = ids.map((id) => ({ checked: true, dataset: { v: 'monitor|' + id } })); listas['.rtDest'] = ids.map((id) => ({ value: 'Libre', dataset: { v: 'monitor|' + id } })); p.el('#rtM').value = 'Retiro'; p.el('#rtPdf').files = firmada ? [firmada] : []; if (firmada) p.el('#rtPdf').onchange(); await p.run("ACT.doReciboTodo('gh-e1')"); return v; },
    cambiar: async (sale, entra) => { p.run(`ACT.openCambio('gh-e1','monitor','${sale}')`); const v = ventana(); p.el('#cbN').value = 'monitor|' + entra; p.el('#cbM').value = 'Se dañó'; await p.run(`ACT.doCambio('gh-e1','monitor','${sale}')`); return v; } };
}

test('la primera vez sale marcada y el acta se descarga, como siempre; sin marcarla, solo se guarda la entrega', async () => {
  const p = await abrir(tk.uno);
  assert.deepEqual(await p.entregar('e2', 'l1'), { marcada: true }); assert.deepEqual(p.pdf(), [N(1)]);
  assert.equal(p.dijo.at(-1), `Se entregaron 1 elemento(s) a Beto Inventado. Acta ${N(1)} generada: imprímala, hágala firmar y súbala en Actas.`, 'el mensaje de siempre');
  await p.marcar(false); assert.deepEqual(await p.entregar('e2', 'l2', 'l3'), { marcada: false }); assert.deepEqual(p.pdf(), [N(1)], 'no se descargó nada');
  assert.equal(p.dijo.at(-1), `Se entregaron 2 elemento(s) a Beto Inventado. Acta ${N(2)} creada, sin descargar: queda en «Actas pendientes».`);
  // El acta quedó en el servidor como la otra: con su número, sus elementos y por firmar.
  const [b, a] = actas(), forma = ({ id, numero, items, creada, generadaEn, ...x }) => x;
  assert.deepEqual([a.numero, b.numero, b.items.map((i) => i.codigo)], [N(1), N(2), ['30012', '30013']]); assert.deepEqual(forma(b), forma(a)); assert.deepEqual([b.generada, b.firmada, b.nombre], [true, null, 'Beto Inventado']);
  assert.deepEqual(JSON.parse(E.leerTodo(db).monitor.valor).filter((m) => m.persona === 'Beto Inventado').map((m) => m.id), ['l1', 'l2', 'l3'], 'los tres quedaron a su nombre');
  // Está en «Actas pendientes», con su botón «PDF»: se baja después, con el mismo número, y nada cambia.
  p.run("ACMODE='pend';go('actas')"); const fila = p.el('#acw').innerHTML.split('<tr data-ac=').find((f) => f.includes(N(2)));
  assert.match(texto(fila), /Por firmar .*PDF Subir firmada/); const antes = JSON.stringify(actas()); p.run(`ACT.${/data-act="(dlActa)" data-a="([^"]+)"/.exec(fila).slice(1).join("('")}')`); assert.deepEqual(p.pdf(), [N(1), N(2)]); assert.equal(JSON.stringify(actas()), antes);
  // La siguiente sigue la numeración.
  await p.marcar(true); await p.entregar('e2', 'l4'); assert.deepEqual(p.pdf(), [N(1), N(2), N(3)]);
});

test('cada cuenta conserva lo último que eligió, en cualquier computador; la otra no se entera', async () => {
  let p = await abrir(tk.uno); await p.marcar(false); assert.deepEqual([await eleccion(tk.uno), await eleccion(tk.dos), await eleccion(tk.admin)], [false, true, true]);
  // En la misma sesión, todas las ventanas abren igual.
  assert.deepEqual([await p.entregar('e2', 'l1'), await p.recibir('a1'), await p.cambiar('a2', 'l2'), await p.recibirTodo(['a3'])], Array(4).fill({ marcada: false })); assert.deepEqual(p.pdf(), []);
  // Vuelve a entrar (nada guardado en ese navegador), y entra otra persona.
  p = await abrir(tk.uno); assert.deepEqual(await p.entregar('e2', 'l3'), { marcada: false }); assert.deepEqual(p.pdf(), []);
  p = await abrir(tk.dos); assert.deepEqual(await p.entregar('e2', 'l4'), { marcada: true }); assert.equal(p.pdf().length, 1);
  // Varias pulsaciones seguidas: queda la última.
  p = await abrir(tk.uno); p.marcar(true); p.marcar(false); await p.marcar(true); assert.equal(await eleccion(tk.uno), true); assert.deepEqual(p.pedidos.filter((x) => x === 'PUT /inv/preferencias').length, 3);
  assert.deepEqual(await (await abrir(tk.uno)).entregar('e2', 'l5'), { marcada: true });
  // Elegir y no guardar nada también cuenta, y no toca el Inventario ni su bitácora.
  const foto = () => JSON.stringify([db.prepare('SELECT * FROM inv_estado').all(), db.prepare('SELECT * FROM inv_bitacora').all(), db.prepare('SELECT n FROM datos_version').get()]), f = foto(); p = await abrir(tk.dos); await p.marcar(false); assert.equal(foto(), f); assert.equal(await eleccion(tk.dos), false);
});

test('al recibir uno, al recibir todo y al cambiar, lo mismo: con la casilla se descarga; sin ella queda por firmar', async () => {
  const p = await abrir(tk.uno), visto = () => texto(p.el('#mbody').innerHTML);
  await p.recibir('a1'); assert.match(visto(), new RegExp(`^Monitor 30001 recibido y quedó en Libres\\. Acta ${N(1)} generada\\.`));
  await p.recibirTodo(['a2', 'a3']); assert.match(visto(), new RegExp(`en una sola acta \\(${N(2)}\\)\\.`));
  await p.cambiar('a4', 'l1'); assert.equal(p.dijo.at(-1), `Cambio registrado: 30004 → 30011. Acta ${N(3)} generada.`); assert.deepEqual(p.pdf(), [N(1), N(2), N(3)]);
  await p.marcar(false);
  await p.recibir('a5'); assert.match(visto(), new RegExp(`Acta ${N(4)} creada, sin descargar: queda en «Actas pendientes»\\.`));
  await p.cambiar('a6', 'l2'); assert.equal(p.dijo.at(-1), `Cambio registrado: 30006 → 30012. Acta ${N(5)} creada, sin descargar: queda en «Actas pendientes».`);
  await p.recibirTodo(['l1', 'l2']); assert.match(visto(), new RegExp(`en una sola acta \\(${N(6)}\\), sin descargar: queda en «Actas pendientes»\\.`));
  assert.deepEqual(p.pdf(), [N(1), N(2), N(3)]); assert.deepEqual(actas().map((a) => [a.numero, a.tipo, a.generada, a.firmada]).reverse(), [[1, 'devolucion'], [2, 'devolucion'], [3, 'cambio'], [4, 'devolucion'], [5, 'cambio'], [6, 'devolucion']].map(([n, t]) => [N(n), t, true, null]));
});

test('con el acta ya firmada adjunta no hay nada que descargar: la casilla no aplica, y lo elegido no cambia', async () => {
  const p = await abrir(tk.uno), firmada = () => archivo('firmada.pdf', PDF), c = () => [p.el('#bajarActa').disabled, p.el('#bajarActa').checked];
  for (const [abre, sel] of [["ACT.openRecibo('gh-e1','monitor','a1')", '#rcPdf'], ["ACT.openReciboTodo('gh-e1')", '#rtPdf']]) {
    p.run(abre); assert.match(texto(p.el('#mbody').innerHTML), /Adjuntar si ya la tiene firmada Si no la adjunta, queda por firmar en «Actas pendientes»/);
    p.el(sel).files = [firmada()]; p.el(sel).onchange(); assert.deepEqual(c(), [true, false]);
    p.el(sel).files = []; p.el(sel).onchange(); assert.deepEqual(c(), [false, true], 'si la quita, vuelve lo que tenía');
  }
  await p.recibir('a1', firmada()); await p.recibirTodo(['a2', 'a3'], firmada()); await p.run('INV_STORE').guardarAhora(); assert.deepEqual(p.pdf(), []);
  assert.deepEqual(actas().map((a) => [a.numero, a.firmada && a.firmada.fileName]), [[N(2), 'firmada.pdf'], [N(1), 'firmada.pdf']]); assert.match(texto(p.el('#mbody').innerHTML), new RegExp(`\\(${N(2)}\\), guardada firmada\\.`));
  assert.equal(await eleccion(tk.uno), true); assert.deepEqual(await p.recibir('a4'), { marcada: true }); assert.deepEqual(p.pdf(), [N(3)]);
});

test('lo que se pide a propósito se descarga siempre: «Generar acta manual», «Completar acta» y el botón «PDF»', async () => {
  const p = await abrir(tk.uno); await p.marcar(false);
  p.el('#agSel').value = 'gh-e1'; p.run("ACT.openActaGen('gh-e1')"); assert.equal(p.ventana(), null, 'sin casilla: ya dice «Generar PDF»'); assert.match(p.el('#agItems').innerHTML, /data-item="a1:equipo" checked/);
  // Una sola acta con todo lo que tiene: ya se podía.
  assert.equal(p.el('#agItems').innerHTML.split('data-item=').length - 1, 6); p.el('#agTipo').value = 'entrega'; p.el('#agFecha').value = ''; p.el('#agEntrega').value = ''; p.el('#agObs').value = '';
  const todos = [...p.el('#agItems').innerHTML.matchAll(/data-item="([^"]+)"/g)].map((m) => ({ dataset: { item: m[1] } })); p.run('document').querySelectorAll = (s) => (s === '[data-item]:checked' ? todos : []); await p.run('ACT.doActaGen()');
  assert.deepEqual([p.pdf(), actas()[0].items.length], [[N(1)], 6]);
  // Una «Por completar» (la que crea el Inventario al enviar algo a reparación, por ejemplo).
  p.run("DB.actas.unshift({...INV_COD.acta(),tipo:'reparacion',fecha:today(),items:[],creada:nowLocal(),auto:true,generada:false,firmada:null});save()"); const id = p.run('DB.actas[0].id'); p.run(`ACT.openActaFill('${id}')`); assert.equal(p.ventana(), null);
  for (const s of ['#afFecha', '#afTec', '#afTecn', '#afObs']) p.el(s).value = ''; await p.run(`ACT.doActaFill('${id}')`); assert.deepEqual(p.pdf(), [N(1), N(2)]);
});

test('si la elección no se puede guardar, vale mientras el Inventario siga abierto y nada se cae', async () => {
  let p = await abrir(tk.uno, '/inv/preferencias'); await p.marcar(false); assert.deepEqual(await p.entregar('e2', 'l1'), { marcada: false }); assert.deepEqual([p.pdf(), actas().length, await eleccion(tk.uno)], [[], 1, true]);
  // Con un inventario-api.js de antes en la caché del navegador (no trae la elección): marcada, y sin error.
  p = await abrir(tk.uno); const q = pantalla({}, null, null, (ctx) => { ctx.INV_STORE = p.run('INV_STORE'); const { descarga, ...antes } = p.run('SINCO_INV'); assert.ok(descarga); ctx.SINCO_INV = antes; });
  assert.equal(q.run('INV_COD.descarga()'), true); q.run('INV_COD.elegirDescarga(false)'); await espera(); assert.equal(q.run('INV_COD.descarga()'), false);
});

test('el servidor: solo el administrador y Sistemas, cada uno lo suyo, y solo sí o no; en «Ver como» no se cambia lo de la otra persona', async () => {
  for (const r of OTROS) assert.equal((await elegir(tk[r], false)).status, 403, r);
  assert.equal((await request(app).put('/api/inv/preferencias').send({ descargarActa: false })).status, 401);
  for (const mal of [undefined, null, 'no', 0, 1, [], {}]) assert.equal((await elegir(tk.uno, mal)).status, 400, JSON.stringify(mal));
  assert.equal(await eleccion(tk.uno), true, 'nadie ha elegido');
  assert.deepEqual((await elegir(tk.uno, false).expect(200)).body, { descargarActa: false }); await elegir(tk.admin, false).expect(200); await elegir(tk.uno, true).expect(200);
  assert.deepEqual([await eleccion(tk.uno), await eleccion(tk.dos), await eleccion(tk.admin)], [true, true, false]);
  const { id } = db.prepare("SELECT id FROM users WHERE user = 'acta_dos'").get(), vc = (await request(app).post('/api/admin/ver-como/' + id).set(H(tk.admin)).send({}).expect(200)).body.token;
  assert.equal(await eleccion(vc), true, 've la de esa persona'); assert.equal((await elegir(vc, false)).status, 403); assert.equal(await eleccion(tk.dos), true);
  // «Restaurar», «Borrar todo» o un Excel cambian el Inventario, no esto.
  await request(app).put('/api/inv/estado').set(H(tk.uno)).send({ copia: true, cambios: { monitor: { valor: '[]', version: 1 } } }).expect(200); assert.equal(await eleccion(tk.admin), false);
});

test('el generador: cada cambio está una sola vez en lo que se sirve; si Edwin manda otro HTML, vuelven solos', () => {
  const hoy = lee('inventario-gh.js'); let antes = hoy;
  for (const [a, b] of G.DESCARGA_GH.slice().reverse()) { assert.equal(antes.split(b).length, 2, b.slice(0, 80)); antes = antes.replace(b, () => a); }
  assert.ok(G.conRevision(antes, G.DESCARGA_GH) === hoy); assert.ok(lee('inventario.css').includes('\n' + G.CSS_DESCARGA.trim() + '\n'));
  // En los generados solo se usa: la casilla y lo que recuerda están en un solo archivo.
  assert.equal(hoy.split('INV_COD.casilla()').length - 1, 4); assert.doesNotMatch(hoy + lee('inventario-app.js'), /bajarActa|al guardar<|preferencias/);
});
