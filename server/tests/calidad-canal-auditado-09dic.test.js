'use strict';
// Pedido de Edwin (09/12/2026): «Canal auditado» (WhatsApp, Llamada, Correo) en TODAS las plantillas de
// Calidad (opcional desde el 11/12/2026, pedido de Calidad: sin elegir, «Sin dato»), guardado en cada monitoreo y visible/filtrable en la lista. Los monitoreos de antes quedan «Sin dato», sin
// modificarlos (columna nueva, NULL). Datos inventados.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { db, app, request, tokenFor, MASTER_PASSWORD } = require('./helpers');
const L = require('../../public/js/calidad-calificar-logic.js');
const CM = require('../../public/js/calidad-carga-masiva-logic.js');

const PUB = (f) => fs.readFileSync(path.join(__dirname, '..', '..', 'public', f), 'utf8');
const H = (t) => ({ Authorization: 'Bearer ' + t });
const hoy = new Date(Date.now() - 5 * 3600 * 1000).toISOString().slice(0, 10);

test('base: columna nueva canalAuditado, nullable; un monitoreo de antes queda NULL y su canal de siempre no cambia', () => {
  const col = db.prepare('PRAGMA table_info(monitoreos)').all().find((c) => c.name === 'canalAuditado');
  assert.ok(col, 'existe la columna');
  assert.equal(col.notnull, 0);
  assert.equal(col.dflt_value, null, 'sin valor por defecto: lo de antes queda «Sin dato»');
  const id = db.prepare("INSERT INTO monitoreos (campana, asesor, fecha, mes, canal, evaluador, answers, puntaje, clasificacion, fallos, nivelCritico, createdAt) VALUES ('MOBILIZE', 'Asesor Viejo Ficticio', '2026-11-02', '2026-11', 'WPP', 'Evaluador Ficticio', '{}', 90, 'BUENO', 0, 'NINGUNO', 'x')").run().lastInsertRowid;
  const r = db.prepare('SELECT canal, canalAuditado FROM monitoreos WHERE id = ?').get(id);
  assert.deepEqual([r.canal, r.canalAuditado], ['WPP', null]);
  assert.ok(db.prepare("SELECT 1 FROM schema_migrations WHERE name = 'canal_auditado_09dic_v1'").get());
});

test('servidor: se guarda al crear (y el canal de siempre lo sigue), se lista, se corrige al editar; un valor raro se rechaza', async () => {
  const admin = await tokenFor('admin', MASTER_PASSWORD);
  const c = await request(app).post('/api/monitoreos').set(H(admin)).send({ campana: 'MOBILIZE', asesor: 'Asesor Ficticio Canal', fecha: hoy, canalAuditado: 'CORREO', answers: { 1: 'SI' } });
  assert.equal(c.status, 201, JSON.stringify(c.body));
  assert.deepEqual(db.prepare('SELECT canal, canalAuditado FROM monitoreos WHERE id = ?').get(c.body.id), { canal: 'CORREO', canalAuditado: 'CORREO' });
  const l = await request(app).get('/api/monitoreos').query({ campana: 'MOBILIZE' }).set(H(admin));
  assert.equal(l.status, 200);
  assert.equal(l.body.find((m) => m.id === c.body.id).canalAuditado, 'CORREO');
  assert.equal(l.body.find((m) => m.asesor === 'Asesor Viejo Ficticio').canalAuditado, null, 'el de antes: «Sin dato»');
  const e = await request(app).put('/api/monitoreos/' + c.body.id).set(H(admin)).send({ canalAuditado: 'WPP' });
  assert.equal(e.status, 200, JSON.stringify(e.body));
  assert.deepEqual(db.prepare('SELECT canal, canalAuditado FROM monitoreos WHERE id = ?').get(c.body.id), { canal: 'WPP', canalAuditado: 'WPP' });
  const e2 = await request(app).put('/api/monitoreos/' + c.body.id).set(H(admin)).send({ observaciones: 'Edición ficticia sin canal' });
  assert.equal(e2.status, 200);
  assert.equal(db.prepare('SELECT canalAuditado FROM monitoreos WHERE id = ?').get(c.body.id).canalAuditado, 'WPP', 'editar otra cosa no lo borra');
  const malo = await request(app).post('/api/monitoreos').set(H(admin)).send({ campana: 'MOBILIZE', asesor: 'Asesor Ficticio Canal', fecha: hoy, canalAuditado: 'FAX', answers: { 1: 'SI' } });
  assert.equal(malo.status, 400);
});

test('11/12: sin canal auditado se guarda «Sin dato»; al editar, null (la casilla vacía) lo deja «Sin dato» sin tocar el canal de siempre', async () => {
  const admin = await tokenFor('admin', MASTER_PASSWORD);
  const sin = await request(app).post('/api/monitoreos').set(H(admin)).send({ campana: 'MOBILIZE', asesor: 'Asesor Ficticio Sin Canal', fecha: hoy, canal: 'LLAMADA', answers: { 1: 'SI' } });
  assert.equal(sin.status, 201, JSON.stringify(sin.body));
  assert.deepEqual(db.prepare('SELECT canal, canalAuditado FROM monitoreos WHERE id = ?').get(sin.body.id), { canal: 'LLAMADA', canalAuditado: null });
  const c = await request(app).post('/api/monitoreos').set(H(admin)).send({ campana: 'MOBILIZE', asesor: 'Asesor Ficticio Sin Canal', fecha: hoy, canalAuditado: 'WPP', answers: { 1: 'SI' } });
  assert.equal(c.status, 201);
  const e = await request(app).put('/api/monitoreos/' + c.body.id).set(H(admin)).send({ canalAuditado: null, observaciones: 'Edición ficticia: canal vacío' });
  assert.equal(e.status, 200, JSON.stringify(e.body));
  assert.deepEqual(db.prepare('SELECT canal, canalAuditado FROM monitoreos WHERE id = ?').get(c.body.id), { canal: 'WPP', canalAuditado: null });
});

test('carga masiva: el canal auditado sale de la columna CANAL; sin ella, «Sin dato» (con aviso)', async () => {
  const admin = await tokenFor('admin', MASTER_PASSWORD);
  const r = await request(app).post('/api/monitoreos/bulk').set(H(admin)).send({ campana: 'MOBILIZE', archivoNombre: 'ficticio.xlsx', filas: [
    { asesor: 'Asesor Ficticio Masivo', fecha: hoy, canal: 'WPP', canalAuditado: 'WPP', idLlamada: 'cm-canal-1', answers: { 1: 'SI' } },
    { asesor: 'Asesor Ficticio Masivo', fecha: hoy, canal: 'LLAMADA', idLlamada: 'cm-canal-2', answers: { 1: 'SI' } }] });
  assert.equal(r.status, 201, JSON.stringify(r.body));
  const v = (id) => db.prepare('SELECT canalAuditado FROM monitoreos WHERE idLlamada = ?').get(id).canalAuditado;
  assert.equal(v('cm-canal-1'), 'WPP');
  assert.equal(v('cm-canal-2'), null);
  assert.equal(CM.cmAvisoSinCanal(0), '');
  assert.match(CM.cmAvisoSinCanal(2), /2 filas sin canal auditado .* quedan como «Sin dato»/);
});

test('formulario: «Canal auditado» en TODAS las plantillas (también las que traen sus campos), opcional y sin valor por defecto', () => {
  const k = (p) => L.cc2CamposDe(p).map((c) => c.k);
  assert.ok(k({ campana: 'ORLANT', campos: null }).includes('canal'));
  assert.ok(k({ campana: 'OTRA', campos: null }).includes('canal'));
  assert.deepEqual(k({ campana: 'SURA', campos: [{ k: 'asesor' }, { k: 'fecha' }, { k: 'evaluador' }, { k: 'idAgente' }, { k: 'observaciones' }] }), ['asesor', 'fecha', 'evaluador', 'canal', 'idAgente', 'observaciones']);
  assert.deepEqual(k({ campana: 'X', campos: [{ k: 'observaciones' }] }), ['canal', 'observaciones']);
  assert.equal(L.cc2CamposDe({ campana: 'X', campos: [{ k: 'asesor' }, { k: 'canal', etiqueta: 'Canal' }] }).filter((c) => c.k === 'canal').length, 1, 'nunca dos veces');
  assert.deepEqual(L.CC2_CANALES_AUDITADOS.map((o) => o[1]), ['Llamada', 'WhatsApp', 'Correo']);
  assert.equal(L.cc2CanalAuditadoTexto(null), 'Sin dato');
  assert.equal(L.cc2CanalAuditadoTexto('WPP'), 'WhatsApp');
  const src = PUB('js/calidad-calificar.js');
  // 11/12/2026 (pedido de Calidad): opcional — sin asterisco, sin «required» y sin bloquear el guardado.
  assert.doesNotMatch(src, /c\.k === 'canal'\) \? ' \*' : ''/, 'sin asterisco');
  assert.match(src, /<select id="' \+ id \+ '"><option value="">Selecciona…<\/option>/, 'sin valor por defecto ni required');
  assert.doesNotMatch(src, /Elige el canal auditado/, 'guarda sin canal');
  assert.match(src, /Opcional: si no se elige, queda «Sin dato»\./);
  assert.match(src, /canalAuditado: canalAud \|\| \(editando && canalSel \? null : undefined\)/);
});

test('lista de monitoreos: columna «Canal auditado» («Sin dato» en los de antes) y filtro, sin tocar promedios', () => {
  const lista = [{ id: 1, canalAuditado: 'WPP' }, { id: 2, canalAuditado: null }, { id: 3, canalAuditado: 'LLAMADA' }, { id: 4 }];
  assert.deepEqual(L.cc2FiltrarCanalAuditado(lista, '').map((m) => m.id), [1, 2, 3, 4]);
  assert.deepEqual(L.cc2FiltrarCanalAuditado(lista, 'WPP').map((m) => m.id), [1]);
  assert.deepEqual(L.cc2FiltrarCanalAuditado(lista, 'SIN').map((m) => m.id), [2, 4]);
  const cal = PUB('js/calidad.js');
  assert.match(cal, /<th>Canal auditado<\/th><th>ID\/Llamada<\/th>/);
  assert.match(cal, /if\(!v\) return '<span class="cal-sin-dato">Sin dato<\/span>';/);
  assert.match(cal, /arr = cc2FiltrarCanalAuditado\(arr, canalFil\);/);
  const idx = PUB('index.html');
  assert.match(idx, /<select id="cal-canal-sel" onchange="renderCalMonitoreosTable\(\)">[\s\S]{0,300}<option value="SIN">Sin dato \(monitoreos de antes\)<\/option>/);
  assert.match(PUB('css/styles.css'), /\.cal-sin-dato\{color:var\(--c-text-muted\);font-style:italic\}/);
});
