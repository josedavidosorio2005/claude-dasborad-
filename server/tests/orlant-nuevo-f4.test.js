// orlant-nuevo-f4.test.js — «ORLANT nuevo», fase 4 (10/12/2026): la pestaña Calidad de ORLANT dentro del tablero nuevo,
// con los mismos cálculos de «Resultado de los monitoreos» (calidad-equipo-logic.js). La cuenta de cliente ve el nombre
// real del asesor (cambio del usuario, 10/12/2026; antes «Asesor N») y nunca el evaluador, las observaciones, el motivo
// escrito por el equipo, el ID de agente, la cédula ni el teléfono. El rol CALIDAD ve solo lo que calificó (como GET /monitoreos).
// Datos SIEMPRE inventados.
'use strict';
const { test, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { app, db, request, tokenFor, MASTER_PASSWORD, cleanup } = require('./helpers');
const ON = require('../orlant-nuevo');
const L = require('../../public/js/orlant-nuevo-logic.js');

after(cleanup);
const C = 'ORLANT';
const t = new Date().toISOString();
const ADMIN = { rol: 'ADMIN' }, CLIENTE = { rol: 'CLIENTES_DASH', isMasterAdmin: false };

const ITEMS = [
  { n: 1, cat: 'Saludo', label: 'Saluda y se presenta', weight: 40, critico: false },
  { n: 2, cat: 'Datos', label: 'Valida los datos del paciente', weight: 30, critico: true },
  { n: 3, cat: 'Cierre', label: 'Cierra la llamada', weight: 30, critico: false },
];
const PL = Number(db.prepare("INSERT INTO calidad_plantillas (campana, nombre, principal, engine, items, activo, updatedAt) VALUES (?, 'ORLANT prueba F4', 0, 'standard', ?, 1, ?)")
  .run(C, JSON.stringify(ITEMS), t).lastInsertRowid);
const PRINCIPAL = db.prepare('SELECT id FROM calidad_plantillas WHERE campana = ? AND principal = 1').get(C).id;
const CALIDAD_ID = db.prepare("SELECT id FROM users WHERE user = 'crodriguez'").get().id;

const M = db.prepare(`INSERT INTO monitoreos (campana, asesor, fecha, mes, canal, idLlamada, telefono, codificacion, evaluador, evaluadorUserId,
  answers, puntaje, fallos, observaciones, createdAt, plantillaId, extras) VALUES (?, ?, ?, ?, 'LLAMADA', ?, '3000000000', 'COD', ?, ?, ?, ?, ?, ?, ?, ?, ?)`);
const mon = (asesor, fecha, puntaje, answers, ev, evId, extra) => Number(M.run(C, asesor, fecha, fecha.slice(0, 7), 'LL-' + fecha, ev, evId,
  JSON.stringify(answers), puntaje, Object.values(answers).filter((v, i) => v === 'NO' && ITEMS[i] && ITEMS[i].critico).length,
  (extra && extra.obs) || '', t, extra && 'pl' in extra ? extra.pl : PL, extra && extra.ex ? JSON.stringify(extra.ex) : null).lastInsertRowid);
const m1 = mon('Ana Prueba', '2026-11-03', 100, { 1: 'SI', 2: 'SI', 3: 'SI' }, 'Carlos Rodriguez', CALIDAD_ID,
  { obs: 'Observación interna de prueba', ex: { motivo: 'Texto del equipo', idAgente: 'AG-77', tipoLlamada: 'Entrada', cedula: '••••1234' } });
const m2 = mon('ANA PRUEBA', '2026-11-10', 60, { 1: 'NO', 2: 'SI', 3: 'SI' }, 'Otra Evaluadora', null);
const m3 = mon('Beto Prueba', '2026-11-12', 40, { 1: 'SI', 2: 'NO', 3: 'NO' }, 'Otra Evaluadora', null);
const m4 = mon('Beto Prueba', '2026-12-02', 90, { 1: 'SI', 2: 'SI', 3: 'SI' }, 'Carlos Rodriguez', null); // viejo: sin id, por el nombre
const m5 = mon('Invalid Date', '2026-11-15', 80, { 1: 'SI', 2: 'SI', 3: 'NO' }, 'Otra Evaluadora', null);
mon('Carla Prueba', '2026-11-20', null, { 1: 'SI' }, 'Otra Evaluadora', null); // incompleto: no cuenta en la nota
const m7 = mon('Carla Prueba', '2026-10-05', 95, {}, 'Otra Evaluadora', null, { pl: null }); // viejo, sin plantilla: la principal
db.prepare(`INSERT INTO monitoreos (campana, asesor, fecha, mes, canal, evaluador, answers, puntaje, createdAt)
  VALUES ('MOBILIZE', 'Mobi Prueba', '2026-11-03', '2026-11', 'LLAMADA', 'Otra Evaluadora', '{}', 99, ?)`).run(t); // otra campaña
db.prepare("INSERT INTO agendas (campana, asesor, sede, examen, especialidad, profesional, fechaSolicitud, tipoLinea, entidad, createdAt) VALUES (?, 'ANA PRUEBA', 'S', 'E', 'ESP', 'P', '2026-11-03 08:00:00', '3P', 'ENT', ?)")
  .run(C, t);

test('administrador: los monitoreos de ORLANT con evaluador y observaciones, nunca el teléfono; plantillas de ORLANT', () => {
  const d = ON.datosCalidad(db, ADMIN, C);
  assert.deepEqual([d.propios, d.evaluador], [false, true]);
  assert.ok(!('seudonimos' in d), 'sin seudónimos desde el 10/12');
  assert.equal(d.monitoreos.length, 7, 'solo ORLANT');
  assert.ok(d.monitoreos.every((m) => m.campana === C && !('telefono' in m)));
  const a = d.monitoreos.find((m) => m.id === m1);
  assert.deepEqual([a.asesor, a.evaluador, a.observaciones, a.extras.motivo, a.extras.idAgente], ['Ana Prueba', 'Carlos Rodriguez', 'Observación interna de prueba', 'Texto del equipo', 'AG-77']);
  assert.deepEqual(a.answers, { 1: 'SI', 2: 'SI', 3: 'SI' });
  assert.ok(!JSON.stringify(d).includes('3000000000'));
  assert.ok(d.plantillas.length >= 2 && d.plantillas.every((p) => p.campana === C));
  assert.equal(d.plantillas[0].id, PRINCIPAL, 'la principal primero');
  assert.deepEqual(d.plantillas.find((p) => p.id === PL).items, ITEMS);
});

test('cuenta de cliente: el nombre real del asesor (cambio del 10/12) y sin evaluador, observaciones, motivo, ID de agente, cédula ni teléfono', () => {
  const d = ON.datosCalidad(db, CLIENTE, C);
  assert.equal(d.evaluador, false);
  assert.ok(!('seudonimos' in d));
  const todo = JSON.stringify(d);
  for (const x of ['Carlos Rodriguez', 'Otra Evaluadora', 'Observación interna', 'Texto del equipo', 'AG-77', '1234', '3000000000']) {
    assert.ok(!todo.includes(x), x);
  }
  const por = Object.fromEntries(d.monitoreos.map((m) => [m.id, m]));
  assert.deepEqual([m1, m2, m3, m4, m5].map((id) => por[id].asesor), ['Ana Prueba', 'ANA PRUEBA', 'Beto Prueba', 'Beto Prueba', 'Invalid Date'],
    'el asesor como se guardó, igual que para el administrador');
  assert.deepEqual(por[m1].extras, { tipoLlamada: 'Entrada' }, 'de extras, solo el tipo de llamada');
  assert.ok(d.monitoreos.every((m) => !('evaluador' in m) && !('observaciones' in m) && !('asesorUserId' in m)));
  // El mismo nombre que en el resto del tablero (agendas de ANA PRUEBA).
  assert.equal(ON.datos(db, CLIENTE, C).agd.find((r) => r[0] === '2026-11-03')[2], 'ANA PRUEBA');
});

test('rol CALIDAD: solo lo que calificó (su id o, en los viejos sin id, su nombre), como GET /monitoreos', () => {
  const actor = { id: CALIDAD_ID, rol: 'CALIDAD', nombre: 'Carlos Rodriguez', perms: { campana_ORLANT: true } };
  const d = ON.datosCalidad(db, actor, C);
  assert.equal(d.propios, true);
  assert.deepEqual(d.monitoreos.map((m) => m.id).sort((a, b) => a - b), [m1, m4]);
  assert.equal(ON.datosCalidad(db, { id: 999, rol: 'SUPERVISOR', nombre: 'Otra Evaluadora', perms: { campana_ORLANT: true } }, C).monitoreos.length, 7,
    'el supervisor ve el consolidado, como la pestaña Calidad');
});

test('cálculos: los de «Resultado de los monitoreos» (mismo resultado con nombres o con seudónimos)', () => {
  const adm = ON.datosCalidad(db, ADMIN, C), cli = ON.datosCalidad(db, CLIENTE, C);
  const V = L.onCalVista(adm, { meses: ['2026-11'] }, '2026-12');
  assert.equal(V.pl.id, PL, 'la plantilla con más monitoreos');
  assert.deepEqual(V.plantillas.map((p) => p.id), [PRINCIPAL, PL], 'los viejos sin plantilla cuentan en la principal');
  const k = V.v.kpis;
  assert.deepEqual([k.total, k.promedio, k.clase.t, k.critico, k.asesores, k.criticoLabel], [4, 70, 'No crítico', 1, 2, 'Con fallos en ítems críticos']);
  // «Ana Prueba» y «ANA PRUEBA» son la misma persona: un solo renglón, con el nombre del monitoreo más reciente (como la pestaña).
  assert.deepEqual(V.v.porAsesor.map((a) => [a.name, a.cnt, a.avg, a.final]), [['ANA PRUEBA', 2, 80, 0], ['Beto Prueba', 1, 40, 1], ['Invalid Date', 1, 80, 0]],
    'de mayor a menor; «Sin asesor» al final');
  assert.deepEqual(V.v.items.map((x) => [x.it.n, x.c]), [[3, 2], [1, 1], [2, 1]]);
  assert.deepEqual(V.asesores, ['ANA PRUEBA', 'Beto Prueba', 'Invalid Date'], 'el filtro Asesor no repite a la misma persona');
  assert.equal(L.onCalVista(adm, { meses: ['2026-11'], asesores: ['ANA PRUEBA'] }, '2026-12').v.kpis.total, 2, 'elegirla trae sus 2 monitoreos');
  assert.deepEqual(V.fallas.map((m) => m.id), [m5, m3, m2], 'con algún NO, las más recientes primero');
  assert.deepEqual([V.vsEq.equipo, V.vsEq.encima, V.vsEq.debajo], [70, 1, 1]);
  assert.deepEqual(V.v.torta.map((x) => [x.k, x.n]), [['ok', 1], ['warn', 1], ['bad', 2]], '100 · 80 · 60 y 40 (menos de 70 = Crítico)');
  // La cuenta de cliente ve lo mismo, con los nombres reales.
  const W = L.onCalVista(cli, { meses: ['2026-11'] }, '2026-12');
  assert.deepEqual([W.v.kpis.total, W.v.kpis.promedio, W.v.kpis.critico, W.v.kpis.asesores], [4, 70, 1, 2]);
  assert.deepEqual(W.v.porAsesor.map((a) => [a.name, a.cnt, a.avg]), V.v.porAsesor.map((a) => [a.name, a.cnt, a.avg]));
  // Mes por defecto: el actual si tiene monitoreos; «Ninguno» = todos; un asesor.
  assert.deepEqual(L.onCalVista(adm, {}, '2026-12').meses, ['2026-12']);
  assert.deepEqual(L.onCalVista(adm, {}, '2027-01').meses, ['2026-12'], 'sin monitoreos en el mes actual: el último con datos');
  assert.equal(L.onCalVista(adm, { meses: [] }, '2026-12').v.kpis.total, 5);
  assert.equal(L.onCalVista(cli, { meses: ['2026-11'], asesores: [W.v.porAsesor[1].name] }, '2026-12').v.kpis.total, 1);
  // La principal solo trae el viejo.
  assert.deepEqual(L.onCalVista(adm, { plId: PRINCIPAL, meses: [] }, '2026-12').arr.map((m) => m.id), [m7]);
  assert.equal(L.onCalPlantillaDicc(adm, V.pl).id, PRINCIPAL, 'el Diccionario es el de la principal activa');
});

test('motivo de afectación: el del equipo solo para los internos; el cliente ve los ítems en NO', () => {
  const pl = { items: ITEMS };
  const adm = ON.datosCalidad(db, ADMIN, C).monitoreos, cli = ON.datosCalidad(db, CLIENTE, C).monitoreos;
  assert.equal(L.onCalMotivo(adm.find((m) => m.id === m1), pl), 'Texto del equipo');
  assert.equal(L.onCalMotivo(cli.find((m) => m.id === m1), pl), '');
  assert.equal(L.onCalMotivo(cli.find((m) => m.id === m3), pl), '2. Valida los datos del paciente · 3. Cierra la llamada');
  assert.equal(L.onCalTieneNo(cli.find((m) => m.id === m4)), false);
  assert.equal(L.onCalMesDialogo(['2026-12', '2026-11'], '2026-11'), '2026-11');
  assert.equal(L.onCalMesDialogo(['2026-12'], '2027-01'), '2026-12');
  assert.equal(L.onCalMesDialogo([], '2027-01'), 'all');
});

test('ruta: /api/orlant/nuevo/calidad con el permiso del tablero; el cliente con el nombre real, sin evaluador ni teléfono', async () => {
  const q = '/api/orlant/nuevo/calidad';
  const admin = await tokenFor('admin', MASTER_PASSWORD);
  const r1 = await request(app).get(q).set('Authorization', 'Bearer ' + admin);
  assert.equal(r1.status, 200);
  assert.match(r1.headers['cache-control'] || '', /no-store/);
  assert.equal(r1.body.monitoreos.length, 7);
  const cli = await tokenFor('agomez', 'cli123');
  const r2 = await request(app).get(q).set('Authorization', 'Bearer ' + cli);
  assert.equal(r2.status, 200);
  const t2 = JSON.stringify(r2.body);
  assert.ok(t2.includes('Ana Prueba'), 'el cliente ve el nombre real');
  assert.ok(!t2.includes('Evaluador') && !t2.includes('Carlos Rodriguez') && !t2.includes('3000000000'), 'sin evaluador ni teléfono');
  const cal = await tokenFor('crodriguez', 'calidad123');
  const r3 = await request(app).get(q).set('Authorization', 'Bearer ' + cal);
  assert.equal(r3.status, 200);
  assert.deepEqual(r3.body.monitoreos.map((m) => m.id).sort((a, b) => a - b), [m1, m4]);
  const inv = await tokenFor('mlopez', 'inv123');
  assert.equal((await request(app).get(q).set('Authorization', 'Bearer ' + inv)).status, 403);
  assert.equal((await request(app).get(q)).status, 401);
});

test('pantalla: sección «Calidad» al final del menú, se pide aparte y escapa lo que llega de los datos', () => {
  Object.assign(global, L); // los globales que el navegador ya tiene (orlant-nuevo-logic.js)
  const front = require('../../public/js/orlant-nuevo.js');
  // 11/12 (Edwin): STA va después de Calidad y solo aparece con base STA (orlant-nuevo-sta-11dic).
  assert.deepEqual(front.ON_SECCIONES.map((x) => x.key), ['inbound', 'servicio', 'unicas', 'salidas', 'horas', 'tipllam', 'encuesta', 'tipcdr', 'outbound', 'ttrafico', 'agendas', 'agbases', 'tipif', 'inaesp', 'encuestas', 'calidad', 'errores', 'lineasint', 'proactivas', 'equidad']); // 'unicas', 'salidas', 'horas', 'tipllam' y 'encuesta', solo de MOBILIZE (24/12); 'tipcdr', de Infondo y Bivett (28/12); 'ttrafico', 'agbases', 'tipif', 'inaesp', 'encuestas', 'errores' y 'lineasint', solo de Clínica Aurora (23/12); la STA, en «STA y gestiones proactivas» (23/12); Equidad (14/12) al final
  const js = fs.readFileSync(path.join(__dirname, '../../public/js/orlant-nuevo.js'), 'utf8');
  for (const k of ["apiRequest('GET', onFicha().ruta + '/calidad')", 'function onCalidadHtml', 'data-on-accion="cal-detalle"', 'data-on-accion="cal-resumen"', 'data-on-accion="cal-dicc"', 'caDetalleHtml(m,', 'cmpDiccionarioHtml(p)']) {
    assert.ok(js.includes(k), k);
  }
  const raro = '<img src=x onerror=alert(1)>';
  assert.ok(!front._onCalPill({ k: 'ok', t: raro }).includes('<img'));
  assert.match(front._onCalNota(45), /on-pill--mal/);
  assert.match(front._onCalNota(45), /Crítico/, 'el estado también en texto, no solo en color');
  assert.match(front._onCalNota(null), /Incompleto/);
  delete global.ON_CE; delete global.onFmtP;
});
