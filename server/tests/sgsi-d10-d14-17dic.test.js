// sgsi-d10-d14-17dic.test.js — revisión del SGSI. D10: sin workflows de un solo uso que escriban o borren en producción.
// D14: Dependabot y `npm audit` en los PR.
'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const RAIZ = path.join(__dirname, '..', '..');
const leer = (...p) => fs.readFileSync(path.join(RAIZ, ...p), 'utf8').replace(/\r\n/g, '\n');

test('D10: no queda ningún workflow de una fase puntual, ni los scripts que corrían', () => {
  const flujos = fs.readdirSync(path.join(RAIZ, '.github', 'workflows'));
  assert.deepEqual(flujos.filter((f) => /fase\d+/i.test(f)), [], 'un workflow de un solo uso se retira al terminar');
  for (const f of ['limpieza-fase115-residuo-trafico.js', 'escaneo-fase115-residuos-prueba.js', 'fase134-inventario-produccion.js']) {
    assert.equal(fs.existsSync(path.join(RAIZ, 'server', 'scripts', f)), false, f);
  }
});

test('D14: la CI revisa las vulnerabilidades de producción en los PR, y en main no frena el deploy', () => {
  const ci = leer('.github', 'workflows', 'ci.yml');
  const paso = /- name: Vulnerabilidades conocidas[^\n]*\n\s+if: github\.event_name == 'pull_request'\n\s+run: npm audit --omit=dev --audit-level=high\n/;
  assert.match(ci, paso);
  assert.ok(ci.search(paso) < ci.indexOf('- name: Ejecutar pruebas'), 'dentro del job obligatorio, test (24)');
  assert.doesNotMatch(ci, /continue-on-error/);
});

test('D14: Dependabot cubre npm y las acciones, sin versiones mayores ni playwright', () => {
  const d = leer('.github', 'dependabot.yml');
  assert.match(d, /^version: 2$/m);
  assert.deepEqual([...d.matchAll(/package-ecosystem: (\S+)\n\s+directory: (\S+)/g)].map((m) => [m[1], m[2]]), [['npm', '/server'], ['github-actions', '/']]);
  assert.match(d, /dependency-name: "\*"\n\s+update-types: \["version-update:semver-major"\]/);
  assert.match(d, /dependency-name: playwright\n/);
});
