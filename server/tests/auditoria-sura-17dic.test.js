// auditoria-sura-17dic.test.js — Auditoría del 17/12/2026, SURA Televentas:
//  1) una meta que el servidor rechaza (negativa) vuelve a la anterior y no bloquea las siguientes;
//  2) un Excel equivocado (0 registros) no deja en 0 un mes que ya tiene datos.
'use strict';
const { test, before } = require('node:test');
const assert = require('node:assert/strict');
const { app, db, request, tokenFor, MASTER_PASSWORD } = require('./helpers');
const { XLSX, baseVentas } = require('./helpers/sura-sinteticos');
const { stvCrearApp } = require('../../public/js/sura-televentas-app.js');

const URL = '/api/sura-televentas/SURA';
let H;
before(async () => { H = { Authorization: 'Bearer ' + await tokenFor('admin', MASTER_PASSWORD) }; });

// DOM mínimo: cada elemento recuerda lo que se le escribe y sus oyentes; lo demás no hace nada.
function nada() {
  return new Proxy(function () {}, {
    get: (t, k) => (k === Symbol.toPrimitive ? () => '' : k === Symbol.iterator ? function* () {} : k === 'forEach' ? () => {} : k === 'length' ? 0 : nada()),
    set: () => true, apply: () => nada(),
  });
}
function elemento() {
  const p = { value: '', innerHTML: '', textContent: '', hidden: false, dataset: {}, style: {}, oyentes: {} };
  p.addEventListener = (t, f) => { (p.oyentes[t] = p.oyentes[t] || []).push(f); };
  p.querySelectorAll = () => [];
  return new Proxy(p, { get: (t, k) => (k in t ? t[k] : nada()), set: (t, k, v) => { t[k] = v; return true; } });
}

test('una meta rechazada por el servidor vuelve a la anterior y deja guardar las siguientes', async () => {
  const antes = { document: global.document, addEventListener: global.addEventListener, innerWidth: global.innerWidth, innerHeight: global.innerHeight };
  Object.assign(global, { document: nada(), addEventListener() {}, innerWidth: 1440, innerHeight: 900 });
  try {
    const els = {};
    const $ = (id) => els[id] || (els[id] = elemento());
    // El «servidor» es el de verdad: las metas pasan por PUT /config.
    const config = async (clave, valor) => {
      const r = await request(app).put(`${URL}/config/${clave}`).set(H).send({ valor });
      if (r.status !== 200) throw new Error(r.body.error);
    };
    const API = { resumen: async () => ({ config: {}, bases: [] }), config };
    await stvCrearApp({ getElementById: $, querySelector: () => elemento(), querySelectorAll: () => [], addEventListener() {} }, API, () => true).cargar();
    const guardadas = async (clave) => (await request(app).get(`${URL}/resumen`).set(H)).body.config[clave];
    for (const [tabla, dato, clave, msg] of [['mtab', 'mk', 'metas', 'mmsg'], ['matab', 'mi', 'metasI', 'mamsg']]) {
      const escribir = (mes, value) => $(tabla).oyentes.change[0]({ target: { value, dataset: { [dato]: mes, mc: 'odontologico', mf: 'v' } } });
      await escribir('2026-01', '5');
      await escribir('2026-01', '-5');
      assert.match($(msg).textContent, /No se guardó, queda la meta anterior: Una meta no puede ser negativa/);
      await escribir('2026-02', '-1');
      await escribir('2026-03', '7');
      assert.match($(msg).textContent, /Guardado/);
      const m = await guardadas(clave);
      assert.equal(m['2026-01'].odontologico.v, 5);
      assert.equal(m['2026-03'].odontologico.v, 7, 'antes la negativa quedaba en memoria y esta tampoco se guardaba');
      assert.equal((m['2026-02'] && m['2026-02'].odontologico && m['2026-02'].odontologico.v) ?? null, null);
    }
  } finally { Object.assign(global, antes); }
});

test('un Excel sin las columnas o vacío no reemplaza un mes con ventas', async () => {
  global.XLSX = XLSX;
  const doc = global.document;
  global.document = nada();
  const leer = stvCrearApp(nada(), {}, () => false).leer;
  global.document = doc;
  const libro = (filas) => { const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(filas), 'Data'); return XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' }); };
  const subir = (mes, buf, tipo = 'ventas', datos = leer.parseBook(new Uint8Array(buf))) => request(app).post(`${URL}/bases/${tipo}/${mes}`).set(H)
    .send({ archivoNombre: 'prueba.xlsx', archivo: Buffer.from(buf).toString('base64'), datos });
  const registros = (mes) => (db.prepare("SELECT registros r FROM sura_bases WHERE cliente='SURA' AND tipo='ventas' AND mes=?").get(mes) || {}).r;

  const buena = baseVentas({ mes: '2026-02', n: 20, semilla: 3 });
  assert.equal((await subir('2026-02', buena.buf)).status, 201);
  const habia = registros('2026-02');
  assert.ok(habia > 0);
  for (const filas of [[['x', 'y'], [1, 2], [3, 4]], [['estrategia', 'identificacion', 'agente', 'fecha_venta', 'resultado']]]) {
    const r = await subir('2026-02', libro(filas));
    assert.equal(r.status, 400, JSON.stringify(r.body));
    assert.match(r.body.error, /no trae ninguna venta/);
    assert.equal(registros('2026-02'), habia, 'el mes sigue igual');
  }
  assert.equal(db.prepare("SELECT count(*) n FROM sura_versiones WHERE cliente='SURA' AND tipo='ventas' AND mes='2026-02'").get().n, 0);
  const ini = await subir('2026-02', buena.buf, 'inicial', { ids: [], cols: [], sheet: 'Data' });
  assert.equal(ini.status, 400, 'base inicial vacía');
  // Con el mes vacío, la gestión de los primeros días (sin ventas todavía) sí se puede montar.
  const sinVentas = leer.parseBook(new Uint8Array(buena.buf));
  sinVentas.rows = [];
  assert.equal((await subir('2026-03', buena.buf, 'ventas', sinVentas)).status, 201);
});
