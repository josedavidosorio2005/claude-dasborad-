// tests/helpers.js — Entorno de pruebas aislado.
//
// Cada archivo de test se ejecuta en su propio proceso (node --test), asi que
// aqui fijamos variables de entorno ANTES de cargar config/db/app y usamos una
// base de datos SQLite temporal y unica por corrida (se borra al terminar).
const os = require('os');
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const bcrypt = require('bcryptjs');

// Contrasena conocida del admin maestro para las pruebas.
const MASTER_PASSWORD = 'MasterTest#2026';

function setEnvDefault(key, value) {
  if (process.env[key] === undefined || process.env[key] === '') {
    process.env[key] = value;
  }
}

const tmpDb = path.join(
  os.tmpdir(),
  `inconexion-test-${process.pid}-${crypto.randomBytes(6).toString('hex')}.db`
);

setEnvDefault('NODE_ENV', 'test');
setEnvDefault('JWT_SECRET', crypto.randomBytes(48).toString('hex'));
setEnvDefault('JWT_EXPIRES_IN', '1h');
setEnvDefault('MASTER_ADMIN_USER', 'admin');
setEnvDefault('MASTER_ADMIN_PASSWORD_HASH', bcrypt.hashSync(MASTER_PASSWORD, 10));
setEnvDefault('DB_PATH', tmpDb);
setEnvDefault('TRUST_PROXY', 'false');
// Limites altos por defecto para no interferir con las pruebas funcionales;
// los tests de rate-limit los bajan antes de requerir este modulo.
setEnvDefault('RATE_LIMIT_MAX', '10000');
setEnvDefault('RATE_LIMIT_MAX_AUTENTICADO', '10000'); // Fase 130 (Parte 7)
setEnvDefault('LOGIN_RATE_LIMIT_MAX', '10000');
setEnvDefault('LOGIN_RATE_LIMIT_USUARIO_MAX', '10000'); // Fase 178
setEnvDefault('LOGIN_MAESTRO_MAX', '10000'); // S6 (14/12/2026)

const { createApp } = require('../server');
const db = require('../db');

const app = createApp();

// Contrasenas de los usuarios semilla (definidas en db.js).
const SEED = {
  crodriguez: 'calidad123',
  mlopez: 'inv123',
  jherrera: 'ger123',
  agomez: 'cli123',
  lrios: 'aux123', // AUX_ADMIN sin ningun permiso de administracion
  psuarez: 'admin456', // ADMIN completo
};

const request = require('supertest');

// Fase 151: un usuario creado por el admin en una prueba queda con cambio de
// contrasena obligatorio; las pruebas que solo necesitan "entrar como ese
// usuario" lo tratan como alguien que ya la cambio. Las pruebas del cambio
// obligatorio en si (fase151-*) usan request() directo, sin este atajo.
function marcarPasswordYaCambiada(user) {
  db.prepare('UPDATE users SET debe_cambiar_password = 0 WHERE user = ?').run(user);
}

async function login(user, password) {
  marcarPasswordYaCambiada(user);
  const res = await request(app).post('/api/auth/login').send({ user, password });
  return res;
}

async function tokenFor(user, password) {
  const res = await login(user, password);
  if (res.status !== 200) {
    throw new Error(`login fallo para ${user}: ${res.status} ${JSON.stringify(res.body)}`);
  }
  return res.body.token;
}

function cleanup() {
  try {
    db.closeDb();
  } catch (_) {}
  for (const suffix of ['', '-wal', '-shm']) {
    try {
      fs.unlinkSync(tmpDb + suffix);
    } catch (_) {}
  }
}

process.on('exit', cleanup);

// Fase 310: una carga solo se acepta si el modulo es de la campaña en el registro de
// clientes. Las pruebas que cargan en campañas FICTICIAS (o un modulo que esa campaña
// no tiene, para probar aislamiento) lo registran aqui, solo en la base de prueba.
function registrarModulosPrueba(campana, modulos) {
  const ahora = new Date().toISOString();
  const row = db.prepare('SELECT modulos FROM clientes_registro WHERE nombre = ?').get(campana);
  if (!row) {
    db.prepare('INSERT INTO clientes_registro (nombre, orden, dashboard, modulos, parametros, logo, activo, createdAt, updatedAt) VALUES (?, 99, 1, ?, \'{}\', NULL, 1, ?, ?)').run(campana, JSON.stringify(modulos), ahora, ahora);
    return;
  }
  const act = JSON.parse(row.modulos || '[]');
  db.prepare('UPDATE clientes_registro SET modulos = ?, updatedAt = ? WHERE nombre = ?').run(JSON.stringify(act.concat(modulos.filter((m) => !act.includes(m)))), ahora, campana);
}

// Desde el 2/1/2027, para cambiar una cuenta hay que devolver la `version` que se vio (cuentas-version.js). Las pruebas que no tratan de eso la
// toman de la base: conVersion(id, { nombre: 'X' }).
function conVersion(id, cuerpo) {
  const fila = db.prepare('SELECT * FROM users WHERE id = ?').get(id);
  return { ...cuerpo, version: fila ? require('../cuentas-version').versionCuenta(fila) : undefined };
}

module.exports = {
  registrarModulosPrueba,
  conVersion,
  app,
  db,
  request,
  login,
  tokenFor,
  cleanup,
  MASTER_PASSWORD,
  SEED,
};
