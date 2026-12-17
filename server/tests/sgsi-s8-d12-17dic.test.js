// sgsi-s8-d12-17dic.test.js — revisión del SGSI, hallazgos bajos (17/12/2026).
// S8 (primera etapa): un <script> en línea solo corre si está en index.html (por su huella). D12: la imagen compila
// better-sqlite3 en vez de bajar un binario sin comprobar su huella.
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

test('S8: los onclick siguen funcionando y el resto de la política no cambió', async () => {
  const d = directivas(await request(app).get('/'));
  assert.deepEqual(d['script-src-attr'], ["'unsafe-inline'"]);
  assert.deepEqual(d['script-src'], ["'self'", "'unsafe-inline'"], 'respaldo para navegadores viejos');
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

test('D12: la imagen compila better-sqlite3 y el build falla si no compiló', () => {
  const docker = fs.readFileSync(path.join(RAIZ, 'server', 'Dockerfile'), 'utf8').replace(/\r\n/g, '\n');
  const deps = docker.slice(docker.indexOf(' AS deps'), docker.indexOf(' AS runtime'));
  const env = deps.indexOf('npm_config_build_from_source=true npm_config_nodedir=/usr/local');
  assert.ok(env > 0 && env < deps.indexOf('RUN npm ci'), 'se pide compilar antes de instalar');
  assert.match(deps, /&& test -f node_modules\/better-sqlite3\/build\/config\.gypi/);
});
