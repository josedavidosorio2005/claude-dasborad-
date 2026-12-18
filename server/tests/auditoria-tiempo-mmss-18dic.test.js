// auditoría-tiempo-mmss-18dic.test.js — auditoría del 18/12/2026 (Aurora › Tráfico › ASA y ATA › Ver datos): un tiempo de
// 119,58 s salía «1:60» porque los minutos se cortaban antes de redondear los segundos. Ahora se redondean primero los
// segundos totales: «2:00». Mismo arreglo en los 4 formateadores mm:ss de la pantalla (Tráfico, tableros genéricos y gráficas).
'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const JS = path.join(__dirname, '..', '..', 'public', 'js');
const leer = (f) => fs.readFileSync(path.join(JS, f), 'utf8');

test('ningún formateador mm:ss redondea los segundos después de cortar los minutos', () => {
  const malos = [];
  for (const f of fs.readdirSync(JS).filter((x) => x.endsWith('.js'))) {
    leer(f).split('\n').forEach((l, i) => { if (/Math\.round\(\s*[\w.]+\s*%\s*60\s*\)/.test(l)) malos.push(f + ':' + (i + 1)); });
  }
  assert.deepEqual(malos, []);
});

test('119,58 s es «2:00» (no «1:60»); y los demás casos siguen igual', () => {
  const src = leer('trafico.js');
  const i = src.indexOf('function _traficoFmtTiempoMMSS(v){');
  const ctx = {};
  vm.runInNewContext(src.slice(i, src.indexOf('\n}\n', i) + 2) + '\nthis.f=_traficoFmtTiempoMMSS;', ctx);
  assert.equal(ctx.f(119.58), '2:00');
  assert.equal(ctx.f(59.5), '1:00');
  assert.equal(ctx.f(59.4), '0:59');
  assert.equal(ctx.f(125), '2:05');
  assert.equal(ctx.f(0), '0:00');
  assert.equal(ctx.f(null), '—');
  // Los otros 3 usan la misma cuenta.
  for (const [f, n] of [['dashboard-generic.js', 2], ['charts.js', 1]]) {
    assert.equal((leer(f).match(/var t=Math\.round\(\w\), m=Math\.floor\(t\/60\), s=t%60;/g) || []).length, n, f);
  }
});
