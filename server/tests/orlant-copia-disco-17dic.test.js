// orlant-copia-disco-17dic.test.js — La primera apertura de ORLANT después de un deploy (OK del usuario, 17/12/2026; propuesta
// del 15/12). Con el disco frío, armar el tablero tardaba ~10 s. Ahora el proceso deja en el disco la respuesta ya armada y el
// siguiente la carga al arrancar (orlant-nuevo-disco.js), solo si los datos, la estructura de la base y el código son los
// mismos; en segundo plano, y si algo falla solo queda en el registro. Datos SIEMPRE inventados.
'use strict';
const { test, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { EventEmitter } = require('events');
const { spawn, spawnSync } = require('child_process');
const { Worker } = require('worker_threads');
const { app, db, request, tokenFor, MASTER_PASSWORD, cleanup } = require('./helpers');
const ON = require('../orlant-nuevo');
const pre = require('../opciones-precalentar');
const DISCO = require('../orlant-nuevo-disco');
const { opcionGuardada, firmaDatos } = require('../cache-opciones');

const C = 'ORLANT';
const K = ON.claveDatos(C);
const RAIZ = path.join(__dirname, '..');
const HILO = path.join(RAIZ, 'opciones-precalentar-hilo.js');
const ARCHIVO = db.name + '.orlant-nuevo';
const borrarCopia = () => { for (const s of ['', '.tmp']) fs.rmSync(ARCHIVO + s, { force: true, recursive: true }); };
after(() => { borrarCopia(); cleanup(); });

const t = new Date().toISOString();
const S3P = 'CALL INBOUND ORLANT 3P';
const FL = db.prepare(`INSERT INTO calidad_nivel_servicio_diario (campana, fecha, skillName, totalLlamadas, contestadas, llamadasAbandonadas,
  serviceLevel20secPct, asaSegundos, ahtSegundos, createdAt) VALUES (?,?,?,?,?,?,?,?,?,?)`);
FL.run(C, '2026-11-02', S3P, 100, 90, 10, 80, 12, 200, t);
db.prepare(`INSERT INTO tipificaciones (campana, canal, agente, fecha, hora, tipificacion, skill, duracionSeg, tipoInteraccion, createdAt)
  VALUES (?, 'LLAMADAS', 'ANA PRUEBA Ñ', '2026-11-02', '09:00:00', 'INFORMACION', ?, 100, 'inbound', ?)`).run(C, S3P, t);

const subirVersion = () => db.prepare('UPDATE datos_version SET n = n + 1 WHERE id = 1').run(); // caché vacía, como tras un deploy
const registro = () => { const r = { logs: [], errores: [], log: (m) => r.logs.push(String(m)), error: (m) => r.errores.push(String(m)) }; return r; };
const esperar = (ms) => new Promise((ok) => setTimeout(ok, ms));
async function hasta(cond, maxMs = 8000) { const t0 = Date.now(); while (!cond()) { if (Date.now() - t0 > maxMs) return false; await esperar(5); } return true; }
const pedir = (tk) => request(app).get('/api/orlant/nuevo/datos').set({ Authorization: 'Bearer ' + tk });
// Veces que se arma EN EL HILO PRINCIPAL (la primera consulta de datos()).
async function contarCalculos(fn) {
  const original = db.prepare;
  let n = 0;
  db.prepare = function (sql) { if (/FROM calidad_nivel_servicio_diario WHERE campana = \? ORDER BY fecha, skillName/.test(String(sql))) n++; return original.apply(this, arguments); };
  try { return { r: await fn(), n }; } finally { db.prepare = original; }
}
function hiloFalso() { const w = new EventEmitter(); w.terminate = async () => {}; return w; }
// Deja una copia buena con los datos de ahora y vacía la caché de memoria SIN cambiar los datos (lo que hace un deploy).
async function dejarCopia(log = registro()) {
  borrarCopia();
  const texto = ON.datosTexto(db, C);
  await DISCO.abrir(db, { log }).guardar(firmaDatos(db), texto);
  return texto;
}
function vaciarMemoria() {
  const n = db.prepare('SELECT n FROM datos_version').get().n;
  subirVersion(); opcionGuardada(db, 'x'); // la firma cambió: se vacía
  db.prepare('UPDATE datos_version SET n = ? WHERE id = 1').run(n); opcionGuardada(db, 'x');
}

test('lo que se guarda se lee igual, byte a byte, y no queda el archivo temporal', async () => {
  const texto = await dejarCopia();
  assert.ok(texto.includes('Ñ') || texto.length > 100);
  const log = registro();
  const c = await DISCO.abrir(db, { log }).leer();
  assert.equal(c.texto, texto);
  assert.equal(c.firma, firmaDatos(db));
  assert.ok(!fs.existsSync(ARCHIVO + '.tmp'));
  assert.deepEqual(log.errores, []);
  assert.match(log.logs.join('\n'), /copia del disco lista en \d+ ms/);
  assert.ok(!log.logs.join('\n').includes('PRUEBA'), 'el registro no trae datos');
});

test('una copia que no es de ahora no se usa, y el registro dice por qué', async () => {
  const casos = [
    [/cambiaron los datos/, () => { subirVersion(); }],
    // Una migración que rehace una tabla: sin disparadores, datos_version no sube, pero el esquema cambia.
    [/cambió la estructura de la base/, () => { const n = firmaDatos(db); db.exec('CREATE TABLE prueba_copia_disco (a); DROP TABLE prueba_copia_disco'); assert.equal(firmaDatos(db), n); }],
    [/cambió el código/, () => {}, { huella: async () => 'otro código' }],
    [/el archivo está dañado/, () => { const b = fs.readFileSync(ARCHIVO); fs.writeFileSync(ARCHIVO, b.subarray(0, b.length - 5)); }],
    [/el archivo está dañado/, () => { const b = fs.readFileSync(ARCHIVO); b[b.length - 5] ^= 1; fs.writeFileSync(ARCHIVO, b); }],
    [/no hay copia en el disco/, () => borrarCopia()],
  ];
  for (const [motivo, cambiar, opciones] of casos) {
    await dejarCopia();
    cambiar();
    const log = registro();
    assert.equal(await DISCO.abrir(db, { log, ...opciones }).leer(), null, String(motivo));
    assert.match(log.logs.join('\n'), motivo);
    assert.deepEqual(log.errores, []);
  }
});

test('si leer o guardar falla, solo queda en el registro', async () => {
  for (const basura of ['', 'esto no es una copia', '{"formato":1']) {
    fs.writeFileSync(ARCHIVO, basura);
    const log = registro();
    assert.equal(await DISCO.abrir(db, { log }).leer(), null);
    assert.equal(log.errores.length, 1);
    assert.match(log.errores[0], /no se pudo leer la copia del disco/);
  }
  borrarCopia();
  fs.mkdirSync(ARCHIVO + '.tmp'); // no se puede escribir ahí
  const log = registro();
  await DISCO.abrir(db, { log }).guardar(firmaDatos(db), '{}');
  assert.match(log.errores.join(), /no se pudo guardar la copia en el disco/);
  assert.ok(!fs.existsSync(ARCHIVO));
  borrarCopia();
});

test('no guarda lo armado con datos que ya cambiaron; y si llegan varias, queda la última', async () => {
  borrarCopia();
  const d = DISCO.abrir(db, { log: registro() });
  const vieja = firmaDatos(db);
  subirVersion();
  await d.guardar(vieja, '{"viejo":1}');
  assert.ok(!fs.existsSync(ARCHIVO));
  d.guardar(firmaDatos(db), '{"n":1}'); d.guardar(firmaDatos(db), '{"n":2}');
  await d.guardar(firmaDatos(db), '{"n":3}');
  assert.equal((await d.leer()).texto, '{"n":3}');
});

test('la huella cubre todo el código que se usa para armar la respuesta', async () => {
  const codigo = new Set((await DISCO.archivosDelCodigo()).keys());
  for (const f of ['orlant-nuevo.js', 'ocupacion.js', 'tipificaciones.js', 'agendas.js', 'alias-asesores.js', 'enlace-asesor.js']) assert.ok(codigo.has(path.join(RAIZ, f)), f);
  assert.ok(!codigo.has(path.join(RAIZ, 'db.js')) && !codigo.has(path.join(RAIZ, 'server.js')), 'cambiar otra cosa de la app no la invalida');
  // En un proceso limpio: los módulos de la app que se cargan al armarla, contra los de la huella.
  const r = spawnSync(process.execPath, ['-e', `
    const D = require('better-sqlite3'); const d = new D(process.argv[1], { readonly: true });
    d.function('nombre_clave', { deterministic: true }, (s) => (s == null ? null : require('./enlace-asesor').claveNombre(s)));
    require('./orlant-nuevo').datosTexto(d, 'ORLANT'); d.close();
    console.log(JSON.stringify(Object.keys(require.cache).filter((f) => !f.includes('node_modules'))));`, db.name], { cwd: RAIZ, encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
  const usados = JSON.parse(r.stdout);
  assert.ok(usados.length > 5);
  assert.deepEqual(usados.filter((f) => !codigo.has(f)), []);
  assert.equal(await DISCO.huellaCodigo(), await DISCO.huellaCodigo());
});

test('toda tabla que lee la respuesta sube la versión de datos', () => {
  const sqls = [];
  const original = db.prepare;
  db.prepare = function (sql) { sqls.push(String(sql)); return original.apply(this, arguments); };
  try { ON.datosTexto(db, C); } finally { db.prepare = original; }
  const tablas = new Set(db.prepare("SELECT name FROM sqlite_master WHERE type = 'table'").all().map((r) => r.name));
  const leidas = new Set(sqls.flatMap((s) => [...s.matchAll(/\b(?:FROM|JOIN)\s+([a-z0-9_]+)/gi)].map((m) => m[1])).filter((x) => tablas.has(x)));
  assert.ok(leidas.size >= 8, [...leidas].join());
  for (const x of leidas) {
    for (const op of ['insert', 'update', 'delete']) assert.ok(db.prepare("SELECT 1 FROM sqlite_master WHERE type = 'trigger' AND name = ?").get(`dv_${x}_${op}`), `${x} ${op}`);
  }
});

test('recién arrancado, la primera apertura sale de la copia: ni el hilo ni el principal la arman, y los demás no esperan', async () => {
  const admin = await tokenFor('admin', MASTER_PASSWORD);
  const texto = await dejarCopia();
  vaciarMemoria();
  const real = DISCO.abrir(db, { log: registro() });
  let soltar = null;
  const lenta = { ...real, leer: () => new Promise((ok) => { soltar = ok; }).then(() => real.leer()) }; // un disco lento
  const lanzados = [];
  const cancelar = pre.precalentarCuandoHagaFalta(db, { demoraMs: 60000, cadaMs: 60000, log: registro(), disco: lenta, crearHilo: (d) => { lanzados.push(d); return hiloFalso(); } });
  try {
    let listo = false;
    const res = await contarCalculos(async () => {
      const p = pedir(admin).then((x) => { listo = true; return x; });
      const salud = await request(app).get('/api/health');
      assert.equal(salud.status, 200);
      assert.equal(listo, false, '/api/health responde mientras se lee el disco');
      soltar();
      return p;
    });
    assert.equal(res.r.status, 200);
    assert.equal(res.r.text, texto);
    assert.equal(res.n, 0, 'no se armó en el hilo principal');
    assert.equal(lanzados.length, 0, 'ni hizo falta el hilo');
  } finally { cancelar(); }
});

test('con la copia cargada, el hilo arma lo demás y no repite el ORLANT nuevo; si los datos cambiaron, lo arma y guarda la copia nueva', async () => {
  await dejarCopia();
  vaciarMemoria();
  const pedidos = [];
  const crearHilo = (d) => { pedidos.push(d); return new Worker(HILO, { workerData: d }); };
  let log = registro();
  let cancelar = pre.precalentarCuandoHagaFalta(db, { demoraMs: 0, cadaMs: 60000, log, disco: DISCO.abrir(db, { log }), crearHilo });
  const total = pre.tareas(db).length;
  try {
    assert.ok(await hasta(() => /hilo aparte/.test(log.logs.join('\n'))), log.errores.join());
    assert.deepEqual(pedidos[0].omitir, { firma: firmaDatos(db), claves: [K] });
    assert.match(log.logs.join('\n'), new RegExp(`${total - 1} de ${total - 1} opciones guardadas`));
    assert.equal(opcionGuardada(db, K), ON.datosTexto(db, C));
  } finally { cancelar(); }

  FL.run(C, '2026-11-09', S3P, 77, 70, 7, 70, 15, 190, t); // otra carga: la copia ya no sirve
  log = registro();
  cancelar = pre.precalentarCuandoHagaFalta(db, { demoraMs: 0, cadaMs: 60000, log, disco: DISCO.abrir(db, { log }), crearHilo });
  try {
    assert.ok(await hasta(() => /hilo aparte/.test(log.logs.join('\n'))));
    assert.match(log.logs.join('\n'), /no se usa \(cambiaron los datos\)/);
    assert.equal(pedidos[1].omitir, undefined);
    let c = null;
    for (let i = 0; i < 200 && !c; i++) { c = await DISCO.abrir(db, { log: registro() }).leer(); if (!c) await esperar(20); }
    assert.equal(c.texto, ON.datosTexto(db, C), 'la copia nueva, con la carga');
    assert.ok(c.texto.includes('2026-11-09'));
    assert.deepEqual(log.errores, []);
  } finally { cancelar(); }
});

test('si los datos cambian después de cargar la copia, el hilo sí arma el ORLANT nuevo', async () => {
  subirVersion();
  const mensajes = await new Promise((ok, mal) => {
    const ms = [];
    const w = new Worker(HILO, { workerData: { archivo: db.name, omitir: { firma: 'v1', claves: [K] } } });
    w.on('message', (r) => { ms.push(r); if (!r.parcial) ok(ms); });
    w.once('error', mal);
  });
  assert.equal(mensajes[0].pares[0][0], K);
});

test('un disco trabado o que falla no deja a nadie esperando: al tope, sigue el hilo', async () => {
  const admin = await tokenFor('admin', MASTER_PASSWORD);
  for (const leer of [() => new Promise(() => {}), () => Promise.reject(new Error('falla ficticia'))]) {
    subirVersion();
    const texto = ON.datosTexto(db, C);
    const log = registro();
    const cancelar = pre.precalentarCuandoHagaFalta(db, { demoraMs: 60000, cadaMs: 60000, log, discoMs: 80, disco: { clave: K, leer, guardar() {} }, crearHilo: () => {
      const w = hiloFalso(); const firma = firmaDatos(db);
      setTimeout(() => w.emit('message', { firma, parcial: true, pares: [[K, texto]], fallidas: [] }), 5);
      return w;
    } });
    try {
      const res = await contarCalculos(() => pedir(admin));
      assert.equal(res.r.text, texto);
      assert.equal(res.n, 0);
    } finally { cancelar(); }
  }
});

test('cerrar el servidor mientras se lee la copia no toca la base ni lanza el hilo', async () => {
  await dejarCopia();
  vaciarMemoria();
  const lanzados = [];
  const cancelar = pre.precalentarCuandoHagaFalta(db, { demoraMs: 0, cadaMs: 10, log: registro(), disco: DISCO.abrir(db, { log: registro() }), crearHilo: () => { lanzados.push(1); return hiloFalso(); } });
  cancelar();
  await esperar(150);
  assert.equal(opcionGuardada(db, K), undefined);
  assert.equal(lanzados.length, 0);
});

test('dos arranques de verdad: el primero deja la copia y el segundo la carga, con /api/health respondiendo', { timeout: 90000 }, async () => {
  const dir = fs.mkdtempSync(path.join(require('os').tmpdir(), 'orlant-disco-'));
  const puerto = 20000 + Math.floor(Math.random() * 20000);
  const env = { ...process.env, DB_PATH: path.join(dir, 'p.db'), PORT: String(puerto), NODE_ENV: 'development' };
  const arrancar = async (fin) => {
    const p = spawn(process.execPath, ['server.js'], { cwd: RAIZ, env });
    let out = '';
    p.stdout.on('data', (d) => { out += d; }); p.stderr.on('data', (d) => { out += d; });
    try {
      let salud = null;
      for (let i = 0; i < 300 && !salud; i++) { salud = await fetch(`http://127.0.0.1:${puerto}/api/health`).then((r) => r.json()).catch(() => null); if (!salud) await esperar(100); }
      assert.ok(salud && salud.ok, out);
      assert.ok(await hasta(() => fin(out), 20000), out);
      return out;
    } finally { const sale = new Promise((ok) => p.once('exit', ok)); p.kill(); await sale; }
  };
  try {
    const copia = env.DB_PATH + '.orlant-nuevo';
    const uno = await arrancar((o) => /hilo aparte/.test(o) && fs.existsSync(copia));
    assert.match(uno, /no hay copia en el disco/);
    // El primer arranque de una base nueva crea tablas de última hora: la copia que vale es la del segundo.
    const antes = fs.statSync(copia).mtimeMs;
    const dos = await arrancar((o) => /hilo aparte/.test(o) && (/copia del disco lista/.test(o) || fs.statSync(copia).mtimeMs > antes));
    const tres = await arrancar((o) => /hilo aparte/.test(o));
    assert.match(tres, /copia del disco lista/);
    assert.ok(!/no se pudo/.test(uno + dos + tres));
  } finally { fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); }
});
