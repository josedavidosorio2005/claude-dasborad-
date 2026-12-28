// ensayo-restauracion-17dic.test.js — el ensayo de restauración (scripts/respaldos/ensayar-restauracion.js) con un respaldo de
// verdad (scripts/backup.js) de una base recién creada. Datos INVENTADOS, sin navegador y sin red externa.
'use strict';
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { spawn } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');
const SERVER = path.join(__dirname, '..');
const ENSAYO = path.join(SERVER, '..', 'scripts', 'respaldos', 'ensayar-restauracion.js');

let dir, respaldo, usuarios;
// `temp`: la carpeta temporal del ensayo, para ver que no deje nada.
const correr = (args, extra = {}) => new Promise((ok) => {
  const h = spawn(process.execPath, args, { cwd: SERVER, env: { ...process.env, ...extra } });
  let salida = ''; h.stdout.on('data', (d) => { salida += d; }); h.stderr.on('data', (d) => { salida += d; });
  h.on('close', (codigo) => ok({ codigo, salida }));
});
const ensayar = async (...args) => {
  const temp = fs.mkdtempSync(path.join(dir, 'temp-'));
  const r = await correr([ENSAYO, ...args], { TEMP: temp, TMP: temp, TMPDIR: temp, WOLKVOX_REAL_ACTIVO: '1', AWS_ACCESS_KEY_ID: 'inventada' });
  return { ...r, quedo: fs.readdirSync(temp).filter((f) => f.startsWith('ensayo-')) };
};

before(async () => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'prueba-ensayo-'));
  const env = { DB_PATH: path.join(dir, 'app.db'), BACKUP_DIR: path.join(dir, 'respaldos'), BACKUP_S3_BUCKET: '', SSM_PARAM_PREFIX: '', JWT_SECRET: 'x'.repeat(40), NODE_ENV: 'test',
    MASTER_ADMIN_PASSWORD_HASH: require('bcryptjs').hashSync('inventada', 4) };
  const r = await correr(['-e', `const db=require('./db');
    db.prepare("INSERT INTO users (nombre, user, password_hash, rol, createdAt) VALUES ('Persona Inventada','inventada','x','SUPERVISOR','2026-01-01')").run();
    console.log('usuarios=' + db.prepare('SELECT COUNT(*) AS c FROM users').get().c);`], env);
  assert.equal(r.codigo, 0, r.salida);
  usuarios = Number(/usuarios=(\d+)/.exec(r.salida)[1]);
  const b = await correr(['scripts/backup.js'], env);
  assert.equal(b.codigo, 0, b.salida);
  respaldo = path.join(dir, 'respaldos', fs.readdirSync(path.join(dir, 'respaldos'))[0]);
});
after(() => fs.rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }));

test('un respaldo bueno: abre, responden los tableros de los 5 clientes, cuadran los conteos y no deja rastro', async () => {
  const esperado = path.join(dir, 'conteos.json');
  fs.writeFileSync(esperado, JSON.stringify({ users: usuarios, monitoreos: 0 }));
  const bytes = fs.readFileSync(respaldo);
  const r = await ensayar(respaldo, '--esperado', esperado);
  assert.equal(r.codigo, 0, r.salida);
  assert.match(r.salida, /RESULTADO: TODO BIEN/);
  for (const t of ['ORLANT', 'CLINICA AURORA', 'HOSPITAL LA MARIA - CASTILLA', 'HOSPITAL LA MARIA - SEDE 33', 'MOBILIZE', 'SURA']) assert.ok(r.salida.includes(`OK   ${t}: la API responde 200`), t);
  assert.doesNotMatch(r.salida, /Persona Inventada/, 'solo conteos, nunca una fila');
  assert.deepEqual(r.quedo, [], 'la copia con datos se borra');
  assert.ok(bytes.equals(fs.readFileSync(respaldo)), 'el respaldo no se toca');
});

test('si los conteos no son los esperados, falla y lo dice', async () => {
  const esperado = path.join(dir, 'otros.json');
  fs.writeFileSync(esperado, JSON.stringify({ users: usuarios + 1 }));
  const r = await ensayar(respaldo, '--esperado', esperado);
  assert.equal(r.codigo, 1);
  assert.ok(r.salida.includes(`MAL  users: ${usuarios} filas en el respaldo, se esperaban ${usuarios + 1}`), r.salida);
});

// 28/12/2026: la app borra al arrancar las versiones guardadas que ya vencieron. El ensayo lo daba por falla, y con un respaldo real
// pasa muchos días.
test('una versión guardada que ya venció no es una pérdida; una que no ha vencido, sí', async () => {
  const conVersiones = (nombre, sql = '') => {
    const f = path.join(dir, nombre);
    fs.copyFileSync(respaldo, f);
    const db = new (require('better-sqlite3'))(f);
    const ins = db.prepare("INSERT INTO cargas_versiones (carga, tabla, campana, mes, motivo, registros, filas, guardadoEn, expiraEn) VALUES ('agendas', 'agendas', 'ORLANT', '2026-01', 'reemplazo', 0, x'00', '2026-01-01T00:00:00.000Z', ?)");
    ins.run('2026-01-31T00:00:00.000Z'); ins.run('2999-01-01T00:00:00.000Z');
    if (sql) db.exec(sql);
    db.close();
    return f;
  };
  const bien = await ensayar(conVersiones('vencida.db'));
  assert.equal(bien.codigo, 0, bien.salida);
  assert.match(bien.salida, /RESULTADO: TODO BIEN/);
  // Un disparador inventado se lleva también la que no ha vencido: eso sí tiene que salir como falla.
  const mal = await ensayar(conVersiones('perdida.db', "CREATE TRIGGER perdida AFTER DELETE ON cargas_versiones BEGIN DELETE FROM cargas_versiones; END"));
  assert.equal(mal.codigo, 1);
  assert.match(mal.salida, /MAL {2}perdieron filas al arrancar: cargas_versiones \(1 → 0\)/);
});

test('un archivo dañado o que no es una base: falla sin levantar la app y borra la copia', async () => {
  const malo = path.join(dir, 'malo.db');
  const b = Buffer.from(fs.readFileSync(respaldo)); b.fill(0x41, 0, 4096);
  for (const contenido of [b, Buffer.from('no soy una base')]) {
    fs.writeFileSync(malo, contenido);
    const r = await ensayar(malo);
    assert.equal(r.codigo, 1);
    assert.match(r.salida, /MAL {2}el archivo no abre como base de datos/);
    assert.doesNotMatch(r.salida, /arranca con el respaldo/);
    assert.deepEqual(r.quedo, []);
  }
});
