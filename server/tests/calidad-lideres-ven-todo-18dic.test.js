// calidad-lideres-ven-todo-18dic.test.js — decisión del usuario (18/12/2026), por los líderes de MOBILIZE y CARTERA: el
// supervisor, en las campañas de su «Supervisa», y el rol Calidad, en sus campañas, VEN todos los monitoreos de la campaña,
// solo en lectura. Editar y «Cambiar fecha» siguen siendo de quien calificó (#1233) y del administrador. Resumen por mes
// (total, nota promedio y cuántos hizo cada evaluador) que cuadra con «Monitoreos totales». El asesor, solo los suyos; el
// cliente no cambia. Personas y monitoreos INVENTADOS.
'use strict';
const { test, before } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { app, db, request, tokenFor, MASTER_PASSWORD } = require('./helpers');
const { fechaLimitesHoyColombia } = require('../fecha-limites');
const { CAMPOS_CALIDAD } = require('../calidad-campos');

const H = (t) => ({ Authorization: 'Bearer ' + t });
const PW = 'ClavePrueba1234';
const C = 'MOBILIZE';
const HOY = fechaLimitesHoyColombia();
const MES = HOY.slice(0, 7);
const ITEMS = [
  { n: 1, cat: 'Apertura', label: 'Ítem uno inventado', weight: 40, critico: false },
  { n: 2, cat: 'Gestión', label: 'Ítem dos inventado', weight: 60, critico: false },
];
const CAMPOS = Object.keys(CAMPOS_CALIDAD).map((k) => ({ k, etiqueta: CAMPOS_CALIDAD[k].etiqueta }));

let admin, pl, calA, calB, supL, supSin, asesor, otroAsesor, cliente;
const mon = {};
async function cuenta(sufijo, rol, perms, extra) {
  const user = 'l18' + sufijo + Math.random().toString(36).slice(2, 6);
  const r = await request(app).post('/api/users').set(H(admin)).send({ nombre: 'Persona Inventada ' + user, user, password: PW, rol, perms, ...(extra || {}) });
  assert.equal(r.status, 201, JSON.stringify(r.body));
  return { id: r.body.id, nombre: 'Persona Inventada ' + user, token: await tokenFor(user, PW) };
}
async function crear(quien, as, puntos) {
  const r = await request(app).post('/api/monitoreos').set(H(quien.token || quien)).send({ campana: C, plantillaId: pl, asesor: as.nombre, asesorUserId: as.id, fecha: HOY,
    canal: 'LLAMADA', answers: puntos, extras: { placa: 'ABC123', tipoLlamada: 'Entrada', idAgente: 'A-1', idContacto: 'C-1', motivoTexto: 'Motivo inventado' } });
  assert.equal(r.status, 201, JSON.stringify(r.body));
  return r.body;
}
const lista = async (tok, vista) => {
  const r = await request(app).get('/api/monitoreos').query({ campana: C, ...(vista ? { vista } : {}) }).set(H(tok));
  return { status: r.status, ids: Array.isArray(r.body) ? r.body.map((m) => m.id) : [] };
};
const editar = (tok, id) => request(app).put('/api/monitoreos/' + id).set(H(tok)).send({ answers: { 1: 'NO', 2: 'SI' } });
const fecha = (tok, id) => request(app).put('/api/monitoreos/' + id + '/fecha').set(H(tok)).send({ fecha: HOY });

before(async () => {
  admin = await tokenFor('admin', MASTER_PASSWORD);
  pl = Number(db.prepare(`INSERT INTO calidad_plantillas (campana, nombre, principal, engine, items, activo, updatedAt, campos, version, completoObligatorio)
    VALUES (?, 'Plantilla inventada líderes', 0, 'standard', ?, 1, ?, ?, 1, 0)`).run(C, JSON.stringify(ITEMS), new Date().toISOString(), JSON.stringify(CAMPOS)).lastInsertRowid);
  const pp = { Calidad: true, ['campana_' + C]: true, ['plantilla_' + pl]: true };
  calA = await cuenta('ca', 'CALIDAD', pp);
  calB = await cuenta('cb', 'CALIDAD', pp);
  supL = await cuenta('sl', 'SUPERVISOR', { ...pp, ['supervisa_' + C]: true }); // líder: «Supervisa» MOBILIZE
  supSin = await cuenta('ss', 'SUPERVISOR', pp); // califica en MOBILIZE pero no lo supervisa
  asesor = await cuenta('as', 'ASESOR', {}, { asesorCampana: C });
  otroAsesor = await cuenta('ao', 'ASESOR', {}, { asesorCampana: C });
  cliente = await cuenta('cl', 'CLIENTES_DASH', { ClientesDash: true, ['cliente_' + C]: true });
  mon.a = await crear(calA, asesor, { 1: 'SI', 2: 'SI' }); // 100
  mon.b = await crear(calB, otroAsesor, { 1: 'SI', 2: 'NO' }); // 40
  mon.s = await crear(supSin, asesor, { 1: 'NO', 2: 'SI' }); // 60
  // Como los 95 de la carga masiva de CARTERA: un evaluador escrito a mano que no es ningún usuario.
  mon.x = await crear(admin, otroAsesor, { 1: 'SI', 2: 'SI' });
  db.prepare("UPDATE monitoreos SET evaluadorUserId = NULL, evaluador = 'Evaluadora Sin Usuario' WHERE id = ?").run(mon.x.id);
});

test('el rol Calidad, en su campaña, ve todos (también los de la carga masiva sin usuario)', async () => {
  const todos = (await lista(admin)).ids;
  for (const m of Object.values(mon)) assert.ok(todos.includes(m.id));
  assert.deepEqual((await lista(calB.token, 'propios')).ids, todos, 'el módulo (vista=propios) también trae todos');
  assert.deepEqual((await lista(calB.token)).ids, todos, 'y el tablero');
});

test('el supervisor ve todos en las campañas de su «Supervisa»; sin «Supervisa», en el módulo solo lo suyo', async () => {
  const todos = (await lista(admin)).ids;
  assert.deepEqual((await lista(supL.token, 'propios')).ids, todos);
  assert.deepEqual((await lista(supSin.token, 'propios')).ids, [mon.s.id], 'sin «Supervisa»: solo lo que calificó');
});

test('solo lectura: ni el supervisor ni Calidad editan ni cambian la fecha de lo ajeno; quien calificó, sí', async () => {
  for (const tok of [supL.token, calB.token]) {
    assert.equal((await editar(tok, mon.a.id)).status, 403);
    assert.equal((await fecha(tok, mon.a.id)).status, 403);
    assert.equal((await editar(tok, mon.x.id)).status, 403, 'tampoco el de la carga masiva');
  }
  assert.equal(db.prepare('SELECT puntaje FROM monitoreos WHERE id = ?').get(mon.a.id).puntaje, 100, 'no cambió');
  assert.equal((await editar(calA.token, mon.a.id)).status, 200, 'quien lo calificó, sí (con el tope del #1233)');
  assert.equal((await editar(admin, mon.b.id)).status, 200, 'y el administrador');
});

test('resumen por mes: total, nota promedio y por evaluador; cuadra con «Monitoreos totales»', async () => {
  const r = await request(app).get('/api/monitoreos/resumen').query({ campana: C }).set(H(supL.token));
  assert.equal(r.status, 200, JSON.stringify(r.body));
  const t = (await request(app).get('/api/monitoreos/total').query({ campana: C }).set(H(supL.token))).body;
  assert.equal(r.body.total, t.total);
  for (const x of r.body.meses) {
    assert.equal(x.total, t.porMes[x.mes].total, 'mes ' + x.mes);
    assert.equal(x.porEvaluador.reduce((s, e) => s + e.n, 0), x.total, 'los evaluadores suman el total del mes');
  }
  const base = db.prepare('SELECT mes, COUNT(*) n, AVG(puntaje) p FROM monitoreos WHERE campana = ? GROUP BY mes').all(C);
  for (const b of base) {
    const x = r.body.meses.find((m) => m.mes === b.mes);
    assert.equal(x.total, b.n);
    assert.equal(x.promedio, Math.round(b.p * 10) / 10);
  }
  const deMes = r.body.meses.find((m) => m.mes === MES);
  const ev = Object.fromEntries(deMes.porEvaluador.map((e) => [e.evaluador, e.n]));
  assert.ok(ev[calA.nombre] >= 1 && ev[supSin.nombre] >= 1 && ev['Evaluadora Sin Usuario'] >= 1);
});

test('el resumen no es para quien no ve toda la campaña: supervisor sin «Supervisa», asesor y cliente', async () => {
  for (const tok of [supSin.token, asesor.token, cliente.token]) {
    assert.equal((await request(app).get('/api/monitoreos/resumen').query({ campana: C }).set(H(tok))).status, 403);
  }
  assert.equal((await request(app).get('/api/monitoreos/resumen').query({ campana: C }).set(H(calB.token))).status, 200);
  assert.equal((await request(app).get('/api/monitoreos/resumen').query({ campana: C }).set(H(admin))).status, 200);
});

test('el asesor sigue viendo solo los suyos; el cliente, sin evaluador ni observaciones', async () => {
  const mios = (await request(app).get('/api/monitoreos/mios').set(H(asesor.token))).body.map((m) => m.id);
  assert.ok(mios.includes(mon.a.id) && mios.includes(mon.s.id));
  assert.ok(!mios.includes(mon.b.id) && !mios.includes(mon.x.id), 'nunca los de otro asesor');
  assert.equal((await lista(asesor.token)).status, 403);
  const cli = await request(app).get('/api/monitoreos').query({ campana: C }).set(H(cliente.token));
  assert.equal(cli.status, 200);
  for (const m of cli.body) { assert.equal('evaluador' in m, false); assert.equal('observaciones' in m, false); }
});

test('pantalla: quién ve toda la campaña, sin «Editar» en lo ajeno y con el resumen', () => {
  const JS = (f) => fs.readFileSync(path.join(__dirname, '..', '..', 'public', 'js', f), 'utf8');
  const cal = JS('calidad.js');
  const ctx = { currentUser: null, _ccampana: C, isFullAdmin: () => false, esc: (s) => String(s), textoFormatoNombre: (s) => s, mesNombreLargo: (m) => m };
  vm.createContext(ctx);
  for (const f of ['calEsRolEvaluador', 'calVeTodaLaCampana', 'calVeSoloPropios', 'calResumenMesHtml']) {
    const i = cal.indexOf('function ' + f + '(');
    vm.runInContext(cal.slice(i, cal.indexOf('\n}\n', i) + 2), ctx);
  }
  const ve = (rol, perms) => { ctx.currentUser = { id: 1, rol, perms }; return vm.runInContext('calVeSoloPropios()', ctx); };
  assert.equal(ve('SUPERVISOR', { ['supervisa_' + C]: true }), false, 'supervisor con «Supervisa»: todo');
  assert.equal(ve('SUPERVISOR', { ['campana_' + C]: true }), true, 'sin «Supervisa»: lo suyo');
  assert.equal(ve('CALIDAD', { ['campana_' + C]: true }), false, 'Calidad en su campaña: todo');
  const html = vm.runInContext(`calResumenMesHtml({ meses: [{ mes: '2026-12', total: 28, promedio: 96.4, porEvaluador: [{ evaluador: 'Ana', n: 20 }, { evaluador: 'Luis', n: 8 }] },
    { mes: '2026-11', total: 54, promedio: 90, porEvaluador: [{ evaluador: 'Ana', n: 54 }] }] }, '2026-12')`, ctx);
  assert.match(html, /<td class="peak">28<\/td><td>96,4<\/td><td>Ana: <b>20<\/b> · Luis: <b>8<\/b><\/td>/);
  assert.doesNotMatch(html, />54</, 'sigue el filtro de mes');
  // «Editar» y «Cambiar fecha» siguen siendo solo de quien calificó (o Reportes y el administrador).
  assert.match(JS('calidad-calificar.js'), /\(currentUser\.rol === 'CALIDAD' \|\| currentUser\.rol === 'SUPERVISOR'\) && m\.evaluadorUserId === currentUser\.id/);
  assert.match(cal, /\(currentUser\.rol==='CALIDAD' \|\| currentUser\.rol==='SUPERVISOR'\) && m\.evaluadorUserId === currentUser\.id && calCurrentPerm\(\)/);
});
