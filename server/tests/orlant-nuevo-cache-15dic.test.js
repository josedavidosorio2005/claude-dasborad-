// orlant-nuevo-cache-15dic.test.js — Lentitud del ORLANT nuevo (plan del 14/12/2026, hecho el 15/12 por pedido del
// usuario). GET /api/orlant/nuevo/datos tardaba de 1 a 6 s en producción: se armaba entero en cada apertura y, mientras
// tanto, el único hilo del servidor no atendía nada más. Ahora:
//   - la respuesta se guarda YA EN TEXTO en la caché de opciones (cache-opciones.js) y sale igual que antes, byte a byte,
//     con «private, no-store»;
//   - cualquier cambio de datos la vacía (carga, eliminar y deshacer del Centro de cargas, Wolkvox, listas y alias);
//   - el precalentado la deja lista en el hilo aparte (misma clave, mismo texto);
//   - Agendas en una sola pasada, con los mismos conteos y el mismo orden que las 4 consultas de antes;
//   - quien no tiene permiso recibe 403 (o 401) sin que se calcule ni se guarde nada;
//   - en el navegador, el menú completo y el esqueleto se pintan apenas llega cada respuesta.
// Datos SIEMPRE inventados.
'use strict';
const { test, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const express = require('express');
const compression = require('compression');
const { Worker } = require('worker_threads');
const { app, db, request, tokenFor, MASTER_PASSWORD, SEED, cleanup } = require('./helpers');
const dbMod = require('../db');
const ON = require('../orlant-nuevo');
const OC = require('../ocupacion');
const AG = require('../agendas');
const pre = require('../opciones-precalentar');
const { opcionesConCache, tamanoCache, guardarOpciones, firmaDatos } = require('../cache-opciones');

after(cleanup);

const C = 'ORLANT';
const t = new Date().toISOString();
const S3P = 'CALL INBOUND ORLANT 3P', SGEN = 'CALL INBOUND ORLANT GENERAL', SREG = 'REGIMEN ESPECIALES';
const W3P = 'WHATSAPP ORLANT 3P';
const seg = (d, h) => Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10), +h.slice(0, 2), +h.slice(3, 5), +h.slice(6, 8)) / 1000;

// ── Datos inventados de todas las secciones ──
const FL = db.prepare(`INSERT INTO calidad_nivel_servicio_diario (campana, fecha, skillName, totalLlamadas, contestadas, llamadasAbandonadas,
  serviceLevel10secPct, serviceLevel20secPct, serviceLevel30secPct, asaSegundos, ataSegundos, ahtSegundos, createdAt) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)`);
FL.run(C, '2026-11-02', S3P, 100, 90, 10, 70, 80, 90, 12, 30, 200, t);
FL.run(C, '2026-11-02', SGEN, 200, 150, 50, 50, 60, 70, 40, 60, 260, t);
FL.run(C, '2026-11-03', SREG, 50, 50, 0, null, null, null, null, null, null, t);
const TL = db.prepare(`INSERT INTO tipificaciones (campana, canal, agente, fecha, hora, tipificacion, skill, duracionSeg, tipoInteraccion, createdAt)
  VALUES (?, 'LLAMADAS', ?, ?, '09:00:00', ?, ?, ?, ?, ?)`);
TL.run(C, 'ANA PRUEBA', '2026-11-02', 'AGENDADA_InConexion', S3P, 100, 'inbound', t);
TL.run(C, 'BETO PRUEBA', '2026-11-02', 'INFORMACION', SGEN, 300, 'otro', t);
const TW = db.prepare(`INSERT INTO trafico_whatsapp (campana, colaWhatsapp, fechaInicio, fechaFin, totalWhatsapp, contestados, abandonados,
  serviceLevel10secPct, serviceLevel20secPct, serviceLevel30secPct, asaSegundos, ataSegundos, archivoNombre, cargadoPorNombre, createdAt)
  VALUES (?,?,?,?,?,?,?,?,?,?,?,?,'prueba','prueba',?)`);
TW.run(C, W3P, '2026-11-02', '2026-11-02', 100, 90, 10, 50, 60, 70, 60, 30, t);
const TT = db.prepare("INSERT INTO whatsapp_tiempos (campana, skill, fecha, hora, segundos, archivoNombre, cargadoPorNombre, createdAt) VALUES (?, ?, ?, 9, ?, 'prueba', 'prueba', ?)");
for (const s of [10, 200, 400]) TT.run(C, W3P, '2026-11-02', s, t);
const TP = db.prepare("INSERT INTO tipificaciones (campana, canal, agente, fecha, hora, tipificacion, skill, tipoInteraccion, createdAt) VALUES (?, 'WHATSAPP', ?, ?, ?, ?, ?, ?, ?)");
TP.run(C, 'ANA PRUEBA', '2026-11-02', '09:10:00', 'AGENDADA_InConexion', 'WHATSAPP 3P', 'inbound', t);
OC.cargarChats(db, { campana: C, desde: '2026-11-01', hasta: '2026-11-30', archivoNombre: 'prueba', filas: [
  { cierre: '2026-11-02', agente: 'ANA PRUEBA', ini: seg('2026-11-02', '09:00:00'), fin: seg('2026-11-02', '09:10:00') },
] });
OC.cargarDia(db, { campana: C, fecha: '2026-11-02', archivoNombre: 'prueba', filas: [
  { agenteId: '1', agente: 'ANA PRUEBA', ocupacion: 80, loginSeg: 28800, ocupadoSeg: 20000, baseSeg: 28800 },
] });
db.prepare(`INSERT INTO inasistencias (campana, mes, sede, especialidad, entidad, cancelada, inasistencia, pendiente, atendidas, total,
  archivoNombre, cargadoPorNombre, createdAt) VALUES (?, '2026-10', 'SEDE NORTE', 'AUDIOLOGIA', 'EPS UNO', 5, 10, 5, 80, 100, 'prueba', 'prueba', ?)`).run(C, t);

// Agendas con los casos de la traducción (AGENDAS_FUENTE): formato anterior (alias, sede por nombre en cualquier forma,
// líneas que no son GENERAL ni 3P, vacíos) y base cruda (asesor por usuario y fecha de cambio, línea por código, sede por código).
const AGF = db.prepare(`INSERT INTO agendas (campana, asesor, sede, examen, especialidad, profesional, fechaSolicitud, tipoLinea, entidad,
  usuario, codigoEntidad, createdAt) VALUES (?, ?, ?, 'E', ?, 'P', ?, ?, ?, ?, ?, ?)`);
const ag = (campana, asesor, sede, esp, fecha, linea, ent, usuario, codigo) => AGF.run(campana, asesor, sede, esp, fecha, linea, ent, usuario || null, codigo || null, t);
ag(C, 'ANA PRUEBA', 'SEDE PRINCIPAL', 'AUDIOLOGIA', '2026-11-02 08:00:00', '3P', 'EPS UNO');
ag(C, 'ANA PRUEBA', 'Sede Principal', 'AUDIOLOGIA', '2026-11-02 09:00:00', '3P', 'EPS UNO');
ag(C, 'ANITA P', 'SEDE POBLADO', 'FONIATRIA', '2026-11-02 10:00:00', 'GENERAL', 'EPS DOS'); // alias de ANA PRUEBA
ag(C, 'BETO PRUEBA', 'SEDE NORTE', 'FONIATRIA', '2026-11-03 10:00:00', 'REGIMEN', 'EPS DOS'); // se ve como 3P
ag(C, 'BETO PRUEBA', 'SEDE NORTE', 'FONIATRIA', '2026-11-03 11:00:00', '3P', 'EPS DOS'); // mismo día y asesor: fila aparte
ag(C, 'CARLA PRUEBA', '', '', '2026-11-03 12:00:00', '', ''); // vacíos
ag(C, 'CARLA PRUEBA', ' sede poblado ', 'AUDIOLOGIA', '2025-12-31 23:59:59', 'general', 'PARTICULAR / OTRA'); // otro año
ag(C, 'DIEGO PRUEBA', 'SEDE RIONEGRO', 'AUDIOLOGIA', '2026-01-15', 'GENERAL', 'EPS UNO'); // fecha sin hora
ag(C, 'U-ANA', '1', 'AUDIOLOGIA', '2026-11-02 08:30:00', '3P', 'EPS UNO', 'U-ANA', 'COD-GEN');
ag(C, 'U-ANA', '01', 'AUDIOLOGIA', '2026-11-03 08:30:00', '3P', 'EPS UNO', 'U-ANA', 'COD-3P'); // desde el 03, ANA NUEVA
ag(C, 'U-ANA', '99', 'FONIATRIA', '2026-11-03 09:30:00', '3P', 'EPS TRES', 'U-ANA', 'COD-OTRO'); // código fuera de la lista: 3P
ag(C, 'U-NADIE', '2', 'FONIATRIA', '2026-11-04 10:00:00', '3P', 'EPS UNO', 'U-NADIE', 'COD-GEN'); // usuario sin asesor
ag('MOBILIZE', 'OTRA CAMPAÑA', 'SEDE X', 'X', '2026-11-02 08:00:00', 'GENERAL', 'X'); // otro cliente: nunca sale
const AU = db.prepare('INSERT INTO agendas_usuarios (campana, usuario, asesor, fechaCambio, updatedAt) VALUES (?, ?, ?, ?, ?)');
AU.run(C, 'U-ANA', 'ANA PRUEBA', null, t);
AU.run(C, 'U-ANA', 'ANA NUEVA', '2026-11-03', t);
const AC = db.prepare('INSERT INTO agendas_codigos_entidad (campana, codigo, linea, updatedAt) VALUES (?, ?, ?, ?)');
AC.run(C, 'COD-GEN', 'GENERAL', t);
AC.run(C, 'COD-3P', '3P', t);
const ALIAS = db.prepare("INSERT INTO alias_asesores (campana, alias, canonico, createdAt) VALUES (?, ?, ?, ?)");
ALIAS.run(C, 'ANITA P', 'ANA PRUEBA', t);

// ── Ayudas ──
const auth = (tk) => ({ Authorization: 'Bearer ' + tk });
const pedir = (tk) => request(app).get('/api/orlant/nuevo/datos').set(auth(tk));
const fresco = () => ON.datos(db, null, C); // calculado ahora, sin caché
// Sube la versión de datos (como lo haría cualquier escritura): la caché queda vieja y se vacía en el siguiente uso.
const subirVersion = () => db.prepare('UPDATE datos_version SET n = n + 1 WHERE id = 1').run();
// Cuenta cuántas veces se arma el tablero (la consulta del Flujo, la primera de datos()) mientras corre fn.
const SQL_FLUJO = /FROM calidad_nivel_servicio_diario WHERE campana = \? ORDER BY fecha, skillName/;
async function contarCalculos(fn) {
  const original = db.prepare;
  let n = 0;
  db.prepare = function (sql) {
    if (SQL_FLUJO.test(String(sql))) n++;
    return original.apply(this, arguments);
  };
  try {
    const r = await fn();
    return { r, n };
  } finally {
    db.prepare = original;
  }
}
// Desde la v1.359.3 el hilo manda primero, en mensajes aparte (`parcial`), las tareas que van primero (el ORLANT nuevo),
// y al final las demás: aquí se juntan como si fueran un solo mensaje (las firmas de los parciales, para revisarlas).
function recibirTodo(w) {
  return new Promise((ok, mal) => {
    const antes = [];
    const firmasParciales = [];
    const fallidas = [];
    w.on('message', (r) => {
      if (r.parcial) { antes.push(...r.pares); firmasParciales.push(r.firma); fallidas.push(...(r.fallidas || [])); return; }
      ok({ ...r, pares: antes.concat(r.pares), firmasParciales, fallidas });
    });
    w.once('error', mal);
  });
}
const disparadores = (tabla) => db.prepare("SELECT COUNT(*) AS n FROM sqlite_master WHERE type = 'trigger' AND tbl_name = ? AND name LIKE 'dv_%'").get(tabla).n;

// Las 4 consultas de Agendas de antes (v1.359.1), para comparar (sede, especialidad y entidad, por mes desde el 21/12/2026).
function agendasAntes(campana) {
  const { where, params } = AG.agendasWhereClausulas({ campana }, false, db);
  const linea = (l) => (l === 'GENERAL' ? 'GENERAL' : '3P');
  const agd = db.prepare(`SELECT substr(fechaSolicitud,1,10) AS d, tipoLinea AS l, asesor AS a, COUNT(*) AS n
    FROM ${AG.AGENDAS_FUENTE} WHERE ${where} GROUP BY d, l, a ORDER BY d, l, a`).all(params).map((r) => [r.d, linea(r.l), r.a, r.n]);
  const por = (col) => db.prepare(`SELECT substr(fechaSolicitud,1,7) AS y, tipoLinea AS l, ${col} AS v, COUNT(*) AS n
    FROM ${AG.AGENDAS_FUENTE} WHERE ${where} GROUP BY y, l, v ORDER BY y, l, v`).all(params).map((r) => [r.y, linea(r.l), r.v, r.n]);
  return { agd, sede: por('sede'), esp: por('especialidad'), ent: por('entidad') };
}

test('cada tabla que lee el tablero tiene sus disparadores de datos_version desde el arranque (también la ocupación)', () => {
  // Sin llamar a asegurarDatosVersion aquí: la ocupación se crea en db.js antes de poner los disparadores.
  const original = db.prepare;
  const sqls = [];
  db.prepare = function (sql) { sqls.push(String(sql)); return original.apply(this, arguments); };
  try { fresco(); } finally { db.prepare = original; }
  const existen = new Set(db.prepare("SELECT name FROM sqlite_master WHERE type = 'table'").all().map((r) => r.name));
  const leidas = new Set();
  for (const s of sqls) for (const m of s.matchAll(/\b(?:FROM|JOIN)\s+([A-Za-z_][A-Za-z0-9_]*)/g)) if (existen.has(m[1])) leidas.add(m[1]);
  for (const tabla of ['calidad_nivel_servicio_diario', 'tipificaciones', 'wolkvox_ocupacion', 'wolkvox_ocupacion_chats', 'agendas',
    'agendas_usuarios', 'agendas_codigos_entidad', 'alias_asesores', 'trafico_whatsapp', 'whatsapp_tiempos', 'inasistencias']) {
    assert.ok(leidas.has(tabla), 'el tablero lee ' + tabla);
  }
  for (const tabla of leidas) {
    assert.ok(!dbMod.TABLAS_SIN_VERSION_DATOS.includes(tabla), tabla + ' no puede quedar fuera de datos_version');
    assert.equal(disparadores(tabla), 3, tabla + ': un cambio aquí tiene que vaciar la caché');
  }
});

test('Agendas en una sola pasada: los mismos conteos y el mismo orden que las 4 consultas de antes', () => {
  const antes = agendasAntes(C);
  // Los datos tocan los casos difíciles de la traducción.
  assert.ok(antes.agd.some((r) => r[2] === 'ANA NUEVA'), 'asesor por fecha de cambio');
  assert.ok(antes.agd.some((r) => r[2] === 'Usuario U-NADIE (sin asesor)'));
  assert.ok(!antes.agd.some((r) => r[2] === 'ANITA P'), 'el alias se aplica');
  assert.equal(antes.agd.filter((r) => r[0] === '2026-11-03' && r[2] === 'BETO PRUEBA').length, 2, 'REGIMEN y 3P: dos filas, como antes');
  assert.ok(antes.sede.some((r) => r[2] === 'Sede 99') && antes.sede.some((r) => r[2] === 'Sede Poblado'));
  assert.ok(!JSON.stringify(antes).includes('OTRA CAMPAÑA'));

  assert.deepEqual(ON.agendasTodas(db, C), antes);
  const d = fresco();
  assert.deepEqual(d.agd, antes.agd);
  assert.deepEqual(d.agx, { sede: antes.sede, esp: antes.esp, ent: antes.ent });

  // Una sola lectura de la fuente traducida (antes, 4: una por agrupado).
  const original = db.prepare;
  let lecturas = 0;
  db.prepare = function (sql) { if (String(sql).includes(AG.AGENDAS_FUENTE)) lecturas++; return original.apply(this, arguments); };
  try { fresco(); } finally { db.prepare = original; }
  assert.equal(lecturas, 1);
});

test('misma respuesta con y sin caché, byte a byte, con «private, no-store»; la segunda apertura no vuelve a calcular', async () => {
  const admin = await tokenFor('admin', MASTER_PASSWORD);
  const cli = await tokenFor('agomez', SEED.agomez);
  // «Sin caché»: el manejador de antes (res.json de datos() recién calculado), con la misma compresión.
  const antes = express();
  antes.use(compression());
  antes.get('/datos', (req, res) => { res.set('Cache-Control', 'private, no-store'); res.json(ON.datos(db, { rol: 'ADMIN' }, C)); });
  const r0 = await request(antes).get('/datos');
  assert.equal(r0.status, 200);

  subirVersion();
  const a = await contarCalculos(() => pedir(admin));
  assert.equal(a.n, 1, 'la primera apertura lo arma');
  const b = await contarCalculos(() => pedir(admin));
  assert.equal(b.n, 0, 'la segunda sale de la caché');
  const c = await contarCalculos(() => pedir(cli));
  assert.equal(c.n, 0, 'la cuenta de cliente recibe la misma (con los nombres reales, desde el 10/12)');
  for (const r of [a.r, b.r, c.r]) {
    assert.equal(r.status, 200);
    assert.equal(r.text, r0.text, 'el mismo cuerpo, byte a byte');
    assert.equal(r.headers['content-type'], r0.headers['content-type']);
    assert.equal(r.headers['content-type'], 'application/json; charset=utf-8');
    assert.equal(r.headers['cache-control'], 'private, no-store', 'el navegador no la guarda');
    assert.equal(r.headers.etag, r0.headers.etag);
  }
  assert.deepEqual(a.r.body, fresco());
  assert.ok(a.r.text.length > 1000 && a.r.text.includes('ANA PRUEBA'));
});

test('cargas, eliminar y deshacer del Centro de cargas, Wolkvox, listas y alias se ven en la siguiente apertura', async () => {
  const admin = await tokenFor('admin', MASTER_PASSWORD);
  const abrir = async () => {
    const r = await pedir(admin);
    assert.equal(r.status, 200);
    assert.deepEqual(r.body, fresco(), 'igual a lo recién calculado');
    return r.body;
  };
  let d = await abrir();
  await abrir(); // ya en caché

  // 1) Inasistencia por la ruta de carga de siempre (Excel).
  const up = await request(app).post('/api/calidad/inasistencia/carga').set(auth(admin))
    .send({ campana: C, archivoNombre: 'ina.xlsx', filas: [['2026-09', 'SEDE NORTE', 'AUDIOLOGIA', 'EPS UNO', 1, 2, 3, 40, 46]] });
  assert.equal(up.status, 201, JSON.stringify(up.body));
  d = await abrir();
  assert.deepEqual(d.ina.mes.find((r) => r[0] === '2026-09'), ['2026-09', '', 40, 2, 3, 1]);

  // 2) Eliminar ese mes en el Centro de cargas.
  const del = await request(app).delete('/api/centro-cargas/' + C + '/inasistencia/2026-09').set(auth(admin));
  assert.equal(del.status, 200, JSON.stringify(del.body));
  d = await abrir();
  assert.ok(!d.ina.mes.some((r) => r[0] === '2026-09'), 'el mes borrado ya no sale');

  // 3) Deshacer.
  const des = await request(app).post('/api/centro-cargas/versiones/' + del.body.version.id + '/deshacer').set(auth(admin));
  assert.equal(des.status, 200, JSON.stringify(des.body));
  d = await abrir();
  assert.ok(d.ina.mes.some((r) => r[0] === '2026-09'), 'vuelve al deshacer');

  // 4) Wolkvox: ocupación del día (reemplazo) y chats de WhatsApp.
  OC.cargarDia(db, { campana: C, fecha: '2026-11-02', archivoNombre: 'prueba', filas: [
    { agenteId: '1', agente: 'ANA PRUEBA', ocupacion: 55, loginSeg: 28800, ocupadoSeg: 15000, baseSeg: 28800 },
  ] });
  d = await abrir();
  assert.equal(d.ocu.find((o) => o.d === '2026-11-02' && o.n === 'ANA PRUEBA').oc, 55);
  const antesChats = d.chatsInfo.total;
  OC.cargarChats(db, { campana: C, desde: '2026-11-05', hasta: '2026-11-05', archivoNombre: 'prueba', filas: [
    { cierre: '2026-11-05', agente: 'BETO PRUEBA', ini: seg('2026-11-05', '10:00:00'), fin: seg('2026-11-05', '10:20:00') },
  ] });
  d = await abrir();
  assert.equal(d.chatsInfo.total, antesChats + 1);

  // 5) Flujo, CDR, Tráfico de WhatsApp y tiempos (la API de las 7:00 o una carga: cualquier escritura).
  FL.run(C, '2026-11-04', S3P, 77, 70, 7, 60, 70, 80, 10, 20, 210, t);
  d = await abrir();
  assert.ok(d.call.some((r) => r.d === '2026-11-04' && r.i === 77));
  TL.run(C, 'ANA PRUEBA', '2026-11-04', 'INFORMACION', S3P, 90, 'inbound', t);
  d = await abrir();
  assert.ok(d.mot.some((r) => r[1] === '2026-11-04'));
  TW.run(C, W3P, '2026-11-04', '2026-11-04', 33, 30, 3, null, null, null, 15, 20, t);
  d = await abrir();
  assert.ok(d.wpp.some((r) => r.d === '2026-11-04' && r.i === 33));
  TT.run(C, W3P, '2026-11-04', 500, t);
  d = await abrir();
  assert.ok(d.wans.some((r) => r[1] === '2026-11-04'));

  // 6) Agendas: una carga nueva y las listas de Administrativo (Usuarios y Entidades) y los alias.
  ag(C, 'ELENA PRUEBA', 'SEDE NORTE', 'AUDIOLOGIA', '2026-11-05 08:00:00', 'GENERAL', 'EPS UNO');
  d = await abrir();
  assert.ok(d.agd.some((r) => r[2] === 'ELENA PRUEBA'));
  AU.run(C, 'U-NADIE', 'NADIA PRUEBA', null, t);
  d = await abrir();
  assert.ok(d.agd.some((r) => r[2] === 'NADIA PRUEBA') && !d.agd.some((r) => r[2] === 'Usuario U-NADIE (sin asesor)'));
  AC.run(C, 'COD-OTRO', 'GENERAL', t);
  d = await abrir();
  assert.ok(d.agd.some((r) => r[0] === '2026-11-03' && r[1] === 'GENERAL' && r[2] === 'ANA NUEVA'));
  ALIAS.run(C, 'BETO PRUEBA', 'ROBERTO PRUEBA', t);
  d = await abrir();
  assert.ok(d.agd.some((r) => r[2] === 'ROBERTO PRUEBA') && !d.agd.some((r) => r[2] === 'BETO PRUEBA'));

  // 7) Un borrado cualquiera.
  db.prepare("DELETE FROM calidad_nivel_servicio_diario WHERE campana = ? AND fecha = '2026-11-04'").run(C);
  d = await abrir();
  assert.ok(!d.call.some((r) => r.d === '2026-11-04'));
});

test('403 y 401 sin calcular ni guardar nada en la caché', async () => {
  const inv = await tokenFor('mlopez', SEED.mlopez); // INVENTARIO: sin ORLANT
  const admin = await tokenFor('admin', MASTER_PASSWORD);
  subirVersion();
  // Se deja la caché al día con una clave cualquiera: 1 entrada.
  opcionesConCache(db, JSON.stringify(['prueba-403']), () => 1);
  assert.equal(tamanoCache(db), 1);
  const r403 = await contarCalculos(() => pedir(inv));
  assert.equal(r403.r.status, 403);
  assert.equal(r403.n, 0, 'no se arma el tablero');
  const r401 = await contarCalculos(() => request(app).get('/api/orlant/nuevo/datos'));
  assert.equal(r401.r.status, 401);
  assert.equal(r401.n, 0);
  assert.equal(tamanoCache(db), 1, 'nada nuevo en la caché');
  // Quien sí tiene permiso lo arma ahora: el 403 no lo había dejado guardado.
  const ok = await contarCalculos(() => pedir(admin));
  assert.equal(ok.r.status, 200);
  assert.equal(ok.n, 1);
  assert.equal(tamanoCache(db), 2);
});

test('el precalentado (hilo aparte, solo lectura) deja lista la misma respuesta, sin errores', async () => {
  // Una tarea suya, y ninguna de un cliente sin el tablero nuevo.
  assert.equal(pre.tareasDe(db, C).filter((x) => x.clave === ON.claveDatos(C)).length, 1);
  assert.ok(!pre.tareasDe(db, 'SURA').some((x) => x.clave.includes('orlant-nuevo'))); // MOBILIZE ya tiene ficha (24/12/2026)

  const admin = await tokenFor('admin', MASTER_PASSWORD);
  subirVersion(); // caché vacía, como después de una carga
  const r = await recibirTodo(new Worker(path.join(__dirname, '..', 'opciones-precalentar-hilo.js'), { workerData: { archivo: db.name } }));
  assert.equal(r.errores, 0, 'ninguna tarea falló en el hilo (la base va en solo lectura)');
  assert.equal(r.firma, firmaDatos(db));
  assert.equal(r.firmasParciales.length, 3, 'el ORLANT nuevo y los dos básicos (21/12/2026), cada uno en un mensaje aparte');
  for (const f of r.firmasParciales) assert.equal(f, r.firma, 'de la misma foto');
  assert.deepEqual(r.fallidas, []);
  const par = r.pares.find(([clave]) => clave === ON.claveDatos(C));
  assert.ok(par, 'el hilo calculó el ORLANT nuevo');
  assert.equal(typeof par[1], 'string', 'ya en texto');
  assert.equal(par[1], ON.datosTexto(db, C), 'el mismo texto que en el hilo principal');
  assert.ok(guardarOpciones(db, r.firma, r.pares) > 0);
  const res = await contarCalculos(() => pedir(admin));
  assert.equal(res.r.status, 200);
  assert.equal(res.n, 0, 'la primera apertura ya no lo arma');
  assert.equal(res.r.text, par[1]);
});

// ── Navegador (orlant-nuevo.js) con un DOM mínimo ──
const L = require('../../public/js/orlant-nuevo-logic.js');
const SV = require('../../public/js/orlant-nuevo-svg.js');
Object.assign(global, L, { svPonerAncho: SV.svPonerAncho });
const STA = require('../../public/js/orlant-nuevo-sta.js');
Object.assign(global, require('../../public/js/orlant-totales.js'));
Object.assign(global, STA, require('../../public/js/orlant-nuevo-sta-logic.js'));
const ONJ = require('../../public/js/orlant-nuevo.js');
Object.assign(global, { _on: ONJ._on, _onEsc: (s) => String(s), onPestanaAbierta: ONJ.onPestanaAbierta, onTotHuecoHtml: () => '<div id="on-tot"></div>' });

function montar() {
  const els = {};
  const crear = (id) => {
    const e = { id, html: '', pintadas: 0, hidden: false, clientWidth: 0, style: { setProperty() {} }, contains: () => false, querySelector: () => null };
    Object.defineProperty(e, 'innerHTML', { get() { return this.html; }, set(v) { this.html = v; this.pintadas++; } });
    els[id] = e;
    return e;
  };
  const host = crear('on-host'), menu = crear('on-nav-lista'), ua = crear('on-ultima-act');
  crear('on-tip');
  global.window = { innerWidth: 1440, innerHeight: 900 };
  global.document = { getElementById: (id) => els[id] || null, querySelector: () => null, activeElement: null };
  global.gdUltimaActTexto = (f, corto) => (corto ? 'corto ' : 'Última actualización: ') + f;
  const pedidos = [];
  global.apiRequest = (metodo, ruta) => new Promise((ok, mal) => pedidos.push({ metodo, ruta, ok, mal }));
  // Responde el pedido de esa ruta (el último, o el de la apertura `vez`, contando desde 0).
  const responder = (ruta, valor, vez) => {
    const l = pedidos.filter((p) => p.ruta === ruta);
    const p = l[vez === undefined ? l.length - 1 : vez];
    if (valor instanceof Error) p.mal(valor); else p.ok(valor);
  };
  Object.assign(ONJ._on, { seccion: 'inbound', canal: 'call', datos: null, error: null });
  ONJ._on.sta.hay = null; ONJ._on.eq.hay = null; ONJ._on.tot.hay = null;
  return { host, menu, ua, pedidos, responder };
}
const vuelta = () => new Promise((r) => setImmediate(r));
const secciones = (html) => [...html.matchAll(/data-on-seccion="(\w+)"/g)].map((m) => m[1]).join(',');
const DATOS_VACIOS = { campana: C, call: [], wpp: [] };
const R_UA = '/dashboard/ultima-actualizacion?campana=ORLANT', R_STA = '/orlant/sta/hay', R_TOT = '/orlant/totales/hay', R_EQ = '/orlant/equidad/hay', R_DATOS = '/orlant/nuevo/datos';
// 23/12 (pedido del usuario): Inasistencia, 3P y Gestión correo salen con permiso aunque no tengan datos («Aún no hay base cargada»). Desde
// ese mismo día (pedido de Edwin) son pestañas de «STA y gestiones proactivas».
const NADA = { ina: false, ord: false, correo: false };

test('navegador: esqueleto al abrir y el menú completo apenas responde cada ruta, sin esperar los datos', async () => {
  const { host, menu, ua, pedidos, responder } = montar();
  const fin = ONJ.onCargar();
  assert.deepEqual(pedidos.map((p) => p.metodo + ' ' + p.ruta), ['GET ' + R_UA, 'GET ' + R_STA, 'GET ' + R_TOT, 'GET ' + R_EQ, 'GET ' + R_DATOS], 'las 5 a la vez');
  assert.match(host.html, /<div class="on-esqueleto">/, 'el esqueleto mientras llegan los datos');
  assert.match(host.html, /role="status" aria-live="polite"><span class="spinner" aria-hidden="true"><\/span>Cargando el tablero…/);
  assert.match(host.html, /<div class="on-sk-cuerpo" aria-hidden="true">/);
  assert.equal(secciones(host.html), 'inbound,servicio,outbound,agendas,calidad');
  const cuerpo = host.pintadas;

  responder(R_STA, { hay: true });
  await vuelta();
  assert.equal(secciones(menu.html), 'inbound,servicio,outbound,agendas,calidad,proactivas', 'la entrada de la STA aparece apenas responde');
  assert.equal(host.pintadas, cuerpo, 'sin volver a pintar el cuerpo (el esqueleto sigue)');
  responder(R_EQ, { hay: true });
  await vuelta();
  assert.equal(secciones(menu.html), 'inbound,servicio,outbound,agendas,calidad,proactivas,equidad');
  assert.deepEqual(ONJ.onPestanas(ONJ._on.sta.hay, ONJ._on.tot.hay), ['sta']);
  responder(R_TOT, { ina: false, ord: false, correo: true });
  await vuelta();
  assert.equal(secciones(menu.html), 'inbound,servicio,outbound,agendas,calidad,proactivas,equidad', 'los otros tres módulos no agregan entradas: son sus pestañas');
  assert.deepEqual(ONJ.onPestanas(ONJ._on.sta.hay, ONJ._on.tot.hay), ['sta', 'ina', 'ord', 'correo']);
  responder(R_UA, { fechaColombia: '15/12/2026 07:05:00' });
  await vuelta();
  assert.match(ua.html, /Última actualización: 15\/12\/2026 07:05:00/);
  assert.equal(ua.hidden, false);
  assert.equal(host.pintadas, cuerpo);

  responder(R_DATOS, DATOS_VACIOS);
  await fin;
  assert.doesNotMatch(host.html, /on-esqueleto/, 'llegaron los datos: se va el esqueleto');
  assert.match(host.html, /Todavía no hay Flujo de llamadas de entrada de ORLANT\./);
  assert.equal(secciones(host.html), 'inbound,servicio,outbound,agendas,calidad,proactivas,equidad', 'el menú completo sigue');
});

test('navegador: los datos se pintan aunque STA y Equidad no hayan respondido; si fallan, el aviso con «Intentar de nuevo»', async () => {
  const { host, menu, responder } = montar();
  const fin = ONJ.onCargar();
  responder(R_DATOS, DATOS_VACIOS);
  await vuelta();
  assert.match(host.html, /Todavía no hay Flujo de llamadas de entrada de ORLANT\./, 'no espera a las otras 4');
  responder(R_STA, new Error('403'));
  responder(R_TOT, new Error('403'));
  responder(R_EQ, { hay: false });
  responder(R_UA, null);
  await fin;
  assert.equal(secciones(menu.html), 'inbound,servicio,outbound,agendas,calidad', 'sin permiso o sin datos, no aparecen');

  const m = montar();
  const fin2 = ONJ.onCargar();
  m.responder(R_DATOS, new Error('Error del servidor'));
  m.responder(R_STA, { hay: false }); m.responder(R_TOT, NADA); m.responder(R_EQ, { hay: false }); m.responder(R_UA, null);
  await fin2;
  assert.match(m.host.html, /role="alert"><p>No se pudo cargar el tablero: Error del servidor<\/p><button type="button" class="on-btn" data-on-accion="reintentar">Intentar de nuevo<\/button>/);
});

test('navegador: las respuestas de una apertura anterior ya no pintan nada', async () => {
  const { host, menu, pedidos, responder } = montar();
  const primera = ONJ.onCargar();
  const segunda = ONJ.onCargar(); // «Intentar de nuevo» o volver a abrir antes de que respondiera
  assert.equal(pedidos.length, 10);
  const cuerpo = host.pintadas, menuAntes = menu.html;
  responder(R_STA, { hay: true }, 0);
  responder(R_TOT, { ina: true, ord: true, correo: true }, 0);
  responder(R_EQ, { hay: true }, 0);
  responder(R_UA, { fechaColombia: '01/01/2026 00:00:00' }, 0);
  responder(R_DATOS, DATOS_VACIOS, 0);
  await primera;
  assert.equal(host.pintadas, cuerpo, 'la primera no pinta');
  assert.equal(menu.html, menuAntes);
  assert.equal(ONJ._on.sta.hay, null);
  assert.equal(ONJ._on.tot.hay, null);
  assert.equal(ONJ._on.datos, null);
  responder(R_STA, { hay: false }, 1);
  responder(R_TOT, NADA, 1);
  responder(R_EQ, { hay: true }, 1);
  responder(R_UA, null, 1);
  await vuelta();
  responder(R_DATOS, DATOS_VACIOS, 1);
  await segunda;
  assert.equal(secciones(host.html), 'inbound,servicio,outbound,agendas,calidad,proactivas,equidad', 'la segunda sí');
});

test('navegador: con la STA abierta y sin permiso esta vez, vuelve a Tráfico inbound cuando respondieron las dos rutas (y el foco del menú no se pierde)', async () => {
  const { host, menu, responder } = montar();
  Object.assign(ONJ._on, { seccion: 'proactivas', pestana: 'sta' });
  ONJ._on.sta.hay = true; // de la apertura anterior
  const fin = ONJ.onCargar();
  assert.match(host.html, /Cargando la base STA…/);
  responder(R_STA, new Error('403'));
  await vuelta();
  assert.deepEqual([ONJ._on.seccion, /Cargando/.test(host.html), /Aún no hay base/.test(host.html)], ['proactivas', true, false], 'falta saber si ve las otras pestañas');
  responder(R_TOT, new Error('403'));
  await vuelta();
  assert.equal(ONJ._on.seccion, 'inbound');
  assert.match(host.html, /<div class="on-esqueleto">/, 'se vuelve a pintar el cuerpo con el esqueleto');
  assert.equal(secciones(host.html), 'inbound,servicio,outbound,agendas,calidad');
  // Si el foco estaba en un botón del menú, vuelve a ese botón después de repintar el menú.
  let enfocado = null;
  menu.contains = () => true;
  menu.querySelector = (sel) => ({ focus() { enfocado = sel; } });
  global.document.activeElement = { getAttribute: () => 'agendas' };
  responder(R_EQ, { hay: true });
  await vuelta();
  assert.equal(secciones(menu.html), 'inbound,servicio,outbound,agendas,calidad,equidad');
  assert.equal(enfocado, '[data-on-seccion="agendas"]');
  responder(R_UA, null);
  responder(R_DATOS, DATOS_VACIOS);
  await fin;
  // Si solo falla la STA, se queda y pasa a la primera pestaña que sí puede ver.
  const m = montar();
  Object.assign(ONJ._on, { seccion: 'proactivas', pestana: 'sta' });
  const fin2 = ONJ.onCargar();
  m.responder(R_STA, new Error('caída')); m.responder(R_TOT, { ina: true, ord: false, correo: false });
  await vuelta();
  assert.deepEqual([ONJ._on.seccion, ONJ.onPestanaAbierta()], ['proactivas', 'ina']);
  assert.match(m.host.html, /data-on-pestana="ina" aria-selected="true"/);
  m.responder(R_EQ, { hay: false }); m.responder(R_UA, null); m.responder(R_DATOS, DATOS_VACIOS);
  await fin2;
});

test('navegador: con la STA abierta y la base vacía, se queda y dice que aún no hay base (23/12)', async () => {
  const { host, menu, responder } = montar();
  Object.assign(ONJ._on, { seccion: 'proactivas', pestana: 'sta' });
  const fin = ONJ.onCargar();
  assert.doesNotMatch(host.html, /Aún no hay base/, 'mientras no responde, no lo dice');
  responder(R_STA, { hay: false });
  await vuelta();
  assert.deepEqual([ONJ._on.seccion, ONJ.onPestanaAbierta()], ['proactivas', 'sta']);
  assert.match(host.html, /role="status"><h3>Aún no hay base cargada<\/h3>/);
  assert.doesNotMatch(host.html, /data-on-modulo/, 'sin el botón: no se sabe si gestiona');
  responder(R_TOT, Object.assign({ gestor: true }, NADA));
  await vuelta();
  assert.match(host.html, /data-on-modulo="sta">Ir a STA<\/button>/);
  assert.match(host.html, /data-on-pestana="ina"/);
  responder(R_EQ, { hay: false }); responder(R_UA, null); responder(R_DATOS, DATOS_VACIOS);
  await fin;
});

test('esqueleto: diez tarjetas y dos gráficas, solo con variables de color, y quieto si se pide menos movimiento', () => {
  const h = ONJ.onEsqueletoHtml();
  assert.equal((h.match(/class="on-sk on-sk-kpi"/g) || []).length, 10);
  assert.equal((h.match(/class="on-card on-sk-graf"/g) || []).length, 2);
  const css = fs.readFileSync(path.join(__dirname, '..', '..', 'public', 'css', 'orlant-nuevo.css'), 'utf8');
  const bloque = css.slice(css.indexOf('.on-sk-aviso'), css.indexOf('.on-sk-area'));
  assert.ok(bloque.length > 0);
  assert.doesNotMatch(bloque, /#[0-9a-f]{3,8}\b|rgba?\(/i, 'sin colores escritos a mano');
  assert.match(bloque, /background:linear-gradient\(90deg,var\(--c-border\) 25%,var\(--c-surface-subtle\) 50%,var\(--c-border\) 75%\)/);
  const reducido = css.slice(css.indexOf('@media (prefers-reduced-motion:reduce){'));
  assert.match(reducido.slice(0, reducido.indexOf('\n}')), /\.on-sk\{animation:none;\}/);
});
