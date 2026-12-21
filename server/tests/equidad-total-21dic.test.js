// equidad-total-21dic.test.js — pedido de Edwin (21/12/2026): botón «Total» en Equidad profesionales, que suma Pólizas +
// Medicina prepagada + Particulares y lo muestra en las mismas gráficas. La app corre aquí en una VM con un DOM mínimo.
// Datos INVENTADOS.
'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { eqCrearApp } = require('../../public/js/orlant-equidad-app.js');
const { EQ_TOTAL, aplicarTotal } = require('../../scripts/orlant/eq-total');

const RAIZ = path.join(__dirname, '..', '..');
const f = (prof, fecha, ent, sede) => ({ sede: sede || 'SEDE UNO', esp: 'ESP A', prof, fecha, ent: ent || '' });
const ESTADO = { grupos: [
  { id: 'polizas', conEntidad: true, filas: [f('ANA PÉREZ', '2031-04-01', 'POLIZA X'), f('ANA PÉREZ', '2031-04-02', 'POLIZA X'), f('BETO', '2031-04-02', 'POLIZA Y'), f('BETO', '2031-03-02', 'POLIZA Y')] },
  { id: 'prepagada', conEntidad: true, filas: [f('ana  perez', '2031-04-03', 'PREPAGADA Z', 'Sede Uno')] },
  { id: 'particulares', conEntidad: false, filas: [f('Beto', '2031-04-04'), f('CARLA', '2031-04-04')] },
] };

function abrir(estado) {
  const els = {};
  const el = (s) => els[s] || (els[s] = { innerHTML: '', style: {}, set onclick(v) { this._c = v; } });
  const botones = [];
  const ROOT = { querySelector: el, querySelectorAll: () => botones };
  const app = eqCrearApp(ROOT, {});
  app.aplicar(estado || ESTADO);
  app.render();
  return { app, els };
}

test('«Total» es el cuarto botón y suma las tres bases con el mismo filtro de mes', () => {
  const { app, els } = abrir();
  assert.deepEqual([...els['#tabs'].innerHTML.matchAll(/data-t="(\w+)">([^<]+)</g)].map((m) => m[2]), ['Pólizas', 'Medicina prepagada', 'Particulares', 'Total']);
  app.state.active = 'total'; app.render();
  const T = app.state.tabs.total;
  assert.equal(T.rows.length, 7);
  assert.equal(T.f.mes, '2031-04', 'arranca en el último mes, como las otras');
  const suma = ['poliza', 'base2', 'base3'].reduce((n, id) => n + app.state.tabs[id].rows.filter((r) => r.fecha.startsWith('2031-04')).length, 0);
  assert.equal(app.filtered(T).length, suma);
  assert.match(els['#main'].innerHTML, /Suma de Pólizas <b>3<\/b> \+ Medicina prepagada <b>1<\/b> \+ Particulares <b>2<\/b> = <b>6<\/b> citas en el filtro/);
  T.f.mes = ''; app.render();
  assert.match(els['#main'].innerHTML, /= <b>7<\/b> citas en el filtro/);
});

test('un profesional (o sede) de varias bases cuenta una vez, con la suma de sus citas', () => {
  const { app, els } = abrir();
  app.state.active = 'total'; app.render();
  const T = app.state.tabs.total;
  const porProf = app.filtered(T).reduce((o, r) => { o[r.prof] = (o[r.prof] || 0) + 1; return o; }, {});
  assert.deepEqual(porProf, { 'ANA PÉREZ': 3, BETO: 2, CARLA: 1 });
  assert.deepEqual([...new Set(T.rows.map((r) => r.sede))], ['SEDE UNO']);
  assert.match(els['#chart'].innerHTML, /ANA PÉREZ: 3 citas/, 'la misma gráfica');
  assert.match(els['#main'].innerHTML, /Mapa de calor/);
});

test('Particulares sale con su nombre en «Citas por entidad» y las tres bases no cambian', () => {
  const { app } = abrir();
  const T = app.state.tabs.total;
  assert.equal(T.rows.filter((r) => r.ent === 'PARTICULARES').length, 2);
  assert.equal(app.state.tabs.base3.conEntidad, false);
  assert.ok(app.state.tabs.base3.rows.every((r) => r.ent === '' && !('base' in r)));
  assert.equal(app.state.active, 'poliza', 'abre como siempre, en Pólizas');
});

test('si a una base le falta el mes, la línea lo deja ver (0 citas); sin ninguna base, el aviso de siempre', () => {
  const { app, els } = abrir({ grupos: ESTADO.grupos.slice(0, 2).concat([{ id: 'particulares', conEntidad: false, filas: [] }]) });
  app.state.active = 'total'; app.render();
  assert.match(els['#main'].innerHTML, /Particulares <b>0<\/b>/);
  const v = abrir({ grupos: [] });
  v.app.state.active = 'total'; v.app.render();
  assert.match(v.els['#main'].innerHTML, /aún no tiene base/);
});

test('el cambio vive en el generador (el archivo generado no se edita a mano)', () => {
  const app = fs.readFileSync(path.join(RAIZ, 'public', 'js', 'orlant-equidad-app.js'), 'utf8').replace(/\r\n/g, '\n');
  for (const [, despues] of EQ_TOTAL) assert.equal(app.split(despues).length, 2, despues.slice(0, 60));
  assert.match(fs.readFileSync(path.join(RAIZ, 'scripts', 'orlant', 'generar-equidad.js'), 'utf8'), /require\('\.\/eq-total'\)\.aplicarTotal\(app\)/);
  // Volver a aplicarlo falla (no se duplica): el texto de antes ya no está.
  const antes = EQ_TOTAL.reduceRight((s, [a, d]) => s.replace(d, () => a), app);
  assert.equal(aplicarTotal(antes), app);
});
