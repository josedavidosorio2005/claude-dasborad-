// s9-health-sin-bcrypt-14dic.test.js — revisión del 11/12/2026 (S9): /api/health es público y ya no dice cuánto tarda
// bcrypt. Sigue con ok, buildId y version (CLAUDE.md: el monitor y el aviso de versión vieja los usan).
'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { request, app } = require('./helpers');
const contrasenas = require('../contrasenas');

test('S9: /api/health responde solo ok, buildId y version (sin bcrypt), también después de medir', async () => {
  await contrasenas.medirCosto(1);
  const r = await request(app).get('/api/health');
  assert.equal(r.status, 200);
  assert.deepEqual(Object.keys(r.body).sort(), ['buildId', 'ok', 'version']);
  assert.equal(r.body.ok, true);
  assert.equal(r.body.version, require('../package.json').version);
  assert.match(String(r.body.buildId), /^\d+$/);
  assert.ok(!JSON.stringify(r.body).includes('costo') && !JSON.stringify(r.body).includes('muestras'));
});
