#!/usr/bin/env node
// ensayar-restauracion.js — prueba de restauración de un respaldo, en un equipo y sin tocar producción (pedido del usuario,
// 17/12/2026). Procedimiento completo: docs/restaurar-respaldo.md.
//
//   node scripts/respaldos/ensayar-restauracion.js <respaldo.db> [--esperado conteos.json] [--navegador]
//
// 1. Copia el respaldo a una carpeta temporal (el original no se abre ni se cambia).
// 2. integrity_check, llaves foráneas y conteo de filas de todas las tablas.
// 3. Levanta ESTA versión de la app con la copia, sin secretos, sin AWS y con Wolkvox apagado. Corren las migraciones.
// 4. Abre por la API los tableros de ORLANT, Aurora, HLM (2 sedes), MOBILIZE y SURA. Con --navegador, también en pantalla.
// 5. Vuelve a contar: ninguna tabla puede perder filas.
// Al final borra la copia. Un respaldo trae datos reales: solo se imprimen conteos y estados, nunca una fila.
'use strict';
const { spawn } = require('child_process');
const crypto = require('crypto');
const fs = require('fs');
const net = require('net');
const os = require('os');
const path = require('path');

const SERVER = path.join(__dirname, '..', '..', 'server');
const Database = require(require.resolve('better-sqlite3', { paths: [SERVER] }));
const bcrypt = require(require.resolve('bcryptjs', { paths: [SERVER] }));
const TABLEROS = ['ORLANT', 'CLINICA AURORA', 'HOSPITAL LA MARIA - CASTILLA', 'HOSPITAL LA MARIA - SEDE 33', 'MOBILIZE', 'SURA'];
// Las mismas que imprime el workflow «Respaldo de produccion» (verificar-restore-backup.js): sirven para comparar con su log.
const PRINCIPALES = ['users', 'dashboard_cargas', 'monitoreos', 'tipificaciones', 'agendas', 'inasistencias', 'efectividad_agendamiento', 'efectividad_citas'];

const fallas = [];
const decir = (bien, texto) => { console.log((bien ? 'OK   ' : 'MAL  ') + texto); if (!bien) fallas.push(texto); return bien; };
const huella = (f) => new Promise((ok, mal) => {
  const h = crypto.createHash('sha256');
  fs.createReadStream(f).on('data', (d) => h.update(d)).on('error', mal).on('end', () => ok(h.digest('hex')));
});

// Las versiones guardadas de cada carga duran 30 días y la app borra al arrancar las que ya vencieron (cargas-versiones.js, purgar): no
// son una pérdida, así que no se cuentan ni antes ni después. El corte va 10 minutos adelante por las que vencen durante el ensayo.
const CORTE = new Date(Date.now() + 600000).toISOString();
const vigentes = (t) => (t === 'cargas_versiones' ? ` WHERE expiraEn > '${CORTE}'` : '');
function contar(db) {
  const tablas = db.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' ORDER BY name").all();
  return Object.fromEntries(tablas.map(({ name }) => [name, db.prepare(`SELECT COUNT(*) AS c FROM "${name}"${vigentes(name)}`).get().c]));
}
// Filas con datos de cada cliente: suma de las tablas con columna `campana` o `cliente`.
function porCliente(db) {
  const total = Object.fromEntries(TABLEROS.map((t) => [t, 0]));
  for (const t of Object.keys(contar(db))) {
    const col = db.prepare(`PRAGMA table_info("${t}")`).all().map((c) => c.name).find((c) => c === 'campana' || c === 'cliente');
    if (!col) continue;
    for (const { k, c } of db.prepare(`SELECT "${col}" AS k, COUNT(*) AS c FROM "${t}"${vigentes(t)} GROUP BY 1`).all()) if (k in total) total[k] += c;
  }
  return total;
}

// Entorno mínimo a propósito: nada de este equipo (AWS, SSM, buckets, tokens) llega a la app del ensayo. Las vacías también
// tapan lo que hubiera en server/.env.
function entorno(db, puerto, clave) {
  const env = {};
  for (const k of ['PATH', 'Path', 'SystemRoot', 'TEMP', 'TMP', 'TMPDIR', 'HOME', 'NODE_PATH']) if (process.env[k]) env[k] = process.env[k];
  for (const k of ['SSM_PARAM_PREFIX', 'BACKUP_S3_BUCKET', 'ACTAS_S3_BUCKET', 'GH_SOPORTES_S3_BUCKET', 'CORS_ORIGIN']) env[k] = '';
  const D = require(path.join(SERVER, 'wolkvox-destinos.js'));
  for (const d of Object.values(D.DESTINOS)) if (d.interruptor) env[d.interruptor] = '0';
  return Object.assign(env, {
    NODE_ENV: 'development', DB_PATH: db, PORT: String(puerto), MASTER_ADMIN_USER: 'ensayo', MASTER_ADMIN_PASSWORD_HASH: bcrypt.hashSync(clave, 10),
    JWT_SECRET: crypto.randomBytes(48).toString('hex'), RATE_LIMIT_MAX: '100000', LOGIN_RATE_LIMIT_MAX: '1000',
  });
}
// Un puerto libre, fuera de los que el sistema reparte solo (desde 32768 en Linux y 49152 en Windows): con muchas pruebas a la
// vez, otra se quedaba a veces con uno de esos antes de que la app lo abriera (CI de main, 23/12/2026).
const puertoLibre = (intento = 1) => new Promise((ok, mal) => {
  const s = net.createServer().on('error', (e) => (intento < 20 ? puertoLibre(intento + 1).then(ok, mal) : mal(e)));
  s.listen(crypto.randomInt(20000, 30000), '127.0.0.1', () => { const { port } = s.address(); s.close(() => ok(port)); });
});

async function enPantalla(base, clave) {
  const { chromium } = require(require.resolve('playwright', { paths: [SERVER] }));
  const propio = ['C:/Program Files/BraveSoftware/Brave-Browser/Application/brave.exe', 'C:/Program Files/Google/Chrome/Application/chrome.exe'].find((f) => fs.existsSync(f));
  const b = await chromium.launch(propio ? { executablePath: propio } : {});
  try {
    const p = await b.newPage({ viewport: { width: 1440, height: 900 } });
    p.setDefaultTimeout(60000);
    let errores = [];
    p.on('pageerror', (e) => errores.push('error de JavaScript: ' + e.name));
    p.on('response', (r) => { if (r.status() >= 500) errores.push(r.status() + ' en ' + new URL(r.url()).pathname); });
    await p.goto(base);
    await p.locator('#username').fill('ensayo');
    await p.locator('#password').fill(clave);
    await p.locator('.btn-login').click();
    await p.waitForFunction(() => typeof authToken !== 'undefined' && !!authToken);
    for (const t of TABLEROS) {
      errores = [];
      // SURA tiene su tablero propio («Televentas»), dentro de un Shadow DOM; los demás usan el genérico.
      const v = await p.evaluate(async (x) => {
        const sura = stvEsTeleventas(x);
        document.getElementById('toast').textContent = '';
        await (sura ? openSuraTeleventas(x) : openGenericDashboard(x));
        const g = document.getElementById(sura ? 'stv-overlay' : 'gd-overlay');
        const hasta = Date.now() + 30000;
        while (g.querySelector('.gd-cargando, .loading-state') && Date.now() < hasta) await new Promise((ok) => setTimeout(ok, 100));
        const raiz = sura ? _stv.root : g;
        const texto = [...raiz.querySelectorAll('h1,h2,h3,button,th,td,label,.kpi,.card')].map((e) => e.textContent).join(' ');
        return { abierto: g.classList.contains('show') && (!sura || _stv.listo), texto: texto.length,
          pestanas: raiz.querySelectorAll(sura ? '[role=tab],.tab,nav button' : '#gd-tabs button').length, aviso: /No se pudo/.test(g.innerText + document.getElementById('toast').textContent) };
      }, t);
      await p.waitForLoadState('networkidle');
      decir(v.abierto && v.texto > 100 && !v.aviso && !errores.length, `${t}: en pantalla, ${v.pestanas} pestañas${v.aviso ? ', con un aviso de «No se pudo»' : ''}${errores.length ? ' · ' + [...new Set(errores)].join(' · ') : ''}`);
    }
  } finally { await b.close(); }
}

async function main(argv) {
  const navegador = argv.includes('--navegador');
  const iEsp = argv.indexOf('--esperado');
  const esperado = iEsp >= 0 ? JSON.parse(fs.readFileSync(argv[iEsp + 1], 'utf8')) : null;
  const origen = argv.find((a, i) => !a.startsWith('--') && (iEsp < 0 || i !== iEsp + 1));
  if (!origen || !fs.existsSync(origen)) { console.error('Uso: node scripts/respaldos/ensayar-restauracion.js <respaldo.db> [--esperado conteos.json] [--navegador]'); return 1; }

  const inicio = Date.now();
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ensayo-restauracion-'));
  const copia = path.join(dir, 'inconexion.db');
  let hijo = null;
  try {
    const antesHuella = await huella(origen);
    fs.copyFileSync(origen, copia);
    console.log(`Respaldo: ${(fs.statSync(copia).size / 1048576).toFixed(1)} MB`);

    let antes, clientesAntes;
    try {
      const db = new Database(copia, { readonly: true });
      try {
        decir(db.pragma('integrity_check', { simple: true }) === 'ok', 'integrity_check');
        const huerfanas = db.pragma('foreign_key_check').length;
        decir(huerfanas === 0, `llaves foráneas: ${huerfanas} filas sueltas`);
        antes = contar(db); clientesAntes = porCliente(db);
      } finally { db.close(); }
    } catch (e) { decir(false, 'el archivo no abre como base de datos (' + (e.code || e.name) + ')'); return 1; }
    decir(antes.users > 0, `${Object.keys(antes).length} tablas, ${Object.values(antes).reduce((a, b) => a + b, 0)} filas, ${antes.users || 0} usuarios`);
    if (esperado) for (const [t, n] of Object.entries(esperado)) decir(antes[t] === n, `${t}: ${antes[t] ?? 'sin tabla'} filas en el respaldo, se esperaban ${n}`);

    const clave = crypto.randomBytes(18).toString('hex');
    let salud = null, base, t0, salio, error;
    for (let intento = 1; ; intento++) {
      const puerto = await puertoLibre();
      base = `http://127.0.0.1:${puerto}`; t0 = Date.now(); salio = false; error = '';
      hijo = spawn(process.execPath, ['server.js'], { cwd: SERVER, env: entorno(copia, puerto, clave), stdio: ['ignore', 'ignore', 'pipe'] });
      hijo.stderr.on('data', (d) => { error = (error + d).slice(-8000); });
      hijo.once('close', () => { salio = true; });
      while (!salud && !salio && Date.now() - t0 < 180000) {
        salud = await fetch(base + '/api/health', { signal: AbortSignal.timeout(5000) }).then((r) => r.json()).catch(() => null);
        if (!salud) await new Promise((ok) => setTimeout(ok, 250));
      }
      if (salud || !salio || intento === 3) break; // se cerró sola antes de responder: si otro programa le ganó el puerto, con otro arranca
    }
    const porQue = (error.match(/\b(E[A-Z]{4,}|SQLITE_[A-Z_]+|[A-Z]\w*Error)\b/) || [''])[0]; // solo el código: el mensaje puede traer datos
    if (!decir(!!(salud && salud.ok), salud ? `la app ${salud.version} arranca con el respaldo en ${((Date.now() - t0) / 1000).toFixed(1)} s` : 'la app no arrancó con el respaldo' + (porQue && ` (${porQue})`))) return 1;

    const login = await (await fetch(base + '/api/auth/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ user: 'ensayo', password: clave }) })).json();
    if (!decir(!!login.token, 'inicio de sesión')) return 1;
    for (const t of TABLEROS) {
      const ruta = t === 'SURA' ? '/api/sura-televentas/SURA/resumen' : '/api/dashboard/' + encodeURIComponent(t);
      const r = await fetch(base + ruta, { headers: { authorization: 'Bearer ' + login.token } });
      const c = r.ok ? await r.json() : null;
      decir(!!(c && c.config), `${t}: la API responde ${r.status}, ${clientesAntes[t]} filas suyas en el respaldo`);
    }
    if (navegador) await enPantalla(base, clave);

    const db = new Database(copia, { readonly: true });
    let despues, clientesDespues;
    try { despues = contar(db); clientesDespues = porCliente(db); } finally { db.close(); }
    const menos = Object.keys(antes).filter((t) => (despues[t] ?? 0) < antes[t]);
    decir(!menos.length, menos.length ? `perdieron filas al arrancar: ${menos.map((t) => `${t} (${antes[t]} → ${despues[t] ?? 'sin tabla'})`).join(', ')}` : 'ninguna tabla perdió filas al arrancar');
    for (const t of PRINCIPALES) if (t in antes) decir(despues[t] === antes[t], `${t}: ${antes[t]} en el respaldo, ${despues[t]} en la app`);
    decir(TABLEROS.every((t) => clientesDespues[t] >= clientesAntes[t]), 'filas por cliente: ninguna de menos');
    decir((await huella(origen)) === antesHuella, 'el respaldo original quedó igual');
  } finally {
    if (hijo && hijo.exitCode === null) { const fin = new Promise((ok) => hijo.once('exit', ok)); hijo.kill(); await fin; }
    fs.rmSync(dir, { recursive: true, force: true, maxRetries: 20, retryDelay: 250 });
  }
  console.log(`${fallas.length ? `RESULTADO: ${fallas.length} FALLA(S)` : 'RESULTADO: TODO BIEN'} · ${((Date.now() - inicio) / 1000).toFixed(0)} s · copia temporal borrada`);
  return fallas.length ? 1 : 0;
}

main(process.argv.slice(2)).then((c) => { process.exitCode = fallas.length ? 1 : c; }, (e) => { console.error('FALLA: ' + (e.code || '') + ' ' + e.message); process.exitCode = 1; });
