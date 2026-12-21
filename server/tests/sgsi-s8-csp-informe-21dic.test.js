// sgsi-s8-csp-informe-21dic.test.js — revisión del SGSI, S8 segunda etapa (21/12/2026, OK del usuario).
// Además de la CSP obligatoria (sin cambios), una CSP estricta en modo Content-Security-Policy-Report-Only: ningún
// manejador en línea (script-src-attr 'none'). El navegador no bloquea nada con ella; avisa a /api/csp-informe, que
// guarda SOLO conteos (directiva, qué se bloqueó en una palabra, página y archivo de este sitio, línea y columna).
'use strict';
const { test, after } = require('node:test');
const assert = require('node:assert/strict');
const { app, db, request, tokenFor, cleanup, MASTER_PASSWORD, SEED } = require('./helpers');
const csp = require('../csp-informes');
const cspModo = require('../csp-modo');
after(() => cleanup && cleanup());

const directivas = (h) => Object.fromEntries(h.split(';').map((d) => d.trim().split(/\s+/)).map(([k, ...v]) => [k, v]));
const filas = () => db.prepare('SELECT * FROM csp_infracciones ORDER BY directiva, archivo, linea').all();
const limpiar = () => db.prepare('DELETE FROM csp_infracciones').run();

test('S8: con el interruptor en «informe», la obligatoria es la permisiva y la de informe no deja ningún manejador en línea', async () => {
  await cspModo.refrescar(async () => '0');
  const res = await request(app).get('/');
  await cspModo.refrescar(async () => undefined);
  const ob = directivas(res.headers['content-security-policy']);
  const ro = directivas(res.headers['content-security-policy-report-only']);
  assert.deepEqual(ob['script-src-attr'], ["'unsafe-inline'"], 'la política de respaldo');
  assert.equal(ob['report-uri'], undefined);
  assert.deepEqual(ro['script-src-attr'], ["'none'"]);
  assert.ok(!ro['script-src'].includes("'unsafe-inline'"));
  assert.deepEqual(ro['script-src'], ob['script-src-elem'], 'script-src de respaldo: solo los propios y las huellas');
  assert.deepEqual(ro['script-src-elem'], ob['script-src-elem']);
  assert.deepEqual(ro['report-uri'], ['/api/csp-informe']);
  assert.equal(ro['upgrade-insecure-requests'], undefined, 'no vale en modo informe');
  for (const d of ['default-src', 'style-src', 'img-src', 'connect-src', 'object-src', 'frame-ancestors', 'form-action', 'base-uri']) {
    assert.deepEqual(ro[d], ob[d], d);
  }
});

test('S8: un informe del formato viejo (application/csp-report) se cuenta sin sesión y sin datos de la persona', async () => {
  limpiar();
  const host = '127.0.0.1';
  const informe = {
    'csp-report': {
      'document-uri': `http://${host}/gestion-humana/talento-humano.html?empleado=Pedro#x`,
      'violated-directive': 'script-src-attr',
      'effective-directive': 'script-src-attr',
      'blocked-uri': 'inline',
      'source-file': `http://${host}/js/calidad-panel.js?v=1.2.3`,
      'line-number': 412,
      'column-number': 9,
      'script-sample': 'verAsesor(\'Pedro Pérez\')',
      disposition: 'report',
      referrer: 'https://otro.ejemplo/secreto',
    },
  };
  for (let i = 0; i < 3; i++) {
    const r = await request(app).post('/api/csp-informe').set('Host', host).set('Content-Type', 'application/csp-report').send(JSON.stringify(informe));
    assert.equal(r.status, 204);
  }
  const [f, ...resto] = filas();
  assert.equal(resto.length, 0);
  assert.deepEqual({ ...f, dia: undefined }, {
    dia: undefined, modo: 'informe', directiva: 'script-src-attr', bloqueado: 'inline',
    pagina: '/gestion-humana/talento-humano.html', archivo: '/js/calidad-panel.js', linea: 412, columna: 9, n: 3,
  });
  assert.match(f.dia, /^\d{4}-\d{2}-\d{2}$/);
  const guardado = JSON.stringify(filas());
  for (const nunca of ['Pedro', 'empleado', 'otro.ejemplo', 'secreto', '1.2.3', host]) assert.ok(!guardado.includes(nunca), nunca);
});

test('S8: el formato nuevo (Reporting API) y lo de afuera del sitio queda como «externo»', async () => {
  limpiar();
  const r = await request(app).post('/api/csp-informe').set('Host', 'sinco.ejemplo').set('Content-Type', 'application/reports+json').send(JSON.stringify([
    { type: 'csp-violation', url: 'https://sinco.ejemplo/', body: { documentURL: 'https://sinco.ejemplo/', effectiveDirective: 'script-src-elem', blockedURL: 'https://malo.ejemplo/x.js?t=1', sourceFile: 'https://sinco.ejemplo/js/app.js', lineNumber: 5, columnNumber: 1, disposition: 'enforce' } },
    { type: 'deprecation', body: { id: 'x' } },
    { type: 'csp-violation', body: { documentURL: 'https://otro.ejemplo/a', effectiveDirective: 'Script Src', blockedURL: 'eval', sourceFile: 'chrome-extension://abc/x.js' } },
  ]));
  assert.equal(r.status, 204);
  const f = filas();
  assert.equal(f.length, 2, 'el informe que no es de CSP no se cuenta');
  assert.deepEqual(f.map((x) => [x.modo, x.directiva, x.bloqueado, x.pagina, x.archivo]), [
    ['informe', 'otra', 'eval', 'externo', 'externo'],
    ['obligatoria', 'script-src-elem', 'externo', '/', '/js/app.js'],
  ]);
});

test('S8: la ruta solo acepta los tipos de informe, hasta 16 KB, y no exige sesión ni gasta el cupo anónimo', async () => {
  limpiar();
  assert.equal((await request(app).post('/api/csp-informe').set('Content-Type', 'text/plain').send('hola')).status, 415);
  assert.equal((await request(app).post('/api/csp-informe').set('Content-Type', 'application/csp-report').send('{malo')).status, 400);
  const grande = JSON.stringify({ 'csp-report': { 'blocked-uri': 'inline', relleno: 'x'.repeat(20 * 1024) } });
  assert.equal((await request(app).post('/api/csp-informe').set('Content-Type', 'application/csp-report').send(grande)).status, 413);
  assert.equal((await request(app).get('/api/csp-informe')).status, 404, 'solo POST');
  assert.equal(filas().length, 0);
});

test('S8: tope de combinaciones distintas por día (lo demás se descarta, lo que ya existe sigue sumando)', () => {
  limpiar();
  const dia = csp.diaColombia();
  const ins = db.prepare("INSERT INTO csp_infracciones VALUES (?, 'informe', 'script-src-attr', 'inline', '/', '/js/a.js', ?, 0, 1)");
  db.transaction(() => { for (let i = 0; i < csp.MAX_CLAVES_DIA; i++) ins.run(dia, i); })();
  return (async () => {
    const enviar = (linea) => request(app).post('/api/csp-informe').set('Host', 'h').set('Content-Type', 'application/csp-report')
      .send(JSON.stringify({ 'csp-report': { 'document-uri': 'http://h/', 'effective-directive': 'script-src-attr', 'blocked-uri': 'inline', 'source-file': 'http://h/js/a.js', 'line-number': linea, 'column-number': 0 } }));
    await enviar(99999); // nueva: no cabe
    await enviar(7); // ya existe: suma
    assert.equal(db.prepare('SELECT COUNT(*) c FROM csp_infracciones').get().c, csp.MAX_CLAVES_DIA);
    assert.equal(db.prepare('SELECT n FROM csp_infracciones WHERE linea = 7').get().n, 2);
  })();
});

test('S8: los días de hace más de 90 se borran solos', async () => {
  limpiar();
  db.prepare("INSERT INTO csp_infracciones VALUES ('2020-01-01', 'informe', 'script-src-attr', 'inline', '/', '-', 0, 0, 5)").run();
  // El contador limpia una vez por día y por proceso: en este proceso ya limpió hoy; se prueba con uno nuevo.
  const contar = require('express')();
  csp.montar(contar, db);
  await request(contar).post('/api/csp-informe').set('Host', 'h').set('Content-Type', 'application/csp-report')
    .send(JSON.stringify({ 'csp-report': { 'document-uri': 'http://h/', 'effective-directive': 'script-src-attr', 'blocked-uri': 'inline' } }));
  assert.deepEqual(filas().map((f) => f.dia), [csp.diaColombia()]);
});

test('S8: el resumen lo ve solo el administrador completo', async () => {
  limpiar();
  db.prepare("INSERT INTO csp_infracciones VALUES (?, 'informe', 'script-src-attr', 'inline', '/', '/js/a.js', 3, 1, 4)").run(csp.diaColombia());
  const admin = await tokenFor('admin', MASTER_PASSWORD);
  const r = await request(app).get('/api/seguridad/csp-informe?dias=7').set('Authorization', `Bearer ${admin}`);
  assert.equal(r.status, 200);
  assert.equal(r.body.dias, 7);
  assert.equal(r.body.total, 4);
  assert.equal(r.body.filas[0].archivo, '/js/a.js');
  const aux = await tokenFor('lrios', SEED.lrios);
  assert.equal((await request(app).get('/api/seguridad/csp-informe').set('Authorization', `Bearer ${aux}`)).status, 403);
  assert.equal((await request(app).get('/api/seguridad/csp-informe')).status, 401);
});

test('S8: rutaPropia y queSeBloqueo no dejan pasar nada que no sea una ruta de este sitio o una palabra', () => {
  assert.equal(csp.rutaPropia('http://h/a/b.js?x=1#y', 'h'), '/a/b.js');
  assert.equal(csp.rutaPropia('http://h/a%20b', 'h'), 'externo');
  assert.equal(csp.rutaPropia('javascript:alert(1)', 'h'), 'externo');
  assert.equal(csp.rutaPropia('', 'h'), '');
  assert.equal(csp.rutaPropia(42, 'h'), '');
  assert.equal(csp.queSeBloqueo('INLINE', 'h'), 'inline');
  assert.equal(csp.queSeBloqueo('data:text/html,<b>', 'h'), 'data');
  assert.equal(csp.queSeBloqueo('http://h/js/x.js', 'h'), 'propio');
  assert.equal(csp.queSeBloqueo('https://otro/x.js', 'h'), 'externo');
  assert.equal(csp.normalizar({ 'csp-report': { 'line-number': -3, 'column-number': 'x' } }, 'h').linea, 0);
});
