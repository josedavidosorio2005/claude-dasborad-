// sgsi-s8-d12-17dic.test.js — revisión del SGSI, hallazgos bajos (17/12/2026).
// S8 (primera etapa): un <script> en línea solo corre si está en index.html (por su huella). D12: la imagen compila
// better-sqlite3 en vez de bajar un binario sin comprobar su huella (desde el 21/12, la 13 lo trae en el paquete).
'use strict';
const { test, after } = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const request = require('supertest');
const { app, cleanup } = require('./helpers');
const RAIZ = path.join(__dirname, '..', '..');
after(() => cleanup && cleanup());

const directivas = (res) => Object.fromEntries(res.headers['content-security-policy'].split(';').map((d) => d.trim().split(/\s+/)).map(([k, ...v]) => [k, v]));

test('S8: los <script> en línea de la página son justo los que la política permite', async () => {
  const res = await request(app).get('/');
  const d = directivas(res);
  // Lo que de verdad recibe el navegador (index.html se transforma al servirlo).
  const enLinea = [...res.text.replace(/\r\n?/g, '\n').matchAll(/<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/g)].map((m) => m[1]);
  assert.ok(enLinea.length >= 1);
  assert.deepEqual(d['script-src-elem'], ["'self'", ...enLinea.map((s) => `'sha256-${crypto.createHash('sha256').update(s).digest('base64')}'`)]);
  assert.ok(!d['script-src-elem'].includes("'unsafe-inline'"));
});

test('S8: ningún manejador en línea (obligatoria desde el 21/12/2026) y el resto de la política no cambió', async () => {
  const d = directivas(await request(app).get('/'));
  assert.deepEqual(d['script-src-attr'], ["'none'"]);
  assert.deepEqual(d['script-src'], d['script-src-elem'], 'respaldo para navegadores viejos: solo los propios y las huellas');
  assert.deepEqual(d['object-src'], ["'none'"]);
  assert.deepEqual(d['frame-ancestors'], ["'self'"]);
});

test('S8: ninguna otra página ni archivo JS trae un <script> en línea ni un enlace javascript:', () => {
  const malos = [];
  (function ver(dir) {
    for (const f of fs.readdirSync(dir, { withFileTypes: true })) {
      const p = path.join(dir, f.name);
      if (f.isDirectory()) { if (f.name !== 'vendor') ver(p); continue; }
      if (!/\.(html|js)$/.test(f.name) || p === path.join(RAIZ, 'public', 'index.html')) continue;
      const s = fs.readFileSync(p, 'utf8').split('\n').filter((l) => !/^\s*(\/\/|\*)/.test(l)).join('\n');
      if (/<script(?![^>]*\bsrc=)[^>]*>|(href|src|action)=\\?["']javascript:/i.test(s)) malos.push(path.relative(RAIZ, p));
    }
  })(path.join(RAIZ, 'public'));
  assert.deepEqual(malos, []);
});

// D12, segunda parte (21/12/2026, OK del usuario): better-sqlite3 13 trae el binario dentro del paquete (huella en el lock),
// sin prebuild-install ni script de instalación; la imagen no compila ni baja nada y falla si no usa el binario incluido.
test('D12: better-sqlite3 13 sin prebuild-install; el binario viene en el paquete con su huella', () => {
  const lock = require(path.join(RAIZ, 'server', 'package-lock.json'));
  const b = lock.packages['node_modules/better-sqlite3'];
  assert.match(b.version, /^13\./);
  assert.match(b.integrity, /^sha512-/);
  assert.ok(!b.hasInstallScript, 'sin script de instalación');
  assert.deepEqual(Object.keys(b.dependencies || {}), ['node-addon-api']);
  assert.ok(!Object.keys(lock.packages).some((k) => /(^|\/)node_modules\/(prebuild-install|tar-fs)$/.test(k)));
  // El que se carga es el incluido para esta plataforma (en Windows, Linux o macOS), no uno compilado.
  const binding = require(path.join(RAIZ, 'server', 'node_modules', 'better-sqlite3', 'lib', 'binding.js'));
  assert.match(String(binding.getPrebuildPath()), /prebuilds[\\/](win32|linux|darwin)-(x64|arm64)\.node$/);
});

test('D12: npm no corre scripts al instalar (server/.npmrc), así el node-gyp implícito de better-sqlite3 no pide make', () => {
  const npmrc = fs.readFileSync(path.join(RAIZ, 'server', '.npmrc'), 'utf8').split(/\r?\n/).filter((l) => l && !l.startsWith('#'));
  assert.deepEqual(npmrc, ['ignore-scripts=true']);
  // Ninguna dependencia necesita su script de instalación (si una lo necesitara, esto avisa).
  const lock = require(path.join(RAIZ, 'server', 'package-lock.json'));
  assert.deepEqual(Object.keys(lock.packages).filter((k) => lock.packages[k].hasInstallScript), []);
});

test('D12: la imagen instala sin scripts, sin compilar, y el build falla si no usa el binario incluido', () => {
  const docker = fs.readFileSync(path.join(RAIZ, 'server', 'Dockerfile'), 'utf8').replace(/\r\n/g, '\n');
  const deps = docker.slice(docker.indexOf(' AS deps'), docker.indexOf(' AS runtime'));
  assert.ok(!/build_from_source|node-gyp|config\.gypi/.test(deps.replace(/^#.*$/gm, '')), 'nada de compilar');
  assert.match(deps, /RUN npm ci --omit=dev --ignore-scripts/);
  assert.match(deps, /&& test ! -e node_modules\/better-sqlite3\/build/);
  assert.match(deps, /getPrebuildPath\(\)"\)" = "\$PWD\/node_modules\/better-sqlite3\/prebuilds\/\$PLAT\.node"/);
  assert.match(deps, /prepare\('select 1'\)/);
});
