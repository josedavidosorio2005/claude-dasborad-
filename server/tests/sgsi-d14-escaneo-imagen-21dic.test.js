// sgsi-d14-escaneo-imagen-21dic.test.js — SGSI D14: la CI escanea la imagen de Docker en los PR y SOLO avisa (OK del
// usuario, 21/12/2026). Sin Docker: se prueba el script con respuestas falsas y sin el programa `docker`.
'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');
const RAIZ = path.join(__dirname, '..', '..');
const SCRIPT = path.join(RAIZ, '.github', 'scripts', 'escanear-imagen.js');
const E = require(SCRIPT);
const V = (id, sev, fixed, pkg) => ({ VulnerabilityID: id, PkgName: pkg || 'libx', InstalledVersion: '1.0', FixedVersion: fixed, Severity: sev });

test('ci.yml: el escaneo va al final de docker-build, solo en los PR, sin secretos', () => {
  const ci = fs.readFileSync(path.join(RAIZ, '.github', 'workflows', 'ci.yml'), 'utf8').replace(/\r\n/g, '\n');
  const paso = ci.match(/ {6}- name: Fallas conocidas en la imagen \(solo avisa\)\n(?: {8}.*\n?)+/);
  assert.ok(paso);
  assert.match(paso[0], /if: github\.event_name == 'pull_request'\n\s+run: node \.github\/scripts\/escanear-imagen\.js inconexion:ci/);
  assert.doesNotMatch(paso[0], /secrets|env:/);
  assert.ok(ci.indexOf(paso[0]) > ci.indexOf('- name: Smoke test del contenedor'));
});

test('Trivy fijado por digest, sin el socket de Docker ni privilegios', () => {
  const s = fs.readFileSync(SCRIPT, 'utf8');
  assert.match(E.DIGEST, /^sha256:[0-9a-f]{64}$/);
  assert.doesNotMatch(s, /docker\.sock|trivy:(latest|\d)/);
  assert.match(s, /'--cap-drop', 'ALL'/);
  assert.match(s, /:\/imagen\.tar:ro/);
});

test('fallas: solo altas y críticas con arreglo, sin repetir y las críticas primero', () => {
  const l = E.fallas({ Results: [{ Vulnerabilities: [V('CVE-1', 'HIGH', '1.1'), V('CVE-1', 'HIGH', '1.1'), V('CVE-2', 'HIGH', ''), V('CVE-3', 'LOW', '2')] }, {}, { Vulnerabilities: [V('CVE-4', 'CRITICAL', '3', 'zlib')] }] });
  assert.deepEqual(l.map((f) => [f.id, f.gravedad]), [['CVE-4', 'crítica'], ['CVE-1', 'alta']]);
  assert.match(E.informe(l).aviso, /^::warning .*1 críticas y 1 altas/);
  assert.match(E.informe(l).resumen, /\| crítica \| zlib \| 1\.0 \| 3 \| CVE-4 \|/);
});

test('una respuesta que no se entiende dice «no se pudo escanear», nunca 0 fallas', () => {
  for (const x of [null, {}, 'x', { Results: null }]) assert.equal(E.fallas(x), null);
  assert.match(E.informe(null).aviso, /No se pudo escanear/);
  assert.match(E.informe([]).aviso, /0 fallas/);
});

test('sin Docker el script avisa y termina en 0: no bloquea el merge', () => {
  const r = spawnSync(process.execPath, [SCRIPT, 'inconexion:ci'], { encoding: 'utf8', env: { PATH: '', Path: '', TEMP: process.env.TEMP, TMP: process.env.TMP } });
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /::warning .*No se pudo escanear/);
});
