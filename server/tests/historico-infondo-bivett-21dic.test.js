// historico-infondo-bivett-21dic.test.js — histórico de Infondo y Clínica Bivett (21/12/2026) con el backfill de lista cerrada: solo Flujo y
// CDR, mes por mes y solo si el mes está vacío. Token, servidor y datos INVENTADOS; Wolkvox es FALSO.
'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { db } = require('./helpers');
const auto = require('../wolkvox-auto');
const D = require('../wolkvox-destinos');

const AHORA = new Date('2026-12-21T20:00:00Z');
const ENV = { NODE_ENV: 'test', WOLKVOX_INFONDO_TOKEN: 'FALSO', WOLKVOX_INFONDO_SERVIDOR: 'falsoinf', WOLKVOX_BIVETT_TOKEN: 'FALSO', WOLKVOX_BIVETT_SERVIDOR: 'falsobiv' };
const MESES = Object.keys(D.BACKFILL.infondo_real);
function correr(clave, mes, extra) {
  const id = clave === 'infondo_real' ? '4157' : '4343', log = [];
  const fetchImpl = async (url) => {
    const u = new URL(url), api = u.searchParams.get('api'), i = u.searchParams.get('date_ini').slice(0, 8), f = u.searchParams.get('date_end').slice(0, 8);
    log.push(api + ' ' + i + '-' + f);
    if (extra && extra.rechaza && api === 'cdr_1' && i <= extra.rechaza && f >= extra.rechaza) return { status: 404, json: async () => ({ code: 404, msg: 'Validate dates entered' }) };
    const d = i.slice(0, 4) + '-' + i.slice(4, 6) + '-' + i.slice(6);
    const data = api === 'skill_1' ? [{ skill_id: id, skill_name: 'LINEA DE ENTRADA', inbound_calls: '4', answer_calls: '3', abandon_calls: '1', asa: '2' }]
      : [{ agent_id: '1', agent_name: 'AGENTE INVENTADO H21', description_cod_act: 'INFORMACION', skill_name: 'LINEA DE ENTRADA', skill_id: id, type_interaction: 'inbound', date: d + ' 10:00:00', time_seg: 60, cod_act: '1', telephone: '3000000055' }];
    return { status: 200, json: async () => ({ code: 200, msg: 'ok', data }) };
  };
  const p = auto.rellenarBackfill(Object.assign({ db, env: ENV, ahora: AHORA, mes, modulo: 'todos', destino: D.DESTINOS[clave], fetchImpl, logEvent: () => {}, dormir: async () => {}, leerInterruptor: async () => true, leerValor: async () => 'flujo,cdr' }, extra || {}));
  return p.then((r) => ({ r, log }));
}
const flujo = (c, mes) => db.prepare('SELECT fecha, totalLlamadas t, ahtSegundos a, archivoNombre o FROM calidad_nivel_servicio_diario WHERE campana = ? AND substr(fecha, 1, 7) = ? ORDER BY fecha').all(c, mes);

test('lista cerrada: solo flujo y cdr, hasta noviembre; el corte de la consulta diaria no cambia', () => {
  for (const k of ['infondo_real', 'bivett_real']) {
    assert.ok(MESES.length && MESES.every((m) => m < '2026-12'));
    assert.deepEqual(Object.keys(D.BACKFILL[k]), MESES);
    for (const m of MESES) assert.deepEqual([...D.BACKFILL[k][m]], ['flujo', 'cdr']);
    assert.equal(D.backfillPermitido(D.DESTINOS[k], '2026-01'), false);
    assert.equal(D.DESTINOS[k].desdeMes, '2026-12');
  }
});

test('un mes de 30 días: 30 consultas de skill_1 y 5 de cdr_1, nunca skill_7; no se repite', async () => {
  for (const [k, c] of [['infondo_real', 'INFONDO'], ['bivett_real', 'CLINICA BIVETT']]) {
    const { r, log } = await correr(k, '2026-11');
    assert.equal(r.estado, 'ok', JSON.stringify(r));
    assert.deepEqual([r.consultas, log.filter((x) => x.startsWith('skill_1 ')).length, log.filter((x) => x.startsWith('cdr_1 ')).length], [35, 30, 5]);
    const f = flujo(c, '2026-11');
    assert.equal(f.length, 30);
    assert.ok(f.every((x) => x.t === 4));
    const otra = await correr(k, '2026-11');
    assert.equal(otra.log.length, 0, 'el mes ya tiene datos: no se consulta');
  }
});

test('una carga manual no se toca, y con el interruptor apagado no consulta', async () => {
  db.prepare("INSERT INTO calidad_nivel_servicio_diario (campana, fecha, skillName, totalLlamadas, contestadas, archivoNombre, createdAt) VALUES ('INFONDO', '2026-10-05', 'LINEA DE ENTRADA', 9, 9, 'Carga manual H21', 'x')").run();
  const { r, log } = await correr('infondo_real', '2026-10');
  assert.equal(r.partes[0].estado, 'con_datos');
  assert.ok(!log.some((x) => x.startsWith('skill_1')));
  assert.deepEqual(flujo('INFONDO', '2026-10').map((x) => [x.t, x.a, x.o]), [[9, null, 'Carga manual H21']], 'ni sus llamadas ni su AHT');
  const ap = await correr('bivett_real', '2026-10', { leerInterruptor: async () => false });
  assert.deepEqual([ap.r.estado, ap.log.length], ['apagada', 0]);
});

test('julio de Bivett: el 01/07, que Wolkvox rechaza en cdr_1, se salta solo; el resto del mes se guarda', async () => {
  const { r, log } = await correr('bivett_real', '2026-07', { rechaza: '20260701' });
  assert.equal(r.estado, 'ok', JSON.stringify(r));
  assert.equal(log.filter((x) => x.startsWith('cdr_1')).length, 12, 'los 5 tramos y los 7 días del primero');
  assert.equal(r.consultas, 43);
  const f = flujo('CLINICA BIVETT', '2026-07');
  assert.equal(f.length, 31, 'el Flujo tiene los 31 días');
  assert.equal(f[0].a, null, 'el 01/07 queda sin TMO: no se inventa');
  assert.equal(db.prepare("SELECT COUNT(*) n FROM tipificaciones WHERE campana = 'CLINICA BIVETT' AND fecha LIKE '2026-07-01%'").get().n, 0);
  assert.equal(db.prepare("SELECT COUNT(*) n FROM tipificaciones WHERE campana = 'CLINICA BIVETT' AND fecha LIKE '2026-07-02%'").get().n, 1);
});
