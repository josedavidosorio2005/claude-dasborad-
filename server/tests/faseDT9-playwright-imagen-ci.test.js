// faseDT9-playwright-imagen-ci.test.js — Playwright 1.65.2 (deuda técnica, 05/12/2026). El job `pantallas` de CI
// corre en la imagen oficial de Playwright, que trae los navegadores de SU versión: si el paquete del lock y la
// imagen no son la misma versión, el job falla al abrir el navegador. Esta prueba lo avisa antes, y exige que la
// imagen siga fijada por digest (un tag como v1.64.1-noble se reconstruye y cambia de digest).
'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

const RAIZ = path.join(__dirname, '..', '..');

test('la imagen del job pantallas está fijada por digest y es la misma versión que playwright en el lock', () => {
  const ci = fs.readFileSync(path.join(RAIZ, '.github', 'workflows', 'ci.yml'), 'utf8');
  const imagenes = [...ci.matchAll(/^\s*image:\s*(\S+)(.*)$/gm)];
  const pw = imagenes.filter((m) => m[1].startsWith('mcr.microsoft.com/playwright'));
  assert.equal(pw.length, 1, 'una sola imagen de Playwright en ci.yml');
  const [, ref, resto] = pw[0];
  assert.match(ref, /^mcr\.microsoft\.com\/playwright@sha256:[0-9a-f]{64}$/, 'fijada por digest, nunca por tag');
  const tag = /#\s*v(\d+\.\d+\.\d+)-noble\s*$/.exec(resto);
  assert.ok(tag, 'el comentario dice el tag de la imagen (vX.Y.Z-noble)');

  const lock = JSON.parse(fs.readFileSync(path.join(RAIZ, 'server', 'package-lock.json'), 'utf8'));
  const enLock = lock.packages['node_modules/playwright'].version;
  assert.equal(lock.packages['node_modules/playwright-core'].version, enLock, 'playwright y playwright-core iguales');
  assert.equal(tag[1], enLock, 'imagen de CI y paquete del lock: misma versión');
  assert.equal(lock.packages['node_modules/playwright'].dev, true, 'solo para pruebas: no entra a la imagen de producción');
});
