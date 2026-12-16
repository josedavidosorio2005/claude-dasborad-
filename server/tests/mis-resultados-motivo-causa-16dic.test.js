// mis-resultados-motivo-causa-16dic.test.js — ticket #8 (aprobado por Edwin para TODAS las campañas, 16/12/2026): en «Mis
// resultados › Ver detalle» el asesor ve el motivo de afectación (el automático y el escrito) y la causa.
//  - Recibe solo una lista cerrada de campos (server/privacidad-asesor.js): ni teléfono, ni cédula, ni ID de contacto, ni
//    estrategia, ni tipificación del sistema.
//  - Una cuenta de cliente nunca recibe el motivo ni la causa, por ninguna ruta. Todo es INVENTADO.
'use strict';
const { test, before } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { app, db, request, tokenFor, MASTER_PASSWORD } = require('./helpers');
const { fechaLimitesHoyColombia } = require('../fecha-limites');
const { CAMPOS_CALIDAD } = require('../calidad-campos');
const { CAMPOS_PARA_ASESOR, EXTRAS_PARA_ASESOR } = require('../privacidad-asesor');

const H = (t) => ({ Authorization: 'Bearer ' + t });
const CLAVE = 'ClavePrueba1234';
const HOY = fechaLimitesHoyColombia();
const ITEMS = [
  { n: 1, cat: 'Apertura', label: 'Ítem uno', weight: 40, critico: false },
  { n: 2, cat: 'Gestión', label: 'Ítem dos', weight: 60, critico: true },
];
// Cada texto lleva una marca propia para buscarlo en cualquier respuesta.
const EXTRAS = {
  placa: 'PLACA16', tipoLlamada: 'Entrada', idAgente: 'AGENTE16', idContacto: 'CONTACTO16', cedula: '99887766',
  tipificacionSistema: 'TIPIF16', estrategia: 'ESTRATEGIA16', motivoTexto: 'MOTIVOESCRITO16', causa: 'CAUSA16',
};
// «2. Ítem dos» es el motivo automático (el nombre del ítem, solo, sí sale en la plantilla).
const PARA_CLIENTE_NUNCA = /2\. Ítem dos|MOTIVOESCRITO16|CAUSA16|ESTRATEGIA16|TIPIF16|CONTACTO16|7766/;
const PARA_ASESOR_NUNCA = /ESTRATEGIA16|TIPIF16|CONTACTO16|7766|3001112233/;

let admin;
let campanas;
const asesor = {}, cli = {}, mon = {};

async function cuenta(rol, perms, extra) {
  const user = 'mc16_' + Math.random().toString(36).slice(2, 9);
  const nombre = 'Cuenta Inventada ' + user;
  const r = await request(app).post('/api/users').set(H(admin)).send({ nombre, user, password: CLAVE, rol, perms, ...(extra || {}) });
  assert.equal(r.status, 201, JSON.stringify(r.body));
  return { id: r.body.id, nombre, token: await tokenFor(user, CLAVE) };
}
const mios = async (t) => (await request(app).get('/api/monitoreos/mios').set(H(t))).body;

before(async () => {
  admin = await tokenFor('admin', MASTER_PASSWORD);
  campanas = db.prepare('SELECT nombre FROM clientes_registro WHERE activo = 1 ORDER BY orden').all().map((c) => c.nombre).filter((n) => !/PRUEBAS API/.test(n));
  const campos = JSON.stringify(Object.keys(CAMPOS_CALIDAD).map((k) => ({ k, etiqueta: CAMPOS_CALIDAD[k].etiqueta })));
  for (const c of campanas) {
    const plantillaId = Number(db.prepare(`INSERT INTO calidad_plantillas (campana, nombre, principal, engine, items, activo, updatedAt, campos, version, completoObligatorio)
      VALUES (?, 'Plantilla inventada con todos los campos', 0, 'standard', ?, 1, ?, ?, 1, 1)`).run(c, JSON.stringify(ITEMS), new Date().toISOString(), campos).lastInsertRowid);
    asesor[c] = await cuenta('ASESOR', {}, { asesorCampana: c });
    cli[c] = await cuenta('CLIENTES_DASH', { ClientesDash: true, ['cliente_' + c]: true });
    const r = await request(app).post('/api/monitoreos').set(H(admin)).send({ campana: c, plantillaId, asesor: asesor[c].nombre, asesorUserId: asesor[c].id, fecha: HOY, canal: 'LLAMADA',
      idLlamada: 'L-16', telefono: '3001112233', answers: { 1: 'SI', 2: 'NO' }, observaciones: 'Observación inventada.', extras: EXTRAS });
    assert.equal(r.status, 201, c + ': ' + JSON.stringify(r.body));
    mon[c] = r.body.id;
  }
});

test('en todas las campañas, el asesor recibe el motivo automático, el escrito y la causa, y solo la lista cerrada', async () => {
  assert.deepEqual(EXTRAS_PARA_ASESOR, ['motivo', 'motivoTexto', 'causa']);
  for (const c of ['ORLANT', 'MOBILIZE', 'CLINICA AURORA', 'HOSPITAL LA MARIA - CASTILLA', 'HOSPITAL LA MARIA - SEDE 33', 'SURA']) assert.ok(campanas.includes(c), c);
  for (const c of campanas) {
    const lista = await mios(asesor[c].token);
    assert.equal(lista.length, 1, c);
    const m = lista[0];
    assert.deepEqual(m.extras, { motivo: '2. Ítem dos', motivoTexto: 'MOTIVOESCRITO16', causa: 'CAUSA16' }, c);
    assert.deepEqual(Object.keys(m).sort(), [...CAMPOS_PARA_ASESOR, 'extras', 'sinVer'].sort(), c);
    assert.equal(m.observaciones, 'Observación inventada.', c);
    assert.doesNotMatch(JSON.stringify(m), /3001112233|7766|CONTACTO16|ESTRATEGIA16|TIPIF16|AGENTE16|PLACA16/, c);
    // Al abrirlo («visto»), la respuesta trae la misma lista.
    const v = await request(app).put('/api/monitoreos/' + m.id + '/visto').set(H(asesor[c].token));
    assert.equal(v.status, 200, c);
    assert.ok(v.body.vistoPorAsesorAt, c);
    assert.deepEqual(Object.keys(v.body).sort(), [...CAMPOS_PARA_ASESOR, 'extras'].sort(), c);
    assert.deepEqual(v.body.extras, m.extras, c);
  }
});

test('un monitoreo sin campos de plantilla (los de antes, la carga masiva) le llega con extras vacío', async () => {
  const a = asesor.ORLANT;
  const id = Number(db.prepare(`INSERT INTO monitoreos (campana, asesor, asesorUserId, fecha, mes, evaluador, answers, puntaje, createdAt) VALUES ('ORLANT', ?, ?, '2026-11-10', '2026-11', 'Evaluador Inventado', '{"1":"NO"}', 80, '')`).run(a.nombre, a.id).lastInsertRowid);
  const m = (await mios(a.token)).find((x) => x.id === id);
  assert.equal(m.extras, null);
  db.prepare('DELETE FROM monitoreos WHERE id = ?').run(id);
});

// ── El cliente ──
function rutasGet() {
  const out = [];
  (function walk(stack, prefijo) {
    stack.forEach((l) => {
      if (l.route) { if (l.route.methods.get) out.push(prefijo + l.route.path); } else if (l.handle && l.handle.stack) walk(l.handle.stack, l.name === 'router' && prefijo === '' ? '/api' : prefijo);
    });
  })((app.router || app._router).stack, '');
  return [...new Set(out)].filter((r) => r.startsWith('/api/'));
}

// Todas las rutas GET que le entregan a este token algo de `nunca`.
async function rutasQueEntregan(token, c, nunca) {
  const con = [];
  let ok = 0;
  for (const ruta of rutasGet()) {
    for (const q of [{ campana: c }, { campana: c, mes: HOY.slice(0, 7) }]) {
      const r = await request(app).get(ruta.replace(/:[A-Za-z]+/g, String(mon[c]))).query(q).set(H(token));
      if (r.status === 200) ok += 1;
      if (nunca.test((r.text || '') + JSON.stringify(r.body || {}))) con.push(ruta);
    }
  }
  return { rutas: [...new Set(con)].sort(), ok };
}

test('por ninguna ruta GET le llega al cliente el motivo o la causa, ni al asesor lo que está fuera de su lista', async () => {
  // Control: el administrador sí los recibe, así que el recorrido los encontraría.
  assert.ok((await rutasQueEntregan(admin, 'SURA', PARA_CLIENTE_NUNCA)).rutas.includes('/api/monitoreos'));
  for (const c of ['ORLANT', 'MOBILIZE', 'CLINICA AURORA', 'SURA']) {
    const r = await rutasQueEntregan(cli[c].token, c, PARA_CLIENTE_NUNCA);
    assert.ok(r.ok >= 20, c + ': el cliente sí recibe respuestas (' + r.ok + ')');
    assert.deepEqual(r.rutas, [], 'al cliente de ' + c);
    assert.deepEqual((await rutasQueEntregan(asesor[c].token, c, PARA_ASESOR_NUNCA)).rutas, [], 'al asesor de ' + c);
  }
  const suyos = (await request(app).get('/api/monitoreos?campana=SURA').set(H(cli.SURA.token))).body;
  assert.deepEqual(suyos.find((m) => m.id === mon.SURA).extras, { placa: 'PLACA16', tipoLlamada: 'Entrada', idAgente: 'AGENTE16' });
});

test('una cuenta de asesor que pasó a ser de cliente deja de recibir sus monitoreos', async () => {
  const c = 'MOBILIZE';
  const a = await cuenta('ASESOR', {}, { asesorCampana: c });
  const id = Number(db.prepare(`INSERT INTO monitoreos (campana, asesor, asesorUserId, fecha, mes, evaluador, answers, puntaje, createdAt, extras) VALUES (?, ?, ?, ?, ?, 'Evaluador Inventado', '{}', 80, '', ?)`)
    .run(c, a.nombre, a.id, HOY, HOY.slice(0, 7), JSON.stringify({ causa: 'CAUSA16' })).lastInsertRowid);
  assert.equal((await mios(a.token)).length, 1);
  db.prepare("UPDATE users SET rol = 'CLIENTES_DASH' WHERE id = ?").run(a.id);
  const r = await request(app).get('/api/monitoreos/mios').set(H(a.token));
  const v = await request(app).put('/api/monitoreos/' + id + '/visto').set(H(a.token));
  for (const x of [r, v]) assert.doesNotMatch(x.text, /CAUSA16/);
  assert.notEqual(v.status, 200);
  if (r.status === 200) assert.deepEqual(r.body, []);
});

// ── La pantalla ──
const PUB = path.join(__dirname, '..', '..', 'public');
const leer = (f) => fs.readFileSync(path.join(PUB, f), 'utf8');
const js = leer('js/mis-resultados.js');
const ctx = vm.createContext({ esc: (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;') });
vm.runInContext(leer('js/calidad-calificar-logic.js'), ctx);
vm.runInContext(js.slice(js.indexOf('function mrMotivos('), js.indexOf('function verDetalleMonitoreo')), ctx);
const motivos = (m, pl) => JSON.parse(JSON.stringify(ctx.mrMotivos(m, pl)));
const PL = { items: ITEMS, engine: 'standard', campos: [{ k: 'motivoTexto', etiqueta: 'Motivo de afectación' }, { k: 'causa', etiqueta: 'Causa de la plantilla' }] };

test('«Ver detalle»: motivo automático, motivo escrito y causa, cada uno con su etiqueta', () => {
  const answers = { 1: 'SI', 2: 'NO' };
  assert.deepEqual(motivos({ answers, extras: { motivo: '2. Ítem dos', motivoTexto: 'Escrito', causa: 'La causa' } }, PL),
    [['Ítems afectados', '2. Ítem dos'], ['Motivo de afectación', 'Escrito'], ['Causa de la plantilla', 'La causa']]);
  // Solo el automático, o solo el escrito.
  assert.deepEqual(motivos({ answers, extras: { motivo: '2. Ítem dos' } }, PL), [['Motivo de afectación', '2. Ítem dos']]);
  assert.deepEqual(motivos({ answers: { 1: 'SI', 2: 'SI' }, extras: { motivoTexto: 'Escrito' } }, PL), [['Motivo de afectación', 'Escrito']]);
  // El mismo texto en los dos no se repite.
  assert.deepEqual(motivos({ answers, extras: { motivo: 'Igual', motivoTexto: ' Igual ' } }, PL), [['Motivo de afectación', 'Igual']]);
});

test('«Ver detalle»: sin motivo guardado se arma con la plantilla del monitoreo; sin plantilla o sin fallas, nada', () => {
  assert.deepEqual(motivos({ answers: { 1: 'NO', 2: 'NO' }, extras: null }, { items: ITEMS, engine: 'standard', campos: null }), [['Motivo de afectación', '1. Ítem uno · 2. Ítem dos']]);
  assert.deepEqual(motivos({ answers: { 1: 'NO' }, extras: null }, null), []);
  assert.deepEqual(motivos({ answers: { 1: 'SI', 2: 'SI' }, extras: null }, PL), []);
  assert.deepEqual(motivos({ answers: {}, extras: { causa: 'Sin plantilla' } }, null), [['Causa', 'Sin plantilla']]);
  // El que se arma aquí es el mismo que guarda el servidor.
  assert.equal(ctx.cc2Motivo(ITEMS, { 1: 'NO', 2: 'NO' }, 'standard'), require('../calidad-campos').motivoDesdeItems(ITEMS, { 1: 'NO', 2: 'NO' }));
});

test('«Ver detalle»: el texto se escapa, conserva los saltos de línea y se pinta en el detalle', () => {
  const html = ctx.mrMotivosHtml({ answers: {}, extras: { causa: 'uno\n<img src=x onerror=alert(1)>' } }, null);
  assert.equal(html, '<div class="aurora-card"><div class="aurora-card-title">Por qué se afectó tu nota</div><p class="mr-motivo"><strong>Causa:</strong> uno\n&lt;img src=x onerror=alert(1)&gt;</p></div>');
  assert.equal(ctx.mrMotivosHtml({ answers: {}, extras: null }, null), '', 'sin nada que mostrar, sin tarjeta');
  assert.match(js, /getElementById\('dm-items-wrap'\)\.innerHTML = mrMotivosHtml\(m, plM\) \+ html;/);
  assert.match(leer('css/styles.css'), /\.mr-motivo\{[^}]*white-space:pre-line/);
});
