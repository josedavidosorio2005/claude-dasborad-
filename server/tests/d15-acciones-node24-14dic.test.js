// d15-acciones-node24-14dic.test.js — revisión del 11/12/2026 (D15): las acciones de los workflows van fijadas a SHA
// (Fase 109) y en una versión que corre en Node 24 (las v4 de checkout, setup-node y configure-aws-credentials, la v7 de
// github-script y la v4 de upload-artifact eran de Node 20, que GitHub retiró). Solo lee los .yml del repo.
'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

const RAIZ = path.join(__dirname, '..', '..', '.github');
function ymls(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? ymls(path.join(dir, e.name)) : /\.ya?ml$/.test(e.name) ? [path.join(dir, e.name)] : []));
}
// Versión mayor mínima que corre en Node 24.
const MINIMA = { 'actions/checkout': 5, 'actions/setup-node': 5, 'actions/upload-artifact': 6, 'actions/github-script': 8, 'aws-actions/configure-aws-credentials': 6 };

test('D15: cada acción de terceros fijada a SHA con su versión, y ninguna en una versión de Node 20', () => {
  const usos = [];
  for (const f of ymls(RAIZ)) {
    for (const linea of fs.readFileSync(f, 'utf8').split(/\r?\n/)) {
      const m = linea.match(/^\s*-?\s*uses:\s*([^\s#]+)(.*)$/);
      if (!m || m[1].startsWith('./')) continue;
      usos.push({ f: path.relative(RAIZ, f), ref: m[1], resto: m[2] });
    }
  }
  assert.ok(usos.length >= 25, 'se leyeron los usos (' + usos.length + ')');
  for (const u of usos) {
    const [accion, sha] = u.ref.split('@');
    assert.match(sha || '', /^[0-9a-f]{40}$/, u.f + ': ' + u.ref + ' no está fijada a un SHA');
    const v = (u.resto.match(/#\s*v(\d+)/) || [])[1];
    assert.ok(v, u.f + ': ' + accion + ' sin el comentario de versión');
    if (MINIMA[accion]) assert.ok(Number(v) >= MINIMA[accion], u.f + ': ' + accion + ' v' + v + ' es de Node 20 (mínimo v' + MINIMA[accion] + ')');
  }
});
