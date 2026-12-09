// calidad-meta-nota-09dic.test.js — 09/12/2026 (decisión de Edwin): meta de NOTA de Calidad por asesor. SINTÉTICO
// (datos inventados). 85 % por campaña sin escribir nada; un administrador la cambia por campaña o por asesor (la del
// asesor gana, también ante un cambio posterior de la campaña); los asesores nuevos toman la de su campaña; las metas
// que ya existían (cronograma de evaluadores) no se tocan; y «Cumplimiento individual» deja de salir vacío en ORLANT,
// MOBILIZE, CLINICA AURORA y SURA aunque nadie haya configurado nada.
'use strict';
const { test, before } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { request, app, db, tokenFor, MASTER_PASSWORD } = require('./helpers');
const L = require('../../public/js/calidad-meta-nota-logic.js');
const MN = require('../calidad-meta-nota');
const clientesRegistro = require('../clientes-registro');

const H = (t) => ({ Authorization: 'Bearer ' + t });
const PW = 'Clave#MetaNota09x';
const CUATRO = ['ORLANT', 'MOBILIZE', 'CLINICA AURORA', 'SURA'];
const MES = '2026-11';
let admin, cal, cliente, asesor;

const contar = (t) => db.prepare(`SELECT COUNT(*) n FROM ${t}`).get().n;
async function crear(user, rol, perms, extra) {
  const r = await request(app).post('/api/users').set(H(admin))
    .send(Object.assign({ nombre: 'Persona Ficticia ' + user, user, password: PW, rol, perms }, extra));
  assert.equal(r.status, 201, JSON.stringify(r.body));
  return { id: r.body.id, token: await tokenFor(user, PW) };
}
// Monitoreos inventados, directo en la base temporal de la prueba.
function monitoreo(campana, asesorNombre, fecha, puntaje) {
  db.prepare(`INSERT INTO monitoreos (campana, asesor, fecha, mes, canal, evaluador, answers, puntaje, createdAt)
    VALUES (?, ?, ?, ?, 'LLAMADA', 'Evaluadora Ficticia', '{}', ?, ?)`)
    .run(campana, asesorNombre, fecha, fecha.slice(0, 7), puntaje, new Date().toISOString());
}

before(async () => {
  admin = await tokenFor('admin', MASTER_PASSWORD);
  cal = await crear('cal09dic', 'CALIDAD', { Calidad: true, campana_ORLANT: true });
  cliente = await crear('cli09dic', 'CLIENTES_DASH', { ClientesDash: true, cliente_ORLANT: true });
  asesor = await crear('ase09dic', 'ASESOR', {}, { asesorCampana: 'ORLANT' });
});

test('lógica: 85 % por defecto; la meta puesta por un administrador; la del asesor gana; los nuevos toman la de la campaña', () => {
  assert.equal(L.CMN_META_DEFECTO, 85);
  assert.equal(MN.META_DEFECTO, 85, 'el mismo 85 en el navegador y en el servidor');
  assert.deepEqual(L.cmnMetaDe('Asesora Nueva', null), { metaPct: 85, de: 'defecto' });
  assert.deepEqual(L.cmnMetaDe('Asesora Nueva', { metaCampana: 85, metaCampanaDe: 'defecto', asesores: [] }), { metaPct: 85, de: 'defecto' });
  const conf = { metaCampana: 90, metaCampanaDe: 'admin', asesores: [{ id: 1, asesor: 'Ana Pérez Ficticia', metaPct: 70 }] };
  assert.deepEqual(L.cmnMetaDe('Asesora Nueva', conf), { metaPct: 90, de: 'campana' }, 'nueva: la de su campaña');
  assert.deepEqual(L.cmnMetaDe('  ana   PÉREZ ficticia ', conf), { metaPct: 70, de: 'asesor' }, 'la del asesor gana (misma clave de nombre)');
  assert.deepEqual(L.cmnMetaDe('Ana Perez Ficticia', conf), { metaPct: 90, de: 'campana' }, 'sin tilde es otro nombre (regla de la Fase 361)');

  const mons = [
    { asesor: 'Ana Pérez Ficticia', fecha: '2026-11-03', puntaje: 72 },
    { asesor: 'ANA PÉREZ FICTICIA', fecha: '2026-11-20', puntaje: 70 },
    { asesor: 'Luis Gómez Ficticio', fecha: '2026-11-05', puntaje: 95 },
    { asesor: 'Luis Gómez Ficticio', fecha: '2026-11-06', puntaje: 84.9 },
    { asesor: 'Marta Ruiz Ficticia', fecha: '2026-11-07', puntaje: 80 },
    { asesor: 'Marta Ruiz Ficticia', fecha: '2026-10-07', puntaje: 100 }, // otro mes: no cuenta
    { asesor: 'Invalid Date', fecha: '2026-11-08', puntaje: 50 }, // no es un asesor
    { asesor: '', fecha: '2026-11-08', puntaje: 50 },
  ];
  const r = L.cmnCumplimiento(mons, '2026-11', conf);
  assert.deepEqual(r.filas.map((f) => [f.asesor, f.monitoreos, f.promedio, f.metaPct, f.metaDe, f.cumple]), [
    ['Luis Gómez Ficticio', 2, 90, 90, 'campana', true], // promedio igual a la meta: cumple
    ['Marta Ruiz Ficticia', 1, 80, 90, 'campana', false],
    ['Ana Pérez Ficticia', 2, 71, 70, 'asesor', true], // su meta puesta a mano (70) gana sobre la de la campaña (90)
  ]);
  assert.deepEqual([r.total, r.cumplen, r.noCumplen, r.pctCumplen, r.metaCampana, r.metaCampanaDe], [3, 2, 1, 67, 90, 'campana']);
  assert.equal(L.cmnUltimoMes(mons), '2026-11');
  assert.equal(L.cmnUltimoMes([]), null);
  assert.equal(L.cmnCumplimiento([], '2026-11', conf).total, 0);
});

test('el arranque y las lecturas no escriben ninguna meta: 85 % vive en el código', async () => {
  assert.equal(contar('calidad_meta_nota_campana'), 0);
  assert.equal(contar('calidad_meta_nota_asesor'), 0);
  const r = await request(app).get('/api/calidad/meta-nota').query({ campana: 'ORLANT' }).set(H(admin));
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.deepEqual(r.body, { campana: 'ORLANT', metaDefecto: 85, metaCampana: 85, metaCampanaDe: 'defecto', asesores: [] });
  const a = await request(app).get('/api/calidad/meta-nota/admin').query({ campana: 'ORLANT' }).set(H(admin));
  assert.equal(a.status, 200);
  for (const c of clientesRegistro.campanasCalidad(db)) {
    assert.deepEqual(a.body.campanas.find((x) => x.campana === c), { campana: c, metaPct: 85, de: 'defecto', actualizadoPor: '', updatedAt: null });
  }
  assert.equal(contar('calidad_meta_nota_campana'), 0, 'leer no escribe');
  assert.equal(contar('calidad_meta_nota_asesor'), 0);
});

test('«Cumplimiento individual» deja de salir vacío en las 4 campañas sin configurar nada', async () => {
  const calidad = clientesRegistro.campanasCalidad(db);
  for (const c of CUATRO) assert.ok(calidad.includes(c), c + ' tiene Calidad');
  CUATRO.forEach((c, i) => {
    monitoreo(c, 'Asesora Uno ' + i, MES + '-10', 92);
    monitoreo(c, 'Asesora Uno ' + i, MES + '-12', 88);
    monitoreo(c, 'Asesor Dos ' + i, MES + '-11', 70);
  });
  for (const c of CUATRO) {
    // Lo de antes (cronograma de evaluadores) sigue vacío: nadie lo configuró.
    const viejo = await request(app).get('/api/metas/cumplimiento').query({ campana: c, mes: MES }).set(H(admin));
    assert.equal(viejo.status, 200);
    assert.deepEqual(viejo.body.lideres, [], c + ': el cronograma sigue vacío');
    // Lo nuevo: los mismos monitoreos que pide el módulo + la meta de la campaña = una fila por asesor.
    const mons = await request(app).get('/api/monitoreos').query({ campana: c }).set(H(admin));
    const conf = await request(app).get('/api/calidad/meta-nota').query({ campana: c }).set(H(admin));
    assert.equal(mons.status, 200);
    assert.equal(conf.status, 200);
    const r = L.cmnCumplimiento(mons.body, L.cmnUltimoMes(mons.body), conf.body);
    assert.ok(r.total >= 2, c + ': ya no sale vacío');
    const uno = r.filas.find((f) => f.asesor.startsWith('Asesora Uno'));
    const dos = r.filas.find((f) => f.asesor.startsWith('Asesor Dos'));
    assert.deepEqual([uno.promedio, uno.metaPct, uno.metaDe, uno.cumple], [90, 85, 'defecto', true], c);
    assert.deepEqual([dos.promedio, dos.metaPct, dos.metaDe, dos.cumple], [70, 85, 'defecto', false], c);
  }
  assert.equal(contar('calidad_meta_nota_campana'), 0, 'sigue sin escribir ninguna meta');
});

test('un administrador cambia la meta de una campaña y la de un asesor; la del asesor gana; nada de lo que ya existía cambia', async () => {
  // Una meta del cronograma (evaluadores) que ya existía.
  const crono = await request(app).post('/api/metas').set(H(admin)).send({
    campana: 'ORLANT', mes: MES, liderId: cal.id, metaGrupal: 120, asesores: 10, diasLaborales: 19 });
  assert.equal(crono.status, 201, JSON.stringify(crono.body));
  const cronoAntes = db.prepare('SELECT * FROM cronograma_metas ORDER BY id').all();

  let r = await request(app).put('/api/calidad/meta-nota/asesor').set(H(admin))
    .send({ campana: 'ORLANT', asesor: '  Ana   Pérez Ficticia ', metaPct: '70,5' });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.equal(r.body.asesor, 'Ana Pérez Ficticia');
  assert.equal(r.body.metaPct, 70.5);
  const idAna = r.body.id;

  r = await request(app).put('/api/calidad/meta-nota/campana').set(H(admin)).send({ campana: 'ORLANT', metaPct: 90 });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.deepEqual([r.body.antes, r.body.metaPct], [null, 90]);
  r = await request(app).put('/api/calidad/meta-nota/campana').set(H(admin)).send({ campana: 'ORLANT', metaPct: 95 });
  assert.deepEqual([r.body.antes, r.body.metaPct], [90, 95]);

  const conf = (await request(app).get('/api/calidad/meta-nota').query({ campana: 'ORLANT' }).set(H(admin))).body;
  assert.deepEqual([conf.metaCampana, conf.metaCampanaDe], [95, 'admin']);
  assert.deepEqual(L.cmnMetaDe('ANA PÉREZ FICTICIA', conf), { metaPct: 70.5, de: 'asesor' }, 'cambiar la campaña no pisa la del asesor');
  assert.deepEqual(L.cmnMetaDe('Asesor Recién Llegado', conf), { metaPct: 95, de: 'campana' });
  // Otras campañas siguen con 85 %.
  const mob = (await request(app).get('/api/calidad/meta-nota').query({ campana: 'MOBILIZE' }).set(H(admin))).body;
  assert.deepEqual([mob.metaCampana, mob.metaCampanaDe, mob.asesores], [85, 'defecto', []]);

  // Volver a guardar al mismo asesor la cambia (no la duplica).
  r = await request(app).put('/api/calidad/meta-nota/asesor').set(H(admin)).send({ campana: 'ORLANT', asesor: 'ana pérez ficticia', metaPct: 72 });
  assert.deepEqual([r.body.id, r.body.antes, r.body.metaPct], [idAna, 70.5, 72]);
  assert.equal(contar('calidad_meta_nota_asesor'), 1);

  assert.deepEqual(db.prepare('SELECT * FROM cronograma_metas ORDER BY id').all(), cronoAntes, 'el cronograma no cambia');
  const ev = db.prepare("SELECT accion, rol, detalle FROM historial WHERE accion LIKE 'META_NOTA%' ORDER BY id").all();
  assert.deepEqual(ev.map((e) => e.accion), ['META_NOTA_ASESOR', 'META_NOTA', 'META_NOTA', 'META_NOTA_ASESOR']);
  assert.match(ev[1].detalle, /85 \(por defecto\) → 90/);

  // Quitar la del asesor: vuelve a la de su campaña. Solo borra esa fila.
  r = await request(app).delete('/api/calidad/meta-nota/asesor/' + idAna).set(H(admin));
  assert.equal(r.status, 200);
  assert.equal(contar('calidad_meta_nota_asesor'), 0);
  assert.equal(contar('calidad_meta_nota_campana'), 1);
  assert.equal((await request(app).delete('/api/calidad/meta-nota/asesor/' + idAna).set(H(admin))).status, 404);
  const conf2 = (await request(app).get('/api/calidad/meta-nota').query({ campana: 'ORLANT' }).set(H(admin))).body;
  assert.deepEqual(L.cmnMetaDe('Ana Pérez Ficticia', conf2), { metaPct: 95, de: 'campana' });
  assert.deepEqual(db.prepare('SELECT * FROM cronograma_metas ORDER BY id').all(), cronoAntes);
});

test('solo el administrador cambia la meta; valores inválidos se rechazan; cada quien lee solo sus campañas', async () => {
  for (const tok of [cal.token, cliente.token, asesor.token]) {
    assert.equal((await request(app).put('/api/calidad/meta-nota/campana').set(H(tok)).send({ campana: 'ORLANT', metaPct: 80 })).status, 403);
    assert.equal((await request(app).put('/api/calidad/meta-nota/asesor').set(H(tok)).send({ campana: 'ORLANT', asesor: 'X Ficticio', metaPct: 80 })).status, 403);
    assert.equal((await request(app).get('/api/calidad/meta-nota/admin').set(H(tok))).status, 403);
    assert.equal((await request(app).delete('/api/calidad/meta-nota/asesor/1').set(H(tok))).status, 403);
  }
  for (const metaPct of [0, 0.5, -5, 101, 'abc', '', null, true]) {
    const r = await request(app).put('/api/calidad/meta-nota/campana').set(H(admin)).send({ campana: 'ORLANT', metaPct });
    assert.equal(r.status, 400, JSON.stringify(metaPct));
  }
  assert.equal((await request(app).put('/api/calidad/meta-nota/campana').set(H(admin)).send({ campana: 'CAMPANA QUE NO EXISTE', metaPct: 80 })).status, 400);
  assert.equal((await request(app).put('/api/calidad/meta-nota/asesor').set(H(admin)).send({ campana: 'ORLANT', asesor: '   ', metaPct: 80 })).status, 400);

  // Lectura: CALIDAD con ORLANT sí; sin MOBILIZE, no. El asesor no tiene la lista de la campaña (como /monitoreos).
  assert.equal((await request(app).get('/api/calidad/meta-nota').query({ campana: 'ORLANT' }).set(H(cal.token))).status, 200);
  assert.equal((await request(app).get('/api/calidad/meta-nota').query({ campana: 'MOBILIZE' }).set(H(cal.token))).status, 403);
  assert.equal((await request(app).get('/api/calidad/meta-nota').query({ campana: 'ORLANT' }).set(H(asesor.token))).status, 403);
  // La cuenta de cliente recibe nombres de asesor solo si su campaña se los muestra (Fase 153).
  await request(app).put('/api/calidad/meta-nota/asesor').set(H(admin)).send({ campana: 'ORLANT', asesor: 'Nombre Ficticio Cliente', metaPct: 80 });
  const cli = await request(app).get('/api/calidad/meta-nota').query({ campana: 'ORLANT' }).set(H(cliente.token));
  assert.equal(cli.status, 200);
  assert.equal(cli.body.asesores.length, clientesRegistro.asesorVisibleCliente(db, 'ORLANT') ? 1 : 0);
});

test('Admin › Metas Calidad trae la pestaña «Meta de nota»; Reportes, la gráfica por asesor y el cronograma solo si existe', () => {
  const html = fs.readFileSync(path.join(__dirname, '../../public/index.html'), 'utf8');
  assert.match(html, /data-metastab="notaasesor"/);
  assert.match(html, /id="metas-panel-notaasesor"/);
  assert.match(html, /id="cal-meta-nota-table"/);
  assert.match(html, /<div class="aurora-card" id="cal-cronograma-card" hidden>/);
  const iClave = html.indexOf('js/calidad-nombre-clave.js');
  const iLogic = html.indexOf('js/calidad-meta-nota-logic.js');
  const iCal = html.indexOf('js/calidad.js"');
  assert.ok(iClave > 0 && iLogic > iClave && iCal > iLogic, 'la lógica se carga después de la clave de nombre y antes de calidad.js');
  const js = fs.readFileSync(path.join(__dirname, '../../public/js/calidad.js'), 'utf8');
  assert.doesNotMatch(js, /Sin metas programadas/, 'la gráfica ya no dice «Sin metas programadas»');
  assert.doesNotMatch(js, /<div class="kv" style="font-size:0.85rem">Sin meta asignada/, 'la tarjeta vacía del evaluador sale solo con cronograma');
});
