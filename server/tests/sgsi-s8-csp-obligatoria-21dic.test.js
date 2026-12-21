// sgsi-s8-csp-obligatoria-21dic.test.js — SGSI S8 (21/12/2026, OK del usuario): la CSP estricta (ningún manejador en línea)
// es obligatoria, y csp-modo.js la devuelve a «solo informe» sin tocar código: CSP_ESTRICTA=0 (SSM, se relee cada minuto) o
// PUT /api/seguridad/csp-modo (administrador completo).
'use strict';
const { test, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { app, db, request, tokenFor, cleanup, MASTER_PASSWORD, SEED } = require('./helpers');
const modo = require('../csp-modo');
after(() => cleanup && cleanup());

const directivas = (h) => Object.fromEntries(h.split(';').map((d) => d.trim().split(/\s+/)).map(([k, ...v]) => [k, v]));
const cabeceras = async (ruta = '/') => {
  const h = (await request(app).get(ruta)).headers;
  return { ob: directivas(h['content-security-policy']), ro: h['content-security-policy-report-only'] };
};
const esEstricta = ({ ob, ro }) => {
  assert.deepEqual(ob['script-src-attr'], ["'none'"]);
  assert.ok(!ob['script-src'].includes("'unsafe-inline'"));
  assert.deepEqual(ob['report-uri'], ['/api/csp-informe']);
  assert.equal(ro, undefined, 'no se manda dos veces');
};
const esInforme = ({ ob, ro }) => {
  assert.deepEqual(ob['script-src-attr'], ["'unsafe-inline'"]);
  assert.deepEqual(directivas(ro)['script-src-attr'], ["'none'"]);
};

test('sin interruptores, la CSP estricta es obligatoria en la página y en las de Gestión Humana', async () => {
  for (const r of ['/', '/gestion-humana/talento-humano.html', '/gestion-humana/inventario.html']) esEstricta(await cabeceras(r));
});

test('CSP_ESTRICTA: solo «0» la pasa a informe; si no existe vuelve a obligatoria; si SSM falla, sigue lo último', async () => {
  await modo.refrescar(async () => ' 0 ');
  esInforme(await cabeceras());
  assert.equal(await modo.refrescar(async () => { throw new Error('SSM caído'); }), false);
  esInforme(await cabeceras());
  for (const v of [undefined, '1', '', 'no']) { await modo.refrescar(async () => v); esEstricta(await cabeceras()); }
});

test('el administrador la revierte y la vuelve a poner al instante; queda guardado y en el Historial', async () => {
  const admin = await tokenFor('admin', MASTER_PASSWORD);
  const poner = (m, t = admin) => request(app).put('/api/seguridad/csp-modo').set('Authorization', `Bearer ${t}`).send({ modo: m });
  const r = await poner('informe');
  assert.deepEqual([r.status, r.body.modo, r.body.porAdministrador], [200, 'informe', true]);
  esInforme(await cabeceras());
  assert.equal(db.prepare("SELECT valor FROM app_config WHERE clave = 'cspModo'").get().valor, 'informe', 'sobrevive a un reinicio');
  assert.equal((await poner('obligatoria')).body.modo, 'obligatoria');
  esEstricta(await cabeceras());
  assert.equal(db.prepare("SELECT COUNT(*) c FROM historial WHERE accion = 'CSP_MODO'").get().c, 2);
  // El parámetro de SSM manda aunque el administrador la tenga obligatoria.
  await modo.refrescar(async () => '0');
  assert.equal((await poner('obligatoria')).body.modo, 'informe');
  await modo.refrescar(async () => undefined);
  assert.equal((await poner('otra')).status, 400);
  assert.equal((await poner('informe', await tokenFor('lrios', SEED.lrios))).status, 403);
  assert.equal((await request(app).put('/api/seguridad/csp-modo').send({ modo: 'informe' })).status, 401);
  esEstricta(await cabeceras());
  const inf = await request(app).get('/api/seguridad/csp-informe').set('Authorization', `Bearer ${admin}`);
  assert.equal(inf.body.modo, 'obligatoria');
});

test('no queda ningún manejador en línea en lo que se sirve (la CSP estricta lo bloquearía)', () => {
  const malos = [];
  const re = /(^|[^\w-])on(click|dblclick|change|input|key\w+|submit|reset|load|error|focus\w*|blur|paste|copy|drop|drag\w*|mouse\w+|pointer\w+|touch\w+|scroll|toggle|wheel) *= *(\\?["'`]|\$\{)|setAttribute\(['"]on|\beval\(|new Function\(/;
  (function ver(dir) {
    for (const f of fs.readdirSync(dir, { withFileTypes: true })) {
      const p = path.join(dir, f.name);
      if (f.isDirectory()) { if (f.name !== 'vendor') ver(p); continue; }
      if (!/\.(html|js|svg)$/.test(f.name)) continue;
      fs.readFileSync(p, 'utf8').split('\n').forEach((l, i) => { if (!/^\s*(\/\/|\*|<!--)/.test(l) && re.test(l)) malos.push(`${f.name}:${i + 1}`); });
    }
  })(path.join(__dirname, '..', '..', 'public'));
  assert.deepEqual(malos, []);
});
