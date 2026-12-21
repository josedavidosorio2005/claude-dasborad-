// orlant-nuevo-arranque-15dic.test.js — El ORLANT nuevo justo después de un deploy (v1.359.3, pedido del usuario, 15/12/2026).
// Medido el 15/12 en producción: con la caché vacía, la primera apertura en los primeros segundos del arranque tardó 8,2 s,
// porque se armaba en el hilo principal mientras el hilo aparte precalentaba todo, y mientras tanto el servidor no atendía a
// nadie. Ahora:
//   - el hilo aparte arma primero el ORLANT nuevo y lo entrega apenas lo tiene, en un mensaje aparte de la misma lectura;
//   - la ruta, si no está en la caché, espera lo que trae el hilo (sin armarlo en el hilo principal y sin frenar a los demás);
//     si el hilo no lo va a traer, lo arma como antes, con los datos al día;
//   - al arrancar, el hilo empieza a los 500 ms (antes, a los 3 s), y antes si alguien abre el tablero.
// Datos SIEMPRE inventados.
'use strict';
const { test, after } = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
const { EventEmitter } = require('events');
const { Worker } = require('worker_threads');
const { app, db, request, tokenFor, MASTER_PASSWORD, SEED, cleanup } = require('./helpers');
const ON = require('../orlant-nuevo');
const pre = require('../opciones-precalentar');
const { opcionesConCache, opcionGuardada, tamanoCache, firmaDatos } = require('../cache-opciones');

after(cleanup);

const C = 'ORLANT';
const t = new Date().toISOString();
const S3P = 'CALL INBOUND ORLANT 3P', SGEN = 'CALL INBOUND ORLANT GENERAL';
const HILO = path.join(__dirname, '..', 'opciones-precalentar-hilo.js');

// ── Datos inventados ──
const FL = db.prepare(`INSERT INTO calidad_nivel_servicio_diario (campana, fecha, skillName, totalLlamadas, contestadas, llamadasAbandonadas,
  serviceLevel20secPct, asaSegundos, ahtSegundos, createdAt) VALUES (?,?,?,?,?,?,?,?,?,?)`);
FL.run(C, '2026-11-02', S3P, 100, 90, 10, 80, 12, 200, t);
FL.run(C, '2026-11-02', SGEN, 200, 150, 50, 60, 40, 260, t);
FL.run(C, '2026-11-03', S3P, 120, 110, 10, 85, 10, 210, t);
const TL = db.prepare(`INSERT INTO tipificaciones (campana, canal, agente, fecha, hora, tipificacion, skill, duracionSeg, tipoInteraccion, createdAt)
  VALUES (?, 'LLAMADAS', ?, ?, '09:00:00', ?, ?, ?, 'inbound', ?)`);
TL.run(C, 'ANA PRUEBA', '2026-11-02', 'AGENDADA_InConexion', S3P, 100, t);
TL.run(C, 'BETO PRUEBA', '2026-11-03', 'INFORMACION', SGEN, 300, t);
db.prepare(`INSERT INTO agendas (campana, asesor, sede, examen, especialidad, profesional, fechaSolicitud, tipoLinea, entidad, createdAt)
  VALUES (?, 'ANA PRUEBA', 'SEDE NORTE', 'E', 'AUDIOLOGIA', 'P', '2026-11-02 08:00:00', '3P', 'EPS UNO', ?)`).run(C, t);

// ── Ayudas ──
const auth = (tk) => ({ Authorization: 'Bearer ' + tk });
const pedir = (tk) => request(app).get('/api/orlant/nuevo/datos').set(auth(tk));
const fresco = () => ON.datos(db, null, C);
// Sube la versión de datos (como cualquier escritura): la caché queda vacía, como justo después de un deploy.
const subirVersion = () => db.prepare('UPDATE datos_version SET n = n + 1 WHERE id = 1').run();
const silencio = { log() {}, error() {} };
const esperar = (ms) => new Promise((ok) => setTimeout(ok, ms));
async function hasta(cond, maxMs = 4000) {
  const t0 = Date.now();
  while (!cond()) {
    if (Date.now() - t0 > maxMs) return false;
    await esperar(5);
  }
  return true;
}
// Cuenta cuántas veces se arma el tablero EN EL HILO PRINCIPAL (la consulta del Flujo, la primera de datos()) mientras
// corre fn. El hilo aparte usa su propia conexión: lo que arma él no cuenta aquí.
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
// Un hilo de mentira (para decidir qué manda y cuándo).
function hiloFalso() {
  const w = new EventEmitter();
  w.terminate = async () => {};
  return w;
}
// El programador como lo arranca server.js, pero con la demora de arranque larga: así, si el hilo empieza, es porque la
// ruta lo despertó.
const programador = (crearHilo, extra = {}) => pre.precalentarCuandoHagaFalta(db, Object.assign({ demoraMs: 60000, cadaMs: 60000, log: silencio, crearHilo }, extra));

test('el ORLANT nuevo va primero y el hilo lo entrega apenas lo tiene, en un mensaje aparte de la misma lectura', async () => {
  const lista = pre.tareas(db);
  assert.equal(lista[0].clave, ON.claveDatos(C), 'primero en la lista');
  // 21/12/2026: después de ORLANT, los tableros básicos de Infondo y Clínica Bivett (solo su Flujo), también cada uno aparte.
  const primeros = lista.filter((x) => x.primero).map((x) => x.clave);
  assert.deepEqual(primeros, [C, 'CLINICA BIVETT', 'INFONDO'].map((c) => ON.claveDatos(c)), 'ORLANT primero y después los básicos');
  assert.deepEqual(lista.slice(0, 3).map((x) => x.clave), primeros, 'antes que todas las demás');
  subirVersion();
  const mensajes = await new Promise((ok, mal) => {
    const w = new Worker(HILO, { workerData: { archivo: db.name } });
    const ms = [];
    w.on('message', (r) => { ms.push(r); if (!r.parcial) ok(ms); });
    w.once('error', mal);
  });
  assert.equal(mensajes.length, 4, 'uno aparte por tablero y el final');
  const aparte = mensajes[0], final = mensajes[3];
  for (const [j, k] of primeros.entries()) assert.deepEqual([mensajes[j].parcial, mensajes[j].fallidas, mensajes[j].pares.map(([x]) => x), mensajes[j].firma], [true, [], [k], final.firma]);
  assert.equal(aparte.parcial, true);
  assert.deepEqual(aparte.fallidas, []);
  assert.equal(aparte.pares.length, 1);
  assert.equal(aparte.pares[0][0], ON.claveDatos(C));
  assert.equal(aparte.pares[0][1], ON.datosTexto(db, C), 'el mismo texto que en el hilo principal');
  assert.equal(aparte.firma, final.firma, 'de la misma lectura');
  assert.equal(final.firma, firmaDatos(db));
  assert.equal(final.errores, 0);
  assert.ok(!final.pares.some(([k]) => k === ON.claveDatos(C)), 'no se manda dos veces');
  assert.equal(3 + final.pares.length, lista.length, 'todas las tareas');
});

test('el programador guarda lo que llega aparte enseguida, sin esperar a las demás opciones', async () => {
  subirVersion();
  const K1 = JSON.stringify(['clave-ficticia-arranque', 1]);
  const K2 = JSON.stringify(['clave-ficticia-arranque', 2]);
  const mensajes = [];
  let w = null;
  const cancelar = pre.precalentarCuandoHagaFalta(db, { demoraMs: 0, cadaMs: 60000, log: { log: (m) => mensajes.push(m), error() {} }, crearHilo: () => {
    w = hiloFalso();
    const firma = firmaDatos(db);
    setTimeout(() => w.emit('message', { firma, parcial: true, pares: [[K1, 'texto ficticio']], fallidas: [] }), 5);
    w.final = () => w.emit('message', { firma, pares: [[K2, { n: 2 }]], errores: 0 });
    return w;
  } });
  try {
    assert.ok(await hasta(() => opcionGuardada(db, K1) !== undefined), 'lo que llega aparte se guarda enseguida');
    assert.equal(opcionGuardada(db, K1), 'texto ficticio');
    assert.equal(opcionGuardada(db, K2), undefined, 'el resto todavía no ha llegado');
    w.final();
    assert.deepEqual(opcionGuardada(db, K2), { n: 2 });
    assert.match(mensajes.join('\n'), /2 de 2 opciones guardadas/);
  } finally {
    cancelar();
  }
});

test('justo después del arranque, la ruta espera lo que trae el hilo: nada se arma en el hilo principal y los demás no esperan', async () => {
  const admin = await tokenFor('admin', MASTER_PASSWORD);
  const cli = await tokenFor('agomez', SEED.agomez);
  subirVersion(); // caché vacía, como justo después de un deploy
  const esperado = ON.datosTexto(db, C); // lo que traerá el hilo (armado antes de empezar a contar)
  const lanzados = [];
  let entregar = null;
  const cancelar = programador(() => {
    const w = hiloFalso();
    const firma = firmaDatos(db);
    lanzados.push(Date.now());
    entregar = () => {
      w.emit('message', { firma, parcial: true, pares: [[ON.claveDatos(C), esperado]], fallidas: [] });
      w.emit('message', { firma, pares: [], errores: 0 });
    };
    return w;
  });
  try {
    const fin = {};
    const res = await contarCalculos(async () => {
      const p1 = pedir(admin).then((x) => { fin.datos = Date.now(); return x; });
      assert.ok(await hasta(() => lanzados.length === 1), 'la ruta despertó al hilo sin esperar la demora del arranque');
      // Otra apertura al mismo tiempo (supertest sale recién con .then): espera el mismo hilo.
      const p2 = pedir(cli).then((x) => { fin.datos2 = Date.now(); return x; });
      const salud = await request(app).get('/api/health');
      fin.salud = Date.now();
      assert.equal(salud.status, 200);
      assert.equal(fin.datos, undefined, 'mientras el tablero espera al hilo, el servidor atiende a los demás');
      assert.equal(fin.datos2, undefined, 'la segunda apertura también espera al hilo');
      await esperar(30);
      entregar();
      return Promise.all([p1, p2]);
    });
    assert.equal(res.n, 0, 'no se armó en el hilo principal');
    assert.equal(lanzados.length, 1, 'un solo hilo para las dos aperturas');
    for (const r of res.r) {
      assert.equal(r.status, 200);
      assert.equal(r.text, esperado, 'lo mismo, byte a byte');
      assert.equal(r.headers['content-type'], 'application/json; charset=utf-8');
      assert.equal(r.headers['cache-control'], 'private, no-store');
    }
    assert.ok(fin.salud < fin.datos && fin.salud < fin.datos2);
    const otra = await contarCalculos(() => pedir(admin));
    assert.equal(otra.n, 0, 'la siguiente apertura sale de la caché');
    assert.equal(otra.r.text, esperado);
    assert.equal(lanzados.length, 1, 'sin hilo nuevo');
  } finally {
    cancelar();
  }
});

test('con el hilo de verdad: la primera apertura después del arranque sale del hilo aparte, con el mismo texto', async () => {
  const admin = await tokenFor('admin', MASTER_PASSWORD);
  subirVersion();
  const lanzados = [];
  const cancelar = programador((datos) => { lanzados.push(1); return new Worker(HILO, { workerData: datos }); });
  try {
    const res = await contarCalculos(() => pedir(admin));
    assert.equal(res.r.status, 200);
    assert.equal(res.n, 0, 'no se armó en el hilo principal');
    assert.equal(lanzados.length, 1, 'la ruta despertó al hilo (la demora del arranque era de 60 s)');
    assert.equal(res.r.text, ON.datosTexto(db, C), 'el mismo texto');
    assert.deepEqual(res.r.body, fresco());
  } finally {
    cancelar();
  }
});

test('sin programador (pruebas, base en memoria) o si el hilo falla, la ruta la arma como antes', async () => {
  const admin = await tokenFor('admin', MASTER_PASSWORD);
  subirVersion();
  const sin = await contarCalculos(() => pedir(admin));
  assert.equal(sin.r.status, 200);
  assert.equal(sin.n, 1, 'sin programador, como antes');
  assert.deepEqual(sin.r.body, fresco());

  subirVersion();
  const cancelar = programador(() => {
    const w = hiloFalso();
    setTimeout(() => w.emit('error', new Error('falla ficticia')), 5);
    return w;
  });
  try {
    const res = await contarCalculos(() => pedir(admin));
    assert.equal(res.r.status, 200);
    assert.equal(res.n, 1, 'el hilo falló: se armó aquí');
    assert.deepEqual(res.r.body, fresco());
  } finally {
    cancelar();
  }
});

test('si el ORLANT nuevo falla en el hilo, la ruta lo arma enseguida, sin esperar a que el hilo termine lo demás', async () => {
  const admin = await tokenFor('admin', MASTER_PASSWORD);
  subirVersion();
  const cancelar = programador(() => {
    const w = hiloFalso();
    const firma = firmaDatos(db);
    // Avisa que falló y nunca manda el final (sigue con lo demás).
    setTimeout(() => w.emit('message', { firma, parcial: true, pares: [], fallidas: [ON.claveDatos(C)] }), 5);
    return w;
  });
  try {
    const t0 = Date.now();
    const res = await contarCalculos(() => pedir(admin));
    assert.ok(Date.now() - t0 < 2000, 'no esperó al final del hilo ni al tope de 30 s');
    assert.equal(res.r.status, 200);
    assert.equal(res.n, 1);
    assert.deepEqual(res.r.body, fresco());
  } finally {
    cancelar();
  }
});

test('si los datos cambian mientras el hilo arma, lo que trae no sirve: la ruta lo arma con los datos nuevos', async () => {
  const admin = await tokenFor('admin', MASTER_PASSWORD);
  subirVersion();
  const viejo = ON.datosTexto(db, C);
  const cancelar = programador(() => {
    const w = hiloFalso();
    const firma = firmaDatos(db);
    setTimeout(() => {
      FL.run(C, '2026-11-09', S3P, 99, 90, 9, 70, 15, 190, t); // una carga llega mientras el hilo arma
      w.emit('message', { firma, parcial: true, pares: [[ON.claveDatos(C), viejo]], fallidas: [] });
    }, 5);
    return w;
  });
  try {
    const res = await contarCalculos(() => pedir(admin));
    assert.equal(res.r.status, 200);
    assert.equal(res.n, 1, 'se armó aquí, con los datos nuevos');
    assert.deepEqual(res.r.body, fresco());
    assert.ok(res.r.body.call.some((r) => r.d === '2026-11-09'), 'con la carga nueva');
    assert.notEqual(res.r.text, viejo);
  } finally {
    cancelar();
  }
});

test('un hilo trabado no deja a nadie esperando para siempre: al tope, se arma aquí', async () => {
  subirVersion();
  const cancelar = programador(() => hiloFalso()); // nunca manda nada
  try {
    const t0 = Date.now();
    const res = await contarCalculos(() => ON.datosSinBloquear(db, C, { timeoutMs: 100 }));
    assert.ok(Date.now() - t0 >= 90, 'esperó hasta el tope');
    assert.equal(res.n, 1);
    assert.equal(res.r, ON.datosTexto(db, C));
  } finally {
    cancelar();
  }
});

test('justo después de un cambio de datos (mientras no se quedan quietos), la ruta no despierta al hilo: lo arma como antes', async () => {
  const admin = await tokenFor('admin', MASTER_PASSWORD);
  const lanzados = [];
  const cancelar = pre.precalentarCuandoHagaFalta(db, { demoraMs: 0, cadaMs: 10, quietoMs: 60000, log: silencio, crearHilo: () => {
    const w = hiloFalso();
    const firma = firmaDatos(db);
    lanzados.push(1);
    setTimeout(() => w.emit('message', { firma, pares: [], errores: 0 }), 5);
    return w;
  } });
  try {
    assert.ok(await hasta(() => lanzados.length === 1), 'el del arranque');
    await esperar(30);
    subirVersion(); // una carga: los datos todavía no se quedan quietos
    await esperar(40);
    const res = await contarCalculos(() => pedir(admin));
    assert.equal(res.r.status, 200);
    assert.equal(res.n, 1, 'lo armó aquí, como antes');
    assert.deepEqual(res.r.body, fresco());
    assert.equal(lanzados.length, 1, 'no lanzó otro hilo en plena carga');
  } finally {
    cancelar();
  }
});

test('403 y 401 no despiertan al hilo ni tocan la caché', async () => {
  const inv = await tokenFor('mlopez', SEED.mlopez); // INVENTARIO: sin ORLANT
  subirVersion();
  opcionesConCache(db, JSON.stringify(['prueba-403-arranque']), () => 1);
  const lanzados = [];
  const cancelar = programador(() => { lanzados.push(1); return hiloFalso(); });
  try {
    const r403 = await contarCalculos(() => pedir(inv));
    assert.equal(r403.r.status, 403);
    assert.equal(r403.n, 0);
    const r401 = await contarCalculos(() => request(app).get('/api/orlant/nuevo/datos'));
    assert.equal(r401.r.status, 401);
    assert.equal(r401.n, 0);
    assert.equal(lanzados.length, 0, 'no despiertan al hilo');
    assert.equal(tamanoCache(db), 1, 'nada nuevo en la caché');
  } finally {
    cancelar();
  }
});

test('al arrancar, el hilo empieza a los 500 ms (antes, a los 3 s)', async () => {
  const lanzados = [];
  const t0 = Date.now();
  const cancelar = pre.precalentarCuandoHagaFalta(db, { cadaMs: 60000, log: silencio, crearHilo: () => {
    lanzados.push(Date.now() - t0);
    const w = hiloFalso();
    const firma = firmaDatos(db);
    setTimeout(() => w.emit('message', { firma, pares: [], errores: 0 }), 5);
    return w;
  } });
  try {
    assert.ok(await hasta(() => lanzados.length === 1, 2500), 'antes de los 3 s de antes');
    assert.ok(lanzados[0] >= 400, 'pero le deja medio segundo al arranque');
  } finally {
    cancelar();
  }
});

test('después de cancelar (el servidor se cierra), lo que mande el hilo ya no se guarda ni toca la base', async () => {
  subirVersion();
  const K = JSON.stringify(['clave-ficticia-arranque', 'cancelado']);
  let w = null;
  const cancelar = programador(() => { w = hiloFalso(); return w; }, { demoraMs: 0 });
  assert.ok(await hasta(() => w !== null), 'el hilo del arranque');
  const firma = firmaDatos(db);
  cancelar();
  w.emit('message', { firma, parcial: true, pares: [[K, 'tarde']], fallidas: [] });
  w.emit('message', { firma, pares: [], errores: 0 });
  assert.equal(opcionGuardada(db, K), undefined);
});
