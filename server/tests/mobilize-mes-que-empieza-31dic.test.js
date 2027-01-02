// mobilize-mes-que-empieza-31dic.test.js — 31/12/2026 (OK del usuario). El MOBILIZE real pide el mes entero. Un mes que empieza en festivo o fin de semana (enero de 2027:
// festivo, sábado y domingo) no tiene ninguna llamada los primeros días, y Wolkvox puede contestar 404 a sus reportes: Cargar datos decía «la última consulta falló» sin que
// nada fallara. Ahora dice que ese mes todavía no tiene datos. Una falla de verdad (clave, conexión, límite, otro error, o un 404 con llamadas en el mes) sigue saliendo como
// falla. Todo por el programador, como en producción. Wolkvox FALSO y datos INVENTADOS.
'use strict';
const { test, after, mock } = require('node:test');
const assert = require('node:assert/strict');
const { db, cleanup } = require('./helpers');
after(cleanup);
const auto = require('../wolkvox-auto');
const E = require('../centro-cargas-estado');
const CC = require('../centro-cargas');
const L = require('../../public/js/centro-cargas-logic.js');
auto.asegurarTablas(db);

const REAL = 'MOBILIZE', SKILL = 'SKILL INVENTADA 31DIC', OTRA = 'SKILL INVENTADA SIN MAPEO 31DIC', ts = '2026-12-31T00:00:00Z';
db.prepare('INSERT INTO trafico_skill_mapeo (skillName, campana, sede, createdAt, updatedAt) VALUES (?, ?, NULL, ?, ?)').run(SKILL, REAL, ts, ts);
const MODULOS = ['flujo_hora', 'cdr', 'encuesta', 'no_conectadas', 'abandonadas'];
const ENV = { NODE_ENV: 'test', WOLKVOX_MOBILIZE_TOKEN: 'TOKEN-FALSO-31DIC-no-es-real-0123456789', WOLKVOX_MOBILIZE_SERVIDOR: 'servidorfalso31dic', WOLKVOX_REAL_ACTIVO: '1', WOLKVOX_REAL_MODULOS: MODULOS.join(',') };
const TABLAS = ['calidad_nivel_servicio_diario', 'flujo_hora', 'tipificaciones', 'encuestas', 'llamadas_no_conectadas', 'llamadas_abandonadas'];
const CARGAS = ['flujo_llamadas', 'flujo_hora', 'tipificacion_llamadas', 'encuesta', 'llamadas_no_conectadas', 'llamadas_abandonadas'];
const carga = (id) => Object.values(CC.CARGAS_POR_MODULO).flat().find((c) => c.id === id);
const limpiar = () => { for (const t of TABLAS) db.prepare('DELETE FROM ' + t + ' WHERE campana = ?').run(REAL); db.exec('DELETE FROM wolkvox_auto_corridas'); };

const resp = (status, cuerpo) => Promise.resolve({ status, json: () => Promise.resolve(cuerpo) });
const f8 = (s) => s.slice(0, 4) + '-' + s.slice(4, 6) + '-' + s.slice(6, 8);
const NO_ESTA = () => resp(404, { code: 404, msg: 'Mensaje que no conocemos' });
let k = 0;
function fila(api, d) {
  k++;
  const b = { skill_id: '5', skill_name: SKILL, agent_id: '4001', agent_name: 'ASESORA INVENTADA', conn_id: 'C' + k, customer_id: 'CC' + k, telephone: '3000000000' };
  if (api === 'skill_7') return { date: d.replace(/-/g, ''), hour: '9', skill_id: '5', skill_name: SKILL, inbound_calls: '3', answer_calls: '3', abandon_calls: '0', wait_time: '0:0:10', aht: '0:3:0' };
  if (api === 'cdr_1') return { ...b, date: d + ' 09:00:00', type_interaction: 'inbound', time_seg: '120', time_min: '2', cod_act: '1', description_cod_act: 'CITA FICTICIA', result: 'ANSWER' };
  if (api === 'diagram_4') return { ...b, ani: '3000000000', date: d, feeling: 'neutral', q01: '9', q02: '5', q03: '1', q04: '4', result: 'ok', time: '09:10:00', type_interaction: 'inbound' };
  if (api === 'cdr_5') return { ...b, date: d + ' 10:00:00', destiny: '6010000000', result: 'NO ANSWER', ring_time: '30', type_interaction: 'outbound_ma' };
  return { ani: '3000000000', conn_id: 'A' + k, date: d + ' 11:00:00', result: 'ABANDON', skill_id: '5', skill_name: SKILL, type_interaction: 'inbound', abandon_time: '00:00:41' }; // skill_2
}
// El Wolkvox falso: en diciembre hay llamadas todos los días; en enero, solo los de `conLlamadas`. `falla(api, mes)` contesta por él.
function falso({ conLlamadas = [], sinMapeo = false, falla } = {}) {
  return (url) => {
    const q = new URL(url).searchParams, api = q.get('api'), de = f8(q.get('date_ini')), a = f8(q.get('date_end')), mala = falla && falla(api, de.slice(0, 7));
    if (mala) return mala();
    const hay = de < '2027' || conLlamadas.some((d) => d >= de && d <= a);
    if (api === 'skill_1') { // siempre trae sus skills, en cero si no hubo nada
      const f = (n, si) => ({ skill_name: n, inbound_calls: si ? '10' : '0', answer_calls: si ? '9' : '0', abandon_calls: si ? '1' : '0', asa: '0:0:10', service_level_20seg: '80.0 %' });
      return resp(200, { code: 200, msg: '1 records were found', data: [f(SKILL, hay)].concat(sinMapeo ? [f(OTRA, true)] : []) });
    }
    return hay ? resp(200, { code: 200, msg: '1 records were found', data: [fila(api, de < '2027' ? de : conLlamadas[0])] }) : NO_ESTA();
  };
}
async function corrida(dia, fetchImpl) { // la de las 7:00 (12:05 UTC), con el reloj en ese día: los lectores rechazan fechas futuras
  mock.timers.enable({ apis: ['Date'], now: new Date(dia + 'T12:05:00Z') });
  const ahora = new Date(dia + 'T12:05:00Z'), p = auto.iniciar(db, { reloj: () => ahora, cadaMs: 3600e3, env: ENV, fetchImpl, logEvent: () => {}, dormir: async () => {} });
  const calla = console.log; console.log = () => {};
  try { await p.tick(); } finally { p.detener(); console.log = calla; mock.timers.reset(); }
  const de = (m) => db.prepare('SELECT estado, detalle, consultas FROM wolkvox_auto_corridas WHERE franja = ?').get(dia + ' 07 real' + (m ? ' ' + m : ''));
  return Object.fromEntries(['', ...MODULOS].map((m) => [m || 'flujo', de(m)]));
}
function cargarDatos(dia) { // lo que ve la persona una hora después
  const ahora = new Date(dia + 'T13:05:00Z'), cs = E.corridasDe(db, REAL, ahora);
  return Object.fromEntries(CARGAS.map((id) => [id, L.centroAlDia({ estado: E.estadoCarga(db, REAL, carga(id), cs, ahora), meses: [] })]));
}
const estados = (r) => Object.fromEntries(Object.entries(r).map(([m, c]) => [m, c && c.estado]));
const TODO_BIEN = { flujo: 'ok', flujo_hora: 'ok', cdr: 'ok', encuesta: 'ok', no_conectadas: 'ok', abandonadas: 'ok' };
const deEnero = (t) => db.prepare('SELECT COUNT(*) n FROM ' + t + " WHERE campana = ? AND substr(fecha, 1, 7) = '2027-01'").get(REAL).n;

// ── El mes que apenas empieza ──
test('2, 3 y 4 de enero, sin ninguna llamada y con Wolkvox contestando 404: nada sale como falla y dice que todavía no hay datos', async () => {
  limpiar();
  for (const [dia, ayer] of [['2027-01-02', 'El 01/01/2027'], ['2027-01-03', 'Del 01/01/2027 al 02/01/2027'], ['2027-01-04', 'Del 01/01/2027 al 03/01/2027']]) {
    const r = await corrida(dia, falso());
    assert.deepEqual(estados(r), TODO_BIEN, dia + ' ' + JSON.stringify(r));
    for (const m of Object.keys(TODO_BIEN)) assert.match(r[m].detalle, /2027-01: todavía no hay datos: el mes no tiene llamadas/, dia + ' ' + m);
    const c = cargarDatos(dia);
    for (const id of CARGAS) { assert.equal(c[id].mal, false, dia + ' ' + id); assert.match(c[id].como, /· última consulta: /, dia + ' ' + id); }
    assert.equal(c.flujo_llamadas.datos, 'Datos hasta el 31/12/2026');
    assert.equal(c.flujo_llamadas.nota, ayer + ' no hubo datos en Wolkvox: enero de 2027 todavía no tiene datos');
    for (const t of TABLAS) assert.equal(deEnero(t), 0, 'no inventa nada en ' + t);
  }
  assert.equal(db.prepare("SELECT COUNT(DISTINCT fecha) n FROM calidad_nivel_servicio_diario WHERE campana = ? AND fecha LIKE '2026-12%'").get(REAL).n, 31, 'diciembre se carga completo');
});

test('Con las primeras llamadas de enero, se traen y deja de decirlo', async () => {
  limpiar();
  await corrida('2027-01-04', falso());
  const r = await corrida('2027-01-05', falso({ conLlamadas: ['2027-01-04'] }));
  assert.deepEqual(estados(r), TODO_BIEN);
  for (const m of Object.keys(TODO_BIEN)) assert.doesNotMatch(r[m].detalle, /todavía no hay datos/, m);
  for (const t of TABLAS) assert.ok(deEnero(t) > 0, t);
  const c = cargarDatos('2027-01-05').flujo_llamadas;
  assert.deepEqual([c.mal, c.datos, c.nota], [false, 'Datos hasta el 04/01/2027', '']);
});

// ── Las fallas de verdad, en ese mismo mes vacío ──
const FALLAS = {
  'la clave (401)': [() => resp(401, { code: 401, msg: 'Unauthorized' }), /error \w+/],
  'el acceso (403)': [() => resp(403, { code: 403, msg: 'Forbidden' }), /error \w+/],
  'el límite (429)': [() => resp(429, { code: 429, msg: 'Too many requests' }), /error \w+/],
  'Wolkvox caído (500)': [() => resp(500, { code: 500, msg: 'Error' }), /error \w+/],
  'la conexión': [() => Promise.reject(Object.assign(new TypeError('fetch failed'), { cause: { code: 'ECONNREFUSED' } })), /error \w+/],
};
for (const [que, [mala, texto]] of Object.entries(FALLAS)) {
  test('Falla de verdad en un mes que empieza vacío, ' + que + ': sigue saliendo como falla en cada reporte', async () => {
    limpiar();
    const r = await corrida('2027-01-04', falso({ falla: (api) => (api === 'skill_1' ? null : mala) })); // el Flujo bien y en cero; los demás, no
    assert.equal(r.flujo.estado, 'ok');
    const c = cargarDatos('2027-01-04');
    for (const [m, id] of [['flujo_hora', 'flujo_hora'], ['cdr', 'tipificacion_llamadas'], ['encuesta', 'encuesta'], ['no_conectadas', 'llamadas_no_conectadas'], ['abandonadas', 'llamadas_abandonadas']]) {
      assert.equal(r[m].estado, 'error', m + ' ' + r[m].detalle); assert.match(r[m].detalle, texto); assert.doesNotMatch(r[m].detalle, /todavía no hay datos/);
      assert.equal(c[id].mal, true, id); assert.match(c[id].como, /la última consulta falló/, id);
    }
  });
  test('Si lo que falla es el propio Flujo, ' + que + ': falla, y el 404 de los demás reportes no se disculpa', async () => {
    limpiar();
    const r = await corrida('2027-01-04', falso({ falla: (api) => (api === 'skill_1' ? mala : null) }));
    assert.equal(r.flujo.estado, 'error'); assert.doesNotMatch(r.flujo.detalle, /todavía no hay datos/);
    for (const m of ['flujo_hora', 'cdr', 'encuesta', 'no_conectadas']) assert.equal(r[m].estado, 'error', m);
    assert.match(cargarDatos('2027-01-04').flujo_llamadas.como, /la última consulta falló/);
  });
}

test('404 en un mes que ya tiene llamadas: sigue siendo falla', async () => {
  limpiar();
  const r = await corrida('2027-01-05', falso({ conLlamadas: ['2027-01-04'], falla: (api) => (api === 'skill_1' ? null : NO_ESTA) }));
  for (const m of ['flujo_hora', 'cdr', 'encuesta', 'no_conectadas']) { assert.equal(r[m].estado, 'error', m); assert.match(r[m].detalle, /404/, m); }
  assert.match(cargarDatos('2027-01-05').tipificacion_llamadas.como, /la última consulta falló/);
});

test('404 en diciembre, el mes cerrado de la misma corrida: sigue siendo falla aunque enero esté vacío', async () => {
  limpiar();
  const r = await corrida('2027-01-02', falso({ falla: (api, mes) => (api !== 'skill_1' && mes === '2026-12' ? NO_ESTA : null) }));
  for (const m of ['flujo_hora', 'cdr', 'encuesta', 'no_conectadas']) { assert.equal(r[m].estado, 'error', m); assert.match(r[m].detalle, /2026-12|404/, m); }
});

test('Un mes en curso con algo guardado, o con llamadas en una skill sin mapear, no es «todavía no hay datos»', async () => {
  limpiar();
  db.prepare("INSERT INTO calidad_nivel_servicio_diario (campana, fecha, skillName, totalLlamadas, contestadas, archivoNombre, cargadoPorNombre, createdAt) VALUES (?, '2027-01-02', ?, 4, 4, 'manual inventado', 'Prueba', 'x')").run(REAL, SKILL);
  let r = await corrida('2027-01-04', falso());
  assert.doesNotMatch(r.flujo.detalle, /todavía no hay datos/); assert.equal(r.cdr.estado, 'error');
  assert.equal(deEnero('calidad_nivel_servicio_diario'), 1, 'la carga manual no se toca');
  limpiar();
  r = await corrida('2027-01-04', falso({ sinMapeo: true }));
  assert.match(r.flujo.detalle, /Wolkvox no trajo filas con llamadas/); assert.equal(r.cdr.estado, 'error');
});

// ── Cargar datos: el texto ──
test('El texto nuevo sale solo cuando el mes que empieza está vacío; dentro del mismo mes, como antes', () => {
  const nota = (hasta, pide, fallo) => L.centroAlDia({ estado: { hasta, auto: { consulta: '2027-01-04T12:01:00.000Z', pide, fallo: fallo || null, faltan: [] } } }).nota;
  assert.equal(nota('2026-12-30', '2027-01-03'), 'Del 31/12/2026 al 03/01/2027 no hubo datos en Wolkvox: enero de 2027 todavía no tiene datos');
  assert.equal(nota('2027-01-02', '2027-01-03'), 'El 03/01/2027 no hubo datos en Wolkvox');
  assert.equal(nota('2026-12-31', '2026-12-31'), '');
  assert.equal(nota('2026-12-31', '2027-01-03', 'error'), '', 'con una falla no se dice que no hubo datos');
});
