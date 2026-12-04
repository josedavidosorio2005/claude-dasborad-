// faseAU8-probar-diagnostico-no-json.test.js — Fase AU8 (30/11/2026, OK del usuario): skill_7 de la réplica de
// Aurora responde 200 con algo que NO es JSON. «Probar» ahora lo describe: solo tipo de contenido, tamaño y los
// primeros 120 caracteres con el token, el servidor, las URL y las cadenas largas ocultos y los dígitos como «#».
// Nada de datos, token ni URL. Wolkvox FALSO, datos INVENTADOS.
'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { request, app, db, tokenFor, MASTER_PASSWORD } = require('./helpers');
// Retiro del 04/12/2026: la réplica quedó oculta para todos (`activo = 0` en su fila del registro). Esta prueba es de
// su panel: la vuelve a mostrar con ese único valor, como lo haría la migración que la devuelva.
require('./helpers').db.prepare("UPDATE clientes_registro SET activo = 1 WHERE nombre = 'CLINICA AURORA PRUEBAS API'").run();
const wv = require('../wolkvox');
const rutaWv = require('../routes/wolkvox');

const R = 'CLINICA AURORA PRUEBAS API';
const TOKEN = 'TOKEN-FALSO-AU8-no-es-real-0123456789';
const SERVIDOR = 'servidorfalsoau8';
const H = (t) => ({ Authorization: 'Bearer ' + t });
let responder = null;
app.locals.wolkvoxFetch = (url, opts) => responder(url, opts);
const texto = (status, tipo, cuerpo) => () => Promise.resolve({ status, headers: { get: (k) => (String(k).toLowerCase() === 'content-type' ? tipo : null) }, text: () => Promise.resolve(cuerpo) });

const HTML = '<html><body>Error 500 en https://' + SERVIDOR + '.wolkvox.com/api/v2/x?token=' + TOKEN + ' cliente 3001234567 ABCDEFGHIJKLMNOPQRSTUVWXYZ ' + SERVIDOR.toUpperCase() + '</body></html>' + ' relleno'.repeat(100);

test('Probar: 200 que no es JSON → tipo, tamaño e inicio sin token, servidor, URL ni números', async () => {
  process.env.WOLKVOX_AURORA_TOKEN = TOKEN;
  process.env.WOLKVOX_AURORA_SERVIDOR = SERVIDOR;
  rutaWv._reiniciarEspera();
  responder = texto(200, 'text/html; charset=UTF-8', HTML);
  const admin = await tokenFor('admin', MASTER_PASSWORD);
  const r = await request(app).post('/api/wolkvox/probar').set(H(admin)).send({ campana: R, reporte: 'skill_7', fecha: '2026-10-01' });
  assert.equal(r.status, 502, JSON.stringify(r.body));
  assert.equal(r.body.codigo, 'respuesta_invalida');
  const d = r.body.diagnostico;
  assert.equal(d.tipo, 'text/html; charset=UTF-#');
  assert.equal(d.bytes, Buffer.byteLength(HTML, 'utf8'));
  assert.equal(d.vacio, false);
  assert.ok(d.inicio.length <= 120);
  assert.ok(d.inicio.startsWith('<html><body>Error ### en [url] cliente ########## […] [oculto]'), d.inicio);
  for (const x of [TOKEN, SERVIDOR, SERVIDOR.toUpperCase(), '3001234567', 'wolkvox.com', 'https']) assert.ok(!r.text.includes(x), x);
  assert.ok(!/\d/.test(d.inicio), 'sin dígitos');
  // El Historial no guarda el inicio, solo el código de error.
  const h = db.prepare("SELECT detalle FROM historial WHERE accion = 'WOLKVOX_PRUEBA' ORDER BY id DESC LIMIT 1").get();
  assert.ok(!h.detalle.includes('<html>') && !h.detalle.includes(TOKEN), h.detalle);
});

test('respuesta vacía: tamaño 0 y vacío; JSON válido no lleva diagnóstico', async () => {
  rutaWv._reiniciarEspera();
  responder = texto(200, null, '   ');
  const admin = await tokenFor('admin', MASTER_PASSWORD);
  const r = await request(app).post('/api/wolkvox/probar').set(H(admin)).send({ campana: R, reporte: 'skill_7', fecha: '2026-10-01' });
  assert.equal(r.body.codigo, 'respuesta_invalida');
  assert.deepEqual(r.body.diagnostico, { tipo: null, bytes: 3, vacio: true, inicio: '' });
  rutaWv._reiniciarEspera();
  responder = texto(200, 'application/json', JSON.stringify({ code: 200, msg: '1 records were found', data: [{ skill_name: 'SKILL INVENTADA', date: '20261001', hour: '8' }] }));
  const r2 = await request(app).post('/api/wolkvox/probar').set(H(admin)).send({ campana: R, reporte: 'skill_7', fecha: '2026-10-01' });
  assert.equal(r2.status, 200, JSON.stringify(r2.body));
  assert.equal(r2.body.ok, true);
  assert.equal(r2.body.filas, 1);
  assert.equal(r2.body.diagnostico, undefined);
});

test('diagnosticoNoJson: sin text() ni encabezados no falla', () => {
  assert.deepEqual(wv.diagnosticoNoJson({}, null, { token: TOKEN, servidor: SERVIDOR }), { tipo: null, bytes: null, vacio: null, inicio: null });
});
